---
title: Interview bank · Principal and architect
track: Design Patterns
date: 2026-12-02
summary: Eighteen principal and architect level questions, Q41 to Q58, on combining, limiting and undoing design patterns at NexusCommerce's size. Each has a model answer, red flags and follow-ups that test pattern limits.
---

Your design is on the board, and the interviewer likes it. Then comes one small follow-up: "And if that part is down?" Suddenly the whole drawing looks different. These 18 questions train you for that moment. You design for a whole platform, and you can say where each choice stops working.

## Learning objectives

After reading this page, you'll be able to:

- Combine patterns across a platform, each with one clear job
- State the consistency you promise for each screen
- Plan legacy, sharding and region changes with a way back
- Decide who owns shared parts such as gateways and settings
- Challenge a design and remove patterns that don't earn their cost

## In short

This is the top level of the Design Patterns interview bank. The [junior and mid-level bank](#dp-interview-junior) checks that you know what each pattern does. The [senior bank](#dp-interview-senior) checks that you can build it and handle its unusual cases.

This page checks something harder: **can you choose, combine, limit and remove patterns across a whole platform, many teams and several years?**

Every question is based on NexusCommerce in year 4. It is a B2B wholesale platform with 41 services, 6 business teams and stamps in three world areas. Mary's hardware chain is the biggest buyer, and LedgerPro still runs invoicing. Every follow-up tests a **pattern boundary** (limit): the case where the textbook answer stops working.

Read [Chapter 13](#dp-selection-matrix) first. These answers use the words from its selection matrix and anti-pattern guide.

## How principal-level answers differ

Vikram interviews every principal hire himself. His one-line rule: *"A senior engineer tells me which pattern. A principal tells me where it stops working, what it costs us, and how we'd take it out again."*

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Starting point** | Names a pattern | Names the problem, in numbers, and the forces (pressures) behind it |
| **Boundaries** | Knows when to use it | Knows where it breaks, and how far today's system is from that point |
| **Composition** | One pattern at a time | Which patterns touch, which seam (join) each guards, and where they clash |
| **Consistency** | "It's eventually consistent" | What each user sees on each screen, and which decisions must never read old data |
| **Failure** | Adds retries | How far damage spreads, retry budgets across layers, a designed reduced mode |
| **Change** | Draws the end state | Plans the move, keeps every step reversible, writes down the way out |
| **People** | Solves it for one team | Gives owners across teams and records decisions where others can find them |
| **Cost** | Doesn't mention it | Spends a complexity budget and knows the cost per order |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · The problem in numbers"] --> B["2 · Forces and constraints<br/>teams, data, regulation, cost"]
  B --> C["3 · Two or three options<br/>at our numbers"]
  C --> D["4 · Choose, and say the<br/>boundary sentence"]
  D --> E["5 · Where it breaks<br/>and what fights it"]
  E --> F["6 · Migration and<br/>reversibility"]
  F --> G["7 · How we'd know<br/>metrics, fitness functions, revisit triggers"]
```

The **boundary sentence** is the habit that makes principal answers different. End every pattern choice with *"…and it stops working when ___."* For example: *"Choreography for the reactions after the order. It stops working when a second team needs to know whether the whole flow finished."*

> **Aha!** Interviewers at this level rarely ask "what is a saga?". They ask "your saga is stuck for three days; what now?". Every follow-up on this page is like that, so practise answering out loud.

---

## Composition and platform shape

### Q41. How do you compose patterns for a whole platform like NexusCommerce, and in what order?

> **The idea:** A platform is not one pattern. Each business area has its own pressures. Add a pattern only where a pressure calls for it, and give it one clear job.

**Short answer:** Start from the pressures on each business area, not from a list of patterns. Give every pattern one seam (join) and one job. Climb the ladder from the cheapest option only when measurements demand it.

Plan the order so that each step can be undone. Different areas get different patterns. The platform, principles and golden paths (standard ready-made ways) stay the same.

**Full answer:**

A platform is not one architecture. It is a set of business areas with different pressures, joined by a few shared seams. So the first step is a **forces table**:

| Domain | Dominant force | Patterns chosen | Deliberately *not* chosen |
|---|---|---|---|
| Pricing | Rich rules that change fast | Hexagonal, pure functions inside the process | Sagas, events |
| Orders | A workflow across teams | Outbox, orchestrated saga | Choreography for the main flow |
| Credit | Audit and regulation | Event-sourced credit limit aggregate | Event sourcing for the rest of Credit |
| Catalogue | 50,000 reads for each write | Cache-aside, static content hosting | CQRS, event sourcing |
| Supplier analytics | A different shape for reads | CQRS, index table, materialized views | Reads from the write side |
| Invoicing | Depends on LedgerPro | Strangler fig, ACL, branch by abstraction | Big-bang rewrite |
| Edge | Security audit, mobile delay | Gatekeeper, offloading, BFFs, federated identity | Business logic in the gateway |
| Platform | Regions, tenants, how far damage spreads | Deployment stamps, external configuration | Writes in many regions for money |

Read the last column too. For example, Pricing gets no saga. A price is a calculation, and nobody has to undo a calculation.

```mermaid
flowchart TB
  subgraph edge["Edge"]
    E1["Front Door, APIM and BFFs<br/>gatekeeper, offloading, federation"]
  end
  subgraph core["Domain services"]
    PR["Pricing<br/>hexagonal, in-process"]
    OR["Orders<br/>outbox, orchestrated saga"]
    CR["Credit<br/>event-sourced limits"]
    INV["Inventory<br/>aggregates, sessions"]
    CAT["Catalogue<br/>cache-aside, static content"]
  end
  SA["Supplier analytics<br/>CQRS, index table, views"]
  LP["Invoicing to LedgerPro<br/>strangler, ACL"]
  PLAT["Platform<br/>stamps, App Configuration,<br/>Dapr where polyglot"]
  E1 --> OR
  E1 --> CAT
  OR --> PR
  OR --> CR
  OR --> INV
  OR -.->|"events"| SA
  OR -.->|"events"| LP
  PLAT -.-> OR
```

**The order of adoption** follows the pain, cheapest first:

- structure inside the deployable (month 2);
- module boundaries (month 8);
- outbox and saga when checkout crossed services (year 1);
- read models when reports hurt checkout (year 1–2);
- strangler and edge patterns (year 2);
- resilience and claim check (year 3);
- stamps when regions and tenants needed them (year 4).

Each step could be undone until data moved, and data moves were planned as separate projects.

Three rules hold the combination together: **one pattern per seam**, **consistency boundaries match aggregate and service boundaries**, and **every pattern has a written way out**.

**What great candidates add:**
- A **complexity budget** for each team, so adding a pattern means not adding another.
- **Fitness functions** (architecture tests in CI) that keep the design honest after the architects stop watching.
- The point that sameness belongs in the *platform* (logging, identity, deployment), not in the style of each business area.

**Red flags:**
- "We'll use CQRS and event sourcing everywhere for consistency."
- A box diagram of services with no data owner and no order of migration.
- Not saying what any pattern costs to run.

**Interviewer follow-up:** *The CTO wants one architecture style for every domain "so engineers can move between teams". Do you agree?*

**Answer:** Partly. The same *principles and platform* help people move between teams: the same logging, identity, deployment, golden-path templates and ADR format everywhere. The same *style in every business area* does not.

Forcing CQRS on the catalogue or a saga on pricing makes every team pay for one team's needs. I would offer a small menu of approved shapes ("CRUD service", "workflow service", "read-model service") with templates.

People can move because the options are familiar, not because there is only one.

**Interviewer follow-up:** *You must cut operational complexity by 30% in two quarters. What goes first?*

**Answer:** Start with patterns used outside their limit. Removing them costs little and gives the most back. Examples are read models on simple CRUD screens, event sourcing on the catalogue admin, and double retry layers. Another is services that are always deployed together.

I would rank them by complexity points removed per week of work. I would measure on-call alerts and lead time before and after, and keep each removal behind a flag until it is proven.

**Interviewer follow-up:** *How do you know a composition is still working a year later?*

**Answer:** Watch a few signals:

- the share of releases that need services deployed together;
- files in different repositories that keep changing together;
- causes of incidents, tagged by pattern;
- projection delay and outbox age against their limits;
- cost per order.

Each ADR lists when to look again ("revisit if supplier dashboard p95 is over 2 seconds"). The ARB reviews the triggers that fired, not every decision.


**Go deeper:** [Chapter 13 · The selection matrix](#dp-selection-matrix/h-the-selection-matrix) · [Chapter 1](#dp-layered-hexagonal-clean) · [Chapter 2](#dp-modular-monolith-ddd) · [Services · Principal Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap)

---

### Q42. Checkout spans seven teams. Saga orchestration or choreography, and how does it hold up at scale?

> **The idea:** A long process across many teams needs a clear owner. The reactions that follow it can stay independent. The owner decides the order of steps, not each team's rules.

**Short answer:** Orchestrate the important business process that needs compensations and a view from start to end. Choreograph the loosely linked reactions after it. One team owns the orchestrator, which knows the *order* of steps but none of the *rules*. Participants own their steps, behind command APIs that are safe to repeat.

**Full answer:**

The year 1 incident settled the question for the main flow. A choreography with seven handlers took Mary's payment without reserving stock, held her credit for three days, and nobody could find out why. The deciding factors:

| Factor | Points to orchestration | Points to choreography |
|---|---|---|
| Steps | Five or more | Two or three |
| Teams | Several, with one owner in charge | One, or consumers that are truly independent |
| Compensation | Needed, in a set order | Not needed |
| Visibility | Someone must answer "where is order 8812?" | Nobody needs the whole picture |
| Timeouts | Business deadlines on the whole flow | Each reaction stands alone |

NexusCommerce runs a **mix**:

```mermaid
flowchart LR
  OB["Orders outbox<br/>OrderPlaced"] --> ORCH["Checkout orchestrator<br/>owned by Orders"]
  ORCH -->|"HoldCredit"| CR["Credit"]
  ORCH -->|"ReserveStock"| INV["Inventory"]
  ORCH -->|"AuthorisePayment, the pivot"| PAY["Payments"]
  ORCH -->|"publish"| T["Service Bus topic<br/>OrderConfirmed"]
  T --> N["Notifications"]
  T --> SA["Supplier analytics"]
  T --> LOY["Loyalty"]
  T --> SHP["Shipping"]
```

The saga's states show the pivot clearly:

```mermaid
stateDiagram-v2
  [*] --> CreditHeld
  CreditHeld --> StockReserved: stock available
  CreditHeld --> Cancelled: no stock, release credit
  StockReserved --> PaymentAuthorised: PayRail approves
  StockReserved --> Cancelled: declined, release stock and credit
  PaymentAuthorised --> Confirmed: past the pivot, retry forward only
  Confirmed --> [*]
  Cancelled --> [*]
```

**At scale**, the orchestrator runs on Durable Functions in the .NET isolated worker, with the Durable Task Scheduler as its backend. So the orchestration state does not compete with app storage. Inputs stay small (IDs and claim tokens).

Each activity carries `orderId:step` as an idempotency key. Credit uses a **semantic lock**: a visible `Held` status that other requests respect, because sagas give no isolation.

**What great candidates add:**
- **Pivot thinking**: steps that can be compensated, then the point of no return, then steps that are only retried.
- **Human steps**: an order above the credit limit waits for an underwriter through an external event and a 48-hour durable timer.
- Each saga instance has a **timeline** in tracing, keyed by order ID, so support can answer "where is it?" in seconds.

**Red flags:**
- "Choreography is always less coupled." Events are coupled through their schema and timing. They just hide it.
- An orchestrator that writes to other services' databases.
- "Compensation means deleting the rows."

**Interviewer follow-up:** *The Payments team refuses to be "commanded" by the Orders team's orchestrator. How do you resolve it?*

**Answer:** Separate owning the *process* from owning the *step*. Payments owns its command API, its contract, its rules for safe repeats and its compensation (`VoidAuthorisation`). Orders owns only the order of steps.

If Payments wants no link at run time, the orchestrator sends the command to a queue that Payments owns and waits for a reply event (asynchronous request-reply). Either way, the contract belongs to Payments, with versions, and is published.

**Interviewer follow-up:** *An instance has waited three days for a PayRail webhook. What should have happened, and what do you do now?*

**Answer:** Every wait needs a durable timer. The orchestrator should have waited for the webhook or a timer, whichever came first, and on timeout asked PayRail's status API directly. Webhooks get lost.

Now: ask PayRail for the real state of the payment. Send the matching external event into the instance, so it continues safely. Release Mary's held credit if the payment never happened.

Then add a reconciliation job that finds instances waiting longer than their limit.

**Interviewer follow-up:** *You need a breaking change to the saga with 12,000 instances in flight. How?*

**Answer:** Never change the order of steps under a running instance, because replay would no longer match the history. Deploy the new logic as a new orchestrator version side by side. Send new orders to it, and let old instances finish on the old code.

Durable Functions supports versioning. Check the current docs for the exact method. Remove the old version only when it has no instances left.


**Go deeper:** [Chapter 3](#dp-saga) · [Services · Senior Q27](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work) · [Messaging · Ch 8 · 7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions)

---

## Data, events and consistency

### Q43. Seema needs a tamper-evident history of every credit-limit change. Would you event-source the Credit domain in a regulated setting?

> **The idea:** Event sourcing keeps every change, so it suits data where the history itself matters. It is costly, so apply it to the smallest part that needs it.

**Short answer:** Use event sourcing for the **credit limit aggregate** only, because there the history *is* the business: who raised whose limit, under which policy, and why. Do not use it for the rest of Credit.

Add tamper evidence with hash-chaining and an archive that cannot be changed. Keep personal data out of events (or crypto-shred it), and answer every query from projections.

**Full answer:**

First separate the requirement from the pattern. "Audit" is a requirement. Event sourcing is one way to store state. Regulators want to know who did what, when, why, under which rule, what it was before, and proof that it was not changed. Three options meet that:

| Option | Fits when | Cost |
|---|---|---|
| Temporal or history tables | You need "what changed and when" | Low |
| Ledger tables in Azure SQL Database (check current feature scope) | You need cryptographic proof against tampering on table data | Low–Medium |
| **Event sourcing** | Decisions are made *from* history, and the intention matters | Very high |

Credit limits pass the third test. "Available credit at 14:03 on the day of Mary's disputed order" must be possible to replay. `LimitRaisedByUnderwriterOverride` says something that a changed column cannot.

```mermaid
flowchart LR
  CMD["Credit commands<br/>with actor and reason"] --> AGG["CreditLimit aggregate"]
  AGG -->|"append with expected version"| ES["Cosmos DB event store<br/>one stream per buyer"]
  ES --> CF["Change feed"]
  CF --> PROJ["Projections<br/>current limit, history views"]
  CF --> ARC["Blob Storage archive<br/>immutable, hash-chained"]
  KV["Key Vault<br/>per-buyer data keys"] -.->|"encrypt personal fields"| AGG
```

Each event records the actor, a reason code, the **policy version** that allowed the decision, and two times: when it took effect and when it was recorded. Corrections are new events, never edits. Each event carries the hash of the one before.

The change feed copies events into Blob Storage under an immutability policy (no changes allowed). So any change to the live store can be found by comparing with the archive.

**What great candidates add:**
- **Bitemporality** (two kinds of time): the time it took effect and the time it was recorded, because backdated corrections are normal in credit.
- **Schema changes** to events planned from the first day: versioned event types and upcasters.
- Keeping the scope tight: Credit's *hold* and *exposure* calculations stay as stored state, fed by events.

**Red flags:**
- "Event-source everything so we have an audit trail."
- Handling erasure by editing or deleting events in the stream.
- No plan for how queries work without a projection.

**Interviewer follow-up:** *A buyer's former employee exercises their right to erasure. Their name is in 3,000 credit events.*

**Answer:** Design so this is cheap. Events hold an actor ID, not a name, and personal fields live in a separate store that you can erase. Where personal data must be in the event, encrypt it with a key for that person in Key Vault, and delete the key (crypto-shredding).

The event stays, and the personal data cannot be read any more. Ask legal first: duties to keep financial records may require keeping some data, so the design must support both results.

> 🔗 **Deep dive:** Erasing data across services is already explained in detail in [Services · Ch 3 · Who owns the data? — Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests).

**Interviewer follow-up:** *Rebuilding the credit projections takes nine hours. Does that matter?*

**Answer:** Yes, because a projection bug means nine hours of wrong answers, and it makes recovery after a disaster longer. Use snapshots per stream and rebuild partitions in parallel. Rebuild into a *new* projection while the old one keeps serving, then switch (blue-green projections).

Projections must be safe to repeat, so a half-done rebuild can restart.

**Interviewer follow-up:** *Why not just use temporal tables and be done?*

**Answer:** For most of Credit, I would. Temporal tables answer "what was the value at time T" cheaply. They do not record the *intention* or *the rule that allowed it*, and they make "replay the decision with that day's policy" hard.

If the regulator only asks "what changed", temporal or ledger tables win, and event sourcing is too much.


**Go deeper:** [Chapter 4](#dp-cqrs-event-sourcing) · [Services · Ch 3 · Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) · [Messaging · Ch 10 · Versioning strategies](#messaging-schemas/h-versioning-strategies)

---

### Q44. With CQRS in place, what consistency do you actually promise users, and how do you keep the promise?

> **The idea:** "Eventually consistent" is not a promise a user understands. Say what each screen shows and how fresh it is. Then measure whether you keep that promise.

**Short answer:** Promise consistency **for each screen**, in user words:

- people always see their own changes at once;
- reads never go backwards within a session;
- other people's changes appear within a stated time, with an "as of" time;
- decisions that need strong consistency read the write model.

Then measure projection delay as an SLI (service level indicator), and show the problem openly when the limit is broken.

**Full answer:**

Nobody can test a promise of "eventually consistent". A principal turns it into a table:

| Screen | Promise | How |
|---|---|---|
| Order confirmation | Read your own writes | The command's response carries the new state |
| Supplier profile and bank details | Read your own writes | Version token, with the write model as backup |
| Supplier dashboard | Limited staleness (90 s), "as of" shown | Delay target on the change feed, plus cache lifetime |
| Catalogue search | Eventual, up to 5 minutes | Indexer schedule |
| Available credit at checkout | **Strong** | Read from the Credit write model, never from a projection |

For example, Geeta adds a new paint at 10:00. A buyer who searches for it at 10:04 may find nothing. That's not a bug, because the promise says 5 minutes.

The version token method does most of the work:

```mermaid
sequenceDiagram
  participant P as Supplier portal
  participant API as Supplier API
  participant W as Write model
  participant R as Read model
  P->>API: Update bank details
  API->>W: Save, version becomes 18
  API-->>P: 200 OK with version 18
  P->>API: Get profile, minimum version 18
  API->>R: Read profile
  R-->>API: Version 17, projection behind
  API->>API: Wait up to 500 ms for version 18
  API->>W: Still behind, read the write model
  W-->>API: Version 18
  API-->>P: Profile at version 18
```

The fallback is rate-limited, so a projection outage cannot flood the write model. The estimator of the change feed processor gives the delay for each partition. If the delay is over its limit, the portal shows a banner and does not silently show old data.

> 🔗 **Deep dive:** To learn about session tokens and causal consistency in detail, see [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**What great candidates add:**
- "Consistency is a user experience decision": the product team approves the table.
- Monotonic reads (never older than before): keep a session on one replica or carry a version, so a refresh never shows *older* data.
- The observation that if most screens need read-your-own-writes, CQRS may be the wrong pattern there.

**Red flags:**
- "Users will just refresh."
- Promising strong reads from a read store that is filled in the background.
- Hiding the delay and not measuring and showing it.

**Interviewer follow-up:** *During a backfill, projection lag jumps from 2 seconds to 20 minutes. What should the design have done?*

**Answer:** A backfill (loading old data) and live traffic should never share a lane. Run the backfill as a separate processor with its own lease container and a throughput limit, write to a new projection, then switch. Live updates keep their own processor and their own delay target.

**Interviewer follow-up:** *Geeta edits on her laptop and checks on her phone. Does your read-your-writes promise hold?*

**Answer:** Not with tokens held by the client, because her phone does not have the laptop's version. Keep it on the server: store "last write version per user per item" in a fast store, and compare every read with it.

Or send that user's reads of that item to the write model for a short time after a write.

**Interviewer follow-up:** *Can't you just set Cosmos DB to Strong consistency and stop worrying?*

**Answer:** No. Consistency levels describe the replicas of *one* container. The read model is a different container that your own pipeline fills later, so no database setting closes that gap. Strong consistency also is not available on accounts with writes in many regions, and it costs delay and throughput on every read.


**Go deeper:** [Chapter 4](#dp-cqrs-event-sourcing) · [Chapter 13 · Pattern interactions and conflicts](#dp-selection-matrix/h-pattern-interactions-and-conflicts) · [System Design · Tier 2 Q20](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)

---

### Q45. Orders are partitioned by buyer, supplier queries fan out and the biggest buyer runs hot. Design the sharding strategy and reshard without downtime.

> **The idea:** There are two different problems here. One query has to search every partition, and one buyer overloads a partition. Each problem needs its own fix.

**Short answer:** Separate the two problems. Asking every partition for one supplier is a **query** problem: solve it with an index table by supplier. Mary's hot partition is a **write spread** problem: solve it with a hierarchical partition key, such as tenant then store. Reshard (change how data is split) like this:

1. Build the new container.
2. Copy old data and follow the change feed.
3. Compare.
4. Switch reads and writes group by group, with a time window for going back.

**Full answer:**

Start from how data is read and how much is written:

| Access pattern | Volume | Needs |
|---|---|---|
| Buyer places and views orders | Most writes, many reads | Writes and reads in one partition |
| Supplier lists their orders | Heavy at 09:00 | Read from one partition by supplier |
| Mary's chain at promotion time | A large share of all writes | Spread across physical partitions |

The design: keep orders keyed for buyers, but change to a **hierarchical partition key** `/tenantId/storeId`. Queries for one tenant go to a few physical partitions, and a big tenant can grow past the storage limit of one logical partition (check the current limit).

Add a `supplier-orders` **index table**, fed by the change feed, for supplier queries.

Resharding is a state machine where you can step back:

```mermaid
stateDiagram-v2
  [*] --> Provision: new container with the new key
  Provision --> Backfill: read the change feed from the start
  Backfill --> LiveTail: backfill caught up
  LiveTail --> ShadowRead: compare counts and checksums
  ShadowRead --> ReadsFlipped: diff below threshold
  ReadsFlipped --> LiveTail: diff found, flip back
  ReadsFlipped --> WritesFlipped: flag flip per buyer cohort
  WritesFlipped --> Decommission: rollback window passed
  Decommission --> [*]
```

Reads switch first, because a wrong read can be fixed and a wrong write cannot. Writes switch group by group through a flag in App Configuration, smallest buyers first and Mary last.

*"Why is Mary last?"* asks the interviewer. *"She has the problem."*

*"Because we'll make mistakes,"* says the candidate. *"I want to make them while they're small."*

> 🔗 **Deep dive:** Ways to reshard are already explained in detail in [System Design · Ch 4 · Replication, partitioning and sharding — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime).

**What great candidates add:**
- Transactional batches only work inside one logical partition, so the key decides what can change all at once.
- An `id` is unique only inside its logical partition, which matters when keys change.
- The order to try things: scale up, cache and index *before* resharding.

**Red flags:**
- Partitioning by date ("today" is always hot).
- A random GUID key that makes every query ask all partitions.
- "We'll take a maintenance window."

**Interviewer follow-up:** *Why not just add the index table and leave the key alone?*

**Answer:** That is often the right first step, and it is cheaper. The index table fixes supplier reads. It does not fix Mary's hot writes.

If her promotion traffic is throttled on one partition, only a key change spreads it. Do the cheap fix first, and reshard only if the hot partition numbers still require it.

**Interviewer follow-up:** *After you flip writes, a straggler instance still writes one order to the old container. What happens?*

**Answer:** The live copying is still running during the window for going back, so it copies the late write across. Copies are upserts keyed by order ID, so repeating them is safe. The flag has a version, so instances that have not refreshed are found and restarted.

A reconciliation job compares both containers until the old one is removed.

**Interviewer follow-up:** *If this were Azure SQL Database instead of Cosmos DB, would you shard?*

**Answer:** Much later. First use a bigger size (Hyperscale handles very large databases), add read replicas and caching, and split by business area before splitting by key. If sharding is really needed, use the shard map in the elastic database tools. Accept that queries across shards must ask all shards or become reporting jobs.


**Go deeper:** [Chapter 5](#dp-sharding-index-static) · [System Design · Tier 3 Q47](#sd-interview-tier3/h-q47-pulsestream-s-main-relational-database-is-40-tb-and-near-its-limits-migrate-it-to-sharded-storage-with-zero-downtime) · [Services · Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo)

---

## Legacy, integration and the edge

### Q46. LedgerPro has no seams: a shared database, a nightly SOAP batch and cryptic status codes. How do you strangle it?

> **The idea:** A **seam** is a place where you can step in and change behaviour. An old system with no seams needs them built first. Only then can you move work away.

**Short answer:** Create seams (points where you can step in) before moving anything:

- an edge seam (send invoice APIs through APIM);
- a data seam (read-only capture of changes on LedgerPro's tables);
- a batch seam (replace the nightly file feed);
- a code seam (an `IInvoiceLedger` abstraction in the monolith).

Put a translation-only ACL behind them. Then move one function at a time with shadow runs, reconciliation and switching group by group.

**Full answer:**

"No seams" really means "no seams *yet*". The strangler fig needs a place to catch calls, so you create four:

```mermaid
flowchart TB
  subgraph seams["Seams you create"]
    S1["Edge seam<br/>APIM routes invoice APIs"]
    S2["Data seam<br/>read-only capture of LedgerPro tables"]
    S3["Batch seam<br/>replace the nightly file feed"]
    S4["Code seam<br/>IInvoiceLedger in the monolith"]
  end
  LP["LedgerPro<br/>shared database and SOAP"]
  ACL["Anti-corruption layer<br/>translation only"]
  NEW["New Invoicing service"]
  LP --> S2
  LP --> S3
  S2 --> ACL
  S3 --> ACL
  ACL --> NEW
  S1 --> NEW
  S4 --> NEW
  NEW -.->|"write back while LedgerPro is the book of record"| ACL
  ACL -.-> LP
```

Then move one function at a time: credit notes first (few of them, easy to check), then invoices, then statements. Each function goes through these steps:

- **shadow run** (the new system calculates, the old one stays in charge);
- **reconcile** (compare totals for each supplier every day);
- **switch group by group** (cohort cut-over);
- **retire**.

Every switch has a condition to meet, signed by Seema: the difference is below 0.01% across two month-ends.

The dotted line is **legacy mimic**: while finance keeps LedgerPro as the official records, the new service writes results *back* through the ACL, so old reports keep working.

> 🔗 **Deep dive:** Characterisation tests are tests that record old behaviour. To learn about them in detail, see [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change). For strangler basics, see [Services · Senior Q22](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration).

**What great candidates add:**
- **Transitional architecture**: code built to be thrown away, with a budget and a date like any other work.
- **One writer for each table at any time**: ownership moves table by table and is never shared.
- The two rules of the ACL: translation only, and an end date for each mapping.

**Red flags:**
- A second big-bang rewrite after the one that was given up after nine months.
- New code that writes straight into LedgerPro's database.
- An ACL that collects business rules.

**Interviewer follow-up:** *Finance insists LedgerPro stays the system of record for 18 more months. Does the plan survive?*

**Answer:** Yes, through legacy mimic. The new service calculates invoices and writes them back into LedgerPro through the ACL, so LedgerPro stays the official record. Reconciliation runs in both directions. When finance is ready, you change which side is in charge. The integration work is already done and proven.

**Interviewer follow-up:** *The ACL is already 46,000 lines. Do you rewrite it?*

**Answer:** No, I sort it out. Separate simple mappings from business rules. Move the rules into the business code, protected by tests.

Tag each mapping with the function it serves, so it is deleted when that function moves. Track the size of the ACL, which must go down every quarter. A growing ACL means the strangler has stopped.

**Interviewer follow-up:** *How do you know a capability is safe to cut over?*

**Answer:** Proof from the difficult cases, not a demo:

- a shadow run across at least two month-ends;
- a difference rate under the agreed limit;
- a characterisation test for every known LedgerPro oddity (status "7Z", credit note reversals);
- a one-switch rollback for each group;
- written approval from Divya and Seema.


**Go deeper:** [Chapter 6](#dp-strangler-acl) · [Chapter 13 · Composition 2](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction) · [Services · Principal Q60](#services-interview-principal/h-q60-plan-the-migration-of-a-15-year-old-net-monolith-to-azure-services-with-zero-downtime)

---

### Q47. Seven teams and three client apps. Who owns the API gateway and the BFFs?

> **The idea:** Ownership should follow who knows what. A platform team can run the shared front door. The teams that know a client or a business area own their parts.

**Short answer:** The platform team owns the gateway as a *product*: the instance, shared policy pieces, safety rules and the deployment pipeline. Business teams own their API definitions and routes, and ship them themselves through pull requests (APIOps).

Each client team owns its own BFF. Business logic belongs to none of these layers. It stays in the business services.

**Full answer:**

The mess in year 2 had two causes. A central team handled every route change by ticket. A "mobile BFF" owned by a backend team served every client. The fix is ownership, written down:

| Asset | Owner | Changes through |
|---|---|---|
| APIM instance, networking, tiers | Platform team | Infrastructure as code |
| Shared policy fragments (JWT, rate limits, headers, correlation) | Platform team | PR with policy linting |
| Each API's definition, routes and version | The domain team that owns the API | APIOps PR, auto-validated |
| Buyer mobile BFF | Buyer mobile team | Their own pipeline |
| Supplier portal BFF | Supplier portal team | Their own pipeline |
| Contract tests between BFF and services | Shared: consumer writes, provider runs | CI on both sides |

```mermaid
flowchart TB
  subgraph platform["Platform team owns"]
    GW["Azure API Management<br/>instance and guardrails"]
    FRAG["Shared policy fragments<br/>JWT, rate limits, headers"]
  end
  subgraph domain["Domain teams own"]
    API1["Orders API definition<br/>and routes"]
    API2["Catalogue API definition<br/>and routes"]
  end
  subgraph clients["Client teams own"]
    BFF1["Buyer mobile BFF"]
    BFF2["Supplier portal BFF"]
  end
  API1 -->|"pull request, APIOps"| GW
  API2 -->|"pull request, APIOps"| GW
  FRAG --> GW
  GW --> BFF1
  GW --> BFF2
```

APIM's workspaces feature lets teams manage their own APIs inside a shared instance. Check the current docs for which tiers support it. The pipeline rejects policies that call `send-request` to business services or contain long expressions, which is how pricing logic got in last time.

**What great candidates add:**
- **Conway's law** (systems copy team structure) used on purpose: the BFF boundary matches the client team boundary.
- A **change budget** for the gateway and canary releases for policy changes, because a bad policy is an outage for everyone.
- API versioning and retirement rules enforced at the gateway, not agreed team by team.

**Red flags:**
- "The platform team reviews every route."
- One BFF shared by mobile, web and partners.
- Business rules in policy expressions "because it's faster to ship".

**Interviewer follow-up:** *The mobile BFF has started calculating volume-tier discounts. What do you do?*

**Answer:** Move the calculation to Pricing and make the BFF call it. A BFF shapes and combines data for one client. As soon as it holds a business rule, the web app and the partner API will calculate different prices.

Add an architecture test or review rule: BFFs may depend on service clients, never on pricing or credit libraries.

**Interviewer follow-up:** *The supplier portal and a new supplier mobile app want to share one BFF. Allow it?*

**Answer:** Only if they are the same *experience*: same users, same journeys, same release rhythm. If the mobile app has different screens and network needs, give it its own BFF. Some repeated code between BFFs is the price of independence. Move shared *plumbing* into a library, not shared endpoints.

**Interviewer follow-up:** *The gateway is now a single point of failure. What's the plan?*

**Answer:** Zone redundancy in each region, and an APIM gateway for each world area behind Front Door. Add static stability: if the management layer is down, the running gateways keep serving the last good settings. Policy deployments go through canaries, like code.

**Go deeper:** [Chapter 7](#dp-gateway-bff) · [Services · Ch 7 · Backend for Frontend: a concierge for each kind of guest](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest) · [Services · Principal Q55](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck)

---

### Q48. Nine services in C#, Node and Python need retries, mTLS and secrets. Sidecar, shared library or service mesh?

> **The idea:** Ask who needs to know what. Work that depends on your app's logic belongs in your code. Work that is the same in every language can run beside it.

**Short answer:** Ask where the knowledge is. Tasks that need knowledge of the app, such as retries that depend on safe repeats, belong in a library or app code. Tasks that don't, such as mTLS, loading secrets and pub/sub connections in three languages, belong in a sidecar like Dapr.

Use a full service mesh only when you need the same traffic rules across many services on AKS and have a team to run it.

**Full answer:**

```mermaid
flowchart LR
  subgraph lib["Library"]
    A1["App code"] --> L1["Resilience library<br/>one per language"]
  end
  subgraph side["Sidecar"]
    A2["App code"] --> D2["Dapr sidecar<br/>same replica"]
  end
  subgraph mesh["Service mesh"]
    A3["App code"] --> P3["Mesh proxy"]
    CP["Mesh control plane"] -.-> P3
  end
```

| Factor | Library | Sidecar (Dapr) | Service mesh |
|---|---|---|---|
| Same behaviour in all languages | Poor: three libraries drift apart | Good: one HTTP or gRPC API | Good, and the app does not see it |
| Knows business context | Yes | No | No |
| Delay | None added | A local step | A proxy step each way |
| How to upgrade | Rebuild every service | Managed by the platform | Managed by the platform |
| Resource cost | None | One extra container per replica | One proxy per replica, plus a control plane |
| Skill needed to run | Low | Medium | High |

NexusCommerce's answer:

- **Polly v8 through `Microsoft.Extensions.Http.Resilience`** in the C# services for retries and breakers.
- **Dapr on Container Apps** for pub/sub, secrets and service calls with mTLS, because it gives Node and Python the same building blocks.
- **An ambassador** container for LedgerPro's old protocol.
- **No mesh**: Container Apps already offers mTLS between apps where needed. A mesh would have added a control plane that nobody wanted to run at 03:00.

One checked limit shapes the plan: on Container Apps, Azure upgrades the managed Dapr version by itself, and you cannot fix (pin) it. So Dapr behaviour must be covered by contract tests that run against each new version in a staging environment.

**What great candidates add:**
- **One retry layer for each step**: if Dapr resiliency rules retry and Polly retries too, you have built a retry storm.
- The **sidecar tax** (extra cost) on 40 tiny services, and the cold start cost when scaling to zero.
- The way out: Dapr's building blocks are swappable components, so leaving is cheaper than leaving a mesh.

**Red flags:**
- "Netflix uses a mesh, so we should."
- A sidecar in a company with one language where a library would do.
- No answer for version upgrades.

**Interviewer follow-up:** *A managed Dapr upgrade changes retry behaviour in production. You couldn't pin the version. What should have caught it?*

**Answer:** A staging Container Apps environment that gets the platform upgrade first (it runs the same managed version). Add contract tests for the Dapr APIs you depend on: delivery behaviour, retry counts, dead-letter routing. Read the release notes, and alert on behaviour numbers such as redelivery rate, not only on errors.

**Interviewer follow-up:** *Both Polly and a Dapr resiliency policy retry the same ShipWise call. Which one goes?*

**Answer:** Keep the retry where the knowledge of safe repeats is. The Orders code knows the ShipWise booking key, so Polly keeps the retry, and the Dapr rule for that call is set to no retries. The Dapr rule can still apply a timeout and circuit breaker if those are the platform's standard.

**Interviewer follow-up:** *When would you move from Container Apps to AKS with a mesh?*

**Answer:** Use it when you need things that Container Apps does not give you. Examples are detailed traffic rules between many services, setups with several clusters, or special mesh features your security team requires. Also use it only when your platform team is large enough to run it. Without that team, the mesh becomes the outage.

**Go deeper:** [Chapter 8](#dp-sidecar-ambassador) · [Messaging · Principal Q51](#messaging-interview-principal/h-q51-when-would-putting-dapr-in-front-of-your-broker-be-a-mistake) · [Services · Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh)

---

## Resilience and large payloads

### Q49. Design the resilience pipeline for checkout's call to ShipWise, with a retry budget across every layer.

> **The idea:** Every layer that retries adds more calls. So you plan all layers together, with one time limit and a cap on extra traffic. It also helps to ask whether checkout must wait at all.

**Short answer:** First, take ShipWise off the critical path of checkout: book shipments in the background. For the calls that remain:

- one retry layer for each step, with jitter (random waits);
- a timeout for each try, inside a total time limit taken from the caller's deadline;
- a circuit breaker with a designed fallback;
- a bulkhead around ShipWise;
- a retry budget for the whole fleet, so retries add at most about 10% to ShipWise's traffic.

**Full answer:**

The year 3 outage had two main causes: ShipWise was on the waiting checkout path, and three layers retried. Fix the shape first. Checkout now only needs a *quote* (cached by postcode area and weight for 15 minutes). The *booking* happens after the order is confirmed, from a queue.

Then design the remaining step as a pipeline driven by the deadline:

```mermaid
sequenceDiagram
  participant App as Buyer app
  participant GW as APIM
  participant O as Orders
  participant S as ShipWise
  App->>GW: Checkout, client timeout 10 s
  GW->>O: Forward with deadline header, 9 s left
  O->>O: Pricing and credit use 2 s
  O->>S: Quote, attempt timeout 1.5 s
  S-->>O: No answer within 1.5 s
  O->>S: One retry with jitter, 1.5 s
  S-->>O: No answer
  O->>O: Breaker counts failures, fallback to cached quote
  O-->>GW: Order accepted, delivery date to follow
  GW-->>App: 202 with a status URL
```

```csharp
// Orders.Api/Program.cs: one pipeline for the ShipWise quote client
builder.Services.AddHttpClient<IShipWiseClient, ShipWiseClient>()
    .AddResilienceHandler("shipwise-quote", pipeline =>
    {
        pipeline.AddTimeout(TimeSpan.FromSeconds(4));            // total for this hop
        pipeline.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 1,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true
        });
        pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,
            MinimumThroughput = 20,
            SamplingDuration = TimeSpan.FromSeconds(30),
            BreakDuration = TimeSpan.FromSeconds(30)
        });
        pipeline.AddTimeout(TimeSpan.FromMilliseconds(1500));    // per attempt
    });
// Option names follow Microsoft.Extensions.Http.Resilience 10.x; check the docs.
```

The order matters: total timeout outermost, then retry, then breaker, then the timeout for each try. When the breaker is open, the retry ends at once and does not keep hitting ShipWise.

| Layer | Retries? | Why |
|---|---|---|
| Buyer app | No automatic retry on checkout; idempotency key on resubmit | Users tap twice |
| APIM | No | It cannot know what is safe to repeat |
| Orders, Polly | One retry with jitter, inside the breaker | It knows the call is a quote that is safe to repeat |
| Dapr rule for this call | None | Avoid a second layer |
| Booking queue consumer | Delivery count 5, rescheduled with backoff, then dead-letter | The broker owns the slow outer loop |
| Fleet | Retry budget: retries ≤ 10% of ShipWise calls per minute | Stops a slow period becoming an outage |

> 🔗 **Deep dive:** To learn about retry budgets in detail, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does). For the basics, see [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

**What great candidates add:**
- **Passing the deadline on**: each step gets "time left", not a fixed timeout.
- Treat 429 with `Retry-After` differently from 503. Never retry 4xx validation errors.
- Load shedding (refusing some work): when Orders itself is full, refuse early and cheaply.

**Red flags:**
- "Retry three times everywhere."
- A breaker with no fallback.
- Inner timeouts longer than the caller's.

**Interviewer follow-up:** *The breaker is open. What does Mary see?*

**Answer:** Her order is accepted with a cached quote and "delivery date to follow". The booking waits in its queue until ShipWise recovers. If the real cost is higher than the quote, a business rule decides: accept small differences, or ask the buyer to confirm. That rule is Divya's decision, not the breaker's.

**Interviewer follow-up:** *Why not hedge the quote call to cut tail latency?*

**Answer:** Hedging sends a second request before the first one fails. It is fine for reads that are safe to repeat when the dependency has spare capacity. During a slow period it doubles the load at the worst moment.

If I used it, I would limit hedges with the same retry budget and turn them off when the breaker is half-open.

**Interviewer follow-up:** *How do you prove the pipeline works before the next brownout?*

**Answer:** Add delay and errors with Azure Chaos Studio, or at the ambassador in a test stamp before production. Then watch three numbers: calls per booking (should stay at or below the budget), checkout success rate and breaker state changes. Repeat it every quarter as a practice day with Kiran's on-call team.

**Go deeper:** [Chapter 9](#dp-resilience) · [Chapter 13 · Pattern interactions and conflicts](#dp-selection-matrix/h-pattern-interactions-and-conflicts)

---

### Q50. A supplier uploads a 200 MB catalogue. Claim check, large broker messages or streaming?

> **The idea:** A large file should not pass through your API or your message broker. Let it go straight to storage, check it, and send only a reference.

**Short answer:** None of the file's bytes go through the broker.

1. The supplier uploads directly to a quarantine storage account with a short user delegation SAS (valet key).
2. A malware scan releases the file.
3. A claim-check message starts a pipeline.
4. The pipeline splits the file into chunks that competing consumers process.

Large broker messages suit medium payloads now and then. Streaming suits data that is naturally a flow of records, not a file.

**Full answer:**

| Option | Fits when | Breaks when |
|---|---|---|
| **Claim check** | Payloads are large or vary in size, and several steps need a reference | The blob lives shorter than the message, or references leak |
| **Premium large messages** | Now and then, payloads of a few MB that must arrive together with the message | Big or frequent payloads use up broker throughput. There is still an upper limit (check the current limits). |
| **Event Hubs streaming** | Data is naturally many small records that keep arriving | You really have one file that must be checked as a whole |
| **Direct to Blob plus a pipeline** | Users upload files | Never. This is the default for uploads. |

```mermaid
flowchart LR
  SUP["Supplier portal"] -->|"user delegation SAS"| QB["Blob Storage<br/>quarantine account"]
  QB --> DEF["Defender for Storage<br/>malware scan"]
  DEF -->|"clean"| EG["Event Grid"]
  EG --> SB["Service Bus<br/>claim token"]
  SB --> CH["Azure Functions<br/>chunker"]
  CH --> CLEAN["Blob Storage<br/>clean chunks"]
  CH -->|"one message per chunk"| IMP["Catalogue importers<br/>competing consumers"]
  IMP --> CAT["Cosmos DB catalogue"]
```

The import runs for a long time, so the portal uses **asynchronous request-reply**. The upload call returns 202 and a status URL that shows "scanning, 14 of 40 chunks imported, 3 rows rejected".

The claim check has four rules at NexusCommerce:

1. **Names based on content**: the blob name includes the file's SHA-256, so a repeated upload is detected and processing is safe to repeat.
2. **Lifetime rule**: blob retention ≥ message time-to-live + dead-letter retention + replay window.
3. **Identity inside, not SAS**: consumers read with managed identities limited to the container. The SAS was only for the supplier's upload: write-only, 15 minutes.
4. **Untrusted bytes stay in quarantine**: a separate storage account, and nothing reads them before the scan result.

> 🔗 **Deep dive:** To learn about direct uploads to blob storage in detail, see [System Design · Ch 10 · Blobs, search and data pipelines — Part A: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api).

**What great candidates add:**
- Blob index tags plus lifecycle rules to delete orphan files (files nothing points to) automatically.
- Check the whole file (headers, totals) *before* splitting it, so suppliers get one clear error, not 40.
- Limits for each supplier, so one supplier's nightly upload cannot starve live users.

**Red flags:**
- Base64 text inside a JSON message.
- A week-long SAS placed inside messages.
- No malware scan on supplier files.

**Interviewer follow-up:** *A message sat in the dead-letter queue for 14 days; the blob lifecycle rule deleted the file after 7. Now what, and what's the rule?*

**Answer:** Now: ask the supplier to upload again, because the claim is dead. The rule: the claim must live longer than the whole possible life of the message, including dead-letter retention and the replay window. Even better, the lifecycle rule should delete only blobs tagged `processed`, and the last consumer sets that tag.

**Interviewer follow-up:** *Twelve consumers each need the 200 MB file. Is the claim check still right?*

**Answer:** The claim check is right, but twelve consumers each reading the raw file is not. Let one step turn it into derived data (checked chunks, a list of product changes), and let the others use that.

You pay the reading cost once. Consumers get a stable contract and not the odd details of a supplier's CSV file.

**Interviewer follow-up:** *Why not just put Service Bus on Premium and send large messages?*

**Answer:** Large messages use up broker throughput and memory, still have a size limit, cannot be streamed and tie your design to one tier. They are fine for a document of a few MB now and then that must arrive together with its details.

A 200 MB file is a storage problem, not a messaging problem.

**Go deeper:** [Chapter 10](#dp-claim-check-async) · [Chapter 12](#dp-ops-security) · [Messaging · Ch 4 · Azure Service Bus — 9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check)

---

## Multi-region, tenancy and residency

### Q51. Expanding into the EU and APAC: deployment stamps, geode or multi-region active-active?

> **The idea:** These options solve different problems. Sort the data first: who owns it, who reads it and who may change it. Then choose for each type.

**Short answer:** They answer different questions, so you combine them by type of data.

- **Stamps** give units of size, a place for each tenant and limited damage.
- **Geode** lets any region serve any user from copied data. It fits global data that is mostly read, like the catalogue.
- **Active-active writes** let several regions accept writes. NexusCommerce uses them only for data that can be merged.

Money, stock and orders have a single writer in the buyer's home stamp.

**Full answer:**

| Pattern | Question it answers | Consistency cost | NexusCommerce use |
|---|---|---|---|
| Deployment stamps | "How do we add capacity and limit how far damage spreads?" | Queries across stamps are eventual | Every buyer has a home stamp |
| Geode | "How does every region serve every user quickly?" | Copied data, eventual | Catalogue, read-only copy in every stamp |
| Multi-region active-active | "How do writes survive losing a region?" | Conflicts; no Strong consistency in Cosmos DB with writes in many regions | Only for data that can be merged, such as saved lists |
| Active-passive pair | "How does a stamp survive its region failing?" | Some data loss, up to the RPO (accepted loss window) | Each stamp has a paired standby |

```mermaid
flowchart TB
  D{"What kind of data?"} -->|"tenant-owned, money, stock"| ST["Home stamp, single writer<br/>active-passive pair for DR"]
  D -->|"read-mostly, global, no personal data"| GE["Geode-style read replicas<br/>in every stamp"]
  D -->|"mergeable, per-user lists"| AA["Multi-region writes<br/>with a conflict policy"]
  D -->|"legally resident"| RES["Stamp inside the geography<br/>no replicas outside it"]
```

Routing uses a small **stamp directory** (which buyer has which home stamp). It is cached at the edge, and the home stamp is also carried as a token claim. Stamps are created from one versioned Bicep template and deployed in waves: one test stamp (canary) first, then the rest.

> 🔗 **Deep dive:** How do you choose the shape of data across regions? For a detailed answer, see [System Design · Ch 11 · Multi-region and disaster recovery — Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**What great candidates add:**
- **Static stability**: stamps keep working if the global layer fails.
- "Global control plane, regional data plane."
- **Capacity triggers** for stamps: add a new stamp when one reaches a planned usage level, not when it is already in trouble.

**Red flags:**
- "Active-active everywhere for availability," including credit balances.
- One global database behind regional stamps.
- Stamps built by hand.

**Interviewer follow-up:** *Mary's chain operates in both the EU and APAC. Which stamp is home?*

**Answer:** Model the tenant at the level where the law and the business work: each legal company, or buying region, gets its own home stamp. Group reports read combined data from both, in a form that respects data residency. A single "home" for a tenant in many countries usually breaks residency or speed.

**Interviewer follow-up:** *The stamp directory is down. Does checkout stop?*

**Answer:** It must not. Tokens carry the home-stamp claim, so most requests need no lookup. The edge caches directory entries for a long time and serves old entries when the directory cannot be reached. The directory itself is replicated. Only *moving* a tenant between stamps stops during the outage.

**Interviewer follow-up:** *When would you accept geode for orders?*

**Answer:** Only if every order has exactly one region that writes it, for example the buyer's home region, and other regions serve read-only copies. That is really stamps plus read replicas. True writes to orders from any region would need conflict handling on stock and credit, which is exactly what we refuse to do.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 13 · Composition 5](#dp-selection-matrix/h-composition-5-deployment-stamps-sharding-a-read-only-geode)

---

### Q52. Mary's promotion slows down every other buyer. Design tenant isolation and noisy-neighbour protection.

> **The idea:** A **noisy neighbour** is a tenant whose heavy use slows others. No single limit is enough, so you protect tenants at several layers.

**Short answer:** Use several layers of defence:

- rate limits per tenant at the gateway, sized by tier (level);
- separate lanes for live work and batch work;
- partition keys that spread big tenants;
- monitoring per tenant, so you see trouble coming;
- an isolation **tier model**: shared, shared with quotas, or a private stamp for the biggest tenants.

Link the tiers to contracts, because isolation is a business decision as much as a technical one.

**Full answer:**

A **noisy neighbour** is a tenant whose load makes the service worse for others on shared resources. Mary's promotion hit four shared resources at once: the gateway, Orders' compute, one hot Cosmos DB partition and the price-list workers.

| Tier | Who | Isolation | Cost to NexusCommerce |
|---|---|---|---|
| Pooled (shared) | Most buyers | Everything shared, fair-share limits | Lowest |
| Pooled with quotas | Large buyers | Reserved allowance for bursts, own queue lanes | Medium |
| Dedicated stamp | The largest buyers, by contract | Own stamp, own capacity | Highest, included in the contract price |

```mermaid
flowchart LR
  REQ["Request with<br/>tenant claim"] --> RL["APIM rate-limit-by-key<br/>per tenant tier"]
  RL --> Q{"Interactive or batch?"}
  Q -->|"interactive"| HOT["Interactive pool<br/>reserved capacity"]
  Q -->|"batch"| PQ["Service Bus<br/>per-priority queues"]
  PQ --> BW["Batch workers<br/>KEDA, capped"]
  HOT --> DB["Cosmos DB<br/>hierarchical keys"]
  BW --> DB
  RL -.->|"whale tier"| DED["Dedicated stamp"]
```

Rate limits use the tenant claim in the token as the key, never the IP address, because Mary's 600 stores share a few company outgoing IPs. Batch work such as making price lists goes to priority queues with a limited number of consumers, so it cannot starve checkout.

Cosmos DB uses hierarchical keys so one tenant's writes spread across physical partitions. For throughput per type of work, look at the throughput control options of the SDK (check the current docs).

> 🔗 **Deep dive:** To learn about patterns for many tenants in detail, see [Services · Principal Q52](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose). For hot keys, see [System Design · Ch 4 · Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes).

**What great candidates add:**
- A **promotion calendar** with key customers, so capacity is added before known busy times.
- **Cost per tenant** for Seema: noisy neighbours are a profit problem too.
- Fairness through weighted shares, not first come, first served.

**Red flags:**
- "Just scale up."
- One global rate limit that punishes small buyers for Mary's traffic.
- Private infrastructure for every tenant "to be safe".

**Interviewer follow-up:** *Mary's contract says "unlimited ordering". Can you rate-limit her?*

**Answer:** Limits apply to the *rate*, not the *volume*. She can place any number of orders, just not 3,000 a second without telling us first. The practical answer is in the contract: agree a burst allowance, add capacity before her planned promotions, and offer the private-stamp tier if she needs guaranteed capacity.

Divya owns the contract wording, and engineering gives the numbers.

**Interviewer follow-up:** *A big supplier's nightly price-list job starves interactive traffic. Which patterns help?*

**Answer:** Priority Queue and Queue-Based Load Leveling. Batch work goes to its own low-priority queue with limited KEDA scaling, on a separate group of consumers, ideally separate compute. That is a bulkhead between batch and live work. If they share a database, give the batch work its own throughput budget too.

**Interviewer follow-up:** *How do you spot a noisy neighbour before buyers do?*

**Answer:** Tag every metric with tenant and stamp. Watch the top tenants by requests, RU use and queue depth, with alerts on sudden changes (one tenant jumping from 8% to 40% of a stamp). Test requests for each stamp (synthetic probes) catch problems that averages per tenant hide.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 12](#dp-ops-security)

---

### Q53. EU buyer data must stay in the EU, but catalogue, identity and fraud checks are global. How do you design it?

> **The idea:** Some data must stay in its region, and some services serve everyone. Sort the data by type first. Then control what is allowed to leave the region.

**Short answer:** First sort the data into types. Personal and order data stays in an EU stamp. Global services only ever see data that is not personal, is pseudonymised (names replaced by codes) or is combined.

Copy global reference data *into* the region, and do not send regional data *out*. Remember that residency also covers logs, backups, caches, disaster recovery copies and support access. Check the legal details with a lawyer and do not guess.

**Full answer:**

| Data | Class | Where it lives | What crosses the border |
|---|---|---|---|
| Catalogue, prices per contract | Business data, no personal data | Global publisher, read-only copy in each stamp | Copies flow *in* |
| Buyer users, addresses, contacts | Personal | EU stamp only | Nothing |
| Orders, credit, invoices | Personal and financial | EU stamp only | Combined totals for group reports |
| Fraud features | Pseudonymised | Calculated in the EU stamp | Tokenised features, and a score comes back |
| Telemetry and logs | Often personal by accident | EU Log Analytics workspace | Nothing, after cleaning |
| Identity | Directory data | Microsoft Entra ID (check where tenant data is stored) | Tokens |

```mermaid
flowchart TB
  subgraph eu["EU geography"]
    EUS["EU stamp<br/>orders, buyers, credit"]
    EULOG["Log Analytics<br/>EU workspace"]
    EUDR["Paired standby<br/>inside the EU"]
  end
  subgraph global["Global services"]
    CATG["Catalogue publisher<br/>no personal data"]
    FR["Fraud scoring<br/>pseudonymised features"]
    ID["Microsoft Entra ID"]
  end
  CATG -->|"replicate in"| EUS
  EUS -->|"tokenised features only"| FR
  FR -->|"score"| EUS
  EUS --> EULOG
  EUS -.->|"DR replication"| EUDR
  ID -.->|"tokens"| EUS
```

Enforce it. Do not only write it down. Use Azure Policy with allowed locations for each subscription. Keep a data flow map as code next to the infrastructure. Add a test that fails the pipeline if an EU resource gets a copy outside the EU.

> 🔗 **Deep dive:** To learn about residency and sovereignty in detail, see [System Design · Ch 11 · Multi-region and disaster recovery — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty). Also see [System Design · Tier 3 Q51](#sd-interview-tier3/h-q51-pulsestream-operates-in-the-eu-india-and-the-us-how-do-you-design-for-data-residency-and-sovereignty).

**What great candidates add:**
- The hidden copies: traces with order data, cache dumps, support exports, AI prompts.
- Keys managed by the customer for each world area, so the key boundary matches the data boundary.
- "Legal decides what counts as a transfer. Engineering makes every flow visible and easy to switch off."

**Red flags:**
- "We deployed to an EU region, so we're compliant."
- One global Application Insights resource that receives personal data.
- Disaster recovery copies in another world area "because it was the default pair".

**Interviewer follow-up:** *How do you give the EU stamp disaster recovery without leaving the EU?*

**Answer:** Pair it with a second region in the same world area. Check that every service copies its data only inside that area. Look at storage redundancy options, Cosmos DB regions, Service Bus geo-recovery and backups. The default region pairs do not always meet residency needs. So choose them on purpose and test the failover.

**Interviewer follow-up:** *The global fraud model wants EU order data to improve its accuracy.*

**Answer:** Send features, not records: tokenised buyer IDs, amounts in ranges, counts of how often something happens, all calculated inside the EU stamp. If the model needs more, train a separate EU model inside the area, or use federated approaches.

Anything that crosses the border needs a written legal reason, and that is the lawyer's decision.

**Interviewer follow-up:** *A support engineer outside the EU needs to debug an EU tenant tonight.*

**Answer:** Give just-in-time access (only when needed) with approval, through a masked view that hides personal fields by default, and log every session. Whether viewing from outside counts as a transfer is a legal question. The design makes the safe way the easy way, and records everything for the audit.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 12](#dp-ops-security)

---

## Governance, configuration and security

### Q54. How do you govern external configuration and feature flags across forty services?

> **The idea:** A setting change can break production as easily as a code change. With many services, you need one store, a clear owner and a review for each change.

**Short answer:** Use one store (App Configuration) with Key Vault references for secrets, reached with managed identity. Change it through pull requests with checks, with labels per environment and stamp. Every flag has an owner, a type and an end date.

Flags roll out stamp by stamp, and removing a flag is part of "done". Treat a settings change like a deployment: canaried, audited and possible to undo.

**Full answer:**

Outages from settings look like outages from code but skip every safety check that code has. So manage settings like code:

| Concern | Rule |
|---|---|
| Secrets | Never put values in App Configuration; only Key Vault references, read with managed identity |
| How to change | Settings as code in the repository: PR, schema check, approval, then pushed by the pipeline |
| Scoping | Labels per environment and per stamp; no "global" key without an ARB note |
| Refresh | A sentinel key starts the refresh; services keep a copy of the last good values |
| Flag types | Release, operational (kill switch), experiment, permission; each lives for a different time |
| Flag hygiene (tidiness) | Owner, ticket and end date set at creation; release flags expire within 90 days |
| Audit | Every change appears in the incident timeline next to deployments |

```mermaid
stateDiagram-v2
  [*] --> Created: owner, type and expiry set
  Created --> RollingOut: ring by ring across stamps
  RollingOut --> FullyOn: every cohort on
  RollingOut --> Off: kill switch used
  Off --> RollingOut: fix shipped
  FullyOn --> Removed: code path deleted
  FullyOn --> Stale: expiry passed
  Stale --> Removed: owner reminded, flag deleted
  Removed --> [*]
```

App Configuration supports replicas and snapshots. Check the current docs for the details. NexusCommerce uses a replica in each world area. It also builds a snapshot of required keys into each release, so a new replica can start even if the store cannot be reached.

> 🔗 **Deep dive:** To learn feature flag basics in detail, see [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

**What great candidates add:**
- Kill switches are **tested** on practice days. A kill switch that was never tested is only a hope.
- Flag debt numbers for each team: count, median age, flags past their end date.
- The difference between settings that change behaviour (treat like code) and tuning values (safer, still audited).

**Red flags:**
- Flags with no owner, and 600 of them.
- Secrets pasted into settings values.
- Settings edited in the portal during an incident with no record.

**Interviewer follow-up:** *A single flag flip took down checkout in every stamp. What was missing?*

**Answer:** Waves (rings). The flag should have changed in the test stamp (canary) first, with automatic checks on checkout success, before the other stamps. A flag change is a deployment and needs the same step-by-step release and automatic undo. The flag also had no stamp label, so "on" meant "on everywhere".

**Interviewer follow-up:** *The configuration store is unreachable when new replicas start during a traffic spike.*

**Answer:** That is the war story in [Chapter 13](#dp-selection-matrix). Replicas must start from a last good snapshot built into them, and treat less important keys as optional. Readiness checks should not depend on the store. A store in each world area removes the shared risk between stamps.

**Interviewer follow-up:** *How many flags is too many?*

**Answer:** The number matters less than the age. A long-living operational kill switch is healthy. A release flag older than 90 days is debt. Report flags past their end date for each team, alert the owners when the date passes, and block new release flags for teams over their limit.

**Go deeper:** [Chapter 12](#dp-ops-security) · [Chapter 6](#dp-strangler-acl) for flags in branch by abstraction

---

### Q55. A large retailer's security audit is in six weeks. Design a zero-trust gatekeeper for the public API.

> **The idea:** **Zero trust** means no request is trusted just because of where it comes from. A front layer checks requests, and every service still checks again.

**Short answer:** Put a gatekeeper in front of everything and make it impossible to go around:

- Front Door Premium with WAF at the edge;
- Private Link to an internal APIM that checks tokens, applies rate and size limits and removes headers;
- backends on private networks only.

Then assume the gatekeeper can fail. Every service still checks tokens and checks permission with its business data. Calls between services use managed identities and mTLS, and data stores have private endpoints.

**Full answer:**

Microsoft's Gatekeeper pattern puts a separate host between clients and services. It checks and cleans requests. It has no access to the data stores itself, so breaking into it does not give away the data. Zero trust adds the other half: no layer trusts a request because of where it came from.

```mermaid
flowchart LR
  C["Client"] --> AFD["Azure Front Door<br/>WAF, bot rules, TLS"]
  AFD -->|"Private Link"| APIM["Azure API Management<br/>internal mode, validate-jwt,<br/>rate and size limits"]
  APIM -->|"managed identity token"| CA["Container Apps<br/>internal environment"]
  CA -->|"mTLS"| SVC["Orders service<br/>checks audience and roles"]
  SVC -->|"managed identity"| SQL["Azure SQL Database<br/>private endpoint"]
  KV["Key Vault"] -.-> APIM
  KV -.-> SVC
```

| Layer | Verifies | Must not |
|---|---|---|
| Front Door | WAF rules, bot signals, TLS, allowed hosts | Keep secrets other than its certificates |
| APIM | Token signature, issuer, audience, expiry; rate limits per tenant; size of the body; removes internal headers | Read data stores or make business decisions |
| Container Apps | Traffic allowed only from APIM's network | Show a public default domain |
| Services | Token audience and roles again; business permission checks | Trust a header like `X-User-Id` |
| Data | Private endpoints, Entra sign-in | Accept connection strings with passwords |

Federated identity means that buyers' staff sign in with their company account and receive tokens issued by NexusCommerce, so services trust one issuer. Uploads go through quarantine before anything reads them.

> 🔗 **Deep dive:** To learn about zero trust and managed identities in detail, see [Services · Ch 10 · Security, secrets and governance — Zero trust in three principles](#services-security/h-zero-trust-in-three-principles). Also see [Services · Principal Q53](#services-interview-principal/h-q53-design-zero-trust-security-for-swiftbite-s-100-services).

**What great candidates add:**
- A threat model for each layer, and **bypass tests** in CI: try every backend URL directly and expect it to fail.
- A separate admin API with stricter policies and its own identity provider rules.
- Health endpoints never open to the public.

**Red flags:**
- "APIM validates the JWT, so the services don't need to."
- Backends with public IPs, protected only by a list of allowed IPs.
- API keys for partners that live a long time with no plan to change them.

**Interviewer follow-up:** *A pen tester finds a Container Apps default domain and calls Orders directly.*

**Answer:** Two failures: the environment should not allow public traffic in, and Orders should not have accepted the call anyway. Make the environment internal and allow traffic only from APIM's subnet. Keep the token check in the service, which would have refused a call without a valid token for its audience. Add the direct URL to the bypass tests.

**Interviewer follow-up:** *Partner integrations authenticate with client certificates. Where does that fit?*

**Answer:** At APIM. It checks the client certificate, links it to a partner identity, then issues or adds a token that the services understand. Certificates need an owner, an alert before they expire and a written procedure for renewal, because expired certificates caused one of the year 2 outages.

**Interviewer follow-up:** *What does the gatekeeper cost in latency, and how do you keep it low?*

**Answer:** Measure it for each policy. Checking a JWT with cached signing keys is cheap. Calls out from policies are not. Keep policies short, cache signing keys, avoid `send-request` on busy paths, and set a delay budget for the edge that is reviewed like any SLO (service target).

**Go deeper:** [Chapter 12](#dp-ops-security) · [Chapter 7](#dp-gateway-bff) · [Chapter 13 · Composition 4](#dp-selection-matrix/h-composition-4-gatekeeper-gateway-offloading-bff-federated-identity)

---

## Undoing mistakes

### Q56. How do you detect a distributed monolith, and how do you undo one without a rewrite?

> **The idea:** A **distributed monolith** looks like separate services but must change and deploy together. Look for proof in your data, then fix a few services at a time.

**Short answer:** Find it with data. The signs are:

- services that are always deployed together;
- files in different repositories that keep changing together;
- shared databases or business code packages;
- long chains of waiting calls.

Undo it one group of services at a time:

1. Merge services that always change together.
2. Give each table one owner.
3. Replace shared business types with contracts for each area.
4. Turn waiting chains into events or orchestrated workflows.
5. Protect the new boundaries with fitness functions.

**Full answer:**

A **distributed monolith** is as tightly linked as a monolith, and also fails like a distributed system. NexusCommerce's proof came from four measurements:

| Signal | How to measure | NexusCommerce, year 4 |
|---|---|---|
| Releases that must go together | Share of releases that need another service deployed at the same time | 31% |
| Files changing together | Pull requests that touch more than one service's repository, from git history | The three credit services changed together in 91% of PRs |
| Shared data | Tables read or written by more than one service | 14 tables |
| Depth of waiting calls | Longest chain of waiting calls for one user request | 6 steps on checkout |

```mermaid
flowchart LR
  subgraph before["Before: one change, seven deploys"]
    B1["Credit"] --- B2["CreditHold"]
    B2 --- B3["CreditLimitHistory"]
    B1 --- B4["Common.Domain package"]
    B5["Orders"] --- B4
    B6["Invoicing"] --- B4
  end
  subgraph after["After: one Credit service"]
    A1["Credit<br/>three internal modules"]
    A2["Orders"] -.->|"events and a versioned API"| A1
    A3["Invoicing"] -.->|"events"| A1
  end
```

The plan, one group at a time:

1. **Choose the worst group** by how often it releases together and how many incidents it has.
2. **Draw its boundary again** around one business function, with Divya, in the shared business language (ubiquitous language).
3. **Merge or re-cut** the services. Keep the old APIs as thin fronts until callers move.
4. **Give every table one owner.** Others read through APIs, events or their own read models.
5. **Replace shared business types** with contracts that each area owns.
6. **Lock it in** with NetArchTest rules and a CI check that flags new access to another service's tables.

> 🔗 **Deep dive:** The SwiftBite version of this question is already explained in detail in [Services · Principal Q41](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together).

**What great candidates add:**
- Looking at which files change together in version control is cheap, fair and convincing.
- Conway's law: if one team owns three services that change together, the team chart has already decided.
- "A monorepo isn't the problem; a shared release is."

**Red flags:**
- "Add more events" without moving any boundary.
- A big-bang rewrite back to a monolith.
- Blaming the teams and not the boundaries.

**Interviewer follow-up:** *Credit and CreditHold always deploy together, but different people wrote them. Merge?*

**Answer:** Yes. They protect one invariant (open holds never go over the limit), so they are one aggregate and one consistency boundary. Merge them into one service with two modules, and protect the module boundaries with architecture tests. Who wrote the code does not set a boundary. The business rule does.

**Interviewer follow-up:** *Thirty services depend on `Common.Domain`. You can't change them all at once.*

**Answer:** Freeze it: no new types. Move the plumbing (logging, correlation, result types) into its own package, which is fine to share. For each business type, the area that owns it publishes its own contract package. Consumers move over when they next work on that code. Count the remaining uses until there are none.

**Interviewer follow-up:** *How do you convince seven team leads who each like their service?*

**Answer:** With their own data: lead time, releases that must go together, alerts at night. Run one test merge on the worst group, and show the before and after three months later. Record the decision in an ADR with a trigger to look again, so it can be undone if the numbers get worse.

**Go deeper:** [Chapter 2](#dp-modular-monolith-ddd) · [Chapter 13 · The anti-pattern guide](#dp-selection-matrix/h-the-anti-pattern-guide)

---

### Q57. When would you merge services back together, and how do you do it safely?

> **The idea:** Splitting services is a choice you can reverse. If two services always change together, keeping them apart costs more than it gives.

**Short answer:** Merge services when they:

- change together;
- share an invariant or a transaction;
- are owned by the same team;
- talk to each other very often;
- cost more to run apart than the independence gives back.

Keep them apart when they really need different scaling, legal zones, technology or protection from each other's failures.

Merge with the strangler fig in reverse. First build the combined service and send traffic to it. Move the data under one owner, and keep outside contracts the same. Only then delete the old services.

**Full answer:**

```mermaid
quadrantChart
  title Should these two services merge
  x-axis Rarely change together --> Usually change together
  y-axis Same runtime needs --> Different runtime needs
  quadrant-1 Re-cut the boundary
  quadrant-2 Keep separate
  quadrant-3 Low priority either way
  quadrant-4 Merge
  Credit and CreditHold: [0.9, 0.15]
  Orders and Inventory: [0.45, 0.6]
  Catalogue and Pricing: [0.72, 0.75]
  Notifications and Loyalty: [0.2, 0.3]
  Supplier onboarding and KYC: [0.8, 0.35]
```

"Runtime needs" means how it scales, its legal zone, its technology and protection from failures. The top-right part is the interesting one: Catalogue and Pricing change together *and* scale differently. That usually means the boundary is in the wrong place, not that they should merge.

NexusCommerce moved contract price rules into Pricing and left the catalogue as content that is mostly read.

**Merging safely:**

1. Build the merged service with the old services as **internal modules**, with boundaries protected by tests.
2. Put it behind the same routes, and move traffic group by group through APIM.
3. Keep **outside event contracts unchanged**, so consumers do not notice.
4. Move data under one owner. Merging services does not force you to merge data stores: Credit kept its event store and its SQL tables.
5. Delete the internal network calls, then the old deployables, then their pipelines and alerts.

*"So the first split was a mistake?"* asks the interviewer.

*"It was right for the numbers of that year,"* says the candidate. *"Now we have other numbers."*

This is a known move, not a failure. Segment's engineers wrote in public in 2018 about joining over a hundred services (one per destination) into one. In 2023 an Amazon Prime Video team described moving a monitoring tool from a distributed serverless design into one process to cut cost. Both moved a boundary because the evidence said so.

**What great candidates add:**
- Service boundaries are a decision about **how teams are organised** as much as a technical one.
- A merged service must stay **modular**, or it slides into a big ball of mud (code with no structure).
- The decision can be undone: modules with clean APIs can be split out again.

**Red flags:**
- Strong beliefs in either direction ("microservices good" or "monolith good").
- Merging across business areas just to have fewer services.
- Losing clear data ownership while merging.

**Interviewer follow-up:** *Merging would put two teams on one deployable. Is that a problem?*

**Answer:** It can be. One option is to move ownership so one team owns the merged service. Another is to keep the modules owned separately. Then use code owners for each folder, a shared release schedule and strong tests. Maybe the two teams cannot agree how often to release. That is proof the services should not merge.

**Interviewer follow-up:** *One service uses Azure SQL Database, the other Cosmos DB. Do you migrate one store?*

**Answer:** Not by default. A merged service can own two stores if each fits its data. Join the stores only when one adds cost or running work without enough benefit, and treat that as a separate, planned data migration.

**Interviewer follow-up:** *Two years from now, how do you stop the merged service becoming a big ball of mud?*

**Answer:** Keep the module boundaries as fitness functions in CI. Publish each module's internal API. Review module dependencies in the ARB's check every three months. Keep the option to take a module out when its runtime needs become really different.

**Go deeper:** [Chapter 2](#dp-modular-monolith-ddd) · [Services · Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) · [System Design · Tier 3 Q52](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture)

---

## The full architecture-review round

### Q58. You chair the architecture review board. Run the review of a proposal that uses every fashionable pattern at once.

> **The idea:** A review should start from the problem, not from the patterns. Each pattern must show why it is needed. A smaller design that meets the same goals is better.

The situation: the Fulfilment team makes a proposal. It is *"An event-sourced, CQRS, choreographed fulfilment flow across nine new services, with multi-region writes so APAC buyers get fast updates."* You have 45 minutes.

**Short answer:** Start with the problem. Say the problem again in numbers. Test each pattern against its trigger (reason to use it) and limit.

Look for pairs that clash. Then propose a smaller set that meets the same goals. Approve what is justified, try what is uncertain with success measures, reject what has no trigger, and record it all in an ADR with triggers to look again.

Be firm about the design and generous to the people.

**Full answer:**

**Minutes 0–10: the problem.** You ask what hurts today. These are the answers. Status updates on fulfilment reach APAC buyers 20 minutes late. Support cannot see where a shipment is stuck. ShipWise and the warehouse system both need the same order details.

*"Ten minutes,"* you say, *"and nobody needed the words 'event sourcing' yet."* The team laughs, and the next part gets easier.

Those are the real requirements: fresh data for APAC, a view from start to end, and reliable hand-overs.

**Minutes 10–30: test each pattern against its trigger.**

| Proposed | Trigger present? | Cost | Verdict |
|---|---|---|---|
| Nine new services | No: one team, one function | High | **Reject**: one Fulfilment service with modules |
| Choreography across them | No: the problem *is* that nobody can see the flow | High | **Replace** with an orchestrated workflow owned by Fulfilment |
| Event sourcing for all fulfilment data | Partly: support wants a shipment timeline | Very high | **Shrink**: outbox events plus a timeline projection |
| CQRS | Yes, for the APAC tracking screen | Medium | **Approve**, for that screen only |
| Multi-region writes | No: the slowness comes from a batch every 20 minutes, not from write delay | Very high | **Reject**: read replicas in the APAC stamp |

The check of how patterns affect each other finds two clashes. Choreography plus event sourcing would make "where is shipment 4471?" *harder* to answer. Multi-region writes on shipment status would need conflict rules for a field that has one natural writer, the warehouse.

```mermaid
flowchart LR
  subgraph prop["Proposed"]
    P1["9 services, choreographed"]
    P2["Event sourcing for everything"]
    P3["CQRS on every screen"]
    P4["Multi-region writes"]
  end
  subgraph rec["Recommended"]
    R1["One Fulfilment service<br/>orchestrated workflow"]
    R2["Outbox events and a<br/>shipment timeline projection"]
    R3["CQRS for APAC tracking only"]
    R4["Home-stamp writer,<br/>read replica in APAC"]
  end
  P1 -.->|"replace"| R1
  P2 -.->|"shrink"| R2
  P3 -.->|"shrink"| R3
  P4 -.->|"replace"| R4
```

**Minutes 30–45: decide and record.** The recommended design spends 8 complexity points instead of the 21 in the proposal. It fixes the 20-minute delay by replacing the batch with outbox events. In short, the ADR says:

```text
ADR-112 Fulfilment architecture
Decision: one Fulfilment service with an orchestrated workflow,
  outbox events, a shipment-timeline projection, and CQRS for the
  APAC tracking screen only. Writes stay in each buyer's home stamp.
Rejected: nine services, choreography, event sourcing for all data,
  multi-region writes.
Trial: none.
Revisit if: APAC tracking p95 freshness exceeds 60 s for two weeks,
  or a second team needs to own part of fulfilment.
Fitness functions: no direct calls between Fulfilment modules'
  databases; outbox age alert at 30 s.
```

> 🔗 **Deep dive:** How to make decisions across many teams is already explained in detail in [Services · Principal Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

**What great candidates add:**
- They thank the team for a careful proposal and keep the criticism on the design, not the authors.
- They say what **would** change the decision, so the team knows what proof to bring back.
- They set a time limit and decide in the meeting. The value of the board is fast decisions with good judgement.

**Red flags:**
- Approving without checking because the team is senior or the patterns are popular.
- Saying no without offering another option.
- Reviewing decisions that are easy to undo (two-way doors) and should stay with the team.

**Interviewer follow-up:** *The team lead says the ARB slows teams down. Is she right?*

**Answer:** If it reviews everything, yes. The ARB should see only one-way doors (decisions that are hard to undo): new data stores, partition keys, workflows across teams, regions, platform parts. Everything else is a team decision, protected by golden paths and fitness functions.

Promise a response time, such as a decision within five working days, and track it like an SLO.

**Interviewer follow-up:** *The team ships the original design anyway. What do you do?*

**Answer:** First, find out why: maybe the board was wrong, or too slow. Then make the choice visible: fitness functions and policy checks in CI flag where the code moves away from the decision. If it is a real disagreement, take it to Vikram with the evidence from both sides.

Asking a higher level is a normal step, not a punishment. Be ready to change the ADR if their production data shows you were wrong.

**Interviewer follow-up:** *What evidence would make you approve multi-region writes for fulfilment later?*

**Answer:** All three of these:

- measured write delay from APAC that is over an agreed target after the batch is gone;
- a business need for APAC warehouses to update status while the home region is down;
- a conflict model that shows every field has a merge rule or a single writer.

With those three, it is a different decision, and the ADR's trigger to look again exists for exactly that.

**Go deeper:** [Chapter 13 · The review checklist](#dp-selection-matrix/h-the-review-checklist) · [Chapter 13 · Complexity budget](#dp-selection-matrix/h-complexity-budget) · [Chapter 3](#dp-saga) · [Chapter 4](#dp-cqrs-event-sourcing)

---

## Key takeaways

- Principal answers start from the **problem in numbers**, end with the **boundary sentence**, and always include a way to move there and a way out.
- Combine by **seam**: one pattern, one job. Two patterns doing the same job, such as two retry layers, is the most common source of incidents.
- Promise consistency **for each screen**, measure it as an SLI, and never use an old copy when a decision needs a strong read.
- Sort data into types before you choose between stamps, geode and active-active. Money and stock get **one writer**.
- Ownership is part of architecture: platform teams own gateways as products, client teams own BFFs, business teams own rules.
- Removing patterns is a skill: find distributed monoliths with data, merge services on purpose, and remove patterns that no longer earn their cost.
- An ARB reviews **one-way doors** only, decides quickly, and records triggers to look again, so decisions can still be undone.

## Sources

- Microsoft Azure Architecture Center, [Cloud Design Patterns](https://learn.microsoft.com/azure/architecture/patterns/), including Gatekeeper, Deployment Stamps, Geode, Claim Check, Saga and Strangler Fig.
- Microsoft Azure Architecture Center, [Performance antipatterns for cloud applications](https://learn.microsoft.com/azure/architecture/antipatterns/).
- Microsoft Learn: [Durable Functions](https://learn.microsoft.com/azure/durable-task/durable-functions/durable-functions-overview), [Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/), [Azure API Management](https://learn.microsoft.com/azure/api-management/), [Azure App Configuration](https://learn.microsoft.com/azure/azure-app-configuration/), [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/).
- Martin Fowler's bliki: [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html), [BranchByAbstraction](https://martinfowler.com/bliki/BranchByAbstraction.html), [CQRS](https://martinfowler.com/bliki/CQRS.html), [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html); [Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html); Pete Hodgson, [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html).
- Chris Richardson, *Microservices Patterns*, and [microservices.io](https://microservices.io/).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (1987).
- Michael Nygard, *Release It!*
- Eric Evans, *Domain-Driven Design*; Vaughn Vernon, *Implementing Domain-Driven Design*.
- Neal Ford, Rebecca Parsons and Patrick Kua, *Building Evolutionary Architectures*.
- [Polly documentation](https://www.pollydocs.org/) and [Dapr documentation](https://docs.dapr.io/).
- Segment Engineering, "Goodbye Microservices" (2018), on the [Segment blog](https://segment.com/blog/).
