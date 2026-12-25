---
title: Chapter 13 · The architect's pattern selection matrix and anti-pattern guide
track: Design Patterns
date: 2026-12-02
summary: In year 4, the architecture review board turns twelve chapters of patterns into one selection matrix, five worked combinations, a map of patterns that fight each other, and 34 anti-patterns (common mistakes) with the fix for each.
---

The design review is almost over, and everybody likes the diagram. Then Seema from finance asks, "What happens if we leave this box out?" Nobody answers. After this chapter you can. You pick the few patterns that a problem really needs, and you see which ones fight each other.

## Learning objectives

After reading this page, you'll be able to:

- Start from a problem and find a matching pattern
- Weigh the cost and limit of each pattern
- Spot pattern pairs that work against each other
- Recognise common anti-patterns and fix them
- Prepare for an architecture review

## In short

Knowing forty patterns is the easy part. The architect's real job is different:

- choose the two or three that a problem really needs;
- combine them so they do not fight;
- find the ones that got in without anyone asking.

This chapter gives you:

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

- one **selection matrix** (comparison table) for every pattern in this track and the rest of Microsoft's catalogue. It goes: problem → pattern → complexity cost → consistency model → hard boundary → Azure service;
- five **worked combinations** from NexusCommerce;
- the **pattern pairs** that help or fight each other;
- **34 anti-patterns** (common mistakes), each with its sign, cause and fix;
- the questions an architecture review board asks, and a **complexity budget** (a limit on added parts) to keep everyone honest.

## Words you need

| Word | Simple meaning |
|---|---|
| ARB | Architecture review board: senior engineers who review big decisions |
| Pattern | A known, reusable way to solve a design problem |
| Anti-pattern | A common way of doing it that causes harm |
| Complexity cost | The extra parts, code and support work you must carry |
| Consistency model | How fresh the data looks to a user |
| Eventual consistency | Reads catch up after a short delay |
| Hard boundary | The point where a pattern stops helping and starts hurting |
| Idempotent | Safe to repeat: the result is the same |
| Saga | A chain of steps across services, with undo actions |
| CQRS | Separate models for writing and reading data |
| Projection | A read copy of data, built from events |
| Deployable | One thing you can release on its own |
| Lockstep | Several services must be released together |

## The architectural crisis

Every part of this system had a good reason once. The question is which parts still have one.

### Tuesday, 08:50: the poster with forty-one boxes

It is year 4. NexusCommerce now sells in three geographies. Mary's hardware chain alone orders from 600 suppliers. Geeta's paint company has grown from 40 products to 900.

You have called the first formal **architecture review board** (ARB). An ARB is a small group of senior engineers who review decisions that are expensive to undo.

Kiran printed the current architecture diagram on large A1 paper and stuck it on the wall:

- 41 deployable services;
- 11 deployment stamps across the home region, the EU and APAC;
- 6 domain teams;
- 212 Service Bus topics and subscriptions.

Nobody can read it from more than a metre away.

Vikram opens the meeting. *"Four years ago I could draw our architecture on a napkin. Now I need a poster. Before anyone says it: nobody says 'rewrite'."*

### 09:05: the quarter's incident list

Kiran reads out the six incidents that led to this meeting.

1. **Release 4.12, 23:40.** The team changed the credit limit from whole units to decimals. Seven services had to be released together. Two went back to the old version; five did not. Checkout was down for 2 hours 50 minutes, and 312 of Mary's orders were stuck.
2. **The renamed field.** `OrderChanged` has 23 subscribers, and nobody owns the list. Someone renamed `supplierRef` to `supplierId`. The supplier payout read model (projection) broke without any warning for two days. Geeta's payout statement showed zero. Finding every subscriber needed a text search (grep) across nine repositories.
3. **The bank details that "went back".** The admin screens for supplier sign-up were built with CQRS and a read model "to match the house style". The delay of the read model reached 40 seconds. Geeta updated her bank details, saw the old ones after a refresh, and typed them in again. This started two compliance checks again and froze her payout for a week.
4. **The rename that took a whole sprint.** The catalogue admin was event-sourced (stored as a list of events) in year 2. It now holds 19 million events for 240,000 products. Renaming one field took a sprint of upcasters (code that converts old event versions into new ones). Rebuilding the search projection takes six hours.
5. **The ShipWise brownout (partial outage).** Polly tried again three times in the Orders service. Dapr's resiliency policy tried again three times in the sidecar. Service Bus delivered again up to ten times. That is up to 90 attempts for one shipment booking. ShipWise limited NexusCommerce's rate for an hour.
6. **The forgotten stamp.** One APAC stamp still runs .NET 8, whose support ended on 10 November. The stamp templates had slowly become four different versions across 11 stamps.

Vivek adds a seventh, without being asked. *"The LedgerPro anti-corruption layer is 46,000 lines now. It has its own status code table that nobody dares to touch. We built a wall to keep LedgerPro out. Now the wall is the legacy."*

Seema has one question. *"Cloud spending is up 38% year on year. Order volume is up 12%. Which of these boxes am I paying for that we do not need?"*

Divya has another. *"Every time I ask for a new contract-price rule, I am told it touches 'the pricing saga'. Pricing is not a saga. It is a calculation."*

Rohan speaks quietly. *"I added the third retry layer. The ticket said 'make shipment booking more reliable'."*

> **Aha!** Rohan did exactly what the ticket asked. Nothing in the code, the dashboards or the docs showed him the two retry layers that already existed. This is a failure of the architecture, not of a junior developer. Good architecture makes earlier decisions *visible*.

### 09:40: the diagnosis

Amit disagrees. *"Every one of these patterns solved a real problem on the day we added it."*

*"That is exactly the point,"* you say. *"Every pattern solved a problem. None came with a written limit, or a date to check if it was still worth its cost. Patterns rarely fail because they are wrong. They fail because people use them outside their limit, or because they meet another pattern that nobody planned for."*

This is how the trouble grew, one sensible decision at a time:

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

> **Every pattern pays rent** (it must be worth its cost). A proposal names the problem in numbers, the pattern and its complexity cost. It names the consistency model that users will see, and the hard boundary where it stops working. It also names the Azure service and who runs it.

Those six items became the six columns of the matrix below. By lunchtime, the ARB had a list of what to keep, what to remove and what never to do again.

## The selection matrix

Start with the problem column, then read across to the cost, the limit and the Azure service.

> [!TIP]
> If your problem is not in the first column, you probably don't need a new pattern.

### How to read it

Each row starts from a **problem**, never from a pattern.

- **Complexity cost** is the extra parts, code and on-call work that the pattern adds. **Low** means a library or a setting. **Medium** means a new component, or a rule every team must follow. **High** means new infrastructure, new ways to fail and new skills. **Very high** means it changes how the whole platform behaves.
- **Consistency model** is what a *user* sees. "Strong" means every read shows the latest write. "Eventual" means reads catch up after a delay. "n/a" (not applicable) means the pattern does not change data consistency.
- **Hard boundary** is the point where the pattern stops helping and starts hurting.
- **Azure service** is the usual choice on Azure. It is not the only one.

For example, Geeta saves a new bank account and opens the page again. With "strong", she always sees the new account. With "eventual", she can still see the old one for some seconds.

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

These patterns live inside one deployable (one release unit). They are the cheapest to add and the cheapest to remove. So start here.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A small team needs simple separation and new people must learn fast | **Layered (n-tier)** · [Ch 1](#dp-layered-hexagonal-clean) | Low | Strong (one database transaction) | Fails when business rules leak into the data layer and every change touches every layer | App Service + Azure SQL Database |
| Business rules are mixed with frameworks. Testing a discount needs a database. | **Hexagonal (ports and adapters)** · [Ch 1](#dp-layered-hexagonal-clean) | Low–Medium: an interface and an adapter for each outside dependency | Strong | Empty ceremony for CRUD screens with no rules. "A port for everything" doubles the code with no gain. | Any compute |
| A long-living business area where frameworks and vendors often change | **Clean architecture** · [Ch 1](#dp-layered-hexagonal-clean) | Medium: more projects and more mapping | Strong | Too many layers in a small service. Tiring mapping between almost identical models. | Any compute |
| Many developers in one codebase, unclear borders, modules reading each other's tables | **Modular monolith** · [Ch 2](#dp-modular-monolith-ddd) | Medium: module contracts and architecture tests | Strong inside a module. In-process events between modules. | Stops working when modules need their own scaling, release speed or technology | App Service or Container Apps; one Azure SQL Database with a schema per module |
| The same word means different things to different teams | **Bounded context** · [Ch 2](#dp-modular-monolith-ddd) | Medium: context maps and translation | Strong inside a context. Eventual between contexts. | It is a tool for language and ownership. It cannot fix a business that is unclear. | Used at design time. No service. |
| Rules that must always be true together, such as "outstanding orders never exceed the credit limit" | **Aggregate** · [Ch 2](#dp-modular-monolith-ddd) | Low–Medium | Strong inside one aggregate and one transaction | Big aggregates cause writers to wait for each other. Rules across aggregates need a saga or a process. | Azure SQL Database row group, or one Cosmos DB logical partition |

> **Boundary check:** structural patterns organise code. They do not make anything faster, more available or able to grow more. If the problem is load, look further down the matrix.

### Distributed data and transactions

Most of NexusCommerce's pattern cost was here. Read the "Consistency model" column twice.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| One business action covers several services, and there is no distributed transaction | **Saga, orchestrated** (one controller) · [Ch 3](#dp-saga) | High: orchestrator, compensations, saga state | Eventual. Isolation only through semantic locks, such as a "held" status. | Cannot undo what cannot be undone. Steps after the pivot (point of no return) must be safe to retry, not to undo. | Durable Functions (isolated worker) with the Durable Task Scheduler; Service Bus |
| The same, but few steps, one team, and nobody needs the whole picture | **Saga, choreographed** (services react to each other) · [Ch 3](#dp-saga) | Medium at first, High later | Eventual | After four or five steps or two teams, the flow exists only in people's heads | Service Bus topics; Event Grid |
| A finished step must be undone | **Compensating transaction** (an undo action) · [Ch 3](#dp-saga) | Medium | Eventual. A compensation is a new business action, not a rollback. | Emails, shipped pallets and finished payments cannot be taken back | Durable Functions activities |
| A database write and a message publish must both happen, or neither | **Transactional outbox and inbox** · [Ch 3](#dp-saga) | Medium: a table, a relay, an idempotent consumer | At-least-once delivery plus idempotent handling, so effectively once | No order across aggregates. The relay is one more thing to run and watch. | Azure SQL Database plus a relay; Cosmos DB change feed; the Dapr outbox |
| Reads and writes are very different in shape or amount | **CQRS** · [Ch 4](#dp-cqrs-event-sourcing) | Medium–High | Eventual between the write model and the read model | Users may not see their own changes unless you design for it. Pure cost for CRUD. | Azure SQL Database for writes; Cosmos DB or Azure AI Search for reads |
| The history *is* the business: audit, "what was true at 14:03?", replaying decisions | **Event sourcing** · [Ch 4](#dp-cqrs-event-sourcing) | Very high: event versions, projections, snapshots | Strong per stream (optimistic concurrency). Eventual for projections. | Not for CRUD. Erasing data needs crypto-shredding (destroying the key). Every query needs a projection. | Cosmos DB as an event store; Marten on PostgreSQL |
| An expensive kind of query is needed often | **Materialized view** (a stored ready answer) · [Ch 4](#dp-cqrs-event-sourcing) | Medium | Eventual | One view for each kind of query. Rebuilding costs time and throughput. | Cosmos DB change feed plus Azure Functions |
| Data or write load is bigger than one server | **Sharding** (splitting data) · [Ch 5](#dp-sharding-index-static) | High: routing, rebalancing, queries across shards | Strong inside a shard. Anything across shards is eventual or a saga. | Transactions across shards. Hot keys. Resharding is a project. | Cosmos DB partitions and hierarchical partition keys; Azure SQL elastic database tools |
| Queries by a field that is not the partition key ask every partition | **Index table** · [Ch 5](#dp-sharding-index-static) | Medium | Eventual when updated in the background | One more copy to keep in step. More writes. | A second Cosmos DB container fed by the change feed |
| App servers serve images and PDFs | **Static content hosting** · [Ch 5](#dp-sharding-index-static) | Low | Eventual (cache lifetime) | Private files, or files per buyer, need a valet key or sign-in, not a public URL | Blob Storage static website + Azure Front Door |

> 🔗 **Deep dive:** To learn how the outbox works in detail, see [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write). For choosing a shard key, see [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key). This chapter only places them in the matrix.

### Integration, decomposition and the edge

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A legacy (old) system must be replaced without a big-bang rewrite | **Strangler fig** · [Ch 6](#dp-strangler-acl) | High over time: two systems run side by side | Two sources of truth during the move. Compare and fix them. | Needs a place to route calls. An "eternal strangler" never finishes. | Azure API Management or Azure Front Door routing |
| A part inside a codebase must be replaced while the team keeps releasing | **Branch by abstraction** · [Ch 6](#dp-strangler-acl) | Low–Medium | Strong (in-process) | Needs an abstraction seam (a swap point) in the code. Does not cross processes. | Feature flags in App Configuration |
| An outside model (status "7Z", three-letter customer codes) leaks into new code | **Anti-corruption layer** (a translator) · [Ch 6](#dp-strangler-acl) | Medium | Adds delay if the translation runs in the background | Becomes the new legacy as soon as it holds business rules | Container Apps or Azure Functions; Service Bus |
| One public entry point must reach many services | **Gateway routing** · [Ch 7](#dp-gateway-bff) | Low–Medium | n/a | A gateway with business logic is a god service (does everything) | Azure API Management; Azure Front Door |
| A mobile screen makes 11 calls over 4G | **Gateway aggregation** (combine calls) · [Ch 7](#dp-gateway-bff) | Medium | Mixed. Partial replies are possible. | The combining logic grows and ties the gateway to screens | Azure API Management `send-request`, or a BFF |
| TLS, JWT checks and certificates are repeated in every service | **Gateway offloading** · [Ch 7](#dp-gateway-bff) | Low | n/a | Offload sign-in checks, not permission checks that need business data | Azure API Management; Azure Front Door; Application Gateway |
| Different clients need different data shapes | **Backends for Frontends (BFF)** · [Ch 7](#dp-gateway-bff) | Medium: one per kind of client | Combined reads, usually eventual | A BFF per screen, or one BFF for every client, misses the point | Container Apps or App Service, behind Azure API Management |
| Retries, mTLS and secrets are built again in C#, Node and Python | **Sidecar** (a helper container) · [Ch 8](#dp-sidecar-ambassador) | Medium: a second container per replica | n/a | An extra network step, and both live and die together. Tiny services pay a big price. | Dapr on Container Apps; AKS |
| An old client needs modern connections (TLS, retries, routing) that it cannot do itself | **Ambassador** (a helper that makes calls for it) · [Ch 8](#dp-sidecar-ambassador) | Low–Medium | n/a | A shared ambassador becomes a single point of failure | A sidecar container on Container Apps or AKS |
| Forty tiny containers do nothing and cost money | **Compute resource consolidation** (packing them together) · [Ch 8](#dp-sidecar-ambassador) | Low | n/a | Shared fate and noisy neighbours. You lose the bulkhead you had. | Container Apps environments; App Service plans |

> 🔗 **Deep dive:** To learn gateway and BFF basics in detail, see [Services · Ch 7 · Gateways, APIs and discovery — What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do). For strangler basics, see [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

### Resilience

Rohan reads the second row and looks up. *"Retry costs 'Low'. So why did it cost us an hour with ShipWise?"*

*"Read the cell to the end,"* says Kiran. *"Low alone, high when layered. We had three layers."*

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A request hangs and holds a thread | **Timeout** · [Ch 9](#dp-resilience) | Low | n/a | Timeouts must get shorter as you go down the call chain, or the caller gives up first | Polly v8 timeout strategy; `HttpClient` |
| Short-lived faults: a small problem, a failover, a 503 | **Retry with backoff and jitter** (growing, random waits) · [Ch 9](#dp-resilience) | Low alone; High when layered | n/a, but needs idempotency | Retries multiply across layers. Never retry a call that is not safe to repeat, without a key. | Polly v8 via `Microsoft.Extensions.Http.Resilience`; Azure SDK retries |
| A dependency is failing or slow, and calls keep piling up | **Circuit breaker** · [Ch 9](#dp-resilience) | Medium | n/a | Without a fallback it only fails faster. Tune it for each dependency. | Polly v8 circuit breaker; Dapr resiliency policies |
| One slow dependency uses every thread and connection | **Bulkhead** (separate limits) · [Ch 9](#dp-resilience) | Medium | n/a | Too many small parts waste capacity | Polly concurrency limiter; separate Container Apps or consumer pools |

> 🔗 **Deep dive:** To learn retry basics in detail, and why retries cause outages, see [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Cloud-native scale

*"We sell in three geographies,"* says Divya. *"So we need a geode, don't we?"*

*"For the catalogue, maybe,"* says Amit. *"For Mary's credit, no. Two regions could spend the same credit in the same second. Which one is right?"*

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| A payload is too big for the broker | **Claim check** · [Ch 10](#dp-claim-check-async) | Low–Medium | Eventual. The blob and the message must agree. | Orphaned blobs. The blob must live longer than the message and its dead-letter copy. | Blob Storage + Service Bus or Event Grid |
| Work takes minutes, but HTTP clients give up in seconds | **Asynchronous request-reply** · [Ch 10](#dp-claim-check-async) | Medium | Eventual. The client polls a status URL. | Clients must poll or accept a callback. You need a status store. | Durable Functions HTTP API (202 plus a status URL) |
| Big uploads and downloads pass through the API servers | **Valet key** · [Ch 10](#dp-claim-check-async) | Low | n/a | Leaked tokens. Scope and expiry must be strict. You cannot check content on the way. | Blob Storage user delegation SAS |
| Users around the world need fast replies from any region | **Geode** · [Ch 11](#dp-geode-stamps) | Very high | Eventual across regions, with conflict handling | Writes at the same time clash. Money needs one writer. | Cosmos DB multi-region writes + Azure Front Door |
| You need units you can add, separate tenants and a small blast radius | **Deployment stamps** · [Ch 11](#dp-geode-stamps) | High: you now run many copies | Strong inside a stamp. Eventual across stamps. | Too many stamps. Shared global services remove the separation. | Bicep templates; Azure Front Door; per-stamp Container Apps, Cosmos DB and Service Bus |
| A region outage must not stop writes | **Multi-region active-active** · [Ch 11](#dp-geode-stamps) | Very high | Eventual or with conflicts resolved. Cosmos DB's Strong level is not available with multi-region writes. | Conflicts on money and stock. Cost doubles or more. | Cosmos DB multi-region writes; Azure Front Door |

> 🔗 **Deep dive:** To learn about multi-region data shapes and conflict handling in detail, see [System Design · Ch 11 · Multi-region and disaster recovery — Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree).

### Operations and security

Here, the small print in the "Hard boundary" column decides. For example, a limit of 100 calls a minute, counted in each of four instances, really allows 400.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| The public API is open directly to the services behind it | **Gatekeeper** · [Ch 12](#dp-ops-security) | Low–Medium | n/a | A gatekeeper that can be bypassed is only for show. It is also one more step to keep running. | Azure Front Door WAF + Azure API Management + Private Link |
| Buyers' staff want to sign in with their own company accounts | **Federated identity** · [Ch 12](#dp-ops-security) | Medium | n/a | Sign-in moves out; permission stays with you. An identity provider outage means nobody can sign in. | Microsoft Entra ID; Entra External ID |
| The load balancer cannot tell if an instance is healthy | **Health endpoint monitoring** · [Ch 12](#dp-ops-security) | Low | n/a | Deep checks that call dependencies cause chains of restarts. Separate liveness from readiness. | ASP.NET Core health checks; Front Door and Container Apps probes |
| Settings and secrets are spread across files and pipelines | **External configuration store** · [Ch 12](#dp-ops-security) | Low–Medium | Eventual (refresh time) | The store becomes a dependency at start-up. Flags without owners get old and stay. | App Configuration with Key Vault references |
| A client or tenant sends more than the service can handle | **Throttling** · [Ch 12](#dp-ops-security) | Low–Medium | Approximate counts | Limits per instance are not global limits. Always return 429 with `Retry-After`. | Azure API Management `rate-limit-by-key`; ASP.NET Core rate limiting |
| Uploaded files may carry malware | **Quarantine** · [Ch 12](#dp-ops-security) | Medium | Eventual: scan, then release | Scan delay, false alarms, and a release step that must not be skipped | Defender for Storage malware scanning + Event Grid (check the current feature names) |

### The rest of Microsoft's catalogue, briefly

This track does not give these patterns their own chapters. They are either covered in detail elsewhere on this site, or they are small, well-known building blocks.

| Problem | Pattern | Complexity cost | Consistency model | Hard boundary | Azure service |
|---|---|---|---|---|---|
| Data that is read often and changes rarely | **Cache-Aside** (look in the cache first) | Low | Eventual (time to live) | Stampedes (many reloads at once) on expiry. Old reads after writes. Never for reads that must be strong. | Azure Managed Redis; .NET `HybridCache` |
| One queue needs more throughput | **Competing Consumers** (many workers) | Low | At-least-once. Global order is lost. | Order needs sessions or partitions. A poison message (always fails) is retried for ever unless you dead-letter it. | Service Bus queues + KEDA scale rules |
| A job is a chain of separate processing steps | **Pipes and Filters** | Medium | Eventual | Long chains are hard to trace. Every step needs a contract. | Azure Functions; Service Bus; Durable Functions |
| Some messages are more urgent than others | **Priority Queue** | Low–Medium | n/a | Low-priority work can starve (never run) | Separate Service Bus queues, or subscriptions with filters |
| A sudden peak would overload a weak backend | **Queue-Based Load Leveling** (a queue absorbs the peak) | Low | Eventual | Useless when the caller needs the answer now. Watch the age of the queue. | Service Bus + KEDA |
| One event must reach many separate consumers | **Publisher/Subscriber** | Low–Medium | Eventual | Lists of subscribers with no owner turn into tangled events | Service Bus topics; Event Grid |
| Exactly one instance must control a job | **Leader Election** | Medium | Strong for the holder of the lease | Split brain without fencing tokens (numbers that block an old leader) | Blob Storage lease; Durable entities |
| Distributed steps need scheduling, watching and recovery | **Scheduler Agent Supervisor** | High | Eventual | Today a workflow engine mostly replaces it. Do not build your own. | Durable Functions; Durable Task Scheduler |
| Messages for one item must be in order, but items can run in parallel | **Sequential Convoy** | Medium | Ordered per key | A hot key blocks its whole session | Service Bus sessions |
| Two messaging systems must exchange messages | **Messaging Bridge** | Medium | At-least-once across the bridge | Brokers behave differently. Duplicates and lost headers. | Azure Functions or Logic Apps between brokers |
| Your own calls must stay under the other side's limit | **Rate Limiting** (client side) | Low–Medium | n/a | Many instances need one shared budget, not one limiter each | Polly rate limiter; a token bucket in Azure Managed Redis |

> 🔗 **Deep dive:** For cache-aside and how it fails, see [System Design · Ch 6 · Distributed caching — 6. Failure mode 1: the cache stampede (thundering herd)](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).
>
> For load levelling and sessions, see [Messaging · Ch 1 · Why messaging? — Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) and [Messaging · Ch 4 · Azure Service Bus — 6. Sessions: ordered sagas with built-in state](#messaging-service-bus/h-6-sessions-ordered-sagas-with-built-in-state).
>
> For token buckets, see [System Design · Ch 8 · Rate limiting and fault tolerance — Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket). For leader election with fencing, see [System Design · Ch 9 · IDs, locks, consensus and clocks — Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing).

> **Watch out!** Microsoft's catalogue lists **Throttling** and **Rate Limiting** as two separate patterns, and people mix them up. Throttling is the *server* protecting itself from callers. Rate limiting is the *client* keeping its own calls under someone else's limit. NexusCommerce needs both: APIM throttles buyers, and the ShipWise client limits its own rate.

### Pipes and Filters up close

**Pipes and Filters** splits one long job into small steps. Each step is a **filter**. The **pipes**, often queues, carry work from one filter to the next.

It matters when one block of code does everything. Then one slow step holds back the rest, and you must scale and release them all together.

**The everyday example:** at a car wash, each station does one job: soap, brushes, then dryer. A second dryer shortens the line without buying a second car wash.

At NexusCommerce, a supplier's catalogue file needs four steps, shown below.

```mermaid
flowchart LR
    A["Validate file"] -->|"queue"| B["Read rows"]
    B -->|"queue"| C["Add prices"]
    C -->|"queue"| D["Publish to search"]
```

How to build it:

1. Give each filter one job, with a clear input and output.
2. Pass a small message with a job ID and a file address. Keep the big file in Blob Storage (the claim check pattern).
3. Make each filter **idempotent**: running it twice has the same result as once.
4. Run more copies of the slow filter only.
5. Send a message that keeps failing to a dead-letter queue, and alert someone.

The numbers below are for illustration. They show how to find the step to scale.

| Filter | Time for each batch | Copies | Batches per minute |
|---|---|---|---|
| Validate file | 1 s | 1 | 60 |
| Read rows | 2 s | 1 | 30 |
| Add prices | 6 s | 1 | **10** |
| Publish to search | 2 s | 1 | 30 |

The whole pipeline does only 10 batches a minute, because of the slowest step. With three copies of "Add prices", it can do 30. A fourth copy would add nothing, because other steps also stop at 30.

**When to use it:** steps need different scale, hardware or release times, or you'll reorder and reuse them. **When not to:** the caller needs the answer now, or all steps must succeed or fail in one transaction. A few quick steps belong in one process.

**How it differs from a saga:** a pipeline transforms data as it moves forward. A saga runs a business action across services and can undo earlier steps.

> **Watch out!** The common mistake is many tiny filters with a queue between each. Every queue adds delay, cost and one more place to look when something is stuck. Split only where the steps really differ, and give every item one ID that all filters log.

### Choosing in five questions

The matrix is a lookup table. In a review, you usually take a shorter path. Start from the sign of the problem and ask these questions in order:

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

> **Aha!** See the order inside each answer: the cheapest pattern comes first. "Cache-aside first, then materialized view, then CQRS" is a ladder. You climb one step only when measurements show the step below is not enough.

> **Mini-challenge:** Divya wants buyers to see "price valid until" on every catalogue line, calculated again whenever a contract changes. There are about 50,000 reads for every one contract change. On which step of the read ladder do you start, and what is the hard boundary?

<details><summary>Answer</summary>

Start with **cache-aside** on the calculated price per buyer and product. Clear it when a `ContractChanged` event arrives. It is the cheapest step, and a 50,000:1 read ratio is exactly what caches are for.

The hard boundary is the moment of checkout. The price a buyer *pays* must be calculated again from the write side (or checked against the contract version). Never take it from the cache. Move up to a materialized view only if cache misses after contract changes start to make things slow.

</details>

> **Why Redis for these prices, and not only server memory?** Server memory is faster and free. But with several copies of the service, each one keeps its own price, and each gets old at another moment. After a contract change, a buyer could see two prices in turn. Redis is one shared place, so one delete is enough. Keep the hottest prices in memory too, for a few seconds. **I'd change when** there are one or two servers. [Duel in detail](#why-redis/h-redis-or-the-memory-of-the-server)

## How real architectures combine patterns

Choosing a pattern is half of the work. The other half is the place where two patterns meet.

Real systems use a few patterns, and each guards a different **seam**. A seam is a place where you can change behaviour without editing everything around it. Examples are the network edge, a code interface, a data model, a message and a point in time. Checkout, for example, talks to PayRail through one code interface. Change the payments behind it, and checkout doesn't notice.

The skill is to give each pattern **one job at one seam**, and then check where the jobs meet. Here are five combinations that the ARB approved, with the reasons for each.

### Composition 1: Hexagonal + Outbox + Saga orchestration + Claim check

**The problem.** Mary's chain places quarterly "planogram" (store shelf layout) orders: 4,000 lines across 600 stores, plus a **PO pack**. The pack holds a signed purchase order PDF, store layout drawings and a spreadsheet that shares items between stores.

Packs are from 20 MB to 140 MB. Checkout must hold credit, reserve stock and authorise payment through PayRail. Then each supplier gets their own pages of the pack.

The first try put the pack, base64 encoded, inside the `OrderPlaced` message. Service Bus rejected it. The Standard tier limits messages to 256 KB.

Even Premium's large-message support has a limit, and it slows every consumer (check the current limits). The second try saved the bytes in the outbox table. The SQL transaction log grew by 9 GB in one morning.

**The combination.** Each pattern takes one seam:

| Pattern | Seam it guards | Job |
|---|---|---|
| **Hexagonal** | Code | The core business code decides "bulk orders over 500 lines need a signed PO". It talks to an `IDocumentStore` port (interface) that returns a `DocumentRef`, never bytes. |
| **Claim check** | Message size | The bytes live in Blob Storage. Messages carry only a reference, a SHA-256 hash and a size. |
| **Transactional outbox** | Database plus broker | The order row and the `OrderPlaced` message are saved in one transaction. |
| **Saga orchestration** | Time and teams | One orchestrator (controller) owned by the Orders team runs Credit, Inventory and Payments, with compensations. |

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

This is the flow in time order:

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

**Where the patterns meet, and what the ARB insisted on:**

1. **The blob is written before the transaction.** If the order transaction fails, the blob is an orphan (nobody uses it). Upload into a `staging/` path with a blob index tag `state=pending`. A lifecycle rule deletes pending blobs after 48 hours. The saga's first step changes the tag to `committed`.
2. **The orchestrator needs its own claim check.** Durable Functions saves every orchestrator input and output in its history. So pass the 120-byte `DocumentRef`, never the document. If not, each replay pulls the pack through storage again.
3. **Compensation never deletes the PO pack.** If PayRail refuses the payment, the saga releases stock and credit. The signed PO stays, under an immutability (no change, no delete) policy, because Seema's auditors need it for seven years.
4. **Every step is safe to repeat.** Each activity uses `orderId:step` as its idempotency key. The PayRail call carries PayRail's own idempotency key. Authorisation is the **pivot**: after this step the saga only goes forward.
5. **The claim token is not a SAS.** Internal consumers read with a managed identity limited to the container. Suppliers get a short read-only SAS for their pages only, created when asked (the valet key).
6. **Quarantine guards the supplier step.** The orchestrator waits for a "scan clean" event from Defender for Storage through Event Grid, with a 30-minute timer. A malware result ends the saga with compensations.
7. **The claim check is conditional.** Ninety-five per cent of orders have no pack. Attachments below 64 KB travel inside the message. You do not pay for a pattern on requests that do not need it.

> **Boundary check:** if the saga never needs what is inside the document, keep the document out of the saga completely. Attach it to the order record in the background, and let only the supplier message step read it.

> 🔗 **Deep dive:** To learn about the claim check on Service Bus, see [Messaging · Ch 4 · Azure Service Bus — 9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check). For uploading straight to blob storage with a user delegation SAS, see [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c).

### Composition 2: Strangler fig + Anti-corruption layer + Branch by abstraction

**The problem.** Invoicing still depends on LedgerPro, the 15-year-old ERP. A rewrite was given up after nine months. The ACL has grown to 46,000 lines. The goal is to move invoicing off LedgerPro, one function at a time, without a big switch over one weekend.

**Why three patterns and not one.** They work at three different levels, and each covers a gap that the others leave:

- **Strangler fig** moves **traffic**. APIM sends each function, for each group of suppliers, to the old or the new path.
- **Branch by abstraction** moves **code paths** inside the invoicing module. There is one `IInvoiceLedger` interface, two versions of it, and a flag that picks one.
- **Anti-corruption layer** protects the **model**. It translates "7Z" and three-letter customer codes into NexusCommerce's language. It holds no business rules.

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

The ARB gave Vivek's ACL two strict rules.

- First, **translation only**: if a change needs an `if` about business meaning, the rule moves into the business code (domain).
- Second, **an end date**: every mapping table notes which function it serves. When that function moves, the mapping is deleted.

The ACL should get *smaller* every quarter. If it grows, the strangler has stopped.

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

Each switch has a success test that Seema signed. The difference between the two systems' numbers stays below 0.01% of invoice value for **two month-ends**. Month-end is when LedgerPro's batch problems appear.

> **Watch out!** Branch by abstraction with no date to remove the flag is just two code paths for ever. Teams skip the last bar on the chart, "Delete LedgerPro adapter and flag". Put it in the plan on day one.

> 🔗 **Deep dive:** Understand and record legacy behaviour before you change it. For a detailed guide, see [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

### Composition 3: CQRS + Index table + Materialized view + Cache-aside

**The problem.** Orders live in Cosmos DB, partitioned by buyer. That is perfect for buyers and very bad for suppliers. "All orders for Geeta" must ask every partition. At 09:00, 500 suppliers open their dashboards at the same time, and the RU (Cosmos DB cost units) bill jumps.

**The combination.** CQRS is the big decision: supplier analytics gets its own read models, and the write side never serves analytics. The other three patterns each answer one kind of query:

| Query | Pattern | Store |
|---|---|---|
| "List my orders, newest first" | **Index table** with supplier as key | Cosmos DB `supplier-orders`, partitioned by supplier |
| "Daily sales by product, last 90 days" | **Materialized view**, totals calculated in advance | Cosmos DB `supplier-daily-sales` |
| The six dashboard boxes that everyone opens at 09:00 | **Cache-aside**, kept for 60 seconds | Azure Managed Redis |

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

**Where they meet: delays add up.** Every layer adds delay, and the delays add on top of each other. Rahul measured each one:

| Layer | Typical delay | Worst case allowed |
|---|---|---|
| Change feed to processor | 1–2 s | 15 s |
| Adding up into the view | under 1 s | 15 s |
| Cache lifetime | 0–60 s | 60 s |
| **Total, as suppliers see it** | **a few seconds to a minute** | **90 s** |

So the dashboard shows "Data as of 14:02". And the ARB wrote the limit into the ADR (decision record): **credit, stock and payment decisions never read from these views.**

The review also produced three more decisions:

- **Two processors, not one.** Each change feed processor has its own lease container (where it saves its position). A slow adding-up job cannot delay the index, and each can be rebuilt alone.
- **Soft deletes.** By default the change feed does not send deletes. So cancelled orders are marked `cancelled` and expire later with a time-to-live. If not, the views would keep counting them.
- **Can be rebuilt by design.** Every view can be rebuilt from the start of the change feed. So a bug in the adding-up code is fixed by deploying again and replaying, not by editing data by hand.

> 🔗 **Deep dive:** CQRS basics are already explained in detail in [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply). Keeping a cache in step with its source is in [System Design · Ch 6 · Distributed caching — 12. Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database).

### Composition 4: Gatekeeper + Gateway offloading + BFF + Federated identity

**The problem.** A large retailer's security team checked the edge before signing. They found services that could be reached directly, and JWTs checked in three different ways. They found two expired certificates. They also found buyer staff sharing NexusCommerce passwords, because they could not use their company sign-in.

**The combination.** Each layer does one thing, and no lower layer assumes that the upper one did its job.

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
| Azure API Management | Gatekeeper + offloading + throttling | `validate-jwt`, `rate-limit-by-key` per buyer tenant, size limits, header removal | Calculate prices or check credit |
| Microsoft Entra ID | Federated identity | Trust the buyer's identity provider and issue NexusCommerce tokens with app roles | Decide what a user may do with an order |
| BFFs | Backends for Frontends | Shape and combine data for one client | Own business rules or call databases directly |
| Domain services | Zero trust (trust nobody by default) | Check the token's audience and roles again. Apply business permission rules. | Trust a request because it came from inside |

**Where they meet.** Gateway offloading tempts teams to skip token checks in services. Zero trust says no. Services still check tokens, and with cached signing keys this costs only microseconds.

Second, there must be **one combiner per client**. The buyer app combines in its BFF, so APIM does not also combine with `send-request`.

Third, it must be impossible to go around the gatekeeper. The Container Apps environment is internal. Origins sit behind Private Link, and APIM checks Front Door's `X-Azure-FDID` header.

> **Boundary check:** the gateway answers "is this a valid NexusCommerce token, and is this tenant under its limit?" Here is another question: "may this person at Mary's chain approve an order above their branch limit?". Only the Orders service can answer it. That needs business data.

> 🔗 **Deep dive:** Zero trust principles are already explained in detail in [Services · Ch 10 · Security, secrets and governance — Zero trust in three principles](#services-security/h-zero-trust-in-three-principles).

### Composition 5: Deployment stamps + Sharding + a read-only geode

**The problem.** In year 4 the company grew into the EU and APAC. Mary's promotion made every buyer slow. A region outage took everyone down.

**The combination.** Tenants are **split across stamps**. Each buyer has a home stamp, recorded in a small global stamp directory. Inside a stamp, Cosmos DB partitions by buyer with hierarchical keys (keys in levels).

The catalogue is mostly read and has no personal data. It is copied, **geode style**, into every stamp as a read-only copy. Writes to orders, credit and payments never leave the home stamp.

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

The rule that holds this together is **static stability**: a stamp keeps serving its buyers even if every global part is down.

- The edge caches the directory.
- Buyer tokens carry a home-stamp claim, so most requests need no lookup at all.
- Each stamp has its own catalogue copy.

*"And if the directory is down?"* asks Kiran, who will get the call at night.

*"Then nobody calls you,"* you say. For example, it's gone for 20 minutes. Mary's buyers carry a token that names their home stamp, so their orders go through.

The global layer manages things (releases, routing, publishing). Requests do not pass through it.

> 🔗 **Deep dive:** To learn about data residency across geographies in detail, see [System Design · Ch 11 · Multi-region and disaster recovery — Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty).

### The composition rules

The same rules held in all five combinations:

1. **One pattern, one seam, one job.** If two patterns do the same job (two retry layers, two combiners), delete one.
2. **Delays add up.** Add them across layers, show the age of data to users, and keep decisions that need fresh data away from the old-data path.
3. **Name the weakest link.** Every combination has one: the relay, the directory, the orchestrator's store. Watch it as carefully as a product.
4. **Name the way out.** For each pattern, write down what would make you remove it.

Rule 2 is easy to forget. For example, 15 seconds in the change feed sounds like nothing. Add 15 for the view and 60 for the cache, and a supplier looks at a number that is 90 seconds old.

## Pattern interactions and conflicts

Two good patterns can still make one bad night.

> [!CAUTION]
> Two patterns doing the same job, such as two layers of retries, can cause an incident.

Some pairs **help** each other: together they are stronger than apart. Others **fight**: each is fine alone, but together they cause incidents. Most of the ARB's incident list came from the second kind.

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

Solid arrows mean "helps". Dashed arrows mean "fights".

| Pair | Effect | Why | What to do |
|---|---|---|---|
| Retry + saga | Fights | Infrastructure retries run saga steps again. A step that is not safe to repeat runs twice. | An idempotency key per step. The orchestrator owns retries for its activities. |
| Retry + circuit breaker | Helps, if in the right order | The breaker stops retries hitting a dead dependency again and again | Put retry *outside* the breaker, so an open breaker ends the retries quickly |
| Retry + timeout | Fights, if timeouts are the wrong way round | Inner retries last longer than the caller's timeout. Work goes on after the caller gave up. | Pass a deadline down. Each layer's time budget fits inside its caller's. |
| CQRS + read-your-own-writes | Fights | The user writes, then reads an old projection | See the techniques below |
| CQRS + cache-aside | Fights a little | Two sources of old data add up | Add up the delays. Show "as of" times. |
| Outbox + saga | Helps | The saga's events cannot be lost or made up | Use both whenever a step writes data and publishes |
| Claim check + dead-letter queue | Fights | A message replayed after 14 days points to a blob deleted after 7 | Blob lifetime ≥ message lifetime + dead-letter retention + replay window |
| Event sourcing + erasure requests | Fights | Events cannot change, but personal data must be erasable | Keep personal data out of events, or crypto-shred keys per person |
| Stamps + global services | Fights | A shared global service ties every stamp's fate together again | Static stability. Copy global data *into* stamps. |
| Bulkhead + compute consolidation | Fights | Packing together puts the separate parts back into one box | Pack together only work that can fail together |
| Competing consumers + sequential convoy | Fights | Parallel consumers break the order for each item | Sessions keyed by item: parallel across keys, in order within one |
| Async request-reply + gateway | Helps | Long work no longer hits the gateway's timeout | Return 202 plus a status URL. Poll through the gateway. |
| Strangler fig + saga | Tricky | For some groups, a saga step may run in the old system | Make the ACL a good saga participant: safe to repeat, with compensation |
| Sidecar + scale to zero | Fights | Every cold start also pays for the sidecar | Keep a warm minimum for apps where speed matters |

### Deep look 1: retries and sagas

The ShipWise brownout is the classic example. Three layers each believed they were the only one retrying:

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

*"Three tries in the sidecar, times three in Polly,"* Kiran counts. *"Nine."*

*"And then the message comes again, up to ten times,"* says Rohan. *"Ninety calls. And each of us thought that three is a small number."*

The fix was a rule, not a library: **one retry layer per hop (step), owned by the code that knows if the call is safe to repeat.**

| Layer | Before | After |
|---|---|---|
| Dapr resiliency policy for ShipWise | 3 retries | 0: removed for this call |
| Polly pipeline in the handler | 3 retries, no jitter | 2 retries with jitter, inside a breaker |
| Service Bus delivery | 10, immediate | 5, then dead-letter. When the breaker is open, the handler schedules the message again with a delay and does not abandon it. |
| All copies together | No limit | Retry budget: retries may add at most 10% to ShipWise traffic over a rolling minute |
| **Worst case per booking** | **90 calls** | **15 calls**, and far fewer while the breaker is open |

> 🔗 **Deep dive:** To learn how retries multiply, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does).

### Deep look 2: CQRS and read-your-own-writes

Geeta's bank details "went back" because she read her own change from a projection that was 40 seconds behind.

*"Then make it faster,"* says Divya. *"Two seconds, and the problem is gone?"*

*"Geeta presses refresh after one second,"* says Amit. *"So she still sees the old account. We need another way, not only more speed."*

Here are the techniques, cheapest first:

| Technique | How it works | Where NexusCommerce uses it |
|---|---|---|
| **Return the result** | The reply to the command holds the new state. The screen shows it without a read. | Order confirmation |
| **Version token** | The command returns a version number. The query waits a short time for the projection to reach it, then reads the write model. | Supplier profile pages |
| **Optimistic UI** | The client shows its change at once and checks it later | Buyer mobile app basket |
| **Read the write side for your own recent changes** | For a few seconds after a write, that user's reads of that item go to the write model | Rare. Usually a sign that CQRS is not needed. |
| **Delete the read model** | For CRUD screens, the write model *is* the read model | Supplier sign-up admin, after the ARB |

> **Aha!** Cosmos DB's Session consistency lets you see your own writes *within the same container*. It does nothing for a projection in a different container that your change feed processor fills later. Consistency levels describe the database, not your pipeline.

### Deep look 3: stamps and global services

Stamps exist to limit the blast radius. Every global service that you add to the request path silently makes the blast radius global again. NexusCommerce found three: the stamp directory, a global pricing service and a single App Configuration store.

The ARB's rule: a global service may be in a stamp's request path only if the stamp can **keep working without it** for at least an hour. That means:

- a cached directory;
- a pricing engine deployed *in* every stamp, with contract data copied in;
- an App Configuration copy per geography, with a last known good snapshot loaded at start-up.

Vikram doesn't like the second point. *"A pricing engine in every stamp? That's eleven copies to look after."*

*"Yes, and that is the price,"* you say. *"One global engine is cheaper, until the day it stops all eleven."*

> 🔗 **Deep dive:** Failure domains are areas that fail together. To learn about them and the DR ladder, see [System Design · Ch 11 · Multi-region and disaster recovery — Failure domains: what exactly are you protecting against?](#sd-multi-region/h-failure-domains-what-exactly-are-you-protecting-against).

## The anti-pattern guide

Nobody plans these mistakes. Each of the 34 began as a sensible idea.

An **anti-pattern** is a solution that looks sensible, is common, and reliably makes things worse. Each one below has:

- a symptom (sign) you can see on a dashboard or in a code review;
- the usual cause;
- the fix;
- where to read more.

They are grouped in the same way as the matrix.

### Decomposition and structure

**1. The distributed monolith**
- **Symptom:** services must be released together. One feature touches seven repositories. See release 4.12.
- **Cause:** boundaries drawn around data objects or technical layers, shared business packages, long chains of waiting calls.
- **Fix:** draw boundaries again around business abilities, merge services that always change together, version contracts, and use events at the boundaries.
- **Read:** [Services · Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) and [Q56 in the principal bank](#dp-interview-principal/h-q56-how-do-you-detect-a-distributed-monolith-and-how-do-you-undo-one-without-a-rewrite).

**2. The shared database**
- **Symptom:** a column rename in Orders breaks Invoicing's report.
- **Cause:** services reading each other's tables "just for now".
- **Fix:** one owner for each table. Everyone else uses the owner's API, its events, or a read model built from them.
- **Read:** [Services · Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap).

**3. Nano-services**
- **Symptom:** forty tiny containers, most doing nothing. One feature needs five services.
- **Cause:** "single responsibility" used for deployables, not classes.
- **Fix:** size services by team ownership and how often they change. Merge the rest. Pack compute together.
- **Read:** [Services · Ch 2 · Sizing services: as small as needed, not as small as possible](#services-breaking-monolith/h-sizing-services-as-small-as-needed-not-as-small-as-possible) and [Chapter 8](#dp-sidecar-ambassador).

**4. Chatty services**
- **Symptom:** one page makes 30 internal calls. The p99 delay is the sum of the slowest ones.
- **Cause:** services for data objects such as `CustomerService` and `AddressService`, not APIs for user tasks.
- **Fix:** larger APIs shaped by user tasks, BFF combining, and data copied by events where reading is most of the work.
- **Read:** [Services · Ch 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) and [Chapter 7](#dp-gateway-bff).

**5. The shared domain library**
- **Symptom:** a new version of the `Common.Domain` package forces 30 services to deploy again.
- **Cause:** sharing business types across bounded contexts.
- **Fix:** share technical code, never business models. Each context owns its contract types. Consumers ignore fields they do not know.
- **Read:** [Chapter 2](#dp-modular-monolith-ddd) and [Messaging · Ch 10 · The tolerant reader](#messaging-schemas/h-the-tolerant-reader).

**6. Ports for everything**
- **Symptom:** one CRUD endpoint spread across six projects with four mapping layers.
- **Cause:** hexagonal architecture used for screens that have no business rules.
- **Fix:** keep CRUD simple. Keep ports and adapters for real outside dependencies and rich rules.
- **Read:** [Chapter 1](#dp-layered-hexagonal-clean).

### Data and events

**7. Event spaghetti**
- **Symptom:** nobody can say what happens after `OrderChanged`. There are 23 subscribers and the owner is unknown.
- **Cause:** choreography with no event list, no owners, and unclear "something changed" events.
- **Fix:** exact events (`OrderConfirmed`, not `OrderChanged`), an AsyncAPI catalogue with owners, and orchestration for processes that cross teams.
- **Read:** [Chapter 3](#dp-saga) and [Messaging · Ch 10 · CloudEvents and AsyncAPI: shared vocabulary](#messaging-schemas/h-cloudevents-and-asyncapi-shared-vocabulary).

**8. CQRS everywhere**
- **Symptom:** admin screens with read-model delay. Users "lose" their own edits.
- **Cause:** CQRS used as a company style, not to solve read load.
- **Fix:** use CQRS only where reads differ in shape or amount. Delete read models for CRUD screens.
- **Read:** [Chapter 4](#dp-cqrs-event-sourcing) and [Services · Senior Q24](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it).

**9. Event sourcing for CRUD**
- **Symptom:** 19 million events for 240,000 products. A rename needs upcasters. Rebuilds take six hours.
- **Cause:** event sourcing chosen "for audit", when a simple history table would be enough.
- **Fix:** use temporal tables or an audit log. Move to storing current state and archive the old events.
- **Read:** [Chapter 4](#dp-cqrs-event-sourcing).

**10. Commands disguised as events**
- **Symptom:** an "event" called `SendInvoiceEmail` with exactly one consumer, and a publisher that waits for the result.
- **Cause:** using pub/sub to make a remote call look loosely linked.
- **Fix:** if you need someone to *do* something, send a command to a queue that they own. Events state facts that already happened.
- **Read:** [Messaging · Ch 1 · Commands, events and queries](#messaging-why/h-commands-events-and-queries).

**11. Dual writes**
- **Symptom:** ghost orders with no event, or events for orders that do not exist.
- **Cause:** saving to the database and publishing to the broker as two separate steps.
- **Fix:** the transactional outbox, plus an idempotent inbox on the consumer side.
- **Read:** [Messaging · Ch 3 · Why the obvious fixes do not work](#messaging-outbox/h-why-the-obvious-fixes-do-not-work).

**12. Premature sharding**
- **Symptom:** twelve shards for 40 GB of data, and a join across shards in every report.
- **Cause:** designing for a size that does not exist.
- **Fix:** use a bigger server, read replicas and caching first. Shard when the numbers require it, based on how data is accessed.
- **Read:** [System Design · Ch 4 · Trade-offs and alternatives](#sd-replication-sharding/h-trade-offs-and-alternatives).

**13. The wrong partition key**
- **Symptom:** one hot partition (Mary's), and supplier queries that ask every partition.
- **Cause:** a key chosen for only one way of reading, or by date.
- **Fix:** hierarchical partition keys, an index table, or a synthetic (made-up, combined) key. Change the sharding with a change feed migration.
- **Read:** [Services · Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo) and [Chapter 5](#dp-sharding-index-static).

### Transactions and workflows

**14. A saga without pivot thinking**
- **Symptom:** the saga tries to "compensate" a PayRail payment capture after pallets have shipped.
- **Cause:** treating every step as if it can be undone.
- **Fix:** put the steps in order. First come steps that can be undone. Then comes the **pivot** (the point of no return). Last come steps that are only retried until they work.
- **Read:** [Chapter 3](#dp-saga).

**15. A saga treated as an ACID transaction**
- **Symptom:** other requests see half-finished work, such as stock "sold" to an order that later fails.
- **Cause:** forgetting that sagas give no isolation.
- **Fix:** semantic locks (a visible `Held` status), updates that work in any order, and reading values again before you act on them.
- **Read:** [Services · Ch 5 · Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas).

**16. The god orchestrator**
- **Symptom:** the checkout orchestrator holds pricing rules and credit maths, and every team edits it.
- **Cause:** the orchestrator owns business logic, not only the order of steps.
- **Fix:** the orchestrator knows the *order* of steps, never the *rules*. Each participant owns its logic behind a command API.
- **Read:** [Chapter 3](#dp-saga).

**17. A workflow for a calculation**
- **Symptom:** "the pricing saga": one calculation split across three services, with events and compensations.
- **Cause:** distributed patterns used for something that fits in one function.
- **Fix:** pricing is a pure function (same input, same output) inside the process, behind a port. Divya's next rule took two days, not three weeks.
- **Read:** [Chapter 1](#dp-layered-hexagonal-clean).

### Integration and the edge

**18. The ACL that becomes legacy**
- **Symptom:** a translation layer of 46,000 lines, full of business rules, that nobody dares to change.
- **Cause:** rules piled into the ACL because it was the easiest place. No end date.
- **Fix:** translation only. Map one function at a time, with an expiry, and move rules into the business code.
- **Read:** [Chapter 6](#dp-strangler-acl).

**19. The eternal strangler**
- **Symptom:** after three years, the old and new systems both still run every function.
- **Cause:** no success test for finishing. The easy 80% moved, and the hard 20% stayed.
- **Fix:** a plan with dates and stop rules, one function at a time. Measure "lines of legacy still serving traffic".
- **Read:** [Services · Senior Q22](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration).

**20. The gateway god service**
- **Symptom:** a 1,900-line APIM policy that calculates volume-tier prices.
- **Cause:** the gateway is the easiest place to deploy logic quickly.
- **Fix:** the gateway handles only shared concerns. Move logic to services and check (lint) policies in the pipeline.
- **Read:** [Services · Ch 7 · What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do).

**21. One BFF for everyone, or one per screen**
- **Symptom:** the "mobile BFF" also serves the supplier portal and partners, or there are thirty BFFs.
- **Cause:** reading BFF as "a backend layer", not "a backend for *one* frontend".
- **Fix:** one BFF for each kind of client, owned by that client's team.
- **Read:** [Chapter 7](#dp-gateway-bff).

**22. Sidecars for everything**
- **Symptom:** a small worker whose sidecar uses more memory than the app. Cold starts took twice as long.
- **Cause:** a platform default used without asking if it is worth it.
- **Fix:** sidecars where their building blocks help services in many languages. Plain libraries in services with one language.
- **Read:** [Messaging · Ch 9 · When to use Dapr, and when not to](#messaging-dapr-keda/h-when-to-use-dapr-and-when-not-to).

### Resilience

**23. Retry storms**
- **Symptom:** a partial outage of a dependency becomes a full outage. Traffic to it triples while it is struggling.
- **Cause:** retries at several layers, with no jitter or budget.
- **Fix:** one retry layer per hop, jitter, a retry budget for the whole fleet, and a breaker.
- **Read:** [Chapter 9](#dp-resilience) and [System Design · Ch 8 · How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).

**24. Breakers everywhere, with no fallback**
- **Symptom:** the breaker opens, and users get a fast error instead of a slow one.
- **Cause:** breakers added just to tick a box.
- **Fix:** every breaker has a planned fallback: a cached quote, "delivery date to follow", or a queued retry.
- **Read:** [Chapter 9](#dp-resilience).

**25. Inverted timeouts**
- **Symptom:** the gateway gives up at 30 seconds, the service keeps working for 100, the buyer tries again, and two orders appear.
- **Cause:** inner timeouts are longer than outer ones.
- **Fix:** pass a deadline down, make budgets smaller down the chain, and make order creation safe to repeat.
- **Read:** [Chapter 9](#dp-resilience).

**26. Bulkhead theatre**
- **Symptom:** "bulkheads" are in the settings, but every dependency shares one connection pool.
- **Cause:** limits set up in name only.
- **Fix:** separate concurrency limits for each dependency, and alerts when they are full.
- **Read:** [Services · Ch 5 · Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding).

### Cloud-native and scale

**27. Payloads through the broker**
- **Symptom:** base64 PDFs inside messages. Broker throughput collapses. Size limit errors.
- **Cause:** "the message should contain everything".
- **Fix:** claim check for messages, valet key for uploads.
- **Read:** [Chapter 10](#dp-claim-check-async).

**28. Long work behind a synchronous call**
- **Symptom:** making a price list takes four minutes, requests time out, clients try again, and duplicate jobs pile up.
- **Cause:** a request-response API for work that takes minutes.
- **Fix:** asynchronous request-reply: 202, a status URL, and job submission that is safe to repeat.
- **Read:** [Chapter 10](#dp-claim-check-async).

**29. Stamp sprawl**
- **Symptom:** eleven stamps on four template versions. One is still on .NET 8.
- **Cause:** stamps fixed by hand. Nobody manages the whole set.
- **Fix:** one versioned template, release rings (groups) across stamps, checks for drift (slow differences), and new stamps only when capacity data says so.
- **Read:** [Chapter 11](#dp-geode-stamps).

**30. Active-active for everything**
- **Symptom:** conflict handling on credit balances, and "last writer wins" used for money.
- **Cause:** one availability goal used for every kind of data.
- **Fix:** put data into groups. Money and stock get one writer. Data that can be merged can be written anywhere.
- **Read:** [System Design · Tier 3 Q41](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes).

**31. A global singleton in the request path**
- **Symptom:** carefully separated stamps all fail together when one global service fails.
- **Cause:** a "small" shared service added because it was easy.
- **Fix:** static stability. Stamps cache or copy what they need and keep working without the global layer.
- **Read:** [Chapter 11](#dp-geode-stamps).

### Operations and security

**32. The feature-flag graveyard**
- **Symptom:** 600 flags, most older than a year. Nobody knows which are safe to delete.
- **Cause:** flags created with no owner, type or expiry date.
- **Fix:** every flag has an owner and an expiry date. Removing the flag is part of "done".
- **Read:** [Services · Ch 9 · Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) and [Chapter 12](#dp-ops-security).

**33. The bypassable gatekeeper**
- **Symptom:** a penetration tester reaches a backend through its default domain name.
- **Cause:** the gatekeeper was added in front, but the back door was never closed.
- **Fix:** private ingress, Private Link, origin checks, and services that check tokens themselves.
- **Read:** [Chapter 12](#dp-ops-security).

**34. The lying health endpoint**
- **Symptom:** `/health` says 200 while the database is down. Or a deep check fails on a shared short problem, and the load balancer removes *every* instance.
- **Cause:** one endpoint that tries to answer two questions.
- **Fix:** a simple liveness check, a readiness check for what *this* instance needs, and dependency health sent to dashboards, not to the load balancer.
- **Read:** [Chapter 12](#dp-ops-security).

> **Mini-challenge:** Rohan suggests adding a circuit breaker to the Orders service's calls to TaxCalc. The law requires TaxCalc's tax amount on every invoice. Which anti-pattern may he fall into, and what would a useful fallback look like?

<details><summary>Answer</summary>

He may fall into **#24, a breaker with no fallback**: an open breaker would only make checkout fail faster. A useful fallback here is not "skip tax". It is this:

- accept the order with tax marked *pending*;
- put the tax calculation in a queue;
- hold the invoice until the tax is confirmed.

This keeps checkout working and never creates an invoice without a legal tax amount. If the business cannot accept a pending state, the honest answer is no fallback. Then the breaker only protects NexusCommerce's threads, and a timeout with a bulkhead may do that just as well.

</details>

## The review checklist

A good review begins with the problem, and the diagram has to wait.

The ARB does not review everything. It reviews **one-way doors**. These are decisions that are expensive to undo. Examples are a new data store, a partition key, a workflow across teams, a new region or a new platform part. **Two-way doors** (easy to undo) stay with the teams. For example, a partition key is a one-way door: to change it, you copy every order. A cache lifetime is a two-way door: you change it back after lunch.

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

The board asks its questions in this order.

*"Why do you ask what happens if we do nothing?"* says Divya. *"Nobody comes to a review for that."*

*"That's why,"* you say. *"It's the cheapest design in the room, and nobody ever draws it."*

**The problem**
- [ ] What is the problem, in numbers? (Delay, volume, number of incidents, lead time, cost.)
- [ ] What happens if we do nothing for six months?
- [ ] Which cheaper step of the ladder did you try first, and what did it show?

**The pattern and its boundary**
- [ ] Which row of the matrix is this? If none, why is this problem new?
- [ ] Where is this pattern's hard boundary, and how far are we from it?
- [ ] Which seam does it guard, and does a current pattern already guard that seam?

**Data and consistency**
- [ ] Who owns each piece of data? Is there exactly one writer?
- [ ] What consistency will users *see*, screen by screen? Where do we show "as of" times?
- [ ] Which decisions must never read from an old copy?

**Failure**
- [ ] When each new part fails, what breaks, for whom, and for how long?
- [ ] How many retry layers are on each hop after this change?
- [ ] What is the fallback mode, and has anyone tested it?

**Operations and ownership**
- [ ] Which team runs it at 03:00? Do they agree?
- [ ] What new dashboards, alerts and runbooks does it need?
- [ ] Does it fit the golden path (the standard way), or does it need a new platform ability?

**Cost and complexity**
- [ ] How many complexity points does it use, and what is the team's balance?
- [ ] What does it cost per order at today's volume, and at 3× volume?

**Reversibility**
- [ ] How do we undo the first step? The last step?
- [ ] What would make us remove this pattern, and who checks?
- [ ] Which fitness function (automated design check) will catch drift?

**Fitness functions** turn ADRs into tests. A fitness function is an automated check that the architecture still has a property you decided it should have. This one stopped the Orders business code from depending on infrastructure:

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

Every pattern also moves through a life cycle on the board's radar (tracking chart). So nothing stays "adopted" for ever by default:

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

> 🔗 **Deep dive:** How to run architecture decisions across many teams without slowing everyone down is already explained in detail in [Services · Principal Q57](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards).

## Complexity budget

A **complexity budget** is a limit on added parts.

Seema asked, "which boxes am I paying for that we don't need?". She needed an answer in words that finance understands. The ARB borrowed the idea of an error budget and created a **complexity budget**.

Each pattern costs points:

| Complexity cost | Points | Examples |
|---|---|---|
| Low | 1 | Timeout, retry with jitter, cache-aside, valet key, gateway offloading |
| Medium | 2 | Outbox, modular monolith, BFF, circuit breaker, index table, ACL |
| High | 3 | Saga orchestration, sharding, deployment stamps, sidecar platform |
| Very high | 5 | Event sourcing, geode, multi-region writes |

Each domain team gets **12 points** for the services it owns. For example, a saga (3), sharding (3), an outbox (2) and a circuit breaker (2) make 10. Event sourcing costs 5, so something has to go first. To spend more, the team needs evidence for the ARB that the extra pattern is worth its cost. Points come back when a pattern is removed. Teams soon started *asking* to remove patterns, because this freed points for things they really needed.

The chart with four quarters below shows how the ARB placed NexusCommerce's patterns at its first review. The x-axis is complexity cost. The y-axis is the benefit *at NexusCommerce's real numbers*, not in general.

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

The bottom-right quarter became the list of things to remove. Over the next two quarters the ARB:

- deleted the read model for supplier sign-up (plain CRUD again);
- moved the catalogue admin from event sourcing to storing current state, and archived the old events in Blob Storage;
- kept order writes in one region per stamp;
- dropped the service mesh trial and used Container Apps' built-in mTLS, and Dapr where it was already worth it;
- merged three credit services into one.

Seema's cloud spending fell 17%, while order volume kept growing.

> **Aha!** The real power of the budget is not the maths. "Should we add CQRS here?" became "is CQRS worth two of our twelve points?". Any engineer, including Rohan, can argue that question with data.

## War stories

Two of these stories happened at NexusCommerce. The third one happened at two well-known companies.

> **Production war story:** *The release train of seven services.* For release 4.12, seven services had to be released together. They were: Credit, CreditHold, CreditLimitHistory, Orders, Pricing, Invoicing and the buyer BFF. All seven shared `Common.Domain.Money`.
>
> Amit's team studied one year of commits to see which services change together. The three credit services changed together in 91% of pull requests.
>
> The ARB merged them into one Credit service with three internal modules and NetArchTest rules between them. It replaced the shared money type with a contract for each context. Releases that needed lockstep fell from 31% to 4% within a quarter.

> **Production war story:** *The global store that stopped three stamps.* During Mary's spring promotion, every stamp tried to add replicas. At start-up, new replicas called one global App Configuration store, and it was being throttled.
>
> The replicas failed their readiness checks. So the stamps could not add capacity exactly when they needed it. Nothing was "down", but three stamps ran out of capacity.
>
> The fix used deep look 3. It kept a copy of the store per geography. Each release had a last known good snapshot built in. At start-up, optional settings are treated as optional.

> **Production war story:** *Merging back is a known move.* NexusCommerce is not the first to undo a split.
>
> In 2018, Segment's engineering team wrote in public about merging more than a hundred services, one per destination, back into one service. The running cost had become bigger than the benefit.
>
> In 2023, an Amazon Prime Video team described moving a video quality monitoring tool from a distributed serverless design into one process. They reported a large cost reduction.
>
> Neither story says "microservices are bad". Both say the boundary was in the wrong place *for that workload*. The teams had the evidence and the courage to move it.

## Interview corner

Practise these interview questions aloud.

**Q: How do you decide between two patterns that both solve the problem?**
A: Compare them using the matrix columns, with your real numbers. Look at complexity cost and the consistency users will see. Look at how close you are to each pattern's hard boundary. Choose the cheaper one that stays inside its boundary for the next 18 months. Write down what would make you switch. More in [Q41 of the principal bank](#dp-interview-principal/h-q41-how-do-you-compose-patterns-for-a-whole-platform-like-nexuscommerce-and-in-what-order).

**Q: Name a pattern pair that fights, and how you'd stop it.**
A: Retries and sagas. Infrastructure retries run saga steps again, so a step that is not safe to repeat runs twice. Give each step an idempotency key, let the orchestrator own retries for its activities, and keep one retry layer per hop. More in [Q49](#dp-interview-principal/h-q49-design-the-resilience-pipeline-for-checkout-s-call-to-shipwise-with-a-retry-budget-across-every-layer).

**Q: How do you spot a distributed monolith from data, not opinion?**
A: Use these signs. Which services change together in commits? How many releases need lockstep deployment? How deep are the chains of waiting calls? Are there shared tables or business packages? More in [Q56](#dp-interview-principal/h-q56-how-do-you-detect-a-distributed-monolith-and-how-do-you-undo-one-without-a-rewrite).

**Q: What does an architecture review board actually review?**
A: Only one-way doors: new data stores, partition keys, workflows across teams, regions and platform parts. Everything else stays with the teams, protected by fitness functions. Practise the full round in [Q58](#dp-interview-principal/h-q58-you-chair-the-architecture-review-board-run-the-review-of-a-proposal-that-uses-every-fashionable-pattern-at-once). Warm up with the [senior bank](#dp-interview-senior) and the [junior and mid-level bank](#dp-interview-junior).

## Key takeaways

- Start from the **problem**, never the pattern. If your problem is not in the matrix's first column, you probably do not need a new pattern.
- Every pattern **pays rent**: a named problem, a complexity cost, a consistency model that users can see, a hard boundary, and an owner.
- Climb the **ladder**: cache-aside before materialized views before CQRS. A bigger server before sharding. One region before stamps before geode.
- Give each pattern **one seam and one job**. Two patterns doing the same job, such as two retry layers, is an incident waiting to happen.
- **Delays in data add up** across layers. Add them up, show the age, and keep strict decisions away from the old-data path.
- The most dangerous incidents come from **pattern pairs that fight**: retries with sagas, CQRS with read-your-own-writes, stamps with global services.
- Anti-patterns are usually **good patterns used outside their limit**: CQRS on CRUD, event sourcing for audit, an ACL with business rules.
- Make decisions easy to undo and **visible**: ADRs with dates or triggers to look again, fitness functions in CI, and a complexity budget that rewards removing patterns.

## Next steps

- [Pattern boundaries cheat sheet](#dp-cheatsheet)
- [The NexusCommerce story and cross-link map](#dp-story)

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
