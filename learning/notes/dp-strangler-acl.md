---
title: Chapter 6 · Strangler fig, branch by abstraction and anti-corruption layer
track: Design Patterns
date: 2026-12-02
summary: Replace invoicing based on LedgerPro without another all-at-once rewrite. Route work at the edge with a strangler fig, swap implementations inside the code with branch by abstraction, and keep LedgerPro's "7Z" world out of the domain with an anti-corruption layer.
---

"One weekend, we'll switch the old system off and the new one on." It was a good promise. Everybody at NexusCommerce liked it, and nobody could keep it.

After this chapter, you can plan the other way: small pieces, both systems running, and one clear owner for every invoice. You can also keep the strange codes of the old system out of your new code.

## Learning objectives

After reading this page, you'll be able to:

- Explain Strangler Fig, Branch by Abstraction and Anti-Corruption Layer
- Route work between the old and new systems safely
- Run old and new code side by side and compare results
- Design a layer that translates but never decides
- Decide when to stop replacing

## In short

Three patterns for living with a system you cannot switch off, and for slowly leaving it.

> **Related tracks:** [Databases in Depth: Ch 10 · Zero-downtime cross-engine and cloud migrations](#db-cloud-migrations); [Databases in Depth: Ch 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations).

- **Strangler Fig** replaces an old system **at the routing level**. A facade (a front door) sends each request to the old or the new system. The new one takes over piece by piece.
- **Branch by Abstraction** does the same thing **inside the code**. Callers use an interface. Both implementations sit behind it, and toggles (on/off switches) decide which one runs.
- **Anti-Corruption Layer (ACL)** is the **border post** between your model and the old model. It translates "7Z" and three-letter customer codes into your own words, so the old model cannot leak in.

The rule that links them: **route at the edge, swap in the code, translate at the border.** **And never let two systems own the same thing at the same time.**

## Words you need

| Word | Simple meaning |
|---|---|
| Legacy system | An old system that still does important work |
| Facade | A front door that passes requests to the right system |
| Cut-over | The moment work moves to the new system |
| Cohort | A group of customers moved together |
| Toggle / feature flag | A setting that turns a code path on or off |
| Seam | A place where you can swap one part for another |
| Parallel run | Run old and new together and compare the results |
| Bounded context | A part of the system with its own model and words |
| ACL | A translation layer that protects your model |
| Invoice | A bill sent to a buyer |
| General ledger | The main record of all money entries |
| Journal | One entry in the ledger |
| Outbox | A table of messages saved with the data, sent later |
| Idempotent | Safe to repeat, with the same result |

## The architectural crisis

Two characters arrive from an old system on a Tuesday morning. Watch how many places in the new code believed that they knew every code.

### Tuesday, 10:12, year 2

LedgerPro is fifteen years old. It runs on two Windows virtual machines in a rented server rack. Azure reaches it over a site-to-site VPN (a private network link). It uses SOAP and XML (older message formats). In practice, it is NexusCommerce's invoicing department. LedgerPro created, numbered, posted and tracked every invoice NexusCommerce has ever sent.

Overnight, LedgerPro's vendor installed its update for the quarter. At **10:12** on Tuesday, the first invoice of the day comes back with a status code nobody has seen before: **`7Y`**.

Four places in NexusCommerce's code turn LedgerPro's status into an enum (a fixed list of values) with `Enum.Parse`. All four throw an error.

- The invoicing job crashes on the first `7Y` and stops. Invoices wait in a queue behind it.
- Credit has a handler that releases the credit hold when an invoice is paid. It crashes, tries again, crashes again, and fills the dead-letter queue (the queue for failed messages).
- The "invoices" tab in the supplier portal shows a red error box to every supplier.
- The night job that chases late payers never runs.

By noon, **1,140 invoices** are stuck. Vivek is the integration engineer who owns everything about LedgerPro. He is on the phone with the vendor's support in another time zone, reading XML aloud.

"What does `7Y` mean?" asks Amit.

"Posted, waiting for e-invoice clearance," says Vivek, after forty minutes on hold. "It is new. It is for the tax office's clearance system. It is in a patch note that we never received."

### How deep does it go?

That afternoon, you ask Rohan, the junior developer, to search the code for `"7Z"`, LedgerPro's most common status. He comes back looking worried.

"Twenty-three files. Orders, Credit, Invoicing, the supplier portal, two reports. And `CustomerCode` is a `char(3)` column in three different databases."

It is worse than code. LedgerPro's model has become NexusCommerce's own language:

- **Status codes.** `7Z` means "posted, but tax must be calculated again before the invoice is released". Developers say "it is in 7Z" in daily meetings.
- **Customer codes.** Every buyer has a three-letter LedgerPro code, given by hand by the finance team. Mary's chain is `TRH`. Last quarter, a typing mistake (`THR`, a garden-centre buyer) sent a credit note to the wrong company. There are 17,576 possible three-letter codes, and NexusCommerce already uses 10,800 of them.
- **Formats.** Dates arrive as `DDMMYY`. Amounts arrive as ten-digit text with two **implied** decimal places (no decimal point is written), so `0001234500` means 12,345.00. Text arrives in the Windows-1252 character set, and nothing says so.
- **Behaviour.** A credit note (a document that reduces a bill) can be raised only against a **posted** invoice. Invoice numbers start a new series at the end of the year.

Then there is Rohan's bug from last month. He built "release credit when the invoice is paid". The wiki said `7Z` meant "posted".

He read "posted" as "paid", which was reasonable. So the handler released credit holds on invoices that were posted but **not paid**. For a short time, Mary's chain had more than double its usual weekly credit. Divya found it in a weekly review.

Rohan said sorry in the review meeting. Vikram, the CTO, stopped him.

"That was not your mistake. It was ours. We let a vendor's internal code become our language. Then we were surprised when someone read it wrongly."

### The ghost of the rewrite

Everyone in the room remembers **Invoicing 2.0**.

In year 1, a separate team spent **nine months** writing invoicing again from zero. The plan was to switch LedgerPro off all at once. By month nine, their list comparing old and new had **312 rows** of LedgerPro behaviours, and **96** were still red.

These included credit notes on part-paid invoices, the year-end renumbering, three tax rules for EU suppliers, and a rounding rule nobody could explain. Meanwhile, LedgerPro kept changing under them. The project was stopped. The branch still exists, 4,000 commits behind `main`.

"Never again," says Vikram. "No all-at-once switch. Whatever we do must give value in weeks, not quarters."

Seema, the CFO, adds the rules that matter to her:

"Two things cannot change. The auditors need invoice numbers **with no gaps** in each series. And the general ledger must **close every month**. Today LedgerPro does both. Whatever replaces it must do both, every month, including the months in the middle of the move."

Divya speaks for the business side:

"In our language, an invoice is **Draft, Issued, Held, Part-paid, Paid, Disputed** or **Voided**. Nobody at NexusCommerce says '7Z'. Only our code does."

Vivek puts his hand up.

"For four years I have been the human anti-corruption layer for LedgerPro. Every question about a status code comes to me. Let's turn that layer into software. And let's take invoicing away from LedgerPro one piece at a time."

Vikram agrees. "Vivek leads."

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
| LedgerPro's codes, formats and ideas are all over the new code | **Anti-Corruption Layer** |
| An all-at-once replacement failed after nine months | **Strangler Fig**, piece by piece, routed at the edge |
| Invoice creation is called from deep inside the monolith and the checkout saga, with no URL to redirect | **Branch by Abstraction** |
| Nobody trusts a new invoice engine with real money until it is proven | **Parallel run** (part of Branch by Abstraction) |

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

> **Aha!** The rewrite did not fail because the team was weak. It failed because an all-at-once replacement must match **every** behaviour of the old system **before** it gives **any** value, while the old system keeps changing. These three patterns break that trap. You give value piece by piece, and the old system shrinks while you learn its secrets.

## Pattern: Strangler Fig

You put a router in front of the old system. Then you move one slice at a time to the new system, until the old part has little or nothing left to do.

**Think of it like this:** you repair a road one lane at a time, so traffic keeps moving.

### The core mechanics

You have seen the Strangler Fig before. Put a facade in front of the old system. Build new pieces next to it. Move traffic one route at a time. Delete the old code when nothing calls it.

> 🔗 **Deep dive:** For a detailed guide with facade choices, YARP, shadow, canary and ramp stages, see [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).
>
> For the front-end version, see [Angular · Ch 17 · Migrating a legacy Angular app — Three strategies](#ng-migration/h-three-strategies-big-bang-incremental-and-strangler-fig). For the version with AI agents, see [Agentic SDLC · Ch 13 — Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net). This chapter goes deeper on three things those pages only touch: **how fine the routing is, data sync, and moving items that have state.**

**An everyday example.** A hotel repairs one floor at a time and stays open. The reception desk (the facade) decides which floor each new guest goes to. Two rules keep it under control:

- A guest who checked in on an old floor **stays on that floor until they leave**. You do not move them during their stay just because the new floor opened.
- Some services (restaurant, laundry) are shared. So the new floors must still **send orders** to the old kitchen until the new kitchen opens.

Invoices are those guests. An invoice lives for months: issued, part-paid, disputed, credited, paid. **The system that issued it must own it for its whole life.** The new invoicing service must still send journal entries to LedgerPro's general ledger (the "old kitchen"). It does this until finance moves the ledger too.

**The steps in plain English, in more depth:**

1. **Put in the facade with 100% of traffic going to the old system.** This "empty strangler" changes nothing for users. It gives you a starting measurement: types of request, speed, error rates.
2. **Choose a slice in two ways**: a **capability** (issuing invoices) and a **cohort** (which buyers). Cohorts let you start with friendly, low-risk customers.
3. **Decide the system of record** (the true owner) for every item. Each invoice is owned for ever by the system that issued it. Write the owner **into the ID**: LedgerPro numbers start `LP-`, new ones start `NX-`.
4. **Route new work by cohort, and existing work by owner.** "Create an invoice for buyer X" uses the cohort rules. "Dispute invoice `LP-…`" goes to LedgerPro, whatever the cohort rules say today.
5. **Sync what the old system still needs**, one direction for each piece of data, through an outbox. For example, LedgerPro still gets a journal for every new invoice. Never write to both systems from one request.
6. **Prove, then move.** First a parallel run (next pattern). Then move one cohort at a time, watching business numbers, not only error rates.
7. **Drain, then retire.** When a cohort has no open old invoices left, its old path is dead. When every cohort is drained, the capability is retired.
8. **Decide what never moves.** Some parts of the old system cost more to move than to keep behind the ACL. Choose them on purpose, with a cost, and set a date to review.

#### Routing granularity: what can the facade route on?

| Routing key | Example | Good for | Danger |
|---|---|---|---|
| **Path** | `/invoices/*` to the new service | Whole capabilities with clear URL limits | All-or-nothing for each path |
| **Operation** | `GET` to new, `POST` to old | Moving reads before writes | Reads and writes of one item in two systems: consistency problems |
| **Cohort** (tenant, buyer) | Staff test buyers, then 50 small buyers | Business items with state. Limited damage if it fails | Cohort lists must be kept in one place |
| **Stable percentage** | 10% of buyers, chosen by a hash of `buyerId` | Endpoints with no state, or read-only | A random percentage splits one buyer's data across systems |
| **Item ownership** | `NX-` invoices to new, `LP-` to old | Anything about an existing item | The owner must be in the ID, or looked up |

> **Watch out!** A plain random percentage ("send 10% of invoice requests to the new system") is fine for reads with no state. It is **dangerous for items with state**. Request one creates an invoice in the new system. Request two, a dispute on that invoice, goes by chance to the old one, which has never heard of it. For such items, route by **owner**. Pick new owners by **cohort** or by a **stable** hash of the customer ID.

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

Notice how the work is split. **Issuing** a new invoice never reaches the facade: the checkout saga (a chain of steps) starts it from inside the monolith. So the cohort decision for issuing is stored in **App Configuration** and applied **in code** by Branch by Abstraction (next pattern).

The facade only needs **ownership** for existing invoices, and a **stable percentage** for the combined invoice list. The new service can build that list from both systems.

#### Data synchronisation: who owns what, when

The hardest part of the strangler is not routing. The old system **still needs data** after you take work away from it.

| Data | System of record during migration | Direction of sync | Mechanism |
|---|---|---|---|
| Invoices issued before the move (`LP-`) | LedgerPro | None. Read through the ACL | ACL queries |
| Invoices issued after the move (`NX-`) | New Invoicing service | New to LedgerPro, as **journals** only | Outbox, Service Bus, ACL `PostJournal` |
| Invoice number series | Each system owns its **own** series | None | `LP-` continues in LedgerPro. `NX-` comes from a number maker with no gaps |
| Buyer master data and customer codes | NexusCommerce | NexusCommerce to LedgerPro | ACL gives codes automatically |
| Payments on `LP-` invoices | LedgerPro | PayRail events to LedgerPro | ACL `ApplyPayment` |
| Payments on `NX-` invoices | New Invoicing service | None, except journals | Built in, plus ledger journals |
| General ledger | LedgerPro, until a later decision | Everything posts **into** it | Journals through the ACL |

> **Aha!** This table answers both of Seema's rules. **Numbers with no gaps**: there are two series, each without gaps, each owned by exactly one system. Are two series side by side acceptable? That is a question for your auditors and tax rules, not for engineers. NexusCommerce's auditors agreed in writing before the first cohort moved.
>
> **A ledger that closes every month**: every new invoice posts its journal into LedgerPro, so the ledger stays complete all the time.

Here is how the journal is sent back for one new invoice:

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

Two details in that diagram hold up the whole design:

- **One transaction, then a relay.** The invoice and its outbox row are saved together. The new service **never** calls LedgerPro inside the request that issues the invoice. If it did, LedgerPro could time out after the SQL save worked. You would get an invoice with no journal, or a journal with no invoice. This is the classic dual write (writing to two places, where one can fail).
- **Check, then act.** LedgerPro has no idempotency keys. Service Bus may deliver a message more than once. So the ACL first asks LedgerPro "do you already have a journal with this external reference?" and posts only if it does not. The ACL adds the safe-repeat feature that the old system never had.

> 🔗 **Deep dive:** For a detailed guide to the dual-write trap, see [Messaging · Ch 3 — Why the obvious fixes do not work](#messaging-outbox/h-why-the-obvious-fixes-do-not-work) and [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write). For checking both sides as a last safety net, see [Services · Ch 5 — Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net). NexusCommerce runs a check every night: "every `NX-` invoice has exactly one LedgerPro journal".

#### Cut-over for stateful entities: a cohort's lifecycle

Each cohort of buyers goes through a life cycle. The big difference from moving something with no state is the **Draining** step, and what rollback (going back) means once items exist.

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

> **Watch out!** **For items, you can only roll back forwards.** Once the new system has issued `NX-000418`, you cannot move it back into LedgerPro. It has a number, a PDF in the buyer's email and a journal in the ledger. Rolling back a cohort means **stopping new work** from going to the new system. Invoices it already owns stay with it. Make sure the new system can keep serving its own invoices even when no new ones go to it.

### Pattern boundaries

**When to use it**

| Architectural trigger | Why the strangler fits |
|---|---|
| A large old system that cannot be rewritten in one step, and must keep running | Value arrives piece by piece. The old system shrinks safely |
| Requests reach the old system through a point you can **intercept**: HTTP, SOAP, messages, files | The facade has something to route |
| The business cannot stop changes for a long rewrite | New features go into the new system from day one |
| You do not fully understand how the old system behaves | Each slice teaches you its secrets before you depend on them |

**When NOT to use it**

- **The system is small.** If a rewrite takes six weeks, a facade, cohorts and sync are more work than the rewrite. Rewrite it, with characterisation tests (tests that record what it does now).
- **There is nothing to intercept.** The old system may be driven by database triggers, shared tables or night file drops that you cannot redirect. For example, a night job picks up a file from a folder, and no facade ever sees it. First create a seam (Branch by Abstraction in your code, or catching events), or think again.
- **A product will replace the old system, not your code.** Moving to an online invoicing product is a **data migration** with a switch date, not a strangler.
- **The company cannot pay for a long period with two systems.** Think of two systems, two sets of run guides, sync jobs and checks. Running these for a year or more is a real cost. Budget it, or do not start.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **Shared database** | New and old both write the same tables, so neither owns them. Old batch jobs overwrite the new system's changes | The new service owns its own store. The old one gets data only through sync ([the shared-database trap](#services-data/h-the-shared-database-trap)) |
| **No seams** | Code deep inside the monolith calls the old client directly | Use Branch by Abstraction to make the seam first |
| **Dual writes** | One request writes to both systems. A partial failure makes them differ | Outbox and relay. One owner for each piece of data. Nightly check |
| **Items split across systems** | Random routing of actions on one item | Owner in the ID. Route by owner. Cohorts for new items |
| **Facade growth** | Business rules pile up in APIM (API Management) policies | The facade only routes. Logic stays in services |
| **The facade can bring everything down** | One more step, one more thing that can wake someone | A managed gateway spread over zones. Keep policies simple |
| **Never finishing** | The last 10% costs more than the first 90% | Track "% strangled". Decide on purpose what never moves |
| **Cost of parallel run** | Double computing, double calls, people reading differences | Check a sample. Compare with results you already have |

**Knowing when to stop.** After a year, Vivek's dashboard shows invoicing is 94% strangled. What is left is LedgerPro's **fixed-asset register** (a list of long-term items the company owns). Two people in finance use it once a quarter.

Moving it would take a quarter of engineering time. Keeping it costs a small ACL endpoint and part of the LedgerPro licence. The decision is not "finish what we started".

It is a written cost comparison with a review date. But there is a catch: if that last 10% keeps **all** of LedgerPro's virtual machines, licences and on-call alive, the "small" rest is not small.

> **Boundary check:** The strangler works only where **requests can be redirected**. Where there is no request to redirect (a shared table, a trigger, a direct call deep in code), the pattern stops and you need a seam first.

> **Mini-challenge:** Finance wants a "% strangled" number for the board. What should it measure: lines of LedgerPro code replaced, number of endpoints sent to the new system, or something else?

<details><summary>Answer</summary>

Measure **business work**, not code. A good number is the share of invoicing **operations** (issued, paid, disputed, credited) done fully without LedgerPro, weighted by volume. Add the number of **open** `LP-` invoices still draining.

Counting endpoints looks better than it is (the easy ones move first), and you cannot count LedgerPro's code anyway. When open `LP-` invoices reach zero for every cohort, the capability is really gone.

</details>

### Monolith vs distributed

| | Strangling inside one process | Strangling across the network |
|---|---|---|
| **Where routing happens** | In code: one interface with two implementations (this is Branch by Abstraction) | At a facade: Front Door, API Management or YARP |
| **What you can route on** | Anything in memory: buyer, order type, flags | Anything in the request: path, headers, token claims |
| **Rollback** | Turn a feature flag off | Change a route or a named value |
| **Visibility** | Needs good telemetry (logs and numbers) inside the app | The gateway's own logs show every routing decision |
| **Works when** | Callers are in the same process and there is no URL | Callers come by HTTP, messages or files |

"So which column do we take?" Rohan asks.

"Both," says Vivek. "The portal asks for an invoice over the **network**. The gateway sees that, so it can move **reads and disputes**. But checkout calls the invoice code from inside the same program. The gateway never hears about it."

"So **issuing** needs the switch in the code. And if the two switches disagree about a buyer?"

"They can't. Both read the same cohort settings."

### Azure and C# implementation

**The plan in plain English:**

1. Front Door keeps one route, `/api/invoices/*`, pointing at API Management. Nothing changes for clients.
2. API Management becomes the facade. It checks the token, then routes:
   - anything about an **existing** invoice by the **owner prefix** in its number;
   - the **invoice list** by a **stable percentage** of buyers, because the new service can combine both owners;
   - everything else to the old path in the monolith.
3. Percentages and cohort names are **named values** (settings), so changing them needs no deployment.
4. The backends are the internal Container Apps addresses of the new service and the monolith. So API Management must be able to reach the virtual network.

> **Why API Management as the facade, and not YARP?** YARP can do this routing too, and you'd write and debug it in C#. But it's one more program to patch and scale, just while an old system leaves. API Management already sees every call, checks the token, and changes a percentage without a deployment. **I'd change when** the routing needs logic that policies can't express well. [Duel in detail](#why-apim/h-api-management-or-our-own-gateway-with-yarp)

**The routing policy.** This shows the shape only. Check which policy expressions and names are supported in the current docs.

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

Some choices made on purpose:

- **The bucket (group number) comes from the buyer ID's own hex digits**, so it is the same on every gateway copy, every day. Never make buckets with `string.GetHashCode()`. In modern .NET, string hash codes are random for each process. The same buyer would land in different buckets on different copies.
- **Named pilot buyers come first.** You can add staff test accounts and friendly customers by name before you turn on any percentage.
- **Ownership rules come before percentage rules.** Whatever the percentage says, `LP-` invoices always go to the system that owns them.
- **The policy only routes.** No business rule lives here. If you start to add "and if the invoice is disputed, also…" to a policy, it belongs in a service.

> 🔗 **Deep dive:** The role of API Management as a gateway is in [Services · Ch 7 — Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk). Canary-style traffic splitting is in [Services · Ch 9 — Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Gateway routing as a pattern, with its limits, is in this track's [Chapter 7](#dp-gateway-bff).

**Front Door stays simple.** It keeps one route for `/api/invoices/*` to API Management. If you strangle something with no API Management in front, Front Door can route **by path** to different origin groups, and origin weights can split traffic by percentage.

But Front Door cannot read a token claim or an invoice number. Its weighted split also does not keep one customer on one side. Use it for rough moves by path.

Use a gateway that understands identity for cohorts and ownership.

**The number maker with no gaps.** The `NX-` series must have no gaps. So you cannot use database sequences or identity columns, which skip numbers when a transaction is rolled back. The usual way is a counter row for each series, increased inside the **same transaction** that saves the invoice:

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

If the transaction is rolled back, the increase is rolled back too, so there is no gap. The price is that invoices in one series are issued **one at a time** (they wait on that row).

At NexusCommerce's volume (a few invoices a second at peak) that is fine. At much higher volume you would split the series (by region or legal company). Discuss that with the auditors first.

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

> **Try this yourself:** Before you write any new code, put the facade in front and send 100% to the old path for two weeks. Use the gateway logs to answer: which operations are called most, by whom, and how slowly? That is your slice plan, built from data, not from the company chart.

## Pattern: Branch by Abstraction

This pattern swaps one part inside your code. You add an interface, put the old code behind it, and then add the new code beside it.

### The core mechanics

**Branch by Abstraction** replaces a part **inside a codebase**, without a version-control branch that lives for a long time. You put an **abstraction** (an interface) in front of the old part. You move every caller to the interface.

You build the new implementation behind it in small steps that are merged often. A **toggle** decides which implementation runs. When the new one has taken over, you delete the old one, and often the toggle too.

Paul Hammant named the method, and Martin Fowler's short article describes it. The name says it: you get the separation of a "branch", but in the **structure of the code**, on `main`, deployed every day.

You do not get a branch that moves away from reality for nine months. Such a branch is exactly what killed Invoicing 2.0.

**An everyday example.** Road works on a busy motorway. Engineers do not close the road for a year to rebuild it. They put out **cones** (the abstraction) that guide cars into the open lanes.

They rebuild one lane while cars use the others, move the cones, and repeat. Drivers keep driving all the time. At the end, the cones are removed.

**Why NexusCommerce needs it.** The strangler's facade can only route requests that it can **see**. Issuing an invoice is not a request from outside. It is a method call inside the monolith, from the "issue invoice" step of the checkout saga, straight to `LedgerProClient.CreateInvoice(...)`.

There is no URL to redirect. Branch by Abstraction **creates the seam** that the strangler then uses.

**The steps in plain English:**

1. **Design the interface in your own language.** `IInvoiceEngine` talks about drafts, invoices, buyers and money, not about `StatCd` and `CustCode`. (If the interface copies the old API, you have built a pipe for the old model to leak through.)
2. **Wrap the old part.** `LedgerProInvoiceEngine` implements the interface by calling the ACL. Behaviour does not change. Tests stay green.
3. **Move callers one at a time** from the old client class to the interface. Each move is a small, safe merge to `main`. For example, the late-payer job moves this week, and the checkout saga next week.
4. **Build the new implementation behind the interface**, one capability at a time: drafts and tax first, then issuing and numbering, then PDFs.
5. **Add a toggle** that chooses the implementation for each call and each buyer cohort, read from settings outside the app.
6. **Parallel run** the parts you can safely run twice. Call the old one for real, run the new one on the side, compare, and log differences.
7. **Move cohorts over**, watching the rate of differences and business numbers.
8. **Delete the old implementation** and the toggle. Keep the interface only if it is still useful (here it is: the domain depends on it as a port).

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

The callers see only `IInvoiceEngine`. Behind it, three layers do three jobs. The **parallel-run decorator** (a wrapper) takes samples and compares. The **router** picks an implementation for each buyer. The two **engines** do the work.

> 🔗 **Deep dive:** An interface owned by the domain, with implementations at the edges, is exactly a **port** with **adapters**: see this track's [Chapter 1](#dp-layered-hexagonal-clean). Branch by Abstraction is hexagonal architecture used to **migrate**.

#### Parallel run, dark launch and canary: three different things

People use these words loosely. For a migration, the differences matter a lot.

| Technique | Old runs? | New runs? | Who sees the new result? | Safe for side effects? |
|---|---|---|---|---|
| **Parallel run** (shadow) | Yes, for real | Yes, on the side | Nobody. Results are **compared** | Only for work with no side effects |
| **Dark launch** | Yes | Yes, but hidden | Nobody, or own staff | Only if the new path's effects are invisible or can be undone |
| **Canary** | For most users | For a small group | That group, for real | Yes: it **is** the real path for them |

> **Aha!** You can parallel-run a **calculation** but not an **action**. Working out the net, tax, total and due date of an invoice is pure: the same input gives the same output, and nothing in the world changes. Issuing the invoice takes a number, posts a journal and emails a PDF. Doing that twice is a disaster. So NexusCommerce's `IInvoiceEngine` keeps `DraftAsync` (pure, safe to run twice) apart from `IssueAsync` (side effects, never done twice). **Design your interface so that the risky logic sits in a pure method.**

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

Three things make this flow safe:

- **The user always gets the old system's answer.** The comparison happens afterwards, outside the request.
- **The old system is called once, not twice.** The worker compares the new draft with the LedgerPro draft it **already has**. It never asks LedgerPro again (the war stories show what happens if it does).
- **The queue has a size limit and drops items when full.** If the new engine is slow or broken, the parallel run just loses some samples. It never slows checkout.

What did the parallel run find? In the first week, **3.1%** of drafts were different. The top three causes:

1. **Rounding.** LedgerPro rounds tax **for each line**, with halves rounded away from zero. The new engine rounded the **invoice total**, using banker's rounding (halves go to the even number). Divya checked the contracts: buyers have signed for rounding per line. The new engine changed.
2. **Due dates.** Some buyers are on "end of month plus 30 days" terms. For them, LedgerPro treats an invoice dated on the **last day** of a month as part of the **next** month. Nobody had written that down. Seema's team confirmed that buyers depend on it.
3. **EU reverse charge** (the buyer pays the tax). For three EU suppliers, LedgerPro adds a zero-rated reverse-charge tax line that the new engine had left out.

> **Aha!** Each of those differences was a **business rule that nobody had written down**. Invoicing 2.0 had found some of them over nine months by reading LedgerPro's behaviour by hand. The parallel run found them in a week, from real traffic, with numbers. A parallel run is a tool to **discover requirements**, not only a safety net.

> 🔗 **Deep dive:** To record old behaviour with characterisation tests before you change anything, see [Agentic SDLC · Ch 13 — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change). Such tests record what you **know** to ask. A parallel run finds what you **did not know** to ask. For dark launches and shadow traffic in general, see [Services · Ch 9 — Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic).

### Pattern boundaries

**When to use it**

| Architectural trigger | Why Branch by Abstraction fits |
|---|---|
| The part you replace is called **inside the same process**, from many places | It creates a seam where there is no network boundary |
| The replacement will take weeks or months | Merging to `main` often is better than a long-lived branch |
| You need to switch per customer, per cohort, or back at once | A toggle behind the interface does exactly that |
| You want to compare old and new with real traffic | The interface is the natural place for a parallel-run wrapper |

**When NOT to use it**

- **The replacement is small.** If you can swap the part in one reviewed pull request, a normal code clean-up is enough. An interface, two implementations and a toggle for a one-day change is too much.
- **The whole system is replaced at the edge.** If every caller is outside and uses HTTP, a strangler at the facade is simpler. You need no seam in the code.
- **The two implementations cannot share a useful interface.** If they only share the smallest common features, the interface will leak and both will fight it. Redesign the boundary first.
- **You will not delete the old implementation.** An interface with two permanent implementations and a permanent toggle is not a migration. It is a product variant. That may be fine, but call it that.

The last point is the one that teams forget. "When we're done, we keep the old engine, just to be safe," Rohan suggests.

"Who tests it every week?" Amit asks.

"Nobody. We don't use it any more."

"Then it doesn't make us safe. It's old code that somebody will switch on one night, and nobody knows what it does."

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **An interface shaped like the old system** | `IInvoiceEngine.SetStatCd(string)` brings the old model into every caller | Design the interface in the domain's language. Translation belongs in the ACL |
| **Toggle changes in the middle** | One engine calculates the draft, and the other issues it | Decide once for each piece of work. The draft carries its `EngineId` |
| **Toggle debt** | Old flags stay for ever. Code paths multiply | Every flag has an owner and an end date. Deleting it is part of "done" |
| **Cost of parallel run** | Double computing. Extra load on the old system if done wrong | Sample. Compare with the result you already have. Queue with a limit |
| **Noisy comparisons** | Times, generated IDs, order and rounding make every result "different" | Make both sides the same format first. Compare business fields, not whole documents |
| **Too many differences** | Thousands of differences, and nobody reads them | Group by field and kind. Fix or accept each group. Track the rate |
| **Different data** | The two engines read different copies of reference data | Both read the same tax tables and buyer terms |

> **Boundary check:** Branch by Abstraction is for replacing something **your own code calls**. When the callers are outside your code, the seam belongs at the network edge, and that is the Strangler Fig.

> **Mini-challenge:** A cohort moves to the new engine at 14:03. An order placed at 14:02 had its draft made by LedgerPro, but the saga's "issue" step runs at 14:04. Which engine should issue it, and how does the code make sure?

<details><summary>Answer</summary>

LedgerPro should issue it, because that engine made the draft the buyer was shown. The draft carries `EngineId = "ledgerpro"`. `IssueAsync` routes by the draft's engine, not by the flag's current value.

**A toggle decision must stay the same for the whole piece of work.** Suppose you read the flag again at every step, and it changes in the middle. Then one engine can calculate an invoice and the other can issue it.

</details>

### Monolith vs distributed

| | Branch by Abstraction (in-process) | Strangler Fig (at the network edge) |
|---|---|---|
| **The seam** | An interface in the code | A facade in front of the system |
| **The switch** | A feature flag read by a router class | A gateway route, weight or named value |
| **How fine** | Any data in memory | What can be seen in the request |
| **Who can be moved** | Callers inside the process: sagas, handlers, jobs | Callers outside: apps, partners, other services |
| **Parallel run** | A wrapper around the interface | Copied requests at the gateway (reads only) |
| **When it ends** | Delete the old class and the flag | Delete the route and the old deployment |

Inside one process, Branch by Abstraction is enough on its own. Across processes, the "new" implementation is often a **client for a new service**. Then the pattern quietly becomes a strangler: the interface stays in the monolith, and the logic moves out behind it.

This is NexusCommerce's path. `NativeInvoiceEngine` starts as code inside the monolith. Later it becomes a thin client for the Invoicing service on Container Apps, and no caller notices.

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
2. Register the two engines as **keyed services**, so you can ask for each by name.
3. Register a **router**. It asks the Azure App Configuration feature flag which engine a buyer uses, and writes the choice on the draft.
4. Wrap the router in a **parallel-run decorator** that puts samples of LedgerPro drafts into a queue with a size limit.
5. A **background worker** runs the new engine on each sample, compares, and logs differences to Application Insights.
6. Query the differences in KQL (the Azure query language). Fix or accept each group. Move the next cohort.

**The interface, in the domain's language.**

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

`InvoiceNumber` is a small value object that knows its series (`LP` or `NX`). So the number itself answers "who owns this invoice?"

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

**The router: one decision per piece of work.**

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

Each engine sets `EngineId` on the drafts it creates. The targeting filter hashes the user ID with the flag name. So a buyer who is in the 10% stays in it on every call and every copy.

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

**The comparer: business fields, made into the same format.**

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

Notice what the comparer does **not** compare: draft IDs, times, line order, description text. These always differ and never matter. A comparer that reports noise teaches people to ignore it.

**Connecting it all.**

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

The feature management APIs have changed between major versions (variant flags, `IVariantFeatureManager`, targeting registration). The shape above follows the method current at the time of writing. Check the Microsoft.FeatureManagement docs for your version.

**The flag in App Configuration.** The description has an owner and an exit condition, because old flags are a real problem.

```json
{
  "id": "Invoicing.NativeEngine",
  "description": "Owner: Vivek. Remove when cohort 4 has drained. Routes new invoice drafts to the native engine.",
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
            "Exclusion": { "Users": [ "buyer-mary-chain" ], "Groups": [] }
          }
        }
      }
    ]
  }
}
```

Mary's chain is clearly **left out** until cohort 4, however the percentage changes. The biggest customer is never in a random group by accident.

> 🔗 **Deep dive:** Feature flags with App Configuration, targeting and flag debt are in [Services · Ch 9 — Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). External configuration as a pattern, with its limits, is in this track's [Chapter 12](#dp-ops-security).

**Reading the differences.** With the Azure Monitor OpenTelemetry package, structured log fields arrive as custom dimensions. Check how your exporter names them. The shape is:

```text
// KQL · parallel-run differences in the last 7 days, by category
traces
| where timestamp > ago(7d)
| where message startswith "ParallelRunDiff"
| extend field = tostring(customDimensions["Field"]), kind = tostring(customDimensions["Kind"])
| summarize diffs = count(), buyers = dcount(tostring(customDimensions["BuyerId"])) by field, kind
| order by diffs desc
```

Use it with the `invoice_parallel_run.cases` counter to get a **difference rate** (cases with a difference, divided by all cases). NexusCommerce's rule to move a cohort from **Shadowed** to **Pilot**: a difference rate below 0.1% for two weeks.

Also, every remaining group of differences is fixed, or signed off by Divya (for business rules) or Seema's team (for money).

**The exact Azure parts:**

- **Azure App Configuration** with feature flags and the targeting filter. The monolith and the Invoicing service read the **same** flag, so the issuing cohort has one source of truth.
- **Application Insights** (workspace-based) through the Azure Monitor OpenTelemetry package. It gets the difference logs and counters. A workbook (report page) shows the difference rate by cohort and by group.
- The monolith on **Container Apps** (or App Service), with a managed identity (an Azure identity with no password) that can read App Configuration.

> **Try this yourself:** Do this before you turn on the new engine for anyone. Run the parallel run at 100% for **one hour** in a test environment with replayed traffic. Read every difference. The groups you see in that hour are your work list for the next sprint.

## Pattern: Anti-Corruption Layer

An **anti-corruption layer (ACL)** is a translator between another system's model and yours. It keeps strange codes and names out of your business code.

> [!IMPORTANT]
> An ACL translates and never decides. If it gets a code it doesn't know, it marks it "needs review" and doesn't fail.

### The core mechanics

An **Anti-Corruption Layer (ACL)** is a translation layer between your **bounded context** (the part of the system where your model and your words are used) and another system. That system's model is different, old or simply not yours.

The ACL turns their ideas into yours on the way in, and yours into theirs on the way out. Eric Evans named it in *Domain-Driven Design*. Microsoft's cloud pattern list also has it as its own pattern.

**An everyday example.** A border post with an **interpreter** and a **customs officer**. The interpreter turns what the visitor says into the local language. The customs officer checks what they carry and stops anything not allowed in.

Without the border post, every shop in town would need its own interpreter, and banned goods would appear in the main street.

That is exactly what happened at NexusCommerce. Twenty-three files each translated `7Z` in their own way. An unknown `7Y` walked straight in and crashed four of them.

An ACL is usually made of three classic parts. It helps to name them, because they fail in different ways.

| Part | Job | At NexusCommerce |
|---|---|---|
| **Facade** | Turn a big, difficult API into the few operations you need | LedgerPro's 40 or so SOAP operations become 6: get invoice, list for buyer, create invoice, post journal, apply payment, find by external reference |
| **Adapter** | Handle the **protocol**: transport, login, text encoding, errors, retries | SOAP over HTTP across a VPN. Windows-1252 text. Errors returned as HTTP 200 (success) with an error code in the body |
| **Translator** | Convert the **model**: codes, IDs, formats, ideas | `7Z` to `Held` with reason `TaxRecalculation`. `TRH` to a buyer ID. `DDMMYY` to `DateOnly`. Implied decimals to `decimal` |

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

**The steps in plain English:**

1. **Write your own model first**, in the shared business language. Divya's list: Draft, Issued, Held, Part-paid, Paid, Disputed, Voided. Plus one Divya did not need but engineering does: **NeedsReview**.
2. **Define the port** (interface) your domain needs, in those words (this is `IInvoiceEngine` and the ACL client behind `LedgerProInvoiceEngine`).
3. **Build the adapter**: one place that speaks SOAP, handles text encoding, finds errors hidden in successful replies, and sets time limits and retries.
4. **Build the translator as data plus code**: make a **mapping table** for codes (status, tax, customer). People who know what the codes mean check it. Add small, tested functions for formats.
5. **Handle the unknown clearly.** A code with no mapping becomes `NeedsReview` with a reason. It raises an alert and is kept out of automatic steps (no credit is released on an invoice in `NeedsReview`). Never crash. Never guess.
6. **Translate in both directions.** Domain commands become LedgerPro requests on the way out, with the same tables.
7. **Make sure the leak cannot come back**: an architecture test that fails if domain code uses anything shaped like LedgerPro.

"The translator sees every status first," says Rohan. "It could release the credit too, when an invoice is paid. That saves us a step."

Vivek shakes his head. "The interpreter at the border tells you what the visitor said. Does the interpreter also decide what you buy from them?"

"No. That's my decision."

"And releasing credit is Credit's decision."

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
  TR -.->|"unmapped code"| AI["Application Insights<br/>alert to Vivek"]
```

Here is one read going through it, step by step in time:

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

With the ACL in place, the next update brought `8Q`. Nothing crashed. Twelve invoices showed as **Needs review** in the finance queue, and an alert reached Vivek. He checked the meaning with the vendor and added one row to the mapping table. It took twenty minutes, with no deployment.

> 🔗 **Deep dive:** Bounded contexts and context maps are in this track's [Chapter 2](#dp-modular-monolith-ddd). There the ACL is one of the named relationships, next to conformist, shared kernel and open host service. The ACL while taking a service out of a monolith is introduced in [Services · Ch 2 — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern). The tolerant-reader habit (ignore what you do not need) that keeps translators strong is in [Messaging · Ch 10 — The tolerant reader](#messaging-schemas/h-the-tolerant-reader).

### Pattern boundaries

**When to use it**

| Architectural trigger | Why an ACL fits |
|---|---|
| You depend on a system whose model is different from yours (old, vendor, partner) | You translate once, at the border |
| The other system's model **changes without warning** | Only the ACL changes. The domain does not notice |
| You are moving away from it | The ACL is the steady port behind which both old and new implementations sit |
| Several of your services talk to the same outside system | One translation, owned and tested, not many quick ones |

**When NOT to use it**

- **The outside model is fine, or is a standard.** ISO currency codes, country codes, a well-designed payments API: following it costs less than translating it. For example, nobody needs a private NexusCommerce word for EUR. DDD calls this being a **conformist** (you simply accept their model), and it is a fair choice.
- **You own both sides.** If the upstream system is your own service, fix its contract (an open host service with a shared, published language). Do not build a translator around your own mistake.
- **The integration is tiny and short-lived.** A one-time import script needs no layer. It needs a test.
- **There is no domain to protect.** A simple screen that shows LedgerPro data as it is gains nothing from translation.

**Hard boundaries and trade-offs**

| Concern | Where it breaks | Mitigation |
|---|---|---|
| **The ACL becomes a second legacy** | Business rules slip into "translation". The ACL gets its own database, its own odd behaviour and its own Vivek | Translate, do not decide. Rules live in the domain. The ACL has an end date |
| **Shared by everyone** | Six consumers with different needs turn it into an enterprise service bus (one big shared middle layer) | The ACL belongs to the context that **uses** it. Others build their own, or use your domain events |
| **Details get lost** | Your model drops differences the old system had (`7Z` and `7Y` are both "Held") | Keep the raw code and reason next to the translated status, for audit |
| **Mappings go out of date** | The vendor changes meanings, and the table does not know | Unknown means review, not a crash. Patch notes become a ticket. Each mapping records who confirmed it |
| **Speed and uptime** | One more step in front of a slow system | Bulkhead and circuit breaker around the ACL. Cache reference data |
| **The two directions differ** | Writes are translated on the way out, reads on the way in, and the two tables disagree | One mapping table for both directions, with tests that go there and back |

**The ACL that becomes a second legacy.** Watch this trap most closely, because it happens slowly and with good intentions. The warning signs:

- Someone adds "if the buyer is in the EU and the status is `7Z`, also set the payment terms to 45 days" **inside the translator**.
- The ACL gets its own database with state nobody else has (more than mappings and safe-repeat records).
- Three other teams call the ACL directly, each asking for "just one more field".
- Changing a mapping needs a meeting.
- Nobody can say when the ACL will be deleted.

The cure is a short set of rules, agreed at the start: **the ACL translates and adapts. It never decides. The Invoicing context owns it. It is deleted when LedgerPro is.** Vivek put these rules at the top of the repository's README.

> **Boundary check:** An ACL protects **your model from theirs**. When it starts making business decisions, it no longer protects your model. It becomes a second, hidden copy of it.

> **Mini-challenge:** The Credit team asks to call the LedgerPro ACL directly to check whether an invoice is paid before releasing a credit hold. What do you suggest instead, and why?

<details><summary>Answer</summary>

Credit should not call the ACL at all. The ACL belongs to the Invoicing context and speaks LedgerPro's language. If Credit calls it, Credit depends on the old system and on the inside of Invoicing.

Instead, Invoicing publishes a domain event, `InvoicePaid`, in its own language, for **both** `LP-` and `NX-` invoices. Credit releases holds when it gets that event. So Credit never learns that LedgerPro exists, and does not notice when LedgerPro is switched off.

</details>

### Monolith vs distributed

| | ACL inside the monolith | ACL as its own service |
|---|---|---|
| **Shape** | A module (`Invoicing.Infrastructure.LedgerPro`) that holds the adapter and translator behind a port | A small service on Container Apps with an HTTP API in domain words |
| **Separation** | Limits checked at compile time, and architecture tests | Separate process and network. Its own release pace |
| **Protecting the old system** | Shares the monolith's threads and connections | Its own limit on copies works as a **bulkhead** (a wall): LedgerPro never gets more than N calls at once |
| **Network access** | The whole monolith needs a route to the VPN | Only the ACL needs a route to LedgerPro |
| **Vendor update days** | Redeploy the monolith to change an adapter | Redeploy only the ACL (and mapping changes need no deploy at all) |
| **Cost** | Nothing extra to run | One more service to deploy, monitor and secure |

NexusCommerce started with the ACL **inside the monolith** (a week of work: move every `7Z` behind a translator). It moved the ACL into its **own service** when both the monolith and the new Invoicing service needed it.

"Why not a service from the first day?" Amit asked. "We knew that we'd need one."

"Because it has one caller," Kiran said. "For one caller, I'd watch one more thing at night, and nobody would gain anything."

"And now?"

"Now it has two. Now it's worth it."

So the order matters. First stop the damage with a module. Then pay for a service when there is a second user.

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

> 🔗 **Deep dive:** A separate proxy that handles an old protocol for its callers is also the **Ambassador** pattern ([Chapter 8](#dp-sidecar-ambassador)). The difference: an ambassador handles **connection** (protocol, retries, TLS) and knows nothing about your model. An ACL handles **meaning**. LedgerPro's ACL service does both. That is fine while you can tell which code does which.

### Azure and C# implementation

**The plan in plain English:**

1. Keep the domain types (`InvoiceStatus`, `HoldReason`, `InvoiceSnapshot`) in the Invoicing domain. The ACL depends on them. They never depend on the ACL.
2. Store the mappings in **Azure SQL Database**: status codes, tax codes and customer codes, each with the person who confirmed it.
3. Write the **adapter** with `HttpClient` and LINQ to XML, with safe XML reading, a set text encoding and error detection.
4. Write the **translator** with a cached status map, a path for unknown codes, and small format helpers.
5. Offer a small HTTP API in domain words from a **Container App**, reachable only internally, with a limit on copies that protects LedgerPro, and secrets from **Key Vault**.
6. Add an **architecture test** and a CI check (in the build pipeline) so the leak cannot come back.

**The mapping table.** Translation as data, with a record of where it came from.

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
 ('1A', 'Draft',         'None',             N'Entered, not yet posted',                         N'Vivek, vendor ticket', 'base'),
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

The `UNIQUE` rule on `Code` ends the `TRH` and `THR` problem. Software gives out codes from the free ones, and a typing mistake can no longer send a credit note to the wrong company.

**Format helpers, with C# 14 extension members.** Each odd LedgerPro format gets **one** tested home.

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

**A customer code that can only be valid.** The C# 14 `field` keyword checks the value without a hand-written backing field.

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

**The adapter: SOAP, encoding and errors hidden in a 200.** SOAP uses `POST` for everything, even reads. So retry rules based on the HTTP method cannot tell a read from a write. The adapter uses **two named clients**: reads may retry. Writes never retry automatically (the ACL's check-then-act protects them instead).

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

**The translator: map what you know, set aside what you do not.**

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

The domain receives `Held` with reason `ClearancePending`. Credit's rule ("release the hold only when the invoice is `Paid`") is written once, in Credit's own language. It is safe for every code LedgerPro will ever invent. `RawCode` is kept in the ACL's logs and audit records, so finance can still see exactly what LedgerPro said.

**The service: a small API in domain words.**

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

The write endpoints (create invoice, post journal, apply payment) follow one rule: **check before you act**. Each command carries an external reference (`NX-000418`, or the saga's request ID). The ACL records the attempt in its own `acl.SentCommands` table.

It first calls LedgerPro's "find by external reference", and sends the write only if LedgerPro does not have it. LedgerPro never learned to handle repeats safely. The ACL does it for LedgerPro.

> 🔗 **Deep dive:** For the standard resilience handler and Polly v8 (.NET tools for retries and time limits), see [Services · Ch 5 — Step 5: Polly v8 resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). Near month end, LedgerPro can slow to 30 seconds. Then the circuit breaker and bulkhead around the ACL keep checkout alive. See this track's [Chapter 9](#dp-resilience).

**Making sure the leak cannot come back.** An architecture test, plus a simple CI check for text that looks like old codes.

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

**The Container App.** This shows the shape only. Check the API version and property names.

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

**The exact Azure parts:**

- **Container Apps** in an environment inside a virtual network, with a route over the **site-to-site VPN** to LedgerPro. Internal access only. A limit on copies as a bulkhead.
- **Azure SQL Database** for mapping tables, customer codes and the `SentCommands` safe-repeat records.
- **Key Vault** for LedgerPro's passwords, read with a managed identity.
- **Service Bus** queue for journals and payments going into LedgerPro (the ACL reads it).
- **Application Insights** for the `ledgerpro.unmapped_status` counter, with an alert to the integration on-call person.
- **Microsoft Entra ID** tokens between the monolith, the Invoicing service and the ACL.

> **Try this yourself:** Take one real LedgerPro reply. Change its `StatCd` to a code that does not exist (`9Q`), and send it through the ACL in a test. You should see `NeedsReview`, a log line, a counter going up and **no exception**. If anything throws an error, the next vendor update will find it before you do.

## How these patterns combine

"Three patterns," says Seema. "Am I paying for three projects?"

"For one," says Vikram. "It's one move, with a front door, a switch and a translator. Each of them works at a place that the other two can't reach."

Each of the three answers a different question:

| Layer | Pattern | Question it answers | Where it lives |
|---|---|---|---|
| **Route** | Strangler Fig | Which **system** handles this request? | The facade: API Management |
| **Swap** | Branch by Abstraction | Which **implementation** handles this call? | The code: `IInvoiceEngine` plus a flag |
| **Translate** | Anti-Corruption Layer | How do their **words** become ours? | The border: the ACL service |

For example, Mary's team opens a dispute on invoice `LP-77031`. The facade reads the letters `LP-` and knows the owner. The code picks the LedgerPro engine, and the ACL puts the dispute into LedgerPro's words. Mary's team sees none of this.

The three also use ideas from earlier and later chapters:

- **Hexagonal architecture** ([Chapter 1](#dp-layered-hexagonal-clean)) makes Branch by Abstraction almost free: `IInvoiceEngine` is a port, and both engines are adapters.
- **The context map** ([Chapter 2](#dp-modular-monolith-ddd)) names the relationship: Invoicing protects itself from LedgerPro with an ACL. Credit reads Invoicing's published events and never meets LedgerPro.
- **The checkout saga** ([Chapter 3](#dp-saga)) calls `IssueAsync` as one step. Its undo step (void the invoice) goes to the engine that owns the number.
- **The trick from the sharding chapter** ([Chapter 5](#dp-sharding-index-static)) comes back: put the routing key **inside the ID** (`NX-`, `LP-`), and routing needs no lookup.
- **Gateway routing** ([Chapter 7](#dp-gateway-bff)) is the facade's normal job. The strangler is just a very planned use of it.
- **Ambassador** ([Chapter 8](#dp-sidecar-ambassador)) handles LedgerPro's protocol and connection. The ACL handles its meaning.
- **Resilience** ([Chapter 9](#dp-resilience)) wraps the ACL in time limits, a circuit breaker and a bulkhead.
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

Here is how the migration methods compare, now that you have seen them all:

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

Use this checklist during a migration.

> [!CAUTION]
> Don't write to both systems directly. Send what the old system still needs through an outbox, and check it every night.

- [ ] An **empty strangler** first: facade in front, 100% to the old system, starting numbers recorded.
- [ ] Every item has **one owner** at a time, and you can see the owner in its **ID**.
- [ ] New work routes by **cohort or stable hash**. Existing work routes by **owner**. No random percentages for items with state.
- [ ] **No dual writes.** Anything the old system still needs goes through an outbox, with check-then-act at the ACL and a nightly check.
- [ ] The new system owns its **own data store**. No tables shared with the old system, ever.
- [ ] Rollback means "stop sending new work", and the new system can keep serving what it already owns.
- [ ] Gateway policies **only route**. No business logic in the facade.
- [ ] The interface uses the **domain's language**, and pure calculation is kept apart from side effects.
- [ ] A toggle decision **stays the same for one piece of work** (the draft carries its engine).
- [ ] Every flag has an **owner** and an **exit condition** in its description. The biggest customers are clearly left out until their cohort.
- [ ] Parallel runs are **sampled**, have a **size limit**, run **outside the request**, and compare with the result **you already have**.
- [ ] Differences are put in the same format and grouped, and every group is fixed or signed off by a named person.
- [ ] The ACL **translates and never decides**. The context that uses it owns it, and it has a deletion date.
- [ ] Unknown old codes become **NeedsReview**, raise an alert and are kept out of automatic steps.
- [ ] An **architecture test** and a CI check stop old types and codes from leaking back.
- [ ] A "**% strangled**" number based on business operations and open old items, reviewed monthly, with a written decision on what never moves.

## War stories

A shared table, a test that was too careful, and a famous browser. In all three, somebody had a good reason for the step that hurt.

> **Production war story:** **The strangler that shared a table.** This was early in the migration. To "save a sprint", the new engine gave out invoice numbers from LedgerPro's own invoice table. It read and updated that table directly over the VPN. It worked in testing.
>
> In production, LedgerPro has a night job that renumbers (it runs only when a financial period closes). It rewrote the table. It gave out again 41 numbers that the new engine had already used. The auditors found duplicate invoice numbers in that month's sample.
>
> **Fix:** use a separate `NX-` series owned fully by the new service, agreed in writing with the auditors. Add a rule that no new code may connect to LedgerPro's database.
>
> **Lesson:** a strangler that writes into the old system's tables is not strangling anything. It is two systems sharing one body, and the older one has tricks you have not found yet.

> **Production war story:** **The parallel run that broke month-end.** The first comparison worker did not trust the draft it was given. To be "fair", it asked LedgerPro for a **new** draft before comparing. It sampled 100% during the month-end close. That doubled the SOAP traffic to LedgerPro just when finance was posting thousands of journals. LedgerPro ran out of sessions, calls timed out, and finance closed a day late. Seema was not happy. **Fix:** the worker compares with the LedgerPro result the main path already got. Sampling dropped to 10%. The parallel run now pauses by itself in the last two business days of the month. **Lesson:** a parallel run must add load only to the **new** system. If it calls the old one twice, it is a load test you did not plan.

> **Production war story:** **The rewrite that threw away the bug fixes.** This one is a well-known public story, not a NexusCommerce one. In April 2000, Joel Spolsky wrote the essay "Things You Should Never Do, Part I". It argued that Netscape's decision to rewrite its browser from zero was a disaster for its business.
>
> His main point: old, ugly code holds years of hard-won fixes for real problems. A rewrite throws that knowledge away while competitors keep releasing. The 96 red rows of Invoicing 2.0 were exactly that knowledge.
>
> **Lesson:** the strangler, branch by abstraction and the parallel run exist for one reason. You **keep** the old system's knowledge while you replace its code, one tested slice at a time.

## Interview corner

Practise these interview questions aloud before you read the answers.

**Q: What's the difference between the Strangler Fig, Branch by Abstraction and an Anti-Corruption Layer?**
A: They work at different layers. The strangler **routes requests** between old and new systems at a facade. Branch by Abstraction **swaps implementations** behind an interface inside the code, controlled by toggles. The ACL **translates models** at the boundary, so the old system's ideas do not leak into yours. Real migrations usually use all three together. There is more at [Interview bank · Junior and mid-level](#dp-interview-junior).

**Q: You want to send 10% of invoice traffic to a new invoicing system. What's wrong with a random 10%, and what do you do instead?**
A: Invoices have state and live a long time. A random split sends the creation of an invoice to one system, and its later dispute or payment to the other, which has never seen it. Route **new** invoices by cohort or by a stable hash of the customer. Write the owner into the invoice number. Send every action on an **existing** invoice to its owner. Then rollback means "stop sending new work", not "move invoices back". There is more at [Interview bank · Senior](#dp-interview-senior).

**Q: How do you parallel-run a component that has side effects?**
A: Split it. Parallel-run only the **pure** part (the calculation that makes a draft), never the action (issuing, posting, emailing). Give the caller the old system's answer. Compare the new one outside the request, through a sampled queue with a size limit, against the result you already have. Make noisy fields match, and track the difference rate for each group until each is fixed or signed off.

**Q: How do you stop an anti-corruption layer from becoming a second legacy system?**
A: Give it written rules. It translates and adapts, and never decides. The bounded context that uses it owns it. It is deleted when the old system is. Keep mappings as reviewed data with a record of the source. Turn unknown codes into "needs review", not crashes. Do not let other contexts call it directly (publish your own domain events instead). Watch for business rules slipping into translation. There is more at [Interview bank · Principal and architect](#dp-interview-principal).

**Q: When should you stop strangling?**
A: Stop when moving what is left costs more than keeping it behind the ACL. Also, keeping it must **not** keep the whole old system alive. Measure progress by business operations and open old items, not by endpoints. Write down the "never moves" decision with a review date.

> 🔗 **Deep dive:** The Services track's version of the strangler interview question, with follow-ups, is [Services · Interview · Senior — Q22. Walk me through executing a Strangler Fig migration](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration). How to choose among all the patterns in this track is in [Chapter 13](#dp-selection-matrix).

## Key takeaways

- **All-at-once rewrites must match everything before they give anything.** The patterns in this chapter give value slice by slice. They also learn the old system's secrets on the way.
- **Route at the edge, swap in the code, translate at the border.** Strangler Fig, Branch by Abstraction and the ACL are three layers of one migration.
- **One owner per item, visible in its ID.** New work routes by cohort. Existing work routes by owner. For items, rollback only goes forwards.
- **No dual writes.** Sync what the old system still needs through an outbox, with check-then-act and a nightly check.
- **Design the interface in your language, and keep calculation pure.** This makes parallel runs safe and toggles steady.
- **A parallel run is a tool to discover requirements.** It found three unwritten business rules in a week.
- **An ACL translates. It never decides.** Unknown codes become "needs review", not errors, and an architecture test keeps the leak closed.
- **Know when to stop**, and write down the decision with its cost.

## Check your knowledge

**1. Which pattern routes requests between the old and new system at the edge?**

<details><summary>Show answer</summary>

Strangler Fig. Branch by Abstraction swaps parts inside the code, and the ACL translates at the border.

</details>

**2. Why is a parallel run useful?**

<details><summary>Show answer</summary>

It finds requirements nobody wrote down. In this chapter, it found three business rules in a week.

</details>

**3. What should an ACL do with an unknown status code?**

<details><summary>Show answer</summary>

Mark it "needs review" and carry on. It must not crash, and it must not make a business decision.

</details>

## Next steps

- [API gateway, BFF, aggregation and offloading](#dp-gateway-bff)
- [CQRS and event sourcing](#dp-cqrs-event-sourcing)

## Sources

- Martin Fowler's bliki: [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html), [BranchByAbstraction](https://martinfowler.com/bliki/BranchByAbstraction.html) and [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html).
- Microsoft Azure Architecture Center: [Strangler Fig pattern](https://learn.microsoft.com/azure/architecture/patterns/strangler-fig), [Anti-Corruption Layer pattern](https://learn.microsoft.com/azure/architecture/patterns/anti-corruption-layer), [Gateway Routing pattern](https://learn.microsoft.com/azure/architecture/patterns/gateway-routing) and the [Cloud Design Patterns catalogue](https://learn.microsoft.com/azure/architecture/patterns/).
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley), on the anti-corruption layer and context maps; Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley).
- Sam Newman, *Monolith to Microservices* (O'Reilly), on the strangler fig, branch by abstraction and parallel run.
- Paul Hammant's writing on branch by abstraction and trunk-based development: [paulhammant.com](https://paulhammant.com/).
- Joel Spolsky, "Things You Should Never Do, Part I" (2000), on [joelonsoftware.com](https://www.joelonsoftware.com/).
- Microsoft Learn: [API Management policies](https://learn.microsoft.com/azure/api-management/api-management-policies) (including `set-backend-service` and `validate-jwt`), [Azure Front Door routing](https://learn.microsoft.com/azure/frontdoor/front-door-routing-architecture), [Feature management in .NET](https://learn.microsoft.com/azure/azure-app-configuration/feature-management-dotnet-reference), [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/), [Build resilient HTTP apps](https://learn.microsoft.com/dotnet/core/resilience/http-resilience).
- [NetArchTest](https://github.com/BenMorris/NetArchTest) for architecture tests; [What's new in C# 14](https://learn.microsoft.com/dotnet/csharp/whats-new/csharp-14) for extension members and the `field` keyword.
