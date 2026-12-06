---
title: Pattern boundaries cheat sheet
track: Design Patterns
date: 2026-12-02
summary: Every pattern in the track on one line with its hard boundary, the ten pattern pairs people confuse, seven decision trees, a complexity budget, an anti-pattern list and ten questions to ask before adding any pattern.
---

## In short

This is the page to keep open in a design review. It's the track's `cheatsheet/pattern-boundaries.md`: every pattern taught in the NexusCommerce story, plus the rest of Microsoft's Cloud Design Patterns catalogue, one line each. Then come the pairs people confuse, seven decision trees, a complexity budget, the anti-patterns and the ten questions to ask before adding anything.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

It's terse on purpose. Every row links to the chapter that teaches the pattern, or to the deep dive elsewhere on this site that already covers it.

> **Aha!** If you remember one column from the big tables, make it **Hard boundary**. That's the point where the pattern stops paying for itself, or stops working at all. Most architecture mistakes aren't using the wrong pattern. They're using the right pattern past its boundary.

## Every pattern on one line

How to read each row:

- **Problem it solves:** the force the pattern answers, in NexusCommerce terms where possible.
- **Use when:** the architectural trigger. If you can't point at it in your own system, stop.
- **Don't use when:** the over-engineering trap.
- **Hard boundary:** where it breaks down, or what it always costs.
- **Azure service:** where you'd build it on Azure. Check current tiers and limits on Microsoft Learn.

### Structuring the inside (Chapters 1–2)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Layered (n-tier)** | UI, rules and data access mixed together | CRUD-heavy apps, a small team, a short life | Rules must be tested without a database | Layers point down to data access, so the domain ends up depending on persistence | App Service, Azure SQL Database | [Ch 1](#dp-layered-hexagonal-clean) |
| **Hexagonal (ports and adapters)** | Business rules welded to SQL, SDKs and HTTP | Outside systems change under you (PayRail, LedgerPro, TaxCalc); rules worth unit-testing | Thin CRUD over tables; one adapter forever | Says nothing about the inside of the hexagon; every port is an interface plus mapping to maintain | Any host; adapters for Azure SQL Database, Service Bus, Blob Storage | [Ch 1](#dp-layered-hexagonal-clean) |
| **Clean architecture** | Code depending on frameworks and drivers | Long-lived, rule-heavy domains with several delivery mechanisms | Prototypes; teams that turn it into four projects per feature | Dependencies point inwards only; the price is ceremony per feature | Any host | [Ch 1](#dp-layered-hexagonal-clean) |
| **Onion architecture** | Same as clean, with the domain model at the centre | You design domain-model first | Same traps as clean | Differs from clean mostly in vocabulary; never run both in one codebase | Any host | [Ch 1](#dp-layered-hexagonal-clean) |
| **Modular monolith** | A big ball of mud with several teams inside it | Several teams, one deployable, seams not yet proven | Three developers and one domain: a tidy monolith is enough | Boundaries are only as strong as the architecture tests; still one process, one failure and scale unit | App Service or Container Apps; Azure SQL Database with a schema per module | [Ch 2](#dp-modular-monolith-ddd) |
| **Bounded context** | One word, many meanings ("Customer" means four things) | Language diverges between parts of the business | Generic subdomains a package already handles | A model is valid only inside its boundary; every crossing needs translation | — | [Ch 2](#dp-modular-monolith-ddd) |
| **Aggregate** | Invariants spread across objects and transactions | A rule must hold at commit (an order within the credit limit) | Reports and read models | One transaction per aggregate; rules across aggregates become eventually consistent | One Azure SQL Database transaction, or one Cosmos DB document | [Ch 2](#dp-modular-monolith-ddd) |
| **Value object and entity** | Primitive obsession: decimals for money, strings for codes | Concepts defined by value: Money, VolumeTier, SupplierCode | Concepts with an identity and a lifecycle (make them entities) | Value objects are immutable and compared by value only | — | [Ch 2](#dp-modular-monolith-ddd) |
| **Domain events** | Side effects across modules without direct calls | Something happened that other modules care about | Calls inside one module; commands dressed up as events | In-process events aren't durable; across a process they need an outbox | In-process dispatcher, then Service Bus | [Ch 2](#dp-modular-monolith-ddd) |
| **Repository** | Persistence details leaking into the domain | One repository per aggregate root | A generic `IRepository<T>` over every table | Loads and saves whole aggregates; screen queries belong to read models | EF Core over Azure SQL Database | [Ch 2](#dp-modular-monolith-ddd) |

### Distributed data and transactions (Chapters 3–5)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Saga, orchestrated** | A business transaction across services without two-phase commit | Four or more steps, compensations, someone must see progress | Everything is in one database: use a local transaction | No isolation between steps; compensations must be idempotent and can fail; the orchestrator is now critical | Durable Functions or the Durable Task Scheduler; Service Bus | [Ch 3](#dp-saga) |
| **Saga, choreographed** | The same, without a coordinator | Two or three participants and a simple happy path | Long flows or many branches | Nobody owns the whole flow; past a handful of handlers it becomes event spaghetti | Service Bus topics, Event Grid | [Ch 3](#dp-saga) |
| **Compensating transaction** | Undoing a completed step in business terms | A step can't be rolled back (a PayRail capture) | A step can't be undone at all (an email sent): put it after the pivot | Compensation is a new business action, not an undo; it needs retries and a manual queue | Durable Functions activities | [Ch 3](#dp-saga) |
| **CQRS** | One model serving very different reads and writes | Reads dominate, need other shapes, or hurt writes | CRUD screens; reads that match the write model | The read side is stale by design; two models to evolve | Azure SQL Database writes, Cosmos DB read models | [Ch 4](#dp-cqrs-event-sourcing) |
| **Event sourcing** | Lost history; no way to replay | Audit, temporal queries, ledgers (credit-limit changes) | Catalogue admin CRUD; data you must erase on request | Events are forever: versioning, snapshots, replay time, awkward current-state queries | Cosmos DB with the change feed; Marten on PostgreSQL; EventStoreDB, rebranded KurrentDB (check the name) | [Ch 4](#dp-cqrs-event-sourcing) |
| **Materialized view** | Expensive queries recomputed on every request | Cross-aggregate or cross-service reads | The read must be strongly consistent | A staleness window; rebuild cost when the shape changes | Cosmos DB change feed plus Azure Functions | [Ch 4](#dp-cqrs-event-sourcing) |
| **Sharding** | One store can't hold or serve all the data | Storage or throughput beyond one partition or server | Before indexes, caching and scale-up are exhausted | The shard key is close to irreversible; cross-shard queries and transactions are expensive; hot keys | Cosmos DB partition keys and hierarchical partition keys; Azure SQL Database with a shard map | [Ch 5](#dp-sharding-index-static) |
| **Index table** | Queries on a field that isn't the shard key | "All orders for supplier Prerna" when data is partitioned by buyer | An index inside one partition works; rare queries can afford a fan-out | The index is eventually consistent and needs its own writes and storage | A second Cosmos DB container fed by the change feed | [Ch 5](#dp-sharding-index-static) |
| **Static content hosting** | App servers busy serving images and PDFs | Files that change rarely and are read often | Content that needs a per-request permission check (use a valet key) | Cache invalidation; anything private needs SAS, never a public container | Blob Storage static website plus Azure Front Door | [Ch 5](#dp-sharding-index-static) |

### Integration, decomposition and the edge (Chapters 6–8)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Strangler fig** | Replacing a legacy system without a big bang | A large legacy system you can intercept at a seam | Small systems you can rewrite in weeks; no interception point | The facade is a bottleneck and a single point of failure; coexistence means months of two-way data sync | Azure API Management or Azure Front Door routing; YARP | [Ch 6](#dp-strangler-acl) |
| **Branch by abstraction** | Swapping a component while the main branch keeps shipping | Replacing a library, SDK or engine inside your own code | Replacing a whole external system (use strangler fig) | Two implementations live at once; the abstraction and flags must be removed afterwards | App Configuration feature flags | [Ch 6](#dp-strangler-acl) |
| **Anti-corruption layer** | A foreign model leaking in (status "7Z") | Integrating with a system whose model you don't control | Same bounded context; trivial mapping | An extra hop, and a component someone must own for as long as you integrate | Container Apps or Azure Functions | [Ch 6](#dp-strangler-acl) |
| **Gateway routing** | Clients knowing every service's address | Several backends behind one host name | One backend | A shared dependency: availability, configuration sprawl, a team bottleneck | Azure API Management, Application Gateway, Azure Front Door | [Ch 7](#dp-gateway-bff) |
| **Gateway aggregation** | Chatty clients (11 calls per screen over 4G) | Slow networks and screens that need several services | Calls with independent lifecycles, or heavy logic | Couples to many services and must handle partial failure | Azure API Management, or a BFF on Container Apps | [Ch 7](#dp-gateway-bff) |
| **Gateway offloading** | TLS, JWT checks and limits duplicated in every service | Shared, non-business, cross-cutting work | Business authorisation decisions | Services must still verify identity (zero trust); offloading doesn't remove that | Azure API Management `validate-jwt`; Azure Front Door TLS | [Ch 7](#dp-gateway-bff) |
| **Backends for Frontends** | One API can't suit both the mobile app and the supplier portal | Distinct client experiences with different shapes and owners | One client type; BFFs growing business logic | BFFs multiply and drift apart; keep them thin | Container Apps behind Azure API Management | [Ch 7](#dp-gateway-bff) |
| **Sidecar** | Each language reimplementing retries, mTLS and secret loading | A polyglot fleet (C#, Node, Python) needing the same runtime features | One language with a good library | An extra process per replica: memory, latency, upgrade coupling | Dapr on Container Apps; sidecar containers | [Ch 8](#dp-sidecar-ambassador) |
| **Ambassador** | Awkward outbound connectivity: legacy protocols, client-side resilience | A proxy in front of LedgerPro; outbound retries and monitoring | An in-process client already does the job | One more hop; if shared, one more single point of failure | A sidecar container on Container Apps | [Ch 8](#dp-sidecar-ambassador) |
| **Compute resource consolidation** | Forty idle containers costing money | Low-utilisation workloads with similar scale, security and failure profiles | Workloads with different scale, compliance or blast-radius needs | Noisy neighbours, a shared blast radius, coupled deploys | Container Apps environments and workload profiles; App Service plans | [Ch 8](#dp-sidecar-ambassador) |

### Resilience and cloud-native (Chapters 9–12)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Timeout** | Waiting forever on a slow dependency | Every remote call, always | — | Too short creates false failures; too long starves threads; propagate the deadline | Polly v8 timeout strategy; `HttpClient` | [Ch 9](#dp-resilience) |
| **Retry with jitter** | Transient faults | Idempotent calls; 429s, 503s and timeouts | Permanent errors; non-idempotent calls without a key; deep call chains | Every layer multiplies the load: retry at one layer, with a budget | Polly v8 `ResiliencePipeline`; `AddStandardResilienceHandler()` | [Ch 9](#dp-resilience) |
| **Circuit breaker** | Hammering a dependency that's already failing | Failures that last seconds to minutes | Brief blips (a retry is enough); in-process calls | Per-instance state; thresholds need tuning; useless without a fallback | Polly v8; Dapr resiliency policies; API Management backend circuit breaker (check your tier) | [Ch 9](#dp-resilience) |
| **Bulkhead** | One dependency exhausting shared threads, connections or queues | Critical and non-critical work share resources | A single-purpose service with one dependency | Partitions sit idle while others queue; capacity planning per pool | Polly concurrency limiter; separate Container Apps or Service Bus queues | [Ch 9](#dp-resilience) |
| **Claim check** | Large payloads through a broker | Payloads beyond the broker's limit, or expensive to move | Small messages | Two stores to keep consistent; blob lifecycle; who may read the reference | Blob Storage plus Service Bus or Event Grid | [Ch 10](#dp-claim-check-async) |
| **Asynchronous request-reply** | Long work over HTTP timing out | Work longer than a client will wait (four-minute price lists) | Fast operations | Polling load, a status store, and smarter clients | Durable Functions HTTP API (202 plus a status URL); Service Bus; Container Apps jobs | [Ch 10](#dp-claim-check-async) |
| **Valet key** | Uploads and downloads flowing through API servers | Large client transfers to and from storage | Content you must inspect before it lands (add quarantine) | A leaked token works until it expires; discipline on scope and expiry | Blob Storage user delegation SAS | [Ch 10](#dp-claim-check-async) |
| **Geode** | One region far from most users | Global users who should be served by the nearest node | Data that must stay in one place; strong global consistency | Needs a multi-write data store and a conflict strategy | Azure Front Door; Cosmos DB multi-region writes | [Ch 11](#dp-geode-stamps) |
| **Deployment stamps** | Scale ceilings, noisy neighbours, data residency | Multi-tenant SaaS outgrowing one deployment | A few tenants that fit comfortably in one deployment | Tenant routing, per-stamp operations, cross-stamp reporting | Azure Front Door; Bicep per stamp; Container Apps; Cosmos DB or Azure SQL Database per stamp | [Ch 11](#dp-geode-stamps) |
| **Multi-region active-active** | Regional outages and distant users | Near-zero RTO with a proven business case | Most systems: active-passive is cheaper and simpler | Write conflicts, roughly double the infrastructure, hard testing | Azure Front Door; Cosmos DB multi-region writes (last-writer-wins or custom resolution) | [Ch 11](#dp-geode-stamps) |
| **Gatekeeper** | Trusted services exposed directly to the internet | Public APIs in front of sensitive services | Purely internal traffic on a private network | Must stay simple and validate only; it's another hop | Azure Front Door WAF, Application Gateway WAF, Azure API Management, Private Link | [Ch 12](#dp-ops-security) |
| **Federated identity** | Storing partners' passwords | Buyers' staff signing in with their own corporate identity | One internal app with its own users | Trust setup and claim mapping per partner; their outage is your sign-in outage | Microsoft Entra ID; Entra External ID (check current features) | [Ch 12](#dp-ops-security) |
| **Health endpoint monitoring** | Load balancers can't tell a sick instance from a healthy one | Anything behind a load balancer or orchestrator | Deep dependency checks wired to liveness | Deep checks cascade into fleet-wide restarts; output must not leak internals | ASP.NET Core health checks; Azure Front Door and Container Apps probes | [Ch 12](#dp-ops-security) |
| **External configuration store** | Settings and secrets scattered across files and pipelines | Many services and environments; feature flags | One tiny app | The store becomes a startup dependency: cache and refresh carefully | App Configuration with Key Vault references and managed identity | [Ch 12](#dp-ops-security) |
| **Throttling** | One tenant or caller exhausting shared capacity | Multi-tenant fair use; protecting a dependency | Hiding a capacity problem you should fix | Needs published limits and 429 with Retry-After | Azure API Management `rate-limit-by-key` | [Ch 12](#dp-ops-security) |
| **Quarantine** | Unscanned files from outside | Supplier CSVs, documents, images | Artefacts from your own trusted pipeline | Adds delay; scanners miss things, so keep least privilege downstream | Blob Storage with Defender for Storage malware scanning (check the feature names) | [Ch 12](#dp-ops-security) |

### The rest of Microsoft's catalogue, briefly

These catalogue patterns don't get their own chapter. Most are taught in depth in the other tracks.

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Cache-Aside** | Repeated reads of slow data | Read-heavy data that tolerates brief staleness | Write-heavy or must-be-fresh data | Invalidation, stampedes, stale reads after writes | Azure Managed Redis | [System Design Ch 6 · Caching patterns](#sd-caching/h-3-the-five-caching-patterns) |
| **Competing Consumers** | One consumer can't keep up | Independent messages processed in parallel | Strict ordering is needed | Ordering is lost; every consumer must be idempotent | Service Bus queues; KEDA scale rules | [Services Ch 6 · Messaging patterns](#services-messaging/h-messaging-patterns-you-ll-use-every-week) |
| **Leader Election** | Instances repeating a singleton job | Outbox relays, schedulers | A managed orchestrator or single-instance job already does it | Split brain without fencing tokens | Blob Storage lease; Durable Functions singletons | [System Design Ch 9 · Leader election with a Blob lease](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) |
| **Pipes and Filters** | One giant processing step | Multi-stage work whose stages scale differently | A few simple steps | Latency and failure handling at every stage | Azure Functions, Service Bus, Container Apps jobs | [System Design Case 5 · Pipeline of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps) |
| **Priority Queue** | Urgent work stuck behind bulk work | Tiered service levels (checkout vs nightly reports) | Everything is equally urgent | Low priorities can starve | Separate Service Bus queues or subscriptions | [System Design Case 3 · Priority queues and DLQs](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) |
| **Publisher/Subscriber** | One sender, many interested receivers | Events that fan out to consumers you don't know yet | Point-to-point commands | The schema becomes a public contract | Service Bus topics, Event Grid | [Messaging Ch 1 · Queue, topic and event stream](#messaging-why/h-the-three-shapes-queue-topic-and-event-stream) |
| **Queue-Based Load Leveling** | Spikes overwhelming a service | Bursty load where async is acceptable | The caller needs an answer now | Latency grows with the backlog | Service Bus, Storage Queues | [Services Ch 11 · Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) |
| **Rate Limiting** | Overrunning a downstream service's quota (client side) | Calling throttled services like TaxCalc at a controlled rate | You own the downstream and can scale it | Work waits in your queue; per-instance vs global budgets | Polly rate limiter; Azure Managed Redis | [System Design Ch 8 · Rate limiting](#sd-resilience/h-part-a-rate-limiting) |
| **Scheduler Agent Supervisor** | Remote steps failing silently in long workflows | Long-running workflows that need supervision and recovery | Sagas a durable orchestrator already supervises | The supervisor must be idempotent and highly available | Durable Functions, Durable Task Scheduler | [Services Ch 5 · Reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) |
| **Sequential Convoy** | Ordered processing per key, parallel across keys | Per-order or per-buyer ordering | No ordering need | Throughput per key is limited; hot keys stall | Service Bus sessions | [Messaging Ch 4 · Sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) |

> **Watch out!** Microsoft's catalogue has both **Rate Limiting** and **Throttling**, and they face opposite ways. Rate limiting is the **client** pacing its calls so it isn't throttled by someone else. Throttling is the **server** refusing work beyond a limit. NexusCommerce rate-limits its calls to TaxCalc and throttles its own tenants.

### Supporting patterns taught elsewhere on this site

These aren't in Microsoft's catalogue, but almost every distributed pattern above leans on them. This track doesn't re-teach them.

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Transactional outbox** | Dual writes: the database commits but the message is lost, or the reverse | Any state change that must publish a message | Nothing needs to hear about the change | At-least-once delivery: consumers must be idempotent; the relay can lag | Azure SQL Database outbox table and relay; Cosmos DB change feed | [Messaging Ch 3 · Make it one write](#messaging-outbox/h-the-insight-make-it-one-write) |
| **Inbox (idempotent consumer)** | Duplicate deliveries processed twice | Every consumer on an at-least-once broker | Operations that are naturally idempotent | The inbox table grows; it must share the business data's transaction | Azure SQL Database inbox table | [Messaging Ch 3 · The inbox](#messaging-outbox/h-the-inbox-the-outbox-s-twin) |
| **Idempotency key** | Retries creating duplicate side effects | Payments, orders, any retried POST | Reads and naturally idempotent writes | Concurrent duplicates need a lock or a unique constraint; keys need a retention window | Azure SQL Database or Cosmos DB key table | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) |
| **Correlation ID and trace context** | Nobody can follow one request across services | Every hop, synchronous and asynchronous | — | Propagation breaks at queues, batch jobs and sidecars unless carried explicitly | Application Insights with OpenTelemetry | [Services Ch 4 · W3C Trace Context](#services-observability/h-w3c-trace-context-the-passport-stamp) |
| **Dead-letter queue** | Poison messages blocking or looping | Every queue and subscription | — | A DLQ without an owner and a replay tool is a silent data-loss bin | Service Bus dead-letter subqueue | [Messaging Ch 8 · Dead-letter queues](#messaging-failures/h-dead-letter-queues-the-lost-property-office) |

## Boundary pairs people confuse

Interviewers love these pairs, and design reviews trip on them. For each one: a crisp distinction, a table, and a one-line boundary check.

### Saga vs two-phase commit vs outbox

All three are about "keeping things consistent", which is why people mix them up. They work at completely different scales.

| | Saga | Two-phase commit (2PC) | Transactional outbox |
|---|---|---|---|
| **Scope** | Several services, several databases | Several resources under one coordinator | One service: its database plus a broker |
| **Guarantee** | Every step completes or is compensated, eventually | All commit or none do, atomically | The state change and its message are both recorded, or neither is |
| **Isolation** | None: others can see half-finished work | Yes, by holding locks until the end | Only the local transaction |
| **Failure mode** | A compensation fails; sagas get stuck | The coordinator dies while everyone holds locks | The relay lags; duplicates arrive |
| **On Azure** | Durable Functions, Service Bus | Elastic transactions span only Azure SQL databases (check the docs); Service Bus, Cosmos DB and PayRail can't join | An outbox table in Azure SQL Database, or the Cosmos DB change feed |

They aren't alternatives so much as layers. Here's a saga in which every step uses an outbox:

```mermaid
flowchart LR
  subgraph ordsvc["Orders: one local transaction"]
    o1["Save order"] --> o2["Save outbox row"]
  end
  relay["Outbox relay"]
  sb["Service Bus"]
  orch["Saga orchestrator"]
  subgraph credsvc["Credit: one local transaction"]
    c1["Hold credit"] --> c2["Save outbox row"]
  end
  comp["Compensate earlier steps"]
  o2 --> relay --> sb --> orch
  orch -->|"next step"| c1
  orch -.->|"a step fails"| comp
```

> **Boundary check:** An outbox makes **one** service honest. A saga makes **several** services agree, eventually. Two-phase commit makes them agree immediately, by locking, and almost never works across cloud services.

> 🔗 **Deep dive:** The outbox mechanics are already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you).

### CQRS vs event sourcing

They're often taught together, so people assume they're one pattern. They answer different questions.

| | CQRS | Event sourcing |
|---|---|---|
| **What it changes** | **How** you read and write: two models | **What** you store: events instead of current state |
| **Needs the other?** | No. CQRS with an ordinary state-stored write side is common and cheap | Almost always needs CQRS, because replaying events to answer a query is slow |
| **Main cost** | Read models are eventually consistent | Events are forever: versioning, snapshots, upcasting, erasure |
| **At NexusCommerce** | Supplier analytics and the catalogue read model | Himani's credit-limit ledger, and nothing else |

```mermaid
flowchart LR
  subgraph optA["CQRS only"]
    a1["Command"] --> a2["Azure SQL Database<br/>current state"]
    a2 -->|"outbox or change feed"| a3["Cosmos DB<br/>read model"]
  end
  subgraph optB["Event sourcing plus CQRS"]
    b1["Command"] --> b2["Event store<br/>append only"]
    b2 -->|"projection"| b3["Read model"]
    b2 -.->|"replay"| b4["Rebuilt state"]
  end
```

> **Boundary check:** CQRS is a read/write split; event sourcing is a storage decision. Adopt the first without the second freely. Adopt the second only where history **is** the product.

### API gateway vs BFF vs service mesh

| | API gateway | Backend for Frontend | Service mesh |
|---|---|---|---|
| **Traffic** | North-south: every client into the platform | North-south: one client experience | East-west: service to service |
| **Owner** | Platform team | The team that owns that client | Platform team |
| **Does** | Routing, auth offload, limits, versions | Shapes and aggregates data for one client | mTLS, retries, traffic splitting and telemetry between services |
| **Must not** | Hold business logic | Own business rules that belong to a domain | Know anything about the business |

```mermaid
flowchart LR
  mob["Buyer mobile app"]
  portal["Supplier portal"]
  fd["Azure Front Door"]
  apim["Azure API Management<br/>gateway"]
  subgraph bffs["BFFs, one per experience"]
    mbff["Mobile BFF"]
    pbff["Portal BFF"]
  end
  subgraph mesh["East-west, sidecar or mesh"]
    ord["Orders"]
    cat["Catalogue"]
  end
  mob --> fd
  portal --> fd
  fd --> apim
  apim --> mbff
  apim --> pbff
  mbff --> ord
  mbff --> cat
  pbff --> cat
  ord -.->|"mTLS"| cat
```

> **Boundary check:** The gateway serves **everyone** at the edge, a BFF serves **one experience** at the edge, and a mesh serves **services** inside. If your BFF is calculating prices, it has crossed its boundary.

> 🔗 **Deep dive:** Gateway and BFF basics are already covered in detail in [Services · Ch 7 · Gateways, APIs and discovery — What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do).

### Sidecar vs ambassador vs library

| | Library | Sidecar | Ambassador |
|---|---|---|---|
| **Runs** | Inside your process | A separate process next to each instance | A sidecar (or a shared proxy) for outbound calls |
| **Languages** | One implementation per language | Any language | Any language |
| **Extra latency** | None | A local hop | A local hop |
| **Upgrades** | Redeploy every service | The platform upgrades it, sometimes without asking (Dapr on Container Apps upgrades automatically and can't be pinned) | The platform or the owning team |
| **Best for** | A single-language fleet | Cross-cutting runtime concerns in a polyglot fleet | Legacy protocols, or client-side resilience towards one remote system |

> **Boundary check:** An ambassador is a sidecar with a job description: it represents your service to **one** outside world, such as LedgerPro. If the concern is the same in every language and every direction, it's a plain sidecar. If there's only one language, start with a library.

### Claim check vs valet key

Both exist because some payloads are too big. The difference is **who carries the bytes**.

| | Claim check | Valet key |
|---|---|---|
| **Problem** | The payload is too big for the **broker** | The payload is too big for your **API** |
| **Who moves the bytes** | Your services, through storage | The client, directly to or from storage |
| **The token** | A reference inside a message; the consumer reads with its own managed identity | A scoped, expiring token handed to the client (a user delegation SAS) |
| **Main risk** | Orphaned blobs; a reference that outlives its blob | A leaked token that works until it expires |

At NexusCommerce they compose in one flow:

```mermaid
sequenceDiagram
  participant P as Prerna's supplier app
  participant API as Upload API
  participant B as Blob Storage
  participant EG as Event Grid
  participant SB as Service Bus
  participant W as Catalogue worker
  P->>API: I want to upload a 200 MB catalogue
  API-->>P: user delegation SAS, write-only, 15 minutes
  P->>B: upload directly with the SAS
  B->>EG: blob created
  EG->>SB: message with the blob URL only
  SB->>W: claim check
  W->>B: read the blob with its managed identity
```

> **Boundary check:** Valet key is about the **client's** path to storage. Claim check is about the **broker's** path between services. And neither one scans the file: that's quarantine ([Chapter 12](#dp-ops-security)).

### Retry vs circuit breaker vs bulkhead

| | Retry | Circuit breaker | Bulkhead |
|---|---|---|---|
| **Assumes the failure is** | Brief | Lasting | Contagious |
| **Action** | Try again, later | Stop trying for a while | Contain the damage |
| **Alone, it causes** | A retry storm | Fast failures, but threads still pile up on slow calls unless a timeout cuts them | Contained, but still slow |

They belong in one pipeline, in a deliberate order. Here's the order the standard HTTP resilience handler in `Microsoft.Extensions.Http.Resilience` uses (check the docs for its current defaults):

```mermaid
flowchart LR
  req["Outgoing call"] --> rl["Rate limiter"]
  rl --> tt["Total timeout"]
  tt --> rt["Retry<br/>backoff and jitter"]
  rt --> cb["Circuit breaker"]
  cb --> at["Attempt timeout"]
  at --> dep["ShipWise"]
```

> **Boundary check:** Retry handles **blips**, the circuit breaker handles **outages**, the bulkhead handles **blast radius**, and the timeout makes all three possible. A breaker without a timeout still lets a 30-second ShipWise eat your thread pool.

> 🔗 **Deep dive:** Backoff, jitter and retry budgets are already covered in detail in [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Sharding vs partitioning vs index table

| | Partitioning | Sharding | Index table |
|---|---|---|---|
| **What it is** | Splitting data into parts, possibly on one server | Partitioning across servers or physical partitions | A secondary copy of keys, organised by another field |
| **Why** | Manageability, pruning, archiving | Scale beyond one machine | Make non-key queries cheap once you've sharded |
| **Cost** | Low | Shard-key lock-in, cross-shard queries, hot keys | Extra writes, eventual consistency, extra storage |

> **Boundary check:** In Cosmos DB, you choose the **logical** partition key and Cosmos DB manages the **physical** partitions: it's sharding with the plumbing done for you, except the one decision that matters. An index table doesn't fix a bad shard key; it makes one specific query cheap.

> 🔗 **Deep dive:** Shard keys and hotspots are already covered in detail in [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key).

### Geode vs deployment stamps vs active-active

| | Geode | Deployment stamps | Multi-region active-active |
|---|---|---|---|
| **Unit** | Many nodes over one shared, replicated data layer; any node serves anyone | Independent full copies, each serving a subset of tenants | Two or more regions taking live traffic at once |
| **Data** | Replicated globally, written in many places | Separate per stamp | Replicated, written in more than one region |
| **Main goal** | Latency for a global user base | Scale-out, tenant isolation, residency, blast radius | Availability: RTO close to zero |
| **Hard part** | Write conflicts | Tenant routing and fleet operations | Write conflicts and cost |

```mermaid
flowchart TB
  subgraph geo["Geode"]
    g1["Node EU"] -.->|"reads and writes"| gd["Cosmos DB<br/>multi-region writes"]
    g2["Node APAC"] -.->|"reads and writes"| gd
  end
  subgraph stamps["Deployment stamps"]
    s1["Stamp A<br/>tenants 1 to 400"] --> d1["Own data"]
    s2["Stamp B<br/>Trisha's chain"] --> d2["Own data"]
  end
  subgraph aa["Active-active pair"]
    r1["Region 1 live"] -.->|"replication both ways"| r2["Region 2 live"]
  end
```

> **Boundary check:** Stamps split **tenants**, a geode spreads **users**, and active-active doubles **regions**. They compose: each stamp can be active-passive across a region pair, and a geode is one way to build active-active.

### Hexagonal vs clean vs onion

| | Hexagonal | Clean | Onion |
|---|---|---|---|
| **Origin** | Alistair Cockburn, mid-2000s | Robert C. Martin, blog post 2012, book 2017 | Jeffrey Palermo, 2008 |
| **Core picture** | An inside and an outside, joined by ports and adapters | Concentric circles with one dependency rule | The domain model at the centre, layers around it |
| **Named layers** | None: just inside and outside | Entities, use cases, interface adapters, frameworks and drivers | Domain model, domain services, application services, infrastructure |
| **Reach for it when** | You need to swap or fake the outside world | You want explicit use-case classes | You design domain-model first |

> **Boundary check:** All three say one thing: **business rules don't depend on infrastructure**. Pick one vocabulary per codebase. A team arguing about which one it's using has stopped arguing about the domain.

### Strangler fig vs branch by abstraction vs anti-corruption layer

| | Strangler fig | Branch by abstraction | Anti-corruption layer |
|---|---|---|---|
| **Level** | System: reroute traffic | Code: swap behind an interface | Model: translate concepts |
| **Goal** | Replace a system | Replace a component | Protect your model; replacement is optional |
| **It's finished when** | The legacy system is switched off | The old implementation is deleted | Never, while you still integrate |

During the LedgerPro migration in [Chapter 6](#dp-strangler-acl), all three run at once:

```mermaid
flowchart LR
  inv["Invoicing domain"]
  port["Invoice ledger port<br/>branch by abstraction"]
  acl["Anti-corruption layer<br/>7Z becomes OnHold"]
  facade["Strangler facade<br/>routes per invoice type"]
  erp["LedgerPro"]
  newsvc["New ledger service"]
  inv --> port --> acl --> facade
  facade -->|"legacy slices"| erp
  facade -->|"migrated slices"| newsvc
```

> **Boundary check:** Strangler fig works at the **system** level, branch by abstraction at the **code** level and the ACL at the **model** level. A strangler without an ACL lets "7Z" escape into the new system.

> 🔗 **Deep dive:** Strangler fig basics are already covered in detail in [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

## Decision trees

Seven trees, one per family of decisions. Start at the top question and be honest about the answers.

### 1. Structuring the inside

```mermaid
flowchart TB
  q1{"Rules worth testing<br/>without a database?"}
  lay["Layered or vertical slices<br/>keep it simple"]
  q2{"Outside systems<br/>change under you?"}
  hex["Hexagonal<br/>ports and adapters"]
  q3{"Long life and several<br/>delivery mechanisms?"}
  clean["Clean or onion<br/>with use cases"]
  q4{"More than one team<br/>in the codebase?"}
  mm["Modular monolith<br/>plus architecture tests"]
  tidy["A tidy monolith"]
  q5{"A module needs its own<br/>scale or deploy cadence?"}
  ext["Extract that module<br/>Chapter 6"]
  q1 -->|"no, mostly CRUD"| lay
  q1 -->|"yes"| q2
  q2 -->|"yes"| hex
  q2 -->|"rarely"| q3
  q3 -->|"yes"| clean
  q3 -->|"no"| hex
  hex --> q4
  clean --> q4
  q4 -->|"yes"| mm
  q4 -->|"no"| tidy
  mm --> q5
  q5 -->|"yes, measured"| ext
```

### 2. Choosing a distributed transaction strategy

```mermaid
flowchart TB
  a{"Does the change touch<br/>more than one database?"}
  local["Local ACID transaction<br/>plus outbox for events"]
  b{"Could one service own<br/>the whole invariant?"}
  redraw["Redraw the boundary<br/>one aggregate owns it"]
  c{"Do all participants share<br/>a transaction coordinator?"}
  tpc["2PC is possible<br/>but blocks on failure"]
  d{"How many steps, and who<br/>must see progress?"}
  chor["Choreographed saga<br/>events plus outbox"]
  orch["Orchestrated saga<br/>Durable Functions"]
  comp["Idempotent compensations<br/>pivot step placed last"]
  a -->|"no"| local
  a -->|"yes"| b
  b -->|"yes"| redraw
  b -->|"no"| c
  c -->|"yes, rare"| tpc
  c -->|"no, the normal case"| d
  d -->|"two or three, simple"| chor
  d -->|"four or more, or audited"| orch
  chor --> comp
  orch --> comp
```

### 3. Splitting reads from writes

```mermaid
flowchart TB
  r1{"Do reads hurt writes or<br/>need a different shape?"}
  one["One model<br/>indexes and a cache"]
  r2{"Would a read replica<br/>or index fix it?"}
  rep["Read replica or<br/>covering index"]
  cq["CQRS with a read model"]
  r3{"Need history, replay<br/>or temporal queries?"}
  st["State-stored writes<br/>projections via outbox"]
  aud["Audit or temporal table"]
  es["Event sourcing<br/>for that aggregate only"]
  r1 -->|"no"| one
  r1 -->|"yes"| r2
  r2 -->|"yes"| rep
  r2 -->|"no"| cq
  cq --> r3
  r3 -->|"no"| st
  r3 -->|"only an audit trail"| aud
  r3 -->|"yes, for this aggregate"| es
```

### 4. Integrating legacy

```mermaid
flowchart TB
  l0{"Is there a test safety net?"}
  char["Characterisation tests first"]
  l1{"Is the thing you're replacing<br/>inside your own codebase?"}
  bba["Branch by abstraction<br/>plus feature flags"]
  l2{"Replacing it, or<br/>living with it?"}
  acl["Anti-corruption layer"]
  amb["Ambassador for an<br/>awkward protocol"]
  l3{"Can you intercept its<br/>traffic at a seam?"}
  sf["Strangler fig<br/>slice by slice, with an ACL"]
  seam["Create the seam first<br/>branch by abstraction in callers"]
  l0 -->|"no"| char
  char --> l1
  l0 -->|"yes"| l1
  l1 -->|"yes"| bba
  l1 -->|"no, an external system"| l2
  l2 -->|"living with it"| acl
  acl -.->|"if SOAP or legacy protocol"| amb
  l2 -->|"replacing it"| l3
  l3 -->|"yes"| sf
  l3 -->|"no"| seam
  seam --> sf
```

> 🔗 **Deep dive:** Characterisation tests with agents are already covered in detail in [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

### 5. Edge choices

```mermaid
flowchart TB
  e1{"Who is calling?"}
  fd["Azure Front Door<br/>TLS, WAF, caching, global routing"]
  apim["Azure API Management<br/>keys, JWT, quotas, versions"]
  e2{"Do client types need<br/>different shapes?"}
  bff["One BFF per<br/>client experience"]
  e3{"Chatty screens over<br/>slow networks?"}
  agg["Gateway aggregation"]
  route["Gateway routing<br/>and offloading only"]
  e4{"Polyglot services needing<br/>mTLS everywhere?"}
  side["Dapr sidecars or a mesh"]
  lib["Libraries plus<br/>platform ingress"]
  e1 -->|"browsers and apps"| fd
  fd --> apim
  e1 -->|"partners via APIs"| apim
  apim --> e2
  e2 -->|"yes"| bff
  e2 -->|"no"| e3
  e3 -->|"yes"| agg
  e3 -->|"no"| route
  e1 -->|"service to service"| e4
  e4 -->|"yes"| side
  e4 -->|"no"| lib
```

### 6. Resilience

```mermaid
flowchart TB
  f1{"What kind of failure?"}
  to["Timeout with a deadline<br/>always, first"]
  rt["Retry with backoff and jitter<br/>idempotent calls only"]
  cb["Circuit breaker<br/>plus a fallback"]
  bh["Bulkhead<br/>separate pools or queues"]
  th["Throttling at the gatekeeper"]
  ar["Async request-reply<br/>or a queue"]
  bud["One retry layer<br/>with a budget"]
  fb["Degrade, serve cached<br/>or queue for later"]
  f1 -->|"slow responses"| to
  f1 -->|"brief blips"| rt
  f1 -->|"down for minutes"| cb
  f1 -->|"one dependency starves others"| bh
  f1 -->|"too many callers"| th
  f1 -->|"work too slow for HTTP"| ar
  rt --> bud
  cb --> fb
```

### 7. Global scale

```mermaid
flowchart TB
  g1{"Why go multi-region?"}
  g2{"What RTO does the<br/>business really need?"}
  bk["Backup and restore<br/>or pilot light"]
  ap["Active-passive<br/>warm standby"]
  aa["Active-active<br/>choose a conflict strategy first"]
  g3{"Can reads be a little stale<br/>and writes go home?"}
  rr["Read replicas,<br/>home-region writes"]
  geo["Geode on Cosmos DB<br/>multi-region writes"]
  st["Deployment stamps<br/>per region or tenant group"]
  fdr["Azure Front Door<br/>routes each tenant to its stamp"]
  g1 -->|"survive a region outage"| g2
  g2 -->|"hours"| bk
  g2 -->|"minutes"| ap
  g2 -->|"near zero"| aa
  g1 -->|"latency for far users"| g3
  g3 -->|"yes"| rr
  g3 -->|"no"| geo
  g1 -->|"residency or noisy tenants"| st
  st --> fdr
```

> 🔗 **Deep dive:** RTO, RPO and the DR strategies are already covered in detail in [System Design · Ch 11 · Multi-region and disaster recovery — The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof).

## Complexity budget

Every pattern spends some of your team's **complexity budget**: things to learn, run, monitor and debug at 3 a.m. Spend it where the benefit is high, and make every expensive pattern earn its place with a crisis.

The two charts below place each pattern by complexity (left to right) and benefit (bottom to top). **The placements are judgement**, for a platform like NexusCommerce in year 3 with several domain teams. Your context will move the dots.

```mermaid
quadrantChart
  title Inside and data patterns, judgement placements
  x-axis Low complexity --> High complexity
  y-axis Low benefit --> High benefit
  quadrant-1 Earn it with a crisis
  quadrant-2 Cheap wins to use early
  quadrant-3 Fine where it fits
  quadrant-4 Avoid unless forced
  Modular monolith: [0.40, 0.92]
  Hexagonal core: [0.34, 0.74]
  Clean architecture: [0.44, 0.66]
  Transactional outbox: [0.22, 0.84]
  Orchestrated saga: [0.72, 0.84]
  Choreographed saga: [0.60, 0.36]
  CQRS read model: [0.58, 0.72]
  Event sourcing for a ledger: [0.70, 0.60]
  Event sourcing everywhere: [0.74, 0.22]
  Two phase commit: [0.84, 0.08]
  Sharding: [0.86, 0.58]
  Index table: [0.40, 0.44]
  Static content hosting: [0.16, 0.60]
```

```mermaid
quadrantChart
  title Edge, runtime and global patterns, judgement placements
  x-axis Low complexity --> High complexity
  y-axis Low benefit --> High benefit
  quadrant-1 Earn it with a crisis
  quadrant-2 Cheap wins to use early
  quadrant-3 Fine where it fits
  quadrant-4 Avoid unless forced
  Timeouts: [0.12, 0.87]
  Retry with jitter: [0.18, 0.70]
  Circuit breaker: [0.30, 0.62]
  Bulkhead: [0.44, 0.56]
  Health endpoints: [0.15, 0.78]
  External configuration: [0.34, 0.84]
  Valet key: [0.27, 0.92]
  Claim check: [0.20, 0.56]
  API gateway: [0.42, 0.72]
  BFF per client: [0.60, 0.54]
  Service mesh: [0.88, 0.24]
  Deployment stamps: [0.78, 0.74]
  Active active writes: [0.76, 0.40]
```

How to spend the budget:

- **Top-left first.** Timeouts, health endpoints, valet keys, an outbox and a hexagonal core are cheap and pay back almost immediately. Most teams under-invest here.
- **Top-right needs a ticket.** Orchestrated sagas, deployment stamps, sharding and event sourcing for a ledger are worth it only with a named crisis, an owner, a dashboard and a runbook before they ship.
- **Bottom-right needs a veto.** "Event sourcing everywhere", two-phase commit across cloud services, a service mesh for six services and active-active writes without a conflict plan cost more than they return.
- **Re-plot every year.** A pattern can drift right as the team that understood it leaves. Darshan's saga is cheap while Darshan is on the team.

## Anti-pattern quick list

| # | Anti-pattern | The smell | The one-line fix | Chapter |
|---|---|---|---|---|
| 1 | **Big-bang rewrite** | "We'll switch over when the new system is finished" | Strangler fig plus an ACL, one slice at a time | [6](#dp-strangler-acl) |
| 2 | **Distributed monolith** | Services that must deploy together | Merge them back, or decouple with events and stable contracts | [2](#dp-modular-monolith-ddd), [13](#dp-selection-matrix) |
| 3 | **Shared database across services** | Orders queries Inventory's tables | Database per service; read through APIs, events or read models | [2](#dp-modular-monolith-ddd) |
| 4 | **Business rules in stored procedures** | A discount can't be tested without a database | Move rules into the domain core behind ports | [1](#dp-layered-hexagonal-clean) |
| 5 | **Vendor SDK leakage** | One PayRail upgrade touches 40 files | Wrap the SDK in an adapter behind a port | [1](#dp-layered-hexagonal-clean) |
| 6 | **Layer lasagne** | Interfaces for everything, four projects per feature | Ports only where something varies or needs faking | [1](#dp-layered-hexagonal-clean) |
| 7 | **Generic repository** | `IRepository<T>` over every table | One repository per aggregate root, or use the `DbContext` directly | [2](#dp-modular-monolith-ddd) |
| 8 | **Dual write** | Save to the database, then publish, and hope | Transactional outbox | [3](#dp-saga) |
| 9 | **Event spaghetti** | Seven handlers, and nobody can say what happens next | Orchestrate any flow longer than a few steps | [3](#dp-saga) |
| 10 | **Compensation as an afterthought** | Credit stays held for three days after a failed checkout | Design compensations, pivot step and timeouts with the happy path | [3](#dp-saga) |
| 11 | **CQRS everywhere** | Two models for a settings screen | CQRS only in contexts where reads and writes diverge | [4](#dp-cqrs-event-sourcing) |
| 12 | **Event-sourcing CRUD** | Event-sourced catalogue admin screens | State storage plus an audit table | [4](#dp-cqrs-event-sourcing) |
| 13 | **Hot or fan-out partition key** | Supplier queries visit every partition; one whale tenant fills one partition | Hierarchical partition key, or an index table | [5](#dp-sharding-index-static) |
| 14 | **App servers serving files** | Images and PDFs eat API capacity | Static content hosting plus a CDN | [5](#dp-sharding-index-static) |
| 15 | **Legacy model leakage** | Status "7Z" appears in new code | Anti-corruption layer at every touchpoint | [6](#dp-strangler-acl) |
| 16 | **Fat gateway** | Pricing logic in API Management policies | Keep the gateway to routing, offloading and limits | [7](#dp-gateway-bff) |
| 17 | **BFF per screen** | Twelve BFFs, each with copies of business rules | One BFF per client experience, rules stay in domains | [7](#dp-gateway-bff) |
| 18 | **Nanoservices** | Forty idle containers | Consolidate workloads with matching profiles | [8](#dp-sidecar-ambassador) |
| 19 | **Double retries** | The sidecar and the library both retry | Retry at exactly one layer | [8](#dp-sidecar-ambassador), [9](#dp-resilience) |
| 20 | **No timeouts** | One slow dependency starves the thread pool | Explicit timeouts on every remote call, with deadlines | [9](#dp-resilience) |
| 21 | **Retry storm** | Load triples during an outage | Jitter, budgets and a circuit breaker | [9](#dp-resilience) |
| 22 | **Big payloads on the bus** | A 200 MB CSV through Service Bus | Claim check | [10](#dp-claim-check-async) |
| 23 | **Long-running synchronous HTTP** | Four-minute requests timing out | Asynchronous request-reply | [10](#dp-claim-check-async) |
| 24 | **Uploads through the API** | API servers streaming gigabytes | Valet key, plus quarantine | [10](#dp-claim-check-async), [12](#dp-ops-security) |
| 25 | **Active-active by default** | Two write regions and no conflict plan | Active-passive unless the RTO proves otherwise | [11](#dp-geode-stamps) |
| 26 | **Shared-everything multi-tenancy** | One tenant's promotion slows everyone | Deployment stamps and per-tenant throttling | [11](#dp-geode-stamps), [12](#dp-ops-security) |
| 27 | **Liveness checks the database** | A database blip restarts the whole fleet | Shallow liveness; dependencies in readiness only | [12](#dp-ops-security) |
| 28 | **Scattered configuration and secrets** | Secrets in pipelines and app settings | App Configuration plus Key Vault references | [12](#dp-ops-security) |
| 29 | **Pattern by résumé** | "We need Kafka and a mesh" with no crisis | Ask the ten questions below | [13](#dp-selection-matrix) |

## The 10 questions before adding any pattern

These are the questions the NexusCommerce architecture review board asks of every proposal. Each one has a person in the room who'll ask it if you don't.

1. **What crisis does this fix, in numbers?** Name the incident, the metric or the deadline. "It's best practice" isn't an answer. *(Vaibhav)*
2. **What's the cheapest thing that might work instead?** An index, a timeout, a cache, a module boundary, a bigger SKU for a month. *(Vaibhav)*
3. **Where does it stop?** Write the boundary in one sentence: which bounded context, which aggregate, which traffic. *(You)*
4. **What consistency are we giving up, and who'll notice?** Say it in the business's words: "the supplier dashboard can be up to a minute behind". *(Lavanya)*
5. **Who runs it at 3 a.m.?** Which dashboard, which alert, which runbook, which on-call rota. *(Charu)*
6. **What does it cost, and can an auditor follow it?** Infrastructure, licences, people's time, and the audit trail. *(Himani)*
7. **How do we test it, including when it fails?** Unit, contract and failure-injection tests, locally and in a stamp. *(Darshan)*
8. **How do we trace one request through it?** Correlation IDs and trace context across every new hop and queue. *(Charu)*
9. **Could Ritesh explain it, and change it safely?** If only one person understands it, it's a risk, not a pattern. *(Ritesh)*
10. **How do we undo it?** What's the exit, how long would it take, and what data would need migrating? *(Vaibhav)*

Write the answers down. A one-page proposal is enough:

```text
Pattern proposal: <pattern name>
Crisis:           <incident or metric, with numbers>
Cheaper options:  <what we tried or ruled out, and why>
Boundary:         <the one sentence: where it applies and where it stops>
Consistency:      <what becomes eventual, in business words>
Operations:       <owner, dashboards, alerts, runbook>
Cost and audit:   <infrastructure, licences, people, audit trail>
Testing:          <unit, contract, failure injection>
Tracing:          <how context crosses every new hop>
Exit:             <how we would remove it, and how long it takes>
Decision:         <accepted, rejected or deferred, by whom, when>
```

> **Try this yourself:** Take the last pattern your team added. Fill in this template for it after the fact. If you can't answer questions 1, 3 and 10, put it on the agenda for your next architecture review.

## Sources

- Microsoft Azure Architecture Center, "Cloud design patterns" catalogue and the individual pattern pages (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn, "Build resilient HTTP apps" for `Microsoft.Extensions.Http.Resilience`, and the Polly v8 documentation (pollydocs.org).
- Microsoft Learn: Azure Durable Functions and the Durable Task Scheduler; Azure Service Bus; Azure Cosmos DB partitioning, change feed and multi-region writes; Azure Front Door; Azure API Management policies; Blob Storage user delegation SAS; Azure App Configuration; Dapr on Azure Container Apps (learn.microsoft.com).
- Dapr documentation (docs.dapr.io).
- Martin Fowler, bliki: "StranglerFigApplication", "BranchByAbstraction", "CQRS", "EventSourcing", "BoundedContext" (martinfowler.com/bliki).
- Eric Evans, *Domain-Driven Design* (Addison-Wesley, 2003); Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley, 2013).
- Alistair Cockburn, "Hexagonal Architecture" (alistair.cockburn.us); Robert C. Martin, *Clean Architecture* (Prentice Hall, 2017); Jeffrey Palermo, "The Onion Architecture" (jeffreypalermo.com, 2008).
- Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io.
- Hector Garcia-Molina and Kenneth Salem, "Sagas", Proceedings of ACM SIGMOD (1987).
- Michael Nygard, *Release It!* (Pragmatic Bookshelf, 2nd edition, 2018).
