---
title: Chapter 13 · The architect's pattern selection matrix and anti-pattern guide
track: Design Patterns
date: 2026-12-02
summary: Year 4's architecture review board turns twelve chapters of patterns into one selection matrix, five worked compositions, a map of patterns that fight each other, and 34 anti-patterns with the fix for each.
---

## In short

Knowing forty patterns is the easy part. The architect's real job is choosing the two or three a problem actually needs, combining them so they don't fight, and spotting the ones that crept in uninvited. This chapter gives you:

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

- one side-by-side **selection matrix** for every pattern in the track and the rest of Microsoft's catalogue: problem → pattern → complexity cost → consistency model → hard boundary → Azure service;
- five **worked compositions** from NexusCommerce;
- the **pattern pairs** that amplify or fight each other;
- **34 anti-patterns**, each with its symptom, cause and fix;
- the questions an architecture review board asks, and a **complexity budget** to keep everyone honest.

## The architectural crisis

### Tuesday, 08:50: the poster with forty-one boxes

It's year 4. NexusCommerce now sells in three geographies. Trisha's hardware chain alone orders from 600 suppliers. Prerna's paint company has grown from 40 products to 900.

You've called the first formal **architecture review board** (ARB). An ARB is a small group of senior engineers who review the decisions that are expensive to undo.

Charu printed the current architecture diagram on A1 paper and taped it to the wall:

- 41 deployable services;
- 11 deployment stamps across the home region, the EU and APAC;
- 6 domain teams;
- 212 Service Bus topics and subscriptions.

Nobody can read it from more than a metre away.

Vaibhav opens the meeting. *"Four years ago I could draw our architecture on a napkin. Now I need a poster. Before anyone says it: nobody says 'rewrite'."*

### 09:05: the quarter's incident list

Charu reads out the six incidents that triggered this meeting.

1. **Release 4.12, 23:40.** The team changed the credit limit from whole units to decimals. Seven services had to deploy in lockstep. Two rolled back; five didn't. Checkout was down for 2 hours 50 minutes, and 312 of Trisha's orders sat stuck.
2. **The renamed field.** `OrderChanged` has 23 subscribers, and no one owns the list. Someone renamed `supplierRef` to `supplierId`. The supplier payout projection silently broke for two days. Prerna's payout statement showed zero. Finding every subscriber took a grep across nine repositories.
3. **The bank details that "reverted".** The supplier onboarding admin screens were built with CQRS and a read model "to match the house style". Projection lag peaked at 40 seconds. Prerna updated her bank details, saw the old ones on refresh, and entered them again. That triggered two compliance re-verifications and froze her payout for a week.
4. **The sprint-long rename.** The catalogue admin was event-sourced in year 2. It now holds 19 million events for 240,000 products. Renaming one field took a sprint of upcasters (code that converts old event versions into new ones). Rebuilding the search projection takes six hours.
5. **The ShipWise brownout.** Polly retried three times in the Orders service. Dapr's resiliency policy retried three times in the sidecar. Service Bus redelivered up to ten times. That's up to 90 attempts per shipment booking. ShipWise rate-limited NexusCommerce for an hour.
6. **The forgotten stamp.** One APAC stamp still runs .NET 8, which went out of support on 10 November. The stamp templates had drifted into four versions across 11 stamps.

Kailash adds a seventh, without being asked. *"The LedgerPro anti-corruption layer is 46,000 lines now. It has its own status-code table that nobody dares touch. We built a wall to keep LedgerPro out. Now the wall is the legacy."*

Himani has one question. *"Cloud spend is up 38% year on year. Order volume is up 12%. Which of these boxes am I paying for that we don't need?"*

Lavanya has another. *"Every time I ask for a new contract-price rule, I'm told it touches 'the pricing saga'. Pricing isn't a saga. It's a calculation."*

Ritesh speaks quietly. *"I added the third retry layer. The ticket said 'make shipment booking more reliable'."*

> **Aha!** Ritesh did exactly what the ticket asked. Nothing in the code, the dashboards or the docs showed him the two retry layers that already existed. That's an architecture failure, not a junior developer's failure. Good architecture makes the existing decisions *visible*.

### 09:40: the diagnosis

Darshan pushes back. *"Every one of these patterns solved a real problem on the day we added it."*

*"That's exactly the point,"* you say. *"Every pattern solved a problem. None of them came with a boundary written down, or a date to check whether it was still paying for itself. Patterns rarely fail because they're wrong. They fail because they're applied outside their boundary, or because they meet another pattern nobody planned for."*

Here's how the trouble crept in, one reasonable decision at a time:

```mermaid
timeline
  title How NexusCommerce's anti-patterns crept in
  section Year 1
    Month 9 : Shared Common.Domain package created
    Month 12 : OrderChanged published with no owner for its subscribers
  section Year 2
    Month 14 : Catalogue admin event-sourced
    Month 18 : CQRS declared the house style
    Month 22 : First LedgerPro anti-corruption layer
  section Year 3
    Month 27 : Dapr retries added on top of Polly
    Month 33 : Volume-tier pricing moved into a gateway policy
  section Year 4
    Month 38 : Eleven stamps on four template versions
    Month 40 : The first architecture review board
```

You write one rule on the whiteboard:

> **Every pattern pays rent.** A proposal names the problem in numbers, the pattern, its complexity cost, the consistency model users will experience, the hard boundary where it stops working, and the Azure service plus who runs it.

Those six items became the six columns of the matrix below. By lunchtime, the ARB had a list of what to keep, what to kill and what to never do again.

## The selection matrix

### How to read it

Each row starts from a **problem**, never from a pattern. If you can't find your problem in the first column, you probably don't need a new pattern.

- **Complexity cost** is the extra moving parts, code and on-call load the pattern adds. **Low** means a library or a setting. **Medium** means a new component or a convention every team must follow. **High** means new infrastructure, new failure modes and new skills. **Very high** means it changes how the whole platform behaves.
- **Consistency model** is what a *user* experiences. "Strong" means every read sees the latest write. "Eventual" means reads catch up after a delay. "n/a" means the pattern doesn't change data consistency.
- **Hard boundary** is the point where the pattern stops helping and starts hurting.
- **Azure service** is the usual home on Azure. It's not the only option.

```mermaid
mindmap
  root((Pattern families))
    Structuring the inside
      Layered
      Hexagonal and clean
      Modular monolith
      DDD building blocks
    Distributed data
      Saga and compensation
      CQRS and event sourcing
      Sharding and index table
      Materialized view
    Integration and the edge
      Strangler fig and ACL
      Gateway and BFF
      Sidecar and ambassador
    Resilience
      Timeout and retry
      Circuit breaker
      Bulkhead
    Cloud-native scale
      Claim check and valet key
      Async request-reply
      Stamps and geode
    Operations and security
      Gatekeeper
      Federated identity
      Health and configuration
```

### Structuring the inside

These patterns live inside one deployable. They're the cheapest to adopt and the cheapest to undo, so they're the right place to start.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A small team needs simple separation and fast onboarding | **Layered (n-tier)** · [Ch 1](#dp-layered-hexagonal-clean) | Low | Strong (one database transaction) | Breaks when domain rules leak into the data layer and every change touches every layer | App Service + Azure SQL Database |
| Business rules are tangled with frameworks; testing a discount needs a database | **Hexagonal (ports and adapters)** · [Ch 1](#dp-layered-hexagonal-clean) | Low–Medium: an interface and an adapter per external dependency | Strong | Pure ceremony for CRUD screens with no rules; "a port for everything" doubles the code for no gain | Any compute |
| A long-lived domain whose frameworks and vendors churn | **Clean architecture** · [Ch 1](#dp-layered-hexagonal-clean) | Medium: more projects and more mapping | Strong | Over-layering a small service; mapping fatigue between near-identical models | Any compute |
| Many developers in one codebase, fuzzy boundaries, modules reaching into each other's tables | **Modular monolith** · [Ch 2](#dp-modular-monolith-ddd) | Medium: module contracts and architecture tests | Strong inside a module; in-process events between modules | Stops working when modules need independent scaling, deployment cadence or technology | App Service or Container Apps; one Azure SQL Database with a schema per module |
| The same word means different things to different teams | **Bounded context** · [Ch 2](#dp-modular-monolith-ddd) | Medium: context maps and translation | Strong inside a context; eventual between contexts | It's a language and ownership tool; it can't fix an unclear business | Design-time; no service |
| Rules that must always hold together, such as "outstanding orders never exceed the credit limit" | **Aggregate** · [Ch 2](#dp-modular-monolith-ddd) | Low–Medium | Strong inside one aggregate and one transaction | Big aggregates cause write contention; rules across aggregates need a saga or a process | Azure SQL Database row group, or one Cosmos DB logical partition |

> **Boundary check:** structural patterns organise code. They don't make anything faster, more available or more scalable. If the problem is load, look further down the matrix.

### Distributed data and transactions

This is where most of NexusCommerce's rent was going. Read the "Consistency model" column twice.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| One business action spans several services, and there's no distributed transaction | **Saga, orchestrated** · [Ch 3](#dp-saga) | High: orchestrator, compensations, saga state | Eventual; isolation only through semantic locks such as a "held" status | Can't undo the irreversible; steps after the pivot must be retryable, not compensatable | Durable Functions (isolated worker) with the Durable Task Scheduler; Service Bus |
| The same, but few steps, one team, and no one needs the whole picture | **Saga, choreographed** · [Ch 3](#dp-saga) | Medium at first, High later | Eventual | Past four or five steps or two teams, the flow exists only in people's heads | Service Bus topics; Event Grid |
| A completed step must be undone | **Compensating transaction** · [Ch 3](#dp-saga) | Medium | Eventual; a compensation is a new business action, not a rollback | Emails, shipped pallets and settled payments can't be un-sent | Durable Functions activities |
| A database write and a message publish must both happen, or neither | **Transactional outbox and inbox** · [Ch 3](#dp-saga) | Medium: a table, a relay, an idempotent consumer | At-least-once delivery plus idempotent handling, so effectively once | No ordering across aggregates; the relay is one more thing to run and monitor | Azure SQL Database plus a relay; Cosmos DB change feed; the Dapr outbox |
| Reads and writes differ wildly in shape or volume | **CQRS** · [Ch 4](#dp-cqrs-event-sourcing) | Medium–High | Eventual between the write model and the read model | Breaks read-your-own-writes unless you design for it; pure cost for CRUD | Azure SQL Database for writes; Cosmos DB or Azure AI Search for reads |
| The history *is* the domain: audit, "what was true at 14:03?", replaying decisions | **Event sourcing** · [Ch 4](#dp-cqrs-event-sourcing) | Very high: event versioning, projections, snapshots | Strong per stream (optimistic concurrency); eventual for projections | Not for CRUD; erasure needs crypto-shredding; every query needs a projection | Cosmos DB as an event store; Marten on PostgreSQL |
| An expensive query shape is needed often | **Materialized view** · [Ch 4](#dp-cqrs-event-sourcing) | Medium | Eventual | One view per query shape; rebuilds cost time and throughput | Cosmos DB change feed plus Azure Functions |
| Data or write throughput is bigger than one node | **Sharding** · [Ch 5](#dp-sharding-index-static) | High: routing, rebalancing, cross-shard queries | Strong inside a shard; anything across shards is eventual or a saga | Cross-shard transactions; hot keys; resharding is a project | Cosmos DB partitions and hierarchical partition keys; Azure SQL elastic database tools |
| Queries by a field that isn't the partition key fan out everywhere | **Index table** · [Ch 5](#dp-sharding-index-static) | Medium | Eventual when maintained asynchronously | Another copy to keep in sync; write amplification | A second Cosmos DB container fed by the change feed |
| Images and PDFs are served by the app servers | **Static content hosting** · [Ch 5](#dp-sharding-index-static) | Low | Eventual (cache lifetime) | Private or per-buyer files need a valet key or auth, not a public URL | Blob Storage static website + Azure Front Door |

> 🔗 **Deep dive:** The outbox mechanics are already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write), and shard-key choice in [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). This chapter only places them in the matrix.

### Integration, decomposition and the edge

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A legacy system must be replaced without a big-bang rewrite | **Strangler fig** · [Ch 6](#dp-strangler-acl) | High over time: two systems run side by side | Two sources of truth during migration; reconcile them | Needs a routing seam; the "eternal strangler" never finishes | Azure API Management or Azure Front Door routing |
| A component inside a codebase must be swapped while the team keeps shipping | **Branch by abstraction** · [Ch 6](#dp-strangler-acl) | Low–Medium | Strong (in-process) | Needs an abstraction seam in code; doesn't cross process boundaries | Feature flags in App Configuration |
| A foreign model (status "7Z", three-letter customer codes) leaks into new code | **Anti-corruption layer** · [Ch 6](#dp-strangler-acl) | Medium | Adds staleness if the translation is asynchronous | Becomes the new legacy the moment it holds business rules | Container Apps or Azure Functions; Service Bus |
| One public entry point must reach many services | **Gateway routing** · [Ch 7](#dp-gateway-bff) | Low–Medium | n/a | A gateway with business logic is a god service | Azure API Management; Azure Front Door |
| A mobile screen makes 11 calls over 4G | **Gateway aggregation** · [Ch 7](#dp-gateway-bff) | Medium | Mixed; partial responses are possible | Aggregation logic grows and couples the gateway to screens | Azure API Management `send-request`, or a BFF |
| TLS, JWT checks and certificates are duplicated in every service | **Gateway offloading** · [Ch 7](#dp-gateway-bff) | Low | n/a | Offload authentication, not authorisation that needs domain data | Azure API Management; Azure Front Door; Application Gateway |
| Different clients need different data shapes | **Backends for Frontends (BFF)** · [Ch 7](#dp-gateway-bff) | Medium: one per client experience | Read aggregation, usually eventual | A BFF per screen, or one BFF for every client, defeats the point | Container Apps or App Service, behind Azure API Management |
| Retries, mTLS and secrets are reimplemented in C#, Node and Python | **Sidecar** · [Ch 8](#dp-sidecar-ambassador) | Medium: a second container per replica | n/a | An extra hop and lifecycle coupling; tiny services pay a big tax | Dapr on Container Apps; AKS |
| A legacy client needs modern connectivity (TLS, retries, routing) it can't do itself | **Ambassador** · [Ch 8](#dp-sidecar-ambassador) | Low–Medium | n/a | A shared ambassador becomes a single point of failure | A sidecar container on Container Apps or AKS |
| Forty tiny containers sit idle and cost money | **Compute resource consolidation** · [Ch 8](#dp-sidecar-ambassador) | Low | n/a | Shared fate and noisy neighbours; you lose the bulkhead you had | Container Apps environments; App Service plans |

> 🔗 **Deep dive:** Gateway and BFF basics are already covered in detail in [Services · Ch 7 · Gateways, APIs and discovery — What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do), and strangler basics in [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

### Resilience

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A request hangs and holds a thread | **Timeout** · [Ch 9](#dp-resilience) | Low | n/a | Timeouts must shrink as you go down the call chain, or the caller gives up first | Polly v8 timeout strategy; `HttpClient` |
| Transient faults: a blip, a failover, a 503 | **Retry with backoff and jitter** · [Ch 9](#dp-resilience) | Low alone; High when layered | n/a, but needs idempotency | Retries multiply across layers; never retry a non-idempotent call without a key | Polly v8 via `Microsoft.Extensions.Http.Resilience`; Azure SDK retries |
| A dependency is failing or slow, and calls keep piling on | **Circuit breaker** · [Ch 9](#dp-resilience) | Medium | n/a | Without a fallback it only fails faster; tune it per dependency | Polly v8 circuit breaker; Dapr resiliency policies |
| One slow dependency eats every thread and connection | **Bulkhead** · [Ch 9](#dp-resilience) | Medium | n/a | Too many small compartments waste capacity | Polly concurrency limiter; separate Container Apps or consumer pools |

> 🔗 **Deep dive:** Retry basics and why they cause outages are already covered in detail in [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Cloud-native scale

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A payload is too big for the broker | **Claim check** · [Ch 10](#dp-claim-check-async) | Low–Medium | Eventual; the blob and the message must agree | Orphaned blobs; the blob's lifetime must outlive the message and its dead-letter copy | Blob Storage + Service Bus or Event Grid |
| Work takes minutes, but HTTP clients time out in seconds | **Asynchronous request-reply** · [Ch 10](#dp-claim-check-async) | Medium | Eventual; the client polls a status URL | Clients must poll or accept a callback; you need a status store | Durable Functions HTTP API (202 plus a status URL) |
| Big uploads and downloads flow through the API servers | **Valet key** · [Ch 10](#dp-claim-check-async) | Low | n/a | Leaked tokens; scope and expiry must be tight; you can't inspect content in flight | Blob Storage user delegation SAS |
| Users worldwide need low latency from any region | **Geode** · [Ch 11](#dp-geode-stamps) | Very high | Eventual across regions, with conflict handling | Concurrent writes conflict; money needs a single writer | Cosmos DB multi-region writes + Azure Front Door |
| You need scale units, tenant isolation and a small blast radius | **Deployment stamps** · [Ch 11](#dp-geode-stamps) | High: you now run a fleet | Strong inside a stamp; eventual across stamps | Stamp sprawl; shared global services undo the isolation | Bicep templates; Azure Front Door; per-stamp Container Apps, Cosmos DB and Service Bus |
| A region outage must not stop writes | **Multi-region active-active** · [Ch 11](#dp-geode-stamps) | Very high | Eventual or conflict-resolved; Cosmos DB's Strong level isn't available with multi-region writes | Conflicts on money and stock; cost doubles or more | Cosmos DB multi-region writes; Azure Front Door |

> 🔗 **Deep dive:** Multi-region data shapes and conflict handling are already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree).

### Operations and security

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| The public API is directly exposed to the services behind it | **Gatekeeper** · [Ch 12](#dp-ops-security) | Low–Medium | n/a | A gatekeeper that can be bypassed is theatre; it's also one more hop to keep available | Azure Front Door WAF + Azure API Management + Private Link |
| Buyers' staff want to sign in with their own corporate identities | **Federated identity** · [Ch 12](#dp-ops-security) | Medium | n/a | Authentication moves out; authorisation stays yours; an identity provider outage is a sign-in outage | Microsoft Entra ID; Entra External ID |
| The load balancer can't tell whether an instance is healthy | **Health endpoint monitoring** · [Ch 12](#dp-ops-security) | Low | n/a | Deep checks that call dependencies cause cascading restarts; separate liveness from readiness | ASP.NET Core health checks; Front Door and Container Apps probes |
| Settings and secrets are scattered across files and pipelines | **External configuration store** · [Ch 12](#dp-ops-security) | Low–Medium | Eventual (refresh interval) | The store becomes a dependency at startup; flags rot without owners | App Configuration with Key Vault references |
| A client or tenant sends more than the service can handle | **Throttling** · [Ch 12](#dp-ops-security) | Low–Medium | Approximate counters | Per-instance limits aren't global limits; always return 429 with `Retry-After` | Azure API Management `rate-limit-by-key`; ASP.NET Core rate limiting |
| Uploaded files may carry malware | **Quarantine** · [Ch 12](#dp-ops-security) | Medium | Eventual: scan, then release | Scan latency, false positives, and a release step that must not be skipped | Defender for Storage malware scanning + Event Grid (check the current feature names) |

### The rest of Microsoft's catalogue, briefly

The track doesn't give these their own chapters because they're either covered in depth elsewhere on this site or they're small, well-understood building blocks. They still belong in the matrix, because the ARB will see them in proposals.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| Read-heavy data that changes rarely | **Cache-Aside** | Low | Eventual (time to live) | Stampedes on expiry; stale reads after writes; never for reads that must be strong | Azure Managed Redis; .NET `HybridCache` |
| One queue needs more throughput | **Competing Consumers** | Low | At-least-once; global order is lost | Ordering needs sessions or partitions; a poison message is retried forever unless you dead-letter it | Service Bus queues + KEDA scale rules |
| A job is a chain of independent processing steps | **Pipes and Filters** | Medium | Eventual | Long chains are hard to trace; every step needs a contract | Azure Functions; Service Bus; Durable Functions |
| Some messages are more urgent than others | **Priority Queue** | Low–Medium | n/a | Low-priority work can starve | Separate Service Bus queues, or subscriptions with filters |
| A spike would overwhelm a fragile backend | **Queue-Based Load Leveling** | Low | Eventual | Useless when the caller needs the answer now; watch queue age | Service Bus + KEDA |
| One event must reach many independent consumers | **Publisher/Subscriber** | Low–Medium | Eventual | Unowned subscriber lists turn into event spaghetti | Service Bus topics; Event Grid |
| Exactly one instance must coordinate a job | **Leader Election** | Medium | Strong for the lease holder | Split brain without fencing tokens | Blob Storage lease; Durable entities |
| Distributed steps need scheduling, monitoring and recovery | **Scheduler Agent Supervisor** | High | Eventual | Mostly replaced by a workflow engine today; don't hand-roll it | Durable Functions; Durable Task Scheduler |
| Messages for one entity must be in order, but entities can run in parallel | **Sequential Convoy** | Medium | Ordered per key | A hot key blocks its whole session | Service Bus sessions |
| Two messaging systems must exchange messages | **Messaging Bridge** | Medium | At-least-once across the bridge | Semantics differ between brokers; duplicates and lost headers | Azure Functions or Logic Apps between brokers |
| Your own calls must stay under a downstream's limit | **Rate Limiting** (client side) | Low–Medium | n/a | Many instances need a shared budget, not one limiter each | Polly rate limiter; a token bucket in Azure Managed Redis |

> 🔗 **Deep dive:** Cache-aside and its failure modes are already covered in detail in [System Design · Ch 6 · Distributed caching — 6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). Load levelling and sessions are in [Messaging · Ch 1 · Why messaging? — Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) and [Messaging · Ch 4 · Azure Service Bus — 6. Sessions: ordered sagas with built-in state](#messaging-service-bus/h-6-sessions-ordered-sagas-with-built-in-state). Token buckets are in [System Design · Ch 8 · Rate limiting and fault tolerance — Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket), and leader election with fencing in [System Design · Ch 9 · IDs, locks, consensus and clocks — Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

> **Watch out!** Microsoft's catalogue names **Throttling** and **Rate Limiting** as two separate patterns, and people mix them up. Throttling is the *server* protecting itself from callers. Rate limiting is the *client* keeping its own calls under someone else's limit. NexusCommerce needs both: APIM throttles buyers, and the ShipWise client rate-limits itself.

### Choosing in five questions

The matrix is a lookup table. In a review, you usually walk a shorter path. Start from the symptom and ask these questions in order:

```mermaid
flowchart TB
  Q1{"Is the pain inside<br/>one deployable?"} -->|"yes"| S1["Hexagonal, modular monolith,<br/>aggregates. Stop here if it works."]
  Q1 -->|"no"| Q2{"Is it a business action<br/>across services?"}
  Q2 -->|"yes"| S2["Outbox plus saga.<br/>Orchestrate if several teams."]
  Q2 -->|"no"| Q3{"Is it read shape<br/>or read volume?"}
  Q3 -->|"yes"| S3["Cache-aside first, then<br/>materialized view or index table,<br/>then CQRS"]
  Q3 -->|"no"| Q4{"Is it a slow or<br/>failing dependency?"}
  Q4 -->|"yes"| S4["Timeout, breaker with fallback,<br/>bulkhead, one retry layer"]
  Q4 -->|"no"| Q5{"Is it scale, region<br/>or tenant isolation?"}
  Q5 -->|"yes"| S5["Sharding, then stamps.<br/>Geode only for read-mostly data."]
  Q5 -->|"no"| S6["Edge and operations:<br/>gatekeeper, BFF, configuration"]
```

> **Aha!** Notice the order inside each answer: the cheapest pattern comes first. "Cache-aside first, then materialized view, then CQRS" is a ladder. You climb a rung only when measurements say the rung below isn't enough.

> **Mini-challenge:** Lavanya wants buyers to see "price valid until" on every catalogue line, recalculated whenever a contract changes. Reads outnumber contract changes by roughly 50,000 to 1. Which rung of the read ladder do you start on, and what's the hard boundary?

<details><summary>Answer</summary>

Start with **cache-aside** on the calculated price per buyer and product, invalidated by a `ContractChanged` event. It's the cheapest rung, and a 50,000:1 read ratio is exactly what caches are for. The hard boundary is the moment of checkout: the price a buyer *pays* must be recalculated from the write side (or checked against the contract version), never taken from the cache. Climb to a materialized view only if cache misses after contract changes start hurting latency.

</details>

## How real architectures combine patterns

Real systems never use one pattern. They use a handful, each guarding a different **seam**. A seam is a place where you can change behaviour without editing everything around it: the network edge, a code interface, a data model, a message, a point in time.

The art is giving each pattern **one job at one seam**, then checking where the jobs touch. Here are five compositions the ARB approved, with the reasoning behind each.

### Composition 1: Hexagonal + Outbox + Saga orchestration + Claim check

**The problem.** Trisha's chain places quarterly "planogram" orders: 4,000 lines across 600 stores, plus a **PO pack**. The pack holds a signed purchase-order PDF, store-layout drawings and a per-store allocation spreadsheet. Packs run from 20 MB to 140 MB. Checkout must hold credit, reserve stock and authorise payment through PayRail. Then suppliers each receive their own pages of the pack.

The first attempt base64-encoded the pack into the `OrderPlaced` message. Service Bus rejected it: the Standard tier caps messages at 256 KB, and even Premium's large-message support has a ceiling and slows every consumer (check the current limits). The second attempt stored the bytes in the outbox table. The SQL transaction log grew by 9 GB in a morning.

**The composition.** Each pattern takes one seam:

| Pattern | Seam it guards | Job |
|---|---|---|
| **Hexagonal** | Code | The domain core decides "bulk orders over 500 lines need a signed PO". It talks to an `IDocumentStore` port that returns a `DocumentRef`, never bytes. |
| **Claim check** | Message size | The bytes live in Blob Storage. Messages carry only a reference, a SHA-256 hash and a size. |
| **Transactional outbox** | Database plus broker | The order row and the `OrderPlaced` message commit in one transaction. |
| **Saga orchestration** | Time and teams | One orchestrator owned by the Orders team drives Credit, Inventory and Payments, with compensations. |

```mermaid
flowchart LR
  subgraph client["Buyer app"]
    UP["Upload PO pack<br/>with a valet key"]
    POST["Place order<br/>with the blob reference"]
  end
  subgraph hex["Orders service, hexagonal"]
    CORE["Domain core<br/>PlaceBulkOrder"]
    PORTS["Ports: repository,<br/>document store, outbox"]
  end
  BLOB["Blob Storage<br/>po-packs container"]
  SQL["Azure SQL Database<br/>orders plus outbox"]
  SB["Service Bus<br/>orders topic"]
  ORCH["Durable Functions<br/>checkout orchestrator"]
  CR["Credit"]
  INV["Inventory"]
  PAY["Payments to PayRail"]
  UP --> BLOB
  POST --> CORE
  CORE --> PORTS
  PORTS -->|"one transaction"| SQL
  PORTS -.->|"verify hash and size"| BLOB
  SQL -->|"relay publishes<br/>claim token only"| SB
  SB --> ORCH
  ORCH --> CR
  ORCH --> INV
  ORCH --> PAY
```

Here's the flow in time order:

```mermaid
sequenceDiagram
  autonumber
  participant B as Buyer app
  participant API as Orders API
  participant BL as Blob Storage
  participant DB as Orders DB
  participant R as Outbox relay
  participant SB as Service Bus
  participant O as Checkout orchestrator
  B->>API: Request an upload slot
  API-->>B: User delegation SAS, write-only, 15 minutes
  B->>BL: Upload the 140 MB PO pack
  B->>API: Place order with blob name and SHA-256
  API->>BL: Check size, hash and scan status
  API->>DB: Insert order and outbox row in one transaction
  API-->>B: 202 Accepted with a status URL
  R->>DB: Read unsent outbox rows
  R->>SB: Publish OrderPlaced with the claim token
  SB->>O: Start the checkout saga
  O->>O: Hold credit, reserve stock, authorise PayRail
  O->>BL: Supplier step reads only its own pages
```

**Where the patterns touch, and what the ARB insisted on:**

1. **The blob is written before the transaction.** If the order transaction fails, the blob is an orphan. Upload into a `staging/` path with a blob index tag `state=pending`. A lifecycle rule deletes pending blobs after 48 hours. The saga's first step flips the tag to `committed`.
2. **The orchestrator needs its own claim check.** Durable Functions stores every orchestrator input and output in its history. Pass the 120-byte `DocumentRef`, never the document. Otherwise each replay drags the pack back through storage.
3. **Compensation never deletes the PO pack.** If PayRail declines, the saga releases stock and credit. The signed PO stays, under an immutability policy, because Himani's auditors need it for seven years.
4. **Idempotency at every step.** Each activity uses `orderId:step` as its idempotency key. The PayRail call carries PayRail's own idempotency key, because authorisation is the **pivot**: the step after which the saga only goes forward.
5. **The claim token is not a SAS.** Internal consumers read with a managed identity scoped to the container. Suppliers get a short read-only SAS, minted on demand for their pages only (the valet key).
6. **Quarantine gates the supplier step.** The orchestrator waits for a "scan clean" external event from Defender for Storage via Event Grid, with a 30-minute timer. A malware verdict ends the saga with compensations.
7. **The claim check is conditional.** Ninety-five per cent of orders have no pack. Below 64 KB of attachments, the data travels inline. You don't pay for a pattern on the requests that don't need it.

> **Boundary check:** if the saga never needs the document's contents, keep the document out of the saga entirely. Attach it to the order record asynchronously, and let only the supplier-notification step read it.

> 🔗 **Deep dive:** The claim check on Service Bus is already covered in detail in [Messaging · Ch 4 · Azure Service Bus — 9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check), and direct-to-blob uploads with a user delegation SAS in [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c).

### Composition 2: Strangler fig + Anti-corruption layer + Branch by abstraction

**The problem.** Invoicing still depends on LedgerPro, the 15-year-old ERP. A rewrite was abandoned after nine months. The ACL has grown to 46,000 lines. The goal is to move invoicing off LedgerPro, one capability at a time, without a weekend cut-over.

**Why three patterns and not one.** They work at three different levels, and each covers a gap the others leave:

- **Strangler fig** moves **traffic**: APIM routes each capability, for each supplier cohort, to the old or the new path.
- **Branch by abstraction** moves **code paths** inside the invoicing module: one `IInvoiceLedger` interface, two implementations, and a flag that picks between them.
- **Anti-corruption layer** protects the **model**: it translates "7Z" and three-letter customer codes into NexusCommerce's language. It holds no business rules.

```mermaid
flowchart TB
  APIM["Azure API Management<br/>routes by capability and cohort"]
  subgraph inv["Invoicing module"]
    PORT["IInvoiceLedger port"]
    FLAG["App Configuration<br/>flag per supplier cohort"]
    OLD["LedgerPro adapter"]
    NEW["NexusLedger adapter"]
  end
  ACL["Anti-corruption layer<br/>translation only"]
  LP["LedgerPro<br/>SOAP and nightly batch"]
  NL["New ledger service<br/>on Azure SQL Database"]
  REC["Nightly reconciliation<br/>totals per supplier"]
  APIM --> PORT
  FLAG -.-> PORT
  PORT --> OLD
  PORT --> NEW
  OLD --> ACL
  ACL --> LP
  NEW --> NL
  REC -.-> LP
  REC -.-> NL
```

Kailash's ACL got two hard rules from the ARB. First, **translation only**: if a change needs an `if` about business meaning, the rule moves into the domain. Second, **a death date**: every mapping table carries the capability it serves, so when that capability moves, the mapping is deleted. The ACL should *shrink* every quarter. If it grows, the strangler has stalled.

```mermaid
gantt
  title LedgerPro strangling plan, capability by capability
  dateFormat YYYY-MM-DD
  axisFormat M%m
  section Seams
  ACL v2 translation only :a1, 2026-01-01, 45d
  IInvoiceLedger abstraction :a2, 2026-01-01, 30d
  section Credit notes
  Shadow run and reconcile :b1, after a2, 45d
  Cut over by supplier cohort :b2, after b1, 30d
  section Invoices
  Shadow run over two month-ends :c1, after b2, 60d
  Cut over by supplier cohort :c2, after c1, 45d
  section Retire
  Shrink ACL to read-only history :d1, after c2, 30d
  Delete LedgerPro adapter and flag :d2, after d1, 15d
```

Each cut-over has an exit criterion Himani signed: the reconciliation diff stays below 0.01% of invoice value across **two month-ends**. Month-end is when LedgerPro's batch quirks show up.

> **Watch out!** Branch by abstraction without a flag-removal date is just two code paths forever. The last bar on the chart, "Delete LedgerPro adapter and flag", is the one teams skip. Put it in the plan on day one.

> 🔗 **Deep dive:** Comprehending and pinning down legacy behaviour before changing it is already covered in detail in [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

### Composition 3: CQRS + Index table + Materialized view + Cache-aside

**The problem.** Orders live in Cosmos DB, partitioned by buyer. That's perfect for buyers and terrible for suppliers. "All orders for Prerna" fans out across every partition. At 09:00, 500 suppliers open their dashboards at once and the RU bill spikes.

**The composition.** CQRS is the umbrella decision: supplier analytics gets its own read models, and the write side never serves analytics. The other three patterns each answer one query shape:

| Query | Pattern | Store |
|---|---|---|
| "List my orders, newest first" | **Index table** keyed by supplier | Cosmos DB `supplier-orders`, partitioned by supplier |
| "Daily sales by product, last 90 days" | **Materialized view**, pre-aggregated | Cosmos DB `supplier-daily-sales` |
| The six dashboard tiles everyone opens at 09:00 | **Cache-aside**, 60-second lifetime | Azure Managed Redis |

```mermaid
flowchart LR
  subgraph write["Write side"]
    CMD["Order commands"]
    ORD["Cosmos DB orders<br/>partitioned by buyer"]
  end
  CF1["Change feed processor 1<br/>index updater"]
  CF2["Change feed processor 2<br/>sales aggregator"]
  subgraph read["Read side"]
    IDX["Cosmos DB supplier-orders<br/>index table"]
    MV["Cosmos DB supplier-daily-sales<br/>materialized view"]
    CACHE["Azure Managed Redis<br/>dashboard tiles"]
  end
  BFF["Supplier portal BFF"]
  CMD --> ORD
  ORD --> CF1
  ORD --> CF2
  CF1 --> IDX
  CF2 --> MV
  BFF --> CACHE
  CACHE -.->|"on a miss"| MV
  BFF --> IDX
```

**Where they touch: staleness adds up.** Every layer adds delay, and the delays stack. Nakul measured each one:

| Layer | Typical delay | Worst case allowed |
|---|---|---|
| Change feed to processor | 1–2 s | 15 s |
| Aggregation into the view | under 1 s | 15 s |
| Cache lifetime | 0–60 s | 60 s |
| **Total, shown to suppliers** | **a few seconds to a minute** | **90 s** |

So the dashboard shows "Data as of 14:02". And the ARB wrote the boundary into the ADR: **credit, stock and payment decisions never read from these views.**

Three more decisions came out of the review:

- **Two processors, not one.** Each change feed processor has its own lease container. A slow aggregator can't delay the index, and each can be rebuilt alone.
- **Soft deletes.** The change feed's default mode doesn't deliver deletes, so cancelled orders are marked `cancelled` and expire later with a time-to-live. Otherwise the views would keep counting them.
- **Rebuildable by design.** Every view can be rebuilt from the start of the change feed, so a bug in the aggregator is fixed by redeploying and replaying, not by hand-editing data.

> 🔗 **Deep dive:** CQRS basics are already covered in detail in [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply), and keeping a cache in step with its source in [System Design · Ch 6 · Distributed caching — 12. Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database).

### Composition 4: Gatekeeper + Gateway offloading + BFF + Federated identity

**The problem.** A large retailer's security team audited the edge before signing. They found services reachable directly, JWTs validated three different ways, two expired certificates, and buyer staff sharing NexusCommerce passwords because they couldn't use their corporate sign-in.

**The composition.** Each layer does one thing, and nothing downstream assumes the layer above did its job.

```mermaid
flowchart LR
  USER["Buyer staff"]
  IDP["Buyer's corporate<br/>identity provider"]
  ENTRA["Microsoft Entra ID<br/>federation and tokens"]
  AFD["Azure Front Door<br/>WAF and DDoS"]
  APIM["Azure API Management<br/>gatekeeper and offloading"]
  subgraph bffs["BFFs, private network"]
    MB["Buyer mobile BFF"]
    SP["Supplier portal BFF"]
  end
  subgraph svc["Domain services, private network"]
    ORD["Orders"]
    PRC["Pricing"]
    CAT["Catalogue"]
  end
  USER -->|"sign in"| IDP
  IDP -->|"federated"| ENTRA
  USER -->|"API call with token"| AFD
  AFD -->|"Private Link"| APIM
  APIM --> MB
  APIM --> SP
  MB --> ORD
  MB --> PRC
  SP --> CAT
```

| Layer | Pattern | Its one job | What it must not do |
|---|---|---|---|
| Azure Front Door | Gatekeeper, outer ring | WAF, DDoS protection, TLS, global routing | Hold business routes or secrets |
| Azure API Management | Gatekeeper + offloading + throttling | `validate-jwt`, `rate-limit-by-key` per buyer tenant, size limits, header stripping | Calculate prices or check credit |
| Microsoft Entra ID | Federated identity | Trust the buyer's identity provider and issue NexusCommerce tokens with app roles | Decide what a user may do with an order |
| BFFs | Backends for Frontends | Shape and aggregate data for one client | Own business rules or call databases directly |
| Domain services | Zero trust | Re-check the token's audience and roles; apply domain authorisation | Trust a request because it came from inside |

**Where they touch.** Gateway offloading tempts teams to skip token checks in services. Zero trust says no: services still validate tokens, and with cached signing keys it costs microseconds. Second, there must be **one aggregator per client**. The buyer app aggregates in its BFF, so APIM doesn't also aggregate with `send-request`. Third, the gatekeeper must be impossible to bypass. The Container Apps environment is internal, origins sit behind Private Link, and APIM checks Front Door's `X-Azure-FDID` header.

> **Boundary check:** the gateway answers "is this a valid NexusCommerce token, and is this tenant under its limit?" Only the Orders service can answer "may this person at Trisha's chain approve an order above their branch limit?", because that needs domain data.

> 🔗 **Deep dive:** Zero-trust principles are already covered in detail in [Services · Ch 10 · Security, secrets and governance — Zero trust in three principles](#services-security/h-zero-trust-in-three-principles).

### Composition 5: Deployment stamps + Sharding + a read-only geode

**The problem.** Year 4's expansion into the EU and APAC. Trisha's promotion slowed every buyer. A regional outage took everyone down.

**The composition.** Tenants are **sharded across stamps**: each buyer has a home stamp, recorded in a small global stamp directory. Inside a stamp, Cosmos DB partitions by buyer with hierarchical keys. The catalogue, which is read-mostly and has no personal data, is replicated **geode-style** into every stamp as a read-only copy. Writes to orders, credit and payments never leave the home stamp.

```mermaid
flowchart TB
  AFD["Azure Front Door"]
  DIR["Stamp directory<br/>buyer to home stamp"]
  subgraph eu1["EU stamp 1"]
    EUA["Container Apps"]
    EUC["Cosmos DB<br/>orders and credit"]
  end
  subgraph ap1["APAC stamp 1"]
    APA["Container Apps"]
    APC["Cosmos DB<br/>orders and credit"]
  end
  CATG["Catalogue publisher<br/>global, write once"]
  AFD -->|"lookup, cached"| DIR
  AFD --> EUA
  AFD --> APA
  EUA --> EUC
  APA --> APC
  CATG -.->|"replicate read-only"| EUC
  CATG -.->|"replicate read-only"| APC
```

The rule that holds it together is **static stability**: a stamp keeps serving its buyers even if every global component is down. The edge caches the directory, buyer tokens carry a home-stamp claim so most requests need no lookup at all, and each stamp holds its own catalogue copy. The global layer is a control plane (deployments, routing, publishing), not a request path.

> 🔗 **Deep dive:** Data residency across geographies is already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty).

### The composition rules

Across all five, the same rules held:

1. **One pattern, one seam, one job.** If two patterns do the same job (two retry layers, two aggregators), delete one.
2. **Staleness adds up.** Sum it across layers, show it to users, and keep decisions that need strong reads off the stale path.
3. **Name the weakest link.** Every composition has one: the relay, the directory, the orchestrator's store. Monitor it like a product.
4. **Name the exit.** For each pattern, write down what would make you remove it.

## Pattern interactions and conflicts

Patterns don't just add up. Some pairs **amplify** each other: together they're stronger than apart. Others **fight**: each is fine alone, and together they cause incidents. Most of the ARB's incident list came from the second kind.

```mermaid
flowchart LR
  RT["Retry"] -.->|"multiplies load in"| SG["Saga"]
  OB["Outbox"] -->|"makes reliable"| SG
  CC["Claim check"] -->|"keeps small"| OB
  CB["Circuit breaker"] -->|"tames"| RT
  CQ["CQRS"] -.->|"breaks"| RYW["Read your own writes"]
  CA["Cache-aside"] -.->|"adds staleness to"| CQ
  ST["Deployment stamps"] -.->|"undermined by"| GS["Global services"]
  BH["Bulkhead"] -.->|"undone by"| CRC["Compute consolidation"]
  AR["Async request-reply"] -->|"removes timeouts at"| GW["Gateway"]
```

Solid arrows amplify. Dashed arrows fight.

| Pair | Effect | Why | What to do |
|---|---|---|---|
| Retry + saga | Fights | Infrastructure retries re-run saga steps; a non-idempotent step runs twice | Idempotency key per step; the orchestrator owns retries for its activities |
| Retry + circuit breaker | Amplifies, if ordered right | The breaker stops retries hammering a dead dependency | Put retry *outside* the breaker, so an open breaker ends the retries quickly |
| Retry + timeout | Fights, if timeouts are inverted | Inner retries outlive the caller's timeout; work continues after the caller gave up | Propagate a deadline; each layer's budget fits inside its caller's |
| CQRS + read-your-own-writes | Fights | The user writes, then reads a stale projection | See the techniques below |
| CQRS + cache-aside | Fights mildly | Two sources of staleness stack | Sum the budget; show "as of" times |
| Outbox + saga | Amplifies | The saga's events can't be lost or invented | Use both whenever a step writes data and publishes |
| Claim check + dead-letter queue | Fights | A message replayed after 14 days points at a blob deleted after 7 | Blob lifetime ≥ message lifetime + dead-letter retention + replay window |
| Event sourcing + erasure requests | Fights | Events are immutable, but personal data must be erasable | Keep personal data out of events, or crypto-shred per-subject keys |
| Stamps + global services | Fights | A shared global service re-couples every stamp's fate | Static stability; replicate global data *into* stamps |
| Bulkhead + compute consolidation | Fights | Consolidation puts the compartments back in one hull | Consolidate only workloads that can fail together |
| Competing consumers + sequential convoy | Fights | Parallel consumers break per-entity order | Sessions keyed by entity: parallel across keys, ordered within one |
| Async request-reply + gateway | Amplifies | Long work no longer hits the gateway's timeout | Return 202 plus a status URL; poll through the gateway |
| Strangler fig + saga | Tricky | A saga step may run in the old system for some cohorts | Make the ACL a well-behaved saga participant: idempotent, with compensation |
| Sidecar + scale to zero | Fights | Every cold start pays for the sidecar too | Keep a warm minimum for latency-sensitive apps |

### Deep look 1: retries and sagas

The ShipWise brownout is the textbook case. Three layers each believed they were the only retry:

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant H as Orders handler
  participant P as Polly pipeline
  participant D as Dapr sidecar
  participant S as ShipWise
  SB->>H: Delivery 1 of 10
  H->>P: Book shipment
  P->>D: Attempt 1 of 3
  D->>S: Try 1 of 3
  S-->>D: Timeout
  D->>S: Tries 2 and 3
  S-->>D: Timeout
  D-->>P: Failed after 3 tries
  P->>D: Attempts 2 and 3, three tries each
  D-->>P: Failed
  P-->>H: Failed after 9 calls
  H-->>SB: Abandon, redeliver now
  Note over SB,S: 10 deliveries x 3 x 3 = up to 90 calls for one booking
```

The fix was a rule, not a library: **one retry layer per hop, owned by the code that knows whether the call is idempotent.**

| Layer | Before | After |
|---|---|---|
| Dapr resiliency policy for ShipWise | 3 retries | 0: removed for this call |
| Polly pipeline in the handler | 3 retries, no jitter | 2 retries with jitter, inside a breaker |
| Service Bus delivery | 10, immediate | 5, then dead-letter; when the breaker is open, the handler reschedules the message with backoff instead of abandoning it |
| Whole fleet | No limit | Retry budget: retries may add at most 10% to ShipWise traffic over a rolling minute |
| **Worst case per booking** | **90 calls** | **15 calls**, and far fewer while the breaker is open |

> 🔗 **Deep dive:** The multiplication is already covered in detail in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does).

### Deep look 2: CQRS and read-your-own-writes

Prerna's bank details "reverted" because she read her own write from a projection that was 40 seconds behind. Here are the techniques, cheapest first:

| Technique | How it works | Where NexusCommerce uses it |
|---|---|---|
| **Return the result** | The command's response carries the new state; the screen renders it without a read | Order confirmation |
| **Version token** | The command returns a version; the query waits briefly for the projection to reach it, then falls back to the write model | Supplier profile pages |
| **Optimistic UI** | The client shows its change at once and reconciles later | Buyer mobile app basket |
| **Read the write side for your own recent changes** | For a few seconds after a write, that user's reads of that entity go to the write model | Rare; usually a sign CQRS isn't needed |
| **Delete the read model** | For CRUD screens, the write model *is* the read model | Supplier onboarding admin, after the ARB |

> **Aha!** Cosmos DB's Session consistency gives read-your-own-writes *within the same container*. It does nothing for a projection in a different container that your change feed processor fills later. Consistency levels describe the database, not your pipeline.

### Deep look 3: stamps and global services

Stamps exist to limit the blast radius. Every global service you add in the request path quietly makes the blast radius global again. NexusCommerce found three: the stamp directory, a global pricing service and a single App Configuration store.

The ARB's rule: a global service may sit in a stamp's request path only if the stamp can **keep working without it** for at least an hour. That means a cached directory, a pricing engine deployed *in* every stamp with contract data replicated in, and an App Configuration replica per geography with a last-known-good snapshot loaded at startup.

> 🔗 **Deep dive:** Failure domains and the DR ladder are already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — Failure domains: what exactly are you protecting against?](#sd-multi-region/h-failure-domains-what-exactly-are-you-protecting-against).

## The anti-pattern guide

An **anti-pattern** is a solution that looks reasonable, is common, and reliably makes things worse. Each one below has a symptom you can spot in a dashboard or a code review, the usual cause, the fix, and where to read more. They're grouped the same way as the matrix.

### Decomposition and structure

**1. The distributed monolith**
- **Symptom:** services must deploy in lockstep; one feature touches seven repositories; release 4.12.
- **Cause:** boundaries drawn around entities or technical layers, shared domain packages, long synchronous call chains.
- **Fix:** redraw boundaries around business capabilities, merge services that always change together, version contracts, and use events at the boundaries.
- **Read:** [Services · Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) and [Q56 in the principal bank](#dp-interview-principal/h-q56-how-do-you-detect-a-distributed-monolith-and-how-do-you-undo-one-without-a-rewrite).

**2. The shared database**
- **Symptom:** a column rename in Orders breaks Invoicing's report.
- **Cause:** services reading each other's tables "just for now".
- **Fix:** one owner per table. Everyone else uses the owner's API, its events, or a read model built from them.
- **Read:** [Services · Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap).

**3. Nano-services**
- **Symptom:** forty tiny containers, most idle; one feature needs five services.
- **Cause:** "single responsibility" applied to deployables instead of classes.
- **Fix:** size services by team ownership and change cadence; merge the rest; consolidate compute.
- **Read:** [Services · Ch 2 · Sizing services: as small as needed, not as small as possible](#services-breaking-monolith/h-sizing-services-as-small-as-needed-not-as-small-as-possible) and [Chapter 8](#dp-sidecar-ambassador).

**4. Chatty services**
- **Symptom:** one page makes 30 internal calls; p99 latency is the sum of the slowest.
- **Cause:** entity services such as `CustomerService` and `AddressService` instead of use-case APIs.
- **Fix:** coarse-grained APIs shaped by use cases, BFF aggregation, and data replicated by events where reads dominate.
- **Read:** [Services · Ch 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) and [Chapter 7](#dp-gateway-bff).

**5. The shared domain library**
- **Symptom:** a `Common.Domain` package bump forces 30 services to redeploy.
- **Cause:** sharing domain types across bounded contexts.
- **Fix:** share plumbing, never domain models. Each context owns its contract types; consumers read tolerantly.
- **Read:** [Chapter 2](#dp-modular-monolith-ddd) and [Messaging · Ch 10 · The tolerant reader](#messaging-schemas/h-the-tolerant-reader).

**6. Ports for everything**
- **Symptom:** a CRUD endpoint spread across six projects with four mapping layers.
- **Cause:** hexagonal architecture applied to screens that have no business rules.
- **Fix:** keep CRUD simple. Save ports and adapters for real external dependencies and rich rules.
- **Read:** [Chapter 1](#dp-layered-hexagonal-clean).

### Data and events

**7. Event spaghetti**
- **Symptom:** nobody can say what happens after `OrderChanged`; 23 subscribers, owner unknown.
- **Cause:** choreography with no event catalogue, no owners, and vague "something changed" events.
- **Fix:** specific events (`OrderConfirmed`, not `OrderChanged`), an AsyncAPI catalogue with owners, and orchestration for processes that cross teams.
- **Read:** [Chapter 3](#dp-saga) and [Messaging · Ch 10 · CloudEvents and AsyncAPI: shared vocabulary](#messaging-schemas/h-cloudevents-and-asyncapi-shared-vocabulary).

**8. CQRS everywhere**
- **Symptom:** admin screens with projection lag; users "lose" their own edits.
- **Cause:** CQRS adopted as a house style instead of a response to read pressure.
- **Fix:** use CQRS only where reads differ in shape or volume. Delete read models for CRUD screens.
- **Read:** [Chapter 4](#dp-cqrs-event-sourcing) and [Services · Senior Q24](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it).

**9. Event sourcing for CRUD**
- **Symptom:** 19 million events for 240,000 products; a rename needs upcasters; rebuilds take six hours.
- **Cause:** event sourcing chosen "for audit" when a simple history table would do.
- **Fix:** use temporal tables or an audit log. Migrate to state storage and archive the old events.
- **Read:** [Chapter 4](#dp-cqrs-event-sourcing).

**10. Commands disguised as events**
- **Symptom:** an "event" called `SendInvoiceEmail` with exactly one consumer, and a publisher that waits for its reaction.
- **Cause:** using pub/sub to make a remote call look decoupled.
- **Fix:** if you need someone to *do* something, send a command to a queue they own. Events state facts that already happened.
- **Read:** [Messaging · Ch 1 · Commands, events and queries](#messaging-why/h-commands-events-and-queries).

**11. Dual writes**
- **Symptom:** ghost orders with no event, or events for orders that don't exist.
- **Cause:** saving to the database and publishing to the broker as two separate steps.
- **Fix:** the transactional outbox, plus an idempotent inbox on the consumer side.
- **Read:** [Messaging · Ch 3 · Why the obvious fixes do not work](#messaging-outbox/h-why-the-obvious-fixes-do-not-work).

**12. Premature sharding**
- **Symptom:** twelve shards for 40 GB of data, and a cross-shard join in every report.
- **Cause:** designing for imaginary scale.
- **Fix:** scale up, add read replicas and caching first. Shard when the numbers demand it, by access pattern.
- **Read:** [System Design · Ch 4 · Trade-offs and alternatives](#sd-replication-sharding/h-trade-offs-and-alternatives).

**13. The wrong partition key**
- **Symptom:** one hot partition (Trisha's), and supplier queries that fan out everywhere.
- **Cause:** a key chosen for one access pattern, or by date.
- **Fix:** hierarchical partition keys, an index table, or a synthetic key; reshard with a change-feed migration.
- **Read:** [Services · Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo) and [Chapter 5](#dp-sharding-index-static).

### Transactions and workflows

**14. A saga without pivot thinking**
- **Symptom:** the saga tries to "compensate" a PayRail capture after pallets have shipped.
- **Cause:** every step treated as undoable.
- **Fix:** order the steps: compensatable steps first, then the **pivot** (the point of no return), then steps that can only be retried until they succeed.
- **Read:** [Chapter 3](#dp-saga).

**15. A saga treated as an ACID transaction**
- **Symptom:** other requests see half-finished work, such as stock "sold" to an order that later fails.
- **Cause:** forgetting that sagas give no isolation.
- **Fix:** semantic locks (a visible `Held` status), commutative updates, and re-reading values before acting on them.
- **Read:** [Services · Ch 5 · Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas).

**16. The god orchestrator**
- **Symptom:** the checkout orchestrator contains pricing rules and credit maths, and every team edits it.
- **Cause:** the orchestrator owns domain logic instead of the sequence of steps.
- **Fix:** the orchestrator knows the *order* of steps, never the *rules*. Each participant owns its logic behind a command API.
- **Read:** [Chapter 3](#dp-saga).

**17. A workflow for a calculation**
- **Symptom:** "the pricing saga": a calculation split across three services with events and compensations.
- **Cause:** distributed patterns applied to something that fits in one function.
- **Fix:** pricing is a pure, in-process function behind a port. Lavanya's next rule took two days, not three weeks.
- **Read:** [Chapter 1](#dp-layered-hexagonal-clean).

### Integration and the edge

**18. The ACL that becomes legacy**
- **Symptom:** a 46,000-line translation layer full of business rules that nobody dares change.
- **Cause:** rules piled into the ACL because it was the easiest place to put them; no death date.
- **Fix:** translation only. Map per capability, with expiry, and move rules into the domain.
- **Read:** [Chapter 6](#dp-strangler-acl).

**19. The eternal strangler**
- **Symptom:** three years in, the old and new systems both run every capability.
- **Cause:** no exit criteria; the easy 80% migrated, the hard 20% left.
- **Fix:** a capability-by-capability plan with dates and kill criteria. Track "lines of legacy still serving traffic" as a metric.
- **Read:** [Services · Senior Q22](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration).

**20. The gateway god service**
- **Symptom:** a 1,900-line APIM policy that calculates volume-tier prices.
- **Cause:** the gateway is the easiest place to deploy logic quickly.
- **Fix:** the gateway handles cross-cutting concerns only. Move logic to services and lint policies in the pipeline.
- **Read:** [Services · Ch 7 · What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do).

**21. One BFF for everyone, or one per screen**
- **Symptom:** the "mobile BFF" also serves the supplier portal and partners; or there are thirty BFFs.
- **Cause:** reading BFF as "a backend layer" rather than "a backend for *one* frontend".
- **Fix:** one BFF per client experience, owned by that client's team.
- **Read:** [Chapter 7](#dp-gateway-bff).

**22. Sidecars for everything**
- **Symptom:** a small worker whose sidecar uses more memory than the app; cold starts doubled.
- **Cause:** a platform default applied without asking whether it pays.
- **Fix:** sidecars where polyglot building blocks earn their keep; plain libraries in single-language services.
- **Read:** [Messaging · Ch 9 · When to use Dapr, and when not to](#messaging-dapr-keda/h-when-to-use-dapr-and-when-not-to).

### Resilience

**23. Retry storms**
- **Symptom:** a dependency's brownout becomes an outage; traffic to it triples while it's struggling.
- **Cause:** retries at several layers, without jitter or a budget.
- **Fix:** one retry layer per hop, jitter, a fleet-wide retry budget, and a breaker.
- **Read:** [Chapter 9](#dp-resilience) and [System Design · Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).

**24. Breakers everywhere, with no fallback**
- **Symptom:** the breaker opens, and users get an instant error instead of a slow one.
- **Cause:** breakers added as a checkbox.
- **Fix:** every breaker has a designed degraded mode: a cached quote, "delivery date to follow", or a queued retry.
- **Read:** [Chapter 9](#dp-resilience).

**25. Inverted timeouts**
- **Symptom:** the gateway gives up at 30 seconds, the service keeps working for 100, the buyer retries, and two orders appear.
- **Cause:** inner timeouts longer than outer ones.
- **Fix:** propagate a deadline, shrink budgets down the chain, and make order creation idempotent.
- **Read:** [Chapter 9](#dp-resilience).

**26. Bulkhead theatre**
- **Symptom:** "bulkheads" in the config, yet every dependency shares one connection pool.
- **Cause:** limits configured in name only.
- **Fix:** separate concurrency limits per dependency, and alerts on saturation.
- **Read:** [Services · Ch 5 · Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding).

### Cloud-native and scale

**27. Payloads through the broker**
- **Symptom:** base64 PDFs inside messages; broker throughput collapses; size-limit errors.
- **Cause:** "the message should contain everything".
- **Fix:** claim check for messages, valet key for uploads.
- **Read:** [Chapter 10](#dp-claim-check-async).

**28. Long work behind a synchronous call**
- **Symptom:** price-list generation takes four minutes, requests time out, clients retry, and duplicate jobs pile up.
- **Cause:** a request-response API for work that takes minutes.
- **Fix:** asynchronous request-reply: 202, a status URL, and idempotent job submission.
- **Read:** [Chapter 10](#dp-claim-check-async).

**29. Stamp sprawl**
- **Symptom:** eleven stamps on four template versions; one still on .NET 8.
- **Cause:** stamps patched by hand; no fleet management.
- **Fix:** one versioned template, deployment rings across stamps, drift detection, and new stamps only when capacity data says so.
- **Read:** [Chapter 11](#dp-geode-stamps).

**30. Active-active for everything**
- **Symptom:** conflict resolution on credit balances; "last writer wins" applied to money.
- **Cause:** one availability goal applied to every kind of data.
- **Fix:** classify data. Money and stock get a single writer; mergeable data can be written anywhere.
- **Read:** [System Design · Tier 3 Q41](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes).

**31. A global singleton in the request path**
- **Symptom:** carefully isolated stamps all fail together when one global service fails.
- **Cause:** a "small" shared service added for convenience.
- **Fix:** static stability. Stamps cache or replicate what they need and keep working without the global layer.
- **Read:** [Chapter 11](#dp-geode-stamps).

### Operations and security

**32. The feature-flag graveyard**
- **Symptom:** 600 flags, most over a year old; nobody knows which are safe to delete.
- **Cause:** flags created without an owner, a type or an expiry date.
- **Fix:** every flag has an owner and an expiry; removing the flag is part of "done".
- **Read:** [Services · Ch 9 · Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) and [Chapter 12](#dp-ops-security).

**33. The bypassable gatekeeper**
- **Symptom:** a pen tester reaches a backend through its default domain name.
- **Cause:** the gatekeeper was added in front, but the back door was never closed.
- **Fix:** private ingress, Private Link, origin checks, and services that validate tokens themselves.
- **Read:** [Chapter 12](#dp-ops-security).

**34. The lying health endpoint**
- **Symptom:** `/health` says 200 while the database is down; or a deep check fails on a shared blip and the load balancer removes *every* instance.
- **Cause:** one endpoint trying to answer two questions.
- **Fix:** a shallow liveness check, a readiness check for what *this* instance needs, and dependency health reported to dashboards, not to the load balancer.
- **Read:** [Chapter 12](#dp-ops-security).

> **Mini-challenge:** Ritesh proposes adding a circuit breaker to the Orders service's calls to TaxCalc. TaxCalc's tax amount is legally required on every invoice. Which anti-pattern is he at risk of, and what does a useful fallback look like?

<details><summary>Answer</summary>

He's at risk of **#24, a breaker with no fallback**: an open breaker would just fail checkout faster. A useful fallback here isn't "skip tax". It's "accept the order with tax marked *pending*, queue the tax calculation, and hold the invoice until the tax is confirmed". That keeps checkout up without ever issuing an invoice without a legal tax amount. If the business can't accept a pending state, the honest answer is no fallback, and then the breaker's job is only to protect NexusCommerce's threads, which a timeout and a bulkhead may do just as well.

</details>

## The review checklist

The ARB doesn't review everything. It reviews **one-way doors**: decisions that are expensive to reverse, such as a new data store, a partition key, a cross-team workflow, a new region or a new platform component. Two-way doors stay with the teams.

```mermaid
flowchart LR
  P["Team writes a<br/>one-page proposal"] --> A["ARB pre-read<br/>48 hours"]
  A --> R["45-minute review<br/>problem first"]
  R --> D{"Decision"}
  D -->|"approve"| ADR["ADR with<br/>revisit triggers"]
  D -->|"trial"| T["Time-boxed trial<br/>with success metrics"]
  D -->|"reject"| ALT["Cheaper alternative<br/>offered"]
  T --> R
  ADR --> F["Fitness functions<br/>in CI"]
  F -.->|"trigger fires"| R
```

Here are the questions the board asks, in the order it asks them.

**The problem**
- [ ] What's the problem, in numbers? (Latency, volume, incident count, lead time, cost.)
- [ ] What happens if we do nothing for six months?
- [ ] Which cheaper rung of the ladder did you try first, and what did it show?

**The pattern and its boundary**
- [ ] Which row of the matrix is this? If none, why is this problem new?
- [ ] Where is this pattern's hard boundary, and how far are we from it?
- [ ] Which seam does it guard, and does any existing pattern already guard that seam?

**Data and consistency**
- [ ] Who owns each piece of data? Is there exactly one writer?
- [ ] What consistency will users *experience*, screen by screen? Where do we show "as of" times?
- [ ] Which decisions must never read from a stale copy?

**Failure**
- [ ] What breaks, for whom, and for how long, when each new component fails?
- [ ] How many retry layers sit on each hop after this change?
- [ ] What is the degraded mode, and has anyone tested it?

**Operations and ownership**
- [ ] Which team runs it at 03:00? Do they agree?
- [ ] What new dashboards, alerts and runbooks does it need?
- [ ] Does it fit the golden path, or does it need a new platform capability?

**Cost and complexity**
- [ ] How many complexity points does it spend, and what's the team's balance?
- [ ] What does it cost per order at today's volume, and at 3× volume?

**Reversibility**
- [ ] How do we roll back the first step? The last step?
- [ ] What would make us remove this pattern, and who checks?
- [ ] Which fitness function will catch drift?

**Fitness functions** turn ADRs into tests. A fitness function is an automated check that the architecture still has a property you decided it should have. Here's the one that stopped Orders' domain from depending on infrastructure:

```csharp
// tests/Architecture/OrdersBoundaryTests.cs
using NetArchTest.Rules;
using NexusCommerce.Orders.Domain;
using Xunit;

public class OrdersBoundaryTests
{
    [Fact]
    public void Domain_does_not_depend_on_infrastructure()
    {
        var result = Types.InAssembly(typeof(Order).Assembly)
            .That().ResideInNamespace("NexusCommerce.Orders.Domain")
            .ShouldNot().HaveDependencyOnAny(
                "Microsoft.EntityFrameworkCore",
                "Azure.Messaging.ServiceBus",
                "Azure.Storage.Blobs")
            .GetResult();

        Assert.True(result.IsSuccessful,
            "Orders.Domain must reach infrastructure only through ports.");
    }
}
```

Every pattern also moves through a lifecycle on the board's radar, so nothing stays "adopted" forever by default:

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Trial: ARB approves a time-boxed trial
  Proposed --> Rejected: cheaper rung is enough
  Trial --> Adopted: success metrics met
  Trial --> Rejected: metrics missed
  Adopted --> Hold: revisit trigger fires
  Hold --> Adopted: still pays rent
  Hold --> Retiring: no longer pays rent
  Retiring --> [*]: last usage removed
  Rejected --> [*]
```

> 🔗 **Deep dive:** How to run architecture decisions across many teams without becoming a bottleneck is already covered in detail in [Services · Principal Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

## Complexity budget

Himani's question, "which boxes am I paying for that we don't need?", needed an answer in a language finance understands. The ARB borrowed the idea of an error budget and created a **complexity budget**.

Each pattern costs points:

| Complexity cost | Points | Examples |
|---|---|---|
| Low | 1 | Timeout, retry with jitter, cache-aside, valet key, gateway offloading |
| Medium | 2 | Outbox, modular monolith, BFF, circuit breaker, index table, ACL |
| High | 3 | Saga orchestration, sharding, deployment stamps, sidecar platform |
| Very high | 5 | Event sourcing, geode, multi-region writes |

Each domain team gets **12 points** for the services it owns. Spending more needs ARB evidence that the extra pattern pays rent. Points come back when a pattern is retired. Teams soon started *asking* to retire patterns, because it freed points for things they actually needed.

The quadrant below is how the ARB placed NexusCommerce's patterns at its first review. The x-axis is complexity cost; the y-axis is the benefit *at NexusCommerce's actual numbers*, not in general.

```mermaid
quadrantChart
  title NexusCommerce patterns at the year 4 review
  x-axis Low complexity --> High complexity
  y-axis Low benefit here --> High benefit here
  quadrant-1 Earn it with evidence
  quadrant-2 Default choices
  quadrant-3 Optional and cheap
  quadrant-4 Retire first
  Retry with jitter: [0.12, 0.72]
  Gateway offloading: [0.2, 0.7]
  Claim check: [0.28, 0.62]
  Hexagonal for pricing: [0.32, 0.8]
  Outbox: [0.42, 0.86]
  Cache-aside tiles: [0.18, 0.4]
  Saga orchestration: [0.66, 0.82]
  Stamps: [0.8, 0.74]
  CQRS for supplier analytics: [0.6, 0.66]
  Event sourcing for credit limits: [0.78, 0.6]
  CQRS for admin screens: [0.55, 0.12]
  Event sourcing for catalogue: [0.82, 0.14]
  Multi-region order writes: [0.92, 0.28]
  Service mesh: [0.72, 0.22]
```

The bottom-right quadrant became the retirement list. Over the next two quarters the ARB:

- deleted the read model for supplier onboarding (CRUD again);
- migrated the catalogue admin from event sourcing to state storage, archiving the old events in Blob Storage;
- kept order writes single-region per stamp;
- dropped the service-mesh trial in favour of Container Apps' built-in mTLS and Dapr where it already paid;
- merged three credit services into one.

Himani's cloud spend fell 17%, while order volume kept growing.

> **Aha!** The budget's real power isn't the arithmetic. It's that "should we add CQRS here?" became "is CQRS worth two of our twelve points?", a question any engineer, including Ritesh, can argue about with data.

## War stories

> **Production war story:** *The seven-service release train.* Release 4.12 needed Credit, CreditHold, CreditLimitHistory, Orders, Pricing, Invoicing and the buyer BFF to deploy together, because all seven shared `Common.Domain.Money`. Darshan's team ran a co-change analysis on a year of commits: the three credit services changed together in 91% of pull requests. The ARB merged them into one Credit service with three internal modules and NetArchTest rules between them, and replaced the shared money type with per-context contracts. Lockstep deployments dropped from 31% of releases to 4% within a quarter.

> **Production war story:** *The global store that stopped three stamps.* During Trisha's spring promotion, every stamp tried to scale out. New replicas called a single global App Configuration store at startup, and it was being throttled. The replicas failed their readiness checks, so the stamps couldn't add capacity at exactly the moment they needed it. Nothing was "down", yet three stamps ran out of capacity. The fix applied deep look 3: a replica store per geography, a last-known-good snapshot baked into each release, and startup that treats optional settings as optional.

> **Production war story:** *Merging back is a known move.* NexusCommerce isn't the first to reverse a split. Segment's engineering team wrote publicly in 2018 about consolidating more than a hundred per-destination services back into a single service, after the operational overhead outgrew the benefit. In 2023 an Amazon Prime Video team described moving a video-quality monitoring tool from a distributed serverless design into a single process, and reported a large cost reduction. Neither story says "microservices are bad". Both say the boundary was in the wrong place *for that workload*, and the teams had the evidence and the courage to move it.

## Interview corner

**Q: How do you decide between two patterns that both solve the problem?**
A: Compare them on the matrix's columns, at your real numbers: complexity cost, the consistency users will experience, and how close you are to each pattern's hard boundary. Pick the cheaper one that stays inside its boundary for the next 18 months, and write down what would make you switch. More in [Q41 of the principal bank](#dp-interview-principal/h-q41-how-do-you-compose-patterns-for-a-whole-platform-like-nexuscommerce-and-in-what-order).

**Q: Name a pattern pair that fights, and how you'd stop it.**
A: Retries and sagas. Infrastructure retries re-run saga steps, so a non-idempotent step runs twice. Give each step an idempotency key, let the orchestrator own retries for its activities, and keep one retry layer per hop. More in [Q49](#dp-interview-principal/h-q49-design-the-resilience-pipeline-for-checkout-s-call-to-shipwise-with-a-retry-budget-across-every-layer).

**Q: How do you spot a distributed monolith from data, not opinion?**
A: Co-change analysis on commits, the share of releases needing lockstep deployment, synchronous call-chain depth, and shared tables or domain packages. More in [Q56](#dp-interview-principal/h-q56-how-do-you-detect-a-distributed-monolith-and-how-do-you-undo-one-without-a-rewrite).

**Q: What does an architecture review board actually review?**
A: One-way doors only: new data stores, partition keys, cross-team workflows, regions, platform components. Everything else stays with the teams, protected by fitness functions. Practise the full round in [Q58](#dp-interview-principal/h-q58-you-chair-the-architecture-review-board-run-the-review-of-a-proposal-that-uses-every-fashionable-pattern-at-once), and warm up with the [senior bank](#dp-interview-senior) and the [junior and mid-level bank](#dp-interview-junior).

## Key takeaways

- Start from the **problem**, never the pattern. If your problem isn't in the matrix's first column, you probably don't need a new pattern.
- Every pattern **pays rent**: a named problem, a complexity cost, a user-visible consistency model, a hard boundary, and an owner.
- Climb the **ladder**: cache-aside before materialized views before CQRS; scale up before sharding; one region before stamps before geode.
- Give each pattern **one seam and one job**. Two patterns doing the same job, such as two retry layers, is an incident waiting to happen.
- **Staleness adds up** across layers. Sum it, show it, and keep strong decisions off the stale path.
- The most dangerous incidents come from **pattern pairs that fight**: retries with sagas, CQRS with read-your-own-writes, stamps with global services.
- Anti-patterns are usually **good patterns outside their boundary**: CQRS on CRUD, event sourcing for audit, an ACL with business rules.
- Make decisions reversible and **visible**: ADRs with revisit triggers, fitness functions in CI, and a complexity budget that rewards retiring patterns.

## Sources

- Microsoft Azure Architecture Center, [Cloud Design Patterns](https://learn.microsoft.com/azure/architecture/patterns/), and the page for each pattern in the matrix.
- Microsoft Azure Architecture Center, [Performance antipatterns for cloud applications](https://learn.microsoft.com/azure/architecture/antipatterns/), including Retry Storm, Chatty I/O and Noisy Neighbor.
- Microsoft, [Azure Well-Architected Framework](https://learn.microsoft.com/azure/well-architected/).
- Martin Fowler's bliki: [MicroservicePremium](https://martinfowler.com/bliki/MicroservicePremium.html), [StranglerFigApplication](https://martinfowler.com/bliki/StranglerFigApplication.html), [BranchByAbstraction](https://martinfowler.com/bliki/BranchByAbstraction.html), [CQRS](https://martinfowler.com/bliki/CQRS.html), [BoundedContext](https://martinfowler.com/bliki/BoundedContext.html); and [Event Sourcing](https://martinfowler.com/eaaDev/EventSourcing.html).
- Pete Hodgson, [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html), on martinfowler.com.
- Chris Richardson, *Microservices Patterns*, and [microservices.io](https://microservices.io/).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (1987).
- Michael Nygard, *Release It!*
- Neal Ford, Rebecca Parsons and Patrick Kua, *Building Evolutionary Architectures* (fitness functions).
- Eric Evans, *Domain-Driven Design*; Vaughn Vernon, *Implementing Domain-Driven Design*.
- [Polly documentation](https://www.pollydocs.org/) and [Dapr documentation](https://docs.dapr.io/).
- [NetArchTest](https://github.com/BenMorris/NetArchTest).
- Segment Engineering, "Goodbye Microservices" (2018), on the [Segment blog](https://segment.com/blog/).
