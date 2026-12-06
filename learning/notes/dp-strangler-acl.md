---
title: Chapter 6 · Strangler fig, branch by abstraction and anti-corruption layer
track: Design Patterns
date: 2026-12-02
summary: Replace LedgerPro-backed invoicing without another big-bang rewrite, by routing work at the edge with a strangler fig, swapping implementations inside the code with branch by abstraction, and keeping LedgerPro's "7Z" world out of the domain with an anti-corruption layer.
---

## In short

Three patterns for living with, and slowly leaving, a system you can't switch off.

> **Related tracks:** [Databases in Depth: Ch 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations); [Databases in Depth: Ch 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations).

- **Strangler Fig** replaces a legacy system **at the routing level**: a facade sends each request to the old or the new system, and the new one takes over piece by piece.
- **Branch by Abstraction** does the same thing **inside the code**: callers depend on an interface, both implementations sit behind it, and toggles decide which one runs.
- **Anti-Corruption Layer (ACL)** is the **border post** between your model and the legacy model. It translates "7Z" and three-letter customer codes into your own language, so the legacy model can't leak in.

The rule that ties them together: **route at the edge, swap in the code, translate at the border, and never let two systems own the same thing at the same time.**

## The architectural crisis

### Tuesday, 10:12, year 2

LedgerPro is fifteen years old. It runs on two Windows VMs in a co-location rack, reachable from Azure over a site-to-site VPN. It speaks SOAP and XML. It is also, for every practical purpose, NexusCommerce's invoicing department: every invoice NexusCommerce has ever sent was created, numbered, posted and tracked by LedgerPro.

Overnight, LedgerPro's vendor applied its quarterly patch. At **10:12** on Tuesday, the first invoice of the day comes back with a status code nobody has seen before: **`7Y`**.

Four places in NexusCommerce's code turn LedgerPro's status into an enum with `Enum.Parse`. All four throw.

- The invoicing job crashes on the first `7Y` and stops. Invoices queue up behind it.
- Credit's "release the credit hold when the invoice is paid" handler crashes, retries, crashes again, and fills the dead-letter queue.
- The supplier portal's "invoices" tab shows a red error box to every supplier.
- The nightly dunning job, which chases late payers, never runs.

By noon, **1,140 invoices** are stuck. Kailash Gupta, the integration engineer who owns everything LedgerPro, is on the phone to the vendor's support line in another time zone, reading XML out loud.

"What does `7Y` mean?" asks Darshan Rane.

"Posted, awaiting e-invoice clearance," says Kailash, after forty minutes on hold. "It's new. For the tax authority's clearance system. It's documented in a patch note we never received."

### How deep does it go?

That afternoon, you ask Ritesh Dutta, the junior developer, to search the codebase for `"7Z"`, LedgerPro's most common status. He comes back pale.

"Twenty-three files. Orders, Credit, Invoicing, the supplier portal, two reports. And `CustomerCode` is a `char(3)` column in three different databases."

It's worse than code. LedgerPro's model has become NexusCommerce's vocabulary:

- **Status codes.** `7Z` means "posted, but tax must be recalculated before the invoice is released". Developers say "it's in 7Z" in stand-ups.
- **Customer codes.** Every buyer has a three-letter LedgerPro code, allocated by hand by the finance team. Trisha's chain is `TRH`. Last quarter, a typo (`THR`, a garden-centre buyer) sent a credit note to the wrong company. There are 17,576 possible three-letter codes, and NexusCommerce already uses 10,800 of them.
- **Formats.** Dates arrive as `DDMMYY`. Amounts arrive as ten-digit strings with two **implied** decimal places, so `0001234500` means 12,345.00. Text arrives in Windows-1252 without saying so.
- **Behaviours.** Credit notes can only be raised against **posted** invoices. Invoice numbers are reset into a new series at year end.

And then there's Ritesh's bug from last month. He built "release credit when the invoice settles". The wiki said `7Z` meant "posted". He reasonably read "posted" as "settled", and the handler released credit holds on invoices that were posted but **unpaid**. Trisha's chain briefly had more than double its usual weekly credit available. Lavanya Kamath caught it in a weekly review.

Ritesh apologised in the retro. Vaibhav Kulshreshtha, the CTO, stopped him.

"That wasn't your mistake. It was ours. We let a vendor's internal code become our language, and then we were surprised when someone misread it."

### The ghost of the rewrite

Everyone in the room remembers **Invoicing 2.0**.

In year 1, a separate team spent **nine months** rewriting invoicing from scratch, intending to switch LedgerPro off in one go. By month nine, their parity spreadsheet had **312 rows** of LedgerPro behaviours, and **96** were still red: credit notes against part-paid invoices, the year-end renumbering, three different tax treatments for EU suppliers, and a rounding rule nobody could explain. Meanwhile, LedgerPro kept changing underneath them. The project was shelved. The branch is still there, 4,000 commits behind `main`.

"Never again," says Vaibhav. "No big-bang. Whatever we do has to ship value in weeks, not quarters."

Himani Ranade, the CFO, adds the constraints that matter to her:

"Two things are non-negotiable. The auditors need invoice numbers **without gaps** within each series, and a general ledger that **closes every month**. Today LedgerPro does both. Whatever replaces it must do both, every single month, including the months in the middle of the migration."

Lavanya speaks for the business:

"In our language, an invoice is **Draft, Issued, Held, Part-paid, Paid, Disputed** or **Voided**. Nobody at NexusCommerce says '7Z'. Except our code."

Kailash puts his hand up.

"I've spent four years being the human anti-corruption layer for LedgerPro. Every question about a status code comes to me. Let's make that layer software, and let's take invoicing away from LedgerPro one slice at a time."

Vaibhav nods. "Kailash leads."

```mermaid
flowchart LR
  LP["LedgerPro<br/>SOAP and XML on Windows VMs"] -->|"7Z, TRH, DDMMYY,<br/>implied decimals"| INV["Invoicing module<br/>in the monolith"]
  INV -->|"status strings"| ORD["Orders"]
  INV -->|"status strings"| CRD["Credit<br/>release when 7Z"]
  INV -->|"char 3 codes"| SUP["Supplier portal"]
  INV -->|"raw XML fields"| REP["Reports"]
  CRD -.->|"misread 7Z"| BUG["Credit released<br/>before payment"]
  LP -.->|"new code 7Y"| CRASH["Enum.Parse throws<br/>in four places"]
```

| Symptom | Pattern that addresses it |
|---|---|
| LedgerPro's codes, formats and concepts appear all over the new code | **Anti-Corruption Layer** |
| A one-shot replacement failed after nine months | **Strangler Fig**, slice by slice, routed at the edge |
| Invoice creation is called from deep inside the monolith and the checkout saga, with no URL to reroute | **Branch by Abstraction** |
| Nobody trusts a new invoice engine with real money until it's proven | **Parallel run** (part of Branch by Abstraction) |

```mermaid
timeline
  title Invoicing and LedgerPro, year 1 to year 3
  section Year 1
    Months 1 to 9 : Invoicing 2.0, a big-bang rewrite
                  : The parity spreadsheet reaches 312 rows
    Month 9 : Rewrite shelved with 96 behaviours still red
  section Year 2
    Quarter 1 : The 7Y patch incident
              : Facade in front and ACL version 1
    Quarter 2 : Native engine in parallel run
    Quarter 3 : Cohort cut-overs, small buyers first
  section Year 3
    Quarter 1 : LedgerPro invoicing goes read-only
    Quarter 2 : Decide the future of the general ledger
```

> **Aha!** The rewrite didn't fail because the team was weak. It failed because a big-bang replacement must match **every** behaviour of the old system **before** it delivers **any** value, while the old system keeps moving. The three patterns in this chapter exist to break that trap: deliver value per slice, and let the old system shrink while you learn its secrets.

## Pattern: Strangler Fig

### The core mechanics

You've met the Strangler Fig before: put a facade in front of the old system, build new pieces beside it, move traffic one route at a time, and delete the old code when nothing calls it.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern) (facade options, YARP, shadow, canary and ramp stages). The frontend version is in [Angular · Ch 17 · Migrating a legacy Angular app — Three strategies](#ng-migration/h-three-strategies-big-bang-incremental-and-strangler-fig), and the agent-assisted version in [Agentic SDLC · Ch 13 — Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net). This chapter goes deeper on the three things those pages touch lightly: **routing granularity, data synchronisation and cut-over of stateful entities.**

**The everyday analogy.** A hotel is renovating one floor at a time while staying open. The reception desk (the facade) decides which floor each new guest goes to. Two rules keep it sane:

- A guest who checked in on an old floor **stays on that floor until they check out**. You don't move them mid-stay because the new floor opened.
- Some services (the restaurant, the laundry) are shared, so the new floors still need to **send their orders** to the old kitchen until the new kitchen opens.

Invoices are those guests. An invoice lives for months: issued, part-paid, disputed, credited, paid. **The system that issued it must own it for its whole life.** And the new invoicing service still has to send journal entries to LedgerPro's general ledger, the "old kitchen", until finance moves the ledger too.

**The plain-English algorithm, the deeper version:**

1. **Install the facade with 100% of traffic going to the old system.** An "empty strangler" changes nothing for users, and it gives you a baseline: request mix, latency, error rates.
2. **Choose a slice along two axes**: a **capability** (issuing invoices) and a **cohort** (which buyers). Cohorts let you start with friendly, low-risk customers.
3. **Decide the system of record for every entity.** Each invoice is owned by the system that issued it, forever. Write the owner **into the identifier**: LedgerPro numbers start `LP-`, native ones start `NX-`.
4. **Route new work by cohort, and existing work by owner.** "Create an invoice for buyer X" asks the cohort rules. "Dispute invoice `LP-…`" goes to LedgerPro, whatever the cohort rules say today.
5. **Synchronise what the old system still needs**, one direction per data item, through an outbox. Never write to both systems from one request.
6. **Prove, then move.** Parallel run (next pattern), then cut over one cohort at a time, watching business metrics, not just error rates.
7. **Drain, then retire.** When a cohort has no open legacy invoices left, its legacy path is dead. When every cohort is drained, the capability is retired.
8. **Decide what never moves.** Some corners of the old system cost more to migrate than to keep behind the ACL. Choose them deliberately, with a cost, and put a date on the review.

#### Routing granularity: what can the facade route on?

| Routing key | Example | Good for | Danger |
|---|---|---|---|
| **Path** | `/invoices/*` to the new service | Whole capabilities with clean URL boundaries | All-or-nothing per path |
| **Operation** | `GET` to new, `POST` to old | Moving reads before writes | Reads and writes of one entity in two systems: consistency trouble |
| **Cohort** (tenant, buyer) | Staff test buyers, then 50 small buyers | Stateful business entities; controlled blast radius | Cohort lists must live in one place |
| **Stable percentage** | 10% of buyers, by a hash of `buyerId` | Stateless or read-only endpoints | Random percentages split one buyer's data across systems |
| **Entity ownership** | `NX-` invoices to new, `LP-` to old | Anything about an existing entity | Needs the owner in the ID, or an ownership lookup |

> **Watch out!** A plain random percentage ("send 10% of invoice requests to the new system") is fine for stateless reads and **dangerous for stateful entities**. Request one creates an invoice in the new system; request two, a dispute on that invoice, is routed at random to the old one, which has never heard of it. For entities, route by **owner**, and pick new owners by **cohort** or by a **stable** hash of the customer ID.

```mermaid
flowchart TB
  USERS["Buyer app and<br/>supplier portal"] --> FD["Azure Front Door<br/>/api/invoices/*"]
  FD --> APIM["Azure API Management<br/>routing facade"]
  APIM -->|"NX- invoices,<br/>list for a stable 25 percent"| NEW["Invoicing service<br/>Container Apps"]
  APIM -->|"LP- invoices,<br/>everything not yet moved"| MONO["Monolith invoicing module<br/>legacy path"]
  NEW --> SQL["Azure SQL Database<br/>NX invoices and numbering"]
  MONO --> ACL["LedgerPro ACL<br/>Container Apps"]
  NEW -->|"LP invoices for<br/>combined lists"| ACL
  NEW -->|"GL journals<br/>through the outbox"| SB["Service Bus"]
  SB --> ACL
  ACL -->|"SOAP over VPN"| LP["LedgerPro<br/>Windows VMs"]
  CFG["App Configuration<br/>issuing cohorts"] -.-> NEW
  CFG -.-> MONO
```

Notice the split of responsibilities. **Issuing** a new invoice doesn't arrive at the facade at all: checkout's saga triggers it from inside the monolith. So the cohort decision for issuing lives in **App Configuration** and is applied **in code** by Branch by Abstraction (next pattern). The facade only needs **ownership** for existing invoices and a **stable percentage** for the combined invoice list, which the new service can compose from both systems.

#### Data synchronisation: who owns what, when

The strangler's hardest part isn't routing. It's that the old system **doesn't stop needing data** when you take work away from it.

| Data | System of record during migration | Direction of sync | Mechanism |
|---|---|---|---|
| Invoices issued before cut-over (`LP-`) | LedgerPro | None; read through the ACL | ACL queries |
| Invoices issued after cut-over (`NX-`) | New Invoicing service | New to LedgerPro, as **journals** only | Outbox, Service Bus, ACL `PostJournal` |
| Invoice number series | Each system owns its **own** series | None | `LP-` continues in LedgerPro; `NX-` from a gapless allocator |
| Buyer master data and customer codes | NexusCommerce | NexusCommerce to LedgerPro | ACL allocates codes automatically |
| Payments against `LP-` invoices | LedgerPro | PayRail events to LedgerPro | ACL `ApplyPayment` |
| Payments against `NX-` invoices | New Invoicing service | None, except journals | Native, plus GL journals |
| General ledger | LedgerPro, until a later decision | Everything posts **into** it | Journals through the ACL |

> **Aha!** Himani's two constraints are both answered by this table. **Gapless numbers**: two series, each gapless within itself, each owned by exactly one system. (Whether two parallel series are acceptable is a question for your auditors and tax rules, not for engineers; NexusCommerce's auditors agreed in writing before the first cohort moved.) **A ledger that closes every month**: every native invoice posts its journal into LedgerPro, so the ledger stays complete throughout.

Here's the journal back-sync for one native invoice:

```mermaid
sequenceDiagram
    participant Saga as Checkout saga
    participant Inv as Invoicing service
    participant DB as Azure SQL
    participant Relay as Outbox relay
    participant SB as Service Bus
    participant ACL as LedgerPro ACL
    participant LP as LedgerPro
    Saga->>Inv: issue invoice for order, buyer in cohort 2
    Inv->>DB: save invoice NX-000418 and outbox row, one transaction
    Inv-->>Saga: issued NX-000418
    Relay->>DB: read unsent outbox rows
    Relay->>SB: InvoiceIssued NX-000418
    SB->>ACL: deliver, at least once
    ACL->>LP: FindJournalByExtRef NX-000418
    LP-->>ACL: not found
    ACL->>LP: PostJournal with ExtRef NX-000418
    LP-->>ACL: OK, journal J-88123
    ACL->>SB: complete message
```

Two details in that diagram carry the whole design:

- **One transaction, then a relay.** The invoice and its outbox row are saved together. The new service **never** calls LedgerPro inside the request that issues the invoice. If it did, a LedgerPro timeout after a successful SQL commit would leave an invoice with no journal, or a journal with no invoice: the classic dual write.
- **Check, then act.** LedgerPro has no idempotency keys. Service Bus delivers at least once. So the ACL first asks LedgerPro "do you already have a journal with this external reference?" and only posts if it doesn't. The ACL builds the idempotency the legacy system never had.

> 🔗 **Deep dive:** The dual-write trap is covered in detail in [Messaging · Ch 3 — Why the obvious fixes do not work](#messaging-outbox/h-why-the-obvious-fixes-do-not-work) and [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write). Reconciliation as the final safety net is in [Services · Ch 5 — Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net). NexusCommerce runs a nightly "every `NX-` invoice has exactly one LedgerPro journal" check.

#### Cut-over for stateful entities: a cohort's lifecycle

For each cohort of buyers, the migration moves through a lifecycle. The important difference from a stateless cut-over is the **Draining** state, and what rollback means once entities exist.

```mermaid
stateDiagram-v2
  [*] --> Legacy
  Legacy --> Shadowed: parallel run on drafts starts
  Shadowed --> Pilot: diff rate below threshold for 2 weeks
  Pilot --> Owned: business checks pass for 1 billing cycle
  Owned --> Draining: no new LP invoices for this cohort
  Draining --> Retired: last LP invoice closed or written off
  Retired --> [*]
  Pilot --> Legacy: stop routing new work, NX invoices stay native
  Owned --> Legacy: stop routing new work, NX invoices stay native
```

> **Watch out!** **Rollback is forward-only for entities.** Once the new system has issued `NX-000418`, you can't "roll it back" into LedgerPro; it has a number, a PDF in the buyer's inbox and a journal in the ledger. Rolling back a cohort means **stopping new work** from going to the new system. Invoices it already owns stay with it. Make sure the new system can keep serving its own invoices even when no new ones are routed to it.

### Pattern boundaries

**When to use it**

| Architectural trigger | Why the strangler fits |
|---|---|
| A large legacy system that can't be rewritten in one step, and must keep running | Value ships per slice; the old system shrinks safely |
| Requests reach the legacy through an **interceptable** boundary: HTTP, SOAP, messages, files | The facade has something to route |
| The business can't freeze changes for a long rewrite | New features land in the new system from day one |
| You don't fully understand the legacy behaviour | Each slice teaches you its secrets before you depend on them |

**When NOT to use it**

- **The system is small.** If a rewrite takes six weeks, a facade, cohorts and sync are more work than the rewrite. Rewrite it, with characterisation tests.
- **There's nothing to intercept.** If the legacy is driven by database triggers, shared tables or nightly file drops that you can't redirect, a facade has nothing to route. Create a seam first (Branch by Abstraction in your code, or event interception), or reconsider.
- **The legacy will be replaced by a product, not by your code.** Moving to a SaaS invoicing product is a **data migration** with a cut-over date, not a strangler.
- **The organisation can't afford a long dual-running period.** Two systems, two runbooks, sync jobs and reconciliation for a year or more is real cost. Budget it, or don't start.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Shared database** | New and old both write the same tables, so neither owns them. Legacy batch jobs overwrite the new system's changes | The new service owns its own store; the legacy gets data only through sync ([the shared-database trap](#services-data/h-the-shared-database-trap)) |
| **No seams** | Callers deep inside the monolith call the legacy client directly | Branch by Abstraction to create the seam first |
| **Dual writes** | One request writes to both systems; partial failures diverge them | Outbox and relay; one owner per data item; nightly reconciliation |
| **Stateful entities split across systems** | Random routing of operations on one entity | Owner in the ID; route by owner; cohorts for new entities |
| **Facade creep** | Business rules accumulate in APIM policies | Facade routes only; logic stays in services |
| **The facade as a single point of failure** | One more hop, one more thing to page someone about | Managed, zone-redundant gateway; keep policies simple |
| **Never finishing** | The last 10% costs more than the first 90% | Track "% strangled"; decide deliberately what never moves |
| **Parallel-run cost** | Double compute, double calls, people reviewing diffs | Sample; compare against results already in hand |

**Knowing when to stop.** A year in, Kailash's dashboard shows invoicing 94% strangled. What's left is LedgerPro's **fixed-asset register**, used by two people in finance once a quarter. Migrating it would take a quarter of engineering time. Keeping it costs a small ACL endpoint and some of LedgerPro's licence. The decision isn't "finish what we started". It's a cost comparison, written down, with a review date. And it has a sting in the tail: if that last 10% keeps **all** of LedgerPro's VMs, licences and on-call alive, the "small" remainder isn't small.

> **Boundary check:** The strangler works only where **requests can be redirected**. Where there's no request to redirect (a shared table, a trigger, a direct call deep in code), the pattern stops and you need a seam first.

> **Mini-challenge:** Finance wants a "% strangled" number for the board. What should it measure: lines of LedgerPro code replaced, number of endpoints routed to the new system, or something else?

<details><summary>Answer</summary>

Measure **business work**, not code. A good number is the share of invoicing **operations** (issued, paid, disputed, credited) handled end to end without LedgerPro, weighted by volume, plus the number of **open** `LP-` invoices still draining. Endpoint counts flatter you (the easy endpoints move first), and you can't count LedgerPro's code anyway. When open `LP-` invoices reach zero for every cohort, the capability is genuinely gone.

</details>

### Monolith vs distributed

| | Strangling inside one process | Strangling across the network |
|---|---|---|
| **Where the routing happens** | In code: an interface with two implementations (that's Branch by Abstraction) | At a facade: Front Door, API Management or YARP |
| **What you can route on** | Anything in memory: buyer, order type, flags | Anything in the request: path, headers, token claims |
| **Rollback** | Flip a feature flag | Change a route or a named value |
| **Visibility** | Needs good telemetry inside the app | The gateway's own logs show every routing decision |
| **Works when** | Callers are in-process and there's no URL | Callers come over HTTP, messages or files |

They aren't alternatives. At NexusCommerce, the **network** strangler moves invoice **reads and disputes** for buyers and suppliers, while the **in-process** one moves invoice **issuing** called from checkout. Both read the same cohort configuration.

### Azure and C# implementation

**The plan in plain English:**

1. Front Door keeps one route, `/api/invoices/*`, pointing at API Management. Nothing changes for clients.
2. API Management becomes the facade. It validates the token, then routes:
   - anything about an **existing** invoice by the **owner prefix** in its number;
   - the **invoice list** by a **stable percentage** of buyers, because the new service can combine both owners;
   - everything else to the monolith's legacy path.
3. Percentages and cohort names live in **named values**, so changing them is configuration, not a deployment.
4. Backends point at the internal Container Apps ingress of the new service and the monolith, so API Management must be able to reach the virtual network.

**The routing policy.** Shape only: check policy expression support and names against the current docs.

```xml
<!-- APIM · API "invoices" · operation-agnostic inbound policy -->
<policies>
  <inbound>
    <base />
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401" output-token-variable-name="jwt">
      <openid-config url="{{entra-openid-config-url}}" />
      <audiences>
        <audience>{{invoicing-api-audience}}</audience>
      </audiences>
    </validate-jwt>
    <set-variable name="buyerId"
      value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("buyer_id", ""))" />
    <set-variable name="invoiceNumber"
      value="@(context.Request.MatchedParameters.GetValueOrDefault("invoiceNumber", ""))" />
    <choose>
      <!-- 1. Existing invoices: the owner is written into the number -->
      <when condition="@(((string)context.Variables["invoiceNumber"]).StartsWith("NX-"))">
        <set-backend-service backend-id="invoicing-native" />
      </when>
      <when condition="@(((string)context.Variables["invoiceNumber"]).StartsWith("LP-"))">
        <set-backend-service backend-id="nexus-monolith" />
      </when>
      <!-- 2. The combined invoice list: a stable percentage of buyers -->
      <when condition="@{
          if (context.Request.Method != "GET" || context.Operation.Id != "list-invoices") { return false; }
          var named = ",{{invoicing-list-pilot-buyers}},";
          var buyer = (string)context.Variables["buyerId"];
          if (named.Contains("," + buyer + ",")) { return true; }
          var hex = buyer.Replace("-", "");
          if (hex.Length < 4) { return false; }
          var bucket = Convert.ToInt32(hex.Substring(hex.Length - 4), 16) % 100;
          return bucket < int.Parse("{{invoicing-list-percent}}");
        }">
        <set-backend-service backend-id="invoicing-native" />
      </when>
      <!-- 3. Everything not yet moved -->
      <otherwise>
        <set-backend-service backend-id="nexus-monolith" />
      </otherwise>
    </choose>
  </inbound>
  <backend>
    <base />
  </backend>
  <outbound>
    <base />
  </outbound>
</policies>
```

A few deliberate choices:

- **The bucket comes from the buyer ID's own hex digits**, so it's the same on every gateway instance, every day. Never bucket with `string.GetHashCode()`: in modern .NET, string hash codes are randomised per process, so the same buyer would land in different buckets on different instances.
- **Named pilot buyers come first.** Staff test accounts and friendly customers can be added by name before any percentage is turned on.
- **Ownership rules come before percentage rules.** Whatever the percentage says, `LP-` invoices always go to the system that owns them.
- **The policy only routes.** No business rule lives here. If you find yourself adding "and if the invoice is disputed, also…" to a policy, it belongs in a service.

> 🔗 **Deep dive:** API Management's role as a gateway is covered in [Services · Ch 7 — Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk), and canary-style traffic splitting in [Services · Ch 9 — Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Gateway routing as a pattern, with its boundaries, is this track's [Chapter 7](#dp-gateway-bff).

**Front Door stays boring.** It keeps a single route for `/api/invoices/*` to the API Management origin. If you're strangling something with no API Management in front, Front Door can route **by path** to different origin groups, and origin weights can split traffic by percentage. But Front Door can't read a token claim or an invoice number, and its weighted split isn't sticky per customer. Use it for coarse, path-level moves; use a gateway that understands identity for cohorts and ownership.

**The gapless number allocator.** The `NX-` series must have no gaps. That rules out database sequences and identity columns, which skip numbers when a transaction rolls back. The usual approach is a counter row per series, incremented inside the **same transaction** that saves the invoice:

```sql
-- Invoicing database · one row per series
CREATE TABLE invoicing.NumberSeries (
    SeriesCode  varchar(10) NOT NULL PRIMARY KEY,   -- 'NX'
    NextNumber  bigint      NOT NULL
);

-- Inside the transaction that inserts the invoice:
UPDATE invoicing.NumberSeries WITH (UPDLOCK, ROWLOCK)
SET NextNumber = NextNumber + 1
OUTPUT deleted.NextNumber                          -- the number this invoice gets
WHERE SeriesCode = 'NX';
```

If the transaction rolls back, the increment rolls back with it, so no gap appears. The price is that issuing invoices in a series is **serialised** on that row. At NexusCommerce's volume (a few invoices a second at peak) that's fine. At much higher volumes you'd split series (per region or per legal entity), which is another conversation to have with the auditors first.

**The migration plan.**

```mermaid
gantt
  title Invoicing migration plan, year 2 into year 3
  dateFormat YYYY-MM-DD
  axisFormat Week %W
  section Foundations
  Facade in front, 100 percent to legacy :f1, 2026-01-05, 14d
  ACL version 1 and the status mapping table :f2, 2026-01-05, 35d
  Characterisation tests on LedgerPro behaviour :f3, 2026-01-19, 28d
  IInvoiceEngine seam inside the monolith :f4, after f1, 21d
  section Native engine
  Drafts, tax and due dates :n1, after f4, 42d
  Parallel run on a 10 percent sample of drafts :n2, after n1, 28d
  Issuing, numbering and PDFs :n3, after n1, 35d
  section Cohorts
  Cohort 1, staff test buyers :c1, after n3, 14d
  Cohort 2, fifty small buyers :c2, after c1, 21d
  Cohort 3, all but the top twenty :c3, after c2, 28d
  Cohort 4, the top twenty buyers :c4, after c3, 21d
  section Ledger
  Journal back-sync through outbox and ACL :g1, after n3, 70d
  Drain open LP invoices :g2, after c4, 42d
  LedgerPro invoicing read-only :milestone, m1, after g2, 0d
```

> **Try this yourself:** Before writing any new code, put the facade in front and send 100% to the legacy path for two weeks. Use the gateway's logs to answer: which operations are called most, by whom, and how slowly? That's your slice plan, drawn from data rather than from the org chart.

## Pattern: Branch by Abstraction

### The core mechanics

**Branch by Abstraction** replaces a component **inside a codebase** without a long-lived version-control branch. You put an **abstraction** (an interface) in front of the old component, move every caller onto the abstraction, build the new implementation behind it in small, continuously merged steps, and use a **toggle** to decide which implementation runs. When the new one has taken over, you delete the old one, and often the toggle too.

Paul Hammant gave the technique its name, and Martin Fowler's bliki describes it. The point is in the name: you get the isolation of a "branch", but in the **code's structure**, on `main`, deployed every day, instead of in a branch that drifts away from reality for nine months. That drifting branch is exactly what killed Invoicing 2.0.

**The everyday analogy.** Road works on a busy motorway. Engineers don't close the road for a year to rebuild it. They put out **cones** (the abstraction) that guide traffic into the lanes that are open, rebuild one lane while traffic flows in the others, move the cones, and repeat. Drivers keep driving the whole time. At the end, the cones come away.

**Why NexusCommerce needs it.** The strangler's facade can only route requests it can **see**. Invoice issuing isn't a request from outside. It's a method call from the checkout saga's "issue invoice" step, inside the monolith, straight into `LedgerProClient.CreateInvoice(...)`. There's no URL to reroute. Branch by Abstraction **creates the seam** that the strangler then uses.

**The plain-English algorithm:**

1. **Design the abstraction in your own language.** `IInvoiceEngine` speaks of drafts, invoices, buyers and money, not of `StatCd` and `CustCode`. (If the interface mirrors the legacy API, you've built a pipe for the legacy model to leak through.)
2. **Wrap the old component.** `LedgerProInvoiceEngine` implements the interface by calling the ACL. Behaviour doesn't change; tests stay green.
3. **Move callers one at a time** from the concrete client to the interface. Each move is a small, safe merge to `main`.
4. **Build the new implementation behind the interface**, a capability at a time: drafts and tax first, then issuing and numbering, then PDFs.
5. **Add a toggle** that chooses the implementation per call, per buyer cohort, read from external configuration.
6. **Parallel run** the parts you can run twice safely: call the old one for real, run the new one on the side, compare, and log differences.
7. **Switch cohorts over**, watching the diff rate and business metrics.
8. **Delete the old implementation** and the toggle. Keep the interface only if it still earns its place (here it does: it's the port the domain depends on).

```mermaid
classDiagram
  class IInvoiceEngine {
    <<interface>>
    +DraftAsync(request) InvoiceDraft
    +IssueAsync(draft) IssuedInvoice
    +GetAsync(number) InvoiceSnapshot
  }
  class LedgerProInvoiceEngine {
    -ILedgerProAcl acl
  }
  class NativeInvoiceEngine {
    -ITaxCalculator tax
    -INumberAllocator numbers
  }
  class FeatureRoutedInvoiceEngine {
    -IVariantFeatureManager flags
  }
  class ParallelRunInvoiceEngine {
    -ParallelRunQueue queue
  }
  class IssueInvoiceStep {
    checkout saga step
  }
  IInvoiceEngine <|.. LedgerProInvoiceEngine
  IInvoiceEngine <|.. NativeInvoiceEngine
  IInvoiceEngine <|.. FeatureRoutedInvoiceEngine
  IInvoiceEngine <|.. ParallelRunInvoiceEngine
  FeatureRoutedInvoiceEngine o-- LedgerProInvoiceEngine
  FeatureRoutedInvoiceEngine o-- NativeInvoiceEngine
  ParallelRunInvoiceEngine o-- FeatureRoutedInvoiceEngine
  IssueInvoiceStep --> IInvoiceEngine
```

The callers see only `IInvoiceEngine`. Behind it, three layers do three jobs: the **parallel-run decorator** samples and compares, the **router** picks an implementation per buyer, and the two **engines** do the work.

> 🔗 **Deep dive:** An interface owned by the domain, with implementations at the edges, is exactly a **port** with **adapters**: this track's [Chapter 1](#dp-layered-hexagonal-clean). Branch by Abstraction is what hexagonal architecture looks like when you use it to **migrate**.

#### Parallel run, dark launch and canary: three different things

People use these words loosely. For a migration, the differences matter a lot.

| Technique | Old runs? | New runs? | Who sees the new result? | Safe for side effects? |
|---|---|---|---|---|
| **Parallel run** (shadow) | Yes, for real | Yes, on the side | Nobody; results are **compared** | Only for side-effect-free work |
| **Dark launch** | Yes | Yes, but hidden | Nobody, or internal staff | Only if the new path's effects are invisible or reversible |
| **Canary** | For most users | For a slice | That slice, for real | Yes: it **is** the real path for them |

> **Aha!** You can parallel-run a **calculation** but not an **action**. Working out an invoice's net, tax, gross and due date is pure: same inputs, same outputs, nothing changes in the world. Issuing the invoice allocates a number, posts a journal and emails a PDF; doing that twice is a disaster. So NexusCommerce's `IInvoiceEngine` deliberately separates `DraftAsync` (pure, parallel-runnable) from `IssueAsync` (side effects, never doubled). **Design your abstraction so the risky logic sits in a pure method.**

```mermaid
sequenceDiagram
    participant Step as Issue invoice step
    participant PR as Parallel-run decorator
    participant Router as Feature router
    participant Old as LedgerPro engine
    participant Q as Bounded queue
    participant W as Comparison worker
    participant New as Native engine
    participant AI as Application Insights
    Step->>PR: DraftAsync for an order
    PR->>Router: DraftAsync
    Router->>Old: buyer not in a native cohort
    Old-->>Router: draft from LedgerPro, via the ACL
    Router-->>PR: draft, engine ledgerpro
    PR->>Q: sampled at 10 percent, try to enqueue
    PR-->>Step: return the LedgerPro draft immediately
    W->>Q: read the next case
    W->>New: DraftAsync on the same request
    New-->>W: native draft
    W->>W: normalise and compare
    W->>AI: diff events and counters
```

Three properties of that flow make it safe:

- **The user always gets the old system's answer.** The comparison happens afterwards, off the request path.
- **The old system is called once, not twice.** The worker compares the native draft against the LedgerPro draft **already in hand**. It never asks LedgerPro again (see the war stories for what happens when it does).
- **The queue is bounded and drops when full.** If the native engine is slow or broken, the parallel run quietly loses samples. It never slows checkout.

What did the parallel run find? In its first week, **3.1%** of drafts differed. The top three causes:

1. **Rounding.** LedgerPro rounds tax **per line**, half away from zero. The native engine rounded at the **invoice total**, using banker's rounding. Lavanya checked the contracts: per-line rounding is what buyers have signed. The native engine changed.
2. **Due dates.** For buyers on "end of month plus 30 days" terms, LedgerPro treats an invoice dated on the **last day** of a month as belonging to the **next** month. Nobody had written that down. Himani's team confirmed buyers rely on it.
3. **EU reverse charge.** For three EU suppliers, LedgerPro adds a zero-rated reverse-charge tax line that the native engine left out.

> **Aha!** Every one of those differences was a **business rule nobody had written down**. Invoicing 2.0 had found some of them over nine months by reading LedgerPro's behaviour by hand. The parallel run found them in a week, from real traffic, with numbers attached. A parallel run is a **requirements-discovery tool** as much as a safety net.

> 🔗 **Deep dive:** Pinning legacy behaviour with characterisation tests before you change anything is covered in [Agentic SDLC · Ch 13 — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change). Characterisation tests pin what you **know** to ask; a parallel run catches what you **didn't** know to ask. Dark launches and shadow traffic in general are in [Services · Ch 9 — Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic).

### Pattern boundaries

**When to use it**

| Architectural trigger | Why Branch by Abstraction fits |
|---|---|
| The thing being replaced is called **in-process**, from many places | It creates a seam where no network boundary exists |
| The replacement will take weeks or months | Continuous integration on `main` beats a long-lived branch |
| You need to switch per customer, per cohort or instantly back | A toggle behind the interface does exactly that |
| You want to compare old and new on real traffic | The abstraction is the natural place for a parallel-run decorator |

**When NOT to use it**

- **The replacement is small.** If you can swap the component in one reviewed pull request, a refactoring is enough. An interface, two implementations and a toggle for a one-day change is ceremony.
- **The whole system is being replaced at the edge.** If every caller is external and comes over HTTP, a strangler at the facade is simpler; you don't need an in-code seam.
- **The two implementations can't share a meaningful interface.** If the only common shape is the lowest common denominator, the abstraction will be leaky and both implementations will fight it. Redesign the boundary first.
- **You won't delete the old implementation.** An abstraction with two permanent implementations and a permanent toggle isn't a migration; it's a product variant. That may be fine, but call it what it is.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **A legacy-shaped abstraction** | `IInvoiceEngine.SetStatCd(string)` imports the legacy model into every caller | Design the interface in the domain's language; translation belongs in the ACL |
| **Toggle flips mid-transaction** | Draft computed by one engine, issued by the other | Decide once per unit of work; the draft carries its `EngineId` |
| **Toggle debt** | Old flags stay forever; code paths multiply | Every flag has an owner and an expiry; deleting it is part of "done" |
| **Parallel-run cost** | Double compute; extra load on the legacy if done wrong | Sample; compare against the result already in hand; bounded queue |
| **Noisy comparisons** | Timestamps, generated IDs, ordering and rounding make every result "different" | Normalise before comparing; compare business fields, not documents |
| **Diff fatigue** | Thousands of diffs, nobody reads them | Group by field and kind; fix or accept each category; track the rate |
| **Divergent data** | The two engines read different copies of reference data | Both read the same tax tables and buyer terms |

> **Boundary check:** Branch by Abstraction is for replacing something **your own code calls**. When the callers are outside your codebase, the seam belongs at the network edge, and that's the Strangler Fig.

> **Mini-challenge:** A cohort is switched to the native engine at 14:03. An order placed at 14:02 had its draft computed by LedgerPro, but the saga's "issue" step runs at 14:04. Which engine should issue it, and how does the code guarantee that?

<details><summary>Answer</summary>

LedgerPro should issue it, because that's the engine that computed the draft the buyer was shown. The draft carries `EngineId = "ledgerpro"`, and `IssueAsync` routes by the draft's engine, not by the flag's current value. **A toggle decision must be sticky for the whole unit of work.** Re-reading the flag at every step lets a flip in the middle produce an invoice calculated by one engine and issued by another.

</details>

### Monolith vs distributed

| | Branch by Abstraction (in-process) | Strangler Fig (at the network edge) |
|---|---|---|
| **The seam** | An interface in the code | A facade in front of the system |
| **The switch** | A feature flag read by a router class | A gateway route, weight or named value |
| **Granularity** | Any data available in memory | What's visible in the request |
| **Who can be moved** | In-process callers: sagas, handlers, jobs | External callers: apps, partners, other services |
| **Parallel run** | A decorator around the interface | Mirrored requests at the gateway (reads only) |
| **When it ends** | Delete the old class and the flag | Delete the route and the old deployment |

Inside one process, Branch by Abstraction is the whole story. Across processes, the abstraction's "native" implementation is often a **client for a new service**, and the pattern quietly turns into a strangler: the interface stays in the monolith, the logic moves out behind it. That's exactly NexusCommerce's path. `NativeInvoiceEngine` starts as code inside the monolith and later becomes a thin client for the Invoicing service on Container Apps, without any caller noticing.

```mermaid
flowchart LR
  subgraph MONO["Monolith"]
    STEP["Checkout saga<br/>issue invoice step"] --> ENG["IInvoiceEngine"]
    ENG --> OLD["LedgerPro engine"]
    ENG --> CLI["Native engine<br/>thin HTTP client"]
  end
  OLD --> ACL["LedgerPro ACL<br/>Container Apps"]
  CLI --> SVC["Invoicing service<br/>Container Apps"]
  ACL --> LP["LedgerPro"]
```

### Azure and C# implementation

**The plan in plain English:**

1. Define `IInvoiceEngine` and its domain types in the Invoicing domain project.
2. Register the two engines as **keyed services**, so each can be asked for by name.
3. Register a **router** that asks Azure App Configuration's feature flag which engine a buyer uses, and stamps the choice on the draft.
4. Wrap the router in a **parallel-run decorator** that samples LedgerPro-routed drafts into a bounded queue.
5. A **background worker** runs the native engine on each sample, compares, and logs differences to Application Insights.
6. Query the diffs in KQL; fix or accept each category; move the next cohort.

**The abstraction, in the domain's language.**

```csharp
// Invoicing.Domain/IInvoiceEngine.cs
public interface IInvoiceEngine
{
    /// Pure calculation: no numbers allocated, nothing stored, nothing sent.
    Task<InvoiceDraft> DraftAsync(InvoiceRequest request, CancellationToken ct);

    /// Side effects: allocates a number, persists, posts to the ledger. Never run twice.
    Task<IssuedInvoice> IssueAsync(InvoiceDraft draft, CancellationToken ct);

    Task<InvoiceSnapshot?> GetAsync(InvoiceNumber number, CancellationToken ct);
}

public readonly record struct Money(decimal Amount, string Currency);

public sealed record InvoiceLine(string Sku, string Description, int Quantity, Money UnitPrice, string TaxCode);
public sealed record TaxLine(string Code, decimal Rate, Money Amount);

public sealed record InvoiceRequest(string OrderId, string BuyerId, IReadOnlyList<InvoiceLine> Lines, string Currency);

public sealed record InvoiceDraft(
    string EngineId,                        // which engine computed it; issuing must use the same one
    InvoiceRequest Request,
    Money Net,
    IReadOnlyList<TaxLine> Taxes,
    Money Gross,
    DateOnly DueDate);

public enum InvoiceStatus { Draft, Issued, Held, PartiallyPaid, Paid, Disputed, Voided, NeedsReview }
public enum HoldReason { None, TaxRecalculation, ClearancePending, UnmappedLegacyStatus }

public sealed record IssuedInvoice(InvoiceNumber Number, InvoiceDraft Draft, InvoiceStatus Status);
public sealed record InvoiceSnapshot(InvoiceNumber Number, string BuyerId, InvoiceStatus Status,
    HoldReason HoldReason, Money Net, Money Gross, DateOnly IssuedOn, DateOnly DueDate);

public static class EngineIds
{
    public const string LedgerPro = "ledgerpro";
    public const string Native = "native";
}
```

`InvoiceNumber` is a small value object that knows its series (`LP` or `NX`), so "who owns this invoice?" is answered by the number itself.

```csharp
// Invoicing.Domain/InvoiceNumber.cs
public enum InvoiceSeries { LedgerPro, Native }

public readonly record struct InvoiceNumber(string Value)
{
    public InvoiceSeries Series => Value.StartsWith("NX-", StringComparison.Ordinal)
        ? InvoiceSeries.Native
        : Value.StartsWith("LP-", StringComparison.Ordinal)
            ? InvoiceSeries.LedgerPro
            : throw new FormatException($"Unknown invoice series in '{Value}'.");

    public static InvoiceNumber Legacy(string ledgerProNumber) => new($"LP-{ledgerProNumber}");
    public static InvoiceNumber Native(long sequence) => new($"NX-{sequence:D6}");
    public override string ToString() => Value;
}
```

**The router: one decision per unit of work.**

```csharp
// Invoicing.Application/FeatureRoutedInvoiceEngine.cs
using Microsoft.FeatureManagement;
using Microsoft.FeatureManagement.FeatureFilters;

public sealed class FeatureRoutedInvoiceEngine(
    [FromKeyedServices(EngineIds.LedgerPro)] IInvoiceEngine ledgerPro,
    [FromKeyedServices(EngineIds.Native)] IInvoiceEngine native,
    IVariantFeatureManager features) : IInvoiceEngine
{
    private const string Flag = "Invoicing.NativeEngine";

    public async Task<InvoiceDraft> DraftAsync(InvoiceRequest request, CancellationToken ct)
    {
        // The only place the flag is read. The answer travels with the draft.
        bool useNative = await features.IsEnabledAsync(
            Flag, new TargetingContext { UserId = request.BuyerId }, ct);

        return await (useNative ? native : ledgerPro).DraftAsync(request, ct);
    }

    // Sticky: issue with the engine that computed the draft, whatever the flag says now.
    public Task<IssuedInvoice> IssueAsync(InvoiceDraft draft, CancellationToken ct) =>
        (draft.EngineId == EngineIds.Native ? native : ledgerPro).IssueAsync(draft, ct);

    // Existing invoices always go to their owner.
    public Task<InvoiceSnapshot?> GetAsync(InvoiceNumber number, CancellationToken ct) =>
        (number.Series == InvoiceSeries.Native ? native : ledgerPro).GetAsync(number, ct);
}
```

Each engine sets `EngineId` on the drafts it creates. The targeting filter hashes the user ID with the flag name, so a buyer inside the 10% stays inside it on every call and every instance.

**The parallel-run decorator, queue and worker.**

```csharp
// Invoicing.Application/ParallelRun/ParallelRunInvoiceEngine.cs
using System.Threading.Channels;
using Microsoft.Extensions.Options;

public sealed class ParallelRunOptions
{
    public double SampleRate { get; set; } = 0.10;        // 10% of LedgerPro-routed drafts
    public decimal MoneyTolerance { get; set; } = 0.00m;  // raise briefly while a rounding rule is being agreed
}

public sealed record ParallelRunCase(InvoiceRequest Request, InvoiceDraft Primary);

public sealed class ParallelRunQueue
{
    private readonly Channel<ParallelRunCase> _channel = Channel.CreateBounded<ParallelRunCase>(
        new BoundedChannelOptions(1_000) { FullMode = BoundedChannelFullMode.DropWrite });

    public bool TryEnqueue(ParallelRunCase item) => _channel.Writer.TryWrite(item);   // never blocks
    public IAsyncEnumerable<ParallelRunCase> ReadAllAsync(CancellationToken ct) => _channel.Reader.ReadAllAsync(ct);
}

public sealed class ParallelRunInvoiceEngine(
    [FromKeyedServices("routed")] IInvoiceEngine primary,
    ParallelRunQueue queue,
    IOptionsMonitor<ParallelRunOptions> options) : IInvoiceEngine
{
    public async Task<InvoiceDraft> DraftAsync(InvoiceRequest request, CancellationToken ct)
    {
        InvoiceDraft result = await primary.DraftAsync(request, ct);   // the caller always gets the primary's answer

        if (result.EngineId == EngineIds.LedgerPro &&
            Random.Shared.NextDouble() < options.CurrentValue.SampleRate)
        {
            queue.TryEnqueue(new ParallelRunCase(request, result));   // dropped silently if the queue is full
        }
        return result;
    }

    // Side effects pass straight through. They are never run twice.
    public Task<IssuedInvoice> IssueAsync(InvoiceDraft draft, CancellationToken ct) => primary.IssueAsync(draft, ct);
    public Task<InvoiceSnapshot?> GetAsync(InvoiceNumber number, CancellationToken ct) => primary.GetAsync(number, ct);
}
```

```csharp
// Invoicing.Application/ParallelRun/ParallelRunWorker.cs
using System.Diagnostics.Metrics;

public sealed class ParallelRunWorker(
    ParallelRunQueue queue, IServiceScopeFactory scopes, InvoiceComparer comparer,
    IMeterFactory meters, ILogger<ParallelRunWorker> log) : BackgroundService
{
    private readonly Counter<long> _cases = meters.Create("NexusCommerce.Invoicing.ParallelRun")
        .CreateCounter<long>("invoice_parallel_run.cases");
    private readonly Counter<long> _diffs = meters.Create("NexusCommerce.Invoicing.ParallelRun")
        .CreateCounter<long>("invoice_parallel_run.diffs");

    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        await foreach (ParallelRunCase item in queue.ReadAllAsync(stopping))
        {
            await using AsyncServiceScope scope = scopes.CreateAsyncScope();
            IInvoiceEngine candidate = scope.ServiceProvider.GetRequiredKeyedService<IInvoiceEngine>(EngineIds.Native);

            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stopping);
            timeout.CancelAfter(TimeSpan.FromSeconds(5));
            try
            {
                InvoiceDraft shadow = await candidate.DraftAsync(item.Request, timeout.Token);
                IReadOnlyList<InvoiceDiff> diffs = comparer.Compare(item.Primary, shadow);

                _cases.Add(1, new KeyValuePair<string, object?>("outcome", diffs.Count == 0 ? "match" : "diff"));
                foreach (InvoiceDiff d in diffs)
                {
                    _diffs.Add(1, new KeyValuePair<string, object?>("field", d.Field),
                                  new KeyValuePair<string, object?>("kind", d.Kind));
                    log.LogWarning("ParallelRunDiff {OrderId} {BuyerId} {Field} {Kind} legacy={Legacy} native={Native}",
                        item.Request.OrderId, item.Request.BuyerId, d.Field, d.Kind, d.Legacy, d.Native);
                }
            }
            catch (Exception ex) when (!stopping.IsCancellationRequested)
            {
                _cases.Add(1, new KeyValuePair<string, object?>("outcome", "candidate_failed"));
                log.LogWarning(ex, "ParallelRunCandidateFailed {OrderId}", item.Request.OrderId);
            }
        }
    }
}
```

**The comparer: business fields, normalised.**

```csharp
// Invoicing.Application/ParallelRun/InvoiceComparer.cs
using System.Globalization;
using Microsoft.Extensions.Options;

public sealed record InvoiceDiff(string Field, string Kind, string Legacy, string Native);

public sealed class InvoiceComparer(IOptionsMonitor<ParallelRunOptions> options)
{
    public IReadOnlyList<InvoiceDiff> Compare(InvoiceDraft legacy, InvoiceDraft native)
    {
        var diffs = new List<InvoiceDiff>();
        decimal tolerance = options.CurrentValue.MoneyTolerance;

        CompareMoney("net", legacy.Net, native.Net);
        CompareMoney("gross", legacy.Gross, native.Gross);

        if (legacy.DueDate != native.DueDate)
            diffs.Add(new("dueDate", "value", legacy.DueDate.ToString("O"), native.DueDate.ToString("O")));

        // Tax lines: order-insensitive, matched by code and rate.
        var oldTaxes = legacy.Taxes.ToDictionary(t => (t.Code, t.Rate));
        var newTaxes = native.Taxes.ToDictionary(t => (t.Code, t.Rate));
        foreach (var key in oldTaxes.Keys.Union(newTaxes.Keys))
        {
            bool inOld = oldTaxes.TryGetValue(key, out TaxLine? o);
            bool inNew = newTaxes.TryGetValue(key, out TaxLine? n);
            string field = $"tax:{key.Code}@{key.Rate.ToString(CultureInfo.InvariantCulture)}";

            if (inOld && !inNew) diffs.Add(new(field, "missing_in_native", Format(o!.Amount), "-"));
            else if (!inOld && inNew) diffs.Add(new(field, "extra_in_native", "-", Format(n!.Amount)));
            else CompareMoney(field, o!.Amount, n!.Amount);
        }
        return diffs;

        void CompareMoney(string field, Money a, Money b)
        {
            if (a.Currency != b.Currency)
                diffs.Add(new(field, "currency", a.Currency, b.Currency));
            else if (Math.Abs(a.Amount - b.Amount) > tolerance)
                diffs.Add(new(field, "amount", Format(a), Format(b)));
        }

        static string Format(Money m) => $"{m.Amount.ToString(CultureInfo.InvariantCulture)} {m.Currency}";
    }
}
```

Notice what the comparer **doesn't** compare: draft IDs, timestamps, line ordering, description text. Those always differ and never matter. A comparer that reports noise trains people to ignore it.

**Wiring it up.**

```csharp
// Monolith.Host/Program.cs (the invoicing part)
using Azure.Identity;
using Microsoft.FeatureManagement;

builder.Configuration.AddAzureAppConfiguration(o =>
    o.Connect(new Uri(builder.Configuration["AppConfig:Endpoint"]!), new DefaultAzureCredential())
     .UseFeatureFlags(flags => flags.SetRefreshInterval(TimeSpan.FromSeconds(30))));
builder.Services.AddAzureAppConfiguration();
builder.Services.AddFeatureManagement();   // the contextual targeting filter accepts an explicit TargetingContext

builder.Services.AddKeyedScoped<IInvoiceEngine, LedgerProInvoiceEngine>(EngineIds.LedgerPro);
builder.Services.AddKeyedScoped<IInvoiceEngine, NativeInvoiceEngine>(EngineIds.Native);
builder.Services.AddKeyedScoped<IInvoiceEngine, FeatureRoutedInvoiceEngine>("routed");
builder.Services.AddScoped<IInvoiceEngine, ParallelRunInvoiceEngine>();      // what every caller receives

builder.Services.AddSingleton<ParallelRunQueue>();
builder.Services.AddSingleton<InvoiceComparer>();
builder.Services.AddHostedService<ParallelRunWorker>();
builder.Services.Configure<ParallelRunOptions>(builder.Configuration.GetSection("Invoicing:ParallelRun"));

// ... after builder.Build():
app.UseAzureAppConfiguration();   // refreshes flags on incoming requests
```

Feature management APIs have changed across major versions (variant flags, `IVariantFeatureManager`, targeting registration). The shape above follows the current approach at the time of writing; check the Microsoft.FeatureManagement docs for your version.

**The flag in App Configuration.** The description carries an owner and an exit condition, because flag debt is real.

```json
{
  "id": "Invoicing.NativeEngine",
  "description": "Owner: Kailash Gupta. Remove when cohort 4 has drained. Routes new invoice drafts to the native engine.",
  "enabled": true,
  "conditions": {
    "client_filters": [
      {
        "name": "Microsoft.Targeting",
        "parameters": {
          "Audience": {
            "Users": [ "buyer-staff-test-01", "buyer-staff-test-02" ],
            "Groups": [],
            "DefaultRolloutPercentage": 10,
            "Exclusion": { "Users": [ "buyer-trisha-chain" ], "Groups": [] }
          }
        }
      }
    ]
  }
}
```

Trisha's chain is explicitly **excluded** until cohort 4, however the percentage moves. The biggest customer is never in a random slice by accident.

> 🔗 **Deep dive:** Feature flags with App Configuration, targeting and flag debt are covered in [Services · Ch 9 — Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). External configuration as a pattern, with its boundaries, is this track's [Chapter 12](#dp-ops-security).

**Reading the diffs.** With the Azure Monitor OpenTelemetry distro, structured log properties land as custom dimensions. Check how your exporter names them; the shape is:

```text
// KQL · parallel-run differences in the last 7 days, by category
traces
| where timestamp > ago(7d)
| where message startswith "ParallelRunDiff"
| extend field = tostring(customDimensions["Field"]), kind = tostring(customDimensions["Kind"])
| summarize diffs = count(), buyers = dcount(tostring(customDimensions["BuyerId"])) by field, kind
| order by diffs desc
```

Pair it with the `invoice_parallel_run.cases` counter to get a **diff rate** (cases with a diff, divided by all cases). NexusCommerce's rule for moving a cohort from **Shadowed** to **Pilot**: a diff rate below 0.1% for two weeks, and every remaining diff category either fixed or signed off by Lavanya (for business rules) or Himani's team (for money).

**The exact Azure pieces:**

- **Azure App Configuration** with feature flags and the targeting filter; the monolith and the Invoicing service read the **same** flag, so the issuing cohort has one source of truth.
- **Application Insights** (workspace-based) through the Azure Monitor OpenTelemetry distro, receiving the diff logs and counters; a workbook with diff rate by cohort and by category.
- The monolith on **Container Apps** (or App Service), with a managed identity that can read App Configuration.

> **Try this yourself:** Before switching on the native engine for anyone, run the parallel run at 100% for **one hour** in a test environment with replayed traffic, and read every single diff. The categories you see in that hour are your backlog for the next sprint.

## Pattern: Anti-Corruption Layer

### The core mechanics

An **Anti-Corruption Layer (ACL)** is a translation layer between your **bounded context** (the part of the system where your model and your words apply) and another system whose model is different, old or simply not yours. It converts their concepts into yours on the way in, and yours into theirs on the way out. Eric Evans named it in *Domain-Driven Design*; Microsoft's cloud catalogue lists it as a pattern in its own right.

**The everyday analogy.** A border post with an **interpreter** and a **customs officer**. The interpreter translates what the visitor says into the local language. The customs officer checks what they're carrying and refuses anything that isn't allowed in. Without the border post, every shop in town would need its own interpreter, and contraband would turn up in the high street. That's exactly what happened at NexusCommerce: twenty-three files each did their own interpretation of `7Z`, and an unknown `7Y` walked straight in and crashed four of them.

An ACL is usually built from three classic parts. It helps to name them, because they fail in different ways.

| Part | Job | At NexusCommerce |
|---|---|---|
| **Facade** | Simplify a big, awkward API into the few operations you need | LedgerPro's 40-odd SOAP operations become 6: get invoice, list for buyer, create invoice, post journal, apply payment, find by external reference |
| **Adapter** | Deal with the **protocol**: transport, auth, encoding, errors, retries | SOAP over HTTP across a VPN; Windows-1252 text; errors returned as HTTP 200 with an error code in the body |
| **Translator** | Convert the **model**: codes, identifiers, formats, concepts | `7Z` to `Held` with reason `TaxRecalculation`; `TRH` to a buyer ID; `DDMMYY` to `DateOnly`; implied decimals to `decimal` |

```mermaid
mindmap
  root((What leaks from LedgerPro))
    Codes
      Status codes like 7Z and 7Y
      Three-letter customer codes
      Tax codes per region
    Formats
      Dates as DDMMYY
      Amounts with implied decimals
      Windows-1252 text
    Behaviours
      Credit notes only on posted invoices
      New number series at year end
    Failure modes
      Errors inside 200 responses
      Slow calls near month end
    Concepts
      Customer means billing account
      One buyer with several codes
```

**The plain-English algorithm:**

1. **Write down your own model first**, in the ubiquitous language. Lavanya's list: Draft, Issued, Held, Part-paid, Paid, Disputed, Voided. Plus one Lavanya didn't need but engineering does: **NeedsReview**.
2. **Define the port** your domain needs, in those words (that's `IInvoiceEngine` and the ACL client behind `LedgerProInvoiceEngine`).
3. **Build the adapter**: one place that speaks SOAP, handles encoding, detects errors hidden in successful responses, and applies timeouts and retries.
4. **Build the translator as data plus code**: a **mapping table** for codes (status, tax, customer), reviewed by people who know what the codes mean, and small, tested functions for formats.
5. **Handle the unknown explicitly.** An unmapped code becomes `NeedsReview` with a reason, raises an alert, and is held back from automation (no credit is released on an invoice in `NeedsReview`). Never crash; never guess.
6. **Translate in both directions.** Domain commands become LedgerPro requests on the way out, using the same tables.
7. **Make the leak impossible to reintroduce**: an architecture test that fails if domain code references anything LedgerPro-shaped.

```mermaid
flowchart LR
  subgraph DOMAIN["Invoicing bounded context"]
    APP["Application services<br/>and checkout saga"] --> PORT["IInvoiceEngine port"]
  end
  PORT --> FAC["Facade<br/>6 domain operations"]
  subgraph ACLBOX["LedgerPro ACL on Container Apps"]
    FAC --> TR["Translator<br/>codes, formats, concepts"]
    TR --> MAP["Mapping tables<br/>Azure SQL Database"]
    TR --> AD["Adapter<br/>SOAP, encoding, errors"]
  end
  AD -->|"VPN"| LP["LedgerPro<br/>SOAP service"]
  TR -.->|"unmapped code"| AI["Application Insights<br/>alert to Kailash"]
```

Here's one read going through it, in time order:

```mermaid
sequenceDiagram
    participant Dom as Invoicing domain
    participant Fac as ACL facade
    participant Ad as SOAP adapter
    participant LP as LedgerPro
    participant Tr as Translator
    participant Map as Mapping tables
    Dom->>Fac: GetAsync LP-77031
    Fac->>Ad: GetInvoice 77031
    Ad->>LP: SOAP envelope, POST
    LP-->>Ad: 200, Windows-1252 XML, StatCd 7Y
    Ad->>Ad: decode, check Result code is OK
    Ad->>Tr: raw record
    Tr->>Map: look up status 7Y and customer TRH
    Map-->>Tr: Held, ClearancePending, buyer id
    Tr-->>Fac: InvoiceSnapshot in domain terms
    Fac-->>Dom: Held, reason ClearancePending
```

With the ACL in place, the next quarterly patch introduced `8Q`. Nothing crashed. Twelve invoices showed as **Needs review** in the finance queue, an alert reached Kailash, he confirmed the meaning with the vendor and added one row to the mapping table. Twenty minutes, no deployment.

> 🔗 **Deep dive:** Bounded contexts and context maps (where the ACL is one of the named relationships, alongside conformist, shared kernel and open host service) are this track's [Chapter 2](#dp-modular-monolith-ddd). The ACL during a service extraction is introduced in [Services · Ch 2 — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern), and the tolerant-reader habit that keeps translators robust in [Messaging · Ch 10 — The tolerant reader](#messaging-schemas/h-the-tolerant-reader).

### Pattern boundaries

**When to use it**

| Architectural trigger | Why an ACL fits |
|---|---|
| You depend on a system whose model differs from yours (legacy, vendor, partner) | Translation happens once, at the border |
| The other system's model **changes without warning** | Only the ACL changes; the domain doesn't notice |
| You're migrating away from it | The ACL is the stable port both old and new implementations sit behind |
| Several of your services talk to the same external system | One translation, owned and tested, instead of many ad hoc ones |

**When NOT to use it**

- **The external model is fine, or a standard.** ISO currency codes, country codes, a well-designed payments API: conforming to it costs less than translating it. DDD calls this being a **conformist**, and it's a legitimate choice.
- **You own both sides.** If the upstream is your own service, fix its contract (an open host service with a published language) instead of building a translator around your own mistake.
- **The integration is tiny and temporary.** A one-off import script doesn't need a layer; it needs a test.
- **There's no domain to protect.** A thin CRUD screen that displays LedgerPro data as-is gains nothing from translation.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **The ACL becomes a second legacy** | Business rules creep into "translation"; the ACL grows its own database, its own quirks, and its own Kailash | Translate, don't decide; rules live in the domain; the ACL has an expiry date |
| **Shared by everyone** | Six consumers with different needs turn it into an enterprise service bus | The ACL belongs to the **consuming** context; other contexts build their own, or consume your domain events |
| **Lossy translation** | Legacy distinctions your model drops (`7Z` and `7Y` are both "Held") | Keep the raw code and the reason alongside the translated status, for audit |
| **Mapping drift** | The vendor changes meanings; the table doesn't know | Unknown means review, not a crash; patch notes are a ticket; mappings carry who confirmed them |
| **Latency and availability** | An extra hop in front of a slow system | Bulkhead and circuit breaker around the ACL; cache reference data |
| **Two-way drift** | Writes translated outbound, reads translated inbound, and the two tables disagree | One mapping table used in both directions, with round-trip tests |

**The ACL that becomes a second legacy.** This is the trap to watch most closely, because it happens slowly and with good intentions. The warning signs:

- Someone adds "if the buyer is in the EU and the status is `7Z`, also set the payment terms to 45 days" **inside the translator**.
- The ACL acquires a database of its own that stores state nobody else has (not just mappings and idempotency records).
- Three other teams call the ACL directly, each asking for "just one more field".
- Changing a mapping needs a meeting.
- Nobody can say when the ACL will be deleted.

The cure is a short charter, agreed up front: **the ACL translates and adapts; it never decides. It is owned by the Invoicing context. It is deleted when LedgerPro is.** Kailash pinned that charter to the top of the repository's README.

> **Boundary check:** An ACL protects **your model from theirs**. The moment it starts making business decisions, it stops protecting your model and becomes a second, hidden copy of it.

> **Mini-challenge:** The Credit team asks to call the LedgerPro ACL directly to check whether an invoice is paid before releasing a credit hold. What do you suggest instead, and why?

<details><summary>Answer</summary>

Credit shouldn't call the ACL at all. The ACL belongs to the Invoicing context and speaks LedgerPro's world; if Credit calls it, Credit becomes coupled to the legacy system and to Invoicing's internals. Instead, Invoicing publishes a domain event, `InvoicePaid`, in its own language, for **both** `LP-` and `NX-` invoices. Credit releases holds on that event. That way Credit never learns that LedgerPro exists, and it doesn't notice when LedgerPro is switched off.

</details>

### Monolith vs distributed

| | ACL inside the monolith | ACL as its own service |
|---|---|---|
| **Shape** | A module (`Invoicing.Infrastructure.LedgerPro`) holding the adapter and translator behind a port | A small service on Container Apps with a domain-shaped HTTP API |
| **Isolation** | Compile-time boundaries and architecture tests | Process and network isolation; its own deployment cadence |
| **Protecting the legacy** | Shares the monolith's threads and connection pools | Its own replica cap acts as a **bulkhead**: LedgerPro never sees more than N concurrent calls |
| **Network reach** | The whole monolith needs a route to the VPN | Only the ACL needs a route to LedgerPro |
| **Vendor patch days** | Redeploy the monolith to change an adapter | Redeploy only the ACL (and mapping changes need no deploy at all) |
| **Cost** | Nothing extra to run | One more service to deploy, monitor and secure |

NexusCommerce started with the ACL **in-process** (a week of work: move every `7Z` behind a translator) and moved it into its **own service** once both the monolith and the new Invoicing service needed it. That order matters: first stop the bleeding with a module, then pay for a service when there's a second consumer.

```mermaid
flowchart TB
  subgraph STEP1["Step 1: in-process"]
    M1["Monolith domain"] --> A1["LedgerPro module<br/>adapter and translator"]
  end
  subgraph STEP2["Step 2: a service"]
    M2["Monolith"] --> A2["LedgerPro ACL<br/>Container Apps"]
    N2["Invoicing service"] --> A2
  end
  A1 --> LP1["LedgerPro"]
  A2 --> LP2["LedgerPro"]
  STEP1 -.->|"a second consumer appears"| STEP2
```

> 🔗 **Deep dive:** A dedicated proxy that handles a legacy protocol on behalf of its callers is also the **Ambassador** pattern ([Chapter 8](#dp-sidecar-ambassador)). The difference: an ambassador handles **connectivity** (protocol, retries, TLS) and knows nothing about your model; an ACL handles **meaning**. LedgerPro's ACL service does both, which is fine as long as you can tell which code is which.

### Azure and C# implementation

**The plan in plain English:**

1. Keep the domain types (`InvoiceStatus`, `HoldReason`, `InvoiceSnapshot`) in the Invoicing domain. The ACL depends on them; they never depend on the ACL.
2. Store the mappings in **Azure SQL Database**: status codes, tax codes and customer codes, each with the person who confirmed it.
3. Write the **adapter** with `HttpClient` and LINQ to XML, with safe XML parsing, explicit encoding and error detection.
4. Write the **translator** with a cached status map, an unknown-code path, and small format helpers.
5. Expose a small, domain-shaped HTTP API from a **Container App** with internal ingress only, a replica cap that protects LedgerPro, and secrets from **Key Vault**.
6. Add an **architecture test** and a CI check so the leak can't come back.

**The mapping table.** Translation as data, with provenance.

```sql
-- ACL database · status codes, reviewed by people who know what they mean
CREATE TABLE acl.LedgerProStatusMap (
    LegacyCode      char(2)        NOT NULL PRIMARY KEY,
    DomainStatus    varchar(20)    NOT NULL,   -- Draft, Issued, Held, PartiallyPaid, Paid, Disputed, Voided
    HoldReason      varchar(30)    NOT NULL DEFAULT 'None',
    PlainEnglish    nvarchar(200)  NOT NULL,
    ConfirmedBy     nvarchar(100)  NOT NULL,
    SincePatch      varchar(20)    NOT NULL
);

INSERT acl.LedgerProStatusMap (LegacyCode, DomainStatus, HoldReason, PlainEnglish, ConfirmedBy, SincePatch) VALUES
 ('1A', 'Draft',         'None',             N'Entered, not yet posted',                         N'Kailash Gupta, vendor ticket', 'base'),
 ('3C', 'Issued',        'None',             N'Posted and released to the customer',             N'Finance team',                 'base'),
 ('7Z', 'Held',          'TaxRecalculation', N'Posted; tax must be recalculated before release', N'Finance team',                 'base'),
 ('7Y', 'Held',          'ClearancePending', N'Posted; awaiting e-invoice clearance',            N'Vendor patch notes',           '11.4'),
 ('8D', 'Disputed',      'None',             N'Customer dispute open',                           N'Finance team',                 'base'),
 ('9P', 'PartiallyPaid', 'None',             N'Part payment applied',                            N'Finance team',                 'base'),
 ('9F', 'Paid',          'None',             N'Fully settled',                                   N'Finance team',                 'base'),
 ('0X', 'Voided',        'None',             N'Cancelled; number retained',                      N'Finance team',                 'base');

-- Customer codes: allocated by the ACL, never by hand
CREATE TABLE acl.CustomerCodes (
    BuyerId      varchar(40) NOT NULL PRIMARY KEY,
    Code         char(3)     NOT NULL UNIQUE,
    AllocatedAt  datetime2   NOT NULL DEFAULT sysutcdatetime()
);
```

The `UNIQUE` constraint on `Code` is the end of the `TRH` versus `THR` story: codes are allocated by software from the free space, and a typo can no longer point a credit note at the wrong company.

**Format helpers, with C# 14 extension members.** Every LedgerPro format quirk gets **one** tested home.

```csharp
// Acl.LedgerPro/LedgerProFormats.cs
using System.Globalization;

public static class LedgerProFormats
{
    // LedgerPro dates have no century. Pin the pivot so a server setting can't rewrite history:
    // two-digit years 80 to 99 are the 1900s, 00 to 79 are the 2000s (agreed with finance).
    private static readonly CultureInfo LedgerProCulture = CreateCulture();

    private static CultureInfo CreateCulture()
    {
        var culture = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        culture.DateTimeFormat.Calendar.TwoDigitYearMax = 2079;
        return culture;
    }

    extension(string raw)
    {
        /// Ten digits with two implied decimal places: "0001234500" is 12,345.00.
        public decimal FromImpliedCents() =>
            decimal.Parse(raw, NumberStyles.None, CultureInfo.InvariantCulture) / 100m;

        /// Six digits, day then month then two-digit year.
        public DateOnly FromLedgerProDate() =>
            DateOnly.ParseExact(raw, "ddMMyy", LedgerProCulture);
    }

    extension(decimal amount)
    {
        public string ToImpliedCents(int width = 10) =>
            decimal.ToInt64(decimal.Round(amount * 100m, 0, MidpointRounding.AwayFromZero))
                   .ToString(CultureInfo.InvariantCulture)
                   .PadLeft(width, '0');
    }

    extension(DateOnly date)
    {
        public string ToLedgerProDate() => date.ToString("ddMMyy", LedgerProCulture);
    }
}
```

**A customer code that can only be valid.** C# 14's `field` keyword validates without a hand-written backing field.

```csharp
// Acl.LedgerPro/LedgerProCustomerCode.cs
public readonly record struct LedgerProCustomerCode
{
    public LedgerProCustomerCode(string value) => Value = value;

    public string Value
    {
        get;
        init => field = value is { Length: 3 } && value.All(char.IsAsciiLetterUpper)
            ? value
            : throw new FormatException($"'{value}' is not a LedgerPro customer code.");
    }

    public override string ToString() => Value;
}
```

**The adapter: SOAP, encoding and errors that hide in a 200.** SOAP uses `POST` for everything, including reads. HTTP-method-based retry rules can't tell a read from a write, so the adapter uses **two named clients**: reads may retry; writes never retry automatically (they rely on the ACL's check-then-act instead).

```csharp
// Acl.LedgerPro/LedgerProSoapClient.cs
using System.Text;
using System.Xml;
using System.Xml.Linq;

public sealed record LedgerProInvoiceRecord(
    string InvNo, string CustCode, string StatCd, string CurCd,
    string NetAmt, string TaxAmt, string InvDt, string DueDt);

public sealed class LedgerProBusinessException(string code, string? text)
    : Exception($"LedgerPro returned {code}: {text}")
{
    public string Code { get; } = code;
}

public sealed class LedgerProSoapClient(IHttpClientFactory clients)
{
    private static readonly XNamespace Soap = "http://schemas.xmlsoap.org/soap/envelope/";
    private static readonly XNamespace Lp = "urn:ledgerpro:billing:v3";
    private static readonly Encoding Windows1252 = CreateWindows1252();

    private static Encoding CreateWindows1252()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        return Encoding.GetEncoding(1252);
    }

    public async Task<LedgerProInvoiceRecord> GetInvoiceAsync(string invNo, CancellationToken ct)
    {
        XElement body = await CallAsync("ledgerpro-read", "GetInvoice",
            new XElement(Lp + "InvNo", invNo), ct);

        XElement inv = body.Element(Lp + "Invoice")
            ?? throw new LedgerProBusinessException("E404", $"Invoice {invNo} missing from response");

        string Field(string name) => (string?)inv.Element(Lp + name) ?? "";

        return new LedgerProInvoiceRecord(
            Field("InvNo"), Field("CustCode"), Field("StatCd"), Field("CurCd"),
            Field("NetAmt"), Field("TaxAmt"), Field("InvDt"), Field("DueDt"));
    }

    private async Task<XElement> CallAsync(string clientName, string operation, XElement payload, CancellationToken ct)
    {
        var envelope = new XDocument(
            new XElement(Soap + "Envelope",
                new XElement(Soap + "Body",
                    new XElement(Lp + operation, payload))));

        using var request = new HttpRequestMessage(HttpMethod.Post, "BillingService.asmx")
        {
            Content = new StringContent(envelope.ToString(SaveOptions.DisableFormatting), Encoding.UTF8, "text/xml")
        };
        request.Headers.Add("SOAPAction", $"\"urn:ledgerpro:billing:v3/{operation}\"");

        using HttpResponseMessage response = await clients.CreateClient(clientName).SendAsync(request, ct);
        response.EnsureSuccessStatusCode();

        // LedgerPro sends Windows-1252 but doesn't say so in Content-Type.
        string xml = Windows1252.GetString(await response.Content.ReadAsByteArrayAsync(ct));

        // Safe parsing: no DTDs, no external entities.
        using var reader = XmlReader.Create(new StringReader(xml),
            new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
        XDocument doc = XDocument.Load(reader);

        XElement result = doc.Root?.Element(Soap + "Body")?.Elements().FirstOrDefault()
            ?? throw new LedgerProBusinessException("E000", "Empty SOAP body");

        // LedgerPro reports business errors inside HTTP 200 responses.
        string code = (string?)result.Element(Lp + "Result")?.Element(Lp + "Code") ?? "E000";
        if (code != "OK")
            throw new LedgerProBusinessException(code, (string?)result.Element(Lp + "Result")?.Element(Lp + "Text"));

        return result;
    }
}
```

**The translator: map what you know, park what you don't.**

```csharp
// Acl.LedgerPro/LedgerProStatusTranslator.cs
using System.Diagnostics.Metrics;
using Microsoft.Extensions.Caching.Hybrid;

public sealed record StatusMapping(InvoiceStatus Status, HoldReason HoldReason);
public sealed record TranslatedStatus(InvoiceStatus Status, HoldReason HoldReason, string RawCode);

public interface IStatusMapSource
{
    Task<Dictionary<string, StatusMapping>> LoadAsync(CancellationToken ct);   // reads acl.LedgerProStatusMap
}

public sealed class LedgerProStatusTranslator(
    IStatusMapSource source, HybridCache cache, IMeterFactory meters, ILogger<LedgerProStatusTranslator> log)
{
    private readonly Counter<long> _unmapped = meters.Create("NexusCommerce.Acl.LedgerPro")
        .CreateCounter<long>("ledgerpro.unmapped_status");

    public async ValueTask<TranslatedStatus> TranslateAsync(string rawCode, string invoiceNumber, CancellationToken ct)
    {
        Dictionary<string, StatusMapping> map = await cache.GetOrCreateAsync(
            "ledgerpro:status-map",
            async token => await source.LoadAsync(token),
            new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(5) },
            cancellationToken: ct);

        string code = rawCode.Trim().ToUpperInvariant();
        if (map.TryGetValue(code, out StatusMapping? mapping))
            return new TranslatedStatus(mapping.Status, mapping.HoldReason, code);

        // Unknown code: never crash, never guess. Park it for a human and keep it away from automation.
        _unmapped.Add(1, new KeyValuePair<string, object?>("code", code));
        log.LogError("Unmapped LedgerPro status {Code} on invoice {InvoiceNumber}", code, invoiceNumber);
        return new TranslatedStatus(InvoiceStatus.NeedsReview, HoldReason.UnmappedLegacyStatus, code);
    }
}
```

```csharp
// Acl.LedgerPro/InvoiceTranslator.cs
public interface ICustomerCodeRegistry
{
    Task<string?> FindBuyerAsync(LedgerProCustomerCode code, CancellationToken ct);
    Task<LedgerProCustomerCode> GetOrAllocateAsync(string buyerId, CancellationToken ct);
}

public sealed class UnknownLedgerProCustomerException(string code)
    : Exception($"LedgerPro customer code {code} has no NexusCommerce buyer.");

public sealed class InvoiceTranslator(LedgerProStatusTranslator statuses, ICustomerCodeRegistry customers)
{
    public async Task<InvoiceSnapshot> ToDomainAsync(LedgerProInvoiceRecord r, CancellationToken ct)
    {
        TranslatedStatus status = await statuses.TranslateAsync(r.StatCd, r.InvNo, ct);
        string buyerId = await customers.FindBuyerAsync(new LedgerProCustomerCode(r.CustCode), ct)
                         ?? throw new UnknownLedgerProCustomerException(r.CustCode);

        decimal net = r.NetAmt.FromImpliedCents();
        decimal gross = net + r.TaxAmt.FromImpliedCents();

        return new InvoiceSnapshot(
            Number: InvoiceNumber.Legacy(r.InvNo),
            BuyerId: buyerId,
            Status: status.Status,
            HoldReason: status.HoldReason,
            Net: new Money(net, r.CurCd),
            Gross: new Money(gross, r.CurCd),
            IssuedOn: r.InvDt.FromLedgerProDate(),
            DueDate: r.DueDt.FromLedgerProDate());
    }
}
```

The domain receives `Held` with reason `ClearancePending`. Credit's rule ("release the hold only when the invoice is `Paid`") is written once, in Credit's own language, and is automatically safe for every code LedgerPro will ever invent. `RawCode` travels in the ACL's logs and audit records, so finance can still see exactly what LedgerPro said.

**The service: a small, domain-shaped API.**

```csharp
// Acl.LedgerPro/Program.cs
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHybridCache();
builder.Services.AddAuthentication().AddJwtBearer();   // Entra ID; only the monolith and Invoicing service may call
builder.Services.AddAuthorization();

Uri ledgerPro = new(builder.Configuration["LedgerPro:BaseUrl"]!);   // reached over the site-to-site VPN

// Reads: safe to retry, with timeouts and a circuit breaker (option names: check the docs).
builder.Services.AddHttpClient("ledgerpro-read", c => c.BaseAddress = ledgerPro)
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(20);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(50);
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(60);   // must be at least twice the attempt timeout
    });

// Writes: a timeout, no automatic retries. Idempotency comes from check-then-act on the external reference.
builder.Services.AddHttpClient("ledgerpro-write", c => c.BaseAddress = ledgerPro)
    .AddResilienceHandler("ledgerpro-write", pipeline => pipeline.AddTimeout(TimeSpan.FromSeconds(30)));

builder.Services.AddSingleton<LedgerProSoapClient>();
builder.Services.AddSingleton<LedgerProStatusTranslator>();
builder.Services.AddSingleton<IStatusMapSource, SqlStatusMapSource>();
builder.Services.AddScoped<ICustomerCodeRegistry, SqlCustomerCodeRegistry>();
builder.Services.AddScoped<InvoiceTranslator>();

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();

var invoices = app.MapGroup("/ledgerpro/invoices").RequireAuthorization();

invoices.MapGet("/{invNo}", async (string invNo, LedgerProSoapClient soap, InvoiceTranslator translate,
    CancellationToken ct) =>
{
    try
    {
        LedgerProInvoiceRecord raw = await soap.GetInvoiceAsync(invNo, ct);
        return Results.Ok(await translate.ToDomainAsync(raw, ct));
    }
    catch (LedgerProBusinessException e) when (e.Code == "E404")
    {
        return Results.NotFound();
    }
});

app.MapHealthChecks("/health/ready");
app.Run();
```

The write endpoints (create invoice, post journal, apply payment) follow one rule: **look before you leap**. Each command carries an external reference (`NX-000418`, or the saga's request ID). The ACL records the attempt in its own `acl.SentCommands` table, calls LedgerPro's "find by external reference" first, and only sends the write if LedgerPro doesn't already have it. LedgerPro never learned idempotency; the ACL taught it.

> 🔗 **Deep dive:** The standard resilience handler and Polly v8 are covered in [Services · Ch 5 — Step 5: Polly v8 resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). When LedgerPro slows to 30 seconds near month end, the circuit breaker and bulkhead around the ACL are what keep checkout alive: this track's [Chapter 9](#dp-resilience).

**Making the leak impossible to reintroduce.** An architecture test, plus a blunt CI check for legacy-looking string literals.

```csharp
// Invoicing.ArchitectureTests/NoLegacyLeakTests.cs
using NetArchTest.Rules;

public class NoLegacyLeakTests
{
    [Fact]
    public void Domain_and_application_never_depend_on_LedgerPro()
    {
        TestResult result = Types
            .InAssemblies([typeof(InvoiceSnapshot).Assembly, typeof(FeatureRoutedInvoiceEngine).Assembly])
            .ShouldNot()
            .HaveDependencyOnAny("NexusCommerce.Acl.LedgerPro", "NexusCommerce.Invoicing.Infrastructure.LedgerPro")
            .GetResult();

        Assert.True(result.IsSuccessful, string.Join(", ", result.FailingTypeNames ?? []));
    }
}
```

```bash
# CI · fail the build if a LedgerPro-style status literal appears outside the ACL
if git grep -nE '"[0-9][A-Z]"' -- 'src/*.cs' ':!src/Acl.LedgerPro/*' ; then
  echo "LedgerPro status codes belong in the ACL mapping table, not in domain code." >&2
  exit 1
fi
```

**The Container App.** Shape only: check the API version and property names.

```bicep
// infra/ledgerpro-acl.bicep (shape only)
resource acl 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-ledgerpro-acl'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${aclIdentity.id}': {} } }
  properties: {
    environmentId: env.id                     // a VNet-integrated environment with a route to the VPN gateway
    configuration: {
      ingress: { external: false, targetPort: 8080, transport: 'http' }   // internal only
      secrets: [
        {
          name: 'ledgerpro-password'
          keyVaultUrl: '${kv.properties.vaultUri}secrets/ledgerpro-password'
          identity: aclIdentity.id
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'acl'
          image: '${acrName}.azurecr.io/ledgerpro-acl:${imageTag}'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'LedgerPro__BaseUrl', value: 'https://ledgerpro.corp.internal/' }
            { name: 'LedgerPro__Password', secretRef: 'ledgerpro-password' }
          ]
          probes: [ { type: 'Readiness', httpGet: { path: '/health/ready', port: 8080 } } ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 4                        // a bulkhead: LedgerPro copes with only a few dozen sessions
        rules: [ { name: 'http', http: { metadata: { concurrentRequests: '10' } } } ]
      }
    }
  }
}
```

**The exact Azure pieces:**

- **Container Apps** in a VNet-integrated environment with a route over the **site-to-site VPN** to LedgerPro; internal ingress; a replica cap as a bulkhead.
- **Azure SQL Database** for mapping tables, customer codes and the `SentCommands` idempotency records.
- **Key Vault** for LedgerPro's credentials, read through a managed identity.
- **Service Bus** queue for journals and payments flowing into LedgerPro (consumed by the ACL).
- **Application Insights** for the `ledgerpro.unmapped_status` counter, with an alert to the integration on-call.
- **Microsoft Entra ID** tokens between the monolith, the Invoicing service and the ACL.

> **Try this yourself:** Take one real LedgerPro response, change its `StatCd` to a code that doesn't exist (`9Q`), and send it through the ACL in a test. You should see `NeedsReview`, a log line, a counter increment and **no exception**. If anything throws, the next vendor patch will find it before you do.

## How these patterns combine

The three patterns are layers of one migration. Each answers a different question.

| Layer | Pattern | Question it answers | Where it lives |
|---|---|---|---|
| **Route** | Strangler Fig | Which **system** handles this request? | The facade: API Management |
| **Swap** | Branch by Abstraction | Which **implementation** handles this call? | The code: `IInvoiceEngine` plus a flag |
| **Translate** | Anti-Corruption Layer | How do their **words** become ours? | The border: the ACL service |

And they lean on earlier and later chapters:

- **Hexagonal architecture** ([Chapter 1](#dp-layered-hexagonal-clean)) makes Branch by Abstraction almost free: `IInvoiceEngine` is a port, and both engines are adapters.
- **The context map** ([Chapter 2](#dp-modular-monolith-ddd)) names the relationship: Invoicing protects itself from LedgerPro with an ACL; Credit consumes Invoicing's published events and never meets LedgerPro.
- **The checkout saga** ([Chapter 3](#dp-saga)) calls `IssueAsync` as one step; its compensation (void the invoice) goes to whichever engine owns the number.
- **The sharding chapter's trick** ([Chapter 5](#dp-sharding-index-static)) reappears: put the routing key **inside the identifier** (`NX-`, `LP-`), and routing needs no lookup.
- **Gateway routing** ([Chapter 7](#dp-gateway-bff)) is the facade's day job; the strangler is just a very deliberate use of it.
- **Ambassador** ([Chapter 8](#dp-sidecar-ambassador)) handles LedgerPro's protocol and connectivity; the ACL handles its meaning.
- **Resilience** ([Chapter 9](#dp-resilience)) wraps the ACL in timeouts, a circuit breaker and a bulkhead.
- **External configuration** ([Chapter 12](#dp-ops-security)) holds the flags and cohorts that every router reads.

```mermaid
flowchart TB
  CLIENTS["Buyer app and<br/>supplier portal"] --> APIM["Azure API Management<br/>STRANGLER: route by owner"]
  APIM --> SVC["Invoicing service<br/>Container Apps"]
  APIM --> MONO["Monolith<br/>legacy invoicing path"]
  SAGA["Checkout saga"] --> PORT["IInvoiceEngine<br/>BRANCH BY ABSTRACTION"]
  MONO --> PORT
  PORT -->|"native cohorts"| SVC
  PORT -->|"everyone else"| ACL["LedgerPro ACL<br/>TRANSLATE at the border"]
  SVC -->|"journals via outbox"| SB["Service Bus"]
  SB --> ACL
  ACL --> LP["LedgerPro"]
  CFG["App Configuration<br/>one cohort flag"] -.-> PORT
  CFG -.-> SVC
  SVC -.->|"InvoicePaid events"| CREDIT["Credit context"]
```

Here's how the migration strategies compare, now that you've seen them all:

```mermaid
quadrantChart
  title Ways to leave LedgerPro
  x-axis Low delivery risk --> High delivery risk
  y-axis Slow visible progress --> Fast visible progress
  quadrant-1 Fast but dangerous
  quadrant-2 The sweet spot
  quadrant-3 Safe but stuck
  quadrant-4 Avoid
  Strangler with ACL and BbA: [0.3, 0.75]
  ACL only and keep LedgerPro: [0.15, 0.3]
  Buy a SaaS invoicing product: [0.55, 0.55]
  Big-bang rewrite: [0.9, 0.15]
  Do nothing: [0.7, 0.05]
```

## Production guardrails

- [ ] An **empty strangler** first: facade in front, 100% to legacy, baseline captured.
- [ ] Every entity has **one owner** at a time, and the owner is visible in its **identifier**.
- [ ] New work routes by **cohort or stable hash**; existing work routes by **owner**. No random percentages for stateful entities.
- [ ] **No dual writes.** Anything the legacy still needs flows through an outbox, with check-then-act at the ACL and a nightly reconciliation.
- [ ] The new system owns its **own data store**. No shared tables with the legacy, ever.
- [ ] Rollback is defined as "stop routing new work", and the new system can keep serving what it already owns.
- [ ] Gateway policies **route only**. No business logic in the facade.
- [ ] The abstraction is in the **domain's language**, and pure calculation is separated from side effects.
- [ ] Toggle decisions are **sticky per unit of work** (the draft carries its engine).
- [ ] Every flag has an **owner** and an **exit condition** in its description; the biggest customers are explicitly excluded until their cohort.
- [ ] Parallel runs are **sampled**, **bounded**, **off the request path**, and compare against the result **already in hand**.
- [ ] Diffs are normalised, grouped by category, and every category is fixed or signed off by a named person.
- [ ] The ACL **translates and never decides**; it's owned by the consuming context and has a deletion date.
- [ ] Unknown legacy codes become **NeedsReview**, raise an alert and are kept away from automation.
- [ ] An **architecture test** and a CI check stop legacy types and codes leaking back in.
- [ ] A "**% strangled**" metric based on business operations and open legacy entities, reviewed monthly, with a written decision on what never moves.

## War stories

> **Production war story:** **The strangler that shared a table.** Early in the migration, to "save a sprint", the native engine allocated invoice numbers by reading and updating LedgerPro's own invoice header table directly over the VPN. It worked in testing. In production, LedgerPro's nightly renumbering batch (the one that only runs when a fiscal period closes) rewrote the header table and reissued 41 numbers the native engine had already used. The auditors found duplicate invoice numbers in the month's sample. **Fix:** a separate `NX-` series owned entirely by the new service, agreed with the auditors in writing, and a rule that no new code may connect to LedgerPro's database. **Lesson:** a strangler that writes into the legacy's tables isn't strangling anything. It's two systems sharing one body, and the older one knows tricks you haven't discovered yet.

> **Production war story:** **The parallel run that took down month-end.** The first version of the comparison worker didn't trust the draft it was handed. To be "fair", it asked LedgerPro for a **fresh** draft before comparing. At 100% sampling during month-end close, that doubled LedgerPro's SOAP traffic exactly when finance was posting thousands of journals. LedgerPro's session pool ran out, calls timed out, and finance's close slipped by a day. Himani was not pleased. **Fix:** the worker compares against the LedgerPro result the primary path already received, sampling dropped to 10%, and the parallel run pauses automatically in the last two business days of the month. **Lesson:** a parallel run must add load only to the **new** system. If it calls the legacy twice, it's a load test you didn't schedule.

> **Production war story:** **The rewrite that threw away the bug fixes.** This one is a well-known public story rather than a NexusCommerce one. In April 2000, Joel Spolsky's essay "Things You Should Never Do, Part I" argued that Netscape's decision to rewrite its browser from scratch was a strategic disaster. His core point: old, ugly code holds years of hard-won fixes for real-world problems, and a rewrite throws that knowledge away while competitors keep shipping. Invoicing 2.0's 96 red rows were exactly that knowledge. **Lesson:** the strangler, branch by abstraction and the parallel run exist so you **keep** the old system's knowledge while you replace its code, one tested slice at a time.

## Interview corner

**Q: What's the difference between the Strangler Fig, Branch by Abstraction and an Anti-Corruption Layer?**
A: They work at different layers. The strangler **routes requests** between old and new systems at a facade. Branch by Abstraction **swaps implementations** behind an interface inside the code, controlled by toggles. The ACL **translates models** at the boundary so the legacy's concepts don't leak into yours. Real migrations usually use all three together. More at [Interview bank · Junior and mid-level](#dp-interview-junior).

**Q: You want to send 10% of invoice traffic to a new invoicing system. What's wrong with a random 10%, and what do you do instead?**
A: Invoices are stateful and long-lived. A random split sends the creation of an invoice to one system and its later dispute or payment to the other, which has never seen it. Route **new** invoices by cohort or by a stable hash of the customer, write the owner into the invoice number, and route every operation on an **existing** invoice to its owner. Rollback then means "stop routing new work", not "move invoices back". More at [Interview bank · Senior](#dp-interview-senior).

**Q: How do you parallel-run a component that has side effects?**
A: Split it. Parallel-run only the **pure** part (the calculation that produces a draft), never the action (issuing, posting, emailing). Return the old system's answer to the caller, compare the new one off the request path through a bounded, sampled queue, compare against the result already in hand, normalise noisy fields, and track the diff rate per category until each one is fixed or signed off.

**Q: How do you stop an anti-corruption layer from becoming a second legacy system?**
A: Give it a charter: it translates and adapts, never decides; it's owned by the consuming bounded context; it's deleted when the legacy is. Keep mappings as reviewed data with provenance, turn unknown codes into "needs review" instead of crashes, don't let other contexts call it directly (publish your own domain events instead), and watch for business rules creeping into translation. More at [Interview bank · Principal and architect](#dp-interview-principal).

**Q: When should you stop strangling?**
A: When the cost of migrating what's left exceeds the cost of keeping it behind the ACL, **and** keeping it doesn't keep the whole legacy estate alive. Measure progress by business operations and open legacy entities, not endpoints, and write the "never moves" decision down with a review date.

> 🔗 **Deep dive:** The Services track's version of the strangler interview question, with follow-ups, is [Services · Interview · Senior — Q22. Walk me through executing a Strangler Fig migration](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration). Choosing between all of this track's patterns is [Chapter 13](#dp-selection-matrix).

## Key takeaways

- **Big-bang rewrites must match everything before they deliver anything.** The patterns in this chapter deliver per slice and learn the legacy's secrets as they go.
- **Route at the edge, swap in the code, translate at the border.** Strangler Fig, Branch by Abstraction and the ACL are three layers of one migration.
- **One owner per entity, visible in its identifier.** New work routes by cohort; existing work routes by owner. Rollback is forward-only for entities.
- **No dual writes.** Sync what the legacy still needs through an outbox, with check-then-act and reconciliation.
- **Design the abstraction in your language, and keep calculation pure.** That's what makes parallel runs safe and toggles sticky.
- **A parallel run is a requirements-discovery tool.** It found three unwritten business rules in a week.
- **An ACL translates; it never decides.** Unknown codes become "needs review", not exceptions, and an architecture test keeps the leak closed.
- **Know when to stop**, and put the decision in writing with its cost.

## Sources

- Martin Fowler's bliki: [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html), [BranchByAbstraction](https://martinfowler.com/bliki/BranchByAbstraction.html) and [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html).
- Microsoft Azure Architecture Center: [Strangler Fig pattern](https://learn.microsoft.com/azure/architecture/patterns/strangler-fig), [Anti-Corruption Layer pattern](https://learn.microsoft.com/azure/architecture/patterns/anti-corruption-layer), [Gateway Routing pattern](https://learn.microsoft.com/azure/architecture/patterns/gateway-routing) and the [Cloud Design Patterns catalogue](https://learn.microsoft.com/azure/architecture/patterns/).
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley), on the anti-corruption layer and context maps; Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley).
- Sam Newman, *Monolith to Microservices* (O'Reilly), on the strangler fig, branch by abstraction and parallel run.
- Paul Hammant's writing on branch by abstraction and trunk-based development: [paulhammant.com](https://paulhammant.com/).
- Joel Spolsky, "Things You Should Never Do, Part I" (2000), on [joelonsoftware.com](https://www.joelonsoftware.com/).
- Microsoft Learn: [API Management policies](https://learn.microsoft.com/azure/api-management/api-management-policies) (including `set-backend-service` and `validate-jwt`), [Azure Front Door routing](https://learn.microsoft.com/azure/frontdoor/front-door-routing-architecture), [Feature management in .NET](https://learn.microsoft.com/azure/azure-app-configuration/feature-management-dotnet-reference), [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/), [Build resilient HTTP apps](https://learn.microsoft.com/dotnet/core/resilience/http-resilience).
- [NetArchTest](https://github.com/BenMorris/NetArchTest) for architecture tests; [What's new in C# 14](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14) for extension members and the `field` keyword.
