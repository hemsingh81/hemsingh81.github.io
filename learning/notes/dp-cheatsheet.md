---
title: Pattern boundaries cheat sheet
track: Design Patterns
date: 2026-12-02
summary: Every pattern in the track in one line with its hard limit, the ten pattern pairs people mix up, seven decision trees, a complexity budget, a list of bad designs and ten questions to ask before adding any pattern.
---

The design review starts in five minutes. Somebody will say "circuit breaker", and you're not sure any more where it stops working. Find the pattern here in one line, check its limit, and walk in with one good question.

## Learning objectives

After reading this page, you'll be able to:

- Find any pattern and its hard boundary quickly
- Tell apart the patterns that people mix up
- Use a decision tree to narrow your choice
- Ask ten questions before you add a pattern

## In short

It is the track's `cheatsheet/pattern-boundaries.md`. It covers every pattern taught in the NexusCommerce story, plus the rest of Microsoft's Cloud Design Patterns catalogue, one line each. After that come:

- the pairs of patterns that people mix up;
- seven decision trees (question-by-question guides);
- a complexity budget;
- the anti-patterns (common bad designs);
- ten questions to ask before you add anything.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser).

The page is short on purpose. Every row links to the chapter that teaches the pattern, or to the deep dive on this site that already covers it.

> **Aha!** If you remember only one column from the big tables, remember **Hard boundary**. It is the point where the pattern stops being worth its cost, or stops working. Most architecture mistakes are not from using the wrong pattern. They come from using the right pattern past its boundary.

## Every pattern on one line

In a hurry? Find your pattern and jump to the **Hard boundary** column. Most mistakes begin there.

How to read each row:

- **Problem it solves:** the need that the pattern answers. Where possible, it uses NexusCommerce words.
- **Use when:** the sign that you need it. If you cannot see this sign in your own system, stop.
- **Don't use when:** the trap of building more than you need.
- **Hard boundary:** where it breaks, or what it always costs.
- **Azure service:** where you would build it on Azure. Check the current tiers and limits on Microsoft Learn.

### Structuring the inside (Chapters 1–2)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Layered (n-tier)** | UI, rules and data access are mixed together | Apps that mostly create, read, update and delete (CRUD), a small team, a short life | You must test rules without a database | Layers point down to data access. So the business code ends up depending on the database code. | App Service, Azure SQL Database | [Ch 1](#dp-layered-hexagonal-clean) |
| **Hexagonal (ports and adapters)** | Business rules are stuck to SQL, SDKs and HTTP | Outside systems change and affect you (PayRail, LedgerPro, TaxCalc). Rules are worth unit-testing. | Simple CRUD over tables. There will only ever be one adapter. | It says nothing about the inside of the hexagon. Every port is an interface plus mapping code that you must maintain. | Any host; adapters for Azure SQL Database, Service Bus, Blob Storage | [Ch 1](#dp-layered-hexagonal-clean) |
| **Clean architecture** | Code depends on frameworks and drivers | Business areas with many rules that live long, with several ways in (web, jobs, API) | Prototypes. Teams that turn it into four projects for each feature. | Code depends only inwards. The price is extra code and steps for each feature. | Any host | [Ch 1](#dp-layered-hexagonal-clean) |
| **Onion architecture** | Same as clean, with the domain model in the centre | You design the domain model first | Same traps as clean | It differs from clean mostly in words. Never use both in one codebase. | Any host | [Ch 1](#dp-layered-hexagonal-clean) |
| **Modular monolith** | A big tangled app with several teams working inside it | Several teams, one deployable, split points not yet proven | Three developers and one domain. A tidy monolith is enough. | Boundaries are only as strong as the architecture tests. It is still one process, so it fails and scales as one. | App Service or Container Apps; Azure SQL Database with a schema per module | [Ch 2](#dp-modular-monolith-ddd) |
| **Bounded context** | One word has many meanings ("Customer" means four things) | Different parts of the business use words differently | Common areas that a ready-made package already handles | A model is correct only inside its boundary. Every crossing needs translation. | — | [Ch 2](#dp-modular-monolith-ddd) |
| **Aggregate** | Business rules are spread over many objects and transactions | A rule must be true when you save (an order within the credit limit) | Reports and read models | One transaction for each aggregate. Rules across aggregates become eventually consistent (correct after a short delay). | One Azure SQL Database transaction, or one Cosmos DB document | [Ch 2](#dp-modular-monolith-ddd) |
| **Value object and entity** | Simple types used for everything: decimals for money, strings for codes | Ideas known by their value: Money, VolumeTier, SupplierCode | Things with an ID that change over time (make them entities) | Value objects never change and are compared only by value | — | [Ch 2](#dp-modular-monolith-ddd) |
| **Domain events** | One module must react to another without calling it directly | Something happened that other modules care about | Calls inside one module. Commands (orders to do something) pretending to be events. | Events inside one process are lost if it crashes. To cross processes they need an outbox. | In-process dispatcher, then Service Bus | [Ch 2](#dp-modular-monolith-ddd) |
| **Repository** | Database details get into the business code | One repository for each aggregate root | A generic `IRepository<T>` over every table | It loads and saves whole aggregates. Queries for screens belong in read models. | EF Core over Azure SQL Database | [Ch 2](#dp-modular-monolith-ddd) |

### Distributed data and transactions (Chapters 3–5)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Saga, orchestrated** | One business transaction across services, without two-phase commit | Four or more steps, undo steps, and someone must see the progress | Everything is in one database. Use a local transaction. | Steps are not isolated. Undo steps must be safe to repeat and can fail. The orchestrator is now critical. | Durable Functions or the Durable Task Scheduler; Service Bus | [Ch 3](#dp-saga) |
| **Saga, choreographed** | The same, without a central controller | Two or three participants and a simple success path | Long flows or many branches | Nobody owns the whole flow. With more than a few handlers it becomes event spaghetti. | Service Bus topics, Event Grid | [Ch 3](#dp-saga) |
| **Compensating transaction** | Cancel a finished step in a way the business accepts | A step cannot be rolled back (a PayRail capture) | A step cannot be undone at all (an email was sent). Put it after the pivot. | Compensation is a new business action, not a real undo. It needs retries and a queue for people to handle. | Durable Functions activities | [Ch 3](#dp-saga) |
| **CQRS** | One model must serve very different reads and writes | There are many more reads than writes, reads need another shape, or reads slow writes | CRUD screens. Reads that match the write model. | The read side is a little old by design. You must change two models. | Azure SQL Database writes, Cosmos DB read models | [Ch 4](#dp-cqrs-event-sourcing) |
| **Event sourcing** | History is lost and you cannot replay what happened | Audit, questions about the past, money records (credit-limit changes) | Simple catalogue admin screens. Data you must delete when asked. | Events are kept forever. You must handle versions, snapshots and replay time. Asking "what is true now?" is awkward. | Cosmos DB with the change feed; Marten on PostgreSQL; EventStoreDB, rebranded KurrentDB (check the name) | [Ch 4](#dp-cqrs-event-sourcing) |
| **Materialized view** | Slow queries are calculated again on every request | Reads that join many aggregates or services | The read must always be fully up to date | Data can be a little old. Rebuilding costs money when the shape changes. | Cosmos DB change feed plus Azure Functions | [Ch 4](#dp-cqrs-event-sourcing) |
| **Sharding** | One database cannot hold or serve all the data | You need more storage or speed than one partition or server gives | You have not yet tried indexes, caching and a bigger server | The shard key is very hard to change. Queries across shards are expensive. Busy keys cause problems. | Cosmos DB partition keys and hierarchical partition keys; Azure SQL Database with a shard map | [Ch 5](#dp-sharding-index-static) |
| **Index table** | Searches use a field that is not the shard key | "All orders for supplier Geeta" when data is partitioned by buyer | An index inside one partition works, or the query is rare enough to search everywhere | The index is a little behind and needs its own writes and storage | A second Cosmos DB container fed by the change feed | [Ch 5](#dp-sharding-index-static) |
| **Static content hosting** | App servers are busy sending images and PDFs | Files that rarely change and are often read | Content that needs a permission check on each request (use a valet key) | Removing old cached copies is hard. Anything private needs SAS, never a public container. | Blob Storage static website plus Azure Front Door | [Ch 5](#dp-sharding-index-static) |

### Integration, decomposition and the edge (Chapters 6–8)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Strangler fig** | Replace an old system without doing it all at once | A large old system where you can intercept calls at one point | Small systems you can rewrite in weeks. No place to intercept. | The facade can be a bottleneck and a single point of failure. Running old and new means months of two-way data copying. | Azure API Management or Azure Front Door routing; YARP | [Ch 6](#dp-strangler-acl) |
| **Branch by abstraction** | Swap a part while the main branch keeps releasing | Replacing a library, SDK or engine inside your own code | Replacing a whole outside system (use strangler fig) | Two versions exist at once. You must remove the abstraction and flags afterwards. | App Configuration feature flags | [Ch 6](#dp-strangler-acl) |
| **Anti-corruption layer** | Another system's ideas spread into your code (status "7Z") | You connect to a system whose model you do not control | Same bounded context, or very simple mapping | One more network step, and a part someone must look after for as long as you connect | Container Apps or Azure Functions | [Ch 6](#dp-strangler-acl) |
| **Gateway routing** | Apps must know the address of every service | Several backends behind one host name | There is only one backend | Everyone depends on it: if it is down all are down, settings grow, and one team can slow others | Azure API Management, Application Gateway, Azure Front Door | [Ch 7](#dp-gateway-bff) |
| **Gateway aggregation** | Apps make too many calls (11 calls per screen over 4G) | Slow networks and screens that need several services | Calls that do not belong together, or heavy logic | It depends on many services and must handle some of them failing | Azure API Management, or a BFF on Container Apps | [Ch 7](#dp-gateway-bff) |
| **Gateway offloading** | TLS, JWT checks and limits are copied in every service | Shared technical work that is not business logic | Business decisions about who is allowed to do what | Services must still check identity (zero trust). Offloading does not remove that. | Azure API Management `validate-jwt`; Azure Front Door TLS | [Ch 7](#dp-gateway-bff) |
| **Backends for Frontends** | One API cannot suit both the mobile app and the supplier portal | Different client experiences with different data shapes and owners | Only one kind of client, or BFFs that collect business logic | The number of BFFs grows and they become different. Keep them small. | Container Apps behind Azure API Management | [Ch 7](#dp-gateway-bff) |
| **Sidecar** | Each language builds retries, mTLS and secret loading again | Services in several languages (C#, Node, Python) that need the same running features | One language with a good library | An extra process for each copy: memory, delay and upgrades tied together | Dapr on Container Apps; sidecar containers | [Ch 8](#dp-sidecar-ambassador) |
| **Ambassador** | Outgoing calls are awkward: old protocols, retry handling | A proxy in front of LedgerPro. Retries and monitoring for outgoing calls. | A library inside the app already does the job | One more network step. If shared, one more single point of failure. | A sidecar container on Container Apps | [Ch 8](#dp-sidecar-ambassador) |
| **Compute resource consolidation** | Forty idle containers cost money | Little-used work with similar scale, security and failure needs | Work with different scale, legal rules or failure impact | Noisy neighbours, failures that hit several apps, releases tied together | Container Apps environments and workload profiles; App Service plans | [Ch 8](#dp-sidecar-ambassador) |

### Resilience and cloud-native (Chapters 9–12)

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Timeout** | Waiting forever for a slow service | Every remote call, always | — | Too short gives false failures. Too long uses up threads. Pass the deadline down the chain. | Polly v8 timeout strategy; `HttpClient` | [Ch 9](#dp-resilience) |
| **Retry with jitter** | Short faults that go away | Calls that are safe to repeat. 429s, 503s and timeouts. | Errors that will not go away. Calls not safe to repeat with no key. Long chains of calls. | Every layer multiplies the load. Retry at one layer only, with a budget (a limit). | Polly v8 `ResiliencePipeline`; `AddStandardResilienceHandler()` | [Ch 9](#dp-resilience) |
| **Circuit breaker** | Calling again and again a service that is already failing | Failures that last seconds to minutes | Very short faults (a retry is enough). Calls inside one process. | Each instance keeps its own state. Limits need tuning. Useless without a fallback (plan B). | Polly v8; Dapr resiliency policies; API Management backend circuit breaker (check your tier) | [Ch 9](#dp-resilience) |
| **Bulkhead** | One slow service uses up shared threads, connections or queues | Critical and less important work share resources | A small service with one job and one dependency | Some pools sit idle while others wait. You must plan the size of each pool. | Polly concurrency limiter; separate Container Apps or Service Bus queues | [Ch 9](#dp-resilience) |
| **Claim check** | Large message bodies sent through a broker | Bodies bigger than the broker allows, or costly to move | Small messages | Two stores must agree. Blobs need deleting later. Decide who may read the reference. | Blob Storage plus Service Bus or Event Grid | [Ch 10](#dp-claim-check-async) |
| **Asynchronous request-reply** | Long work over HTTP times out | Work that takes longer than a client will wait (four-minute price lists) | Fast operations | Clients keep asking for status, you need a status store, and clients must be smarter | Durable Functions HTTP API (202 plus a status URL); Service Bus; Container Apps jobs | [Ch 10](#dp-claim-check-async) |
| **Valet key** | Uploads and downloads pass through the API servers | Large files moved between clients and storage | Content you must check before it is stored (add quarantine) | A leaked token works until it ends. Limit its scope and lifetime strictly. | Blob Storage user delegation SAS | [Ch 10](#dp-claim-check-async) |
| **Geode** | One region is far from most users | Users around the world who should use the nearest node | Data that must stay in one place, or strict consistency everywhere | Needs a data store that accepts writes in many regions, and a plan for clashes | Azure Front Door; Cosmos DB multi-region writes | [Ch 11](#dp-geode-stamps) |
| **Deployment stamps** | Size limits, noisy neighbours, rules about where data must stay | Software for many tenants that is too big for one deployment | A few tenants that fit easily in one deployment | You must route tenants, run each stamp and report across stamps | Azure Front Door; Bicep per stamp; Container Apps; Cosmos DB or Azure SQL Database per stamp | [Ch 11](#dp-geode-stamps) |
| **Multi-region active-active** | A region fails, or users are far away | Almost no downtime is needed and the business case is proven | Most systems. Active-passive (one spare region) is cheaper and simpler. | Write clashes, about double the servers, hard testing | Azure Front Door; Cosmos DB multi-region writes (last-writer-wins or custom resolution) | [Ch 11](#dp-geode-stamps) |
| **Gatekeeper** | Trusted services are open to the internet | Public APIs in front of sensitive services | Only internal traffic on a private network | It must stay simple and only check requests. It is one more step. | Azure Front Door WAF, Application Gateway WAF, Azure API Management, Private Link | [Ch 12](#dp-ops-security) |
| **Federated identity** | You would have to store partners' passwords | Buyers' staff sign in with their own company account | One internal app with its own users | You must set up trust and map claims (user details) per partner. If their sign-in is down, yours is too. | Microsoft Entra ID; Entra External ID (check current features) | [Ch 12](#dp-ops-security) |
| **Health endpoint monitoring** | The load balancer cannot tell a sick instance from a healthy one | Anything behind a load balancer or orchestrator | Deep checks of other services used for liveness (is it alive?) | Deep checks can restart every instance. The output must not show internal details. | ASP.NET Core health checks; Azure Front Door and Container Apps probes | [Ch 12](#dp-ops-security) |
| **External configuration store** | Settings and secrets are spread over files and pipelines | Many services and environments, feature flags | One tiny app | The app needs the store to start. Cache and refresh with care. | App Configuration with Key Vault references and managed identity | [Ch 12](#dp-ops-security) |
| **Throttling** | One tenant or caller uses up shared capacity | Fair use between tenants, protecting a service | To hide a capacity problem you should fix | You must publish limits and reply 429 with Retry-After | Azure API Management `rate-limit-by-key` | [Ch 12](#dp-ops-security) |
| **Quarantine** | Files from outside are not scanned | Supplier CSVs, documents, images | Files from your own trusted pipeline | It adds delay. Scanners miss things, so keep least privilege (minimum access) after it. | Blob Storage with Defender for Storage malware scanning (check the feature names) | [Ch 12](#dp-ops-security) |

### The rest of Microsoft's catalogue, briefly

These catalogue patterns do not have their own chapter. The other tracks teach most of them in depth.

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Cache-Aside** | The same slow data is read again and again | Data read often that may be a little old | Data written often or that must be fresh | Removing old entries, many requests hitting the database at once, old reads after writes | Azure Managed Redis | [System Design Ch 6 · Caching patterns](#sd-caching/h-3-the-five-caching-patterns) |
| **Competing Consumers** | One consumer cannot keep up | Separate messages that can be handled in parallel | You need strict order | Order is lost. Every consumer must be idempotent. | Service Bus queues; KEDA scale rules | [Services Ch 6 · Messaging patterns](#services-messaging/h-messaging-patterns-you-ll-use-every-week) |
| **Leader Election** | Every instance repeats a job that should run once | Outbox relays, schedulers | A managed orchestrator or single-instance job already does it | Two leaders at once (split brain) without fencing tokens (leader version numbers) | Blob Storage lease; Durable Functions singletons | [System Design Ch 9 · Leader election with a Blob lease](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) |
| **Pipes and Filters** | One giant processing step | Work in several stages that need different scale | A few simple steps | Delay and failure handling at every stage | Azure Functions, Service Bus, Container Apps jobs | [System Design Case 5 · Pipeline of retryable steps](#sd-case-video/h-deep-dive-2-the-transcoding-pipeline-as-a-dag-of-retryable-steps) |
| **Priority Queue** | Urgent work waits behind large batch work | Different service levels (checkout vs nightly reports) | Everything is equally urgent | Low-priority work may never run | Separate Service Bus queues or subscriptions | [System Design Case 3 · Priority queues and DLQs](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) |
| **Publisher/Subscriber** | One sender and many interested receivers | Events sent to consumers you do not know yet | Commands to one receiver | The message shape becomes a public promise | Service Bus topics, Event Grid | [Messaging Ch 1 · Queue, topic and event stream](#messaging-why/h-the-three-shapes-queue-topic-and-event-stream) |
| **Queue-Based Load Leveling** | Sudden spikes overload a service | Traffic in bursts where waiting is acceptable | The caller needs an answer now | Delay grows as the queue grows | Service Bus, Storage Queues | [Services Ch 11 · Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) |
| **Rate Limiting** | You may go over another service's limit (client side) | Calling limited services like TaxCalc at a controlled speed | You own the other service and can scale it | Work waits in your queue. Choose a limit per instance or for all. | Polly rate limiter; Azure Managed Redis | [System Design Ch 8 · Rate limiting](#sd-resilience/h-part-a-rate-limiting) |
| **Scheduler Agent Supervisor** | Remote steps fail silently in long flows | Long flows that need watching and repair | Sagas that a durable orchestrator already watches | The supervisor must be safe to repeat and always running | Durable Functions, Durable Task Scheduler | [Services Ch 5 · Reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) |
| **Sequential Convoy** | Keep order for each key, run different keys in parallel | Order needed per order or per buyer | You do not need order | Speed per key is limited. A busy key can stall. | Service Bus sessions | [Messaging Ch 4 · Sessions](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) |

> **Watch out!** Microsoft's catalogue has both **Rate Limiting** and **Throttling**. They work in opposite directions. With rate limiting, the **client** slows its own calls so another service does not throttle it. With throttling, the **server** refuses work above a limit. NexusCommerce rate-limits its calls to TaxCalc and throttles its own tenants.

### Supporting patterns taught elsewhere on this site

Microsoft's catalogue does not include these. But almost every distributed pattern above depends on them. This track does not teach them again.

| Pattern | Problem it solves | Use when | Don't use when | Hard boundary | Azure service | Chapter or deep dive |
|---|---|---|---|---|---|---|
| **Transactional outbox** | Two separate writes: the database saves but the message is lost, or the reverse | Any data change that must send a message | Nothing needs to know about the change | Messages arrive at least once, so consumers must be idempotent. The sender can fall behind. | Azure SQL Database outbox table and relay; Cosmos DB change feed | [Messaging Ch 3 · Make it one write](#messaging-outbox/h-the-insight-make-it-one-write) |
| **Inbox (idempotent consumer)** | The same message arrives twice and is handled twice | Every consumer on a broker that may repeat messages | Operations that are safe to repeat by nature | The inbox table grows. It must use the same transaction as the business data. | Azure SQL Database inbox table | [Messaging Ch 3 · The inbox](#messaging-outbox/h-the-inbox-the-outbox-s-twin) |
| **Idempotency key** | Retries repeat an action, such as a second payment | Payments, orders, any POST that may be retried | Reads, and writes that are safe to repeat by nature | Two copies at the same time need a lock or a unique constraint. Keys must be kept for some time. | Azure SQL Database or Cosmos DB key table | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) |
| **Correlation ID and trace context** | Nobody can follow one request across services | Every step, direct and through messages | — | The ID gets lost at queues, batch jobs and sidecars unless you pass it on yourself | Application Insights with OpenTelemetry | [Services Ch 4 · W3C Trace Context](#services-observability/h-w3c-trace-context-the-passport-stamp) |
| **Dead-letter queue** | Broken (poison) messages block or repeat forever | Every queue and subscription | — | A DLQ with no owner and no replay tool silently loses data | Service Bus dead-letter subqueue | [Messaging Ch 8 · Dead-letter queues](#messaging-failures/h-dead-letter-queues-the-lost-property-office) |

## Strategy, adapter and decorator: small everyday patterns

These three live inside one service. All of them hide something behind an **interface** (a list of methods that a class promises to have).

**Strategy: swap the rule.** Each way of doing a job becomes its own class with the same interface, and one place chooses it. Use it when the rules are long, need different data, or the same cases repeat in several places. For four one-line cases in one method, a `switch` is clearer. Don't add five classes to save five lines.

**Adapter: keep a vendor at the edge.** You write an interface in your own words, such as "send a message to this customer". One class translates it to the vendor's library. If NexusCommerce changes its mail provider, only that class changes. Translate the vendor's errors too, or your code still depends on them. Shape the interface from your needs, not from their method names. A fake adapter also makes tests easy.

**Decorator: add a duty around a class.** A decorator has the same interface as the thing it wraps. So logging, caching and retries can each be a small class around the search. Order changes behaviour. This drawing reads from the outside in.

```mermaid
flowchart LR
  A["Logging"] --> B["Cache"] --> C["Retry"] --> D["Product search"]
```

Here the log sees every call, and retries happen only for real searches. If logging sat inside the cache, it would miss the cached answers. Test each class alone, then test the order once.

| You want to change | Pattern |
|---|---|
| Which rule runs | Strategy |
| Which outside library you talk to | Adapter |
| What happens around a call | Decorator |

## Boundary pairs people confuse

Two names sound alike, and the meeting has already used the wrong one. Read that pair here.

Interviewers like these pairs, and design reviews often get them wrong. For each pair there is a clear difference, a table and a one-line boundary check.

### Saga vs two-phase commit vs outbox

All three are about keeping data consistent (in agreement). That is why people mix them up. But they work at very different sizes.

| | Saga | Two-phase commit (2PC) | Transactional outbox |
|---|---|---|---|
| **Scope** | Several services, several databases | Several resources under one coordinator | One service: its database plus a broker |
| **Guarantee** | Every step finishes or is undone, after some time | All commit or none commit, at once | The data change and its message are both saved, or neither is |
| **Isolation** | None: others can see half-finished work | Yes, by keeping locks until the end | Only the local transaction |
| **Failure mode** | An undo step fails, so the saga gets stuck | The coordinator dies while everyone holds locks | The sender falls behind, or messages arrive twice |
| **On Azure** | Durable Functions, Service Bus | Elastic transactions span only Azure SQL databases (check the docs); Service Bus, Cosmos DB and PayRail can't join | An outbox table in Azure SQL Database, or the Cosmos DB change feed |

For example, one of Mary's orders needs a credit hold and a payment. The saga decides the next step. The outbox makes sure that the message about each step is really sent.

They do not replace each other. They work as layers. Here is a saga where every step uses an outbox:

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

> **Boundary check:** An outbox makes **one** service tell the truth: saved data and sent message match. A saga makes **several** services agree, after some time. Two-phase commit makes them agree at once, by locking. It almost never works across cloud services.

> 🔗 **Deep dive:** The outbox mechanics are already covered in detail. See [Messaging · Ch 3 · The dual-write trap and the outbox — Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you).

### CQRS vs event sourcing

People often learn them together, so they think they are one pattern. But they answer different questions. For example, a fast supplier dashboard needs CQRS. "What was Mary's credit limit in March, and who changed it?" needs event sourcing.

| | CQRS | Event sourcing |
|---|---|---|
| **What it changes** | **How** you read and write: two models | **What** you store: events instead of current state |
| **Needs the other?** | No. CQRS with a normal write side that stores current state is common and cheap. | Almost always needs CQRS, because replaying events to answer a query is slow |
| **Main cost** | Read models are a little behind | Events are kept forever: versioning, snapshots, upcasting (converting old events), erasing |
| **At NexusCommerce** | Supplier analytics and the catalogue read model | Seema's credit-limit ledger, and nothing else |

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

> **Boundary check:** CQRS splits reading from writing. Event sourcing is a choice about what you store. You can freely use CQRS without event sourcing. Use event sourcing only where the history itself **is** what the business needs.

### API gateway vs BFF vs service mesh

For example, checking a token is work for the gateway. One answer for a mobile screen, made from eleven calls, is work for the BFF. Retries between Orders and Catalogue are work for the mesh.

| | API gateway | Backend for Frontend | Service mesh |
|---|---|---|---|
| **Traffic** | North-south (into the system): every client into the platform | North-south: one client experience | East-west (inside): service to service |
| **Owner** | Platform team | The team that owns that client | Platform team |
| **Does** | Routing, login checks, limits, versions | Shapes and combines data for one client | mTLS, retries, traffic splitting and telemetry (monitoring data) between services |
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

> **Boundary check:** The gateway serves **everyone** at the edge. A BFF serves **one experience** at the edge. A mesh serves the **services** inside. If your BFF calculates prices, it has crossed its boundary.

> 🔗 **Deep dive:** Gateway and BFF basics are already covered in detail. See [Services · Ch 7 · Gateways, APIs and discovery — What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do).

### Sidecar vs ambassador vs library

For example, nine services in C# only: a library. Services in C#, Node and Python with the same need: a sidecar. One old protocol towards LedgerPro: an ambassador.

| | Library | Sidecar | Ambassador |
|---|---|---|---|
| **Runs** | Inside your process | A separate process next to each instance | A sidecar (or a shared proxy) for outbound calls |
| **Languages** | One implementation per language | Any language | Any language |
| **Extra latency** | None | One local network step | One local network step |
| **Upgrades** | Release every service again | The platform upgrades it, sometimes without asking (Dapr on Container Apps upgrades automatically and can't be pinned) | The platform or the owning team |
| **Best for** | Services all in one language | Shared running needs across services in several languages | Old protocols, or client-side retry handling towards one remote system |

> **Boundary check:** An ambassador is a sidecar with one clear job. It represents your service to **one** outside system, such as LedgerPro. If the need is the same in every language and every direction, use a plain sidecar. If you have only one language, start with a library.

### Claim check vs valet key

Both exist because some data is too big. The difference is **who moves the bytes**. For example, Geeta's app uploads its catalogue file itself: valet key. Your worker gets only the address of that file in a message: claim check.

| | Claim check | Valet key |
|---|---|---|
| **Problem** | The message is too big for the **broker** | The file is too big for your **API** |
| **Who moves the bytes** | Your services, through storage | The client, directly to or from storage |
| **The token** | A reference inside a message. The consumer reads it with its own managed identity. | A limited token with an end time, given to the client (a user delegation SAS) |
| **Main risk** | Blobs that nobody deletes. A reference that lasts longer than its blob. | A leaked token that works until it ends |

At NexusCommerce they work together in one flow:

```mermaid
sequenceDiagram
  participant P as Geeta's supplier app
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

> **Boundary check:** Valet key is about the **client's** path to storage. Claim check is about the path between services through the **broker**. Neither one scans the file. That is quarantine ([Chapter 12](#dp-ops-security)).

### Retry vs circuit breaker vs bulkhead

| | Retry | Circuit breaker | Bulkhead |
|---|---|---|---|
| **Assumes the failure is** | Short | Long | Able to spread |
| **Action** | Try again, later | Stop trying for a while | Keep the damage in one place |
| **Alone, it causes** | A retry storm | Fast failures. But slow calls still use up threads unless a timeout stops them. | Damage is contained, but still slow |

For example, ShipWise misses one call: retry. ShipWise is down for ten minutes: circuit breaker. ShipWise is slow, and the PayRail calls must not wait for it: bulkhead.

They belong in one pipeline, in a planned order. This is the order used by the standard HTTP resilience handler in `Microsoft.Extensions.Http.Resilience`. Check the docs for its current defaults.

```mermaid
flowchart LR
  req["Outgoing call"] --> rl["Rate limiter"]
  rl --> tt["Total timeout"]
  tt --> rt["Retry<br/>backoff and jitter"]
  rt --> cb["Circuit breaker"]
  cb --> at["Attempt timeout"]
  at --> dep["ShipWise"]
```

> **Boundary check:** Each one handles a different thing:
>
> - Retry handles **short faults**.
> - The circuit breaker handles **outages**.
> - The bulkhead limits the **blast radius** (how far damage spreads).
> - The timeout makes all three possible.
>
> A breaker without a timeout still lets a 30-second ShipWise use up all your threads.

> 🔗 **Deep dive:** Backoff, jitter and retry budgets are already covered in detail. See [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets).

### Sharding vs partitioning vs index table

For example, orders lie together by buyer, so Mary's list is quick. Geeta asks by supplier, and that question visits every partition. An index table gives her a short way.

| | Partitioning | Sharding | Index table |
|---|---|---|---|
| **What it is** | Splitting data into parts, maybe on one server | Partitioning across servers or physical partitions | A second copy of keys, sorted by another field |
| **Why** | Easier management, skipping unneeded data, archiving | Grow beyond one machine | Make searches on other fields cheap after you have sharded |
| **Cost** | Low | Stuck with the shard key, cross-shard queries, busy keys | Extra writes, data a little behind, extra storage |

> **Boundary check:** In Cosmos DB you choose the **logical** partition key. Cosmos DB manages the **physical** partitions. So it does the technical work of sharding for you, except the one choice that matters. An index table does not fix a bad shard key. It only makes one certain query cheap.

> 🔗 **Deep dive:** Shard keys and hotspots are already covered in detail. See [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key).

### Geode vs deployment stamps vs active-active

For example, Mary's chain in its own copy is a stamp. A catalogue that every region can read and change is a geode.

| | Geode | Deployment stamps | Multi-region active-active |
|---|---|---|---|
| **Unit** | Many nodes over one shared, copied data layer. Any node serves anyone. | Separate full copies, each serving some of the tenants | Two or more regions taking live traffic at once |
| **Data** | Copied around the world, written in many places | Separate for each stamp | Copied, written in more than one region |
| **Main goal** | Speed for users all over the world | Growth, keeping tenants apart, data staying in its country, limited failure impact | Stay available: RTO (time to recover) close to zero |
| **Hard part** | Write clashes | Routing tenants and running many copies | Write clashes and cost |

```mermaid
flowchart TB
  subgraph geo["Geode"]
    g1["Node EU"] -.->|"reads and writes"| gd["Cosmos DB<br/>multi-region writes"]
    g2["Node APAC"] -.->|"reads and writes"| gd
  end
  subgraph stamps["Deployment stamps"]
    s1["Stamp A<br/>tenants 1 to 400"] --> d1["Own data"]
    s2["Stamp B<br/>Mary's chain"] --> d2["Own data"]
  end
  subgraph aa["Active-active pair"]
    r1["Region 1 live"] -.->|"replication both ways"| r2["Region 2 live"]
  end
```

> **Boundary check:** Stamps split **tenants**. A geode spreads **users**. Active-active doubles **regions**. You can combine them. Each stamp can be active-passive across a pair of regions. A geode is one way to build active-active.

### Hexagonal vs clean vs onion

For example, Amit draws PayRail outside a hexagon, and Rohan draws it in the outer circle. Both drawings keep it away from the price rules.

| | Hexagonal | Clean | Onion |
|---|---|---|---|
| **Origin** | Alistair Cockburn, mid-2000s | Robert C. Martin, blog post 2012, book 2017 | Jeffrey Palermo, 2008 |
| **Core picture** | An inside and an outside, joined by ports and adapters | Circles inside circles, with one dependency rule | The domain model in the centre, layers around it |
| **Named layers** | None: just inside and outside | Entities, use cases, interface adapters, frameworks and drivers | Domain model, domain services, application services, infrastructure |
| **Reach for it when** | You need to swap or fake the outside world | You want a clear class for each use case | You design the domain model first |

> **Boundary check:** All three say one thing: **business rules do not depend on infrastructure** (databases, frameworks, networks). Choose one set of words for each codebase. A team that argues about which one it uses has stopped talking about the domain.

### Strangler fig vs branch by abstraction vs anti-corruption layer

For example, one invoice type moves to the new service: strangler fig. Its code changes behind one interface: branch by abstraction. "7Z" becomes "OnHold": anti-corruption layer.

| | Strangler fig | Branch by abstraction | Anti-corruption layer |
|---|---|---|---|
| **Level** | System: send traffic another way | Code: swap a part behind an interface | Model: translate ideas |
| **Goal** | Replace a system | Replace a part | Protect your model. Replacing is optional. |
| **It's finished when** | The old system is switched off | The old version is deleted | Never, as long as you still connect to it |

All three run at the same time during the LedgerPro move in [Chapter 6](#dp-strangler-acl):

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

> **Boundary check:** Strangler fig works on the **system**. Branch by abstraction works on the **code**. The ACL works on the **model**. A strangler without an ACL lets "7Z" get into the new system.

> 🔗 **Deep dive:** Strangler fig basics are already covered in detail in [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern).

## Decision trees

No time to read? Take one tree, start at the top question and answer honestly. There are seven, one for each family of decisions.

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

> 🔗 **Deep dive:** Characterisation tests with agents are already covered in detail. See [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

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

> 🔗 **Deep dive:** RTO, RPO and the DR strategies are already covered in detail. See [System Design · Ch 11 · Multi-region and disaster recovery — The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof).

## Complexity budget

"It's only one more pattern" is true every time, and that's the problem.

Every pattern uses part of your team's **complexity budget**. These are the things the team must learn, run, monitor and fix at 3 a.m. Spend the budget where the benefit is high. Every costly pattern must have a crisis that justifies it.

The two charts below place each pattern by complexity (left to right) and benefit (bottom to top). **The positions are opinions**, for a platform like NexusCommerce in year 3 with several domain teams. Your situation will move the dots.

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

- **Top-left first.** Timeouts, health endpoints, valet keys, an outbox and a hexagonal core are cheap and pay back very quickly. Most teams do not spend enough here.
- **Top-right needs a written reason.** This covers orchestrated sagas, deployment stamps, sharding and event sourcing for a ledger (money records). Before you release them, have a named crisis, an owner, a dashboard and a runbook (step-by-step help for problems).
- **Bottom-right needs a "no".** "Event sourcing everywhere", two-phase commit across cloud services, a service mesh for six services and active-active writes without a plan for clashes. These cost more than they give.
- **Check the positions every year.** A pattern can move right when the person who understood it leaves. Amit's saga is cheap while Amit is in the team.

## Anti-pattern quick list

Read only the column "The smell" and stop where you smile. That's your row.

| # | Anti-pattern | The smell | The one-line fix | Chapter |
|---|---|---|---|---|
| 1 | **Big-bang rewrite** | "We will switch over when the new system is finished" | Strangler fig plus an ACL, one slice at a time | [6](#dp-strangler-acl) |
| 2 | **Distributed monolith** | Services that must be released together | Join them again, or separate them with events and stable contracts | [2](#dp-modular-monolith-ddd), [13](#dp-selection-matrix) |
| 3 | **Shared database across services** | Orders reads Inventory's tables | One database per service. Read through APIs, events or read models. | [2](#dp-modular-monolith-ddd) |
| 4 | **Business rules in stored procedures** | You cannot test a discount without a database | Move rules into the domain core behind ports | [1](#dp-layered-hexagonal-clean) |
| 5 | **Vendor SDK leakage** | One PayRail upgrade changes 40 files | Put the SDK inside an adapter behind a port | [1](#dp-layered-hexagonal-clean) |
| 6 | **Layer lasagne** | Interfaces for everything, four projects for each feature | Use ports only where something changes or needs a fake | [1](#dp-layered-hexagonal-clean) |
| 7 | **Generic repository** | `IRepository<T>` over every table | One repository per aggregate root, or use the `DbContext` directly | [2](#dp-modular-monolith-ddd) |
| 8 | **Dual write** | Save to the database, then publish, and hope | Transactional outbox | [3](#dp-saga) |
| 9 | **Event spaghetti** | Seven handlers, and nobody can say what happens next | Use an orchestrator for any flow longer than a few steps | [3](#dp-saga) |
| 10 | **Compensation as an afterthought** | Credit stays held for three days after a failed checkout | Design undo steps, the pivot step and timeouts together with the success path | [3](#dp-saga) |
| 11 | **CQRS everywhere** | Two models for a settings screen | CQRS only in contexts where reads and writes are different | [4](#dp-cqrs-event-sourcing) |
| 12 | **Event-sourcing CRUD** | Event-sourced catalogue admin screens | State storage plus an audit table | [4](#dp-cqrs-event-sourcing) |
| 13 | **Hot or fan-out partition key** | Supplier queries visit every partition. One very large tenant fills one partition. | Hierarchical partition key, or an index table | [5](#dp-sharding-index-static) |
| 14 | **App servers serving files** | Images and PDFs use up API capacity | Static content hosting plus a CDN (network of cache servers) | [5](#dp-sharding-index-static) |
| 15 | **Legacy model leakage** | Status "7Z" appears in new code | Anti-corruption layer at every touchpoint | [6](#dp-strangler-acl) |
| 16 | **Fat gateway** | Pricing logic in API Management policies | Keep the gateway for routing, offloading and limits only | [7](#dp-gateway-bff) |
| 17 | **BFF per screen** | Twelve BFFs, each with copies of business rules | One BFF for each client experience. Rules stay in domains. | [7](#dp-gateway-bff) |
| 18 | **Nanoservices** | Forty idle containers | Put workloads with similar needs together | [8](#dp-sidecar-ambassador) |
| 19 | **Double retries** | The sidecar and the library both retry | Retry at exactly one layer | [8](#dp-sidecar-ambassador), [9](#dp-resilience) |
| 20 | **No timeouts** | One slow service uses up all the threads | Set timeouts on every remote call, with deadlines | [9](#dp-resilience) |
| 21 | **Retry storm** | Load becomes three times bigger during an outage | Jitter, retry budgets and a circuit breaker | [9](#dp-resilience) |
| 22 | **Big payloads on the bus** | A 200 MB CSV file sent through Service Bus | Claim check | [10](#dp-claim-check-async) |
| 23 | **Long-running synchronous HTTP** | Four-minute requests time out | Asynchronous request-reply | [10](#dp-claim-check-async) |
| 24 | **Uploads through the API** | API servers pass gigabytes through | Valet key, plus quarantine | [10](#dp-claim-check-async), [12](#dp-ops-security) |
| 25 | **Active-active by default** | Two write regions and no plan for clashes | Active-passive, unless the RTO shows you need more | [11](#dp-geode-stamps) |
| 26 | **Shared-everything multi-tenancy** | One tenant's promotion slows everyone | Deployment stamps and throttling for each tenant | [11](#dp-geode-stamps), [12](#dp-ops-security) |
| 27 | **Liveness checks the database** | A short database fault restarts every instance | Keep liveness checks simple. Check other services only in readiness. | [12](#dp-ops-security) |
| 28 | **Scattered configuration and secrets** | Secrets in pipelines and app settings | App Configuration plus Key Vault references | [12](#dp-ops-security) |
| 29 | **Pattern by résumé** | "We need Kafka and a mesh" with no crisis | Ask the ten questions below | [13](#dp-selection-matrix) |

## The 10 questions before adding any pattern

If you have time for only one part of this page before the review, take this one.

The NexusCommerce architecture review board asks these questions about every proposal. Each question has a person in the room who will ask it if you do not.

1. **What crisis does this fix, in numbers?** Name the incident, the measurement or the deadline. "It is best practice" is not an answer. *(Vikram)*
2. **What is the cheapest thing that might work instead?** An index, a timeout, a cache, a module boundary, or a bigger SKU (size of server) for a month. *(Vikram)*
3. **Where does it stop?** Write the boundary in one sentence: which bounded context, which aggregate, which traffic. *(You)*
4. **What consistency do we give up, and who will notice?** Say it in business words: "the supplier dashboard can be up to a minute behind". *(Divya)*
5. **Who runs it at 3 a.m.?** Which dashboard, which alert, which runbook, which on-call list (who is on duty). *(Kiran)*
6. **What does it cost, and can an auditor follow it?** Servers, licences, people's time, and the audit trail (record of who did what). *(Seema)*
7. **How do we test it, including when it fails?** Unit, contract and failure-injection (break it on purpose) tests, on your machine and in a stamp. *(Amit)*
8. **How do we follow one request through it?** Correlation IDs and trace context on every new step and queue. *(Kiran)*
9. **Could Rohan explain it, and change it safely?** If only one person understands it, it is a risk, not a pattern. *(Rohan)*
10. **How do we remove it?** What is the way out, how long would it take, and what data must we move? *(Vikram)*

Write the answers down. A one-page proposal is enough.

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

> **Try this yourself:** Take the last pattern your team added. Fill in this template for it now. If you cannot answer questions 1, 3 and 10, discuss it at your next architecture review.

## Next steps

- [The architect's pattern selection matrix](#dp-selection-matrix)
- [The NexusCommerce story and cross-link map](#dp-story)

## Sources

- Microsoft Azure Architecture Center, "Cloud design patterns" catalogue and the individual pattern pages (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn, "Build resilient HTTP apps" for `Microsoft.Extensions.Http.Resilience`, and the Polly v8 documentation (pollydocs.org).
- Microsoft Learn (learn.microsoft.com): Azure Durable Functions and the Durable Task Scheduler, and Azure Service Bus. Also Azure Cosmos DB partitioning, change feed and multi-region writes. Also Azure Front Door, Azure API Management policies and Blob Storage user delegation SAS. Also Azure App Configuration and Dapr on Azure Container Apps.
- Dapr documentation (docs.dapr.io).
- Martin Fowler, bliki: "StranglerFigApplication", "BranchByAbstraction", "CQRS", "EventSourcing", "BoundedContext" (martinfowler.com/bliki).
- Eric Evans, *Domain-Driven Design* (Addison-Wesley, 2003); Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley, 2013).
- Alistair Cockburn, "Hexagonal Architecture" (alistair.cockburn.us); Robert C. Martin, *Clean Architecture* (Prentice Hall, 2017); Jeffrey Palermo, "The Onion Architecture" (jeffreypalermo.com, 2008).
- Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io.
- Hector Garcia-Molina and Kenneth Salem, "Sagas", Proceedings of ACM SIGMOD (1987).
- Michael Nygard, *Release It!* (Pragmatic Bookshelf, 2nd edition, 2018).
