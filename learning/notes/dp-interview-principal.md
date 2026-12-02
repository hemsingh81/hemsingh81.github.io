---
title: Interview bank · Principal and architect
track: Design Patterns
date: 2026-12-02
summary: Eighteen principal- and architect-level questions, Q41 to Q58, on composing, bounding and undoing design patterns at NexusCommerce scale, each with a model answer, red flags and follow-ups that probe pattern boundaries.
---

## In short

This is the top of the Design Patterns interview ladder. The [junior and mid-level bank](#dp-interview-junior) checks that you know what each pattern does. The [senior bank](#dp-interview-senior) checks that you can implement it and survive its edge cases. This page checks something harder: **can you choose, combine, bound and remove patterns across a whole platform, many teams and several years?**

Every question is anchored in NexusCommerce in year 4: a B2B wholesale platform with 41 services, 6 domain teams, stamps in three geographies, Trisha's hardware chain as the biggest buyer and LedgerPro still running invoicing. Every follow-up tests a **pattern boundary**: the edge case where the textbook answer stops working.

Read [Chapter 13](#dp-selection-matrix) first. Its selection matrix and anti-pattern guide are the vocabulary these answers use.

## How principal-level answers differ

Vaibhav interviews every principal hire himself. His one-line brief: *"A senior engineer tells me which pattern. A principal tells me where it stops working, what it costs us, and how we'd take it out again."*

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Starting point** | Names a pattern | Names the problem, in numbers, and the forces behind it |
| **Boundaries** | Knows when to use it | Knows where it breaks, and how far today's system is from that point |
| **Composition** | One pattern at a time | Which patterns touch, which seam each guards, and where they fight |
| **Consistency** | "It's eventually consistent" | What each user sees on each screen, and which decisions must never read stale data |
| **Failure** | Adds retries | Blast radius, retry budgets across layers, a designed degraded mode |
| **Change** | Draws the end state | Plans the migration, keeps every step reversible, writes down the exit |
| **People** | Solves it for one team | Assigns ownership across teams and records decisions where others can find them |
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

The **boundary sentence** is the habit that separates principal answers: end every pattern choice with *"…and it stops working when ___."* For example: *"Choreography for the post-order reactions, and it stops working when a second team needs to know whether the whole flow finished."*

> **Aha!** Interviewers at this level rarely ask "what is a saga?". They ask "your saga is stuck for three days; what now?". Every follow-up on this page is built that way, so practise answering them out loud.

---

## Composition and platform shape

### Q41. How do you compose patterns for a whole platform like NexusCommerce, and in what order?

**Short answer:** Start from each domain's forces, not from a list of patterns. Give every pattern one seam and one job, climb the cheapest-first ladder only when measurements demand it, and sequence the adoption so each step is reversible. Different domains get different patterns; the platform, principles and golden paths stay uniform.

**Full answer:**

A platform isn't one architecture. It's a set of domains with different forces, joined by a few shared seams. So the first move is a **forces table**:

| Domain | Dominant force | Patterns chosen | Deliberately *not* chosen |
|---|---|---|---|
| Pricing | Rich, fast-changing rules | Hexagonal, in-process pure functions | Sagas, events |
| Orders | A workflow across teams | Outbox, orchestrated saga | Choreography for the core flow |
| Credit | Audit and regulation | Event-sourced credit-limit aggregate | Event sourcing for the rest of Credit |
| Catalogue | 50,000 reads per write | Cache-aside, static content hosting | CQRS, event sourcing |
| Supplier analytics | Different read shape | CQRS, index table, materialized views | Reads from the write side |
| Invoicing | LedgerPro dependency | Strangler fig, ACL, branch by abstraction | Big-bang rewrite |
| Edge | Security audit, mobile latency | Gatekeeper, offloading, BFFs, federated identity | Business logic in the gateway |
| Platform | Regions, tenants, blast radius | Deployment stamps, external configuration | Multi-region writes for money |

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

**The order of adoption** follows the pain, cheapest first: structure inside the deployable (month 2), module boundaries (month 8), outbox and saga when checkout crossed services (year 1), read models when analytics hurt checkout (year 1–2), strangler and edge patterns (year 2), resilience and claim check (year 3), stamps when regions and tenants demanded it (year 4). Each step was reversible until data moved, and data moves were planned as their own projects.

Three composition rules hold it together: **one pattern per seam**, **consistency boundaries match aggregate and service boundaries**, and **every pattern has a written exit**.

**What great candidates add:**
- A **complexity budget** per team, so adding a pattern means not adding another.
- **Fitness functions** (architecture tests in CI) that keep the composition honest after the architects stop looking.
- The point that uniformity belongs in the *platform* (logging, identity, deployment), not in the domain style.

**Red flags:**
- "We'll use CQRS and event sourcing everywhere for consistency."
- A box diagram of services with no data ownership and no sequence of migration.
- No mention of what any pattern costs to run.

**Interviewer follow-up:** *The CTO wants one architecture style for every domain "so engineers can move between teams". Do you agree?*

**Answer:** Partly. Uniform *principles and platform* help mobility: the same logging, identity, deployment, golden-path templates and ADR format everywhere. A uniform *domain style* doesn't. Forcing CQRS on the catalogue or a saga on pricing taxes every team for one team's needs. I'd offer a small menu of sanctioned shapes ("CRUD service", "workflow service", "read-model service") with templates, so mobility comes from familiar options, not one option.

**Interviewer follow-up:** *You must cut operational complexity by 30% in two quarters. What goes first?*

**Answer:** Patterns sitting outside their boundary, because removing them costs little and returns the most: read models on CRUD screens, event sourcing on the catalogue admin, duplicate retry layers, and services that always deploy together. I'd rank them by complexity points freed per week of work, measure on-call pages and lead time before and after, and keep each removal behind a flag until it's proven.

**Interviewer follow-up:** *How do you know a composition is still working a year later?*

**Answer:** Track a handful of signals: the share of releases needing lockstep deploys, change coupling across repositories, incident root causes tagged by pattern, projection lag and outbox age against their budgets, and cost per order. Each ADR carries revisit triggers ("revisit if supplier dashboard p95 exceeds 2 seconds"), and the ARB reviews the triggers that fired, not every decision.


**Go deeper:** [Chapter 13 · The selection matrix](#dp-selection-matrix/h-the-selection-matrix) · [Chapter 1](#dp-layered-hexagonal-clean) · [Chapter 2](#dp-modular-monolith-ddd) · [Services · Principal Q43](#services-interview-principal/h-q43-what-s-your-strategy-for-tech-debt-and-a-modernisation-roadmap)

---

### Q42. Checkout spans seven teams. Saga orchestration or choreography, and how does it hold up at scale?

**Short answer:** Orchestrate the business-critical process that needs compensations and end-to-end visibility; choreograph the loosely coupled reactions after it. One team owns the orchestrator, which knows the *order* of steps but none of the *rules*. Participants own their steps behind idempotent command APIs.

**Full answer:**

The year 1 incident settled the question for the core flow. A seven-handler choreography captured Trisha's payment without reserving stock and held her credit for three days, and nobody could trace why. The deciding factors:

| Factor | Points to orchestration | Points to choreography |
|---|---|---|
| Steps | Five or more | Two or three |
| Teams | Several, with one accountable owner | One, or truly independent consumers |
| Compensation | Needed and ordered | Not needed |
| Visibility | Someone must answer "where is order 8812?" | Nobody needs the whole picture |
| Timeouts | Business deadlines on the whole flow | Each reaction stands alone |

NexusCommerce runs a **hybrid**:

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

The saga's states make the pivot explicit:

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

**At scale**, the orchestrator runs on Durable Functions in the .NET isolated worker with the Durable Task Scheduler as its backend, so orchestration state isn't competing with app storage. Inputs stay small (IDs and claim tokens). Each activity carries `orderId:step` as an idempotency key. Credit uses a **semantic lock**: a visible `Held` status that other requests respect, because sagas give no isolation.

**What great candidates add:**
- **Pivot thinking**: compensatable steps, then the point of no return, then retryable-only steps.
- **Human steps**: an order above the credit limit waits for an underwriter via an external event and a 48-hour durable timer.
- Each saga instance has a **timeline** in tracing, keyed by order ID, so support can answer "where is it?" in seconds.

**Red flags:**
- "Choreography is always more decoupled." Events couple through their schema and timing; they just hide it.
- An orchestrator that writes to other services' databases.
- "Compensation means deleting the rows."

**Interviewer follow-up:** *The Payments team refuses to be "commanded" by the Orders team's orchestrator. How do you resolve it?*

**Answer:** Separate owning the *process* from owning the *step*. Payments owns its command API, its contract, its idempotency rules and its compensation (`VoidAuthorisation`). Orders owns only the sequence. If Payments wants no runtime coupling, the orchestrator sends the command to a queue Payments owns and waits for a reply event (asynchronous request-reply). Either way, the contract is Payments', versioned and published.

**Interviewer follow-up:** *An instance has waited three days for a PayRail webhook. What should have happened, and what do you do now?*

**Answer:** Every wait needs a durable timer. The orchestrator should have raced the webhook against a timer and, on timeout, asked PayRail's status API directly. Webhooks get lost. Now: query PayRail for the payment's real state, raise the matching external event into the instance so it resumes idempotently, and release Trisha's held credit if the payment never happened. Then add a reconciliation job that finds instances waiting longer than their budget.

**Interviewer follow-up:** *You need a breaking change to the saga with 12,000 instances in flight. How?*

**Answer:** Never change the step sequence under a running instance, because replay would diverge from history. Deploy the new logic as a new orchestrator version side by side, route new orders to it, and let old instances drain on the old code. Durable Functions has versioning support for this; check the current docs for the exact mechanism. Remove the old version only when its instance count reaches zero.


**Go deeper:** [Chapter 3](#dp-saga) · [Services · Senior Q27](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work) · [Messaging · Ch 8 · 7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions)

---

## Data, events and consistency

### Q43. Himani needs a tamper-evident history of every credit-limit change. Would you event-source the Credit domain in a regulated setting?

**Short answer:** Event-source the **credit-limit aggregate** only, because there the history *is* the domain: who raised whose limit, under which policy, and why. Don't event-source the rest of Credit. Add tamper evidence with hash-chaining and immutable archive storage, keep personal data out of events (or crypto-shred it), and serve every query from projections.

**Full answer:**

First separate the requirement from the pattern. "Audit" is a requirement. Event sourcing is one way to store state. Regulators want to know who did what, when, why, under which rule, what it was before, and proof it wasn't altered. Three options meet that:

| Option | Fits when | Cost |
|---|---|---|
| Temporal or history tables | You need "what changed and when" | Low |
| Ledger tables in Azure SQL Database (check current feature scope) | You need cryptographic tamper evidence on relational data | Low–Medium |
| **Event sourcing** | Decisions are made *from* history, and intent matters | Very high |

Credit limits pass the third test. "Available credit at 14:03 on the day of Trisha's disputed order" must be replayable. `LimitRaisedByUnderwriterOverride` means something a changed column can't.

```mermaid
flowchart LR
  CMD["Credit commands<br/>with actor and reason"] --> AGG["CreditLimit aggregate"]
  AGG -->|"append with expected version"| ES["Cosmos DB event store<br/>one stream per buyer"]
  ES --> CF["Change feed"]
  CF --> PROJ["Projections<br/>current limit, history views"]
  CF --> ARC["Blob Storage archive<br/>immutable, hash-chained"]
  KV["Key Vault<br/>per-buyer data keys"] -.->|"encrypt personal fields"| AGG
```

Each event records the actor, a reason code, the **policy version** that allowed the decision, and two times: when it took effect and when it was recorded. Corrections are new events, never edits. Each event carries the hash of the previous one, and the change feed copies events into Blob Storage under an immutability policy, so tampering with the operational store is detectable against the archive.

**What great candidates add:**
- **Bitemporality**: effective time vs recorded time, because backdated corrections are normal in credit.
- Event **schema evolution** planned on day one: versioned event types and upcasters.
- The scope discipline: Credit's *hold* and *exposure* calculations stay as state, fed by events.

**Red flags:**
- "Event-source everything so we have an audit trail."
- Handling erasure by editing or deleting events in the stream.
- No plan for how queries work without a projection.

**Interviewer follow-up:** *A buyer's former employee exercises their right to erasure. Their name is in 3,000 credit events.*

**Answer:** Design so this is cheap: events hold an actor ID, not a name, and personal fields live in a separate store you can erase. Where personal data must be in the event, encrypt it with a per-subject key in Key Vault and delete the key (crypto-shredding). The event stays; the personal data becomes unreadable. And ask legal first: financial record-keeping duties may require keeping some data, so the design must support both outcomes.

> 🔗 **Deep dive:** Erasure across services is already covered in detail in [Services · Ch 3 · Who owns the data? — Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests).

**Interviewer follow-up:** *Rebuilding the credit projections takes nine hours. Does that matter?*

**Answer:** Yes, because a projection bug means nine hours of wrong answers, and it lengthens recovery after a disaster. Use snapshots per stream, rebuild in parallel per partition, and rebuild into a *new* projection while the old one keeps serving, then switch (blue-green projections). Projections must be idempotent so a half-finished rebuild can restart safely.

**Interviewer follow-up:** *Why not just use temporal tables and be done?*

**Answer:** For most of Credit, I would. Temporal tables answer "what was the value at time T" cheaply. They don't capture *intent* or *the rule that allowed it*, and they make "replay the decision with the policy of that day" awkward. If the regulator only asks "what changed", temporal or ledger tables win and event sourcing is overkill.


**Go deeper:** [Chapter 4](#dp-cqrs-event-sourcing) · [Services · Ch 3 · Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) · [Messaging · Ch 10 · Versioning strategies](#messaging-schemas/h-versioning-strategies)

---

### Q44. With CQRS in place, what consistency do you actually promise users, and how do you keep the promise?

**Short answer:** Promise consistency **per screen**, in user language: people always see their own changes immediately, reads never go backwards within a session, other people's changes appear within a stated bound with an "as of" time, and decisions that need strong consistency read the write model. Then measure projection lag as an SLI and degrade visibly when it's breached.

**Full answer:**

"Eventually consistent" isn't a promise anyone can test. A principal turns it into a table:

| Screen | Promise | How |
|---|---|---|
| Order confirmation | Read-your-own-writes | The command's response carries the new state |
| Supplier profile and bank details | Read-your-own-writes | Version token with fallback to the write model |
| Supplier dashboard | Bounded staleness, 90 s, "as of" shown | Change feed lag SLO plus cache lifetime |
| Catalogue search | Eventual, up to 5 minutes | Indexer schedule |
| Available credit at checkout | **Strong** | Read from the Credit write model, never a projection |

The version-token technique is the workhorse:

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

The fallback is rate-limited, so a projection outage can't flood the write model. The change feed processor's estimator gives lag per partition. If lag exceeds its budget, the portal shows a banner rather than silently serving old data.

> 🔗 **Deep dive:** Session tokens and causal consistency are already covered in detail in [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**What great candidates add:**
- "Consistency is a UX decision": product signs off the table.
- Monotonic reads: pin a session to one replica or carry a version, so a refresh never shows *older* data.
- The observation that if most screens need read-your-own-writes, CQRS may be the wrong pattern there.

**Red flags:**
- "Users will just refresh."
- Promising strong reads from an asynchronously filled read store.
- Hiding lag instead of measuring and showing it.

**Interviewer follow-up:** *During a backfill, projection lag jumps from 2 seconds to 20 minutes. What should the design have done?*

**Answer:** Backfills and live traffic should never share a lane. Run the backfill as a separate processor with its own lease container and a throughput cap, writing to a new projection, then switch. Live updates keep their own processor and their own lag SLO.

**Interviewer follow-up:** *Prerna edits on her laptop and checks on her phone. Does your read-your-writes promise hold?*

**Answer:** Not with client-held tokens, because her phone doesn't have the laptop's version. Make it server-side: store "last write version per user per entity" in a fast store, and have every read compare against it. Alternatively, route that user's reads of that entity to the write model for a short window after a write.

**Interviewer follow-up:** *Can't you just set Cosmos DB to Strong consistency and stop worrying?*

**Answer:** No. Consistency levels describe replicas of *one* container. The read model is a different container filled later by your own pipeline, so no database setting covers that gap. Strong consistency also isn't available on accounts with multi-region writes, and it costs latency and throughput on every read.


**Go deeper:** [Chapter 4](#dp-cqrs-event-sourcing) · [Chapter 13 · Pattern interactions and conflicts](#dp-selection-matrix/h-pattern-interactions-and-conflicts) · [System Design · Tier 2 Q20](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency)

---

### Q45. Orders are partitioned by buyer, supplier queries fan out and the biggest buyer runs hot. Design the sharding strategy and reshard without downtime.

**Short answer:** Separate the two problems. Supplier fan-out is a **query** problem: solve it with an index table by supplier. Trisha's hot partition is a **write-distribution** problem: solve it with a hierarchical partition key such as tenant then store. Reshard by building the new container, backfilling and tailing the change feed, comparing, then flipping reads and writes by cohort, with a rollback window.

**Full answer:**

Start from access patterns and write volume:

| Access pattern | Volume | Needs |
|---|---|---|
| Buyer places and views orders | Most writes, many reads | Single-partition writes and reads |
| Supplier lists their orders | Heavy at 09:00 | Single-partition read by supplier |
| Trisha's chain at promotion time | A large share of all writes | Spread across physical partitions |

The design: keep orders keyed for buyers, but switch to a **hierarchical partition key** `/tenantId/storeId`. Queries for one tenant route to a subset of physical partitions, and a big tenant can grow beyond one logical partition's storage limit (check the current limit). Add a `supplier-orders` **index table**, fed by the change feed, for supplier queries.

Resharding is a state machine you can step back through:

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

Reads flip first, because a wrong read is recoverable and a wrong write isn't. Writes flip per cohort via a flag in App Configuration, smallest buyers first, Trisha last.

> 🔗 **Deep dive:** Resharding approaches are already covered in detail in [System Design · Ch 4 · Replication, partitioning and sharding — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime).

**What great candidates add:**
- Transactional batches only work inside one logical partition, so the key decides what can change atomically.
- Uniqueness of `id` is scoped to the logical partition, which matters when keys change.
- The order-of-operations rule: scale up, cache and index *before* resharding.

**Red flags:**
- Partitioning by date ("today" is always hot).
- A random GUID key that makes every query a fan-out.
- "We'll take a maintenance window."

**Interviewer follow-up:** *Why not just add the index table and leave the key alone?*

**Answer:** Often that's the right first move, and it's cheaper. The index table fixes supplier reads. It doesn't fix Trisha's hot writes. If her promotion traffic is being throttled on one partition, only a key change spreads it. Do the cheap fix first and reshard only if the hot-partition metrics still demand it.

**Interviewer follow-up:** *After you flip writes, a straggler instance still writes one order to the old container. What happens?*

**Answer:** The live tail is still running during the rollback window, so it copies the late write across. Copies are idempotent upserts keyed by order ID. The flag carries a version, so instances that haven't refreshed are detected and recycled. A reconciliation job compares both containers until decommission.

**Interviewer follow-up:** *If this were Azure SQL Database instead of Cosmos DB, would you shard?*

**Answer:** Much later. Scale up first (Hyperscale handles very large databases), add read replicas and caching, and split by bounded context before splitting by key. If sharding is truly needed, use the elastic database tools' shard map and accept that cross-shard queries become fan-out or reporting jobs.


**Go deeper:** [Chapter 5](#dp-sharding-index-static) · [System Design · Tier 3 Q47](#sd-interview-tier3/h-q47-pulsestream-s-main-relational-database-is-40-tb-and-near-its-limits-migrate-it-to-sharded-storage-with-zero-downtime) · [Services · Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo)

---

## Legacy, integration and the edge

### Q46. LedgerPro has no seams: a shared database, a nightly SOAP batch and cryptic status codes. How do you strangle it?

**Short answer:** Create seams before migrating anything: an edge seam (route invoice APIs through APIM), a data seam (read-only change capture on LedgerPro's tables), a batch seam (replace the nightly file feed) and a code seam (an `IInvoiceLedger` abstraction in the monolith). Put a translation-only ACL behind them, then move one capability at a time with shadow runs, reconciliation and cohort cut-overs.

**Full answer:**

"No seams" really means "no seams *yet*". The strangler fig needs somewhere to intercept, so you create four:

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

Then migrate capability by capability: credit notes first (low volume, easy to reconcile), invoices next, statements last. Each capability goes through **shadow run** (new system computes, old system stays authoritative), **reconcile** (diff totals per supplier daily), **cohort cut-over** and **retire**. Every cut-over has an exit criterion signed by Himani: diff below 0.01% across two month-ends.

The dotted line is **legacy mimic**: while finance keeps LedgerPro as the book of record, the new service writes results *back* through the ACL, so old reports keep working.

> 🔗 **Deep dive:** Pinning legacy behaviour with characterisation tests is already covered in detail in [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change). Strangler basics are in [Services · Senior Q22](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration).

**What great candidates add:**
- **Transitional architecture**: code built to be thrown away, budgeted and dated like any other work.
- **One writer per table at every moment**: ownership flips table by table, never shared.
- The ACL's two rules: translation only, and a death date per mapping.

**Red flags:**
- A second big-bang rewrite after the abandoned nine-month one.
- New code writing directly into LedgerPro's database.
- An ACL that grows business rules.

**Interviewer follow-up:** *Finance insists LedgerPro stays the system of record for 18 more months. Does the plan survive?*

**Answer:** Yes, through legacy mimic. The new service computes invoices and writes them back into LedgerPro through the ACL, so LedgerPro remains the official book. Reconciliation runs in both directions. When finance is ready, you flip which side is authoritative; the integration work is already done and proven.

**Interviewer follow-up:** *The ACL is already 46,000 lines. Do you rewrite it?*

**Answer:** No, I triage it. Separate pure mappings from business rules. Move the rules into the domain behind tests. Tag each mapping with the capability it serves, so it's deleted when that capability moves. Track ACL size as a metric that must fall every quarter. A growing ACL means the strangler has stalled.

**Interviewer follow-up:** *How do you know a capability is safe to cut over?*

**Answer:** Evidence across the awkward cases, not a demo: a shadow run across at least two month-ends, a diff rate under the agreed threshold, every known LedgerPro quirk (status "7Z", credit-note reversals) covered by a characterisation test, a one-switch rollback per cohort, and written sign-off from Lavanya and Himani.


**Go deeper:** [Chapter 6](#dp-strangler-acl) · [Chapter 13 · Composition 2](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction) · [Services · Principal Q60](#services-interview-principal/h-q60-plan-the-migration-of-a-15-year-old-net-monolith-to-azure-services-with-zero-downtime)

---

### Q47. Seven teams and three client apps. Who owns the API gateway and the BFFs?

**Short answer:** The platform team owns the gateway as a *product*: the instance, shared policy fragments, guardrails and the deployment pipeline. Domain teams own their API definitions and routes, shipped self-service through pull requests (APIOps). Each client team owns its own BFF. Business logic belongs to none of these layers; it stays in the domain services.

**Full answer:**

The year 2 mess had two causes: a central team that handled every route change by ticket, and a "mobile BFF" owned by a backend team that served every client. Ownership is the fix, written down:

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

APIM's workspaces feature lets teams manage their own APIs inside a shared instance; check the current docs for which tiers support it. The pipeline rejects policies that call `send-request` to domain services or contain long expressions, which is how pricing logic crept in last time.

**What great candidates add:**
- **Conway's law** used on purpose: the BFF boundary matches the client team boundary.
- A gateway **change budget** and canary for policy changes, because a bad policy is an outage for everyone.
- API versioning and deprecation rules enforced at the gateway, not negotiated per team.

**Red flags:**
- "The platform team reviews every route."
- One BFF shared by mobile, web and partners.
- Business rules in policy expressions "because it's faster to ship".

**Interviewer follow-up:** *The mobile BFF has started calculating volume-tier discounts. What do you do?*

**Answer:** Move the calculation to Pricing and have the BFF call it. A BFF shapes and combines data for one client; the moment it holds a business rule, the web app and the partner API will compute different prices. Add an architecture test or review rule: BFFs may depend on service clients, never on pricing or credit libraries.

**Interviewer follow-up:** *The supplier portal and a new supplier mobile app want to share one BFF. Allow it?*

**Answer:** Only if they're the same *experience*: same users, same journeys, same release rhythm. If the mobile app has different screens and connectivity needs, give it its own BFF. Some duplication between BFFs is the price of independence; extract shared *plumbing* into a library, not shared endpoints.

**Interviewer follow-up:** *The gateway is now a single point of failure. What's the plan?*

**Answer:** Zone redundancy within each region, an APIM gateway per geography behind Front Door, and static stability: if the management plane is unavailable, the running gateways keep serving the last good configuration. Policy deployments go through canaries like code.

**Go deeper:** [Chapter 7](#dp-gateway-bff) · [Services · Ch 7 · Backend for Frontend: a concierge for each kind of guest](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest) · [Services · Principal Q55](#services-interview-principal/h-q55-how-do-you-govern-apis-and-events-across-40-teams-without-becoming-a-bottleneck)

---

### Q48. Nine services in C#, Node and Python need retries, mTLS and secrets. Sidecar, shared library or service mesh?

**Short answer:** Ask where the knowledge lives. Concerns that need application knowledge, such as retries that depend on idempotency, belong in a library or app code. Concerns that don't, such as mTLS, secret loading and pub/sub plumbing across three languages, belong in a sidecar like Dapr. Reach for a full service mesh only when you need uniform traffic policy across many services on AKS and have a team to run it.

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
| Polyglot consistency | Poor: three libraries drift | Good: one HTTP or gRPC API | Good, and invisible to the app |
| Knows business context | Yes | No | No |
| Latency | None added | A local hop | A proxy hop each way |
| Upgrade path | Rebuild every service | Platform-managed | Platform-managed |
| Resource cost | None | One extra container per replica | One proxy per replica, plus a control plane |
| Operational skill | Low | Medium | High |

NexusCommerce's answer: **Polly v8 through `Microsoft.Extensions.Http.Resilience`** in the C# services for retries and breakers. **Dapr on Container Apps** for pub/sub, secrets and service invocation with mTLS, because it gives Node and Python the same building blocks. **An ambassador** container for LedgerPro's legacy protocol. **No mesh**: Container Apps already provides mTLS between apps where needed, and a mesh would have added a control plane nobody wanted to run at 03:00.

One verified constraint shapes the plan: on Container Apps, Azure upgrades the managed Dapr version automatically, and you can't pin it. So Dapr behaviour must be covered by contract tests that run against each new version in a staging environment.

**What great candidates add:**
- **One retry layer per hop**: if Dapr resiliency policies retry and Polly retries, you've built a retry storm.
- The **sidecar tax** on 40 tiny services, and the cold-start cost when scaling to zero.
- The exit: Dapr's building blocks are swappable components, so leaving is cheaper than leaving a mesh.

**Red flags:**
- "Netflix uses a mesh, so we should."
- A sidecar in a one-language shop where a library would do.
- No answer for version upgrades.

**Interviewer follow-up:** *A managed Dapr upgrade changes retry behaviour in production. You couldn't pin the version. What should have caught it?*

**Answer:** A staging Container Apps environment that receives the platform upgrade first (it runs the same managed version), plus contract tests for the Dapr APIs you rely on: delivery semantics, retry counts, dead-letter routing. Watch the release notes and alert on behavioural metrics such as redelivery rate, not just errors.

**Interviewer follow-up:** *Both Polly and a Dapr resiliency policy retry the same ShipWise call. Which one goes?*

**Answer:** Keep the retry where the idempotency knowledge lives. The Orders code knows the ShipWise booking key, so Polly keeps the retry and the Dapr policy for that call is set to no retries. The Dapr policy can still apply a timeout and circuit breaker if those are the platform's standard.

**Interviewer follow-up:** *When would you move from Container Apps to AKS with a mesh?*

**Answer:** When you need things Container Apps doesn't give you: fine-grained traffic policies between many services, multi-cluster topologies, or specific mesh features your security team requires. And when you have a platform team sized to run it. Without that team, the mesh becomes the outage.

**Go deeper:** [Chapter 8](#dp-sidecar-ambassador) · [Messaging · Principal Q51](#messaging-interview-principal/h-q51-when-would-putting-dapr-in-front-of-your-broker-be-a-mistake) · [Services · Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh)

---

## Resilience and large payloads

### Q49. Design the resilience pipeline for checkout's call to ShipWise, with a retry budget across every layer.

**Short answer:** First, take ShipWise off checkout's critical path: book shipments asynchronously. For the calls that remain, use one retry layer per hop with jitter, a timeout per attempt inside a total budget derived from the caller's deadline, a circuit breaker with a designed fallback, a bulkhead around ShipWise, and a fleet-wide retry budget so retries can add at most about 10% to ShipWise's traffic.

**Full answer:**

The year 3 outage had two root causes: ShipWise was on the synchronous checkout path, and three layers retried. Fix the shape first. Checkout now only needs a *quote* (cached per postcode band and weight for 15 minutes). The *booking* happens after the order is confirmed, from a queue.

Then design the remaining hop as a deadline-driven pipeline:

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

The order matters: total timeout outermost, then retry, then breaker, then the per-attempt timeout. When the breaker is open, the retry ends immediately instead of hammering ShipWise.

| Layer | Retries? | Why |
|---|---|---|
| Buyer app | No automatic retry on checkout; idempotency key on resubmit | Users double-tap |
| APIM | No | It can't know what's safe to repeat |
| Orders, Polly | One retry, jitter, inside the breaker | Knows the call is an idempotent quote |
| Dapr policy for this call | None | Avoid a second layer |
| Booking queue consumer | Delivery count 5, rescheduled with backoff, then dead-letter | Slow outer loop owned by the broker |
| Fleet | Retry budget: retries ≤ 10% of ShipWise calls per minute | Stops a brownout becoming an outage |

> 🔗 **Deep dive:** Retry budgets are already covered in detail in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does), and the basics in [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

**What great candidates add:**
- **Deadline propagation**: each hop gets "time left", not a fixed timeout.
- Treat 429 with `Retry-After` differently from 503; never retry 4xx validation errors.
- Load shedding: when Orders itself is saturated, reject early and cheaply.

**Red flags:**
- "Retry three times everywhere."
- A breaker with no fallback.
- Inner timeouts longer than the caller's.

**Interviewer follow-up:** *The breaker is open. What does Trisha see?*

**Answer:** Her order is accepted with a cached quote and "delivery date to follow". The booking waits in its queue until ShipWise recovers. If the real cost turns out to be higher than the quote, a business rule decides: absorb small differences, or ask the buyer to confirm. That rule is Lavanya's call, not the breaker's.

**Interviewer follow-up:** *Why not hedge the quote call to cut tail latency?*

**Answer:** Hedging sends a second request before the first fails. It's fine for idempotent reads when the dependency has spare capacity. During a brownout it doubles load at the worst moment. If I hedged, I'd cap hedges with the same retry budget and disable them when the breaker is half-open.

**Interviewer follow-up:** *How do you prove the pipeline works before the next brownout?*

**Answer:** Inject latency and errors with Azure Chaos Studio or at the ambassador in a pre-production stamp, then watch three numbers: calls per booking (should stay at or below the budget), checkout success rate, and breaker state changes. Repeat it as a quarterly game day with Charu's on-call team.

**Go deeper:** [Chapter 9](#dp-resilience) · [Chapter 13 · Pattern interactions and conflicts](#dp-selection-matrix/h-pattern-interactions-and-conflicts)

---

### Q50. A supplier uploads a 200 MB catalogue. Claim check, large broker messages or streaming?

**Short answer:** None of the bytes go through the broker. The supplier uploads directly to a quarantine storage account with a short user delegation SAS (valet key). A malware scan releases the file. Then a claim-check message starts a pipeline that splits the file into chunks processed by competing consumers. Large broker messages suit occasional medium payloads; streaming suits data that's naturally a stream of records, not a file.

**Full answer:**

| Option | Fits when | Breaks when |
|---|---|---|
| **Claim check** | Payloads are large or variable, and several steps need a reference | Blob lifetime is shorter than message lifetime; references leak |
| **Premium large messages** | Occasional payloads of a few MB that must arrive atomically with the message | Big or frequent payloads eat broker throughput; still has a ceiling (check the current limits) |
| **Event Hubs streaming** | Data is naturally many small records arriving continuously | You actually have one file that must be validated as a whole |
| **Direct to Blob plus a pipeline** | Users upload files | Never; this is the default for uploads |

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

The import itself is long-running, so the portal uses **asynchronous request-reply**: the upload call returns 202 and a status URL showing "scanning, 14 of 40 chunks imported, 3 rows rejected".

The claim check has four rules at NexusCommerce:

1. **Content-addressed names**: the blob name includes the file's SHA-256, so a re-upload is detected and processing is idempotent.
2. **Lifetime rule**: blob retention ≥ message time-to-live + dead-letter retention + replay window.
3. **Identity, not SAS, inside**: consumers read with managed identities scoped to the container. The SAS was only for the supplier's upload, write-only, 15 minutes.
4. **Untrusted bytes stay quarantined**: a separate storage account, and nothing reads them before the scan verdict.

> 🔗 **Deep dive:** Direct-to-blob uploads are already covered in detail in [System Design · Ch 10 · Blobs, search and data pipelines — Part A: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api).

**What great candidates add:**
- Blob index tags plus lifecycle rules to clean up orphans automatically.
- Validation of the whole file (headers, totals) *before* chunking, so suppliers get one clear error, not 40.
- Per-supplier quotas, so one supplier's nightly upload can't starve interactive traffic.

**Red flags:**
- Base64 inside a JSON message.
- A week-long SAS embedded in messages.
- No malware scan on supplier files.

**Interviewer follow-up:** *A message sat in the dead-letter queue for 14 days; the blob lifecycle rule deleted the file after 7. Now what, and what's the rule?*

**Answer:** Now: ask the supplier to re-upload, because the claim is dead. The rule: claim lifetime must exceed the message's whole possible life, including dead-letter retention and the replay window. Better still, the lifecycle rule should delete only blobs tagged `processed`, and the tag is set by the final consumer.

**Interviewer follow-up:** *Twelve consumers each need the 200 MB file. Is the claim check still right?*

**Answer:** The claim check is, but letting twelve consumers each parse the raw file isn't. Have one step normalise it into derived artefacts (validated chunks, a product delta) and let the others consume those. You pay the parsing cost once and give consumers a stable contract instead of a supplier's CSV quirks.

**Interviewer follow-up:** *Why not just put Service Bus on Premium and send large messages?*

**Answer:** Large messages consume broker throughput and memory, still have a size ceiling, can't be streamed, and tie your design to a tier. They're fine for an occasional few-MB document that must arrive atomically with its metadata. A 200 MB file is a storage problem, not a messaging problem.

**Go deeper:** [Chapter 10](#dp-claim-check-async) · [Chapter 12](#dp-ops-security) · [Messaging · Ch 4 · Azure Service Bus — 9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check)

---

## Multi-region, tenancy and residency

### Q51. Expanding into the EU and APAC: deployment stamps, geode or multi-region active-active?

**Short answer:** They answer different questions, so you combine them by data class. **Stamps** give scale units, tenant placement and a small blast radius. **Geode** lets any region serve any user from replicated data; it fits read-mostly global data like the catalogue. **Active-active writes** let several regions accept writes; NexusCommerce uses them only for mergeable data. Money, stock and orders get a single writer in the buyer's home stamp.

**Full answer:**

| Pattern | Question it answers | Consistency cost | NexusCommerce use |
|---|---|---|---|
| Deployment stamps | "How do we add capacity and limit blast radius?" | Cross-stamp queries are eventual | Every buyer has a home stamp |
| Geode | "How does every region serve every user quickly?" | Replicated data, eventual | Catalogue, read-only copy in every stamp |
| Multi-region active-active | "How do writes survive a region loss?" | Conflicts; no Strong consistency in Cosmos DB with multi-region writes | Only for mergeable data such as saved lists |
| Active-passive pair | "How does a stamp survive its region failing?" | Some data loss up to the RPO | Each stamp has a paired standby |

```mermaid
flowchart TB
  D{"What kind of data?"} -->|"tenant-owned, money, stock"| ST["Home stamp, single writer<br/>active-passive pair for DR"]
  D -->|"read-mostly, global, no personal data"| GE["Geode-style read replicas<br/>in every stamp"]
  D -->|"mergeable, per-user lists"| AA["Multi-region writes<br/>with a conflict policy"]
  D -->|"legally resident"| RES["Stamp inside the geography<br/>no replicas outside it"]
```

Routing uses a small **stamp directory** (buyer to home stamp), cached at the edge, with the home stamp also carried as a token claim. Stamps are created from one versioned Bicep template and deployed in rings: one canary stamp, then the rest.

> 🔗 **Deep dive:** Choosing a multi-region data shape is already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**What great candidates add:**
- **Static stability**: stamps keep working if the global layer fails.
- "Global control plane, regional data plane."
- Stamp **capacity triggers**: a new stamp when an existing one reaches a planned utilisation, not when it's on fire.

**Red flags:**
- "Active-active everywhere for availability," including credit balances.
- One global database behind regional stamps.
- Stamps built by hand.

**Interviewer follow-up:** *Trisha's chain operates in both the EU and APAC. Which stamp is home?*

**Answer:** Model the tenant at the level the law and the business work at: each legal entity, or buying region, gets its own home stamp. Group-level reporting reads aggregated, residency-safe data from both. A single "home" for a multinational tenant usually breaks either residency or latency.

**Interviewer follow-up:** *The stamp directory is down. Does checkout stop?*

**Answer:** It mustn't. Tokens carry the home-stamp claim, so most requests need no lookup. The edge caches directory entries with a long lifetime and serves stale entries when the directory is unreachable. The directory itself is replicated. Only *moving* a tenant between stamps pauses during the outage.

**Interviewer follow-up:** *When would you accept geode for orders?*

**Answer:** Only if every order has exactly one writing region, for example its buyer's home region, and other regions serve read-only copies. That's really stamps plus read replicas. True any-region writes for orders would need conflict handling on stock and credit, which is exactly what we refuse to do.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 13 · Composition 5](#dp-selection-matrix/h-composition-5-deployment-stamps-sharding-a-read-only-geode)

---

### Q52. Trisha's promotion slows down every other buyer. Design tenant isolation and noisy-neighbour protection.

**Short answer:** Layer the defences: per-tenant rate limits at the gateway sized by tier, separate lanes for interactive and batch work, partition keys that spread big tenants, per-tenant telemetry so you see it coming, and an isolation **tier model**: pooled, pooled with quotas, or a dedicated stamp for the biggest tenants. Tie the tiers to contracts, because isolation is a product decision as much as an engineering one.

**Full answer:**

A **noisy neighbour** is a tenant whose load degrades service for others on shared resources. Trisha's promotion hit four shared resources at once: the gateway, Orders' compute, one hot Cosmos DB partition and the price-list workers.

| Tier | Who | Isolation | Cost to NexusCommerce |
|---|---|---|---|
| Pooled | Most buyers | Shared everything, fair-share limits | Lowest |
| Pooled with quotas | Large buyers | Reserved burst allowance, own queue lanes | Medium |
| Dedicated stamp | The largest buyers, by contract | Own stamp, own capacity | Highest, priced into the contract |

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

Rate limits key on the tenant claim in the token, never the IP address, because Trisha's 600 stores share a few corporate egress IPs. Batch work such as price-list generation goes to priority queues with capped consumers, so it can't starve checkout. Cosmos DB uses hierarchical keys so one tenant's writes spread across physical partitions; for throughput per workload, look at the SDK's throughput control options (check the current docs).

> 🔗 **Deep dive:** Multi-tenancy patterns are already covered in detail in [Services · Principal Q52](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose), and hot keys in [System Design · Ch 4 · Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes).

**What great candidates add:**
- A **promotion calendar** with key accounts, so capacity is pre-scaled for known peaks.
- **Cost per tenant** for Himani: noisy neighbours are a margin problem too.
- Fairness by weighted shares rather than first come, first served.

**Red flags:**
- "Just scale up."
- One global rate limit that punishes small buyers for Trisha's traffic.
- Dedicated infrastructure for every tenant "to be safe".

**Interviewer follow-up:** *Trisha's contract says "unlimited ordering". Can you rate-limit her?*

**Answer:** Limits apply to *rate*, not *volume*: she can place unlimited orders, just not 3,000 a second without notice. The practical answer is commercial: agree a burst allowance, pre-scale for her scheduled promotions, and offer the dedicated-stamp tier if she needs guaranteed capacity. Lavanya owns the contract wording; engineering provides the numbers.

**Interviewer follow-up:** *A big supplier's nightly price-list job starves interactive traffic. Which patterns help?*

**Answer:** Priority Queue and Queue-Based Load Leveling: batch work goes to its own low-priority queue with capped KEDA scaling, on a separate consumer pool, ideally separate compute. That's a bulkhead between batch and interactive. If it shares a database, give the batch its own throughput budget too.

**Interviewer follow-up:** *How do you spot a noisy neighbour before buyers do?*

**Answer:** Tag every metric with tenant and stamp. Watch top-N tenants by requests, RU consumption and queue depth, with anomaly alerts on sudden shares (one tenant jumping from 8% to 40% of a stamp). Synthetic probes per stamp catch degradation that per-tenant averages hide.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 12](#dp-ops-security)

---

### Q53. EU buyer data must stay in the EU, but catalogue, identity and fraud checks are global. How do you design it?

**Short answer:** Classify the data first. Personal and order data stays in an EU stamp; global services only ever see non-personal, pseudonymised or aggregated data. Replicate global reference data *into* the region rather than regional data *out*. Remember that residency covers logs, backups, caches, DR replicas and support access too, and check the legal details with counsel rather than guessing.

**Full answer:**

| Data | Class | Where it lives | What crosses the border |
|---|---|---|---|
| Catalogue, prices per contract | Business, no personal data | Global publisher, read-only copy in each stamp | Copies flow *in* |
| Buyer users, addresses, contacts | Personal | EU stamp only | Nothing |
| Orders, credit, invoices | Personal and financial | EU stamp only | Aggregates for group reporting |
| Fraud features | Pseudonymised | Computed in the EU stamp | Tokenised features and a score back |
| Telemetry and logs | Often accidentally personal | EU Log Analytics workspace | Nothing, after scrubbing |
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

Enforce it, don't just document it: Azure Policy with allowed locations per subscription, a data-flow map kept as code next to the infrastructure, and a test that fails the pipeline if an EU resource gets a replica outside the EU.

> 🔗 **Deep dive:** Residency and sovereignty are already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) and [System Design · Tier 3 Q51](#sd-interview-tier3/h-q51-pulsestream-operates-in-the-eu-india-and-the-us-how-do-you-design-for-data-residency-and-sovereignty).

**What great candidates add:**
- The hidden copies: traces with order payloads, cache dumps, support exports, AI prompts.
- Customer-managed keys per geography, so the key boundary matches the data boundary.
- "Legal decides what counts as a transfer; engineering makes every flow visible and switchable."

**Red flags:**
- "We deployed to an EU region, so we're compliant."
- A single global Application Insights resource receiving personal data.
- DR replicas in another geography "because it was the default pair".

**Interviewer follow-up:** *How do you give the EU stamp disaster recovery without leaving the EU?*

**Answer:** Pair it with a second region inside the same geography, and check that every service's replication target stays there: storage redundancy options, Cosmos DB regions, Service Bus geo-recovery and backups. Default region pairs aren't always what residency needs, so choose explicitly and test the failover.

**Interviewer follow-up:** *The global fraud model wants EU order data to improve its accuracy.*

**Answer:** Send features, not records: tokenised buyer IDs, amounts in bands, velocity counts, all computed inside the EU stamp. If the model needs more, train an EU-specific model inside the geography, or use federated approaches. Whatever crosses the border needs a documented legal basis, and that's counsel's decision.

**Interviewer follow-up:** *A support engineer outside the EU needs to debug an EU tenant tonight.*

**Answer:** Just-in-time access with approval, through a masked view that hides personal fields by default, with every session logged. Whether remote viewing counts as a transfer is a legal question; the design makes the safe path the easy one and records everything for the audit.

**Go deeper:** [Chapter 11](#dp-geode-stamps) · [Chapter 12](#dp-ops-security)

---

## Governance, configuration and security

### Q54. How do you govern external configuration and feature flags across forty services?

**Short answer:** One store (App Configuration) with Key Vault references for secrets, accessed by managed identity, changed through pull requests with validation, labelled per environment and stamp. Every flag has an owner, a type, and an expiry; flags roll out ring by ring across stamps; and removing a flag is part of "done". Treat a configuration change as a deployment: canaried, audited and reversible.

**Full answer:**

Configuration outages look like code outages but skip every code safeguard. So the governance mirrors code:

| Concern | Rule |
|---|---|
| Secrets | Never values in App Configuration; only Key Vault references, read via managed identity |
| Change path | Config as code in the repo; PR, schema validation, approval; then pushed by the pipeline |
| Scoping | Labels per environment and per stamp; no "global" key without an ARB note |
| Refresh | A sentinel key triggers refresh; services keep a last-known-good copy |
| Flag types | Release, operational (kill switch), experiment, permission; each with a different lifetime |
| Flag hygiene | Owner, ticket and expiry set at creation; release flags expire within 90 days |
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

App Configuration supports replicas and snapshots; check the current docs for the details. NexusCommerce uses a replica per geography and bakes a snapshot of required keys into each release, so a new replica can start even if the store is unreachable.

> 🔗 **Deep dive:** Feature-flag basics are already covered in detail in [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

**What great candidates add:**
- Kill switches are **tested** in game days; an untested kill switch is a hope.
- Flag-debt metrics per team: count, median age, flags past expiry.
- The distinction between configuration that changes behaviour (treat as code) and tuning values (safer, still audited).

**Red flags:**
- Flags with no owner, and 600 of them.
- Secrets pasted into configuration values.
- Configuration edited in the portal during an incident with no record.

**Interviewer follow-up:** *A single flag flip took down checkout in every stamp. What was missing?*

**Answer:** Rings. The flag should have flipped in the canary stamp first, with automated checks on checkout success, before reaching the rest. A flag change is a deployment and needs the same progressive exposure and automatic rollback. The flag also lacked a stamp label, so "on" meant "on everywhere".

**Interviewer follow-up:** *The configuration store is unreachable when new replicas start during a traffic spike.*

**Answer:** That's the war story from [Chapter 13](#dp-selection-matrix). Replicas must start from a baked-in last-known-good snapshot and treat optional keys as optional. Readiness checks should not depend on the store. A store per geography removes the shared fate between stamps.

**Interviewer follow-up:** *How many flags is too many?*

**Answer:** The number matters less than the age. A long-lived operational kill switch is healthy; a release flag older than 90 days is debt. Report flags past expiry per team, page owners when flags pass expiry, and block new release flags for teams over their limit.

**Go deeper:** [Chapter 12](#dp-ops-security) · [Chapter 6](#dp-strangler-acl) for flags in branch by abstraction

---

### Q55. A large retailer's security audit is in six weeks. Design a zero-trust gatekeeper for the public API.

**Short answer:** Put a gatekeeper in front of everything and make it impossible to bypass: Front Door Premium with WAF at the edge, Private Link to an internal APIM that validates tokens, enforces rate and size limits and strips headers, backends on private networks only. Then assume the gatekeeper can fail: every service still validates tokens and authorises with domain data, service-to-service calls use managed identities and mTLS, and data stores have private endpoints.

**Full answer:**

Microsoft's Gatekeeper pattern puts a dedicated host between clients and the services. It validates and sanitises requests, and it has no access to the data stores itself, so compromising it doesn't hand over the data. Zero trust adds the other half: no layer trusts a request because of where it came from.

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
| Front Door | WAF rules, bot signals, TLS, allowed hosts | Hold secrets beyond its certificates |
| APIM | Token signature, issuer, audience, expiry; tenant rate limits; payload size; strips internal headers | Read data stores or make business decisions |
| Container Apps | Ingress only from APIM's network | Expose a public default domain |
| Services | Token audience and roles again; domain authorisation | Trust a header like `X-User-Id` |
| Data | Private endpoints, Entra authentication | Accept connection strings with passwords |

Federated identity means buyers' staff sign in with their corporate identity and receive NexusCommerce-issued tokens, so services trust one issuer. Uploads go through quarantine before anything reads them.

> 🔗 **Deep dive:** Zero trust and managed identities are already covered in detail in [Services · Ch 10 · Security, secrets and governance — Zero trust in three principles](#services-security/h-zero-trust-in-three-principles) and [Services · Principal Q53](#services-interview-principal/h-q53-design-zero-trust-security-for-swiftbite-s-100-services).

**What great candidates add:**
- A threat model per layer, and **bypass tests** in CI: try every backend URL directly and expect failure.
- A separate admin API surface with stricter policies and its own identity provider rules.
- Health endpoints never exposed publicly.

**Red flags:**
- "APIM validates the JWT, so the services don't need to."
- Backends with public IPs protected only by an IP allowlist.
- Long-lived API keys for partners with no rotation plan.

**Interviewer follow-up:** *A pen tester finds a Container Apps default domain and calls Orders directly.*

**Answer:** Two failures: the environment shouldn't have public ingress, and Orders shouldn't have accepted the call anyway. Make the environment internal, restrict ingress to APIM's subnet, and keep token validation in the service, which would have rejected a call without a valid token for its audience. Add the direct URL to the bypass test suite.

**Interviewer follow-up:** *Partner integrations authenticate with client certificates. Where does that fit?*

**Answer:** At APIM, which validates the client certificate and maps it to a partner identity, then issues or attaches a token the services understand. Certificates need an owner, an expiry alert and a rotation runbook, because expired certificates were one of the year 2 outages.

**Interviewer follow-up:** *What does the gatekeeper cost in latency, and how do you keep it low?*

**Answer:** Measure it per policy. JWT validation with cached signing keys is cheap; outbound calls from policies are not. Keep policies short, cache signing keys, avoid `send-request` in hot paths, and set a latency budget for the edge that's reviewed like any SLO.

**Go deeper:** [Chapter 12](#dp-ops-security) · [Chapter 7](#dp-gateway-bff) · [Chapter 13 · Composition 4](#dp-selection-matrix/h-composition-4-gatekeeper-gateway-offloading-bff-federated-identity)

---

## Undoing mistakes

### Q56. How do you detect a distributed monolith, and how do you undo one without a rewrite?

**Short answer:** Detect it with data: services that deploy in lockstep, high change coupling across repositories, shared databases or domain packages, and deep synchronous call chains. Undo it cluster by cluster: merge services that always change together, give each table one owner, replace shared domain types with per-context contracts, turn synchronous chains into events or orchestrated workflows, and keep the new boundaries with fitness functions.

**Full answer:**

A **distributed monolith** has the coupling of a monolith and the failure modes of a distributed system. NexusCommerce's evidence came from four measurements:

| Signal | How to measure | NexusCommerce, year 4 |
|---|---|---|
| Lockstep releases | Share of releases needing another service deployed together | 31% |
| Change coupling | Pull requests touching more than one service's repository, from git history | Credit trio changed together in 91% of PRs |
| Shared data | Tables read or written by more than one service | 14 tables |
| Synchronous depth | Longest chain of blocking calls on a user request | 6 hops on checkout |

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

The plan, one cluster at a time:

1. **Pick the worst cluster** by lockstep rate and incident count.
2. **Redraw its boundary** around one business capability, with Lavanya, in the ubiquitous language.
3. **Merge or re-cut** the services; keep the old APIs as thin facades until callers move.
4. **Give every table one owner**; others read through APIs, events or their own read models.
5. **Replace shared domain types** with contracts each context owns.
6. **Lock it in** with NetArchTest rules and a CI check that flags new cross-service table access.

> 🔗 **Deep dive:** The SwiftBite version of this question is already covered in detail in [Services · Principal Q41](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together).

**What great candidates add:**
- **Co-change analysis** from version control is cheap, objective and persuasive.
- Conway's law: if one team owns three services that change together, the org chart has already voted.
- "A monorepo isn't the problem; a shared release is."

**Red flags:**
- "Add more events" without moving any boundary.
- A big-bang rewrite back to a monolith.
- Blaming the teams instead of the boundaries.

**Interviewer follow-up:** *Credit and CreditHold always deploy together, but different people wrote them. Merge?*

**Answer:** Yes. They protect one invariant (outstanding holds never exceed the limit), so they're one aggregate and one consistency boundary. Merge them into one service with two modules, and keep module boundaries enforced by architecture tests. Authorship history doesn't define a boundary; the business rule does.

**Interviewer follow-up:** *Thirty services depend on `Common.Domain`. You can't change them all at once.*

**Answer:** Freeze it: no new types. Split plumbing (logging, correlation, result types) into its own package, which is fine to share. For each domain type, the owning context publishes its own contract package, and consumers migrate when they next touch that code. Track remaining references as a metric until it reaches zero.

**Interviewer follow-up:** *How do you convince seven team leads who each like their service?*

**Answer:** With their own data: lead time, lockstep releases, pages at night. Run one pilot merge on the worst cluster and show the before and after a quarter later. Record the decision in an ADR with a revisit trigger, so it's reversible if the numbers go the wrong way.

**Go deeper:** [Chapter 2](#dp-modular-monolith-ddd) · [Chapter 13 · The anti-pattern guide](#dp-selection-matrix/h-the-anti-pattern-guide)

---

### Q57. When would you merge services back together, and how do you do it safely?

**Short answer:** Merge when services change together, share an invariant or a transaction, are owned by the same team, talk to each other chattily, or cost more to run apart than their independence returns. Keep them apart when they truly need different scaling, compliance zones, technology or failure isolation. Merge with the strangler fig in reverse: build the combined service, route traffic to it, move data under one owner, keep external contracts stable, and only then delete the old services.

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

"Runtime needs" means scaling profile, compliance zone, technology and failure isolation. The top-right quadrant is the interesting one: Catalogue and Pricing change together *and* scale differently. That usually means the boundary is in the wrong place, not that they should merge. NexusCommerce moved contract-price rules into Pricing and left the catalogue as read-mostly content.

**Merging safely:**

1. Build the merged service with the old services as **internal modules**, boundaries enforced by tests.
2. Put it behind the same routes; shift traffic cohort by cohort through APIM.
3. Keep **external event contracts unchanged**; consumers shouldn't notice.
4. Move data under one owner. Merging services doesn't force merging stores: Credit kept its event store and its SQL tables.
5. Delete the internal network calls, then the old deployables, then their pipelines and alerts.

This is a well-known move, not a failure. Segment's engineers wrote publicly in 2018 about consolidating over a hundred per-destination services into one, and in 2023 an Amazon Prime Video team described moving a monitoring tool from a distributed serverless design into a single process to cut cost. Both moved a boundary because the evidence said so.

**What great candidates add:**
- Service boundaries are a **team topology** decision as much as a technical one.
- A merged service must stay **modular**, or it slides into a big ball of mud.
- The decision is reversible: modules with clean APIs can be split out again.

**Red flags:**
- Ideology in either direction ("microservices good" or "monolith good").
- Merging across bounded contexts just to reduce the service count.
- Merging and losing clear data ownership in the process.

**Interviewer follow-up:** *Merging would put two teams on one deployable. Is that a problem?*

**Answer:** It can be. Either move ownership so one team owns the merged service, or keep the modules owned separately with code owners per folder and a shared release train with strong tests. If the two teams can't agree on a release rhythm, that's evidence the services shouldn't merge.

**Interviewer follow-up:** *One service uses Azure SQL Database, the other Cosmos DB. Do you migrate one store?*

**Answer:** Not by default. A merged service can own two stores if each fits its data. Only consolidate stores when one is adding cost or operational load without a matching benefit, and treat that as a separate, planned data migration.

**Interviewer follow-up:** *Two years from now, how do you stop the merged service becoming a big ball of mud?*

**Answer:** Keep module boundaries as fitness functions in CI, publish each module's internal API, review module dependencies in the ARB's quarterly check, and keep the option to extract a module when its runtime needs genuinely diverge.

**Go deeper:** [Chapter 2](#dp-modular-monolith-ddd) · [Services · Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) · [System Design · Tier 3 Q52](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture)

---

## The full architecture-review round

### Q58. You chair the architecture review board. Run the review of a proposal that uses every fashionable pattern at once.

The scenario: the Fulfilment team proposes *"An event-sourced, CQRS, choreographed fulfilment flow across nine new services, with multi-region writes so APAC buyers get fast updates."* You have 45 minutes.

**Short answer:** Run it problem first. Restate the problem in numbers, test each pattern against its trigger and boundary, look for pairs that fight, then propose a smaller composition that meets the same goals. Approve what's justified, trial what's uncertain with success metrics, reject what fails its trigger, and record it all in an ADR with revisit triggers. Be firm on the design and generous to the people.

**Full answer:**

**Minutes 0–10: the problem.** You ask what hurts today. The answers: fulfilment status updates arrive 20 minutes late for APAC buyers; support can't see where a shipment is stuck; ShipWise and the warehouse system both need the same order details. Those are the real requirements: freshness for APAC, end-to-end visibility, reliable hand-offs.

**Minutes 10–30: each pattern against its trigger.**

| Proposed | Trigger present? | Cost | Verdict |
|---|---|---|---|
| Nine new services | No: one team, one capability | High | **Reject**: one Fulfilment service with modules |
| Choreography across them | No: the problem *is* visibility | High | **Replace** with an orchestrated workflow owned by Fulfilment |
| Event sourcing for all fulfilment data | Partly: support wants a shipment timeline | Very high | **Shrink**: outbox events plus a timeline projection |
| CQRS | Yes, for the APAC tracking screen | Medium | **Approve**, for that screen only |
| Multi-region writes | No: slowness is a 20-minute batch, not write latency | Very high | **Reject**: read replicas in the APAC stamp |

The interaction check catches two fights: choreography plus event sourcing would make "where is shipment 4471?" *harder* to answer, and multi-region writes on shipment status would need conflict rules for a field that has one natural writer, the warehouse.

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

**Minutes 30–45: decide and record.** The recommended composition spends 8 complexity points instead of the proposal's 21, and fixes the 20-minute delay by replacing the batch with outbox events. The ADR reads, in short:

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

> 🔗 **Deep dive:** How to run decisions across many teams is already covered in detail in [Services · Principal Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

**What great candidates add:**
- They thank the team for a thorough proposal and keep the critique on the design, not the authors.
- They name what **would** change the verdict, so the team knows what evidence to bring back.
- They time-box and decide in the room; the board's value is speed with judgement.

**Red flags:**
- Rubber-stamping because the team is senior or the patterns are popular.
- Vetoing without offering an alternative.
- Reviewing two-way-door decisions that should stay with the team.

**Interviewer follow-up:** *The team lead says the ARB slows teams down. Is she right?*

**Answer:** If it reviews everything, yes. The ARB should see only one-way doors: new stores, partition keys, cross-team workflows, regions, platform components. Everything else is a team decision guarded by golden paths and fitness functions. Publish a turnaround promise, such as a decision within five working days, and track it like an SLO.

**Interviewer follow-up:** *The team ships the original design anyway. What do you do?*

**Answer:** First, find out why: maybe the board was wrong, or too slow. Then make the decision observable: fitness functions and policy checks flag the drift in CI. If it's a genuine disagreement, escalate to Vaibhav with both sides' evidence. Escalation is a normal path, not a punishment. And be ready to revise the ADR if their production data proves you wrong.

**Interviewer follow-up:** *What evidence would make you approve multi-region writes for fulfilment later?*

**Answer:** Measured write latency from APAC breaching an agreed SLO after the batch is gone; a business need for APAC warehouses to update status while the home region is unavailable; and a conflict model showing every field has a merge rule or a single writer. With those three, it's a different decision, and the ADR's revisit trigger exists for exactly that.

**Go deeper:** [Chapter 13 · The review checklist](#dp-selection-matrix/h-the-review-checklist) · [Chapter 13 · Complexity budget](#dp-selection-matrix/h-complexity-budget) · [Chapter 3](#dp-saga) · [Chapter 4](#dp-cqrs-event-sourcing)

---

## Key takeaways

- Principal answers start from the **problem in numbers**, end with the **boundary sentence**, and always include a migration path and an exit.
- Compose by **seam**: one pattern, one job. Two patterns doing the same job, such as two retry layers, is the most common source of incidents.
- Consistency is promised **per screen**, measured as an SLI, and never taken from a stale copy when a decision needs strong reads.
- Classify data before choosing between stamps, geode and active-active; money and stock get **one writer**.
- Ownership is architecture: platform teams own gateways as products, client teams own BFFs, domain teams own rules.
- Undoing patterns is a skill: detect distributed monoliths with data, merge services deliberately, and retire patterns that no longer pay rent.
- An ARB reviews **one-way doors** only, decides quickly, and records revisit triggers so decisions stay reversible.

## Sources

- Microsoft Azure Architecture Center, [Cloud Design Patterns](https://learn.microsoft.com/azure/architecture/patterns/), including Gatekeeper, Deployment Stamps, Geode, Claim Check, Saga and Strangler Fig.
- Microsoft Azure Architecture Center, [Performance antipatterns for cloud applications](https://learn.microsoft.com/azure/architecture/antipatterns/).
- Microsoft Learn: [Durable Functions](https://learn.microsoft.com/azure/azure-functions/durable/), [Azure Cosmos DB](https://learn.microsoft.com/azure/cosmos-db/), [Azure API Management](https://learn.microsoft.com/azure/api-management/), [Azure App Configuration](https://learn.microsoft.com/azure/azure-app-configuration/), [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/).
- Martin Fowler's bliki: [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html), [BranchByAbstraction](https://martinfowler.com/bliki/BranchByAbstraction.html), [CQRS](https://martinfowler.com/bliki/CQRS.html), [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html); [Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html); Pete Hodgson, [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html).
- Chris Richardson, *Microservices Patterns*, and [microservices.io](https://microservices.io/).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (1987).
- Michael Nygard, *Release It!*
- Eric Evans, *Domain-Driven Design*; Vaughn Vernon, *Implementing Domain-Driven Design*.
- Neal Ford, Rebecca Parsons and Patrick Kua, *Building Evolutionary Architectures*.
- [Polly documentation](https://www.pollydocs.org/) and [Dapr documentation](https://docs.dapr.io/).
- Segment Engineering, "Goodbye Microservices" (2018), on the [Segment blog](https://segment.com/blog/).
