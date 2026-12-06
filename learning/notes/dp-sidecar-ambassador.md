---
title: Chapter 8 · Sidecar, ambassador and compute resource consolidation
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce stopped nine services in three languages from reinventing retries, mTLS and secrets, tamed LedgerPro's fragile protocol, and shrank forty idle containers to eight deployables, using the Sidecar, Ambassador and Compute Resource Consolidation patterns.
---

## In short

Three patterns about **where code runs**, not what it does. A **Sidecar** puts cross-cutting capabilities (retries, mTLS, pub/sub, secrets) in a helper process that lives and dies with each service, so every language gets the same behaviour. An **Ambassador** is a sidecar with one job: speak to one awkward remote system on the service's behalf. **Compute Resource Consolidation** packs many small workloads into fewer hosts, processes or jobs, and sometimes merges services back together. Each saves real effort, and each has a hard limit: sidecars cost resources on every replica, ambassadors multiply connections, and consolidation widens the blast radius.

> **Related tracks:** [Kubernetes and AKS: Ch 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle); [Observability and SRE: Ch 2 · OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel).

## The architectural crisis

**Year 2, a few weeks after the edge programme in [Chapter 7](#dp-gateway-bff).** North-south traffic, from clients into the platform, is finally clean: one edge, one certificate, one token check. Charu Bedi, SRE and platform lead, is proud of it for exactly nine days.

Then she turns around and looks at **east-west** traffic: services calling services.

**Monday, 09:20.** Charu puts a table on the platform team's screen. She's spent the weekend reading every service's start-up code.

| Service | Language | Retries | Service-to-service security | Secret loading |
|---|---|---|---|---|
| Orders | C# | Standard resilience handler, jittered | Entra tokens | Key Vault, managed identity |
| Pricing | C# | A hand-written loop, 5 attempts, no backoff | Entra tokens | Key Vault, read **once** at start-up |
| Credit | C# | Standard resilience handler | Entra tokens | Key Vault, managed identity |
| Catalog | C# | None | Entra tokens | Key Vault, managed identity |
| Payments | C# | Polly pipeline, carefully tuned | Entra tokens **and** hand-rolled mTLS | Key Vault, managed identity |
| Invoicing ACL | C# | Polly, plus LedgerPro session logic | Entra tokens | Key Vault |
| Fulfilment | Node | `axios-retry`, **retries POSTs too** | None | Pipeline variables injected as env vars |
| Supplier Onboarding | Node | None | None | A `.env` file **baked into the image** |
| Inventory | Python | `tenacity`, **retries forever**, 1-second fixed wait | Self-signed certificates on a file share (**expired**) | A JSON file mounted with a storage **account key** |

"Nine services," Charu says. "Three languages. Nine ideas of what a retry is, four ideas of what a secret is, and one service doing mTLS by hand. The security review for Trisha's renewal wants every internal call encrypted and authenticated. I can't even tell them which calls exist."

Ritesh winces at the Fulfilment row. Last month, a ShipWise timeout made `axios-retry` resend a `POST /pickups` three times, and a driver turned up at a supplier's warehouse to collect the same pallet three times. He'd written that integration.

"Not your fault," Charu says. "Nobody gave you a standard. That's my job."

**Tuesday, 14:00.** Himani, the CFO, forwards the monthly cloud bill with one line highlighted: the Container Apps compute line has roughly **tripled** in a year, while orders grew about **40%**. Her email says:

> "Which of these forty things do we actually need? I asked three people and got forty answers."

Charu counts. There really are **forty** small container apps, outside the nine core services:

| Workload | Count | How it runs | Average CPU use |
|---|---|---|---|
| Supplier catalogue importers, **one per large supplier** ("Prerna's CSVs are different") | 22 | Always on, polling a storage container every minute | Around 1% |
| "Cron" containers: a `while true` loop with an hour-long sleep | 9 | Always on, one replica each | Under 1% |
| Webhook receivers: PayRail, ShipWise, TaxCalc, LedgerPro callbacks, email bounces | 5 | Always on, one or two replicas | 2–5% |
| Back-office admin tools | 3 | Always on, one replica | Under 1% |
| A "tax adapter" with one endpoint that Pricing calls on every price calculation | 1 | Always on, three replicas | 15% |

Most of them have `minReplicas: 1` because someone once saw a cold start. Two of the nine cron containers clean up a table that was dropped six months ago. Nobody knew.

**The last day of the month, 23:52. LedgerPro locks the account.** Month-end close is when everything talks to LedgerPro at once:

- the **Invoicing ACL** (C#) posts the month's last invoices;
- Nakul's **reconciliation job** (Python) reads ledger balances to compare against NexusCommerce's own totals;
- the **supplier payout job** (Node) reads settled invoices to pay suppliers like Prerna.

LedgerPro's SOAP interface allows the integration account **four concurrent sessions**, and it **locks the account for 30 minutes** if more than five logins are attempted in ten minutes. Each of the three callers logs in on its own, with its own session code, and the payout job opens a new session per batch. At 23:52 there are seven sessions; at 23:53 there's a lockout.

Kailash Gupta, who owns the LedgerPro integration, is on the bridge at 23:58:

"LedgerPro doesn't know we have three services. It sees one account behaving badly. And look at these errors: `E1201` is 'max sessions', which you must **never** retry. The payout job retried it twelve times. That's what tipped it into the lockout."

Invoices for **1,900 orders** sit unposted until 00:30. Himani's month-end close slips by a day.

```mermaid
timeline
  title Month-end night, year 2
  23.40 : Invoicing ACL starts posting the last invoices, 2 sessions
  23.47 : Reconciliation job logs in for balances, 1 session
  23.50 : Payout job opens a session per batch, 3 more requested
  23.52 : LedgerPro returns E1201 max sessions, the payout job retries it
  23.53 : Integration account locked for 30 minutes
  23.58 : Kailash joins the bridge, 1900 invoices waiting
  00.30 : Lock expires, Invoicing resumes alone
  Next day : Himani's close slips by a day
```

**Wednesday, 10:00. The platform review.** Charu leads it. Vaibhav, Kailash, Darshan, Nakul, Ritesh and Himani are there; so are you.

Vaibhav opens with his usual rule: "No rewrites. Nobody is porting Inventory from Python to C# so it can use our NuGet packages."

"Agreed," you say. "We have three separate problems, and each has a pattern with a sharp edge:

- **Every service reimplements the same plumbing in three languages.** That's a job for a **sidecar**: one out-of-process helper per replica that every language talks to over localhost.
- **Three services speak LedgerPro's protocol and fight over its sessions.** That's an **ambassador**: one protocol proxy that owns sessions, retries and circuit breaking for LedgerPro, and nothing else.
- **Forty tiny workloads idle for money.** That's **compute resource consolidation**, and also, in one or two places, admitting that a service should never have been a service.

"And all three can go wrong in ways that look like success for the first month. Let's walk through where."

Here's where things stood:

```mermaid
flowchart TB
  subgraph csharp[".NET services"]
    ord["Orders"]
    pri["Pricing<br/>retry loop, no backoff"]
    acl["Invoicing ACL<br/>own LedgerPro sessions"]
  end
  subgraph node["Node services"]
    ful["Fulfilment<br/>retries POSTs"]
    pay["Payout job<br/>session per batch"]
  end
  subgraph py["Python services"]
    inv["Inventory<br/>expired self-signed certs"]
    rec["Reconciliation job"]
  end
  ledger["LedgerPro<br/>4 sessions, lockout at 5 logins"]
  idle["40 tiny containers<br/>about 1 percent CPU"]
  acl -->|"2 sessions"| ledger
  pay -->|"3 sessions"| ledger
  rec -->|"1 session"| ledger
  ful -.->|"plain HTTP"| inv
  ord -.->|"no mTLS"| pri
```

> 🔗 **Deep dive:** What a container is, how Container Apps environments, revisions and workload profiles work, and how compute options compare, are covered in [Services · Ch 8 · Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment). Dapr's building blocks and its pub/sub model are taught in [Messaging · Ch 9 · Dapr: the universal travel adapter](#messaging-dapr-keda/h-dapr-the-universal-travel-adapter). This chapter doesn't re-teach either. It treats Sidecar, Ambassador and Consolidation as **design decisions** with boundaries.

## Pattern: Sidecar

### The core mechanics

The **Sidecar** pattern deploys a helper process **next to** each instance of a service, sharing its lifecycle and its local network. The service talks to the helper over `localhost`; the helper takes care of a cross-cutting job such as retries, mutual TLS, pub/sub, state, secrets or telemetry. Because the helper is a separate process, it works the same way whatever language the service is written in.

> **Aha!** Think of a **rally car's co-driver**. The driver drives: that's the business logic. The co-driver reads the pace notes, keeps the timing, talks on the radio and spots the hazards. They sit in the same car, start and finish together, and the team can swap in a better co-driver without retraining the driver. A Node driver, a Python driver and a C# driver can all have **the same co-driver**.

The analogy also shows the cost. Every car now carries two people. A hundred cars means a hundred co-drivers to feed, and if the co-driver isn't buckled in when the race starts, the driver is on their own.

**The algorithm in plain English:**

1. Pick a cross-cutting capability that every service needs, that behaves identically everywhere, and that you **don't** want reimplemented per language.
2. Package it as a separate process (a container image), owned by the platform team.
3. Deploy one copy **alongside every replica** of each service that needs it, in the same pod or Container App replica, so they share `localhost` and start and stop together.
4. The service calls the sidecar on a local port (`http://localhost:3500` for Dapr) using a small, language-neutral API: HTTP or gRPC.
5. The sidecar does the hard part: finds the target, encrypts with mTLS, retries with backoff, publishes to the broker, reads the secret, emits traces.
6. Configuration (which broker, which retry policy, which secret store) lives in **platform-owned files**, not in each service's code.
7. Upgrading the capability means upgrading the sidecar, not nine codebases.

```mermaid
flowchart TB
  subgraph rep["One Container Apps replica of Fulfilment"]
    app["Fulfilment, Node<br/>calls localhost:3500"]
    dapr["Dapr sidecar<br/>retries, mTLS, tracing"]
  end
  comp["Dapr components<br/>declared once by the platform team"]
  sb["Service Bus<br/>pub/sub"]
  cos["Cosmos DB<br/>state"]
  kv["Key Vault<br/>secrets"]
  cre["Credit replica<br/>with its own sidecar"]
  app -->|"plain HTTP on localhost"| dapr
  comp -.->|"configures"| dapr
  dapr -->|"managed identity"| sb
  dapr -->|"managed identity"| cos
  dapr -->|"managed identity"| kv
  dapr -->|"mTLS between sidecars"| cre
```

Here's one service-invocation call, Fulfilment (Node) asking Credit (C#) whether a buyer can take a delivery on account. Neither service writes a line of retry, discovery or TLS code:

```mermaid
sequenceDiagram
  participant F as Fulfilment, Node
  participant FS as Fulfilment sidecar
  participant CS as Credit sidecar
  participant C as Credit, .NET
  F->>FS: POST localhost 3500 invoke credit method holds
  FS->>FS: Resolve app ID credit, start a trace span
  FS->>CS: mTLS call, both sidecars present workload certificates
  CS->>C: POST localhost holds, trace context attached
  C-->>CS: 503, Credit is restarting
  CS-->>FS: 503
  FS->>FS: Retry policy says try again after backoff
  FS->>CS: mTLS call, attempt 2
  CS->>C: POST holds
  C-->>CS: 201 hold created
  CS-->>FS: 201
  FS-->>F: 201 hold created
```

> **Watch out!** That retry was **safe only because placing a credit hold is idempotent in Credit's API**: Fulfilment sends a hold ID, and Credit returns the existing hold if it sees the same ID twice. A sidecar retries whatever its policy says to retry. It has no idea whether `POST /pickups` books a second truck. Idempotency is still **your** job, sidecar or not ([Services · Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).

Dapr is the sidecar this chapter uses, but it's one of several common kinds:

| Sidecar kind | Examples | Typical job |
|---|---|---|
| **Application runtime** | Dapr | Service invocation, pub/sub, state, secrets, bindings, workflow |
| **Service mesh proxy** | Envoy in Istio | mTLS, traffic shifting, retries and telemetry with **no** code changes |
| **Telemetry agent** | OpenTelemetry Collector | Receive, batch and export traces, metrics and logs |
| **Auth proxy** | An OAuth2 proxy | Sign users in before traffic reaches a legacy app |
| **Config or secret reloader** | File-watcher helpers | Refresh mounted configuration without restarts |
| **Ambassador** | A LedgerPro protocol proxy | Speak one remote system's protocol (the next pattern) |

> 🔗 **Deep dive:** What Dapr gives you for free and what you lose to its lowest-common-denominator API are covered in [Messaging · Ch 9 · What Dapr gives you for free](#messaging-dapr-keda/h-what-dapr-gives-you-for-free) and [Messaging · Ch 9 · The intersection problem: what you give up](#messaging-dapr-keda/h-the-intersection-problem-what-you-give-up). Whether a full service mesh is worth it is in [Services · Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh).

### Pattern boundaries

**When to use it:**

- The estate is **polyglot**, and a shared library would have to be written and maintained in every language (NexusCommerce: C#, Node, Python).
- The capability must behave **identically** everywhere: one retry policy shape, one mTLS identity scheme, one way to read secrets.
- You **can't change the application**: a vendor binary or a legacy app that needs TLS, auth or telemetry bolted on.
- A **platform team** wants to own and upgrade the capability on its own schedule, separately from service releases.
- You're on a platform where the sidecar is **managed** for you (Dapr on Container Apps), so the control-plane cost is already paid.

**When NOT to use it:**

- **A single-language estate with a good library.** If every service is .NET, `Microsoft.Extensions.Http.Resilience`, Microsoft.Identity.Web and the Azure SDK give you retries, tokens and secrets **in-process**: faster, cheaper, easier to debug, and testable in a unit test.
- **Latency-critical hot paths.** Every sidecar call adds a local hop; service invocation adds **two** (caller's sidecar and callee's sidecar). Usually small, never zero.
- **Platforms without sidecars.** Azure Functions on consumption-style plans doesn't host your own sidecar containers; you'd be fighting the platform.
- **When you need the thing the abstraction hides.** If Inventory needs Service Bus sessions or Kafka offset replay, Dapr's pub/sub API won't expose it.
- **Tiny teams.** Another runtime to learn, upgrade and read logs from during an incident.

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Resource overhead per replica** | Every replica carries the sidecar's CPU and memory; 60 replicas means 60 sidecars | Account for it in sizing; don't add sidecars to services that don't use them |
| **Extra hops** | Local hop to the sidecar, and a second sidecar on the callee side for invocation | Measure p99 per hop; keep chatty hot paths in-process |
| **Start-up and shutdown ordering** | The app starts before the sidecar is ready, or the sidecar stops while the app drains | Wait for the sidecar's health endpoint; drain the app first |
| **Versioning** | On Container Apps, Azure upgrades the managed Dapr runtime and **you can't pin a version** | Contract tests against the sidecar in CI; read release notes; staging catches changes first |
| **Supported components** | On Container Apps, only GA **Tier 1 and Tier 2** Dapr components are supported | Check the list before designing around a component |
| **Two processes to debug** | The bug might be in the app, the sidecar or the component config | Correlated logs, sidecar metrics, one trace across both |
| **Local trust** | Anything in the replica can call the sidecar on localhost | Keep replicas single-purpose; use the platform's API-token and scoping features |

- A sidecar is **infrastructure**. The moment it holds business rules ("the sidecar adds a surcharge for late deliveries"), you've hidden domain logic in a component the domain team doesn't own.
- A sidecar must not become a **second deployment unit** with its own release train for each service. One image, one config scheme, owned by the platform.

> **Boundary check:** Use a sidecar for **identical, domain-free capabilities across many languages**. In a single-language estate, a library is cheaper; for business logic, a sidecar is the wrong place entirely.

Here's how NexusCommerce decided, capability by capability:

```mermaid
quadrantChart
  title Library or sidecar, per capability
  x-axis One language uses it --> Many languages use it
  y-axis Rarely changes --> Platform changes it often
  quadrant-1 Sidecar
  quadrant-2 Platform owned library
  quadrant-3 Plain library
  quadrant-4 Sidecar or thin libraries
  Pub sub across 3 languages: [0.85, 0.72]
  Service to service mTLS: [0.90, 0.60]
  Secret loading: [0.78, 0.35]
  Payments PayRail calls: [0.12, 0.30]
  Dotnet HTTP retries: [0.18, 0.55]
  Telemetry export: [0.82, 0.48]
```

So: Dapr for pub/sub, service invocation with mTLS and secrets across all nine services; the standard .NET resilience handler stays **in-process** for C#-to-external calls like PayRail, where Payments' carefully tuned pipeline is better than any generic policy.

### Monolith vs distributed

| | Inside one process | Sidecar beside each process |
|---|---|---|
| **Form** | Middleware, decorators, a shared library | A separate process on localhost |
| **Language** | Must match the app | Any language that speaks HTTP or gRPC |
| **Cost of a call** | A function call | A local network hop |
| **Upgrading the capability** | Rebuild and redeploy every service | Upgrade the sidecar image or the platform runtime |
| **Debugging** | One process, one stack trace | Two processes, two logs, one trace if you wired it |
| **Failure** | A bug crashes the app | A sidecar crash can leave a healthy app unable to talk to anything |

> **Aha!** A sidecar is just **an out-of-process library**. Everything you know about libraries still applies: versioning, compatibility, testing. You've swapped "compile-time dependency" for "network dependency on localhost", and bought language independence with a hop and a process.

### Azure and C# implementation

**The algorithm in plain English:**

1. Turn Dapr on per Container App, with an app ID and the app's port.
2. Declare **components** once on the Container Apps environment: pub/sub on Service Bus, state on Cosmos DB, secrets in Key Vault, each authenticating with a managed identity, each **scoped** to the apps that need it.
3. In C#, use `DaprClient` for invocation, pub/sub, state and secrets. In Node and Python, call the same sidecar HTTP API.
4. Put retry, timeout and circuit-breaker policies in platform configuration, not in code.
5. Keep tokens and app roles for **authorisation**; mTLS from the sidecars proves **which workload** is calling.

#### The components

On Container Apps, a Dapr component is declared on the environment using Container Apps' own component schema (simpler than the Kubernetes custom resource). These are applied with `az containerapp env dapr-component set --yaml`; check the current schema and component versions before using them.

```yaml
# components/pubsub-servicebus.yaml: one broker for every language
componentType: pubsub.azure.servicebus.topics
version: v1
metadata:
  - name: namespaceName
    value: "sb-nexus-prod.servicebus.windows.net"
  - name: azureClientId                 # user-assigned managed identity: no connection string
    value: "<client-id-of-id-dapr-pubsub>"
  - name: maxDeliveryCount
    value: "5"
scopes:
  - orders
  - fulfilment
  - inventory
  - supplier-onboarding
```

```yaml
# components/statestore-cosmos.yaml: per-app key/value state with ETags
componentType: state.azure.cosmosdb
version: v1
metadata:
  - name: url
    value: "https://cosmos-nexus-prod.documents.azure.com:443/"
  - name: database
    value: "dapr-state"
  - name: collection
    value: "fulfilment"
  - name: azureClientId
    value: "<client-id-of-id-fulfilment>"
scopes:
  - fulfilment
```

```yaml
# components/secrets-keyvault.yaml: one way to read secrets, in every language
componentType: secretstores.azure.keyvault
version: v1
metadata:
  - name: vaultName
    value: "kv-nexus-prod"
  - name: azureClientId
    value: "<client-id-of-id-secrets-reader>"
scopes:
  - inventory
  - supplier-onboarding
  - fulfilment
```

Notice **scopes**. Without them, every Dapr-enabled app in the environment could load every component. With them, the Python Inventory service can read secrets but can't touch Fulfilment's state store. Notice also that Orders and Credit (C#) aren't in the secret store's scope: they already read Key Vault in-process with managed identities, and there's no reason to change what works.

> **Watch out!** One managed identity in a component used by four apps means four apps share that identity's permissions. For secrets, consider **one secret-store component per app**, each with that app's own identity and only its own secrets. More YAML, far less blast radius.

> 🔗 **Deep dive:** Enabling Dapr on a Container App in Bicep, with app IDs, ports and role assignments, is shown in [Messaging · Ch 9 · 6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps). Managed identities for every service are in [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

#### C# with the Dapr client

Orders (C#) uses `DaprClient` for the three things that cross language boundaries: calling the Node Fulfilment service, publishing events that Python Inventory consumes, and keeping a small piece of state with optimistic concurrency.

```csharp
// Orders.Api/Program.cs (excerpt)
builder.Services.AddDaprClient();   // talks to the sidecar on localhost
builder.Services.AddSingleton<FulfilmentGateway>();
builder.Services.AddSingleton<OrderEventsPublisher>();
```

```csharp
// Orders.Api/Integration/FulfilmentGateway.cs
using Dapr.Client;

namespace Orders.Api.Integration;

public sealed class FulfilmentGateway(DaprClient dapr, ILogger<FulfilmentGateway> log)
{
    // Service invocation: Dapr resolves "fulfilment", encrypts with mTLS, applies the retry policy.
    public async Task<DeliveryQuote> QuoteAsync(QuoteRequest request, CancellationToken ct)
    {
        var quote = await dapr.InvokeMethodAsync<QuoteRequest, DeliveryQuote>(
            HttpMethod.Post, appId: "fulfilment", methodName: "api/quotes", request, ct);

        log.LogInformation("Quote {QuoteId} for order {OrderId}", quote.QuoteId, request.OrderId);
        return quote;
    }
}

public sealed record QuoteRequest(string OrderId, string BuyerOrg, string Region, int Pallets);
public sealed record DeliveryQuote(string QuoteId, DateOnly EarliestDate, decimal Price);
```

```csharp
// Orders.Api/Integration/OrderEventsPublisher.cs
using Dapr.Client;

namespace Orders.Api.Integration;

public sealed class OrderEventsPublisher(DaprClient dapr)
{
    private const string PubSub = "pubsub-servicebus";

    // Pub/sub: Inventory (Python) and Fulfilment (Node) subscribe through their own sidecars.
    public Task PublishPlacedAsync(OrderPlaced evt, CancellationToken ct) =>
        dapr.PublishEventAsync(PubSub, "order-placed", evt,
            metadata: new Dictionary<string, string> { ["partitionKey"] = evt.OrderId }, ct);
}

public sealed record OrderPlaced(string OrderId, string BuyerOrg, IReadOnlyList<OrderLine> Lines, DateTimeOffset PlacedAt);
public sealed record OrderLine(string Sku, int Quantity);
```

> **Watch out!** Publishing an event right after saving an order to the database is the **dual-write trap**: the save can succeed and the publish fail, or the other way round. Dapr's **outbox** feature can publish atomically with a state-store transaction; otherwise use your own transactional outbox. See [Messaging · Ch 9 · 5. The Dapr outbox](#messaging-dapr-keda/h-5-the-dapr-outbox) and [Chapter 3](#dp-saga).

Fulfilment keeps a little state per delivery run. The Dapr state API supports **ETags**, so two replicas can't overwrite each other's changes silently:

```csharp
// Fulfilment is in Node, but here is the same idea from a C# service using the state store.
public sealed class DeliveryRunStore(DaprClient dapr)
{
    private const string Store = "statestore-cosmos";

    public async Task<bool> TryAssignDriverAsync(string runId, string driverId, CancellationToken ct)
    {
        var (run, etag) = await dapr.GetStateAndETagAsync<DeliveryRun>(Store, runId, cancellationToken: ct);
        if (run is null || run.DriverId is not null) return false;

        var updated = run with { DriverId = driverId };

        // First write wins: if another replica changed the run since we read it, this returns false.
        return await dapr.TrySaveStateAsync(Store, runId, updated, etag,
            new StateOptions { Concurrency = ConcurrencyMode.FirstWrite }, cancellationToken: ct);
    }
}

public sealed record DeliveryRun(string RunId, DateOnly Date, string? DriverId);
```

Method names above match the Dapr .NET SDK's long-standing client API; the SDK has been evolving toward more focused client packages, so **check the current Dapr .NET docs** for your version.

#### Node and Python: the same sidecar, no SDK required

The whole point of the sidecar is that Fulfilment (Node) and Inventory (Python) get **identical** behaviour without a NexusCommerce library in their language. Their code just makes local HTTP calls. Here are the raw calls, as you'd test them from inside a replica:

```bash
# Service invocation: Inventory (Python) asks Catalog (C#) for pack sizes
curl -s -X GET "http://localhost:3500/v1.0/invoke/catalog/method/api/products/PNT-ALB-10L"

# Pub/sub: Fulfilment (Node) announces a shipment; Orders and Invoicing subscribe
curl -s -X POST "http://localhost:3500/v1.0/publish/pubsub-servicebus/shipment-dispatched" \
  -H "Content-Type: application/json" \
  -d '{"shipmentId":"SHP-88231","orderId":"ORD-55102","dispatchedAt":"2026-12-02T09:14:00Z"}'

# Secrets: Supplier Onboarding (Node) reads its TaxCalc key: no .env file baked into the image
curl -s "http://localhost:3500/v1.0/secrets/secrets-keyvault/taxcalc-api-key"

# Health: wait for the sidecar before serving traffic
curl -s -o /dev/null -w "%{http_code}" "http://localhost:3500/v1.0/healthz"
```

That last call matters. If Inventory starts serving before its sidecar is ready, its first calls fail. NexusCommerce's Node and Python services poll the sidecar's health endpoint at start-up and report **not ready** until it answers.

> 🔗 **Deep dive:** A real outage caused by exactly that start-up race is told in [Messaging · Ch 9 · The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready), and the managed-runtime upgrade problem in [Messaging · Ch 9 · The upgrade that touched everything](#messaging-dapr-keda/h-the-upgrade-that-touched-everything).

#### Resiliency and mTLS

Retry, timeout and circuit-breaker policies for Dapr calls are **configuration**, owned by Charu's team. On Container Apps there are resiliency policies you can attach to apps and to Dapr components; the exact resource shapes have changed over time, so **check the current Container Apps resiliency docs** rather than copying from memory. The Dapr resiliency spec itself is shown in [Messaging · Ch 9 · 4. Resiliency as configuration, and the metric that makes it visible](#messaging-dapr-keda/h-4-resiliency-as-configuration-and-the-metric-that-makes-it-visible).

The rules NexusCommerce wrote down:

- **Retries only for idempotent operations.** `POST` endpoints that aren't idempotent are listed and excluded from retry policies, or made idempotent with keys.
- **One retry layer per call path.** If the sidecar retries, the app doesn't.
- **Retries are visible.** Alerts fire on the sidecar's resiliency metrics, because declarative retries are silent by design.

For mTLS, Dapr's service invocation encrypts sidecar-to-sidecar traffic with workload certificates issued by Dapr's certificate authority. On Container Apps that machinery is **managed**: nobody on Charu's team touches a certificate, which is exactly what Inventory's expired self-signed certificates needed. But mTLS answers "**which workload** is calling", not "**may it do this**". NexusCommerce keeps Entra tokens with app roles for authorisation on sensitive endpoints such as Credit holds and Payments.

> 🔗 **Deep dive:** Tokens with app roles versus mTLS, and why mature systems use both, are compared in [Services · Ch 10 · Step 5: services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other).

## Pattern: Ambassador

### The core mechanics

The **Ambassador** pattern puts an out-of-process proxy **next to a client** to handle everything about talking to **one particular remote service**: its protocol, sessions, authentication, retries, circuit breaking, timeouts, connection limits and telemetry. The client calls the ambassador on `localhost` with a simple API; the ambassador deals with the remote world.

It's a specialised sidecar. A general sidecar like Dapr offers many capabilities for every destination. An ambassador offers **connectivity to one destination**, and knows that destination's quirks intimately.

> **Aha!** When a company opens a branch in a country with a famously complex bureaucracy, it doesn't train every employee in the local forms, stamps and office hours. It hires a **local agent**, an ambassador, who speaks the language, keeps the relationships warm (sessions), knows which refusals mean "try again tomorrow" and which mean "never ask again", and stops sending people to the ministry when it's closed (circuit breaker). Employees just say "please file this". They never learn the protocol.

Kailash's LedgerPro is exactly that country. SOAP envelopes, WS-Security headers, session tickets that expire after 20 idle minutes, four sessions for the whole integration account, a lockout after five logins in ten minutes, and fault codes like `E1201` that mean "never retry this".

**The algorithm in plain English:**

1. Build one small proxy that exposes a **plain, local API** (JSON over HTTP on `127.0.0.1`) for the handful of LedgerPro operations NexusCommerce uses.
2. Deploy a copy **next to each client** that calls LedgerPro, in the same Container App or job, sharing its lifecycle.
3. Give each ambassador an explicit **session budget**. The sum of all budgets must stay within LedgerPro's limit.
4. On each request: wait for a free session slot (a bulkhead), reuse the current session ticket, or log in **once** if there's none (single-flight login).
5. Send the SOAP call with a timeout. Classify the response: success, session expired, transient, permanent, or "stop everything".
6. React per class: re-login and retry once, back off and retry, fail fast to the caller, or **open the circuit** and alert.
7. For non-idempotent operations (creating an invoice), **check before retrying**: look the record up by NexusCommerce's own reference first.
8. On shutdown, **log out** so the session slot is released immediately.
9. Emit metrics: sessions in use, faults by code, breaker state, latency.

```mermaid
flowchart TB
  subgraph app1["ledger-integration Container App, max 2 replicas"]
    acl["Invoicing ACL, .NET<br/>translates the domain"]
    amb1["LedgerPro ambassador<br/>1 session per replica"]
  end
  subgraph job1["Reconciliation job, Python"]
    rec["Reconciliation code"]
    amb2["LedgerPro ambassador<br/>1 session"]
  end
  subgraph job2["Payout job, Node"]
    pay["Payout code"]
    amb3["LedgerPro ambassador<br/>1 session"]
  end
  kv["Key Vault<br/>LedgerPro credentials"]
  ledger["LedgerPro<br/>SOAP, 4 sessions in total"]
  acl -->|"JSON on localhost"| amb1
  rec -->|"JSON on localhost"| amb2
  pay -->|"JSON on localhost"| amb3
  amb1 -->|"SOAP and WS-Security"| ledger
  amb2 --> ledger
  amb3 --> ledger
  kv -.->|"managed identity"| amb1
```

### The session budget: an ambassador's most important number

Here's the trap that catches almost everyone who adopts this pattern. An ambassador deployed **per replica** multiplies whatever it holds: connections, sessions, licences. If each ambassador may hold 2 sessions and the app scales to 6 replicas, that's 12 sessions against a limit of 4.

So NexusCommerce treats LedgerPro's limit as a **budget to allocate**, written down and checked in CI:

| Caller | Max replicas or parallelism | Sessions per ambassador | Sessions used |
|---|---|---|---|
| `ledger-integration` (Invoicing ACL) | 2 replicas | 1 | 2 |
| `ledger-reconciliation` job (Python) | 1 execution at a time | 1 | 1 |
| `supplier-payouts` job (Node) | 1 execution at a time | 1 | 1 |
| **Total** | | | **4 of 4** |

Kailash's emergency console borrows the reconciliation job's slot, and the job is scheduled outside business hours so they never overlap.

Is one session per replica enough? Use **Little's Law**: concurrency = throughput × time per call. A LedgerPro call takes about 300 ms, so one session handles roughly three calls a second. Month-end's 1,900 invoices need about 10 minutes on one session, or 5 minutes on two. That's fine for a nightly close. If it weren't, the answer would be to **negotiate a bigger limit with LedgerPro's vendor**, not to scale out past it.

> 🔗 **Deep dive:** Little's Law and capacity planning on a napkin are covered in [Services · Ch 11 · Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).

> **Watch out!** **Ghost sessions.** If a replica is killed without logging out, its LedgerPro session stays alive until the 20-minute idle timeout, still counting against the limit. A restart storm can exhaust the budget with sessions nobody is using. The ambassador logs out on shutdown, and the budget check leaves headroom for one restart at a time.

### Classifying LedgerPro's answers

The ambassador's real value is a small, carefully written table. These codes are LedgerPro's (fictional) fault codes; the actions are NexusCommerce's decisions:

| LedgerPro says | Meaning | Ambassador action |
|---|---|---|
| `E0042` | Session expired | Log in again (single-flight), retry once |
| `E0910` | Record locked by another user | Retry with exponential backoff and jitter, up to 3 times |
| `E1201` | Max sessions reached | **Never retry.** Open the circuit for 60 seconds, alert the platform channel |
| `E1300` | Account locked | Open the circuit for 30 minutes, page Kailash |
| `E3307` | Validation failed | Return `422` with the fault text; no retry |
| `E9xxx` | Internal error | Idempotent reads: retry once. Creates: **check, then retry** |
| Timeout | Unknown outcome | Reads: retry once. Creates: **check, then retry** |
| Success with status `7Z` | A domain status ("posted, awaiting period close") | Pass it through **untouched**. The ACL decides what it means |

That last row is the boundary between this pattern and [Chapter 6](#dp-strangler-acl)'s anti-corruption layer. The ambassador understands the **wire**: sessions, faults, timeouts. The ACL understands the **meaning**: that `7Z` is a posted invoice and `CUS` codes are three-letter customer IDs. Put `7Z` handling in the ambassador and you've smeared the domain translation across two components.

Here's the "check, then retry" dance for a create that timed out:

```mermaid
sequenceDiagram
  participant ACL as Invoicing ACL
  participant Amb as Ambassador
  participant LP as LedgerPro
  ACL->>Amb: POST ledger invoices, external ref INV-2026-118204
  Amb->>Amb: Wait for the session slot, reuse the ticket
  Amb->>LP: CreateInvoice SOAP call
  Note over Amb,LP: 10 second timeout passes, outcome unknown
  Amb->>LP: FindInvoiceByExtRef INV-2026-118204
  alt Found, the create did land
    LP-->>Amb: Invoice 7731942, status 7Z
    Amb-->>ACL: 200 with the existing invoice
  else Not found, safe to send again
    LP-->>Amb: No match
    Amb->>LP: CreateInvoice SOAP call, attempt 2
    LP-->>Amb: Invoice 7731942, status 7Z
    Amb-->>ACL: 201 created
  end
```

> **Aha!** LedgerPro is 15 years old and has never heard of idempotency keys. "Check, then retry" builds an idempotent operation out of a non-idempotent one plus a lookup on **your own** reference. It only works because the ACL always sends a unique external reference, so put that rule in the ACL's contract tests.

> 🔗 **Deep dive:** Idempotency keys and why retries without them double-charge customers are covered in [Services · Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). Backoff, jitter and retry budgets are in [System Design · Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets), and circuit breakers in [System Design · Ch 8 · Circuit breakers](#sd-resilience/h-circuit-breakers). [Chapter 9](#dp-resilience) treats those as patterns in their own right.

The session itself has a lifecycle worth drawing, because most LedgerPro incidents are a session in the wrong state:

```mermaid
stateDiagram-v2
  [*] --> NoSession
  NoSession --> LoggingIn: first request arrives
  LoggingIn --> Active: ticket received
  LoggingIn --> Blocked: E1201 or E1300
  Active --> InUse: request takes the slot
  InUse --> Active: response received
  InUse --> Expired: E0042 session expired
  Active --> Expired: 20 minutes idle
  Expired --> LoggingIn: next request, single-flight login
  Blocked --> NoSession: circuit half-opens after the cool-off
  Active --> LoggedOut: replica shutting down
  LoggedOut --> [*]
```

### Pattern boundaries

**When to use it:**

- A **legacy or remote service** has an awkward protocol, fragile sessions, strict connection limits or quirky faults (LedgerPro, an old mainframe gateway, a partner's SFTP-and-SOAP hybrid).
- **Several clients in different languages** must call it, and you want them all to behave identically.
- You **can't or won't change the client**: a vendor app, or legacy code nobody wants to touch, needs resilience or auth bolted on from outside.
- The remote's protocol handling must **change independently** of the clients: when LedgerPro's next patch changes its WS-Security nonce format, one ambassador image changes, and three callers pick it up.
- You want **uniform outbound telemetry** for one integration: every LedgerPro call, from every caller, in one dashboard.

**When NOT to use it:**

- **One caller in one language.** A typed client class with a Polly pipeline, an **outbound adapter** in the hexagonal sense ([Chapter 1](#dp-layered-hexagonal-clean)), does the same job in-process with less to deploy.
- **The remote has a good SDK** that already handles sessions and retries. Don't wrap a well-behaved SDK in a proxy for symmetry's sake.
- **Hot, latency-critical paths.** The local hop is cheap but not free, and the ambassador is one more process that can be slow.
- **As a place for domain translation.** Mapping `7Z` to `InvoiceStatus.Posted` is the ACL's job. An ambassador that grows domain mappings becomes a second, hidden ACL.
- **When a global limit must hold and you can't control replica counts.** A per-replica ambassador can't enforce a global limit on its own. Either pin and budget the replicas, or use a single shared proxy (and accept it as a choke point).

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Multiplication** | Connections, sessions and licences multiply by replica count | A written budget, pinned `maxReplicas`, a CI check that the sum fits |
| **Per-replica state** | Session tickets live in each ambassador's memory and die with it | Log out on shutdown; budget headroom for ghost sessions |
| **Another thing to patch** | The ambassador image needs updates, scanning and an owner | One image, owned by the integration team, versioned and tested |
| **New failure modes** | The ambassador can crash while the app is healthy | Readiness of the app includes the ambassador's health |
| **Scope creep** | Caching, transformation and "just one business rule" creep in | Code review rule: wire concerns only |
| **Shared proxy alternative** | One central proxy enforces a global limit easily | It becomes a choke point and a single point of failure for every caller |

> **Boundary check:** An ambassador owns **how** to talk to one remote system, never **what** the conversation means. Sessions, faults and retries are in; domain codes and business rules are out.

How does the ambassador relate to its neighbours? This table settles most design-review arguments:

| | **Ambassador** | **Sidecar (general)** | **API gateway** | **Anti-corruption layer** | **Outbound adapter (in-process)** |
|---|---|---|---|---|---|
| **Direction** | Outbound from a client | Both directions | Inbound to your services | Either | Outbound |
| **Scope** | One remote service | Many destinations, many capabilities | Many services, many clients | One foreign model | One remote service |
| **Lives** | Next to each client | Next to each service | At the edge, shared | In or beside the consuming domain | Inside the client process |
| **Understands** | The remote's **protocol** | Generic plumbing | HTTP envelopes and policies | The remote's **meaning** | The remote's protocol |
| **Language-neutral?** | Yes | Yes | Yes | Usually no | No |
| **Typical example** | LedgerPro session proxy | Dapr | API Management | LedgerPro status `7Z` → `Posted` | A typed `HttpClient` with Polly |

### Monolith vs distributed

| | Inside one process | Out-of-process ambassador |
|---|---|---|
| **Form** | An outbound adapter class wrapping the SOAP client | A separate container on localhost |
| **Who can use it** | Code in that process's language | Any language that speaks HTTP |
| **Session sharing** | One pool shared by all threads in the process | One pool per ambassador; budget across all of them |
| **Upgrading protocol handling** | Rebuild and redeploy the app | Ship a new ambassador image |
| **Failure** | An exception in the adapter | A local call that can time out, plus the ambassador's own crashes |

> **Aha!** In the monolith from [Chapter 1](#dp-layered-hexagonal-clean), `LedgerProAdapter` behind an `ILedgerPort` interface **was** the ambassador, just in-process. The pattern doesn't change; only the packaging does. You move it out of process when a **second language** or a **separate release cadence** needs it.

### Azure and C# implementation

**The algorithm in plain English:**

1. Write the ambassador as a small ASP.NET Core app that listens on `127.0.0.1` only, with endpoints for the LedgerPro operations NexusCommerce uses.
2. Inside it: a session manager with single-flight login, a concurrency limiter sized to the session budget, a Polly v8 pipeline with fault-class-aware retries, a circuit breaker and a timeout.
3. Deploy it as a **second container** in each calling Container App or job, reading LedgerPro credentials from Key Vault with a managed identity.
4. Pin `maxReplicas` on the callers and check the budget in CI.
5. Route LedgerPro's traffic through the environment's fixed outbound IP so LedgerPro's IP allow-list stays short (a NAT gateway on the environment's subnet; check current networking options).

#### The ambassador's core

```csharp
// LedgerPro.Ambassador/Program.cs
using System.Threading.RateLimiting;
using Polly;
using Polly.CircuitBreaker;
using Polly.Retry;

var builder = WebApplication.CreateBuilder(args);

// Listen on loopback only: the ambassador must never be reachable from outside the replica.
builder.WebHost.UseUrls("http://127.0.0.1:8081");

var sessionsPerReplica = builder.Configuration.GetValue("LedgerPro:SessionsPerReplica", 1);

builder.Services.AddSingleton<LedgerProSession>();
builder.Services.AddHttpClient<LedgerProSoapClient>(c =>
{
    c.BaseAddress = new Uri(builder.Configuration["LedgerPro:Endpoint"]!);
    c.Timeout = Timeout.InfiniteTimeSpan;           // the pipeline owns timeouts
});

builder.Services.AddResiliencePipeline<string, LedgerResult>("ledgerpro", (pipeline, ctx) =>
{
    var log = ctx.ServiceProvider.GetRequiredService<ILogger<Program>>();

    pipeline
        // Bulkhead: never more in-flight calls than sessions this replica owns.
        .AddConcurrencyLimiter(new ConcurrencyLimiterOptions
        {
            PermitLimit = sessionsPerReplica,
            QueueLimit = 50                                     // month-end bursts wait instead of failing
        })
        // Circuit breaker: E1201 and E1300 are "stop talking to LedgerPro" signals.
        .AddCircuitBreaker(new CircuitBreakerStrategyOptions<LedgerResult>
        {
            ShouldHandle = new PredicateBuilder<LedgerResult>()
                .HandleResult(r => r.Fault is LedgerFault.MaxSessions or LedgerFault.AccountLocked),
            FailureRatio = 0.01,                                // one such fault is enough
            MinimumThroughput = 1,
            SamplingDuration = TimeSpan.FromSeconds(30),
            BreakDurationGenerator = args => ValueTask.FromResult(
                args.Outcome.Result?.Fault is LedgerFault.AccountLocked
                    ? TimeSpan.FromMinutes(30)
                    : TimeSpan.FromSeconds(60)),
            OnOpened = args =>
            {
                log.LogCritical("LedgerPro circuit opened: {Fault}", args.Outcome.Result?.Fault);
                return ValueTask.CompletedTask;
            }
        })
        // Retries: only for faults that are safe and worth retrying.
        .AddRetry(new RetryStrategyOptions<LedgerResult>
        {
            ShouldHandle = new PredicateBuilder<LedgerResult>()
                .HandleResult(r => r.Fault is LedgerFault.RecordLocked or LedgerFault.SessionExpired),
            MaxRetryAttempts = 3,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            Delay = TimeSpan.FromMilliseconds(400)
        })
        // Per-attempt timeout: LedgerPro's p99 is about 2 seconds; 10 is generous.
        .AddTimeout(TimeSpan.FromSeconds(10));
});

var app = builder.Build();

app.MapGet("/ledger/customers/{code}", LedgerEndpoints.GetCustomer);
app.MapPost("/ledger/invoices", LedgerEndpoints.CreateInvoice);
app.MapGet("/ledger/invoices/{extRef}", LedgerEndpoints.FindInvoice);
app.MapGet("/health/ready", (LedgerProSession s) => s.IsUsable ? Results.Ok() : Results.StatusCode(503));
app.MapPost("/quitquitquit", (IHostApplicationLifetime life) => { life.StopApplication(); return Results.Ok(); });

// Release the session slot on shutdown, so no ghost session counts against the budget.
app.Lifetime.ApplicationStopping.Register(() =>
    app.Services.GetRequiredService<LedgerProSession>().LogoutAsync().GetAwaiter().GetResult());

app.Run();
```

`AddResiliencePipeline` comes from `Polly.Extensions` and the concurrency limiter from `Polly.RateLimiting`. The strategy option names above are Polly v8's; **check the docs** for the version you install. The order matters: in Polly v8 the first strategy added is the **outermost**, so the bulkhead admits a request once, and retries happen inside the slot it was given.

The session manager makes sure that when ten requests arrive with no session, LedgerPro sees **one** login, not ten:

```csharp
// LedgerPro.Ambassador/LedgerProSession.cs
public sealed class LedgerProSession(LedgerProSoapClient soap, ILedgerCredentials credentials,
    TimeProvider clock, ILogger<LedgerProSession> log)
{
    private readonly SemaphoreSlim _loginGate = new(1, 1);
    private SessionTicket? _ticket;

    public bool IsUsable => _ticket is null || !_ticket.IsBlocked;

    public async Task<SessionTicket> GetAsync(CancellationToken ct)
    {
        if (_ticket is { } t && t.ExpiresAt > clock.GetUtcNow()) return t;

        await _loginGate.WaitAsync(ct);                 // single-flight: one login at a time
        try
        {
            if (_ticket is { } fresh && fresh.ExpiresAt > clock.GetUtcNow()) return fresh;

            var (user, password) = await credentials.GetAsync(ct);   // Key Vault, via managed identity
            _ticket = await soap.LoginAsync(user, password, ct);
            log.LogInformation("LedgerPro session opened, expires {ExpiresAt}", _ticket.ExpiresAt);
            return _ticket;
        }
        finally { _loginGate.Release(); }
    }

    public void Invalidate() => _ticket = null;       // after E0042, the next call logs in again

    public async Task LogoutAsync()
    {
        if (_ticket is { } t)
        {
            await soap.LogoutAsync(t, CancellationToken.None);
            log.LogInformation("LedgerPro session closed on shutdown");
        }
    }
}

public sealed record SessionTicket(string Value, DateTimeOffset ExpiresAt, bool IsBlocked = false);
```

And the create-invoice endpoint, with "check, then retry" for unknown outcomes:

```csharp
// LedgerPro.Ambassador/LedgerEndpoints.cs (create invoice)
public static async Task<IResult> CreateInvoice(CreateInvoiceRequest req,
    LedgerProSoapClient soap, LedgerProSession session,
    ResiliencePipelineProvider<string> pipelines, CancellationToken ct)
{
    var pipeline = pipelines.GetPipeline<LedgerResult>("ledgerpro");

    var result = await pipeline.ExecuteAsync(async token =>
    {
        // Unknown outcome from an earlier attempt? Look before sending again.
        var existing = await soap.FindByExtRefAsync(await session.GetAsync(token), req.ExternalRef, token);
        if (existing.Invoice is not null) return existing;

        var created = await soap.CreateInvoiceAsync(await session.GetAsync(token), req, token);
        if (created.Fault is LedgerFault.SessionExpired) session.Invalidate();
        return created;
    }, ct);

    return result switch
    {
        { Invoice: { } inv }                     => Results.Ok(inv),         // status code such as "7Z" passed through
        { Fault: LedgerFault.ValidationFailed }  => Results.Problem(statusCode: 422, title: result.FaultText),
        { Fault: LedgerFault.MaxSessions or LedgerFault.AccountLocked }
                                                 => Results.Problem(statusCode: 503, title: "LedgerPro unavailable",
                                                        extensions: new Dictionary<string, object?> { ["ledgerFault"] = result.FaultCode }),
        _                                        => Results.Problem(statusCode: 502, title: "LedgerPro error",
                                                        extensions: new Dictionary<string, object?> { ["ledgerFault"] = result.FaultCode })
    };
}
```

Look at what's **not** there: no mapping from `7Z` to anything. The ACL gets LedgerPro's status verbatim and translates it.

> **Watch out!** When the circuit is open, Polly throws a `BrokenCircuitException` rather than returning a result. In production, catch it at the endpoint and return `503` with a `Retry-After` header, so callers back off instead of hammering a lockout.

#### Deploying it: a multi-container Container App

Containers in the same Container App replica share a network namespace, so the ACL reaches the ambassador at `http://127.0.0.1:8081`, and nothing else can. Bicep, shape only; check API versions against current `Microsoft.App` docs:

```bicep
// ledger-integration.bicep (shape only)
param sessionsPerReplica int = 1
param maxReplicas int = 2

resource ledgerIntegration 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ledger-integration'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${idLedger.id}': {} } }
  properties: {
    environmentId: acaEnv.id
    workloadProfileName: 'Consumption'
    configuration: {
      ingress: { external: false, targetPort: 8080 }          // only the ACL's port is exposed
      dapr: { enabled: true, appId: 'ledger-integration', appPort: 8080 }
      secrets: [
        { name: 'ledgerpro-user', keyVaultUrl: '${kv.properties.vaultUri}secrets/ledgerpro-user', identity: idLedger.id }
        { name: 'ledgerpro-password', keyVaultUrl: '${kv.properties.vaultUri}secrets/ledgerpro-password', identity: idLedger.id }
      ]
    }
    template: {
      containers: [
        {
          name: 'invoicing-acl'
          image: '${acr.properties.loginServer}/invoicing-acl:${aclTag}'
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [ { name: 'LedgerAmbassador__BaseUrl', value: 'http://127.0.0.1:8081' } ]
        }
        {
          name: 'ledgerpro-ambassador'
          image: '${acr.properties.loginServer}/ledgerpro-ambassador:${ambassadorTag}'
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: [
            { name: 'LedgerPro__Endpoint', value: ledgerProEndpoint }
            { name: 'LedgerPro__SessionsPerReplica', value: string(sessionsPerReplica) }
            { name: 'LedgerPro__User', secretRef: 'ledgerpro-user' }
            { name: 'LedgerPro__Password', secretRef: 'ledgerpro-password' }
          ]
          probes: [ { type: 'Readiness', httpGet: { path: '/health/ready', port: 8081 } } ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: maxReplicas      // pinned: part of the LedgerPro session budget
      }
    }
  }
}
```

The budget check runs in CI over the parameter files for every LedgerPro caller, and fails the pull request if `sum(maxReplicas × sessionsPerReplica)` exceeds 4. It's ten lines of script, and it's what stops the next well-meaning "let's scale it up for month-end".

> **Watch out!** **Ambassadors in jobs.** A job execution finishes when its containers exit. An ambassador that serves forever can keep an execution "running" until its timeout. NexusCommerce's reconciliation job wraps its main command so it calls the ambassador's `/quitquitquit` endpoint when it's done. Check how your platform decides that a multi-container job has finished, and whether it offers a native sidecar lifecycle, before relying on this.

## Pattern: Compute Resource Consolidation

### The core mechanics

**Compute Resource Consolidation** packs several workloads into fewer compute units: one environment, one set of nodes, one process, one job definition, or, at the extreme, one service. The goal is higher utilisation and less operational overhead: fewer things to deploy, patch, monitor and pay for while they sit idle.

> **Aha!** Think of a **shared commercial kitchen**. Five small food brands rent one kitchen instead of five. They share the rent, the ovens, the cleaning crew and the health inspection. That's the win. But if one brand starts a grease fire, all five close for the day (**blast radius**), and when one brand's lunch rush hits, the others wait for oven space (**noisy neighbours**). Nobody puts a hospital's sterile kitchen in that shared space (**security boundary**).

Consolidation is a trade between **cost and overhead** on one side and **isolation** on the other. The skill is knowing which workloads can share a kitchen.

**The algorithm in plain English:**

1. **Inventory** every workload: what it does, who owns it, how it's triggered, how much CPU and memory it really uses, and whether anyone still needs it.
2. **Delete** what nobody needs. It's the cheapest consolidation there is.
3. **Classify** what's left by lifecycle: always-on request handling, event-driven bursts, scheduled batch, or one-off.
4. **Group** workloads that are compatible on five axes: scaling profile, trust boundary, failure tolerance, owning team and release cadence.
5. Pick the **consolidation level** for each group (the table below), from "stop running when idle" to "merge into one service".
6. Add **guardrails** inside each consolidated unit: resource limits, per-workload concurrency limits, separate identities where permissions differ.
7. **Measure** before and after: replica-hours, cost per order, p99 of the critical path, and incident blast radius.
8. **Revisit** quarterly. Workloads drift: today's quiet importer is next year's busiest service.

There are six levels of consolidation, from gentlest to most aggressive:

| Level | What's shared | Container Apps example | Blast radius |
|---|---|---|---|
| **1. Time** | Nothing at runtime; workloads just stop when idle | Scale to zero, or run as a **job** instead of an always-on app | None added |
| **2. Environment** | Network, logs, Dapr components, DNS | Many apps in one Container Apps environment | Environment-level outages and misconfigurations |
| **3. Nodes** | Machines | Apps packed onto one **Dedicated workload profile** | CPU and memory contention |
| **4. Replica** | Lifecycle and localhost | Several containers in one app (sidecars, ambassadors) | One replica restart restarts all of them |
| **5. Process** | Memory, thread pool, connection pools | One app or Functions app hosting several handlers | One crash or leak takes all handlers down |
| **6. Service** | Code, data and deployment | Merging two services back into one | Everything about them is now shared |

> **Aha!** Levels 1 and 2 are nearly free wins. Levels 3–5 need guardrails. Level 6 is an **architecture** decision, not a cost one, and it's the one people resist most, because it feels like going backwards.

### The forty containers, consolidated

Here's what NexusCommerce did with its forty tiny workloads:

| Before | Count | Decision | After |
|---|---|---|---|
| Per-supplier catalogue importers | 22 | One **event-driven job**, parameterised by supplier format; KEDA starts executions when upload messages arrive | 1 job |
| `while true` "cron" containers | 9 | 2 were dead (they cleaned a dropped table) and 3 duplicated each other; the rest became **scheduled jobs** sharing one image with different arguments | 4 jobs |
| Webhook receivers | 5 | ShipWise, TaxCalc, LedgerPro callbacks and email bounces merged into one `inbound-webhooks` app with per-route bulkheads; **PayRail stays separate** (payments trust boundary) | 2 apps |
| Back-office admin tools | 3 | One `backoffice` app with scale to zero; staff tolerate a cold start | 1 app |
| The one-endpoint tax adapter | 1 | **Merged into Pricing** as an outbound adapter module | 0 |
| **Total** | **40** | | **8** |

```mermaid
flowchart LR
  subgraph before["Before, 40 always-on apps"]
    imp["22 supplier importers"]
    cron["9 sleep-loop containers"]
    hook["5 webhook receivers"]
    adm["3 admin tools"]
    tax["1 tax adapter"]
  end
  subgraph after["After, 8 deployables"]
    job1["Supplier import job<br/>event-driven, KEDA"]
    job2["4 scheduled jobs<br/>one image"]
    wh["inbound-webhooks app<br/>per-route bulkheads"]
    payrail["PayRail webhook app<br/>kept separate"]
    bo["Back-office app<br/>scales to zero"]
    pri["Pricing<br/>tax adapter as a module"]
  end
  imp --> job1
  cron --> job2
  hook --> wh
  hook --> payrail
  adm --> bo
  tax --> pri
```

The numbers Himani cared about, a month later:

| Metric | Before | After |
|---|---|---|
| Always-on replicas outside the nine core services | 41 | 3 |
| Replica-hours per day for those workloads | About 1,000 | About 140 |
| Deployables to patch and scan | 40 | 8 |
| Workloads nobody could explain | 2 | 0 |
| Supplier import latency, upload to catalogue | Up to 1 minute (polling) | Seconds (event-driven) |

> **Aha!** The importer consolidation made things **faster**, not just cheaper. Twenty-two pollers checking every minute became one job that starts as soon as an upload message lands. Consolidation done well often removes accidental complexity, not just cost.

### When to merge services back

The tax adapter is the interesting one. It was a "service" with one endpoint that Pricing called on **every** price calculation, owned by the Pricing team, deployed whenever Pricing deployed, with no consumer other than Pricing. That's not a microservice. It's a function with a network cable attached.

Signals that two services should become one:

| Signal | Why it matters |
|---|---|
| **Always deployed together** | Lockstep releases mean you've paid for independence you never use |
| **Chatty synchronous calls** | One request becomes many hops; latency and failure multiply |
| **Shared database tables** | They're already one service with two front doors |
| **Same team owns both** | No organisational boundary to protect |
| **No independent scaling need** | One scales whenever the other does |
| **One is a thin pass-through** | A nano-service adds a hop and a deployable for no behaviour |

Merging back doesn't mean merging into a ball of mud. The tax code became a **module** inside Pricing with its own port and adapter ([Chapter 1](#dp-layered-hexagonal-clean)) and its own boundary rules ([Chapter 2](#dp-modular-monolith-ddd)). If it ever needs to leave again, the seam is already there.

> 🔗 **Deep dive:** The cost of running many small services, and how to choose where each one lives, are covered in [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) and [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree). The distributed monolith as an anti-pattern is the subject of [Chapter 13](#dp-selection-matrix).

### Pattern boundaries

**When to use it:**

- **Many small workloads with low utilisation**: pollers, cron loops, webhook receivers, admin tools.
- Workloads with **similar** scaling profiles, trust levels, failure tolerance, owners and release cadences.
- **Operational overhead** (patching, scanning, pipelines, dashboards) is growing faster than the business.
- **Duplicated workloads** that differ only by configuration (22 importers that differ by supplier format).
- Services that show the **merge-back signals** above.

**When NOT to use it:**

- **Different trust boundaries.** PayRail's webhook handles payment events; merging it with email bounces would give the bounce handler's code payments-grade access, and pull it into payments-grade audits.
- **Different scaling profiles on shared nodes.** A bursty CPU-heavy importer next to a latency-sensitive API is a noisy-neighbour incident waiting for a Monday morning.
- **Different failure tolerance.** Checkout must not share a process with anything that can leak memory.
- **Different owners or release cadences.** A shared deployable owned by two teams becomes a coordination tax, and eventually a turf war.
- **Tenant isolation requirements.** When a big tenant's load must not affect others, you're heading toward deployment stamps ([Chapter 11](#dp-geode-stamps)): deliberate **anti**-consolidation.
- **Regulatory isolation.** Data residency or compliance scopes that require separate infrastructure.

**Hard boundaries and trade-offs:**

| Trade-off | What happens | Mitigation |
|---|---|---|
| **Blast radius** | One crash, leak or bad deploy hits every co-located workload | Consolidate only workloads that can fail together; keep the critical path apart |
| **Noisy neighbours** | CPU, memory, connection pools, outbound ports and thread pools are contested | Resource limits per container; per-route concurrency limits; separate workload profiles for critical paths |
| **Permission union** | One identity for a consolidated app needs the **union** of its workloads' permissions | Separate identities per handler where permissions differ, or don't consolidate |
| **Coupled deployments** | A change to one handler redeploys all of them | Group by owner and cadence; keep handlers independent inside the process |
| **Coarse scaling** | One hot handler scales the whole process | Split out handlers whose load profile diverges |
| **Cost attribution** | Himani can't see which domain costs what | Tags, per-job metrics, showback by workload |

> **Boundary check:** Consolidate workloads that **can fail together, scale together and share permissions**. If any of those three is false, keep them apart, whatever the bill says.

```mermaid
quadrantChart
  title Consolidation candidates at NexusCommerce
  x-axis Low isolation need --> High isolation need
  y-axis Busy most of the time --> Idle most of the time
  quadrant-1 Scale to zero and keep separate
  quadrant-2 Consolidate first
  quadrant-3 Pack on shared capacity
  quadrant-4 Leave alone
  Supplier importers: [0.20, 0.88]
  Sleep loop containers: [0.12, 0.95]
  Admin tools: [0.30, 0.80]
  PayRail webhook: [0.85, 0.70]
  Orders API: [0.75, 0.15]
  Catalog API: [0.40, 0.25]
  Tax adapter: [0.15, 0.30]
```

And the decision path NexusCommerce used for each workload:

```mermaid
flowchart TB
  w["A workload"] --> used{"Does anyone<br/>still need it?"}
  used -->|"no"| del["Delete it"]
  used -->|"yes"| idle{"Idle most<br/>of the time?"}
  idle -->|"yes, runs on a timer"| sch["Scheduled job"]
  idle -->|"yes, runs on events"| evt["Event-driven job or<br/>scale-to-zero app"]
  idle -->|"no"| trust{"Same trust, owner<br/>and failure tolerance<br/>as a neighbour?"}
  trust -->|"no"| sep["Keep it separate"]
  trust -->|"yes"| chat{"Chatty with that<br/>neighbour, same team,<br/>always deployed together?"}
  chat -->|"yes"| merge["Merge into one service<br/>as a module"]
  chat -->|"no"| pack["Share an app or<br/>workload profile, with limits"]
```

### Monolith vs distributed

| | A monolith | A consolidated distributed system |
|---|---|---|
| **Consolidation level** | Maximum: everything shares one process | Chosen per group: time, environment, nodes, replica or process |
| **Isolation** | Modules, by discipline ([Chapter 2](#dp-modular-monolith-ddd)) | Separate deployables where it matters, shared ones where it doesn't |
| **Utilisation** | High: idle features cost almost nothing | High where consolidated, low where isolated |
| **Blast radius** | Everything | Chosen per group |
| **Typical mistake** | Never splitting anything out | Splitting everything out, then paying for forty idle containers |

> **Aha!** Compute Resource Consolidation is what a monolith gives you for free, and what microservices make you **earn back deliberately**. The architect's job isn't "monolith or microservices". It's choosing the right consolidation level for each group of workloads.

### Azure and C# implementation

**The algorithm in plain English:**

1. Use **one Container Apps environment** per stage (prod, staging), with two workload profiles: **Consumption** for most things, and a **Dedicated** profile reserved for the latency-critical path.
2. Turn always-on pollers and loops into **Container Apps jobs**: event-driven jobs with KEDA scale rules for queue-driven work, scheduled jobs with cron expressions for timers.
3. Merge compatible webhook receivers into one app, with a **concurrency limiter per route** so one vendor's burst can't starve the others.
4. Give consolidated workloads **separate identities** where their permissions differ.
5. Tag everything with owner and domain so cost can be shown back per team.

#### The environment, apps and jobs

Bicep, shape only; check API versions and property names against current `Microsoft.App` docs:

```bicep
// platform-env.bicep (shape only)
resource acaEnv 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-nexus-prod'
  location: location
  properties: {
    vnetConfiguration: { infrastructureSubnetId: acaSubnet.id, internal: true }
    workloadProfiles: [
      { name: 'Consumption', workloadProfileType: 'Consumption' }
      { name: 'critical', workloadProfileType: 'D4', minimumCount: 3, maximumCount: 10 }  // checkout path only
    ]
    appLogsConfiguration: { destination: 'log-analytics', logAnalyticsConfiguration: { customerId: law.properties.customerId, sharedKey: law.listKeys().primarySharedKey } }
  }
}

// Latency-critical: its own dedicated nodes, never shared with batch work
resource ordersApi 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'orders'
  location: location
  tags: { owner: 'orders-team', domain: 'orders' }
  properties: {
    environmentId: acaEnv.id
    workloadProfileName: 'critical'
    configuration: { ingress: { external: false, targetPort: 8080 }, dapr: { enabled: true, appId: 'orders', appPort: 8080 } }
    template: {
      containers: [ { name: 'orders', image: '${acrServer}/orders:${ordersTag}', resources: { cpu: json('1.0'), memory: '2Gi' } } ]
      scale: { minReplicas: 3, maxReplicas: 20 }
    }
  }
}

// Consolidated webhooks: four vendors, one app, scale on HTTP load
resource inboundWebhooks 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'inbound-webhooks'
  location: location
  tags: { owner: 'integration-team', domain: 'integration' }
  properties: {
    environmentId: acaEnv.id
    workloadProfileName: 'Consumption'
    configuration: { ingress: { external: false, targetPort: 8080 } }
    template: {
      containers: [ { name: 'webhooks', image: '${acrServer}/inbound-webhooks:${hooksTag}', resources: { cpu: json('0.5'), memory: '1Gi' } } ]
      scale: { minReplicas: 1, maxReplicas: 8, rules: [ { name: 'http', http: { metadata: { concurrentRequests: '50' } } } ] }
    }
  }
}

// 22 importers become one event-driven job: an execution per upload message
resource supplierImport 'Microsoft.App/jobs@2024-03-01' = {
  name: 'supplier-import'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${idImport.id}': {} } }
  tags: { owner: 'supplier-experience', domain: 'catalog' }
  properties: {
    environmentId: acaEnv.id
    workloadProfileName: 'Consumption'      // never on the 'critical' profile
    configuration: {
      triggerType: 'Event'
      replicaTimeout: 1800
      replicaRetryLimit: 1
      eventTriggerConfig: {
        parallelism: 1
        replicaCompletionCount: 1
        scale: {
          minExecutions: 0
          maxExecutions: 10
          pollingInterval: 30
          rules: [ {
            name: 'catalogue-uploads'
            type: 'azure-servicebus'
            metadata: { namespace: 'sb-nexus-prod', queueName: 'catalogue-uploads', messageCount: '1' }
            identity: idImport.id               // managed identity for the scaler: check support for your API version
          } ]
        }
      }
    }
    template: {
      containers: [ { name: 'importer', image: '${acrServer}/supplier-import:${importTag}', resources: { cpu: json('1.0'), memory: '2Gi' } } ]
    }
  }
}

// Nine sleep-loops become four scheduled jobs sharing one image
var scheduled = [
  { name: 'price-list-refresh',   cron: '0 2 * * *',   task: 'price-lists' }
  { name: 'credit-review',        cron: '30 2 * * *',  task: 'credit-review' }
  { name: 'stock-snapshot',       cron: '*/30 * * * *', task: 'stock-snapshot' }
  { name: 'ledger-reconciliation', cron: '0 3 * * *',  task: 'reconcile' }
]

resource opsJobs 'Microsoft.App/jobs@2024-03-01' = [for j in scheduled: {
  name: j.name
  location: location
  properties: {
    environmentId: acaEnv.id
    workloadProfileName: 'Consumption'
    configuration: {
      triggerType: 'Schedule'
      replicaTimeout: 3600
      replicaRetryLimit: 1
      scheduleTriggerConfig: { cronExpression: j.cron, parallelism: 1, replicaCompletionCount: 1 }
    }
    template: {
      containers: [ { name: 'ops', image: '${acrServer}/nexus-ops-jobs:${opsTag}', args: [ '--task', j.task ], resources: { cpu: json('0.5'), memory: '1Gi' } } ]
    }
  }
}]
```

(The `ledger-reconciliation` job also carries its ambassador container from the previous section; it's left out here to keep the sketch short.)

Every job execution moves through a small lifecycle. When you replace an always-on loop with a job, these are the states your monitoring must understand:

```mermaid
stateDiagram-v2
  [*] --> Waiting: no messages, zero replicas
  Waiting --> Starting: KEDA sees a message
  Starting --> Running: container started
  Running --> Succeeded: exit code 0
  Running --> Failed: non-zero exit or replica timeout
  Failed --> Starting: retry limit not reached
  Failed --> Alerted: retry limit reached
  Succeeded --> Waiting
  Alerted --> Waiting: message dead-lettered for a human
```

> 🔗 **Deep dive:** How KEDA decides how many executions or replicas to run, and the ceilings that bite at scale, are covered in [Messaging · Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [Messaging · Ch 9 · 8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps). Warm minimums versus scale to zero are discussed in [System Design · Ch 3 · Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### The importer: one job, many supplier formats

Twenty-two importers existed because each supplier's file format was "different". In practice there were five formats. The consolidated job reads one message, picks a format by key, processes the file and exits:

```csharp
// SupplierImport.Job/Program.cs
using Azure.Identity;
using Azure.Messaging.ServiceBus;

var builder = Host.CreateApplicationBuilder(args);

builder.Services.AddSingleton(_ => new ServiceBusClient(
    builder.Configuration["ServiceBus:Namespace"], new DefaultAzureCredential()));

// One strategy per real format, not one container per supplier (keyed services, .NET 8 and later)
builder.Services.AddKeyedSingleton<IImportFormat, GenericCsvFormat>("csv-v1");
builder.Services.AddKeyedSingleton<IImportFormat, PaintTradeCsvFormat>("csv-paint-v2");
builder.Services.AddKeyedSingleton<IImportFormat, BmeCatXmlFormat>("bmecat");
builder.Services.AddKeyedSingleton<IImportFormat, ExcelPriceListFormat>("xlsx");
builder.Services.AddKeyedSingleton<IImportFormat, EdiPricatFormat>("edi-pricat");
builder.Services.AddSingleton<CatalogueWriter>();

using var host = builder.Build();
var sb     = host.Services.GetRequiredService<ServiceBusClient>();
var writer = host.Services.GetRequiredService<CatalogueWriter>();
var log    = host.Services.GetRequiredService<ILogger<Program>>();

await using var receiver = sb.CreateReceiver("catalogue-uploads");
var message = await receiver.ReceiveMessageAsync(TimeSpan.FromSeconds(20));
if (message is null) return 0;                        // KEDA raced another execution: nothing to do

var upload = message.Body.ToObjectFromJson<CatalogueUploaded>()!;
var format = host.Services.GetKeyedService<IImportFormat>(upload.Format);

if (format is null)
{
    await receiver.DeadLetterMessageAsync(message, "UnknownFormat", $"No importer for '{upload.Format}'.");
    return 0;                                         // poison, not a job failure: a human looks at it
}

try
{
    // The file itself is in Blob Storage: the message only carries a reference (Chapter 10's claim check).
    var rows = format.ReadAsync(upload.BlobUri, CancellationToken.None);
    var count = await writer.UpsertAsync(upload.SupplierId, rows, CancellationToken.None);

    await receiver.CompleteMessageAsync(message);
    log.LogInformation("Imported {Count} products for supplier {Supplier}", count, upload.SupplierId);
    return 0;
}
catch (Exception ex)
{
    log.LogError(ex, "Import failed for supplier {Supplier}", upload.SupplierId);
    await receiver.AbandonMessageAsync(message);      // redelivered; dead-lettered after max deliveries
    return 1;                                         // the execution fails and the platform may retry it
}

public sealed record CatalogueUploaded(string SupplierId, string Format, Uri BlobUri);
```

Adding Prerna's next format is a new class and one registration, not a new container app, pipeline and dashboard.

> 🔗 **Deep dive:** Dead-letter queues and poison messages are covered in [Services · Ch 5 · Dead-letter queues: the hospital ward for messages](#services-resilience/h-dead-letter-queues-the-hospital-ward-for-messages). Why the CSV travels by reference rather than inside the message is [Chapter 10](#dp-claim-check-async)'s claim check.

#### Guardrails inside a consolidated process

Four vendors now share the `inbound-webhooks` process. If ShipWise replays a day of events in a burst, it mustn't starve TaxCalc and LedgerPro callbacks. A **concurrency limiter per route** is a bulkhead inside the process:

```csharp
// InboundWebhooks/Program.cs (excerpt)
using System.Threading.RateLimiting;

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status503ServiceUnavailable;   // vendors retry 503s

    foreach (var (vendor, permits) in new[] { ("shipwise", 20), ("taxcalc", 10), ("ledgerpro", 5), ("bounces", 10) })
        o.AddConcurrencyLimiter(vendor, l => { l.PermitLimit = permits; l.QueueLimit = permits * 2; });
});

var hooks = app.MapGroup("/hooks");
hooks.MapPost("/shipwise",  ShipWiseHandler.Handle).RequireRateLimiting("shipwise");
hooks.MapPost("/taxcalc",   TaxCalcHandler.Handle).RequireRateLimiting("taxcalc");
hooks.MapPost("/ledgerpro", LedgerCallbackHandler.Handle).RequireRateLimiting("ledgerpro");
hooks.MapPost("/bounces",   BounceHandler.Handle).RequireRateLimiting("bounces");
```

Each handler does the minimum: verify the vendor's signature, write the event to a Service Bus queue, return `202`. The real processing happens in each domain's consumers, so a slow handler can't hold a vendor's connection, and the consolidated process stays thin.

#### The consolidation decision table

| Workload shape | Best home on Azure | Why |
|---|---|---|
| Steady, latency-critical API | Container App on a **Dedicated** workload profile, warm minimum | Predictable latency, isolated from batch |
| Ordinary internal API | Container App on **Consumption**, small warm minimum | Cheap, scales with load |
| Queue-driven burst work | **Event-driven Container Apps job**, or an app scaling to zero on KEDA | Runs only when there's work |
| Timer-driven batch | **Scheduled Container Apps job** | No sleeping containers |
| Small event handlers (blob created, timer, light webhooks) | **Azure Functions**, or one consolidated app | Many handlers, one deployable; check plan features for networking needs |
| Several compatible webhook receivers | One app with **per-route bulkheads** | Shared overhead, isolated load |
| A thin pass-through "service" | **Merge** into its only caller as a module | Removes a hop and a deployable |
| Per-tenant or per-supplier copies | **One parameterised workload** | Configuration, not containers |
| Different trust or compliance scope | **Separate** app, identity and possibly environment | Isolation beats savings |

> 🔗 **Deep dive:** Functions hosting and when it beats containers are covered in [Services · Ch 8 · Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi). Cost per order as the number that matters is in [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

## How these patterns combine

The three patterns are about **placement**: where a capability runs relative to the code that needs it. Together with [Chapter 7](#dp-gateway-bff)'s edge patterns, they form a complete map of "where does this concern live?"

| Concern | North-south, clients to services | East-west, service to service | Outbound to one legacy system |
|---|---|---|---|
| TLS and identity | Gateway Offloading ([Chapter 7](#dp-gateway-bff)) | Sidecar mTLS plus tokens | Ambassador (certificates, sessions) |
| Retries and timeouts | The BFF, one layer | Sidecar policy, or an in-process library | Ambassador, per fault class |
| Translation | BFF shapes for clients | None: shared contracts | ACL for meaning, ambassador for the wire |
| Cost and packing | BFFs with warm minimums | Consolidated environments and profiles | Ambassador budgets pin replica counts |

```mermaid
flowchart TB
  apim["Azure API Management<br/>north-south offloading, Ch 7"] --> bff["Buyer Mobile BFF<br/>Container Apps"]
  bff --> ord["Orders with Dapr sidecar<br/>Container Apps"]
  ord -->|"sidecar mTLS"| ful["Fulfilment with Dapr sidecar<br/>Node"]
  ord -->|"pub/sub via sidecar"| sb["Service Bus"]
  sb --> inv["Inventory with Dapr sidecar<br/>Python"]
  sb --> job["Supplier import job<br/>consolidated, KEDA"]
  ord -->|"sidecar invocation"| li["ledger-integration<br/>ACL plus ambassador, Ch 6"]
  li -->|"budgeted sessions"| lp["LedgerPro"]
  kv["Key Vault"] -.->|"secrets building block"| inv
  ai["Application Insights"] -.->|"one trace across sidecars"| ord
```

How they compose with other chapters' patterns:

| Combination | How it works | Watch for |
|---|---|---|
| **Ambassador + Anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The ACL translates LedgerPro's meaning; the ambassador handles its protocol, sessions and faults | Domain codes like `7Z` leaking into the ambassador |
| **Ambassador or Sidecar + Retry, circuit breaker, bulkhead** ([Chapter 9](#dp-resilience)) | The policies live in the ambassador or the sidecar's configuration instead of every service | Retrying in the app **and** the sidecar |
| **Sidecar + Gateway** ([Chapter 7](#dp-gateway-bff)) | The gateway offloads for the outside world; sidecars offload for the inside world | Internal calls hairpinning through the public gateway |
| **Sidecar + Saga and outbox** ([Chapter 3](#dp-saga)) | Dapr pub/sub carries saga events; the Dapr outbox or your own outbox avoids dual writes | Assuming a sidecar makes publishing atomic |
| **Consolidation + Modular monolith** ([Chapter 2](#dp-modular-monolith-ddd)) | Merging a nano-service back makes it a module with enforced boundaries | Merging without boundaries: a ball of mud |
| **Consolidation + Queue-based load levelling and claim check** ([Chapter 10](#dp-claim-check-async)) | Event-driven jobs drain queues; large files travel by reference | Putting 200 MB in a message |
| **Consolidation vs Deployment stamps** ([Chapter 11](#dp-geode-stamps)) | A stamp is a consolidation unit for a group of tenants; a dedicated stamp is deliberate anti-consolidation | Consolidating a noisy tenant with everyone else |
| **Sidecar + External configuration store** ([Chapter 12](#dp-ops-security)) | Dapr's secrets and configuration building blocks front Key Vault and App Configuration | Shared identities across scoped components |

> **Aha!** **An ambassador is a sidecar with a single destination, and an anti-corruption layer is an ambassador with opinions about meaning.** If you can say which one you're building in that sentence, most design-review arguments end early.

The order NexusCommerce rolled them out, under Charu's lead:

```mermaid
timeline
  title The platform programme, year 2 to year 3
  Month 1 : Inventory and deletion of dead workloads
          : 9 sleep-loops become 4 scheduled jobs
  Month 2 : 22 importers become one event-driven job
          : Webhooks consolidated, PayRail kept separate
  Month 3 : LedgerPro ambassador in ledger-integration
          : Session budget check added to CI
  Month 4 : Dapr pub/sub and secrets for Node and Python services
          : Self-signed certificates and baked-in env files removed
  Month 5 : Dapr service invocation with mTLS between all nine services
  Month 6 : Tax adapter merged into Pricing as a module
```

## Production guardrails

- [ ] Every Dapr component is **scoped** to the apps that need it; secret-store components use per-app identities where permissions differ.
- [ ] Services wait for their sidecar's health endpoint before reporting ready, and drain before the sidecar stops.
- [ ] A CI contract test exercises each service through its sidecar (invoke, publish, read secret), so a managed runtime upgrade that changes behaviour shows up in staging first.
- [ ] Only components from the platform's supported list are used (on Container Apps: GA Tier 1 and Tier 2).
- [ ] **One retry layer per call path**; non-idempotent operations are excluded from sidecar retry policies or made idempotent.
- [ ] Sidecar resiliency metrics have alerts, because declarative retries are silent.
- [ ] Each ambassador listens on **loopback only** and exposes no ingress.
- [ ] The **session or connection budget** for every limited remote system is written down, and CI fails if `maxReplicas × perReplicaLimit` exceeds it.
- [ ] Ambassadors log out or close connections on shutdown, and budgets leave headroom for ghost sessions.
- [ ] Ambassadors contain **no domain mappings**; the ACL owns meaning.
- [ ] Never-retry faults (like `E1201`) open the circuit and alert instead of retrying.
- [ ] Jobs with helper containers have an explicit way to end the execution when the main work is done.
- [ ] The latency-critical path runs on its own workload profile, never sharing nodes with batch jobs.
- [ ] Consolidated processes have **per-route bulkheads**, and separate identities where permissions differ.
- [ ] Every workload is tagged with owner and domain; a quarterly review deletes what nobody can explain.

## War stories

> **Production war story: the ambassador that multiplied.** *(NexusCommerce, illustrative.)* Two months after the ambassador went live, month-end arrived with a larger backlog than usual. At 23:20 an engineer raised `ledger-integration`'s `maxReplicas` from 2 to 6 in the portal "to clear it faster", bypassing the pipeline and its budget check. Six replicas × 1 session, plus the reconciliation and payout jobs, made 8 sessions against a limit of 4. LedgerPro returned `E1201`. This time the ambassador did exactly what it was built to do: it **didn't retry**, opened its circuit and alerted. No lockout, but the 6-replica deployment sat half-idle with its circuits open until Kailash scaled it back. **Lesson:** a budget enforced only in CI can be bypassed by a portal click. NexusCommerce added an Azure Policy that denies changes to `maxReplicas` on budgeted apps outside the pipeline, and made the ambassador **report its session count** so the budget was visible on the dashboard.

> **Production war story: the import that slowed checkout.** *(NexusCommerce, illustrative.)* In the first consolidation pass, the new supplier import job was placed on the same Dedicated workload profile as Orders, "because the nodes had spare capacity". At 09:00 on a Monday, three large suppliers uploaded catalogues at once. Ten import executions parsed spreadsheets flat out on the same nodes as the Orders replicas. Checkout's p99 went from 120 ms to 900 ms for 25 minutes, and Trisha's chain opened a ticket. **Lesson:** consolidate batch with batch and keep the critical path on its own capacity. The import job moved to the Consumption profile that afternoon, and the "critical" profile got a rule: Orders, Credit and Payments only.

> **Production war story: the industry's own sidecar boundary.** *(A well-known public pattern, described generally.)* Per-pod sidecar proxies made service meshes popular, and also expensive: every pod paid for a proxy's CPU and memory, and start-up and shutdown ordering caused subtle failures. Two public responses followed. **Kubernetes** added native support for sidecar containers, so a sidecar can start before and stop after the main container. **Istio** introduced an "ambient" mode that moves most proxy work from per-pod sidecars to per-node components, with optional per-service proxies for layer-7 features. **Lesson:** even the projects that popularised sidecars have drawn a boundary around them. Check the current status and versions of both before designing around them.

## Interview corner

1. **"When would you use a sidecar instead of a shared library?"**
   When the estate is polyglot, the capability must behave identically in every language, or you can't change the application. In a single-language estate, a library is cheaper, faster and easier to debug: no extra process, no extra hop, testable in a unit test. A sidecar is an out-of-process library; you pay a hop and a process for language independence. *(More in [Interview bank · Junior and mid-level](#dp-interview-junior).)*

2. **"What's the difference between an ambassador, a sidecar, an API gateway and an anti-corruption layer?"**
   A sidecar offers general capabilities to the service it sits beside. An ambassador is a sidecar dedicated to **outbound** calls to **one** remote service, handling its protocol, sessions and faults. A gateway is a **shared, inbound** proxy at the edge. An ACL translates a foreign **model** into your domain's language. The ambassador knows how to talk; the ACL knows what it means.

3. **"Your ambassador talks to a system that allows four connections. How do you stop it exceeding that?"**
   Treat the limit as a budget: allocate sessions per caller, pin each caller's maximum replicas, and check the sum in CI and with policy. Inside the ambassador, use a concurrency limiter sized to its share, single-flight logins, never retry "max sessions" faults, and log out on shutdown so dead replicas don't hold slots. If you need more throughput, negotiate the limit; don't scale past it. *(Follow-ups in [Interview bank · Senior](#dp-interview-senior).)*

4. **"How do you decide whether to consolidate workloads, and when would you merge two services back into one?"**
   Consolidate workloads that can fail together, scale together and share permissions, starting with the free wins: delete dead workloads and turn idle loops into jobs. Merge services back when they're always deployed together, call each other chattily, share data, have one owner and no independent scaling need, and keep a module boundary when you do. Keep different trust boundaries and the critical path separate whatever the bill says. *(Strategy questions in [Interview bank · Principal and architect](#dp-interview-principal).)*

5. **"What are the limits of Dapr on Azure Container Apps?"**
   It's managed: Azure upgrades the Dapr runtime and you can't pin a version, so you need contract tests and an eye on release notes. Only GA Tier 1 and Tier 2 components are supported. You configure it through Container Apps' own component schema, and some Dapr features or configuration resources may not be exposed. In return you don't run a control plane at all.

## Key takeaways

- **Sidecar, ambassador and consolidation are placement decisions**: where a capability runs relative to the code that needs it.
- A **sidecar** is an out-of-process library. It's worth it for **identical, domain-free capabilities across many languages**; in a single-language estate, a library usually wins.
- Sidecars cost **resources on every replica**, add **local hops**, and on Container Apps arrive as a **managed, unpinnable** runtime with a supported-component list.
- An **ambassador** owns **how** to talk to one remote system: protocol, sessions, faults, retries, circuit breaking. It never owns **what** the conversation means; that's the ACL.
- Per-replica ambassadors **multiply** sessions and connections. Write the budget down, pin replica counts, and check it in CI and policy.
- **Compute Resource Consolidation** starts with deleting dead workloads and turning idle loops into jobs. Pack only workloads that can fail together, scale together and share permissions.
- Merging services back into **modules** is a legitimate architectural move, not a defeat.
- Keep the **critical path** on its own capacity. Shared kitchens are for food brands that can survive each other's fires.

## Sources

- Microsoft Azure Architecture Center, Cloud Design Patterns: [Sidecar](https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar), [Ambassador](https://learn.microsoft.com/en-us/azure/architecture/patterns/ambassador), [Compute Resource Consolidation](https://learn.microsoft.com/en-us/azure/architecture/patterns/compute-resource-consolidation), and the [catalogue](https://learn.microsoft.com/en-us/azure/architecture/patterns/).
- Brendan Burns and David Oppenheimer, "Design Patterns for Container-based Distributed Systems" (USENIX HotCloud, 2016), and Brendan Burns, *Designing Distributed Systems* (sidecar, ambassador and adapter patterns).
- Dapr documentation ([docs.dapr.io](https://docs.dapr.io/)): service invocation and mTLS, pub/sub, state management and concurrency, secrets, resiliency, the .NET SDK.
- Microsoft Learn: Dapr on Azure Container Apps (components, supported Tier 1 and Tier 2 components, managed versions), Container Apps jobs, workload profiles, multiple containers in an app, scale rules and resiliency: [learn.microsoft.com/azure/container-apps](https://learn.microsoft.com/en-us/azure/container-apps/).
- KEDA documentation ([keda.sh](https://keda.sh/)): the Azure Service Bus scaler.
- Polly documentation ([pollydocs.org](https://www.pollydocs.org/)): resilience pipelines, retry, circuit breaker, timeout and rate limiter strategies.
- Microsoft Learn: ASP.NET Core rate-limiting middleware; Azure Service Bus .NET client; keyed services in .NET dependency injection.
- Kubernetes documentation: sidecar containers ([kubernetes.io](https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/)); Istio documentation: ambient mode ([istio.io](https://istio.io/latest/docs/ambient/)).
- Michael Nygard, *Release It!*, 2nd edition (integration points, bulkheads, circuit breakers).
- Chris Richardson, *Microservices Patterns* and [microservices.io](https://microservices.io/) (sidecar and service mesh patterns).
- Eric Evans, *Domain-Driven Design* (anti-corruption layer, the counterpart to the ambassador).
