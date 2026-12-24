---
title: Interview bank · Tier 2, wallets, tax lots, rebalancing, OMS vs EMS and FIX
track: Finance Domain
date: 2026-12-02
summary: Twenty-two practical FinTech and capital markets design questions, from wallet double-spend, holds, idempotent payment APIs, unknown payment outcomes and multi-currency ledgers to tax lots, adjusted returns, the bitemporal security master, the NAV pipeline, TWR vs MWR, rebalancing, wash sales, pre-trade compliance, OMS vs EMS vs SOR, FIX sessions, PossDup, partial fills, cancel/replace, stale market data and sanctions screening at large volume, each with an ApexWealth answer and Chief Risk Officer follow-ups.
---

A customer and Anita, the head of asset management, look at the same fund on the same evening. The customer's app says +12% for the year. Anita's factsheet says +7%. Both are right.

After these 22 questions, you can explain such a case, and design wallets, funds and order systems that stay correct when two things happen at once.

## Learning objectives

After reading this page, you'll be able to:

- Stop money being spent or processed twice
- Design for payments with unknown results
- Explain tax lots, returns and rebalancing
- Describe how OMS, EMS and FIX handle orders and repeats
- Handle stale data and sanctions screening safely

## In short

This is part 2 of the Finance Domain interview bank: **Q17–Q38**. [Tier 1](#fin-interview-tier1) asked "do you know the language of money?" Tier 2 asks the harder question: **can you build a system that moves money and trades securities without losing either?** These questions test concurrency (things happening at the same time), duplicates, late data and regulation.

The questions cover:

- wallets and ledgers: transfers at the same time and double-spend, holds and available balance. Also payment APIs that are safe to repeat and unknown payment results. Also event-sourced vs relational ledgers, and entries in several currencies;
- portfolio accounting: tax lots, splits and dividends in historical returns, the bitemporal security master, the NAV pipeline and cut-off, and TWR vs MWR;
- portfolio construction: drift and rebalancing, carrying out a rebalance without moving the market, tax-loss harvesting and wash sales, and pre-trade compliance;
- trading: OMS vs EMS vs SOR, the FIX session layer, PossDup and duplicate orders, ExecutionReports and partial fills, cancel/replace races and stale market data;
- compliance at scale: sanctions screening.

> **Aha!** In Tier 2, every good answer names **an invariant** and **a race**. The invariant is a rule that must always be true: "a wallet never goes below zero", "every fill is counted once", "a NAV uses one valuation snapshot". The race is how two things happening at once break it. "We use transactions" scores little. This answer scores well: "Two $400 transfers read the same $500 balance under READ COMMITTED. So we make the debit a conditional update that checks the balance in the same statement."

This page is not investment, tax or legal advice. Tax rules differ by country and change; the tax examples are illustrations. Amounts are illustrative.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Invariant thinking** | You state what must always be true, then show where it is enforced. |
| **Concurrency and duplicates** | You expect retries, replays, races and messages in the wrong order, and design for them. |
| **Domain precision** | You know the difference between ledger and available balance, TWR and MWR, ClOrdID and OrderID. |
| **Platform depth** | You know the Azure SQL, Service Bus and Event Hubs features that help, and say "check" for things that change. |
| **Proportionality** | You do not use event sourcing or a custom matching engine when a conditional update is enough. |

For example, "a hold ends when its order ends" is an invariant. "The job that ends it didn't run last night" is how it breaks.

### The answer framework

The same five steps as Tier 1, with an invariant and a race at each step:

```mermaid
flowchart TB
  I["1 · Invariant<br/>What must always be true"]
  R["2 · Race<br/>How concurrency, retries or late data break it"]
  M["3 · Mechanism<br/>The exact tables, states or messages"]
  C["4 · Control and cost<br/>The fix, its trade-off, the residual risk"]
  E["5 · Evidence<br/>The reconciliation or check that proves it"]
  I --> R --> M --> C --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#fin-interview-tier1) | Q1–Q16 | Ledgers, payments, NAV, order types, security master, T+1, KYC and AML |
| **Tier 2 (this page)** | Q17–Q38 | Wallets, idempotency, tax lots, rebalancing, OMS vs EMS, FIX and sanctions screening |
| [Tier 3](#fin-interview-tier3) | Q39–Q56 | Matching engines, risk latency, reconciliation at scale and settlement failures |

```mermaid
quadrantChart
  title Where ApexWealth's Tier 2 risks sat by year 3
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  Wallet double spend: [0.55, 0.90]
  Duplicate FIX orders: [0.35, 0.88]
  Lost partial fills: [0.60, 0.80]
  Stale market data: [0.50, 0.85]
  Wash sales from TLH: [0.70, 0.55]
  Rebalance at the open: [0.80, 0.65]
  Stale sanctions list: [0.25, 0.92]
  NAV FX snapshot: [0.40, 0.70]
```

Keep the [Finance glossary and cheat sheet](#fin-cheatsheet) open. For the story behind every answer, start with [the ApexWealth & Trade story](#fin-story).

> **Try this yourself:** answer Prakash's follow-ups first, before you read the full answer. If you can handle the follow-ups, you know the topic.

---

## Wallets and ledgers

**Prakash:** "A customer's payment timed out. What do you tell them?"

**The candidate:** "That it failed, and that they can pay again."

**Prakash:** "And if their bank has already taken the money?"

**The candidate:** "Then they pay twice, because of my message. So I say that we're still checking, and I ask about the first payment."

The first answer sounds sure. The second one says what nobody knows yet, and that makes it better.

### Q17. A wallet holds $500. Two $400 transfers arrive at the same moment. How do you stop the customer spending the money twice?

> **The idea:** Two requests can read the same balance before either writes. The check and the change must happen as one step that nothing can interrupt.

**Short answer:** The bug is a **read-check-write race**. Both requests read $500, both pass the "balance ≥ $400" check, and both write. The fix is to make the check and the debit **one atomic step** (a step that cannot be interrupted). Options, in the order I would try them:
- a **conditional update** (`UPDATE … SET available = available − 400 WHERE account = @a AND available >= 400`, then check the row count);
- a **row lock** taken before reading (`UPDLOCK` in Azure SQL, `SELECT … FOR UPDATE` in PostgreSQL);
- **optimistic concurrency** (check nothing changed) with a version column and a retry;
- a **single writer per account** (a Service Bus session or an actor per account).

The journal entry and the balance change must be saved in the **same transaction**.

**Full answer:**

Two cashiers at the same bank look at your passbook at once. Both see $500, and both pay out $400. The fix is that only one cashier can hold the passbook at a time, or that the passbook itself refuses a withdrawal larger than its balance.

In year 1, month 2, this happened at ApexWealth. A customer with **$500.00** tapped "Send $400" on a phone and again on a tablet. The two requests reached two API servers **6 ms** apart. `Account.Balance` was a column changed in place, and the transfer code did this:

```mermaid
sequenceDiagram
  participant T1 as Transfer 1
  participant T2 as Transfer 2
  participant DB as Azure SQL Database
  T1->>DB: SELECT Balance, gets 500.00
  T2->>DB: SELECT Balance, gets 500.00
  T1->>T1: 500 is at least 400, OK
  T2->>T2: 500 is at least 400, OK
  T1->>DB: UPDATE Balance to 100.00
  T2->>DB: UPDATE Balance to 100.00
  Note over DB: 800 sent, balance shows 100, 400 created from nothing
```

READ COMMITTED does not prevent this. Each statement sees only saved data, but nothing stops both reads from happening before either write. The SERIALIZABLE level would prevent it, but costs more waiting and deadlocks (two requests each waiting for the other).

**The fix ApexWealth released.** There is one balance row per account (a projection, a copy built from the journal). It is updated in the same transaction as the journal postings. The check is inside the update:

```sql
BEGIN TRANSACTION;

UPDATE dbo.AccountBalance
   SET AvailableMinor = AvailableMinor - @AmountMinor,
       Version        = Version + 1
 WHERE AccountId = @FromAccount
   AND Currency  = @Currency
   AND AvailableMinor >= @AmountMinor;

IF @@ROWCOUNT = 0
BEGIN
    ROLLBACK TRANSACTION;
    THROW 50001, 'Insufficient available balance', 1;
END;

INSERT dbo.JournalEntry (EntryId, IdempotencyKey, Kind, CreatedUtc)
VALUES (@EntryId, @IdemKey, 'P2P_TRANSFER', SYSUTCDATETIME());

INSERT dbo.Posting (EntryId, AccountId, Currency, AmountMinor)
VALUES (@EntryId, @FromAccount, @Currency, -@AmountMinor),
       (@EntryId, @ToAccount,   @Currency,  @AmountMinor);

UPDATE dbo.AccountBalance
   SET AvailableMinor = AvailableMinor + @AmountMinor, Version = Version + 1
 WHERE AccountId = @ToAccount AND Currency = @Currency;

COMMIT TRANSACTION;
```

The first transfer's `UPDATE` locks the row and reduces it to $100. The second waits for the lock. Then it checks the `WHERE` condition again against $100, matches no rows, and fails cleanly with "insufficient balance".

> 🔗 **Deep dive:** the Databases track's [concurrency chapter](#db-concurrency) covers isolation levels and locking. The System Design track shows the same conditional decrease for stock levels. See [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql). The single-writer option is in [A single writer per key with Service Bus sessions](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions). [Chapter 2](#fin-ledger) tells the double-spend story.

**What great candidates add:**
- **Deadlocks**: transfers A→B and B→A at the same moment can deadlock if each locks its source first. Lock accounts in a fixed order (lowest `AccountId` first), or update the destination without a balance check, as above, so only one row needs the checked lock.
- **Hot accounts**: a merchant settlement or omnibus (shared) account that every transaction touches becomes a lock bottleneck. Split it into N sub-accounts and add them up for reports.

**Red flags:**
- "We'll check the balance in the application first."
- "Eventual consistency is fine for balances."

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Your fix makes both requests hit the same row. What happens at 5,000 transfers a second?"*

**Answer:** For normal customer accounts, nothing happens. Waiting is per account, and one customer does not send 5,000 transfers a second. The busy rows are ApexWealth's own shared accounts.

For those, split them into sub-accounts (for example 32 settlement sub-accounts chosen by hash), or post internal entries in batches every few hundred milliseconds. Watch lock waits on those rows; they are the early warning.

**Interviewer / Chief Risk Officer follow-up:** *"How do you prove to me that no double-spend happened last month?"*

**Answer:** Calculate every account's balance again from the journal and compare it with the projection. Check that no account's running balance, replayed in save order, ever went below zero where the product forbids it. Confirm that the sum of all customer balances equals the customer-funds liability in the general ledger and the cash at the bank.

If the conditional update works, all three pass. If any fails, we have a list of exact entries to check.

---

### Q18. What is the difference between a ledger balance and an available balance? How do holds work?

> **The idea:** Some money belongs to the customer but is already promised elsewhere. A hold reserves it, so the amount they can spend is smaller.

**Short answer:**
- The **ledger (posted) balance** is the sum of all settled postings: what the books say the customer owns.
- The **available balance** is what they can **spend right now**: the ledger balance **minus active holds** (pending withdrawals, card authorisations, money reserved for open buy orders). It also leaves out incoming money that is not yet safe to release.
- A **hold** has its own lifecycle: it is placed, then **captured** (turned into a real posting), **released** or **expired**.
- Model holds as ledger movements between an "available" and a "held" sub-account, not as a side table that nobody checks.

**Full answer:**

A hotel puts a hold on your card at check-in. Your statement balance has not changed, but you cannot spend that money elsewhere until checkout.

**An example with numbers.** In year 3, an ApexWealth customer's USD wallet looks like this:

| Item | Amount | Effect on available |
|---|---|---|
| Posted balance | $500.00 | Starting point |
| Pending withdrawal to bank, hold | $200.00 | −$200.00 |
| Open limit buy order, 3 LUMORA at $50.00, reserved | $150.00 | −$150.00 |
| ACH top-up received, not yet released | $300.00 | Not added until the return-risk window passes |
| **Available balance** | | **$150.00** |

If the customer now tries to buy $200 of shares, the buying-power check rejects it, although the posted balance is $500.

**Two ways to model holds:**

| Approach | How | Problem |
|---|---|---|
| Side table of holds | `Hold(AccountId, Amount, ExpiresUtc)`; available = balance − sum of holds | Holds move away from reality, and expired holds are not removed |
| Held sub-account in the ledger | A hold is a posting from `Customer:Available` to `Customer:Held`; capture posts from `Held` to the destination; release posts back | Everything is in the journal, balanced and checkable |

ApexWealth uses the second. A hold is then just another balanced journal entry. The conditional update from Q17 protects the `Available` sub-account, and reconciliation checks holds with no extra work.

```mermaid
stateDiagram-v2
  [*] --> Placed: move available to held
  Placed --> Captured: final amount posted from held
  Placed --> PartiallyCaptured: smaller final amount
  PartiallyCaptured --> Released: remainder moved back
  Placed --> Released: cancelled
  Placed --> Expired: expiry job moves funds back
  Captured --> [*]
  Released --> [*]
  Expired --> [*]
```

**What great candidates add:**
- Every hold needs an **expiry** (end time) and an **owner**. A buy-order reservation ends with the order. A withdrawal hold ends when the bank confirms. An expiry job that fails silently freezes customer money, so watch the number of holds past their expiry.
- **Partial capture**: an order held at $150 that fills at $148.50 captures $148.50 and releases $1.50. The ledger must support capturing less than the hold.

**Red flags:**
- One balance field used for both.
- Holds with no expiry.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A buy order fills, but the hold release fails. What does the customer see?"*

**Answer:** Their available balance stays $1.50 lower than it should be. This is annoying but safe. The release must be retried safely, using the order and fill as the key, and a job that looks for expired holds catches anything left.

The dangerous failure is the opposite: releasing the hold **before** the fill is posted, which briefly lets the customer spend the same money twice. So the capture and release are one journal entry.

**Interviewer / Chief Risk Officer follow-up:** *"Should the ledger balance or the available balance appear on the customer's statement?"*

**Answer:** The statement shows posted transactions and the ledger balance, because it records what happened. The app shows both, clearly labelled, with the reasons for any difference ("$200 withdrawal in progress"). If you show only the available balance, customers think money disappeared.

---

### Q19. Design an idempotent payment API. What happens when the same request arrives twice, or twice at the same moment?

> **The idea:** Networks retry, so the same request can arrive more than once. A unique key lets the server recognise it and do the work only once.

**Short answer:**
- The client sends an **`Idempotency-Key`** (a unique ID it creates once for each intended payment) with the request.
- The server stores the key, per client, with a **hash** (short fingerprint) **of the request body**, a **status** and, when finished, the **response**.
- A repeat with the same key and body returns the stored response and does nothing else.
- A repeat with the same key but a **different** body is rejected.
- If two requests with the same key arrive at the same instant, a **unique constraint** orders them. One inserts and continues, the other gets "in progress" (error 409) and tries again later.
- The key is passed **on to the processor**, and the business change and the key record are saved in one transaction.

**Full answer:**

A lift button: pressing it ten times calls the lift once. The key is the button. The server remembers that it was pressed. For example, a customer taps Pay, sees nothing and taps again. That's one wish to pay, so both taps must carry the same key.

```mermaid
sequenceDiagram
  participant App as ApexWealth app
  participant API as Payments API
  participant DB as Azure SQL Database
  participant PSP as Card processor
  App->>API: POST /top-ups, Idempotency-Key K1, 100.00 USD
  API->>DB: INSERT key K1, hash H, status InProgress
  DB-->>API: Inserted
  API->>PSP: Charge 100.00 with processor idempotency key K1
  PSP-->>API: Captured, id px_789
  API->>DB: Post journal entry and set K1 Completed with response, one transaction
  API-->>App: 201 Created
  App->>API: Retry after network drop, same K1, same body
  API->>DB: Look up K1
  DB-->>API: Completed, stored response
  API-->>App: 201 Created, same body, no new charge
```

The idempotency table's key is `(ClientId, IdempotencyKey)`. It stores a SHA-256 `RequestHash` of the body in a standard form, a `Status` (`InProgress`, `Completed`, `Failed`). It also stores the response, and a `LockedUntilUtc` so that a crashed request can be recovered.

**The cases:**

| Situation | Response |
|---|---|
| New key | Process; store result |
| Same key, same body, `Completed` | Replay the stored response |
| Same key, same body, `InProgress` | 409 "request in progress"; the client retries, waiting longer each time |
| Same key, different body | 422 "key reused with a different request" |
| Same key, `InProgress`, lock expired | Recover: query the processor by key, then complete or fail the record |

Most designs miss the last row. Suppose the API crashed after charging the processor but before saving the result. The recovery code must **ask the processor** what happened, using the same key, and not charge again.

That is also why ApexWealth passes its key to the processor: the processor's own idempotency protects the step that ApexWealth cannot see.

> 🔗 **Deep dive:** the Services track answers this exact question in [Q29, idempotency keys for a payments API with concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). The code is in [Step 1: an idempotency table in Azure SQL](#services-resilience/h-step-1-an-idempotency-table-in-azure-sql). The Messaging track covers [the rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) on the receiving side.

**What great candidates add:**
- The **client** must create the key once per **intention** and keep it across retries. A mobile app that creates a new key on every tap breaks the whole design. Save the key with the pending payment on the phone.
- Events published afterwards go through a **transactional outbox** (events saved in the same transaction and sent later), so "charged" and "event published" cannot differ ([Messaging: the outbox](#messaging-outbox)).

**Red flags:**
- "We dedupe on amount and timestamp."
- No answer for "crashed after charging".

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "How long do we keep idempotency keys?"*

**Answer:** Longer than any client will retry, and long enough to cover the processor's own key period, so a late retry cannot create a second charge. For ApexWealth that is 7 days for payment keys (illustrative).

After that, the business unique rules take over: one top-up per processor transaction ID, one journal entry per settlement line. The key is the fast check. The unique business IDs are the permanent guard.

**Interviewer / Chief Risk Officer follow-up:** *"Can an attacker abuse idempotency keys?"*

**Answer:** In two ways. They can guess another client's key to read their stored response; tying keys to the logged-in client prevents this. They can also flood the table with new keys; rate limits and key expiry handle this. Never return a stored response to a different client, even if the key matches.

---

### Q20. A UPI payment request times out and you don't know whether the customer's bank debited them. How do you design for unknown outcomes?

> **The idea:** A timeout doesn't tell you whether the payment worked. Treat "unknown" as its own state and ask about the original payment until you get an answer.

**Short answer:** Treat **unknown** as a real state of its own, not as failure. Do not add money to the wallet, do not send a new request with a new reference, and do not tell the customer to pay again.

Find the result with **status checks** on the **original transaction reference**, waiting longer between checks and staying within the network's limits. If that fails, use the **settlement and reconciliation files**, which are the final word.

Show the customer "processing" with a clear expected time. If their bank took the money and the payment finally failed, the network's reversal process returns it; check RBI's current time limits and compensation rules for failed transactions.

**Full answer:**

You post a cheque and lose the proof of posting. You do not write a second cheque. You ask the bank whether the first one cleared.

```mermaid
sequenceDiagram
  participant C as Customer
  participant AW as ApexWealth payments
  participant PSP as Payment service provider bank
  participant NPCI as UPI switch
  participant RB as Customer's bank
  C->>AW: Top up 2,000 INR
  AW->>PSP: Initiate with reference AW-TX-1001
  PSP->>NPCI: Request
  NPCI->>RB: Debit request
  RB-->>NPCI: Debited
  NPCI--xPSP: Response lost or slow
  AW-->>C: Processing, do not pay again
  AW->>PSP: Status check for AW-TX-1001 after backoff
  PSP-->>AW: Success
  AW->>AW: Credit wallet 2,000 INR, once, keyed on AW-TX-1001
  AW-->>C: Top up complete
```

**Design rules ApexWealth adopted after its year 1 UPI timeouts:**

| Rule | Why |
|---|---|
| The reference is created **before** the call and saved first | You can always ask about it |
| `Unknown` has a deadline and an owner | Nothing stays undecided for ever |
| Status checks wait longer each time and respect NPCI's call limits for each app | Fast repeated checking is now forbidden and overloads the network |
| The wallet credit is safe to repeat, using the reference | A late "success" from two places adds money once |
| The daily settlement file closes every remaining `Unknown` | The file is the final truth |

The same pattern applies to card captures (Tier 1, Q4), ACH submissions and FIX orders. Every outside call that moves money or creates a duty needs an `Unknown` state and a way to resolve it. For example, a buy order goes out and the line drops. Nobody sends it again before the broker has answered.

**What great candidates add:**
- A **timeout budget**: ApexWealth's own HTTP timeout must be longer than the PSP's (payment service provider's) internal timeout. If not, ApexWealth stops waiting while the PSP is still working, and nobody receives the result.
- Late **callbacks** (webhooks, messages the provider sends to you) and status checks can race. Both must go through the same "resolve" function, safe to repeat, using the reference.

**Red flags:**
- "On timeout, retry with a new transaction ID."
- Treating a timeout as a failure and telling the customer to try again.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer was debited ₹2,000, our status check said 'failed', and the money hasn't come back. Who owns this?"*

**Answer:** From the customer's point of view, we do. We raise the dispute through our PSP with the original reference and the customer's bank reference, and we track it against the network's time limit. Internally it is a reconciliation break.

The settlement file either shows the credit (our status check was wrong, so add the money) or does not (the customer's bank owes a reversal). In both cases the customer gets a case number and a date, not "contact your bank".

**Interviewer / Chief Risk Officer follow-up:** *"Why not just wait for the settlement file and skip status checks?"*

**Answer:** Because the customer is waiting now. Most unknown results are solved within minutes by a status check, and the customer gets their money. The file catches the few that are not solved. Using both gives speed and certainty.

---

### Q21. Event-sourced ledger or relational ledger? Which would you build?

> **The idea:** Both designs keep a history you only add to. The real choice is where that history lives and how balances are kept correct.

**Short answer:**
- A ledger is **already** a log of events: a journal of balanced entries that you only add to.
- So the real question is whether to build it on a **general event store** with projections (views built from events)? Or on **append-only tables** in a relational database, with a balance row updated in the same transaction.
- For most FinTechs, including ApexWealth, I would choose **relational**: Azure SQL Database (or PostgreSQL). It has an append-only journal, balances updated atomically, and strong consistency for balance checks.
- To show nobody changed history, use **Azure SQL ledger tables**, with digests (fingerprints) stored in **immutable Blob Storage** or **Azure confidential ledger**.
- Then publish entries as events through an outbox for everyone else. Pure event sourcing is worth it when the business logic itself works with events and replay is a business need.

**Full answer:**

A bank passbook. Every line is an event, and the running balance is printed on each line. You do not need a separate "event store" to have history. You need a book whose pages cannot be torn out.

| Concern | Event store + projections | Append-only relational journal |
|---|---|---|
| History and audit | Native | Native, if updates and deletes are blocked |
| Balance check before a debit | Needs an up-to-date read of the event stream; projections may be behind | One conditional update in the same transaction (Q17) |
| Queries ("all postings to fee accounts last quarter") | Each needs its own read model | SQL |
| Schema change | Versioned event types and upcasters (converters for old events), for ever | Migrations on tables ([Databases: schema migrations](#db-schema-migrations)) |
| Showing nothing was changed | Build it yourself, or store fingerprints elsewhere | Azure SQL ledger tables: blocks linked by hashes, database digests, verification |
| Team familiarity | Lower | Higher |

**What ApexWealth built in year 1, month 3.**
- `JournalEntry` and `Posting` became **append-only ledger tables** in Azure SQL Database. So `UPDATE` and `DELETE` are rejected and rows are linked by hashes, with **automatic digest storage** to immutable Blob Storage.
- `AccountBalance` is an ordinary table updated in the same transaction. It can always be rebuilt from postings.
- A transactional **outbox** publishes `LedgerEntryPosted` events to Event Hubs for statements, analytics and fraud models.

```mermaid
flowchart LR
  API["Payments API"]
  SQL["Azure SQL Database<br/>append-only ledger tables"]
  BLOB["Storage Account<br/>immutable digests"]
  OUT["Outbox relay"]
  EH["Event Hubs<br/>ledger events"]
  RM["Read models<br/>statements, analytics"]
  API --> SQL
  SQL --> BLOB
  SQL --> OUT --> EH --> RM
```

> 🔗 **Deep dive:** the Design Patterns track covers [event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing). It asks the regulated version of this question in [Q43, a tamper-evident credit history](#dp-interview-principal/h-q43-seema-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting). The outbox is in [Messaging: the dual-write trap and the outbox](#messaging-outbox). [Chapter 2](#fin-ledger) builds this ledger.

**What great candidates add:**
- Tamper evidence (proof of changes) is not tamper **prevention**. Verification proves nothing was changed. It does not stop an admin from trying. Combine it with least privilege (only the access each person needs) and alerts when verification fails.
- Where event sourcing does fit: the **order lifecycle** in the trading platform. Replaying the exact events in order is how you rebuild an order book after a crash. [Chapter 8](#fin-matching-engine) covers this.

**Red flags:**
- "Event sourcing, because it's a ledger."
- A ledger where balances are computed by summing all postings on every read, with no projection or snapshot.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "An auditor asks whether anyone changed a posting from March. How do you answer?"*

**Answer:** Run ledger verification against the stored digests for that period. If every block's hash matches the digest saved to immutable storage at that time, nobody changed those rows after the digest was taken. I would show the auditor the verification output and the immutability setting on the storage container (a **locked** time-based retention policy).

That setting is what matters for requirements like SEC 17a-4(f).

**Interviewer / Chief Risk Officer follow-up:** *"The balance table and the journal disagree for one account. Which wins?"*

**Answer:** The journal, always. The balance is only a copy built from the journal. We rebuild that account's balance from postings, and find out why the copy moved away (a code path that changed one and not the other). Then we add a nightly check that compares them for every account.

---

### Q22. How do you record a cross-currency transfer in a double-entry ledger?

> **The idea:** You can't add dollars to rupees. Each currency must balance on its own, with a linking account between the two halves.

**Short answer:**
- **Debits must equal credits in each currency separately.** You never balance dollars against rupees.
- A transfer between currencies becomes two balanced halves joined by **FX position accounts** (accounts that show what you hold in each currency).
- The USD side debits the sender and credits an FX position in USD. The INR side debits an FX position in INR and credits the receiver.
- The FX position accounts show what ApexWealth is long (holds) and short (owes). They are valued again at market rates to record **FX gains and losses** and the **margin** (profit) earned.
- Store the rate used, its source, its time and its precision with the entry.

**Full answer:**

A money exchange counter has a dollar drawer and a rupee drawer. Every exchange puts money into one drawer and takes it from the other. Each drawer is counted in its own currency. The profit is what is left when you value both drawers at the market rate.

**An example with numbers.** A US customer sends **$100.00** to an Indian ApexWealth wallet. The year 1 mid-market rate is **$1 = ₹84.00**, and ApexWealth's customer rate is 1% worse, **₹83.16** per dollar (illustrative rates, as in [Chapter 2](#fin-ledger)). The receiver gets $100.00 × 83.16 = **₹8,316.00**.

USD journal:

| Account | Debit | Credit |
|---|---|---|
| US customer wallet (liability) | $100.00 | |
| FX position, USD | | $100.00 |

INR journal:

| Account | Debit | Credit |
|---|---|---|
| FX position, INR | ₹8,316.00 | |
| Indian customer wallet (liability) | | ₹8,316.00 |

Each journal balances in its own currency. ApexWealth now holds $100.00 more and owes ₹8,316.00 more. At the mid-market rate, ₹8,316.00 is worth 8,316 ÷ 84.00 = **$99.00**. So ApexWealth has earned **$1.00** of FX margin. It becomes real when treasury (the team that manages cash) closes the position.

Later that day treasury buys rupees from a bank at **₹83.90** per dollar to pay the INR side. ₹8,316.00 costs 8,316 ÷ 83.90 = **$99.12**. The realised (actual) FX revenue on this transfer is $100.00 − $99.12 = **$0.88**.

The difference from $1.00 is the spread that treasury paid. That is why you must value the FX position again, not assume it.

**Rules:**

| Rule | Why |
|---|---|
| Trial balance per currency | Mixing currencies hides errors |
| Rates stored with 6 or more decimals; amounts rounded to the target currency's minor unit once | Q2 and Q3 rules |
| The rate, source and timestamp are stored with the entry | You can explain any conversion years later |
| FX position accounts are valued again every day in one reporting currency | Gains or losses not yet realised show in the books, not as a surprise |

**What great candidates add:**
- **Who carries the FX risk** between the quote and the trade? If the customer sees ₹8,316 but treasury buys later, ApexWealth carries the risk for that gap. An end time on the quote (for example 30 seconds, illustrative) limits it.
- A **trial balance across currencies** in the reporting currency will not be exactly zero, because of revaluation. That difference is the FX revaluation account. You must explain it, not force it to zero.

**Red flags:**
- One journal with $100 debit and ₹8,316 credit "balancing".
- Storing only the converted amount.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "The rupee moves 2% against us overnight and treasury hasn't squared the position. What's our exposure?"*

**Answer:** Whatever the net INR position is at that moment. Suppose ApexWealth is short ₹84 million (it owes rupees it has not bought). That is $1,000,000 at ₹84.00, and a 2% move against us costs about 2% of it, roughly $20,000 (illustrative).

That is why treasury has position limits for each currency and a rule to close positions above a limit within the same day. The FX position account balances feed that limit.

**Interviewer / Chief Risk Officer follow-up:** *"Can we let customers hold a dollar balance in India?"*

**Answer:** That is a regulation question first, not an engineering one. Foreign-currency accounts for residents are strictly regulated in India, so Rekha's compliance team and the partner bank must confirm what is allowed. The ledger can support it easily (it is just another currency sub-account).

That is exactly why the ledger team must not make this product decision.

---
## Portfolio accounting

**The candidate:** "The dividend was wrong, so we overwrite it with the right one."

**Prakash:** "Good. And when a customer asks what we showed them last month?"

**The candidate:** "Then I can only show today's number."

**Prakash:** "They have a screenshot. You don't."

A thin answer ends with the right number. A good one can also bring back the old number, and say why it changed.

### Q23. A customer bought the same stock three times and now sells part of it. Walk me through tax lots under FIFO, LIFO, highest-cost, specific identification and average cost.

> **The idea:** A tax lot is one purchase with its own date and price. The method you use decides which purchase you sold, and that changes the gain today.

**Short answer:** Each purchase creates a **tax lot**: a quantity, a cost per share and a purchase date. When the customer sells part of a holding, a **lot relief method** decides which lots are sold. That decides the **realised gain or loss** and how long the shares were held.
- **FIFO** sells the oldest first.
- **LIFO** sells the newest first.
- **HIFO** sells the highest cost first (usually the smallest gain).
- **Specific identification** sells the lots the customer names.
- **Average cost** puts everything together at one average price.

Which methods are allowed depends on the country and the type of security. So the method is a **rule per country**, not a fixed value in code.

**Full answer:**

A jar holds coins you bought at different prices. When you take some out, which ones did you take? The tax answer depends on which coins the rules say you took.

**An example with numbers.** A US customer holds three lots of the fictional Harbour Grid Energy (HGRIDE), the same holding as in [Chapter 5](#fin-portfolio-nav):

| Lot | Bought | Quantity | Cost per share | Cost |
|---|---|---|---|---|
| L1 | Year 2, month 1 | 100 | $20.00 | $2,000.00 |
| L2 | Year 2, month 3 | 100 | $25.00 | $2,500.00 |
| L3 | Year 2, month 6 | 50 | $22.00 | $1,100.00 |

In month 8 the robo sells **120 shares at $28.00**, for proceeds of **$3,360.00**.

| Method | Lots sold | Cost relieved | Realised gain | Lots left |
|---|---|---|---|---|
| FIFO | L1 100, L2 20 | $2,000 + $500 = $2,500 | **+$860** | L2 80 at $25, L3 50 at $22 |
| LIFO | L3 50, L2 70 | $1,100 + $1,750 = $2,850 | **+$510** | L1 100 at $20, L2 30 at $25 |
| HIFO | L2 100, L3 20 | $2,500 + $440 = $2,940 | **+$420** | L1 100 at $20, L3 30 at $22 |
| Specific ID, customer picks L1 100 and L3 20 | L1 100, L3 20 | $2,000 + $440 = $2,440 | **+$920** | L2 100 at $25, L3 30 at $22 |
| Average cost | Pool of 250 at $22.40 | 120 × $22.40 = $2,688 | **+$672** | 130 at $22.40 |

The same sale gives anything from a $420 gain to a $920 gain. That is why the method matters.

**What the rules say (examples, not advice).** In the US, specific identification is allowed if the lots are clearly identified to the broker. Otherwise FIFO is the default. Average basis is limited to mutual fund and dividend reinvestment shares (IRS Publication 550). In the UK, shares are matched first to buys on the same day, then to buys in the next 30 days. After that they go to the **section 104 pool** at average cost, with no free choice of lots. Check the current rules in each country.

**ApexWealth's year 2 bug.** The lot module closed whole lots even on part sales. For the FIFO sale above, it used all of L2 instead of 20 shares. The cost used was $4,500 instead of $2,500.

It reported a loss of **−$1,140** instead of a gain of **+$860**, and showed open lots of 50 shares against a position of 130 shares. Customers' tax reports were wrong. [Chapter 5](#fin-portfolio-nav) has the story.

```mermaid
erDiagram
  TAX_LOT ||--o{ LOT_RELIEF : "relieved by"
  SALE ||--o{ LOT_RELIEF : "consumes"
  TAX_LOT {
    bigint lot_id PK
    bigint account_id
    bigint instrument_id
    date acquired_on
    decimal original_qty
    decimal remaining_qty
    decimal cost_per_share
  }
  SALE {
    bigint sale_id PK
    date trade_date
    decimal quantity
    decimal price
    string relief_method
  }
  LOT_RELIEF {
    bigint sale_id FK
    bigint lot_id FK
    decimal qty_relieved
    decimal cost_relieved
    decimal gain_loss
  }
```

The fix: every sale writes `LOT_RELIEF` rows that say exactly how much of each lot it used. `remaining_qty` is updated in the same transaction (or calculated from these rows). A check makes sure the total used from a lot can never be more than its original quantity.

**What great candidates add:**
- Corporate actions change lots. The NPKIND 10-for-1 split multiplied each lot's quantity by 10 and divided the cost per share by 10, and kept the purchase dates. Lots must be adjusted on the ex-date, or the next sale uses costs from before the split.
- **Holding period** also matters. In the US, gains on lots held more than a year are long-term and taxed differently. HIFO is not always "best". A tax-aware engine compares the results after tax.

**Red flags:**
- Storing only an average cost for everything.
- "We'll compute lots from the transaction history at year end."

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer changes their default method from FIFO to HIFO mid-year. What happens to past sales?"*

**Answer:** Nothing happens to them. A method applies to sales from the date it is chosen, and earlier sales keep the lots they used. The system records the choice with its start date, and the lot engine looks up the method in force on each trade date.

Check the current IRS rules for when a choice takes effect, and for average-cost choices on mutual funds, which have their own conditions.

**Interviewer / Chief Risk Officer follow-up:** *"How do you test the lot engine?"*

**Answer:** First, use property tests (random tests that check rules that must always hold). Total remaining quantity equals the position. Cost used plus cost left equals total cost paid. No lot goes below zero. Then use golden-file tests (compare with saved correct results) for each method. Check the examples by hand, like the table above, including splits, part sales and same-day buys.

Then a nightly reconciliation of positions from lots against positions from the custodian.

---

### Q24. How do you handle splits and dividends when computing historical returns?

> **The idea:** Splits and dividends make old prices jump for reasons that aren't performance. Adjust with factors when you calculate, and keep the raw prices.

**Short answer:** Keep the **raw** prices exactly as traded. Store each corporate action as an event with an **adjustment factor** (a number you multiply by). Build adjusted price series from them:
- a **split-adjusted** series divides all prices before a 10-for-1 split's ex-date by 10;
- a **total-return** series also multiplies earlier prices by a dividend factor of (P − D) ÷ P. Here P is the close before the ex-date and D is the dividend.

Charts use split-adjusted prices. **Performance** uses total return, or the same thing from position values plus cash income. Never overwrite raw prices.

**Full answer:**

You compare old and new photos of a building after the floors were given new numbers. You do not repaint the old photos. You keep a table that translates old numbers to new ones.

**The split.** NPKIND closed at **$482.00** the day before its 10-for-1 ex-date and traded at **$48.20** after it. Unadjusted, that's a −90% day. With a split factor of 0.1 applied to all earlier prices, the day before becomes $48.20 and the return is flat, as it should be.

**The dividend.** LUMORA closes at **$50.00** the day before its ex-date. It pays **$0.50**. On the ex-date it closes at **$49.60**.

| Series | Day before | Ex-date | One-day return |
|---|---|---|---|
| Raw price | $50.00 | $49.60 | −0.80% |
| Total-return adjusted (factor 0.99) | $49.50 | $49.60 | **+0.20%** |
| Check with income | | ($49.60 + $0.50) ÷ $50.00 − 1 | **+0.20%** |

Factor = ($50.00 − $0.50) ÷ $50.00 = **0.99**. The customer did not lose 0.8%. The price fell because $0.50 a share was paid to them in cash.

**How ApexWealth stores it:**

| Table | Contents |
|---|---|
| `Price` | Raw close per listing per date, never altered except by a recorded correction |
| `CorporateAction` | Instrument, type, ex-date, ratio or amount, source, status |
| `AdjustmentFactor` | Per instrument and ex-date: split factor and dividend factor; cumulative products computed from them |

To get an adjusted price for date *d*, multiply the raw price by all factors with ex-dates **after** *d*. The factors come from events. So if a corporate action is announced late or corrected, the factors change and every series follows, without rewriting history.

**What great candidates add:**
- A customer's portfolio **performance** is better calculated from **positions and cash movements** (quantity × raw price, plus dividends received as income) than from adjusted prices. The two methods should agree, which is a good test.
- **Special dividends, spin-offs and rights issues** need their own factors, and data vendors disagree about them. Show where each factor came from, and let operations change it with a record of who did it.

**Red flags:**
- Overwriting historical prices with adjusted ones.
- Using split-adjusted prices for performance and counting dividends as losses.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A vendor corrects a dividend amount three weeks later. What changes?"*

**Answer:** The corporate action record gets a new version with the correct amount. The factor is calculated again, and every adjusted series and stored daily return from the ex-date onwards is calculated again. Customer cash is a separate question.

If we paid the wrong dividend into wallets, that is a ledger correction with a reversing entry, a correct entry and a notice to the customer. We would also record that the earlier returns were published with the old data. That is the bitemporal question that comes next.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just get adjusted prices from the vendor?"*

**Answer:** Use them as a second check, not as the truth. Vendors adjust in different ways (some ignore dividends, some adjust at different times) and they change history without telling you. If our performance numbers change, we must explain exactly why, and that needs our own events and factors.

---

### Q25. What is a bitemporal security master, and why would a fund need one?

> **The idea:** Facts have two dates: when they were true, and when you learnt them. Keeping both lets you rebuild exactly what you published.

**Short answer:** A **bitemporal** record stores two times for every fact.
- **Valid time** is when the fact was true in the real world ("the ticker was VINDGL from month 2, day 10").
- **Transaction (system) time** is when **we recorded** it ("we recorded this on day 13").

With both, you can answer "what was true on day 10?" You can **also** answer "what did we **believe** on day 10 when we calculated the NAV?" Funds need this for published numbers: NAVs, factsheets, client reports and regulatory filings. These must be **rebuilt exactly as they were**, even after data is corrected.

**Full answer:**

A history book with several editions. The book says what happened in 1850 (valid time). The edition tells you what historians believed in 1950 or in 2020 (transaction time). A good library keeps every edition.

**An example.** The fictional **Vindhya Logistics** renamed itself Vindhya Global and changed its ticker from **VINDLG** to **VINDGL**. This started on **day 10** of month 2 in year 2, a Friday ([Chapter 4](#fin-security-master) tells how this broke history for 3,100 customers).

The feed simply started sending prices for VINDGL that day. Operations recorded the change (same instrument, new ticker) on **day 13**, the next Monday. Also, a bond's coupon rate (yearly interest) was loaded as 6.5% on day 1 and corrected to 5.6% on day 20.

| Instrument | Attribute | Value | Valid from | Valid to | Recorded from | Recorded to |
|---|---|---|---|---|---|---|
| Vindhya | Ticker | VINDLG | Year 1 | Day 10 | Year 1 | ∞ |
| Vindhya | Ticker | VINDGL | Day 10 | ∞ | Day 13 | ∞ |
| Bond X | Coupon | 6.5% | Issue date | ∞ | Day 1 | Day 20 |
| Bond X | Coupon | 5.6% | Issue date | ∞ | Day 20 | ∞ |

Now the queries:

| Question | Valid time | Transaction time | Answer |
|---|---|---|---|
| What was the ticker on day 11? | Day 11 | Now | VINDGL |
| What did we think it was on day 11? | Day 11 | Day 11 | VINDLG (we hadn't recorded the change yet) |
| What coupon did the day-15 NAV use? | Day 15 | Day 15 | 6.5% (wrong, but it's what we used) |
| What should the day-15 NAV have used? | Day 15 | Now | 5.6% |

Anita's team needs exactly the last two rows to decide whether a NAV error passed the correction limit (Tier 1, Q8). They rebuild the published NAV, calculate the corrected NAV and compare.

**On Azure.** Azure SQL **temporal tables** record transaction time automatically. Add `ValidFrom` and `ValidTo` columns for valid time, and index on instrument plus both date ranges.

> 🔗 **Deep dive:** [Chapter 4](#fin-security-master) builds the security master, including the ticker-as-primary-key crisis and the clean vs dirty bond price mix-up.

**What great candidates add:**
- **Corrections are new rows**, not edits. Close the old row's transaction time and insert the new one. Ledgers work this way too (Q21).
- Not everything needs two times. Reference data that affects published numbers does; a screen setting does not. Using it everywhere makes every query harder.

**Red flags:**
- Overwriting reference data in place.
- "We have audit logs" as a substitute: logs record changes, but they don't make "as known at" queries easy.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "The bond's price was treated like a stock price. What's the difference, and where does it live in the master?"*

**Answer:** Bonds are usually quoted at a **clean** price, as a percentage of face value (the amount repaid at the end), without the interest built up. The buyer pays the **dirty** price: clean plus interest since the last coupon (interest payment).

Take ApexWealth's 50 **Kaveri Power 6.00% 2031** bonds ($50,000 face, coupon paid twice a year). The clean price is **101.25**, and settlement is 55 days after the last coupon (30/360, a rule for counting days).
- Clean value: $50,000 × 101.25% = **$50,625.00**.
- Interest built up: $50,000 × 6% ÷ 2 × 55 ÷ 180 = **$458.33**.
- Dirty value: **$51,083.33**.

The engine built for shares valued them at 50 × $101.25 = $5,062.50. The security master stores the quote style, coupon, payment frequency and day-count rule for each instrument, with both times. So the valuation engine knows to add interest and how.

**Interviewer / Chief Risk Officer follow-up:** *"Isn't this expensive to query?"*

**Answer:** It costs more than a single current row. So serve the usual case ("current, as known now") from a projection or view, and use two-time queries for NAV, restatement (correcting published figures) and audit jobs.

The cost is storage and some query complexity. The other choice is being unable to explain a number you published.

---

### Q26. Design the daily NAV pipeline for a mutual fund. What can go wrong around the cut-off and the valuation point?

> **The idea:** A NAV is one snapshot taken at a fixed time. Every input and every order must be on the correct side of that moment.

**Short answer:** NAV is a **pipeline with a deadline**:
1. lock the day's trades and money in and out;
2. apply corporate actions;
3. take **one snapshot** of prices and FX rates at the valuation point;
4. calculate income and expense **accruals** (amounts building up);
5. value assets and liabilities;
6. process buy and sell orders received **before the cut-off** at today's NAV;
7. run tolerance (error limit) checks, get **approval**, then publish.

What goes wrong: inputs from different times, missed accruals, old or missing prices, and orders on the wrong side of the cut-off. ApexWealth's year 2 NAV was late and wrong for all three reasons.

**Full answer:**

A restaurant counts its stock at the end of the day. You count everything at the same moment, subtract what you owe suppliers, and only then decide what each partner's share is worth. Counting the fridge at noon and the freezer at midnight gives a number that was never true.

```mermaid
flowchart TB
  T["1 · Lock trades and capital activity"]
  CA["2 · Apply corporate actions"]
  SNAP["3 · Valuation snapshot<br/>prices and FX at one time"]
  ACC["4 · Accruals<br/>interest, dividends, fees"]
  VAL["5 · Value assets and liabilities"]
  CHK["6 · Tolerance checks<br/>vs benchmark and yesterday"]
  NAV["7 · Strike NAV per unit"]
  SUBS["8 · Apply orders before cut off<br/>issue and cancel units"]
  SIGN["9 · Four eyes sign off"]
  PUB["10 · Publish"]
  T --> CA --> SNAP --> ACC --> VAL --> CHK --> NAV --> SUBS --> SIGN --> PUB
```

**ApexWealth's three mistakes, with numbers.**

1. **FX rate taken at the wrong time.** On day 120 the Apex Balanced Growth Fund held Indian shares worth **₹1,218,000,000**. The policy says to convert at the 16:00 ET fix (official rate) of **₹87.00**, which gives **$14,000,000.00**. The rate file did not arrive, and the job used the 09:00 Friday rate of **₹85.70** instead. That valued them at **$14,212,368.73**: **$212,368.73** too high, or about **$0.0531** per unit on 4,000,000 units.
2. **A missed fee accrual.** The 0.75% a year management fee is about **$880 a day**. After a move to a new custodian system on day 90, the accrual job ended "successfully" with no rows. So on day 120 the fund was missing **$26,750** of fee liability.
3. **Ignoring the cut-off.** The order rule calculated the trade date in UTC. 16:00 ET is 20:00 UTC, so orders placed between 16:00 and 20:00 ET still counted as Thursday. After Lumora Health's good results at 16:20, the app accepted **$1,500,000** of purchases at Thursday's price. (Indian schemes have their own cut-offs, **3:00 p.m.** for most and **1:30 p.m.** for liquid and overnight funds; check the current SEBI rules.)

The first two together made net assets **$43,039,118.73** instead of **$42,800,000.00**. The NAV per unit was **$10.7598** instead of **$10.7000**: **+0.56%**, above the fund's 0.50% error limit. [Chapter 5](#fin-portfolio-nav) rebuilds the whole event.

**The NAV day, illustrated:**

```mermaid
gantt
  title Apex Balanced Growth Fund NAV day, illustrative times
  dateFormat HH:mm
  axisFormat %H:%M
  section Orders
  Accept orders before 16.00 ET cut off :o1, 09:00, 420m
  section Valuation
  Market close and price snapshot :v1, 16:00, 15m
  FX fix at valuation point :v2, 16:00, 15m
  Accruals and corporate actions :v3, 16:15, 30m
  Tolerance checks and exceptions :v4, 16:45, 30m
  section Release
  Four eyes sign off :r1, 17:15, 30m
  Publish NAV by 18.00 :r2, 17:45, 15m
```

**The controls ApexWealth added:**

| Control | Catches |
|---|---|
| One `SnapshotId` on every price and FX rate used; the job refuses inputs from another snapshot | Inputs from different times |
| A schedule for each fee and income item, with a daily "added vs expected" check | Missed accruals |
| A limit on NAV change compared with the benchmark, for example ±0.50% unexplained (illustrative, matching the fund's error limit) | Large errors from any cause |
| Order times from the server, and the money-received time from the bank | Cut-off breaks |

**What great candidates add:**
- You must be able to **run the pipeline again** for any past date with the inputs as they were known then (Q25). That is how you measure an error.
- **Late is better than wrong.** A missed publication time must be reported in many places, but a wrong NAV costs money and trust. The runbook (written steps) should say who can delay publication and how.

**Red flags:**
- "We take the latest price when the job runs."
- Accruing fees only on payment date.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A price vendor is down at 16:00. Do we publish?"*

**Answer:** Use the second vendor under the pricing policy, which says which sources are allowed and in what order. If neither has a price for some holdings, the valuation committee uses the policy's **fair value** method (a reasoned estimate).

It is written down and approved, and the exception goes into the approval pack. If too much of the fund cannot be priced with confidence, we delay publication and tell people. We do not publish a guess.

**Interviewer / Chief Risk Officer follow-up:** *"Why not compute NAV continuously, in real time?"*

**Answer:** We can calculate an **estimated** value during the day for monitoring. But the dealing NAV must be fixed at the set valuation point, because the fund documents and regulations say investors trade at that price.

A price that moves all the time would let investors choose their moment, and forward pricing exists to prevent exactly that.

---

### Q27. A customer's app shows +12% but the fund factsheet shows +7% for the same year. Explain TWR vs MWR and what you would show each audience.

> **The idea:** One return measures the fund and the other measures the customer's own experience. Both can be correct and still differ.

**Short answer:**
- The factsheet shows the **time-weighted return (TWR)**: how the fund did, whatever time investors added money.
- The app shows the customer's **money-weighted return (MWR)**: the internal rate of return on **their own** cash movements. So it is higher if they added much money just before a good period.
- Both are correct. GIPS requires **TWR** for composites and pooled funds. It allows MWR only in specific cases (the firm controls external cash movements and the fund is closed-end, fixed-life, fixed-commitment or illiquid).
- Show TWR as "fund performance" and MWR as "your return", clearly labelled, side by side.

**Full answer:**

Think of the average speed of a bus (TWR) and your average speed as a passenger who got on halfway (MWR). If you got on just before the motorway, your average is higher than the bus's.

**The year 2 numbers.** The Apex Balanced Growth Fund's NAV per unit went from $10.00 at launch to $9.50 on day 60 and $10.70 on day 120. A typical customer:

| Day | Event | Units | NAV | Customer's value |
|---|---|---|---|---|
| 0 | Invests $10,000 | +1,000 | $10.00 | $10,000.00 |
| 60 | Value before top-up | 1,000 | $9.50 | $9,500.00 |
| 60 | Tops up $7,600 after a "markets dipped" push | +800 | $9.50 | $17,100.00 |
| 120 | Value | 1,800 | $10.70 | $19,260.00 |

- **TWR** = (9.50 ÷ 10.00) × (10.70 ÷ 9.50) − 1 = 0.95 × 1.126316 − 1 = **+7.00%**. That's the factsheet.
- **MWR** solves $10,000 × (1 + r) + $7,600 × (1 + r)^0.5 = $19,260, giving r = **+12.12%** for the period. The app showed this as "+12%".
- A quick check with **Modified Dietz**: gain ÷ average invested = $1,660 ÷ ($10,000 + $7,600 × 0.5) = $1,660 ÷ $13,800 = **+12.03%**.

The customer's $1,660 gain came mostly from the $7,600 that went in at the low point, just before the good half. Their own return really is higher than the fund's. If they had added the $7,600 before a bad half, their MWR would be **below** 7%.

| | TWR | MWR |
|---|---|---|
| Answers | How did the manager do? | How did my money do? |
| Affected by deposit timing | No | Yes |
| GIPS | Required for composites and pooled funds | Allowed only in specific cases |
| ApexWealth shows it | Factsheet, fund page, marketing | Customer's own portfolio page |

**What ApexWealth changed.** The app now shows "Fund performance: +7.0% (time-weighted)" and "Your return: +12.1% (money-weighted)", with a one-line explanation and the dollar gain. Complaints stopped, because the numbers no longer seemed to disagree.

**What great candidates add:**
- Do not annualise MWR for periods under a year. Showing +2% in one month as "+27% a year" is misleading.
- Fees: show both **after** fees to the customer, and the factsheet should say whether it is before or after fees.

**Red flags:**
- "One of the numbers must be a bug."
- Showing MWR in marketing material for a pooled fund.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Marketing wants to show customers' average MWR because it's higher. Can they?"*

**Answer:** Not as the fund's performance. Fund performance in marketing must follow the rules that apply and, if ApexWealth claims to follow GIPS, be shown as TWR for the pooled fund. An average of customer MWRs shows the customers' timing, not the manager's skill, and showing it as performance would mislead.

Compliance must approve any performance claim, so I would send this to Rekha's team.

**Interviewer / Chief Risk Officer follow-up:** *"How do you compute MWR for 200,000 customers every night?"*

**Answer:** It is an IRR for each customer over their cash movements, solved by repeated guessing. It uses Newton's method, with a bisection fallback. The reason is that IRR can have no answer or several answers for unusual cash patterns.

The work splits easily by customer, so it can run in parallel. Store daily values and cash movements, calculate on demand for the period the customer picks, and cache common periods. It is a batch job of minutes, not hours.

---
## Portfolio construction

**The candidate:** "We tested all three services, and each one is correct."

**Prakash:** "I believe you. And what do they do together, on the same morning?"

**The candidate:** "Nobody has looked at that yet."

### Q28. What is portfolio drift, and how should a robo-advisor decide when to rebalance?

> **The idea:** Markets move, so a portfolio slowly stops matching its target. Trading costs money, so you need a rule for when the gap is big enough.

**Short answer:**
- **Drift** is how far a portfolio's real weights have moved from its **target** weights, because some assets rose more than others.
- **Rebalancing** sells what is too high and buys what is too low to get back to target.
- The main policies are **calendar** (for example every quarter), **threshold bands** (when any asset drifts more than, for example, 5 percentage points). The third policy is **hybrid** (check on a schedule, trade only if outside the band).
- Good engines use **cash movements first** (deposits, withdrawals, dividends), skip tiny trades and consider **tax** and **trading costs**. Every trade has a cost. The goal is to stay close to the target risk, not to be perfect.

**Full answer:**

Think of driving in a lane. You do not turn the wheel every time the car moves one centimetre. You correct when you get near the line. The bands are the lane markings.

**An example with numbers.** A customer's target is **60% shares, 40% bonds** on **$100,000**. After shares rise, the portfolio is:

| Asset | Target | Actual value | Actual weight | Drift |
|---|---|---|---|---|
| Equities | 60% | $68,000 | 68% | +8 points |
| Bonds | 40% | $32,000 | 32% | −8 points |
| **Total** | | **$100,000** | | |

With a ±5-point band, shares are outside it, so the engine rebalances: **sell $8,000** of shares and **buy $8,000** of bonds to get back to $60,000 and $40,000.

Suppose the customer deposits **$5,000** that day. The engine first puts all of it into bonds. The new total is $105,000, so the target is $63,000 shares and $42,000 bonds. Now it only needs to sell **$5,000** of shares and buy **$5,000** more bonds. Selling less means lower costs and fewer taxable gains.

```mermaid
flowchart TB
  START["Daily check per portfolio"]
  CF["Use cash flows first<br/>deposits, withdrawals, dividends"]
  DRIFT{"Any asset outside its band"}
  TAX["Tax aware trade selection<br/>prefer lots with losses or long term gains"]
  MIN{"Trade above minimum size"}
  ORD["Generate orders"]
  SKIP["No trade today"]
  START --> CF --> DRIFT
  DRIFT -->|"Yes"| TAX --> MIN
  DRIFT -->|"No"| SKIP
  MIN -->|"Yes"| ORD
  MIN -->|"No"| SKIP
```

| Policy | Strength | Weakness |
|---|---|---|
| Calendar | Simple, predictable | Trades when not needed; misses large moves between dates |
| Threshold band | Trades only when needed | Can trigger many portfolios at once after a big market move |
| Hybrid | A balance of both | More settings to adjust |
| Cash-flow only | Almost no selling | Cannot fix large drift without large money movements |

**What great candidates add:**
- Bands can be **relative** (±20% of the target weight, so ±12 points for a 60% target and ±1 point for a 5% holding) or **absolute**. Relative bands stop small holdings from being ignored.
- After a big market move, a band policy triggers **most portfolios at once**. That leads to the crisis in the next question.

**Red flags:**
- "Rebalance every day to exact targets."
- Ignoring taxes and costs.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "What's the risk of not rebalancing at all?"*

**Answer:** The portfolio's risk slowly rises during a long period of rising share prices, exactly when customers least expect a fall. A 60/40 portfolio left alone through a long rise can become 80/20, with much more risk than the customer chose.

That is a suitability problem (the investment no longer fits the customer) as well as a performance problem, because the customer's risk profile says 60/40.

**Interviewer / Chief Risk Officer follow-up:** *"How would you test a change to the bands?"*

**Answer:** Backtest (try on past data) the new bands with past prices and realistic cash movements. Measure how far portfolios stay from target, how much they trade, costs and taxes, and compare with the current bands.

Then release to a small share of portfolios and watch. Nisha owns the model. Engineering owns making the backtest use the same code as production.

---

### Q29. The rebalancer sold every portfolio at once at 09:30 and moved the price. How do you execute a rebalance across 182,000 accounts?

> **The idea:** If every account trades at once, you move the price against yourself. Cancel buys against sells first, then send only what's left, over time.

**Short answer:** Separate **deciding** from **executing** (carrying out).
1. Create each portfolio's target trades.
2. **Net** them across portfolios (one customer's sell is another's buy).
3. **Cross** (match internally) what you can.
4. Send only the **net** quantity to the market as **block orders**. An execution algorithm works them over time. It limits your share of market volume and avoids the wide spreads at the open.
5. **Allocate** fills back to portfolios fairly, at the **same average price**, under a written allocation policy.

The burst of market orders at 09:30 paid the widest spreads of the day, and was large compared with the stock's volume.

**Full answer:**

A supermarket chain restocks 1,000 shops. It does not send 1,000 vans to the same farm at 6 a.m. It adds up the orders, subtracts stock that can move between shops, and buys the difference steadily.

**ApexWealth's year 2, month 9 crisis.** After a strong quarter, 141,000 of the robo-advisor's 182,000 accounts held too much of the fictional Larkspur Total US Equity ETF (LRKUSE). At 09:30 the rebalancer sent each account's sell as its own market order, when there are few orders and spreads are widest.

At the same time the deposit job bought LRKUSE for 41,000 other accounts. The sells filled at an average of **$89.19**, while the arrival price was **$90.00**. The morning cost customers **$1,206,600** in all. Every account sold low because of its own selling.

**The same day, netted, for LRKUSE:**

| Step | Quantity |
|---|---|
| Sells generated across overweight accounts | 1,260,000 shares |
| Buys generated by deposits | 310,000 shares |
| **Net to the market** | **950,000 shares sell** |
| LRKUSE average daily volume | 12,000,000 shares |
| Net as a share of a day's volume | about 7.9% |

Match the 310,000 shares of buys against sells (inside one block, at one average price, under a documented policy). This removes about a quarter of the market impact (price movement caused by your own trading) before any order leaves ApexWealth.

The other 950,000 shares, with a **5% participation cap** (at most 5% of the day's volume, 600,000 shares a day), take about a day and a half. At 10% (1,200,000 a day), they take most of one day.

Nisha's model decides which is better, based on how urgent the drift is.

```mermaid
flowchart LR
  P["182,000 accounts<br/>target trades"]
  N["Netting by instrument"]
  X["Internal cross<br/>matched buys and sells"]
  B["Block orders<br/>net quantity only"]
  E["EMS algorithm<br/>participation cap, avoid the open"]
  V["Broker and venues"]
  A["Allocation<br/>same average price to all"]
  P --> N --> X
  N --> B --> E --> V
  V --> A
  X --> A
```

**Allocation.** Suppose the block sells 950,000 LRKUSE at an average of **$89.91** (illustrative). Every account in it gets **$89.91**. If only 760,000 fill today, each account gets 80% of its sell at that price. The allocation rule is written **before** trading, so no customer is favoured.

> 🔗 **Deep dive:** many requests at one moment is the same problem as a flash sale. The System Design track's [thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) shows how to smooth it. [Chapter 6](#fin-rebalancing-risk) tells ApexWealth's rebalancing story.

**What great candidates add:**
- Internal crossing must be **fair and disclosed** (told to customers), priced at an independent reference such as the NBBO midpoint, and checked by compliance. ApexWealth's year 3 crossing engine does this ([Chapter 8](#fin-matching-engine)).
- Under US T+1 and Rule 15c6-2, allocations for covered trades must be done on the trade date. So the allocation engine runs during the day, not overnight.

**Red flags:**
- "Just send them all at the open; the market is liquid."
- Allocating fills by who placed the order first.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A portfolio's sell is only 60% filled at day end, and the market falls overnight. Who bears that?"*

**Answer:** The portfolio, under a policy told to customers in advance. Rebalancing tries its best over a stated time period. It does not promise to trade at one exact moment.

What we must avoid is **unfairness**: every portfolio in the block gets the same fill percentage and price. If the system failed (for example, a bug stopped the algorithm), that is our error. We would pay portfolios the difference compared with what the algorithm should have achieved.

**Interviewer / Chief Risk Officer follow-up:** *"How would you know the market impact was lower after the fix?"*

**Answer:** Transaction cost analysis (measuring trading costs). Compare each block's average price with the arrival price (mid at decision time) and with the day's VWAP. Then compare these costs before and after the change, in similar market conditions. The rebalancer's cost per $1,000 traded is a number I would show Anita every month.

---

### Q30. Explain tax-loss harvesting and the US wash-sale rule. How did a robo-advisor manage to trigger wash sales by itself?

> **The idea:** You can sell at a loss to save tax, but not if you buy the same thing back too soon. Automatic buys can do that without anyone noticing.

**Short answer:**
- **Tax-loss harvesting** sells a holding at a loss to use the loss for tax. It then buys a **similar but not "substantially identical"** investment, so the portfolio's exposure hardly changes.
- The US **wash-sale rule** removes the loss if substantially identical securities are bought **within 30 days before or after** the sale (a 61-day window). This includes buys in a spouse's account or an IRA (a US retirement account).
- The removed loss is added to the basis (cost) of the replacement shares.
- A robo-advisor triggers wash sales **by itself** through dividend reinvestment, scheduled deposits and rebalancing buys inside the window.
- The UK and India have different rules, so check the current rules in each country.

**Full answer:**

You return a jumper to a shop for a refund, then buy the same jumper back the next day. The tax office says that was not really a return.

**An example with numbers.** A customer holds **100 shares** of a fictional index fund, **Corvane US Equity ETF (CRVETF)**, bought at **$120**, now **$100**. The engine sells all 100, making a **$2,000 loss**, and buys a different fund that follows a different index.

Then three things happen within 30 days:

| Day | Event | Wash-sale effect |
|---|---|---|
| 0 | Sell 100 CRVETF at $100, loss $2,000 | Loss realised |
| 10 | Dividend reinvestment buys 5 CRVETF at $102 | 5 of 100 shares are replaced: **$100** of the loss is disallowed |
| 18 | The customer's IRA at ApexWealth buys 20 CRVETF in its own rebalance | 20 more shares replaced: **$400** more disallowed |
| 31 | Window closes | $1,500 of the loss stands |

For the 5 shares in the taxable account, the $100 removed loss is added to their cost: $102 + $20 = **$122** a share. For the IRA purchase, the removed loss usually cannot be recovered through cost basis; check the current IRS guidance.

This is not tax advice. It is why the engine must see all the accounts.

```mermaid
timeline
  title The 61-day wash-sale window around the day 0 sale
  Day minus 30 to day minus 1 : Buys here can also wash the sale
  Day 0 : Sell 100 CRVETF at a 2,000 loss
  Day 1 to day 30 : Dividend reinvestment, deposits, IRA rebalances and the rebalancer must not buy CRVETF
  Day 31 : Window closed, CRVETF can be bought again
```

**ApexWealth's year 2, month 9 crisis.** The harvesting engine, the dividend reinvestment job and the rebalancer were three separate services. Each was correct on its own. Together they bought back the harvested funds within days.

The IRA rebalancer did not know the taxable account existed. Across 23,000 harvested accounts, wash sales removed about **$1.87M** of the **$9.2M** in harvested losses.

**The fix:**

| Control | How |
|---|---|
| **Wash-sale lock** per household and security | After a harvest, a lock ending 30 days later blocks buys of that security and its "substantially identical" group in every account in the household |
| **Substitute pairs** | Each fund has an approved replacement for the window; dividends and deposits go there |
| **One place to decide** | Harvesting, reinvestment and rebalancing all ask the same lock service before buying |

No simple published rule says whether two funds that follow **different** indices are "substantially identical". ApexWealth's tax advisers choose the pairs, and the system enforces them.

**Other countries.** The UK matches a sale with shares bought in the **30 days after** it, before the section 104 pool, with a similar effect. India is different again. Check the current rules in each country.

**What great candidates add:**
- The lock is an **invariant across services**. So it needs one shared service or a shared table with a unique constraint, not three copies of the logic.
- The benefit of harvesting depends on the customer's tax situation. So it should be **opt-in** (the customer chooses it), with clear explanations.

**Red flags:**
- "Wash sales only apply if the customer buys back manually."
- Ignoring IRA and spouse accounts.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer has accounts at another broker too. Can we prevent wash sales there?"*

**Answer:** No, we cannot see those accounts. We can prevent wash sales across everything we hold for the household. The terms must say clearly that buys elsewhere may remove the loss and that the customer is responsible for those. Our tax reports show only what we know.

**Interviewer / Chief Risk Officer follow-up:** *"The lock service is down. Do we stop dividend reinvestment?"*

**Answer:** Reinvest into the **substitute** fund, or keep the cash, until the lock service is back. Fail safe, not fail open (when unsure, block). A day of uninvested dividends costs very little. Many removed losses cost customers real money and cause complaints.

---

### Q31. Design pre-trade compliance for a fund. How do you stop a concentration limit breach before it happens?

> **The idea:** Check the rule against what the fund will look like after the trade, not only what it holds now. Waiting orders count too.

**Short answer:** Every order goes through a **pre-trade compliance engine**. It checks the fund's rules against the **expected position after the trade**: current holdings, plus **open orders**, plus this order. Rules come from the prospectus (the fund's official document), regulation and internal policy: limits per company and per industry, restricted lists, banned instruments, liquidity and cash.

**Hard** rules block. **Soft** rules warn and need an approved override with a reason. A market move can push a fund over a limit without any trade (a **passive breach**).

So you also run the same rules **after trading**, every day.

**Full answer:**

An airline checks weight and balance. Before you load the next pallet, you calculate where the balance point will be **after** loading. You count pallets already on the forklift, not only what is in the plane now.

**ApexWealth's year 2, month 9 crisis.** The Apex Balanced Growth Fund's prospectus limits one company to **10% of net assets**. The rebalancer bought $500,000 more of Lumora Health (LUMORA), from $4,200,000 to $4,700,000. The check divided by the morning's net assets of $50,000,000 and saw **9.40%**.

But $3,500,000 of redemptions (money leaving), known since 11:00, made the real total $46,500,000. So the trade made a **10.11%** breach. The expected position must be divided by the expected total too.

The second gap is **open orders**. After the first fix, on the same $46,500,000 fund, the limit is $4,650,000:

| Item | Value |
|---|---|
| Current LUMORA holding | $4,200,000 |
| Open LUMORA buy order already at the broker, which passed alone: $4,500,000 = 9.68% | $300,000 |
| New LUMORA buy order, which also passes alone: $4,500,000 = 9.68% | $300,000 |
| **Projected post-trade** | **$4,800,000 = 10.32%** |

Each order, checked only against current holdings, gives $4,500,000 and passes. Checked against the **expected** position including the open order, the new one is clearly blocked. The largest new order that fits is $4,650,000 − $4,500,000 = **$150,000**.

```mermaid
flowchart TB
  O["New order"]
  POS["Projected position<br/>holdings plus open orders plus this order"]
  R1{"Restricted list"}
  R2{"Issuer and sector limits"}
  R3{"Cash and liquidity"}
  HARD["Hard block<br/>with the rule and numbers"]
  SOFT["Soft warning<br/>override needs approval"]
  PASS["Release to EMS"]
  O --> POS --> R1
  R1 -->|"Hit"| HARD
  R1 -->|"Clear"| R2
  R2 -->|"Hard limit"| HARD
  R2 -->|"Soft limit"| SOFT
  R2 -->|"Clear"| R3
  SOFT --> R3
  R3 -->|"Fail"| HARD
  R3 -->|"Pass"| PASS
```

**Design points:**

| Point | Why |
|---|---|
| Rules are **data**: a rule ID, expression, limit, hard or soft, start and end dates, source document | Compliance can change rules without a new release, and every result names the rule |
| The expected position includes **open orders and unsettled trades** | Closes the two-orders gap |
| Checks run **one at a time per fund and company**, or use a reservation, like the wallet hold | Two orders at once cannot both pass the last $150,000 of room |
| Every check result is stored with its inputs | An auditor can see why an order passed |
| A **post-trade** daily run on closing prices | Catches passive breaches, which usually have a time limit to fix under the fund's rules |

**What great candidates add:**
- The concurrency problem is **the same** as the wallet double-spend in Q17: two checks read the same remaining room. The fix has the same shape: reserve the room in one atomic step.
- Limits often use **look-through** (the shares inside an ETF count towards company limits) and **company groups** (a parent company and its subsidiaries). The security master must provide company LEIs and parent links ([Chapter 4](#fin-security-master)).

**Red flags:**
- Checking only current holdings.
- No post-trade monitoring.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "LUMORA rallies 10% overnight and the fund is now at 10.5%. Did we breach?"*

**Answer:** That is a **passive** breach: no trade caused it. Most fund rules and regulations treat it differently from a breach caused by a trade. The manager must bring the position back within a set time, acting in investors' interests, and must not buy more.

The post-trade run flags it at the morning check. Anita's team decides how to reduce it. The pre-trade engine blocks any more LUMORA buys until the position is under the limit again.

**Interviewer / Chief Risk Officer follow-up:** *"The compliance engine adds 40 ms to every order. The traders want it gone for small orders. Do we agree?"*

**Answer:** No to removing it; yes to making it faster. Pre-trade compliance on a fund is not optional, and "small" orders are exactly how the two-orders breach happened. Calculate the remaining room for each fund and company in advance, keep it in memory and update it on every order and fill.

Then the check is a lookup that takes microseconds. Run the full rules only for orders near a limit. Tier 3 asks the [risk latency](#fin-interview-tier3) question at brokerage level.

---
## Trading platforms

**The candidate:** "The OMS manages orders, and the EMS manages execution."

**Prakash:** "That's what the letters stand for. Now half an order is filled, and the EMS crashes. Who knows what the customer owns?"

**The candidate:** "The OMS knows every fill that was booked. For the rest, the EMS must ask the brokers when it's back."

### Q32. What is the difference between an OMS, an EMS and a smart order router?

> **The idea:** Think of three questions: what does the customer want, how should it be done, and where should it go? The OMS, EMS and router answer one each.

**Short answer:**
- The **OMS (order management system)** is the **system of record** (the official store) for orders. It records them, checks buying power and compliance, tracks their whole life, books fills to accounts and handles allocations.
- The **EMS (execution management system)** **works** orders in the market: execution algorithms, links to venues, live market data and trade quality.
- The **SOR (smart order router)** decides **where** each child order goes, by price, fees, chance of filling and delay.
- The OMS owns "what and for whom". The EMS owns "how". The SOR owns "where".

**Full answer:**

Think of a restaurant. The OMS is the staff at the front who take orders, check the customer can pay and keep the bill. The EMS is the kitchen that cooks. The SOR is the chef who decides which cooking station each dish goes to.

```mermaid
flowchart LR
  APP["Customer apps and advisers"]
  OMS["OMS<br/>system of record, buying power, allocations"]
  PTR["Pre-trade risk and compliance"]
  EMS["EMS<br/>algorithms, parent and child orders"]
  SOR["Smart order router"]
  XE["Internal crossing engine<br/>fractional and odd lots"]
  BRK["Broker FIX gateways"]
  VEN["Exchanges"]
  APP --> OMS --> PTR --> EMS --> SOR
  SOR --> XE
  SOR --> BRK --> VEN
```

A **parent** order of 10,000 LUMORA in the OMS becomes many **child** orders in the EMS (for example 40 pieces of 250). The SOR sends each one to where the price is best. Fills come back up. The OMS adds them into the parent and books them to the customer.

**ApexWealth's year 3 launch crisis.** Vikram's team built one "trading service" that did both jobs. Its execution part retried a timed-out child order. This created an order that the OMS did not know about, and that order's partial fills were never booked.

Splitting the roles gave each a clear invariant: the OMS position is the sum of booked fills, and every child order belongs to a known parent. For example, 40 pieces of 250 went out and 39 are booked. Then the position is 9,750 shares, and somebody asks the broker about the last piece. [Chapter 7](#fin-trading-anatomy) tells the story.

**What great candidates add:**
- In the US, routing must respect the **Order Protection Rule** (Reg NMS Rule 611). The SEC proposed removing it in June 2026, but it is still in force. Best-execution duties such as FINRA Rule 5310 also shape the SOR's logic. Check the current status.
- Pre-trade **market access controls** (SEC Rule 15c3-5) must be under the broker-dealer's direct and exclusive control, before orders reach the market. So they sit between OMS and EMS, not in the app.

**Red flags:**
- "OMS and EMS are the same thing with different vendors."
- Child orders created without a parent in the OMS.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "If the EMS crashes, what does the OMS know?"*

**Answer:** Every parent order and every fill booked so far, because the OMS is the system of record. After restart, the EMS compares its open child orders with the brokers using order status requests. It reports fills it missed and cancels orphan orders (orders with no parent).

Until this is done, the OMS marks the affected parents "status uncertain" and blocks changes to them.

**Interviewer / Chief Risk Officer follow-up:** *"Should we buy or build the OMS?"*

**Answer:** Usually buy or adopt one for standard asset types, and build what makes you different. ApexWealth built its crossing engine and fractional-share handling, which vendors did not support well. The Enterprise Architecture track's [build vs buy chapter](#ea-build-buy) gives a method to decide.

---

### Q33. Explain the FIX session layer. How are sequence gaps detected and recovered?

> **The idea:** Both sides number their messages. A missing number shows a gap, and the receiver asks for those messages again.

**Short answer:**
- A FIX session is a long, ordered conversation between two parties.
- Each side numbers its outgoing messages with **MsgSeqNum (tag 34)**, saved across reconnects within the session's schedule.
- After **Logon (MsgType A)**, both sides send **Heartbeats (0)**, and use **TestRequest (1)** when the line goes quiet.
- If a received number is **higher than expected**, there is a gap. The receiver sends a **ResendRequest (2)** for the missing numbers.
- The sender sends the business messages again with **PossDupFlag (43) = Y** and the original sending time. It replaces admin messages it does not resend with a **SequenceReset (4)** in gap-fill mode.
- A number **lower than expected** without PossDupFlag is a serious error, and the session is ended.

**Full answer:**

Think of numbered pages in a fax. If page 7 arrives after page 5, you phone and ask for page 6 again. If page 3 arrives a second time without "copy" written on it, something is badly wrong.

```mermaid
sequenceDiagram
  participant AW as ApexWealth FIX gateway
  participant BR as Broker FIX gateway
  AW->>BR: Logon, MsgSeqNum 1, HeartBtInt 30
  BR-->>AW: Logon, MsgSeqNum 1
  BR-->>AW: ExecutionReport, MsgSeqNum 2
  Note over AW,BR: Network drops, broker sends 3 and 4, both lost
  BR-->>AW: ExecutionReport, MsgSeqNum 5
  AW->>AW: Expected 3, got 5, gap detected
  AW->>BR: ResendRequest, BeginSeqNo 3, EndSeqNo 4
  BR-->>AW: ExecutionReport, MsgSeqNum 3, PossDupFlag Y
  BR-->>AW: SequenceReset GapFill, MsgSeqNum 4, NewSeqNo 5
  AW->>AW: Now expecting 6, message 5 processed in order
```

| Tag or message | Purpose |
|---|---|
| ResendRequest (35=2), BeginSeqNo (7), EndSeqNo (16) | Ask for a range; EndSeqNo 0 means "to the latest" |
| PossDupFlag (43) | "This may be a repeat of a message you already got, same sequence number" |
| OrigSendingTime (122) | When the original was sent |
| SequenceReset (35=4), GapFillFlag (123), NewSeqNo (36) | Skip over messages not worth resending, such as old heartbeats |

Check the exact field rules against the FIX session specification for your BeginString (FIX.4.4 or FIXT.1.1).

**On .NET.** QuickFIX/n (v1.14.1, packages named `QuickFIXn.*`) provides the session layer, including the saved **message store** that makes resends possible. The store must survive restarts and be on durable storage. A gateway that loses its store cannot resend, and must agree a sequence reset with the other side.

**What great candidates add:**
- Messages that arrive after a gap are **queued**, not processed, until the gap is filled, to keep the order. The ExecutionReport in message 5 might depend on message 3.
- Daily session schedules usually reset numbers to 1 at a set time. An unplanned reset during the day needs a phone call and a check of all open orders.

**Red flags:**
- "TCP guarantees delivery, so gaps cannot happen." (They happen across reconnects and restarts.)
- Processing out-of-order messages immediately.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Our gateway's disk failed and we lost the message store. What now?"*

**Answer:** We cannot meet resend requests. So we contact the broker, and agree a sequence reset. Then we check **every open order** with them, using order status requests and their records, before we accept new orders.

Then we fix the cause: put the store on durable storage that is copied across zones, and test that we can restore it.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just reset sequence numbers on every logon?"*

**Answer:** Because then any message lost during a disconnect is lost for ever: neither side can see the gap. Some low-risk sessions (market data snapshots) do reset at logon. Order sessions should not.

---

### Q34. A FIX resend created duplicate orders. How do PossDup and PossResend differ, and how do you make order entry idempotent?

> **The idea:** A repeated message can look like a new order. You spot repeats by the order's or fill's own ID, not by when it arrived.

**Short answer:**
- **PossDupFlag (43)** marks a **session-level** repeat of a message with its **original sequence number**. The receiver may already have processed it.
- **PossResend (97)** marks a resend by the **application** with a **new** sequence number. The content may repeat an earlier message.
- In both cases the receiver must remove duplicates using **business identity**: **ClOrdID (11)** for orders, **ExecID (17)** for fills.
- The real protection is that the sender **never creates a new ClOrdID when retrying the same intention**, just like an idempotency key (Q19).

**Full answer:**

You send a letter again marked "copy". The receiver checks the reference number on the letter, not on the envelope, to know whether they have already acted on it.

**ApexWealth's year 3, month 1 crisis.** A normal release restarted the FIX gateway for institutions, which kept its sequence numbers only in memory. It came back expecting message 1. The client logged on with 4,813, so the gateway sent a ResendRequest.

The client, correctly, sent the morning's messages again with **PossDupFlag = Y**. These included **46** NewOrderSingle (35=D) messages for orders already accepted. ApexWealth's order system used its own internal ID and never checked ClOrdID, so it created 46 new orders.

Before the kill switch at 10:19, **31** of them had traded a second time: **92,400 shares** in nine stocks. That was about **$3.8 million** of buying that nobody asked for. The same mistake on the sending side (a retry with a new ClOrdID) would have done the same damage.

| Field | Who sets it | Same sequence number? | What the receiver does |
|---|---|---|---|
| PossDupFlag = Y | The session layer during a resend | Yes, the original | Ignore if the sequence number was already processed; otherwise process with care |
| PossResend = Y | The application | No, a new one | Check ClOrdID or ExecID; process only if it is new |
| Neither | A normal message | New | Still check ClOrdID or ExecID, as a second layer of protection |

**The fix:**

| Rule | Why |
|---|---|
| Create the ClOrdID once for each order intention and save it **before** sending | A retry uses it again |
| ClOrdIDs are unique everywhere, not only for one day | No clashes across sessions or days |
| An order with no reply is **queried**, not sent again: OrderStatusRequest, or wait for resend recovery | Find out before acting |
| Incoming ExecutionReports are checked by ExecID in an inbox table (a list of received messages) | Repeats never book a fill twice |
| Buying power is reserved per ClOrdID | A duplicate would fail to reserve |

```mermaid
flowchart TB
  U["Order unacknowledged after restart"]
  Q["Query status using the same ClOrdID"]
  K{"Broker knows the order"}
  ADOPT["Adopt broker state<br/>no new order"]
  SEND["Resend with the same ClOrdID<br/>PossResend Y"]
  U --> Q --> K
  K -->|"Yes"| ADOPT
  K -->|"No"| SEND
```

> 🔗 **Deep dive:** the same habit appears in [Messaging: idempotency, making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless). [Chapter 7](#fin-trading-anatomy) has the full PossDup story.

**What great candidates add:**
- Brokers and venues usually reject a duplicate ClOrdID on an open order, but rules differ. **Do not rely on the other side** to remove duplicates for you.
- Controls for fat-finger and duplicate orders are part of the **market access** controls under SEC Rule 15c3-5. In 2012, Knight Capital lost more than $460 million in about 45 minutes, when its router sent millions of orders nobody intended. That is why the SEC brought its first case under this rule.

**Red flags:**
- "PossDup means it's a duplicate, so drop it." (It might be the only copy you received.)
- Creating a new ClOrdID on retry.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "We've found the 46 duplicates. What do we do for the clients?"*

**Answer:** Cancel the 15 that had not traded. The 31 duplicate trades are ApexWealth's error, so they go to an **error account**, not to the clients. We move the 92,400 extra shares from the client accounts into the error account at their fill prices.

We restore buying power and credit, and close the error positions in the market. Any loss or gain is ApexWealth's. Clients get a clear notice.

Then we hold a review, and tell the regulator if required.

**Interviewer / Chief Risk Officer follow-up:** *"How do you test that this can't happen again?"*

**Answer:** Failure tests with a simulated broker. Stop the gateway between sending and acknowledgement. Cut the network in the middle of a resend.

Restart with and without the message store. Check that the broker side never sees two orders for one intention. Run these tests in CI (the automatic build) on every change to the gateway.

---

### Q35. How should an OMS process ExecutionReports, especially partial fills?

> **The idea:** Orders fill in pieces. Record each fill when it arrives, and count each one only once.

**Short answer:**
- Every ExecutionReport (35=8) carries the current state of the order:
  - **ExecType (150)** says what just happened;
  - **OrdStatus (39)** is the order's status now;
  - **LastQty (32)** and **LastPx (31)** are the latest fill;
  - **CumQty (14)** is the total filled so far;
  - **LeavesQty (151)** is what is still working;
  - **AvgPx (6)** is the average price.
- Fills use **ExecType F (Trade)**.
- Process each report **once** (use ExecID to spot repeats), and book each fill to the ledger when it arrives. Check the rule **OrderQty = CumQty + LeavesQty** while the order is open.
- Never wait for "Filled" before booking anything. An IOC or cancelled order can end with real partial fills.

**Full answer:**

A parcel arrives in three boxes. Each delivery note says "box 2 of 3, total delivered so far, still to come". You sign for each box as it arrives. You do not wait for the last one.

**An example with numbers.** A customer buys **1,000 LUMORA** with a limit of $50.05:

| Report | ExecType | OrdStatus | LastQty | LastPx | CumQty | LeavesQty | AvgPx |
|---|---|---|---|---|---|---|---|
| 1 | 0 New | 0 New | 0 | | 0 | 1,000 | 0 |
| 2 | F Trade | 1 PartiallyFilled | 300 | $50.02 | 300 | 700 | $50.0200 |
| 3 | F Trade | 1 PartiallyFilled | 500 | $50.03 | 800 | 200 | $50.0263 |
| 4 | F Trade | 2 Filled | 200 | $50.05 | 1,000 | 0 | $50.0310 |

AvgPx after report 4: (300 × $50.02 + 500 × $50.03 + 200 × $50.05) ÷ 1,000 = ($15,006 + $25,015 + $10,010) ÷ 1,000 = **$50.031**. Each fill is posted to the ledger and captures part of the buying-power hold (Q18).

```mermaid
stateDiagram-v2
  [*] --> PendingNew
  PendingNew --> New: ExecType 0
  PendingNew --> Rejected: ExecType 8
  New --> PartiallyFilled: ExecType F, CumQty below OrderQty
  New --> Filled: ExecType F, CumQty equals OrderQty
  PartiallyFilled --> PartiallyFilled: ExecType F
  PartiallyFilled --> Filled: ExecType F, LeavesQty 0
  New --> Canceled: ExecType 4
  PartiallyFilled --> Canceled: ExecType 4, CumQty above 0
  New --> Expired: ExecType C
  PartiallyFilled --> Expired: ExecType C
  Filled --> [*]
  Canceled --> [*]
  Expired --> [*]
  Rejected --> [*]
```

**ApexWealth's year 3 bug.** The first handler only booked fills when OrdStatus was **2 (Filled)**, taking CumQty and AvgPx from that last report. IOC orders that ended **Canceled with CumQty 600** were treated as "nothing happened". So 600 shares stayed at the broker with no customer record, and a reconciliation break appeared the next morning.

**Rules:**

| Rule | Why |
|---|---|
| Check **ExecID** in an inbox table, in the same transaction as the ledger posting | Repeats never book twice |
| Book on **ExecType F**, using LastQty and LastPx | Every fill is counted when it happens |
| **CumQty** only goes up; ignore reports with a lower CumQty than already seen | Messages in the wrong order do no harm |
| Handle **TradeCancel (H)** and **TradeCorrect (G)** with reversing and correcting entries | Cancelled (busted) trades do happen |
| Do not use OrdStatus **5 (Replaced)**, deprecated since FIX 4.3 | Use ExecType 5 for replace events |

**What great candidates add:**
- Calculate AvgPx yourself from the fills and compare it with the broker's. A difference is a break to investigate, not something to overwrite.
- Execution reports for one order should be processed **in order for that order**. A Service Bus session keyed by the ClOrdID chain or OrderID does this ([Service Bus sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer)).

**Red flags:**
- "We wait for Filled."
- Using ExecType 1 or 2 for fills; these do not exist in current FIX. Fills are F.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "The broker busts a fill of 200 LUMORA an hour later. What happens to the customer?"*

**Answer:** A TradeCancel arrives for that ExecID. We post a reversing entry for the 200 shares and their money, adjust CumQty and AvgPx, restore buying power and tell the customer. If the customer had already sold those 200 shares, they are now short in a cash account (they sold shares they do not have).

This is a risk case for Prakash's team. It is usually decided in the customer's favour if the cancellation was not their fault.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just poll the broker for order status instead of handling every report?"*

**Answer:** Polling (asking again and again) misses the order of events (which fill happened at what price). It also delays the customer's view and buying power, and floods the broker. ExecutionReports are the record. Status queries are only for recovery.

---

### Q36. A customer amends an order while it is being filled. How do cancel/replace requests and their races work?

> **The idea:** A change request and a fill can cross each other on the way. The old terms stay in force until the broker confirms the new ones.

**Short answer:**
- A change to an order is an **OrderCancelReplaceRequest (35=G)** with a **new ClOrdID** and **OrigClOrdID (41)** pointing to the current one.
- The broker replies with **ExecType E (PendingReplace)**, then **ExecType 5 (Replaced)**, or with an **OrderCancelReject (35=9)** if it is too late.
- The race: fills can arrive **while the replace is waiting**, on the old terms. The new quantity may now be **less than what is already filled**.
- The OMS must keep the **chain** of ClOrdIDs, and apply fills to the order whichever ClOrdID they use. It changes the terms only when the Replaced report arrives.

**Full answer:**

You phone a restaurant to change your order from three pizzas to two while they are already cooking. They might say "done", "too late, two are already out of the oven" or "two are already delivered, so you're finished".

```mermaid
sequenceDiagram
  participant OMS as ApexWealth OMS
  participant BR as Broker
  OMS->>BR: NewOrderSingle ClOrdID A1, buy 1,000 LUMORA limit 50.00
  BR-->>OMS: ExecutionReport New, A1
  OMS->>BR: CancelReplace ClOrdID A2, OrigClOrdID A1, quantity 500
  BR-->>OMS: ExecutionReport Trade, A1, LastQty 600, CumQty 600
  BR-->>OMS: ExecutionReport PendingReplace, A2
  BR-->>OMS: ExecutionReport Replaced, A2, CumQty 600, LeavesQty 0, OrdStatus Filled
  Note over OMS: Quantity 500 is below CumQty 600, the order is done with 600 filled
```

**What happened:** 600 shares filled on the old terms before the replace took effect. The new quantity of 500 is less than CumQty, so the order is complete at 600. Venues handle this case in different ways (reject the replace, or treat it as "reduce to what is filled"), so check each partner's trading rules.

**The OMS rules:**

| Rule | Why |
|---|---|
| Keep a chain A1 → A2 → A3 under one OrderID | Fills may use any ClOrdID in the chain |
| While a replace is waiting, use the **stricter** of the old and new terms for buying power | The customer could get either one |
| Only one cancel or replace at a time for each order | Several waiting replaces are where state gets lost |
| An OrderCancelReject makes the previous ClOrdID current again | The original order is still active |

For buying power: when a buy is changed from $50.00 to $51.00, keep the **higher** reservation until Replaced arrives. When the quantity is reduced, keep the **original** reservation until then.

**What great candidates add:**
- A replace may **lose time priority** (your place in the queue) at the venue. Raising the quantity or changing the price usually sends the order to the back. Lowering the quantity often keeps the place. Customers should know this trade-off ([Chapter 8](#fin-matching-engine) covers price-time priority).
- OrdStatus **5 (Replaced)** is deprecated. After a replace, OrdStatus shows the fill state (New, PartiallyFilled, Filled), and ExecType 5 says that a replace happened.

**Red flags:**
- Changing the order's terms when the request is **sent**.
- Dropping fills that reference the old ClOrdID.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A customer cancels, and we tell them 'cancelled' at once. Then a fill arrives. Who owns the shares?"*

**Answer:** The customer, because the fill is real and happened before the cancel took effect. That is why we never say "cancelled" until the broker confirms; the screen shows "cancel requested". If we had told them it was cancelled and they acted on that (sold elsewhere, withdrew cash), we may owe them compensation for our wrong message. The shares are still theirs.

**Interviewer / Chief Risk Officer follow-up:** *"Why not cancel and send a new order instead of replacing?"*

**Answer:** It is allowed, but there is a moment when the old order and the new one might both fill, which doubles the risk. It also always loses the place in the queue. Cancel/replace is atomic at the venue (it happens as one step): one order, one state, one quantity check.

---

### Q37. Market data went stale for 4.1 seconds while prices kept displaying. How do you detect and handle stale market data?

> **The idea:** An old price looks exactly like a new one on screen. Each price needs a time, and the system must act safely when it's too old.

**Short answer:** Check freshness at three levels:
- **feed:** heartbeats and sequence numbers from the data provider;
- **instrument:** time since the last update, compared with what is normal for that instrument;
- **session:** is the market open, halted or paused?

Every price carries its **source and times** (exchange time and receive time). When data is old, the system must **say so** and **reduce what it does safely**. Mark prices as old on screen. Stop stop-order triggers and market orders that depend on them.

It must also tighten collars, and switch to a backup feed. A quiet stock that trades rarely is not stale. A silent feed is.

**Full answer:**

A car's speed dial sticks at 50 km/h while you speed up. A stuck dial that looks normal is worse than a blank one.

**ApexWealth's year 3, month 1 crisis.** NPKIND was rising on news of better company forecasts when the market data connection went quiet for **4.1 seconds** without disconnecting. The feed handler waited 30 seconds for a missing heartbeat, so it noticed nothing.

The cache kept showing the last ask of **$41.20** next to a green "Live" dot. 112 customers sent market orders that filled at an average of **$41.95**. The price-collar check compared them with the same old $41.20.

No alarm sounded, because nothing failed: the cache was "up".

```mermaid
flowchart TB
  FEED["Primary feed handler"]
  HB{"Feed heartbeat and sequence OK"}
  AGE{"Instrument age within its normal range"}
  SES{"Session open, not halted"}
  OK["Price usable<br/>timestamped"]
  STALE["Mark stale<br/>block market and stop orders"]
  FO["Fail over to secondary feed"]
  FEED --> HB
  HB -->|"Yes"| AGE
  HB -->|"No"| FO --> STALE
  AGE -->|"Yes"| SES
  AGE -->|"No"| STALE
  SES -->|"Open"| OK
  SES -->|"Halted"| STALE
```

**The rules ApexWealth added:**

| Rule | Detail |
|---|---|
| Every price carries `ExchangeTime`, `ReceiveTime` and `Source` | Freshness is calculated, never assumed |
| A heartbeat check for the whole feed, for example 500 ms for the share feed (illustrative) | Tells a dead feed apart from a quiet stock |
| A limit for each instrument based on how often it normally updates | A busy stock silent for 2 seconds is suspicious; a rarely traded one is not |
| **Fail closed** for actions: with an old reference price, no market orders, no stop triggers, collars from the last trusted price only | Protects customers and the firm |
| **Fail visible** for screens: show grey with "delayed" and the age | Customers know what they are seeing |

The display cache can be in Azure Managed Redis, with the times stored next to the price. The trading path keeps its own copy in memory and never trusts a value without checking its age.

**What great candidates add:**
- Compare **two sources**. If the main and backup feeds differ by more than a set limit, trust neither for actions.
- Measure staleness as a **metric** (p99 age for each feed) with alerts; the [Observability and SRE track](#sre-story) covers this further.

**Red flags:**
- "If the cache is up, the data is fresh."
- One global staleness threshold for every instrument.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "Blocking market orders during staleness will annoy customers. Why not just warn them?"*

**Answer:** Because a market order based on an old price is exactly when customers lose money and our buying-power checks are wrong. That also risks negative balances for the firm. A few seconds of "temporarily unavailable, try a limit order" is much less harm.

Limit orders can still be accepted, because the customer has set their own price protection.

**Interviewer / Chief Risk Officer follow-up:** *"How do stop orders behave when data comes back?"*

**Answer:** They check again on the **first fresh** price, not on any old prices still in the queue. If that fresh price is already past the stop, they fire at once under the normal rules. Replaying old updates would fire stops on prices that may never have been real. [Chapter 8](#fin-matching-engine) covers the stop engine.

---

## Compliance at scale

**The candidate:** "We screen every customer when they join."

**Prakash:** "And a name that came onto the list this morning?"

**The candidate:** "That person may have joined last year. So the list decides when we screen again, not the customer."

### Q38. How do you run sanctions screening at scale without missing a match or drowning in false positives?

> **The idea:** Names are spelt in many ways, so exact matching misses people. You also have to check again each time the lists change.

**Short answer:**
- Screen **customers** when they join and **again every time a list changes**, and screen **payments** in real time.
- Use **fuzzy name matching** (spelling in other alphabets, word order, nicknames, typing errors), scored with extra details such as date of birth and nationality. Tune it so true matches are almost never missed and analysts are not flooded.
- Treat loading the lists as a **watched pipeline**: version, time, row count and checksum, with an alert if an update is not loaded within hours.
- After each list update, **rescreen only the changes** (a delta rescreen): check all customers against the changed entries.
- Unlike AML monitoring, sanctions has **no minimum amount**: one dollar to a listed person is a breach.

**Full answer:**

A doorman has a list of photos. A very strict one turns away anyone who looks a little similar (false positives). A careless one lets a banned person in (a false negative). And a doorman who never got this morning's new photos is the worst of all.

**ApexWealth's year 1, month 6 audit finding.** A sanctions list publisher changed its file format. The loader read zero new records and ended with success. So for **23 days** new names on the lists were not screened.

Nobody noticed until the partner bank's audit. Rekha had to screen every customer and every payment from the gap again.

```mermaid
flowchart LR
  SRC["Official list publishers"]
  ING["List ingestion<br/>version, checksum, row count"]
  ST["Storage Account<br/>raw lists, immutable"]
  IDX["Screening index<br/>normalised names and aliases"]
  RT["Real-time payment screening"]
  DELTA["Delta rescreen<br/>all customers vs changed entries"]
  Q["Service Bus<br/>alert queue"]
  AN["Analyst review<br/>four eyes on true matches"]
  SRC --> ING --> ST
  ING --> IDX
  IDX --> RT --> Q
  IDX --> DELTA --> Q
  Q --> AN
```

**The numbers, as an example.** ApexWealth had **400,000** accounts at the audit and plans for millions. When a list update adds 150 entries, a delta rescreen of all customers against only those 150 takes minutes with an index of name parts.

A full rescreen still runs from time to time, and after any change to the matching method. For example, once the method learns a second spelling of a name, every old "no match" is an old answer.

| Design point | Detail |
|---|---|
| Lists | The official lists of each area that apply to ApexWealth's licences, for example US, UN, EU, UK and Indian lists; Rekha's team decides which |
| Matching | Fuzzy scoring on name parts plus extra details; the limits are set and documented by compliance |
| **Good-guy list** | A cleared false alarm is remembered for each customer **and list entry**, and checked again when that entry changes |
| Payments | Screen the other party's name in real time, within the time limit of the payment type; for UPI the limit is short, so the index must be in memory |
| Freshness target (SLO) | Alert if any list version is behind the publisher's newest by more than a set number of hours |
| Proof | Store every screening result with the list version used, so an auditor can see what was known at that time |

**What great candidates add:**
- Sanctions also apply to **ownership**: in some rule sets, companies owned by listed people may be covered. That needs ownership data, not only name matching. Check the current rules.
- Measure the matching: how many known name variants in a test set it finds, the number of alerts per day and analyst time per alert. Tuning without measuring only moves the problem.

**Red flags:**
- Exact string matching.
- Screening customers only at onboarding.
- No monitoring of list loads.

**Interviewer / Chief Risk Officer follow-up:** *Prakash asks: "A real-time screen times out during a UPI payment. Do we let it through?"*

**Answer:** No. Sanctions screening fails closed (when unsure, block). The payment is held or declined.

The customer sees a neutral "unable to complete right now" message, never a hint about screening, which could count as tipping off. The payment is retried after the check succeeds. We size the screening service so that timeouts are rare, and we alert on them.

**Interviewer / Chief Risk Officer follow-up:** *"A true match is found on an existing customer with a wallet balance. What does the system do?"*

**Answer:** Freeze the account's ability to move money in the ledger (no withdrawals, transfers or trades). Keep the balance as it is. Send the case to Rekha's team, who decide whether to report it to the authority and whether a licence process is needed.

No money is returned or moved without compliance approval. Every step is recorded in storage that shows any change, because this is exactly what a regulator will ask to see.

---

## Rapid-fire round

Cover the right column and answer in one breath. Prakash's next question is always: "Fine. And why?"

| Question | One-line answer |
|---|---|
| Fix for a read-check-write double-spend? | A conditional update that checks the balance in the same statement. |
| A payment times out? | Mark it Unknown and resolve by status check and settlement file; never pay again with a new reference. |
| Ledger of choice for most FinTechs? | Append-only relational journal with atomic balance projection. |
| Cross-currency entries balance how? | Per currency, through FX position accounts. |
| US lot relief default? | FIFO unless lots are specifically identified. |
| UK share matching order? | Same day, next 30 days, then the section 104 pool. |
| Dividend adjustment factor? | (P − D) ÷ P. |
| GIPS default return? | Time-weighted; MWR only in specific cases. |
| Rebalance without moving the market? | Net, cross internally, block, work over time, allocate at one average price. |
| US wash-sale window? | 30 days before and after: 61 days in all. |
| Pre-trade compliance checks against? | Holdings plus open orders plus this order. |
| FIX gap recovery? | ResendRequest (2); replies with PossDupFlag or SequenceReset gap fill (4). |
| PossDupFlag vs PossResend? | Same sequence number replay vs new sequence number application resend. |
| Dedupe key for orders and fills? | ClOrdID (11) and ExecID (17). |
| Fill ExecType? | F (Trade). |
| Open-order invariant? | OrderQty = CumQty + LeavesQty. |
| Stale data action? | Fail closed for orders, fail visible for display. |

## Where to go next

- [Tier 1](#fin-interview-tier1): debits and credits, decimal money, minor units, card lifecycle, ACH vs card vs UPI and chargebacks.
- [Tier 3](#fin-interview-tier3): matching engines, risk latency, reconciliation at scale and settlement failures, including the LUMORA earnings-gap scenario.
- [Finance glossary and cheat sheet](#fin-cheatsheet) and [the ApexWealth & Trade story](#fin-story).
- Chapters: [payment rails](#fin-payments), [double-entry ledgers](#fin-ledger), [risk, fraud, KYC and AML](#fin-compliance) and [security master](#fin-security-master). Also [portfolio accounting and NAV](#fin-portfolio-nav), [rebalancing and risk](#fin-rebalancing-risk) and [trading platform anatomy](#fin-trading-anatomy). Also [matching engines](#fin-matching-engine) and [pre-trade risk and settlement](#fin-risk-settlement).
- Related tracks: [Databases: concurrency](#db-concurrency) and [Services: idempotency keys for payments](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates). Also [Messaging: the outbox](#messaging-outbox) and [Messaging: Service Bus](#messaging-service-bus). Also [Design Patterns: event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing), [System Design: IDs, locks and clocks](#sd-coordination) and [Enterprise Architecture: data and AI governance](#ea-data-ai).

## Summary

- Make the balance check and the update one atomic step.
- Use idempotency keys, and treat unknown outcomes as a state you resolve.
- Keep raw data and history, so you can rebuild any published number.
- Net and spread orders, and check compliance before trading.
- Deduplicate FIX messages by business IDs, and act safely on old prices.

## Sources

- Microsoft Learn, ledger overview and automatic digest storage: https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview and https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-how-to-enable-automatic-digest-storage
- Microsoft Learn, Azure confidential ledger: https://learn.microsoft.com/en-us/azure/confidential-ledger/overview
- Microsoft Learn, immutable Blob Storage: https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview
- Microsoft Learn, Service Bus sessions and duplicate detection: https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions and https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection
- IRS Publication 550, Investment Income and Expenses (wash sales, basis, lot identification): https://www.irs.gov/publications/p550
- HMRC Capital Gains Manual, share matching rules: https://www.gov.uk/hmrc-internal-manuals/capital-gains-manual/cg51560
- GIPS standards for firms (2020): https://www.gipsstandards.org/wp-content/uploads/2021/03/2020_gips_standards_firms.pdf
- SEBI FAQ on mutual fund applicable NAV: https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727242783639.pdf
- FIX Trading Community, FIX Latest Orchestra repository: https://fixtrading.org/packages/fix-latest-orchestra-repository/
- QuickFIX/n: https://github.com/connamara/quickfixn
- SEC Rule 15c3-5, Market Access Rule: https://www.sec.gov/files/rules/final/2010/34-63241.pdf
- SEC proposal to rescind Rule 611 (June 2026): https://www.sec.gov/rules-regulations/2026/06/s7-2026-20
- FINRA Rule 5310, best execution: https://www.finra.org/rules-guidance/rulebooks/finra-rules/5310
- SEC, Knight Capital Market Access Rule order (2013): https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf
- LULD Plan: https://www.luldplan.com/
- SEC T+1 FAQ (Rule 15c6-2 allocations and affirmations): https://www.sec.gov/exams/educationhelpguidesfaqs/t1-faq
- Larry Harris, *Trading and Exchanges: Market Microstructure for Practitioners* (Oxford University Press, 2003)
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), on logs, idempotence and time
