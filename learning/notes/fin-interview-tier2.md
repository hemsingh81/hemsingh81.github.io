---
title: Interview bank · Tier 2, wallets, tax lots, rebalancing, OMS vs EMS and FIX
track: Finance Domain
date: 2026-12-02
summary: Twenty-two applied FinTech and capital markets design questions, from wallet double-spend, holds, idempotent payment APIs, unknown payment outcomes and multi-currency ledgers to tax lots, adjusted returns, the bitemporal security master, the NAV pipeline, TWR vs MWR, rebalancing, wash sales, pre-trade compliance, OMS vs EMS vs SOR, FIX sessions, PossDup, partial fills, cancel/replace, stale market data and sanctions screening at scale, each with an ApexWealth answer and Chief Risk Officer follow-ups.
---

## In short

This is part 2 of the Finance Domain interview bank: **Q17–Q38**. [Tier 1](#fin-interview-tier1) asked "do you speak the language of money?" Tier 2 asks the harder question: **can you build a system that moves money and trades securities without losing either?** These are the questions where senior engineers show they've handled concurrency, duplicates, late data and regulation in production, or reveal they've only read about them.

The questions cover:

- wallets and ledgers: concurrent transfers and double-spend, holds and available balance, idempotent payment APIs, unknown payment outcomes, event-sourced vs relational ledgers, and multi-currency entries;
- portfolio accounting: tax lots, splits and dividends in historical returns, the bitemporal security master, the NAV pipeline and cut-off, and TWR vs MWR;
- portfolio construction: drift and rebalancing, executing a rebalance without moving the market, tax-loss harvesting and wash sales, and pre-trade compliance;
- trading: OMS vs EMS vs SOR, the FIX session layer, PossDup and duplicate orders, ExecutionReports and partial fills, cancel/replace races and stale market data;
- compliance at scale: sanctions screening.

> **Aha!** In Tier 2, every good answer names **an invariant** and **a race**. The invariant is the thing that must always be true: "a wallet never goes below zero", "every fill is counted once", "a NAV uses one valuation snapshot". The race is how two things happening at once break it. "We use transactions" scores little. "Two $400 transfers read the same $500 balance under READ COMMITTED, so we make the debit a conditional update that checks the balance in the same statement" scores well.

This page is not investment, tax or legal advice. Tax rules differ by country and change; the tax examples are illustrations. Amounts are illustrative.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Invariant thinking** | You state what must always hold, then show where it's enforced. |
| **Concurrency and duplicates** | You assume retries, replays, races and out-of-order messages, and design for them. |
| **Domain precision** | You know the difference between ledger and available balance, TWR and MWR, ClOrdID and OrderID. |
| **Platform depth** | You know the Azure SQL, Service Bus and Event Hubs features that help, and hedge what changes. |
| **Proportionality** | You don't reach for event sourcing or a custom matching engine when a conditional update will do. |

### The answer framework

Same five beats as Tier 1, with an invariant and a race on every step:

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

> **Try this yourself:** answer Damodar Pai's follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic.

---

## Wallets and ledgers

### Q17. A wallet holds $500. Two $400 transfers arrive at the same moment. How do you stop the customer spending the money twice?

**Short answer:** The bug is a **read-check-write race**: both requests read $500, both pass the "balance ≥ $400" check, both write. The fix is to make the check and the debit **one atomic step**. Options, in the order I'd reach for them: a **conditional update** (`UPDATE … SET available = available − 400 WHERE account = @a AND available >= 400`, then check the row count), a **row lock** taken before reading (`UPDLOCK` in Azure SQL, `SELECT … FOR UPDATE` in PostgreSQL), **optimistic concurrency** with a version column and a retry, or a **single writer per account** (a Service Bus session or an actor per account). The journal entry and the balance change must commit in the **same transaction**.

**Full answer:**

The analogy: two cashiers at the same bank both look at your passbook, both see $500, and both hand out $400. The fix is that only one cashier can hold the passbook at a time, or that the passbook itself refuses a withdrawal larger than its balance.

In year 1, month 2, this happened at ApexWealth: a customer with **$500.00** tapped "Send $400" on a phone and again on a tablet, and the two requests reached two API instances **6 ms** apart. `Account.Balance` was a mutable column, and the transfer code did this:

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

READ COMMITTED doesn't prevent this: each statement sees committed data, but nothing stops both reads happening before either write. Raising the isolation level to SERIALIZABLE would, at a cost in blocking and deadlocks.

**The fix ApexWealth shipped.** A balance projection row per account, updated in the same transaction as the journal postings, with the check inside the update:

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

The first transfer's `UPDATE` takes an exclusive lock on the row and reduces it to $100. The second waits for the lock, then re-evaluates the `WHERE` clause against $100, matches no rows, and fails cleanly with "insufficient balance".

> 🔗 **Deep dive:** isolation levels and locking are in the Databases track's [concurrency chapter](#db-concurrency). The System Design track shows the same conditional-decrement trick for inventory in [Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql), and the single-writer option in [A single writer per key with Service Bus sessions](#sd-coordination/h-a-single-writer-per-key-with-service-bus-sessions). [Chapter 2](#fin-ledger) tells the double-spend story.

**What great candidates add:**
- **Deadlocks**: transfer A→B and B→A at once can deadlock if each locks its source first. Lock accounts in a fixed order (lowest `AccountId` first), or update the destination without a balance check, as above, so only one row needs the checked lock.
- **Hot accounts**: a merchant settlement or omnibus account touched by every transaction becomes a lock bottleneck. Split it into N sub-accounts and sum them for reporting.

**Red flags:**
- "We'll check the balance in the application first."
- "Eventual consistency is fine for balances."

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Your fix makes both requests hit the same row. What happens at 5,000 transfers a second?"*

**Answer:** For normal customer accounts, nothing: contention is per account, and one customer doesn't send 5,000 transfers a second. The hot rows are ApexWealth's own pooled accounts. For those, use sharded sub-accounts (for example 32 settlement sub-accounts chosen by hash), or batch internal postings every few hundred milliseconds. Measure lock waits on those rows specifically; they're the early warning.

**Interviewer / Chief Risk Officer follow-up:** *"How do you prove to me that no double-spend happened last month?"*

**Answer:** Recompute every account's balance from the journal and compare it with the projection. Check that no account's running balance, replayed in commit order, ever went below zero where the product doesn't allow it. And confirm that the sum of all customer balances equals the customer-funds liability in the general ledger and the cash at the bank. If the conditional update works, all three pass; if any fails, we have a list of exact entries to investigate.

---

### Q18. What is the difference between a ledger balance and an available balance? How do holds work?

**Short answer:** The **ledger (posted) balance** is the sum of all settled postings: what the books say the customer owns. The **available balance** is what they can **spend right now**: the ledger balance **minus active holds** (pending withdrawals, card authorisations, money reserved for open buy orders) and excluding incoming money that isn't yet safe to release. A **hold** has its own lifecycle: placed, then **captured** (turned into a real posting), **released** or **expired**. Model holds as ledger movements between an "available" and a "held" sub-account, not as a side table that nobody reconciles.

**Full answer:**

The analogy: a hotel puts a hold on your card at check-in. Your statement balance hasn't changed, but you can't spend that money elsewhere until checkout.

**A worked example.** In year 3, an ApexWealth customer's USD wallet looks like this:

| Item | Amount | Effect on available |
|---|---|---|
| Posted balance | $500.00 | Starting point |
| Pending withdrawal to bank, hold | $200.00 | −$200.00 |
| Open limit buy order, 3 LUMORA at $50.00, reserved | $150.00 | −$150.00 |
| ACH top-up received, not yet released | $300.00 | Not added until the return-risk window passes |
| **Available balance** | | **$150.00** |

If the customer now tries to buy $200 of shares, the buying-power check rejects it, even though the posted balance is $500.

**Two ways to model holds:**

| Approach | How | Problem |
|---|---|---|
| Side table of holds | `Hold(AccountId, Amount, ExpiresUtc)`; available = balance − sum of holds | Holds drift from reality, and expired holds aren't cleaned up |
| Held sub-account in the ledger | A hold is a posting from `Customer:Available` to `Customer:Held`; capture posts from `Held` to the destination; release posts back | All in the journal, balanced and auditable |

ApexWealth uses the second. A hold is then just another balanced journal entry, the conditional update from Q17 protects the `Available` sub-account, and reconciliation covers holds for free.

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
- Every hold needs an **expiry** and an **owner**. A buy-order reservation expires with the order; a withdrawal hold resolves when the bank confirms. An expiry job that fails silently freezes customer money, so monitor the count of holds past their expiry.
- **Partial capture**: an order for $150 that fills for $148.50 captures $148.50 and releases $1.50. The ledger must support capture of less than the hold.

**Red flags:**
- One balance field used for both.
- Holds with no expiry.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A buy order fills, but the hold release fails. What does the customer see?"*

**Answer:** Their available balance stays $1.50 lower than it should be, which is annoying but safe. The release must be retried idempotently, keyed on the order and fill, and an expired-hold sweep catches anything left. The dangerous failure is the opposite, releasing the hold **before** the fill is posted, which briefly lets the customer spend the same money twice; so the capture and release are one journal entry.

**Interviewer / Chief Risk Officer follow-up:** *"Should the ledger balance or the available balance appear on the customer's statement?"*

**Answer:** The statement shows posted transactions and the ledger balance, because it's a record of what happened. The app shows both, clearly labelled, with the reasons for any difference ("$200 withdrawal in progress"). Showing only the available balance makes customers think money disappeared.

---

### Q19. Design an idempotent payment API. What happens when the same request arrives twice, or twice at the same moment?

**Short answer:** The client sends an **`Idempotency-Key`** (a UUID it generates once per intended payment) with the request. The server stores the key, scoped to the client, with a **hash of the request body**, a **status** and, when finished, the **response**. A repeat with the same key and body returns the stored response without doing anything. A repeat with the same key but a **different** body is rejected. Two requests with the same key at the same instant are serialised by a **unique constraint**: one inserts and proceeds, the other gets "in progress" (a 409) and retries later. The key is passed **downstream** to the processor, and the business write plus the key record commit in one transaction.

**Full answer:**

The analogy: a lift button. Pressing it ten times calls the lift once. The key is the button; the server remembers it was pressed.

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

The idempotency table is keyed on `(ClientId, IdempotencyKey)` and stores a SHA-256 `RequestHash` of the canonical body, a `Status` (`InProgress`, `Completed`, `Failed`), the stored response, and a `LockedUntilUtc` so a crashed request can be recovered.

**The cases:**

| Situation | Response |
|---|---|
| New key | Process; store result |
| Same key, same body, `Completed` | Replay the stored response |
| Same key, same body, `InProgress` | 409 "request in progress"; client retries with backoff |
| Same key, different body | 422 "key reused with a different request" |
| Same key, `InProgress`, lock expired | Recover: query the processor by key, then complete or fail the record |

The last row is where most designs are incomplete. If the API crashed after charging the processor but before recording the result, the recovery path must **ask the processor** what happened, using the same key, rather than charging again. That's also why ApexWealth passes its key to the processor: the processor's own idempotency protects the hop ApexWealth can't see.

> 🔗 **Deep dive:** the Services track answers this exact question in [Q29, idempotency keys for a payments API with concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates), with code in [Step 1: an idempotency table in Azure SQL](#services-resilience/h-step-1-an-idempotency-table-in-azure-sql). The Messaging track covers [the rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) on the consumer side.

**What great candidates add:**
- The **client** must generate the key once per **intent** and keep it across retries. A mobile app that generates a fresh key on every tap defeats the whole design; store it with the pending payment on the device.
- Events published afterwards go through a **transactional outbox**, so "charged" and "event published" can't diverge ([Messaging: the outbox](#messaging-outbox)).

**Red flags:**
- "We dedupe on amount and timestamp."
- No answer for "crashed after charging".

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "How long do we keep idempotency keys?"*

**Answer:** Longer than any client will retry, and long enough to cover the processor's own key window, so a late retry can't create a second charge. For ApexWealth that's 7 days for payment keys (illustrative). After that, the business uniqueness constraints take over: one top-up per processor transaction ID, one journal entry per settlement line. The key is the fast path; the unique business IDs are the permanent guard.

**Interviewer / Chief Risk Officer follow-up:** *"Can an attacker abuse idempotency keys?"*

**Answer:** Two ways. Guessing another client's key to read their stored response, which scoping keys to the authenticated client prevents. And flooding the table with unique keys, which rate limiting and key expiry handle. Never return a stored response to a different client, even if the key matches.

---

### Q20. A UPI payment request times out and you don't know whether the customer's bank debited them. How do you design for unknown outcomes?

**Short answer:** Treat **unknown** as a real, first-class state, not as failure. Don't credit the wallet, don't send a new request with a new reference, and don't tell the customer to pay again. Resolve the outcome with **status checks** on the **original transaction reference**, with backoff and within the scheme's call limits, and fall back to the **settlement and reconciliation files**, which are the final word. Show the customer "processing" with a clear expected time. If the bank debited them and the payment ultimately failed, the scheme's reversal process returns the money; check RBI's current turnaround-time and compensation rules for failed transactions.

**Full answer:**

The analogy: you post a cheque and the post office loses the receipt. You don't write a second cheque; you ask the bank whether the first one cleared.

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
| The reference is generated **before** the call and stored first | You can always ask about it |
| `Unknown` has a deadline and an owner | Nothing sits in limbo forever |
| Status checks use exponential backoff and respect NPCI's per-app call limits | Tight polling loops are now prohibited and overload the switch |
| The wallet credit is idempotent on the reference | A late "success" from two paths credits once |
| The daily settlement file closes every remaining `Unknown` | The file is the source of truth |

The same pattern applies to card captures (Tier 1, Q4), ACH submissions and FIX orders: every external call that moves money or creates an obligation needs an `Unknown` state and a resolution path.

**What great candidates add:**
- A **timeout budget**: ApexWealth's own HTTP timeout must be longer than the PSP's internal timeout, or ApexWealth gives up while the PSP is still waiting and the result arrives to nobody.
- Late **callbacks** (webhooks) and status checks can race. Both must go through the same idempotent "resolve" function keyed on the reference.

**Red flags:**
- "On timeout, retry with a new transaction ID."
- Treating a timeout as a failure and telling the customer to try again.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer was debited ₹2,000, our status check said 'failed', and the money hasn't come back. Who owns this?"*

**Answer:** We do, from the customer's point of view: we raise the dispute through our PSP using the original reference and the customer's bank reference, and we track it against the scheme's turnaround time. Internally, it's a reconciliation break: the settlement file either shows the credit (our status check was wrong, so credit the wallet) or doesn't (the reversal is due from the customer's bank). Either way the customer gets a case number and a date, not "contact your bank".

**Interviewer / Chief Risk Officer follow-up:** *"Why not just wait for the settlement file and skip status checks?"*

**Answer:** Because the customer is waiting now. Most unknowns resolve within minutes through a status check, and the customer gets their money in the wallet. The file is the backstop for the few that don't. Using both gives speed and certainty.

---

### Q21. Event-sourced ledger or relational ledger? Which would you build?

**Short answer:** A ledger is **already** a log of events: an append-only journal of balanced entries. So the real question is whether to build it on a **general event store** with projections, or on **append-only relational tables** with a balance projection updated in the same transaction. For most FinTechs, including ApexWealth, I'd choose **relational**: Azure SQL Database (or PostgreSQL) with an append-only journal, balances updated atomically, strong consistency for balance checks, and tamper evidence from **Azure SQL ledger tables** with digests stored in **immutable Blob Storage** or **Azure confidential ledger**. Then publish entries as events through an outbox for everyone else. Pure event sourcing earns its keep when the domain logic itself is event-driven and replay is a business need.

**Full answer:**

The analogy: a bank passbook. Every line is an event, and the running balance is printed on each line. You don't need a separate "event store" to have history; you need a book where pages can't be torn out.

| Concern | Event store + projections | Append-only relational journal |
|---|---|---|
| History and audit | Native | Native, if updates and deletes are blocked |
| Balance check before a debit | Needs a consistent read of the stream; projections may lag | One conditional update in the same transaction (Q17) |
| Queries ("all postings to fee accounts last quarter") | Need a read model built for each | SQL |
| Schema change | Versioned event types, upcasters, forever | Migrations on tables ([Databases: schema migrations](#db-schema-migrations)) |
| Tamper evidence | Build it yourself, or anchor hashes externally | Azure SQL ledger tables: hash-chained blocks, database digests, verification |
| Team familiarity | Lower | Higher |

**What ApexWealth built in year 1, month 3.** `JournalEntry` and `Posting` became **append-only ledger tables** in Azure SQL Database, so `UPDATE` and `DELETE` are rejected and rows are hash-chained, with **automatic digest storage** to immutable Blob Storage. `AccountBalance` is an ordinary table updated in the same transaction and always rebuildable from postings. A transactional **outbox** publishes `LedgerEntryPosted` events to Event Hubs for statements, analytics and fraud models.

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

> 🔗 **Deep dive:** the Design Patterns track covers [event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) and asks the regulated-domain version of this question in [Q43, a tamper-evident credit history](#dp-interview-principal/h-q43-himani-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting). The outbox is in [Messaging: the dual-write trap and the outbox](#messaging-outbox). [Chapter 2](#fin-ledger) builds this ledger.

**What great candidates add:**
- Tamper evidence is not tamper **prevention**. Verification proves nothing was changed; it doesn't stop an admin trying. Combine it with least privilege and alerts on verification failures.
- Where event sourcing does fit: the **order lifecycle** in the trading platform, where replaying the exact sequence of events is how you rebuild an order book after a crash. That's [Chapter 8](#fin-matching-engine)'s territory.

**Red flags:**
- "Event sourcing, because it's a ledger."
- A ledger where balances are computed by summing all postings on every read, with no projection or snapshot.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "An auditor asks whether anyone changed a posting from March. How do you answer?"*

**Answer:** Run ledger verification against the stored digests for that period. If every block's hash matches the digest saved to immutable storage at the time, nobody altered those rows after the digest was taken. I'd show the auditor the verification output and the immutability policy on the storage container (a **locked** time-based retention policy), which is the setting that matters for SEC 17a-4(f)-style requirements.

**Interviewer / Chief Risk Officer follow-up:** *"The balance table and the journal disagree for one account. Which wins?"*

**Answer:** The journal, always. The balance is a cache of the journal. We rebuild that account's balance from postings, investigate why the projection drifted (a code path that updated one without the other), and add a nightly check that compares them for every account.

---

### Q22. How do you record a cross-currency transfer in a double-entry ledger?

**Short answer:** **Debits must equal credits in each currency separately**; you never balance dollars against rupees. A cross-currency transfer becomes two balanced halves joined by **FX position accounts**: the USD side debits the sender and credits an FX position in USD; the INR side debits an FX position in INR and credits the recipient. The FX position accounts show what ApexWealth is long and short, and they're revalued at market rates to recognise **FX gains and losses** and the **margin** earned. Store the rate used, its source, its timestamp and its precision with the entry.

**Full answer:**

The analogy: a currency booth has a dollar drawer and a rupee drawer. Every exchange puts money into one drawer and takes it out of the other. Each drawer is counted in its own currency, and the booth's profit is what's left when you value both drawers at the market rate.

**A worked example.** A US customer sends **$100.00** to an Indian ApexWealth wallet. The year 1 mid-market rate is **$1 = ₹84.00**, and ApexWealth's customer rate is 1% worse, **₹83.16** per dollar (illustrative rates, as in [Chapter 2](#fin-ledger)). The recipient gets $100.00 × 83.16 = **₹8,316.00**.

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

Each journal balances in its own currency. ApexWealth now holds $100.00 more and owes ₹8,316.00 more. At mid-market, ₹8,316.00 is worth 8,316 ÷ 84.00 = **$99.00**, so ApexWealth has earned **$1.00** of FX margin, which becomes real when treasury squares the position.

Later that day treasury buys rupees from a bank at **₹83.90** per dollar to fund the INR side: ₹8,316.00 costs 8,316 ÷ 83.90 = **$99.12**. Realised FX revenue on this transfer: $100.00 − $99.12 = **$0.88**. The difference from $1.00 is the spread treasury paid, which is why the FX position must be revalued, not assumed.

**Rules:**

| Rule | Why |
|---|---|
| Trial balance per currency | Mixing currencies hides errors |
| Rates stored with 6 or more decimals; amounts rounded to the target currency's minor unit once | Q2 and Q3 rules |
| The rate, source and timestamp are stored with the entry | You can explain any conversion years later |
| FX position accounts are revalued daily into a reporting currency | Unrealised FX gain or loss appears in the books, not as a surprise |

**What great candidates add:**
- **Who bears the FX risk** between quote and execution? If the customer sees ₹8,316 but treasury buys later, ApexWealth carries the risk for that gap. Quote expiry (for example 30 seconds, illustrative) limits it.
- A **multi-currency trial balance** in the reporting currency won't net to exactly zero because of revaluation; that difference is the FX revaluation account, and it must be explained, not plugged.

**Red flags:**
- One journal with $100 debit and ₹8,316 credit "balancing".
- Storing only the converted amount.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "The rupee moves 2% against us overnight and treasury hasn't squared the position. What's our exposure?"*

**Answer:** Whatever the net INR position is at that moment. If ApexWealth is short ₹84 million (owing rupees it hasn't bought), that's $1,000,000 at ₹84.00, and a 2% adverse move costs about 2% of it, roughly $20,000 (illustrative). That's why treasury has position limits by currency and a rule to square positions above a threshold within the day. The FX position account balances are the live input to that limit.

**Interviewer / Chief Risk Officer follow-up:** *"Can we let customers hold a dollar balance in India?"*

**Answer:** That's a regulatory question first, not an engineering one: foreign-currency accounts for residents are tightly regulated in India, so Sudha's compliance team and the partner bank must confirm what's allowed. The ledger can support it easily (it's just another currency sub-account), which is exactly why the product decision must not be made by the ledger team.

---
## Portfolio accounting

### Q23. A customer bought the same stock three times and now sells part of it. Walk me through tax lots under FIFO, LIFO, highest-cost, specific identification and average cost.

**Short answer:** Each purchase creates a **tax lot**: a quantity, a cost per share and an acquisition date. When the customer sells part of a holding, a **lot relief method** decides which lots are sold, and that decides the **realised gain or loss** and the holding period. **FIFO** sells the oldest first, **LIFO** the newest, **HIFO** the highest cost (usually the smallest gain), **specific identification** sells the lots the customer names, and **average cost** pools everything at one average price. Which methods are allowed depends on the country and the security type, so the method is a **per-jurisdiction rule**, not a code constant.

**Full answer:**

The analogy: a jar of coins you bought at different prices. When you take some out, which ones did you take? The tax answer depends on which coins the rules say you took.

**A worked example.** A US customer holds three lots of the fictional Harbour Grid Energy (HGRIDE), the same holding as in [Chapter 5](#fin-portfolio-nav):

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

The same trade produces anything from a $420 gain to a $920 gain. That's why the method matters.

**What the rules say (examples, not advice).** In the US, specific identification is allowed if lots are adequately identified to the broker, FIFO is the default otherwise, and average basis is limited to mutual fund and dividend-reinvestment shares (IRS Publication 550). In the UK, shares are matched to same-day buys, then buys in the next 30 days, then the **section 104 pool** at average cost, with no free choice of lots. Check the current rules in each country.

**ApexWealth's year 2 bug.** The lot module closed whole lots on partial sells. For the FIFO sale above it relieved all of L2 instead of 20 shares: cost relieved $4,500 instead of $2,500, a reported loss of **−$1,140** instead of a gain of **+$860**, and open lots of 50 shares against a 130-share position. Customers' tax reports were wrong. [Chapter 5](#fin-portfolio-nav) has the story.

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

The fix: every sale writes `LOT_RELIEF` rows that say exactly which lot quantities it consumed, and `remaining_qty` is updated in the same transaction (or derived from reliefs). Sum of reliefs for a lot can never exceed its original quantity, enforced by a check.

**What great candidates add:**
- Corporate actions change lots: the NPKIND 10-for-1 split turned each lot's quantity ×10 and cost per share ÷10, keeping the acquisition dates. Lots must be adjusted on the ex-date, or the next sale uses pre-split costs.
- **Holding period** matters too: in the US, gains on lots held more than a year are long-term and taxed differently. HIFO isn't always "best"; a tax-aware engine compares after-tax outcomes.

**Red flags:**
- Storing only an average cost for everything.
- "We'll compute lots from the transaction history at year end."

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer changes their default method from FIFO to HIFO mid-year. What happens to past sales?"*

**Answer:** Nothing: a relief method applies to sales from the date of the election, and past sales keep the lots they relieved. The system records the election with its effective date, and the relief engine looks up the method in force on each trade date. Check the current IRS rules for when elections take effect and for mutual-fund average-cost elections, which have their own conditions.

**Interviewer / Chief Risk Officer follow-up:** *"How do you test the lot engine?"*

**Answer:** Property tests on the invariants: total remaining quantity equals the position; total cost relieved plus remaining cost equals total cost paid; no lot goes negative. Then golden-file tests for each method with hand-checked examples like the table above, including splits, partial sells and same-day buys. Then a nightly reconciliation of positions from lots against positions from the custodian.

---

### Q24. How do you handle splits and dividends when computing historical returns?

**Short answer:** Keep the **raw** prices exactly as traded, and store each corporate action as an event with an **adjustment factor**. Derive adjusted series from them: a **split-adjusted** series divides all prices before a 10-for-1 split's ex-date by 10, and a **total-return** series also multiplies earlier prices by a dividend factor of (P − D) ÷ P, where P is the close before the ex-date and D the dividend. Charts use split-adjusted prices; **performance** uses total return, or equivalently position values plus cash income. Never overwrite raw prices in place.

**Full answer:**

The analogy: comparing old and new photos of a building after someone renumbered the floors. You don't repaint the old photos; you keep a translation table between the old numbers and the new ones.

**The split.** NPKIND closed at **$482.00** the day before its 10-for-1 ex-date and traded at **$48.20** after it. Unadjusted, that's a −90% day. With a split factor of 0.1 applied to all earlier prices, the day before becomes $48.20 and the return is flat, as it should be.

**The dividend.** LUMORA closes at **$50.00** the day before its ex-date. It pays **$0.50**. On the ex-date it closes at **$49.60**.

| Series | Day before | Ex-date | One-day return |
|---|---|---|---|
| Raw price | $50.00 | $49.60 | −0.80% |
| Total-return adjusted (factor 0.99) | $49.50 | $49.60 | **+0.20%** |
| Check with income | | ($49.60 + $0.50) ÷ $50.00 − 1 | **+0.20%** |

Factor = ($50.00 − $0.50) ÷ $50.00 = **0.99**. The customer didn't lose 0.8%: the price fell because $0.50 a share was paid out to them in cash.

**How ApexWealth stores it:**

| Table | Contents |
|---|---|
| `Price` | Raw close per listing per date, never altered except by a recorded correction |
| `CorporateAction` | Instrument, type, ex-date, ratio or amount, source, status |
| `AdjustmentFactor` | Per instrument and ex-date: split factor and dividend factor; cumulative products computed from them |

To get an adjusted price for date *d*, multiply the raw price by the product of all factors with ex-dates **after** *d*. Because factors are derived from events, a late-announced or corrected corporate action updates the factors and every series follows, with no rewrite of history.

**What great candidates add:**
- Portfolio **performance** for a customer is better computed from **positions and cash flows** (quantity × raw price, plus dividends received as income) than from adjusted prices. The two methods should agree, which makes a good test.
- **Special dividends, spin-offs and rights issues** need their own factors, and data vendors disagree about them. Show the factor's source and let operations override with an audit trail.

**Red flags:**
- Overwriting historical prices with adjusted ones.
- Using split-adjusted prices for performance and calling dividends losses.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A vendor corrects a dividend amount three weeks later. What changes?"*

**Answer:** The corporate action record gets a new version with the corrected amount, the factor is recomputed, and every adjusted series and stored daily return from the ex-date onwards is recalculated. Customer cash is a separate question: if we paid the wrong dividend into wallets, that's a ledger correction with reversing and correcting entries and a customer notice. We'd also record that the earlier returns were published with the old data, which is the bitemporal question that follows.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just get adjusted prices from the vendor?"*

**Answer:** Use them as a cross-check, not the source of truth. Vendors adjust differently (some don't adjust for dividends, some adjust at different times) and they restate silently. If our performance numbers change, we need to explain exactly why, which needs our own events and factors.

---

### Q25. What is a bitemporal security master, and why would a fund need one?

**Short answer:** A **bitemporal** record tracks two times for every fact. **Valid time** is when the fact was true in the real world ("the ticker was VINDGL from month 2, day 10"). **Transaction (system) time** is when **we recorded** it ("we recorded this on day 13"). With both, you can answer "what was true on day 10?" **and** "what did we **believe** on day 10 when we struck the NAV?" Funds need this because published numbers (NAVs, factsheets, client reports, regulatory filings) must be **reproducible exactly as they were**, even after data is corrected.

**Full answer:**

The analogy: a history book and its editions. The book says what happened in 1850 (valid time). The edition tells you what historians believed in 1950 versus 2020 (transaction time). A good library keeps every edition.

**An example.** The fictional **Vindhya Logistics** renamed itself Vindhya Global and changed its ticker from **VINDLG** to **VINDGL**, effective **day 10** of month 2 in year 2, a Friday ([Chapter 4](#fin-security-master) tells how it broke history for 3,100 customers). The feed simply started sending prices for VINDGL that day; operations recorded the change as the same instrument with a new ticker on **day 13**, the following Monday. Meanwhile, a bond's coupon rate was loaded as 6.5% on day 1 and corrected to 5.6% on day 20.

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

The last two rows are exactly what Smita Chandran's team needs when they decide whether a NAV error crossed the correction threshold (Tier 1, Q8): reproduce the published NAV, recompute the corrected NAV, and compare.

**On Azure.** Azure SQL **temporal tables** give you transaction time automatically; add `ValidFrom` and `ValidTo` columns for valid time, and index on instrument plus both ranges.

> 🔗 **Deep dive:** [Chapter 4](#fin-security-master) builds the security master, including the ticker-as-primary-key crisis and the clean vs dirty bond price mix-up.

**What great candidates add:**
- **Corrections are inserts**, not updates: close the old row's transaction time, insert the new one. That's also how ledgers work (Q21).
- Not everything needs bitemporality. Reference data that drives published numbers does; a UI preference doesn't. Applying it everywhere makes every query harder.

**Red flags:**
- Overwriting reference data in place.
- "We have audit logs" as a substitute: logs record changes, but they don't make "as known at" queries easy.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "The bond's price was treated like a stock price. What's the difference, and where does it live in the master?"*

**Answer:** Bonds are usually quoted at a **clean** price, as a percentage of face value, without accrued interest. The buyer pays the **dirty** price: clean plus interest accrued since the last coupon. Take ApexWealth's 50 **Kaveri Power 6.00% 2031** bonds ($50,000 face, coupon paid twice a year) quoted at a clean price of **101.25**, settling 55 days after the last coupon (30/360). Clean value: $50,000 × 101.25% = **$50,625.00**. Accrued interest: $50,000 × 6% ÷ 2 × 55 ÷ 180 = **$458.33**. Dirty value: **$51,083.33**. The stock-style engine valued them at 50 × $101.25 = $5,062.50. The master stores the quote convention, coupon, frequency and day-count basis per instrument, bitemporally, so the valuation engine knows to add accrued interest and how.

**Interviewer / Chief Risk Officer follow-up:** *"Isn't this expensive to query?"*

**Answer:** It's more expensive than a single current row, so serve the common case ("current, as known now") from a projection or view, and use bitemporal queries for NAV, restatement and audit jobs. The cost is storage and some query complexity; the alternative is being unable to explain a number you published.

---

### Q26. Design the daily NAV pipeline for a mutual fund. What can go wrong around the cut-off and the valuation point?

**Short answer:** NAV is a **pipeline with a deadline**: lock the day's trades and capital activity, apply corporate actions, take a **single valuation snapshot** of prices and FX rates at the valuation point, compute income and expense **accruals**, value assets and liabilities, process subscriptions and redemptions received **before the cut-off** at today's NAV, run tolerance checks, get **sign-off**, then publish. What goes wrong: inputs from different times, missed accruals, stale or missing prices, and orders on the wrong side of the cut-off. ApexWealth's year 2 NAV was late and wrong for all three reasons.

**Full answer:**

The analogy: a restaurant's end-of-day stock-take. You count everything at the same moment, subtract what you owe suppliers, and only then decide what each partner's share is worth. Counting the fridge at noon and the freezer at midnight gives a number that never existed.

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

1. **FX snapshot at the wrong time.** On day 120 the Apex Balanced Growth Fund held Indian equities worth **₹1,218,000,000**. The policy says to convert at the 16:00 ET fix of **₹87.00**, which makes them **$14,000,000.00**. The fix file didn't arrive, and the job fell back to the 09:00 Friday rate of **₹85.70**, valuing them at **$14,212,368.73**: **$212,368.73** too high, or about **$0.0531** per unit on 4,000,000 units.
2. **A missed fee accrual.** The 0.75% a year management fee is about **$880 a day**. After a custody migration on day 90 the accrual job exited "successfully" with no rows, so on day 120 the fund was missing **$26,750** of fee liability.
3. **Ignoring the cut-off.** The dealing rule computed the trade date in UTC. 16:00 ET is 20:00 UTC, so orders placed between 16:00 and 20:00 ET still counted as Thursday, and after Lumora Health's earnings beat at 16:20 the app accepted **$1,500,000** of subscriptions at Thursday's price. (Indian schemes have their own cut-offs, **3:00 p.m.** for most and **1:30 p.m.** for liquid and overnight funds; check the current SEBI rules.)

Together, the first two made net assets **$43,039,118.73** instead of **$42,800,000.00**, a NAV per unit of **$10.7598** instead of **$10.7000**: **+0.56%**, above the fund's 0.50% error threshold. [Chapter 5](#fin-portfolio-nav) has the full reconstruction.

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
| One `SnapshotId` on every price and FX rate used; the job refuses inputs from another snapshot | Mixed-time inputs |
| Accrual schedule per fee and income item, with a daily "accrued vs expected" check | Missed accruals |
| NAV move vs benchmark move tolerance, for example ±0.50% unexplained (illustrative, matching the fund's error threshold) | Big errors of any cause |
| Order timestamps from the server, with the funds-realised time from the bank | Cut-off breaches |

**What great candidates add:**
- The pipeline must be **re-runnable** for any past date with the inputs as known then (Q25). That's how you size an error.
- **Late is better than wrong.** A missed publication deadline is a reportable event in many places, but a wrong NAV costs money and trust. The runbook should say who can delay publication and how.

**Red flags:**
- "We take the latest price when the job runs."
- Accruing fees only on payment date.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A price vendor is down at 16:00. Do we publish?"*

**Answer:** Fall back to the secondary vendor under the pricing policy, which says which sources are acceptable in which order. If neither has a price for some holdings, the valuation committee applies the policy's **fair value** procedure, documented and approved, and the exception goes into the sign-off pack. If too much of the fund can't be priced with confidence, we delay publication and notify, rather than publish a guess.

**Interviewer / Chief Risk Officer follow-up:** *"Why not compute NAV continuously, in real time?"*

**Answer:** We can compute an **indicative** value intraday for monitoring, but the dealing NAV must be struck at the defined valuation point because that's what the fund documents and regulations say investors deal at. A continuously moving dealing price would let investors pick their moment, which is exactly what forward pricing prevents.

---

### Q27. A customer's app shows +12% but the fund factsheet shows +7% for the same year. Explain TWR vs MWR and what you would show each audience.

**Short answer:** The factsheet shows the **time-weighted return (TWR)**: the fund's performance, independent of when investors added money. The app shows the customer's **money-weighted return (MWR)**: the internal rate of return on **their** cash flows, so it's higher when they added a lot of money just before a good period. Both are correct. GIPS requires **TWR** for composites and pooled funds and allows MWR only in specific cases (the firm controls external cash flows and the fund is closed-end, fixed-life, fixed-commitment or illiquid). Show TWR as "fund performance" and MWR as "your return", clearly labelled, side by side.

**Full answer:**

The analogy: a bus's average speed (TWR) vs your average speed as a passenger who got on halfway (MWR). If you boarded just before the motorway, your average is higher than the bus's.

**The year 2 numbers.** The Apex Balanced Growth Fund's NAV per unit went from $10.00 at launch to $9.50 on day 60 and $10.70 on day 120. A typical customer:

| Day | Event | Units | NAV | Customer's value |
|---|---|---|---|---|
| 0 | Invests $10,000 | +1,000 | $10.00 | $10,000.00 |
| 60 | Value before top-up | 1,000 | $9.50 | $9,500.00 |
| 60 | Tops up $7,600 after a "markets dipped" push | +800 | $9.50 | $17,100.00 |
| 120 | Value | 1,800 | $10.70 | $19,260.00 |

- **TWR** = (9.50 ÷ 10.00) × (10.70 ÷ 9.50) − 1 = 0.95 × 1.126316 − 1 = **+7.00%**. That's the factsheet.
- **MWR** solves $10,000 × (1 + r) + $7,600 × (1 + r)^0.5 = $19,260, giving r = **+12.12%** for the period, which the app showed as "+12%".
- A quick check with **Modified Dietz**: gain ÷ average invested = $1,660 ÷ ($10,000 + $7,600 × 0.5) = $1,660 ÷ $13,800 = **+12.03%**.

The customer's $1,660 gain came mostly from the $7,600 that went in at the low, just before the good half. Their personal return is genuinely higher than the fund's. If they'd added the $7,600 before a bad half instead, their MWR would be **below** 7%.

| | TWR | MWR |
|---|---|---|
| Answers | How did the manager do? | How did my money do? |
| Affected by deposit timing | No | Yes |
| GIPS | Required for composites and pooled funds | Allowed only in specific cases |
| ApexWealth shows it | Factsheet, fund page, marketing | Customer's own portfolio page |

**What ApexWealth changed.** The app now shows "Fund performance: +7.0% (time-weighted)" and "Your return: +12.1% (money-weighted)", with a one-line explanation and the dollar gain. Complaints stopped because nothing contradicted anything else.

**What great candidates add:**
- MWR for periods under a year shouldn't be annualised; a +2% in one month shown as "+27% a year" is misleading.
- Fees: both should be shown **net** of fees to the customer, and the factsheet should say whether it's gross or net.

**Red flags:**
- "One of the numbers must be a bug."
- Showing MWR on marketing material for a pooled fund.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Marketing wants to show customers' average MWR because it's higher. Can they?"*

**Answer:** Not as the fund's performance. Fund performance in marketing must be presented under the applicable rules and, if ApexWealth claims GIPS compliance, as TWR for the pooled fund. An average of customer MWRs reflects customers' timing, not the manager's skill, and presenting it as performance would mislead. Compliance has to approve any performance claim; I'd route this to Sudha's team.

**Interviewer / Chief Risk Officer follow-up:** *"How do you compute MWR for 200,000 customers every night?"*

**Answer:** It's an IRR per customer over their cash flows, solved numerically (Newton's method with a bisection fallback, since IRR can have no or several solutions in rare cash-flow patterns). It parallelises perfectly by customer. Store daily values and cash flows, compute on demand for the period the customer selects, and cache common periods. It's a batch job of minutes, not hours.

---
## Portfolio construction

### Q28. What is portfolio drift, and how should a robo-advisor decide when to rebalance?

**Short answer:** **Drift** is how far a portfolio's actual weights have moved from its **target** weights because some assets rose more than others. **Rebalancing** sells what's overweight and buys what's underweight to get back to target. The main policies are **calendar** (every quarter, say), **threshold bands** (when any asset drifts more than, for example, 5 percentage points) and **hybrid** (check on a schedule, trade only if outside the band). Good engines use **cash flows first** (deposits, withdrawals, dividends), skip tiny trades, and consider **tax** and **transaction costs**, because every trade has a cost and the goal is staying close to the target risk, not perfection.

**Full answer:**

The analogy: driving in a lane. You don't jerk the wheel every time the car drifts a centimetre; you correct when you get near the line. Bands are the lane markings.

**A worked example.** A customer's target is **60% equities, 40% bonds** on **$100,000**. After an equity rally, the portfolio is:

| Asset | Target | Actual value | Actual weight | Drift |
|---|---|---|---|---|
| Equities | 60% | $68,000 | 68% | +8 points |
| Bonds | 40% | $32,000 | 32% | −8 points |
| **Total** | | **$100,000** | | |

With a ±5-point band, equities are outside it, so the engine rebalances: **sell $8,000** of equities and **buy $8,000** of bonds to get back to $60,000 and $40,000.

If the customer deposits **$5,000** that day, the engine first puts all of it into bonds. The new total is $105,000; the target is $63,000 equities and $42,000 bonds. Now it only needs to sell **$5,000** of equities and buy **$5,000** more bonds. Less selling means lower costs and fewer taxable gains.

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
| Hybrid | Balance of both | More parameters to tune |
| Cash-flow only | Almost no selling | Can't fix large drift without big flows |

**What great candidates add:**
- Bands can be **relative** (±20% of the target weight, so ±12 points for 60% and ±1 point for a 5% holding) or **absolute**. Relative bands stop small holdings from being ignored.
- After a big market-wide move, a band policy triggers **most portfolios at once**. That's the setup for the next question's crisis.

**Red flags:**
- "Rebalance every day to exact targets."
- Ignoring taxes and costs.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "What's the risk of not rebalancing at all?"*

**Answer:** The portfolio's risk drifts upward in a long equity rally, exactly when customers least expect a fall. A 60/40 portfolio left alone through a long bull market can end up 80/20, carrying much more risk than the customer chose. That's a suitability problem as well as a performance one: the customer's risk profile says 60/40.

**Interviewer / Chief Risk Officer follow-up:** *"How would you test a change to the bands?"*

**Answer:** Backtest the new bands against historical prices and realistic cash flows, measuring tracking error to target, turnover, transaction costs and realised taxes, and compare with the current bands. Then roll out to a small percentage of portfolios with monitoring. Ambika owns the model; engineering owns making the backtest use the same code path as production.

---

### Q29. The rebalancer sold every portfolio at once at 09:30 and moved the price. How do you execute a rebalance across 182,000 accounts?

**Short answer:** Separate **deciding** from **executing**. Generate each portfolio's target trades, then **net** them across portfolios (one customer's sell is another's buy), **cross** what you can internally, and send only the **net** quantity to the market as **block orders**, worked over time with an execution algorithm that limits participation in volume and avoids the open's wide spreads. Then **allocate** fills back to portfolios fairly, at the **same average price**, under a written allocation policy. The 09:30 market-order burst paid the day's widest spreads and was large relative to the stock's volume.

**Full answer:**

The analogy: a supermarket chain restocking 1,000 shops. It doesn't send 1,000 vans to the same farm at 6 a.m.; it adds up the orders, subtracts stock that can move between shops, and buys the difference steadily.

**ApexWealth's year 2, month 9 crisis.** After a strong quarter, 141,000 of the robo-advisor's 182,000 accounts held too much of the fictional Larkspur Total US Equity ETF (LRKUSE). At 09:30 the rebalancer sent each account's sell as an individual market order, when books are thin and spreads widest, while the deposit job bought LRKUSE for 41,000 other accounts. The sells filled at an average of **$89.19** against a **$90.00** arrival price, and the morning cost customers **$1,206,600** in all. Every account sold low because of its own selling.

**The same day, netted, for LRKUSE:**

| Step | Quantity |
|---|---|
| Sells generated across overweight accounts | 1,260,000 shares |
| Buys generated by deposits | 310,000 shares |
| **Net to the market** | **950,000 shares sell** |
| LRKUSE average daily volume | 12,000,000 shares |
| Net as a share of a day's volume | about 7.9% |

Matching the 310,000 shares of buys against sells (inside one block, allocated at one average price under a documented policy) removes about a quarter of the market impact before a single order leaves ApexWealth. The remaining 950,000 shares, at a **5% participation cap** (600,000 shares a day), take about a day and a half; at 10% (1,200,000 a day), most of one day. Ambika's model decides which is better given the drift urgency.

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

**Allocation.** If the block sells 950,000 LRKUSE at an average of **$89.91** (illustrative), every participating account gets **$89.91**. If only 760,000 fill today, each gets 80% of its sell at that price. The allocation rule is written **before** trading, so no customer is favoured.

> 🔗 **Deep dive:** the thundering herd at a single moment is the same shape as a flash sale; the System Design track's [thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) shows the smoothing ideas. [Chapter 6](#fin-rebalancing-risk) tells ApexWealth's rebalancing story.

**What great candidates add:**
- Internal crossing must be **fair and disclosed**, priced at an independent reference such as the NBBO midpoint, and checked by compliance. ApexWealth's year 3 crossing engine is where this lives ([Chapter 8](#fin-matching-engine)).
- Under US T+1 and Rule 15c6-2, allocations for in-scope trades need to be done on trade date, so the allocation engine runs intraday, not overnight.

**Red flags:**
- "Just send them all at the open; it's liquid."
- Allocating fills by who placed the order first.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A portfolio's sell is only 60% filled at day end, and the market falls overnight. Who bears that?"*

**Answer:** The portfolio, under a policy disclosed in advance: rebalancing is a best-efforts process over a stated horizon, not a guarantee to trade at a specific moment. What we must avoid is **unfairness**: every portfolio in the block gets the same fill percentage and price. If the system failed (say, a bug stopped the algo), that's our error, and we'd compensate portfolios for the difference against what the algo should have achieved.

**Interviewer / Chief Risk Officer follow-up:** *"How would you know the market impact was lower after the fix?"*

**Answer:** Transaction cost analysis: compare each block's average price with the arrival price (mid at the decision time) and with the day's VWAP, and compare those costs before and after the change for similar market conditions. The rebalancer's cost per $1,000 traded is a number I'd put in front of Smita every month.

---

### Q30. Explain tax-loss harvesting and the US wash-sale rule. How did a robo-advisor manage to trigger wash sales by itself?

**Short answer:** **Tax-loss harvesting** sells a holding at a loss to realise the loss for tax purposes, then buys a **similar but not substantially identical** investment so the portfolio's exposure barely changes. The US **wash-sale rule** disallows the loss if substantially identical securities are bought **within 30 days before or after** the sale (a 61-day window), including purchases in a spouse's account or an IRA. The disallowed loss is added to the basis of the replacement shares. A robo-advisor triggers wash sales **by itself** through dividend reinvestment, scheduled deposits and rebalancing buys that land inside the window. The UK and India have different rules, so check the current rules per country.

**Full answer:**

The analogy: you return a jumper to a shop for a refund, then buy the identical jumper back the next day. The tax office says that wasn't really a return.

**A worked example.** A customer holds **100 shares** of a fictional index fund, **Corvane US Equity ETF (CRVETF)**, bought at **$120**, now **$100**. The engine sells all 100, realising a **$2,000 loss**, and buys a different fund tracking a different index as the replacement.

Then three things happen inside 30 days:

| Day | Event | Wash-sale effect |
|---|---|---|
| 0 | Sell 100 CRVETF at $100, loss $2,000 | Loss realised |
| 10 | Dividend reinvestment buys 5 CRVETF at $102 | 5 of 100 shares are replaced: **$100** of the loss is disallowed |
| 18 | The customer's IRA at ApexWealth buys 20 CRVETF in its own rebalance | 20 more shares replaced: **$400** more disallowed |
| 31 | Window closes | $1,500 of the loss stands |

For the 5 shares in the taxable account, the $100 disallowed loss is added to their basis: $102 + $20 = **$122** a share. For the IRA purchase, the disallowed loss generally can't be recovered through basis; check the current IRS guidance. This is not tax advice; it's why the engine needs to see across accounts.

```mermaid
timeline
  title The 61-day wash-sale window around the day 0 sale
  Day minus 30 to day minus 1 : Buys here can also wash the sale
  Day 0 : Sell 100 CRVETF at a 2,000 loss
  Day 1 to day 30 : Dividend reinvestment, deposits, IRA rebalances and the rebalancer must not buy CRVETF
  Day 31 : Window closed, CRVETF can be bought again
```

**ApexWealth's year 2, month 9 crisis.** The harvesting engine, the dividend reinvestment job and the rebalancer were three separate services. Each was correct alone. Together they bought back harvested funds within days, and the IRA rebalancer didn't know the taxable account existed. Across 23,000 harvested accounts, wash sales disallowed about **$1.87M** of the **$9.2M** in harvested losses.

**The fix:**

| Control | How |
|---|---|
| **Wash-sale lock** per household and security | After a harvest, a lock with an expiry 30 days out blocks buys of that security and its "substantially identical" group in every account of the household |
| **Substitute pairs** | Each fund has an approved replacement for the window; dividends and deposits go there |
| **Single decision point** | Harvesting, reinvestment and rebalancing all ask the same lock service before buying |

Whether two funds tracking **different** indices are "substantially identical" isn't settled by a simple published rule; ApexWealth's tax advisers set the pairs, and the system enforces them.

**Other countries.** The UK matches a sale with shares bought in the **30 days after** it, before the section 104 pool, with a similar effect; India differs again. Check the current rules in each country.

**What great candidates add:**
- The lock is a **cross-service invariant**, which means a shared service or a shared table with a unique constraint, not three copies of the logic.
- Harvesting benefits depend on the customer's tax situation, so it should be **opt-in** with clear disclosures.

**Red flags:**
- "Wash sales only apply if the customer buys back manually."
- Ignoring IRA and spouse accounts.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer has accounts at another broker too. Can we prevent wash sales there?"*

**Answer:** No; we can't see them. We can prevent them across everything we hold for the household, and the disclosure must say clearly that buys elsewhere may wash the loss and that the customer is responsible for those. Tax reporting from us reflects only what we know.

**Interviewer / Chief Risk Officer follow-up:** *"The lock service is down. Do we stop dividend reinvestment?"*

**Answer:** Reinvest into the **substitute** fund, or hold the cash, until the lock service is back: fail safe, not fail open. A day of uninvested dividends costs very little; a wave of washed losses costs customers real money and generates complaints.

---

### Q31. Design pre-trade compliance for a fund. How do you stop a concentration limit breach before it happens?

**Short answer:** Every order passes through a **pre-trade compliance engine** that evaluates the fund's rules against its **projected post-trade position**: current holdings, plus **open orders**, plus this order. Rules come from the prospectus, regulation and internal policy: issuer and sector concentration, restricted lists, prohibited instruments, liquidity and cash. **Hard** rules block; **soft** rules warn and need an approved override with a reason. Because market moves can push a fund over a limit without any trade (a **passive breach**), you also run the same rules **post-trade** every day.

**Full answer:**

The analogy: an airline's weight-and-balance check. Before you load the next pallet, you calculate where the centre of gravity will be **after** loading, including pallets already on the forklift, not just what's in the hold now.

**ApexWealth's year 2, month 9 crisis.** The Apex Balanced Growth Fund's prospectus limits any one issuer to **10% of net assets**. The rebalancer topped up Lumora Health (LUMORA) by $500,000, from $4,200,000 to $4,700,000. The check divided by the morning net assets of $50,000,000 and saw **9.40%**. But $3,500,000 of redemptions, known since 11:00, made the real denominator $46,500,000, so the trade created a **10.11%** breach. The projected position must use the projected denominator too.

The second gap is **open orders**. After the fix, on the same $46,500,000 fund, the limit is $4,650,000:

| Item | Value |
|---|---|
| Current LUMORA holding | $4,200,000 |
| Open LUMORA buy order already at the broker, which passed alone: $4,500,000 = 9.68% | $300,000 |
| New LUMORA buy order, which also passes alone: $4,500,000 = 9.68% | $300,000 |
| **Projected post-trade** | **$4,800,000 = 10.32%** |

Each order, checked against current holdings only, projects to $4,500,000 and passes. Checked against the **projected** position including the open order, the new one is a clear block. The largest new order that fits is $4,650,000 − $4,500,000 = **$150,000**.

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
| Rules are **data**: a rule ID, expression, threshold, hard or soft, effective dates, source document | Compliance can change rules without a deployment, and every result cites the rule |
| Projected position includes **open orders and unsettled trades** | Closes the two-orders gap |
| Checks are **serialised per fund and issuer** or use a reservation, like the wallet hold | Two concurrent orders can't both pass the last $150,000 of headroom |
| Every check result is stored with its inputs | An auditor can see why an order passed |
| **Post-trade** daily run on closing prices | Catches passive breaches, which usually have a cure period under the fund's rules |

**What great candidates add:**
- The concurrency problem is **identical** to the wallet double-spend in Q17: two checks read the same headroom. The fix is the same shape: an atomic reservation of limit headroom.
- Limits often depend on **look-through** (an ETF's underlying holdings count towards issuer limits) and on **issuer hierarchies** (a parent company and its subsidiaries). The security master must provide issuer LEIs and parent links ([Chapter 4](#fin-security-master)).

**Red flags:**
- Checking only current holdings.
- No post-trade monitoring.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "LUMORA rallies 10% overnight and the fund is now at 10.5%. Did we breach?"*

**Answer:** That's a **passive** breach: no trade caused it. Most fund rules and regulations treat it differently from an active breach: the manager must bring the position back within a cure period, acting in investors' interests, and must not buy more. The post-trade run flags it at the morning check, Smita's team decides how to reduce it, and the pre-trade engine blocks any further LUMORA buys until the position is back under the limit.

**Interviewer / Chief Risk Officer follow-up:** *"The compliance engine adds 40 ms to every order. The traders want it gone for small orders. Do we agree?"*

**Answer:** No to removing it; yes to making it faster. Pre-trade compliance on a fund isn't optional, and "small" orders are exactly how the two-orders breach happened. Precompute headroom per fund and issuer in memory, update it on every order and fill event, and the check becomes a lookup of microseconds. Keep the full rule evaluation for orders that touch a limit's edge. Tier 3 asks the [risk latency](#fin-interview-tier3) question at the brokerage level.

---
## Trading platforms

### Q32. What is the difference between an OMS, an EMS and a smart order router?

**Short answer:** The **OMS (order management system)** is the **system of record** for orders: it captures them, checks buying power and compliance, tracks their whole lifecycle, books fills to accounts and handles allocations. The **EMS (execution management system)** **works** orders in the market: execution algorithms, venue connectivity, live market data and execution quality. The **SOR (smart order router)** is the part that decides **where** each child order goes, by price, fees, fill probability and latency. The OMS owns "what and for whom"; the EMS owns "how"; the SOR owns "where".

**Full answer:**

The analogy: a restaurant. The OMS is the front of house that takes orders, checks the customer can pay and keeps the bill. The EMS is the kitchen that cooks. The SOR is the chef deciding which station each dish goes to.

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

A **parent** order of 10,000 LUMORA in the OMS becomes many **child** orders in the EMS (for example 40 slices of 250), each routed by the SOR to wherever the best price is. Fills flow back up; the OMS aggregates them into the parent and books them to the customer.

**ApexWealth's year 3 launch crisis.** Hrishikesh Apte's team built one "trading service" that did both jobs. When its execution side retried a timed-out child order, it created an order the OMS didn't know about, and that child's partial fills were never booked. Separating the roles gave each a clear invariant: the OMS position is the sum of booked fills, and every child belongs to a known parent. [Chapter 7](#fin-trading-anatomy) tells the story.

**What great candidates add:**
- In the US, routing must respect the **Order Protection Rule** (Reg NMS Rule 611), which the SEC proposed rescinding in June 2026 but which is still in force; and best-execution duties such as FINRA Rule 5310 shape SOR logic. Check the current status.
- Pre-trade **market access controls** (SEC Rule 15c3-5) must sit under the broker-dealer's direct and exclusive control, before orders reach the market, which places them between OMS and EMS, not in the app.

**Red flags:**
- "OMS and EMS are the same thing with different vendors."
- Child orders created without a parent in the OMS.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "If the EMS crashes, what does the OMS know?"*

**Answer:** Every parent order and every fill booked so far, because the OMS is the system of record. On restart, the EMS reconciles its working children with the brokers using order status requests, reports fills it missed, and cancels orphans. Until that's done, the OMS marks affected parents "status uncertain" and blocks amendments to them.

**Interviewer / Chief Risk Officer follow-up:** *"Should we buy or build the OMS?"*

**Answer:** Usually buy or adopt for standard asset classes and build what differentiates: ApexWealth built its crossing engine and fractional-share handling, which vendors didn't support well. The Enterprise Architecture track's [build vs buy chapter](#ea-build-buy) has the framework.

---

### Q33. Explain the FIX session layer. How are sequence gaps detected and recovered?

**Short answer:** A FIX session is a long-lived, ordered conversation between two parties. Each side numbers its outgoing messages with **MsgSeqNum (tag 34)**, persisted across reconnects within the session's schedule. After **Logon (MsgType A)**, both sides exchange **Heartbeats (0)** and use **TestRequest (1)** when the line goes quiet. If a received sequence number is **higher than expected**, there's a gap: the receiver sends a **ResendRequest (2)** for the missing range. The sender replays application messages with **PossDupFlag (43) = Y** and the original sending time, and replaces administrative messages it doesn't resend with a **SequenceReset (4)** in gap-fill mode. A number **lower than expected** without PossDupFlag is a serious error, and the session is ended.

**Full answer:**

The analogy: numbered pages in a fax. If page 7 arrives after page 5, you phone and ask for page 6 again. If page 3 arrives a second time without "copy" stamped on it, something is badly wrong.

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

**On .NET.** QuickFIX/n (v1.14.1, packages named `QuickFIXn.*`) implements the session layer, including the persistent **message store** that makes resends possible. The store must survive restarts and be on durable storage: a gateway that loses its store can't resend, and has to coordinate a sequence reset with the counterparty.

**What great candidates add:**
- Messages received after a gap are **queued**, not processed, until the gap is filled, to keep order; the ExecutionReport for message 5 might depend on message 3.
- Daily session schedules usually reset sequence numbers to 1 at a set time; an unplanned reset mid-day needs a phone call and a reconciliation of open orders.

**Red flags:**
- "TCP guarantees delivery, so gaps can't happen." (They happen across reconnects and restarts.)
- Processing out-of-order messages immediately.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Our gateway's disk failed and we lost the message store. What now?"*

**Answer:** We can't honour resend requests, so we contact the broker, agree a sequence reset, and then reconcile **every open order** with them using order status requests and their records, before accepting new orders. Then fix the cause: put the store on zone-redundant durable storage with a tested restore.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just reset sequence numbers on every logon?"*

**Answer:** Because then any message lost during a disconnect is lost for ever: neither side can detect the gap. Some low-risk sessions (market data snapshots) do reset on logon; order sessions should not.

---

### Q34. A FIX resend created duplicate orders. How do PossDup and PossResend differ, and how do you make order entry idempotent?

**Short answer:** **PossDupFlag (43)** marks a **session-level** replay of a message with its **original sequence number**: the receiver may already have processed it. **PossResend (97)** marks an **application-level** resend with a **new** sequence number: the content may duplicate an earlier message. In both cases the receiver must deduplicate on **business identity**: **ClOrdID (11)** for orders, **ExecID (17)** for executions. The real protection is that the sender **never generates a new ClOrdID when retrying the same intent**, exactly like an idempotency key (Q19).

**Full answer:**

The analogy: resending a letter marked "copy". The recipient checks the reference number on the letter, not the envelope, to know whether they've already acted on it.

**ApexWealth's year 3, month 1 crisis.** A routine deployment restarted the institutional FIX gateway, which kept its sequence numbers in memory. It came back expecting message 1; the client logged on with 4,813, so the gateway sent a ResendRequest, and the client, correctly, resent the morning's messages with **PossDupFlag = Y**, including **46** NewOrderSingle (35=D) messages for orders already accepted. ApexWealth's order system keyed orders by its own internal ID and never checked ClOrdID, so it created 46 new orders. Before the kill switch at 10:19, **31** of them had executed a second time: **92,400 shares** across nine stocks, about **$3.8 million** of buying nobody asked for. The same mistake on the sending side, a retry with a fresh ClOrdID, would have done the same damage.

| Field | Who sets it | Same sequence number? | What the receiver does |
|---|---|---|---|
| PossDupFlag = Y | Session layer during resend | Yes, original | Ignore if the sequence number was already processed; otherwise process with care |
| PossResend = Y | Application | No, new | Check ClOrdID or ExecID; process only if new |
| Neither | Normal message | New | Still dedupe on ClOrdID or ExecID; defence in depth |

**The fix:**

| Rule | Why |
|---|---|
| ClOrdID is created once per order intent and stored **before** sending | A retry reuses it |
| ClOrdIDs are globally unique, not just unique per day | No collisions across sessions or days |
| An unacknowledged order is **queried**, not re-sent: OrderStatusRequest, or wait for resend recovery | Find out before acting |
| Inbound ExecutionReports are deduped on ExecID in an inbox table | Replays never double-book fills |
| Buying power is reserved per ClOrdID | A duplicate would fail the reservation |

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

> 🔗 **Deep dive:** the same discipline appears in [Messaging: idempotency, making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless). [Chapter 7](#fin-trading-anatomy) has the full PossDup story.

**What great candidates add:**
- Brokers and venues typically reject a duplicate ClOrdID on an open order, but rules differ; **don't rely on the counterparty** to deduplicate for you.
- The fat-finger and duplicate-order controls are part of **market access** controls under SEC Rule 15c3-5. Knight Capital's 2012 loss of more than $460 million in about 45 minutes, from a router sending millions of unintended orders, is why the SEC brought its first case under that rule.

**Red flags:**
- "PossDup means it's a duplicate, so drop it." (It might be the only copy you received.)
- Generating a fresh ClOrdID on retry.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "We've found the 46 duplicates. What do we do for the clients?"*

**Answer:** Cancel the 15 that hadn't executed. The 31 duplicate executions are ApexWealth's error, so they go to an **error account**, not the clients'. We move the 92,400 extra shares out of the client accounts into the error account at their fill prices, restore buying power and credit, and close the error positions in the market; any loss or gain is ApexWealth's. Clients get a clear notice. Then a post-incident review and a regulator notification if required.

**Interviewer / Chief Risk Officer follow-up:** *"How do you test that this can't happen again?"*

**Answer:** Chaos tests in a broker simulator: kill the gateway between send and acknowledgement, drop the network mid-resend, restart with and without the message store, and assert that the broker side never sees two orders for one intent. Run them in CI against every change to the gateway.

---

### Q35. How should an OMS process ExecutionReports, especially partial fills?

**Short answer:** Every ExecutionReport (35=8) carries the order's running state: **ExecType (150)** says what just happened, **OrdStatus (39)** the order's current status, **LastQty (32)** and **LastPx (31)** the latest fill, **CumQty (14)** the total filled so far, **LeavesQty (151)** what's still working and **AvgPx (6)** the average price. Fills use **ExecType F (Trade)**. Process each report **once** (dedupe on ExecID), book each fill to the ledger as it arrives, and check the invariant **OrderQty = CumQty + LeavesQty** while the order is open. Never wait for "Filled" to book anything: an IOC or a cancelled order can end with real partial fills.

**Full answer:**

The analogy: a parcel delivered in three boxes. Each delivery note says "box 2 of 3, total delivered so far, still to come". You sign for each box as it arrives; you don't wait for the last one.

**A worked example.** A customer buys **1,000 LUMORA** with a limit of $50.05:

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

**ApexWealth's year 3 bug.** The first handler only booked fills when OrdStatus was **2 (Filled)**, taking CumQty and AvgPx from that final report. IOC orders that ended **Canceled with CumQty 600** were treated as "nothing happened", so 600 shares sat at the broker with no customer record, and a reconciliation break appeared next morning.

**Rules:**

| Rule | Why |
|---|---|
| Dedupe on **ExecID** in an inbox table, in the same transaction as the ledger posting | Replays never double-book |
| Book on **ExecType F**, using LastQty and LastPx | Every fill counted when it happens |
| Treat **CumQty** as monotonic; ignore reports with a lower CumQty than already seen | Out-of-order delivery is harmless |
| Handle **TradeCancel (H)** and **TradeCorrect (G)** with reversing and correcting entries | Busted trades are real |
| Don't use OrdStatus **5 (Replaced)**, deprecated since FIX 4.3 | Use ExecType 5 for replace events |

**What great candidates add:**
- Compute AvgPx yourself from fills and compare it with the broker's: a difference is a break to investigate, not something to overwrite.
- Execution reports for the same order should be processed **in order per order**; a Service Bus session keyed by ClOrdID chain or OrderID gives that ([Service Bus sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer)).

**Red flags:**
- "We wait for Filled."
- Using ExecType 1 or 2 for fills, which don't exist in current FIX; fills are F.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "The broker busts a fill of 200 LUMORA an hour later. What happens to the customer?"*

**Answer:** A TradeCancel arrives for that ExecID. We post a reversing entry for the 200 shares and their cash, adjust CumQty and AvgPx, restore buying power, and tell the customer. If the customer already sold those 200 shares, they're now short in a cash account, which is a risk case for Damodar's team, and usually resolved in the customer's favour if the bust wasn't their doing.

**Interviewer / Chief Risk Officer follow-up:** *"Why not just poll the broker for order status instead of handling every report?"*

**Answer:** Polling misses the sequence (which fill happened at what price), adds latency to the customer's view and buying power, and floods the broker. ExecutionReports are the record; status queries are only for recovery.

---

### Q36. A customer amends an order while it is being filled. How do cancel/replace requests and their races work?

**Short answer:** An amendment is an **OrderCancelReplaceRequest (35=G)** with a **new ClOrdID** and **OrigClOrdID (41)** pointing to the current one. The broker answers with **ExecType E (PendingReplace)**, then **ExecType 5 (Replaced)**, or with an **OrderCancelReject (35=9)** if it's too late. The race: fills can arrive **while the replace is pending**, against the old order terms, and the new quantity may now be **below what's already filled**. The OMS must keep the ClOrdID **chain**, apply fills to the order regardless of which ClOrdID they reference, and only update terms when the Replaced report arrives.

**Full answer:**

The analogy: phoning a restaurant to change your order from three pizzas to two while the kitchen is already cooking. They might say "done", "too late, two are already out of the oven", or "two are already delivered, so you're finished".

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

**What happened:** 600 shares filled at the old terms before the replace took effect. The new quantity of 500 is below CumQty, so the order is complete at 600. Venues handle this case differently (reject the replace, or treat it as "reduce to what's filled"), so check each counterparty's rules of engagement.

**The OMS rules:**

| Rule | Why |
|---|---|
| Keep a chain A1 → A2 → A3 under one OrderID | Fills may reference any ClOrdID in the chain |
| While a replace is pending, treat the order as having the **more restrictive** of old and new terms for buying power | The customer could get either |
| Only one cancel or replace in flight per order | Chains of pending replaces are where states get lost |
| An OrderCancelReject restores the previous ClOrdID as current | The original order is still live |

For buying power: amending a buy from $50.00 to $51.00 keeps the **higher** reservation until Replaced arrives; reducing quantity keeps the **original** reservation until then.

**What great candidates add:**
- Replaces may **lose time priority** at the venue: increasing quantity or changing price usually sends the order to the back of the queue, while reducing quantity often keeps it. That's a customer-facing trade-off ([Chapter 8](#fin-matching-engine) covers price-time priority).
- OrdStatus **5 (Replaced)** is deprecated; after a replace, OrdStatus shows the order's fill state (New, PartiallyFilled, Filled), and ExecType 5 says a replace happened.

**Red flags:**
- Updating the order's terms when the request is **sent**.
- Dropping fills that reference the old ClOrdID.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A customer cancels, and we tell them 'cancelled' at once. Then a fill arrives. Who owns the shares?"*

**Answer:** The customer, because the fill is real and happened before the cancel took effect. That's why we never say "cancelled" until the broker confirms: the UI shows "cancel requested". If we had told them it was cancelled and they acted on that (sold elsewhere, withdrew cash), we may owe them compensation for our wrong message; the shares are still theirs.

**Interviewer / Chief Risk Officer follow-up:** *"Why not cancel and send a new order instead of replacing?"*

**Answer:** It's allowed, but it opens a window where the old order might fill **and** the new one too, doubling exposure, and it always loses queue priority. Cancel/replace is atomic at the venue: one order, one state, one quantity check.

---

### Q37. Market data went stale for 4.1 seconds while prices kept displaying. How do you detect and handle stale market data?

**Short answer:** Track freshness at three levels: **feed** (heartbeats and sequence numbers from the provider), **instrument** (time since the last update, judged against what's normal for that instrument) and **session** (is the market open, halted or paused?). Every price carries its **source and timestamps** (exchange time and receive time). When data is stale, the system must **say so** and **degrade safely**: mark prices stale in the UI, stop stop-order triggers and market orders that rely on them, tighten collars, and fail over to a secondary feed. A quiet illiquid stock isn't stale; a silent feed is.

**Full answer:**

The analogy: a car's speedometer that freezes at 50 km/h while you accelerate. A stuck gauge that looks normal is worse than a blank one.

**ApexWealth's year 3, month 1 crisis.** NPKIND was climbing on a guidance upgrade when the market data connection went quiet for **4.1 seconds** without disconnecting; the feed handler's 30-second heartbeat timeout noticed nothing. The cache kept serving the last ask of **$41.20** beside a green "Live" dot, 112 customers sent market orders that filled at an average of **$41.95**, and the price-collar check compared them against the same stale $41.20. Nothing alarmed, because nothing failed: the cache was "up".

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
| Every price carries `ExchangeTime`, `ReceiveTime` and `Source` | Freshness is computed, never assumed |
| Feed-level heartbeat check, for example 500 ms for the equity feed (illustrative) | Distinguishes a dead feed from a quiet stock |
| Per-instrument thresholds from its normal update rate | A liquid stock silent for 2 seconds is suspicious; an illiquid one isn't |
| **Fail closed** for actions: stale reference means no market orders, no stop triggers, collars from the last trusted price only | Protects customers and the firm |
| **Fail visible** for display: grey out with "delayed" and the age | Customers know what they're seeing |

The display cache can live in Azure Managed Redis with the timestamps stored alongside the price; the trading path keeps its own in-memory view and never trusts a value without checking its age.

**What great candidates add:**
- Compare **two sources**: if the primary and secondary disagree by more than a tolerance, treat both as suspect for actions.
- Measure staleness as a **metric** (p99 age per feed) with alerts; covered further in the [Observability and SRE track](#sre-story).

**Red flags:**
- "If the cache is up, the data is fresh."
- One global staleness threshold for every instrument.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "Blocking market orders during staleness will annoy customers. Why not just warn them?"*

**Answer:** Because a market order sized against a stale price is exactly the situation where customers lose money and our buying-power checks are wrong, which puts the firm at risk of negative balances too. A few seconds of "temporarily unavailable, try a limit order" is a far smaller harm. Limit orders can still be accepted, because the customer has set their own price protection.

**Interviewer / Chief Risk Officer follow-up:** *"How do stop orders behave when data comes back?"*

**Answer:** They re-evaluate on the **first fresh** price, not on any queued stale ones, and if that fresh price has already gone through the stop, they trigger at once under the normal rules. Replaying stale updates would trigger stops on prices that may never have been real. [Chapter 8](#fin-matching-engine) covers the stop engine.

---

## Compliance at scale

### Q38. How do you run sanctions screening at scale without missing a match or drowning in false positives?

**Short answer:** Screen **customers** at onboarding and **again every time a list changes**, and screen **payments** in real time. Use **fuzzy name matching** (transliteration, word order, nicknames, typos) scored with secondary attributes such as date of birth and nationality, tuned so true matches are almost never missed and analysts aren't flooded. Treat list ingestion as a **monitored pipeline**: version, timestamp, row count and checksum, with an alert if an update isn't loaded within hours. On each list update, run a **delta rescreen** of all customers against the changed entries. Unlike AML monitoring, sanctions has **no threshold**: one dollar to a listed party is a breach.

**Full answer:**

The analogy: a bouncer with a photo list. A strict bouncer turns away anyone who looks vaguely similar (false positives); a lazy one lets a banned person in (a false negative). And a bouncer who never got this morning's new photos is the worst of all.

**ApexWealth's year 1, month 6 audit finding.** A sanctions list publisher changed its file layout, the loader read zero new records and exited with success, so for **23 days** new designations weren't screened. Nobody noticed until the partner bank's audit. Sudha Kelkar had to rescreen every customer and every payment made in the gap.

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

**The numbers, illustrated.** ApexWealth had **400,000** accounts at the audit and plans for millions. When a list update adds 150 entries, a **delta** rescreen of all customers against just those 150 takes minutes with a name-token index. A full rescreen still runs periodically and after any change to the matching algorithm.

| Design point | Detail |
|---|---|
| Lists | Each jurisdiction's official lists that apply to ApexWealth's licences, for example US, UN, EU, UK and Indian lists; Sudha's team decides which |
| Matching | Token-based fuzzy scoring plus secondary attributes; thresholds set and documented by compliance |
| **Good-guy list** | A cleared false positive is remembered per customer **and list entry**, and re-reviewed when that entry changes |
| Payments | Screen counterparty names in real time within the rail's latency budget; for UPI that's a tight budget, so the index must be in memory |
| Freshness SLO | Alert if any list version is older than the publisher's latest by more than a set number of hours |
| Evidence | Every screening result stored with the list version used, so an auditor can see what was known at the time |

**What great candidates add:**
- Sanctions apply to **ownership** too: entities owned by listed persons may be covered under some regimes. That needs ownership data, not just name matching. Check the current rules.
- Measure the matcher: recall on a labelled test set of known variants, alert volume per day, and analyst time per alert. Tuning without measurement just moves the problem.

**Red flags:**
- Exact string matching.
- Screening customers only at onboarding.
- No monitoring of list loads.

**Interviewer / Chief Risk Officer follow-up:** *Damodar asks: "A real-time screen times out during a UPI payment. Do we let it through?"*

**Answer:** No. Sanctions is fail-closed: the payment is held or declined, the customer sees a neutral "unable to complete right now" message (never a hint about screening, which could amount to tipping off), and the payment is retried after the screen succeeds. We size the screening service so timeouts are rare and alert on them.

**Interviewer / Chief Risk Officer follow-up:** *"A true match is found on an existing customer with a wallet balance. What does the system do?"*

**Answer:** Freeze the account's ability to move money in the ledger (no withdrawals, transfers or trades), keep the balance intact, and route the case to Sudha's team, who decide on reporting to the relevant authority and any licence process. Funds aren't returned or moved without compliance approval. Every step is logged in tamper-evident storage, because this is exactly what a regulator will ask to see.

---

## Rapid-fire round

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

- [Tier 1](#fin-interview-tier1): debits and credits, decimal money, minor units, card lifecycle, ACH vs card vs UPI, chargebacks, reconciliation, NAV, TWR, order types, time-in-force, spreads, identifiers, corporate actions, T+1, KYC and AML.
- [Tier 3](#fin-interview-tier3): matching engines, risk latency, reconciliation at scale and settlement failures, including the LUMORA earnings-gap scenario.
- [Finance glossary and cheat sheet](#fin-cheatsheet) and [the ApexWealth & Trade story](#fin-story).
- Chapters: [payment rails](#fin-payments), [double-entry ledgers](#fin-ledger), [risk, fraud, KYC and AML](#fin-compliance), [security master](#fin-security-master), [portfolio accounting and NAV](#fin-portfolio-nav), [rebalancing and risk](#fin-rebalancing-risk), [trading platform anatomy](#fin-trading-anatomy), [matching engines](#fin-matching-engine), [pre-trade risk and settlement](#fin-risk-settlement).
- Related tracks: [Databases: concurrency](#db-concurrency), [Services: idempotency keys for payments](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates), [Messaging: the outbox](#messaging-outbox), [Messaging: Service Bus](#messaging-service-bus), [Design Patterns: event sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing), [System Design: IDs, locks and clocks](#sd-coordination), [Enterprise Architecture: data and AI governance](#ea-data-ai).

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
