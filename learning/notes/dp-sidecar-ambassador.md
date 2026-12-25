---
title: Chapter 8 · Sidecar, ambassador and compute resource consolidation
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce stopped nine services in three languages from each building their own retries, mTLS and secrets, handled LedgerPro's fragile protocol, and cut forty idle containers to eight deployables, using the Sidecar, Ambassador and Compute Resource Consolidation patterns.
---

Seema reads the cloud bill for the third time. The company sells 40% more than a year ago, but running its programs costs three times as much. What do they all do the whole day? After this chapter, you can decide where a piece of shared work should run, what it costs there, and which programs may share a home.

## Learning objectives

After reading this page, you'll be able to:

- Decide between a sidecar and a shared library
- Explain what an ambassador owns, and what it must not own
- Plan connection and replica budgets for an ambassador
- Choose which workloads can safely share compute
- Keep the critical path on its own capacity

## In short

These three patterns are about **where code runs**, not what it does.

- A **Sidecar** puts shared abilities (retries, mTLS, pub/sub, secrets) in a helper process that starts and stops with each service. So every language behaves the same.
- An **Ambassador** is a sidecar with one job: talk to one difficult remote system for the service.
- **Compute Resource Consolidation** packs many small workloads into fewer hosts, processes or jobs, and sometimes merges services back together.

Each one saves real work, and each has a hard limit. Sidecars cost resources on every replica (copy). Ambassadors multiply connections. Consolidation makes one failure hit more things.

> **Related tracks:** [Kubernetes and AKS: Ch 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle). Also see [Observability and SRE: Ch 2 · OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel).

## Words you need

| Word | Simple meaning |
|---|---|
| Replica | One running copy of a service |
| Sidecar | A helper process next to a service |
| Ambassador | A helper that talks to one remote system for you |
| Consolidation | Putting several workloads on fewer units |
| mTLS | Both sides prove who they are and the traffic is encrypted |
| Dapr | A popular ready-made sidecar |
| Pub/sub | Publish a message once, many services receive it |
| Session | A logged-in connection to a system |
| Circuit breaker | Stop calling a failing system for a while |
| Bulkhead | A wall that stops one load using all resources |
| Idempotent | Safe to repeat, with the same result |
| Workload | A piece of work that runs, such as a job or app |
| Blast radius | How much breaks when one thing fails |
| Container App | An Azure service that runs containers |

## The architectural crisis

One job, nine services, nine answers. When you come to Kiran's table, read the column "Retries" from top to bottom.

**Year 2, a few weeks after the edge work in [Chapter 7](#dp-gateway-bff).** North-south traffic (from clients into the platform) is finally clean. There is one edge, one certificate and one token check. Kiran, the SRE and platform lead, is proud of it for exactly nine days.

Then she looks at **east-west** traffic: services calling services.

**Monday, 09:20.** Kiran shows a table on the platform team's screen. She spent the weekend reading the start-up code of every service.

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

"Nine services," Kiran says. "Three languages. Nine ideas of what a retry is, four ideas of what a secret is, and one service doing mTLS by hand. The security review for Mary's renewal wants every internal call encrypted and checked for identity. I cannot even tell them which calls exist."

Rohan looks uncomfortable at the Fulfilment row. Last month, a ShipWise timeout made `axios-retry` send a `POST /pickups` three times. A driver came to a supplier's warehouse to collect the same pallet three times. Rohan had written that integration.

"It is not your fault," Kiran says. "Nobody gave you a standard. That is my job."

**Tuesday, 14:00.** Seema, the CFO, sends on the monthly cloud bill with one line marked. The Container Apps compute cost has about **tripled** in a year, while orders grew about **40%**. Her email says:

> "Which of these forty things do we actually need? I asked three people and got forty answers."

Kiran counts. There really are **forty** small container apps, besides the nine core services:

| Workload | Count | How it runs | Average CPU use |
|---|---|---|---|
| Supplier catalogue importers, **one per large supplier** ("Geeta's CSVs are different") | 22 | Always on, polling a storage container every minute | Around 1% |
| "Cron" containers: a `while true` loop with an hour-long sleep | 9 | Always on, one replica each | Under 1% |
| Webhook receivers: PayRail, ShipWise, TaxCalc, LedgerPro callbacks, email bounces | 5 | Always on, one or two replicas | 2–5% |
| Back-office admin tools | 3 | Always on, one replica | Under 1% |
| A "tax adapter" with one endpoint that Pricing calls on every price calculation | 1 | Always on, three replicas | 15% |

Most of them have `minReplicas: 1` (always keep one running), because someone once saw a slow cold start. Two of the nine cron containers clean a table that was deleted six months ago. Nobody knew.

**The last day of the month, 23:52. LedgerPro locks the account.** At month-end close, everything talks to LedgerPro at once:

- the **Invoicing ACL** (anti-corruption layer, a translator) (C#) posts the last invoices of the month;
- Rahul's **reconciliation job** (Python) reads ledger balances to compare with NexusCommerce's own totals;
- the **supplier payout job** (Node) reads settled invoices to pay suppliers like Geeta.

LedgerPro's SOAP interface allows the integration account **four sessions at the same time**. It also **locks the account for 30 minutes** if more than five logins are tried in ten minutes. Each of the three callers logs in by itself, with its own session code, and the payout job opens a new session for each batch.

At 23:52 there are seven sessions. At 23:53 the account is locked.

Vivek, who owns the LedgerPro integration, is on the incident call at 23:58:

"LedgerPro does not know we have three services. It sees one account behaving badly. And look at these errors. `E1201` means 'max sessions', and you must **never** retry it. The payout job retried it twelve times. That is what caused the lock."

Invoices for **1,900 orders** are not posted until 00:30. Seema's month-end close is one day late.

```mermaid
timeline
  title Month-end night, year 2
  23.40 : Invoicing ACL starts posting the last invoices, 2 sessions
  23.47 : Reconciliation job logs in for balances, 1 session
  23.50 : Payout job opens a session per batch, 3 more requested
  23.52 : LedgerPro returns E1201 max sessions, the payout job retries it
  23.53 : Integration account locked for 30 minutes
  23.58 : Vivek joins the bridge, 1900 invoices waiting
  00.30 : Lock expires, Invoicing resumes alone
  Next day : Seema's close slips by a day
```

**Wednesday, 10:00. The platform review.** Kiran leads it. Vikram, Vivek, Amit, Rahul, Rohan and Seema are there, and so are you.

Vikram starts with his usual rule: "No rewrites. Nobody will move Inventory from Python to C# so that it can use our NuGet packages."

"Agreed," you say. "We have three separate problems. Each has a pattern, and each pattern has a sharp edge:

- **Every service builds the same plumbing again, in three languages.** That is a job for a **sidecar**. It is one helper outside the process, per replica. Every language talks to it over localhost (the same machine).
- **Three services speak LedgerPro's protocol and fight over its sessions.** That is an **ambassador**. It is one protocol proxy (go-between) for LedgerPro, and nothing else. It owns sessions, retries and circuit breaking.
- **Forty tiny workloads sit idle and cost money.** That is **compute resource consolidation**. In one or two places it also means admitting that a service should never have been a service.

"All three can go wrong in ways that look like success in the first month. Let's look at where."

Here is where things stood:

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

> 🔗 **Deep dive:** What is a container? How do Container Apps environments, revisions and workload profiles work, and how do the compute options compare? See [Services · Ch 8 · Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment).
>
> For Dapr's building blocks and pub/sub model, see [Messaging · Ch 9 · Dapr: the universal travel adapter](#messaging-dapr-keda/h-dapr-the-universal-travel-adapter). This chapter teaches neither again. It treats Sidecar, Ambassador and Consolidation as **design decisions** with limits.

## Pattern: Sidecar

A **sidecar** is a helper process that runs next to your service. It does one job that every service needs, without changing your code much.

**Think of it like this:** a motorbike sidecar rides with the bike and goes everywhere it goes.

### The core mechanics

The **Sidecar** pattern runs a helper process **next to** each copy of a service. The two start and stop together and share a local network. The service talks to the helper over `localhost`.

The helper does a shared job such as retries, mutual TLS, pub/sub, state, secrets or telemetry (logs and numbers). So it works the same way in any programming language.

> **Aha!** Think of the **co-driver** in a rally car. The driver drives: that is the business logic. The co-driver reads the road notes, keeps time, talks on the radio and watches for dangers. They sit in the same car and start and finish together. The team can bring in a better co-driver without retraining the driver. A Node driver, a Python driver and a C# driver can all have **the same co-driver**.

The example also shows the cost. Every car now carries two people. A hundred cars means a hundred co-drivers to pay for. And if the co-driver is not strapped in when the race starts, the driver is alone.

**The steps in plain English:**

1. Pick a shared ability that every service needs, that works the same everywhere, and that you **do not** want to build again in each language.
2. Package it as a separate process (a container image), owned by the platform team.
3. Run one copy **next to every replica** of each service that needs it, in the same pod or Container App replica. They share `localhost` and start and stop together.
4. The service calls the sidecar on a local port (`http://localhost:3500` for Dapr) with a small API that works in any language: HTTP or gRPC.
5. The sidecar does the hard part. It finds the target, encrypts with mTLS, retries with backoff (waiting longer each time), publishes to the broker (message server), reads the secret and records traces.
6. The settings (which broker, which retry rule, which secret store) are in **files owned by the platform team**, not in each service's code.
7. To upgrade the ability, you upgrade the sidecar, not nine codebases.

For example, Kiran wants a longer wait between two retries. Today, that's nine code changes in three languages. With a sidecar, it's one line in one file.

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

Here is one call between services. Fulfilment (Node) asks Credit (C#) whether a buyer can take a delivery on account. Neither service writes any code for retries, finding the other service or TLS:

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

Rohan looks at "attempt 2" in the picture and thinks of the three trucks. "With the sidecar, that can't happen again, can it?"

"It can," Kiran says. "The sidecar would send the third truck too, and very politely."

> **Watch out!** That retry was **safe only because placing a credit hold is idempotent in Credit's API**. Fulfilment sends a hold ID. If Credit sees the same ID twice, it returns the existing hold. A sidecar retries whatever its rules say. It does not know whether `POST /pickups` books a second truck. Making repeats safe is still **your** job, with or without a sidecar ([Services · Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)).

This chapter uses Dapr as the sidecar, but it is one of several common kinds:

| Sidecar kind | Examples | Typical job |
|---|---|---|
| **Application runtime** | Dapr | Calling services, pub/sub, state, secrets, bindings, workflow |
| **Service mesh proxy** | Envoy in Istio | mTLS, moving traffic, retries and telemetry with **no** code changes |
| **Telemetry agent** | OpenTelemetry Collector | Receive, group and send traces, metrics and logs |
| **Login proxy** | An OAuth2 proxy | Sign users in before traffic reaches an old app |
| **Settings or secret reloader** | File-watcher helpers | Load changed settings without restarting |
| **Ambassador** | A LedgerPro protocol proxy | Speak the protocol of one remote system (the next pattern) |

> 🔗 **Deep dive:** Dapr gives you some things for free. You also lose some, because its API only covers what all products share. See [Messaging · Ch 9 · What Dapr gives you for free](#messaging-dapr-keda/h-what-dapr-gives-you-for-free) and [Messaging · Ch 9 · The intersection problem: what you give up](#messaging-dapr-keda/h-the-intersection-problem-what-you-give-up). Is a full service mesh worth it? See [Services · Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh).

### Pattern boundaries

**When to use it:**

- The system uses **several languages**, so a shared library would have to be written and looked after in each one (NexusCommerce: C#, Node, Python).
- The ability must work **the same** everywhere: one shape of retry rule, one way of mTLS identity, one way to read secrets.
- You **cannot change the application**: a vendor's program or an old app that needs TLS, login or telemetry added.
- A **platform team** wants to own and upgrade the ability on its own timetable, apart from service releases.
- Your platform **manages** the sidecar for you (Dapr on Container Apps), so the cost of running the control plane (the management parts) is already paid.

**When NOT to use it:**

- **One language with a good library.** Maybe every service is .NET. Then `Microsoft.Extensions.Http.Resilience`, Microsoft.Identity.Web and the Azure SDK give you retries, tokens and secrets **inside the process**. This is faster, cheaper, easier to debug, and testable in a unit test.
- **Paths where speed is critical.** Every sidecar call adds a local step. Calling another service adds **two** (the caller's sidecar and the other service's sidecar). The cost is usually small, but never zero. For example, an order with 40 lines should not make 40 such calls.
- **Platforms without sidecars.** Azure Functions on consumption-style plans does not run your own sidecar containers. You would be fighting the platform.
- **When you need what the sidecar hides.** If Inventory needs Service Bus sessions or replay from a Kafka position, Dapr's pub/sub API does not offer it.
- **Very small teams.** It is one more runtime to learn, upgrade and read logs from during an incident.

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Resources per replica** | Every replica carries the sidecar's CPU and memory. 60 replicas means 60 sidecars | Include it in sizing. Do not add sidecars to services that do not use them |
| **Extra steps** | A local step to the sidecar, and a second sidecar on the other side for service calls | Measure p99 per step. Keep busy, frequent paths inside the process |
| **Order of start and stop** | The app starts before the sidecar is ready, or the sidecar stops while the app is still finishing | Wait for the sidecar's health endpoint. Let the app finish first |
| **Versions** | On Container Apps, Azure upgrades the managed Dapr runtime and **you cannot fix a version** | Contract tests against the sidecar in CI. Read release notes. Staging finds changes first |
| **Supported components** | On Container Apps, only released (GA) **Tier 1 and Tier 2** Dapr components are supported | Check the list before you design around a component |
| **Two processes to debug** | The bug may be in the app, the sidecar or the component settings | Linked logs, sidecar metrics, one trace across both |
| **Local trust** | Anything in the replica can call the sidecar on localhost | Keep each replica to one purpose. Use the platform's API token and scope features |

- A sidecar is **infrastructure**. When it holds business rules ("the sidecar adds a charge for late deliveries"), you have hidden business logic in a part that the business team does not own.
- A sidecar must not become a **second thing to deploy** with its own release plan for each service. Use one image and one settings style, owned by the platform team.

> **Boundary check:** Use a sidecar for **abilities that are the same everywhere and hold no business rules, across many languages**. With one language, a library is cheaper. For business logic, a sidecar is the wrong place.

Amit has read the list and isn't happy. "Our C# retry handler is good, and it's tested. Why should Payments carry a passenger?"

"For its calls to PayRail, it shouldn't," you say. "But when Orders talks to Fulfilment, C# talks to Node. There, both sides need the same rules."

Here is how NexusCommerce decided, one ability at a time:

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

So: all nine services use Dapr for pub/sub, service calls with mTLS, and secrets. The standard .NET resilience handler stays **inside the process** for calls from C# to outside systems such as PayRail. There, the carefully tuned rules of Payments are better than any general rule.

### Monolith vs distributed

"So it's a library, but we start it as a program," Seema says. "What do I get for the second program?" Read the rows "Cost of a call" and "Upgrading the ability" together.

| | Inside one process | Sidecar beside each process |
|---|---|---|
| **Form** | Middleware (code run on every request), wrappers, a shared library | A separate process on localhost |
| **Language** | Must be the same as the app | Any language that speaks HTTP or gRPC |
| **Cost of a call** | A function call | A local network step |
| **Upgrading the ability** | Rebuild and redeploy every service | Upgrade the sidecar image or the platform runtime |
| **Debugging** | One process, one stack trace | Two processes, two logs, one trace if you set it up |
| **Failure** | A bug crashes the app | A sidecar crash can leave a healthy app unable to talk to anything |

> **Aha!** A sidecar is just **a library that runs in its own process**. You swapped a "dependency at build time" for a "network dependency on localhost". You got freedom of language for the price of one step and one process.

### Azure and C# implementation

**The steps in plain English:**

1. Turn Dapr on for each Container App, with an app ID and the app's port.
2. Declare **components** (the connections Dapr uses) once on the Container Apps environment: pub/sub on Service Bus, state on Cosmos DB, secrets in Key Vault. Each one logs in with a managed identity (an Azure identity with no password). Each is **scoped** (limited) to the apps that need it.
3. In C#, use `DaprClient` for service calls, pub/sub, state and secrets. In Node and Python, call the same sidecar HTTP API.
4. Put rules for retry, time limits and circuit breakers in platform settings, not in code.
5. Keep tokens and app roles to decide **what is allowed**. The sidecars' mTLS proves **which workload** is calling.

> **Why Container Apps for the sidecars, and not AKS?** Kubernetes runs sidecars too, with full control. But then Kiran's team also installs Dapr and upgrades the cluster, and AKS supports only three minor versions at a time. In Container Apps, you switch Dapr on for each app. The limit: there's no access to the Kubernetes API. **I'd change when** you need one helper on each node, a DaemonSet, or your own operators. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

#### The components

On Container Apps, you declare a Dapr component on the environment with Container Apps' own format (simpler than the Kubernetes custom resource). Apply them with `az containerapp env dapr-component set --yaml`. Check the current format and component versions before you use them.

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

Notice the **scopes**. Without them, every app with Dapr in the environment could load every component. With them, the Python Inventory service can read secrets but cannot touch Fulfilment's state store.

Notice also that Orders and Credit (C#) are not in the secret store's scope. They already read Key Vault inside the process with managed identities, and there is no reason to change what works.

> **Watch out!** If one component uses one managed identity for four apps, the four apps share that identity's permissions. For secrets, consider **one secret store component for each app**, with that app's own identity and only its own secrets. This means more YAML, but much less damage if something goes wrong.

> 🔗 **Deep dive:** To learn how to turn on Dapr for a Container App in Bicep, with app IDs, ports and role assignments, see [Messaging · Ch 9 · 6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps). For managed identities for every service, see [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

#### C# with the Dapr client

In this code, look for what is missing: no retry, no certificate, no secret. Orders (C#) uses `DaprClient` for three things that cross language lines. It calls the Node Fulfilment service and publishes events that Python Inventory reads. It also keeps a small piece of state with optimistic concurrency (save only if unchanged).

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

> **Watch out!** Publishing an event just after saving an order to the database is the **dual-write trap**. The save can work and the publish fail, or the other way round. Dapr's **outbox** feature can publish together with a state store transaction. If not, use your own outbox table. See [Messaging · Ch 9 · 5. The Dapr outbox](#messaging-dapr-keda/h-5-the-dapr-outbox) and [Chapter 3](#dp-saga).

Fulfilment keeps a little state for each delivery run. The Dapr state API supports **ETags** (version tags), so two copies cannot overwrite each other's changes without anyone knowing:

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

The method names above match the long-standing client API of the Dapr .NET SDK. The SDK is moving towards smaller client packages, so **check the current Dapr .NET docs** for your version.

#### Node and Python: the same sidecar, no SDK required

The point of the sidecar is that Fulfilment (Node) and Inventory (Python) get the **same** behaviour without a NexusCommerce library in their language. Their code just makes local HTTP calls. Here are the raw calls, as you would test them from inside a replica:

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

The last call matters. If Inventory starts serving before its sidecar is ready, its first calls fail. NexusCommerce's Node and Python services check the sidecar's health endpoint again and again at start-up, and say **not ready** until it answers.

> 🔗 **Deep dive:** A real outage caused by exactly that start-up race is told in [Messaging · Ch 9 · The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready). The problem of upgrades to the managed runtime is in [Messaging · Ch 9 · The upgrade that touched everything](#messaging-dapr-keda/h-the-upgrade-that-touched-everything).

#### Resiliency and mTLS

The rules for retries, time limits and circuit breakers on Dapr calls are **settings**, owned by Kiran's team. Container Apps has resiliency policies that you can attach to apps and Dapr components. Their exact format has changed over time, so **check the current Container Apps resiliency docs** and do not copy from memory.

The Dapr resiliency format itself is shown in [Messaging · Ch 9 · 4. Resiliency as configuration, and the metric that makes it visible](#messaging-dapr-keda/h-4-resiliency-as-configuration-and-the-metric-that-makes-it-visible).

The rules NexusCommerce wrote down:

- **Retry only operations that are safe to repeat.** Some `POST` endpoints are not safe to repeat. List them and leave them out of retry rules, or make them safe with keys.
- **One retry layer on each call path.** If the sidecar retries, the app does not.
- **Retries must be visible.** Alerts fire on the sidecar's resiliency metrics, because retries set in files happen silently by design.

For mTLS, Dapr encrypts traffic between sidecars for service calls, with certificates for each workload from Dapr's own certificate authority. On Container Apps this is **managed**. Nobody on Kiran's team touches a certificate, which is exactly what Inventory's expired self-signed certificates needed.

But mTLS answers "**which workload** is calling", not "**may it do this**". NexusCommerce keeps Entra tokens with app roles to check permission on sensitive endpoints such as Credit holds and Payments.

> 🔗 **Deep dive:** To compare tokens with app roles and mTLS, and to see why mature systems use both, read [Services · Ch 10 · Step 5: services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other).

## Pattern: Ambassador

An **ambassador** is a helper that talks to one remote system for you. It handles the connection details, so your code can stay simple.

> [!IMPORTANT]
> An ambassador owns **how** to talk, never **what** the talk means. Translating meaning is the job of the anti-corruption layer.

### The core mechanics

The **Ambassador** pattern puts a proxy process **next to a client**. It handles everything about talking to **one particular remote service**. This includes protocol, sessions, login, retries, circuit breaking, limits and telemetry. The client calls the ambassador on `localhost` with a simple API. The ambassador deals with the remote side.

A general sidecar like Dapr serves every destination. An ambassador serves **one**, and knows all its odd habits well.

> **Aha!** A company opens a branch in a country with very complex official paperwork. It does not train every employee in the local forms, stamps and office hours. It hires a **local agent**, an ambassador. The agent speaks the language and keeps the contacts warm (sessions). The agent knows which "no" means "try again tomorrow" and which means "never ask again". The agent stops sending people to the office when it is closed (circuit breaker). Employees just say "please file this". They never learn the procedure.

Vivek's LedgerPro is exactly that country. It has SOAP messages, WS-Security headers, and session tickets that expire after 20 idle minutes. It has four sessions for the whole integration account, and a lock after five logins in ten minutes. It has error codes like `E1201` that mean "never retry this".

"My job is in Python," Rahul says. "Must I learn SOAP now?"

"No. You ask for a balance in JSON," Vivek answers. "The agent next door fills in the forms."

**The steps in plain English:**

1. Build one small proxy with a **simple local API** (JSON over HTTP on `127.0.0.1`) for the few LedgerPro operations NexusCommerce uses.
2. Run a copy **next to each client** that calls LedgerPro, in the same Container App or job, starting and stopping with it.
3. Give each ambassador a clear **session budget**. All budgets added together must stay inside LedgerPro's limit.
4. For each request, wait for a free session slot (a bulkhead). Then use the current session ticket again. If there is none, log in **once** (single-flight login: only one login at a time, shared by all).
5. Send the SOAP call with a time limit. Sort the response into: success, session expired, temporary, permanent, or "stop everything".
6. React by type: log in again and retry once, wait and retry, fail at once to the caller, or **open the circuit** and send an alert.
7. For operations that are not safe to repeat (creating an invoice), **check before you retry**: first look the record up by NexusCommerce's own reference.
8. On shutdown, **log out**, so the session slot is freed at once.
9. Send metrics: sessions in use, errors by code, breaker state, time taken.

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

Here is the trap that catches almost everyone who uses this pattern. An ambassador that runs **for each replica** multiplies whatever it holds: connections, sessions, licences.

"Then let's run 6 replicas at month-end," Amit says. "We'd be finished before midnight."

"Each replica brings its own ambassador," Vivek says. "Give each one 2 sessions, and you have 12. LedgerPro allows 4. We'd be locked out before midnight."

So NexusCommerce treats LedgerPro's limit as a **budget to share out**, written down and checked in CI:

| Caller | Max replicas or parallelism | Sessions per ambassador | Sessions used |
|---|---|---|---|
| `ledger-integration` (Invoicing ACL) | 2 replicas | 1 | 2 |
| `ledger-reconciliation` job (Python) | 1 execution at a time | 1 | 1 |
| `supplier-payouts` job (Node) | 1 execution at a time | 1 | 1 |
| **Total** | | | **4 of 4** |

Vivek's emergency console borrows the reconciliation job's slot. The job runs outside business hours, so they never overlap.

Is one session per replica enough? Use **Little's Law**: work in progress = requests per second × time per call. A LedgerPro call takes about 300 ms, so one session handles about three calls a second.

The 1,900 invoices at month-end need about 10 minutes on one session, or 5 minutes on two. That is fine for a nightly close. If it were not, the answer would be to **ask LedgerPro's vendor for a higher limit**, not to add more copies past the limit.

> 🔗 **Deep dive:** Little's Law and quick capacity sums are in [Services · Ch 11 · Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).

> **Watch out!** **Ghost sessions.** A replica may be killed without logging out. Then its LedgerPro session stays alive until the 20-minute idle time ends. For example, a replica dies at 23:40, and LedgerPro counts its session until midnight. Many restarts in a short time can use up the budget with sessions nobody uses. The ambassador logs out on shutdown, and the budget check leaves room for one restart at a time.

### Classifying LedgerPro's answers

The real value of the ambassador is a small, carefully written table. These codes are LedgerPro's (made-up) error codes. The actions are NexusCommerce's decisions:

| LedgerPro says | Meaning | Ambassador action |
|---|---|---|
| `E0042` | Session expired | Log in again (single-flight), retry once |
| `E0910` | Record locked by another user | Retry with exponential backoff and jitter (longer, random waits), up to 3 times |
| `E1201` | Max sessions reached | **Never retry.** Open the circuit for 60 seconds, alert the platform channel |
| `E1300` | Account locked | Open the circuit for 30 minutes, call Vivek |
| `E3307` | Validation failed | Return `422` with the error text. No retry |
| `E9xxx` | Internal error | Safe-to-repeat reads: retry once. Creates: **check, then retry** |
| Timeout | Result unknown | Reads: retry once. Creates: **check, then retry** |
| Success with status `7Z` | A business status ("posted, waiting for period close") | Pass it on **unchanged**. The ACL decides what it means |

That last row is the limit between this pattern and the anti-corruption layer of [Chapter 6](#dp-strangler-acl). The ambassador understands the **connection**: sessions, errors, time limits. The ACL understands the **meaning**: that `7Z` is a posted invoice and `CUS` codes are three-letter customer IDs.

If you put `7Z` handling in the ambassador, you have spread the business translation over two parts.

Here is the "check, then retry" sequence for a create that timed out:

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

> **Aha!** LedgerPro is 15 years old and has never heard of idempotency keys. "Check, then retry" makes a safe-to-repeat operation from an unsafe one, plus a lookup by **your own** reference. It works only because the ACL always sends a unique external reference. So put that rule in the ACL's contract tests.

> 🔗 **Deep dive:** Retries without idempotency keys charge customers twice. To learn about the keys, see [Services · Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). For backoff, jitter and retry budgets, see [System Design · Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets). For circuit breakers, see [System Design · Ch 8 · Circuit breakers](#sd-resilience/h-circuit-breakers). [Chapter 9](#dp-resilience) treats them as separate patterns.

The session has a life cycle that is worth drawing, because most LedgerPro incidents are a session in the wrong state:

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

- A **legacy or remote service** is hard to work with. It may have a difficult protocol, fragile sessions, strict connection limits or odd errors (LedgerPro, an old mainframe gateway, a partner's mix of SFTP and SOAP).
- **Several clients in different languages** must call it, and you want all to behave the same.
- You **cannot or will not change the client**: a vendor app, or old code nobody wants to touch, needs resilience or login added from outside.
- The handling of the remote protocol must **change apart** from the clients. When LedgerPro's next patch changes the format of a WS-Security value, one ambassador image changes and three callers get it.
- You want **the same outgoing telemetry** for one integration: every LedgerPro call, from every caller, on one dashboard.

**When NOT to use it:**

- **One caller in one language.** Use a typed client class with a Polly pipeline (retry and time-limit rules in .NET). This is an **outbound adapter** in the hexagonal sense ([Chapter 1](#dp-layered-hexagonal-clean)). It does the same job inside the process, with less to deploy.
- **The remote system has a good SDK** that already handles sessions and retries. Do not wrap a good SDK in a proxy just to look the same everywhere.
- **Busy paths where speed is critical.** The local step is cheap but not free, and the ambassador is one more process that can be slow.
- **As a place for business translation.** Turning `7Z` into `InvoiceStatus.Posted` is the ACL's job. An ambassador that collects business mappings becomes a second, hidden ACL.
- **When a total limit must hold and you cannot control the number of replicas.** A per-replica ambassador cannot enforce a total limit by itself. Either fix the number of replicas and share out the budget, or use one shared proxy (and accept that it is a narrow point).

**Hard boundaries and trade-offs:**

| Trade-off | Detail | Mitigation |
|---|---|---|
| **Multiplication** | Connections, sessions and licences multiply with the number of replicas | A written budget, a fixed `maxReplicas`, a CI check that the sum fits |
| **State per replica** | Session tickets are in each ambassador's memory and are lost with it | Log out on shutdown. Leave room in the budget for ghost sessions |
| **One more thing to patch** | The ambassador image needs updates, scanning and an owner | One image, owned by the integration team, with versions and tests |
| **New ways to fail** | The ambassador can crash while the app is healthy | The app is "ready" only if the ambassador is healthy too |
| **Growing scope** | Caching, changing data and "just one business rule" slip in | Code review rule: connection matters only |
| **One shared proxy instead** | One central proxy can enforce a total limit easily | It becomes a narrow point and a single point of failure for every caller |

> **Boundary check:** An ambassador owns **how** to talk to one remote system, never **what** the talk means. Sessions, errors and retries belong in it. Business codes and business rules do not.

Divya hears the new word three times in one meeting. "Ambassador, gateway, isn't that the same thing?"

"The gateway stands at our door and lets people in," you say. "The ambassador goes out, and only to one house."

This table ends most design review arguments:

| | **Ambassador** | **Sidecar (general)** | **API gateway** | **Anti-corruption layer** | **Outbound adapter (in-process)** |
|---|---|---|---|---|---|
| **Direction** | Outgoing from a client | Both directions | Incoming to your services | Either | Outgoing |
| **Scope** | One remote service | Many destinations, many abilities | Many services, many clients | One outside model | One remote service |
| **Lives** | Next to each client | Next to each service | At the edge, shared | In or next to the business area that uses it | Inside the client process |
| **Understands** | The remote **protocol** | General plumbing | HTTP messages and rules | The remote **meaning** | The remote protocol |
| **Works in any language?** | Yes | Yes | Yes | Usually no | No |
| **Typical example** | LedgerPro session proxy | Dapr | API Management | LedgerPro status `7Z` → `Posted` | A typed `HttpClient` with Polly |

### Monolith vs distributed

Vivek had all this before, as one class in the monolith. Look at the row "Sharing sessions": there, the old class was better.

| | Inside one process | Out-of-process ambassador |
|---|---|---|
| **Form** | An outbound adapter class around the SOAP client | A separate container on localhost |
| **Who can use it** | Code in the language of that process | Any language that speaks HTTP |
| **Sharing sessions** | One pool shared by all threads in the process | One pool per ambassador. A budget across all of them |
| **Upgrading protocol handling** | Rebuild and redeploy the app | Release a new ambassador image |
| **Failure** | An error inside the adapter | A local call that can time out, plus the ambassador's own crashes |

> **Aha!** In the monolith from [Chapter 1](#dp-layered-hexagonal-clean), `LedgerProAdapter` behind an `ILedgerPort` interface **was** the ambassador, just inside the process. You move it out of the process when a **second language** or a **separate release timetable** needs it.

### Azure and C# implementation

**The steps in plain English:**

1. Write the ambassador as a small ASP.NET Core app that listens only on `127.0.0.1`, with endpoints for the LedgerPro operations NexusCommerce uses.
2. Inside it, add a session manager with single-flight login and a concurrency limiter (limit on parallel calls) sized to the session budget. Add a Polly v8 pipeline whose retries depend on the error type, a circuit breaker and a time limit.
3. Run it as a **second container** in each calling Container App or job. It reads LedgerPro passwords from Key Vault with a managed identity.
4. Fix `maxReplicas` on the callers and check the budget in CI.
5. Send LedgerPro traffic through one fixed outgoing IP address of the environment, so LedgerPro's list of allowed IPs stays short (a NAT gateway on the environment's subnet. Check the current networking options).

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

`AddResiliencePipeline` comes from `Polly.Extensions`, and the concurrency limiter from `Polly.RateLimiting`. The option names above are Polly v8's. **Check the docs** for the version you install.

The order matters. In Polly v8, the first strategy you add is the **outermost**. So the bulkhead lets a request in once, and retries happen inside the slot it was given.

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

And the create-invoice endpoint, with "check, then retry" for unknown results:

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

Look at what is **not** there: no mapping from `7Z` to anything. The ACL gets LedgerPro's status exactly as sent and translates it.

> **Watch out!** When the circuit is open, Polly throws a `BrokenCircuitException` instead of returning a result. In production, catch it at the endpoint and return `503` with a `Retry-After` header. Then callers wait, and do not keep hitting a locked system.

#### Deploying it: a multi-container Container App

Containers in the same Container App replica share one network space. So the ACL reaches the ambassador at `http://127.0.0.1:8081`, and nothing else can. This is Bicep and shows the shape only. Check API versions in the current `Microsoft.App` docs:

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

The budget check runs in CI over the parameter files of every LedgerPro caller. It fails the pull request if `sum(maxReplicas × sessionsPerReplica)` is more than 4. It is ten lines of script, and it stops the next well-meant "let's scale it up for month-end".

> **Watch out!** **Ambassadors in jobs.** A job run ends when its containers exit. An ambassador that serves for ever can keep a run "running" until it times out. NexusCommerce's reconciliation job wraps its main command so that it calls the ambassador's `/quitquitquit` endpoint when it is done. Before you depend on this, check how your platform decides that a job with several containers has finished, and whether it has its own sidecar life cycle.

## Pattern: Compute Resource Consolidation

This pattern puts several small workloads on shared compute to reduce waste. First delete dead workloads, then decide what may share.

> [!CAUTION]
> Pack workloads together only if they can fail together, scale together and share permissions.

### The core mechanics

**Compute Resource Consolidation** puts several workloads into fewer compute units. The unit may be one environment, one set of servers (nodes), one process or one job definition. At the far end, it is one service. You have fewer things to deploy, patch, watch and pay for while idle.

> **Aha!** Think of a **shared commercial kitchen**. Five small food brands rent one kitchen, not five. They share the rent, the ovens, the cleaners and the health check. That is the win. But if one brand starts a fire, all five close for the day (**blast radius**). When one brand has a lunch rush, the others wait for oven space (**noisy neighbours**). Nobody puts a hospital's sterile kitchen into that shared space (**security boundary**).

Consolidation trades **cost and running work** against **separation**. For example, when an import stops for an hour, nobody calls. When checkout stops for a minute, Mary calls.

**The steps in plain English:**

1. **List** every workload: what it does, who owns it, what starts it, how much CPU and memory it really uses, and whether anyone still needs it.
2. **Delete** what nobody needs. It is the cheapest consolidation there is.
3. **Sort** what is left by how it lives: always-on request handling, bursts started by events, timed batch jobs, or one-time.
4. **Group** workloads that match on five points: how they scale, trust level, how much failure they can accept, owning team and release timetable.
5. Choose the **consolidation level** for each group (the table below), from "stop when idle" to "merge into one service".
6. Add **guardrails** inside each shared unit: resource limits, a limit on parallel work for each workload, separate identities where permissions differ.
7. **Measure** before and after: replica-hours, cost per order, p99 of the critical path, and how much an incident hits.
8. **Look again** every quarter. Workloads change: today's quiet importer is next year's busiest service.

There are six levels of consolidation, from the gentlest to the strongest:

| Level | What's shared | Container Apps example | Blast radius |
|---|---|---|---|
| **1. Time** | Nothing while running. Workloads just stop when idle | Scale to zero, or run as a **job** instead of an always-on app | Nothing added |
| **2. Environment** | Network, logs, Dapr components, DNS | Many apps in one Container Apps environment | Outages and wrong settings of the whole environment |
| **3. Nodes** | Machines | Apps packed onto one **Dedicated workload profile** | They compete for CPU and memory |
| **4. Replica** | Life cycle and localhost | Several containers in one app (sidecars, ambassadors) | Restarting one replica restarts all of them |
| **5. Process** | Memory, thread pool, connection pools | One app or Functions app that holds several handlers | One crash or memory leak stops all handlers |
| **6. Service** | Code, data and deployment | Merging two services back into one | Everything about them is now shared |

> **Aha!** Levels 1 and 2 are almost free gains. For example, the admin tools stop at night, and nobody notices. Levels 3–5 need guardrails. Level 6 is a **design** decision, not a cost decision. People resist it most, because it feels like going backwards.

### The forty containers, consolidated

Kiran goes through the forty with one question for each: does anybody need you? Look at the PayRail receiver in the table. It's the only one of the five that keeps its own home.

| Before | Count | Decision | After |
|---|---|---|---|
| One catalogue importer per supplier | 22 | One **event-driven job** (started by messages), with the supplier format as a setting. KEDA (a scaler) starts runs when upload messages arrive | 1 job |
| `while true` "cron" containers | 9 | 2 were dead (they cleaned a deleted table) and 3 did the same work as others. The rest became **timed jobs** that share one image with different arguments | 4 jobs |
| Webhook receivers | 5 | ShipWise, TaxCalc, LedgerPro callbacks and email bounces merged into one `inbound-webhooks` app with a bulkhead for each route. **PayRail stays separate** (payments trust boundary) | 2 apps |
| Back office admin tools | 3 | One `backoffice` app that scales to zero. Staff accept a cold start | 1 app |
| The tax adapter with one endpoint | 1 | **Merged into Pricing** as an outbound adapter module | 0 |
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

"Two programs cleaned a table that wasn't there?" Seema asks. "For six months?"

"Very reliably," Kiran says. "They never failed once, so nobody looked."

One month later, Seema gets the numbers that she cares about:

| Metric | Before | After |
|---|---|---|
| Always-on replicas outside the nine core services | 41 | 3 |
| Replica-hours per day for those workloads | About 1,000 | About 140 |
| Deployables to patch and scan | 40 | 8 |
| Workloads nobody could explain | 2 | 0 |
| Supplier import latency, upload to catalogue | Up to 1 minute (polling) | Seconds (event-driven) |

> **Aha!** Merging the importers made things **faster**, not only cheaper. Twenty-two programs that checked every minute became one job that starts as soon as an upload message arrives.

### When to merge services back

The tax adapter is the interesting case. It was a "service" with one endpoint. Pricing called it on **every** price calculation. The Pricing team owned it, deployed it whenever Pricing was deployed, and nothing else used it. That is a function with a network cable attached.

Signs that two services should become one:

| Signal | Why it matters |
|---|---|
| **Always deployed together** | If releases are locked together, you paid for freedom you never use |
| **Many direct calls between them** | One request becomes many steps. Delay and failure add up |
| **Shared database tables** | They are already one service with two front doors |
| **The same team owns both** | There is no team boundary to protect |
| **No need to scale apart** | One grows whenever the other does |
| **One only passes requests on** | A tiny service adds a step and a deployment for no behaviour |

"First we cut it out, now we put it back," Rohan says. "Isn't that a step back into the big mess?"

"Only if we lose the wall," Amit says. "We take away the network cable. The wall stays."

So the tax code became a **module** inside Pricing, with its own port and adapter ([Chapter 1](#dp-layered-hexagonal-clean)) and its own boundary rules ([Chapter 2](#dp-modular-monolith-ddd)). If it ever needs to leave again, the seam (the place to cut) is already there.

> 🔗 **Deep dive:** To learn the cost of running many small services, see [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see). To choose where each one lives, see [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree). The distributed monolith means services that still cannot change alone. For this anti-pattern, see [Chapter 13](#dp-selection-matrix).

### Pattern boundaries

**When to use it:**

- **Many small workloads that use little**: pollers, cron loops, webhook receivers, admin tools.
- Workloads with **similar** ways of scaling, trust levels, failure limits, owners and release timetables.
- **Running work** (patching, scanning, pipelines, dashboards) is growing faster than the business.
- **Copies of one workload** that differ only by settings (22 importers that differ by supplier format).
- Services that show the **merge-back signs** above.

**When NOT to use it:**

- **Different trust boundaries.** PayRail's webhook handles payment events. If you merge it with email bounces, the bounce code gets payment-level access and comes into payment-level audits.
- **Different ways of scaling on shared servers.** Put a heavy, bursty importer next to an API that must be fast. That is a noisy-neighbour incident waiting for a Monday morning.
- **Different failure limits.** Checkout must not share a process with anything that can leak memory.
- **Different owners or release timetables.** A shared deployable owned by two teams needs constant coordination, and in the end leads to fights.
- **Tenants that must be kept apart.** Maybe a large tenant's load must not affect others. Then you are moving to deployment stamps (full copies of the system) ([Chapter 11](#dp-geode-stamps)). That is **anti**-consolidation on purpose.
- **Legal separation.** Data location rules or compliance areas that need separate infrastructure.

**Hard boundaries and trade-offs:**

| Trade-off | What happens | Mitigation |
|---|---|---|
| **Blast radius** | One crash, leak or bad deploy hits every workload in the same place | Put together only workloads that may fail together. Keep the critical path apart |
| **Noisy neighbours** | Workloads compete for CPU, memory, connection pools, outgoing ports and thread pools | Resource limits per container. Limit on parallel work per route. Separate workload profiles for critical paths |
| **Combined permissions** | One identity for a merged app needs **all** the permissions of its workloads | Separate identities per handler where permissions differ, or do not merge |
| **Linked deployments** | A change to one handler redeploys all of them | Group by owner and timetable. Keep handlers independent inside the process |
| **Rough scaling** | One busy handler scales the whole process | Split out handlers whose load grows differently |
| **Splitting the cost** | Seema cannot see which business area costs what | Tags, metrics per job, cost reports per workload |

> **Boundary check:** Merge workloads that **can fail together, scale together and share permissions**. If any of these three is false, keep them apart, whatever the bill says.

Seema puts a finger on PayRail. "One more in the shared kitchen, and I save again. Why not?"

"Because the code for bounced emails would get a key to the payments," Kiran says. "Would you sign that?" Seema takes the finger away.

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

And here is how NexusCommerce decided for each workload:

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

Read the last row first. NexusCommerce has just paid for the mistake on the right.

| | A monolith | A consolidated distributed system |
|---|---|---|
| **Consolidation level** | The most: everything shares one process | Chosen per group: time, environment, servers, replica or process |
| **Separation** | Modules, kept by team discipline ([Chapter 2](#dp-modular-monolith-ddd)) | Separate deployables where it matters, shared ones where it does not |
| **Use of machines** | High: idle features cost almost nothing | High where merged, low where kept apart |
| **Blast radius** | Everything | Chosen per group |
| **Typical mistake** | Never splitting anything out | Splitting everything out, then paying for forty idle containers |

> **Aha!** A monolith gives you Compute Resource Consolidation for free. With microservices, you must **earn it back on purpose**. The architect's job is not "monolith or microservices". It is to choose the right consolidation level for each group of workloads.

### Azure and C# implementation

**The steps in plain English:**

1. Use **one Container Apps environment** for each stage (prod, staging), with two workload profiles. Use **Consumption** for most things. Keep a **Dedicated** profile for the path where speed is critical.
2. Turn always-on pollers and loops into **Container Apps jobs**: event-driven jobs with KEDA scale rules for queue work, and timed jobs with cron expressions for timers.
3. Merge webhook receivers that fit together into one app, with a **concurrency limiter for each route**, so a burst from one vendor cannot block the others.
4. Give merged workloads **separate identities** where their permissions differ.
5. Tag everything with owner and business area, so each team can see its cost.

#### The environment, apps and jobs

This is Bicep and shows the shape only. Check API versions and property names in the current `Microsoft.App` docs:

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

(The `ledger-reconciliation` job also has its ambassador container from the earlier section. It is left out here to keep the example short.)

Each job run goes through a small life cycle. When you replace an always-on loop with a job, your monitoring must understand these states:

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

> 🔗 **Deep dive:** How does KEDA decide how many runs or replicas to start, and which limits hurt at large size? See [Messaging · Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [Messaging · Ch 9 · 8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps).
>
> For a warm minimum versus scaling to zero, see [System Design · Ch 3 · Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum).

#### The importer: one job, many supplier formats

There were twenty-two importers because each supplier's file format was "different". In fact there were five formats. The merged job reads one message, picks a format by its key, processes the file and exits:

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

To add Geeta's next format, you write a new class and register it once. You do not need a new container app, pipeline and dashboard.

> 🔗 **Deep dive:** Dead-letter queues and poison messages (messages that always fail) are in [Services · Ch 5 · Dead-letter queues: the hospital ward for messages](#services-resilience/h-dead-letter-queues-the-hospital-ward-for-messages). Why the CSV file is passed as a link and not inside the message is the claim check pattern in [Chapter 10](#dp-claim-check-async).

#### Guardrails inside a consolidated process

Four vendors now share the `inbound-webhooks` process. If ShipWise sends a day of events again in one burst, it must not block TaxCalc and LedgerPro callbacks. A **concurrency limiter for each route** is a bulkhead inside the process:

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

Each handler does as little as possible: check the vendor's signature, write the event to a Service Bus queue, return `202` (accepted). The real work happens in the consumers of each business area. So a slow handler cannot hold a vendor's connection, and the merged process stays small.

#### The consolidation decision table

| Workload shape | Best home on Azure | Why |
|---|---|---|
| Steady API where speed is critical | Container App on a **Dedicated** workload profile, warm minimum | Steady speed, kept apart from batch work |
| Normal internal API | Container App on **Consumption**, small warm minimum | Cheap, grows with load |
| Bursts of work from a queue | **Event-driven Container Apps job**, or an app that scales to zero with KEDA | Runs only when there is work |
| Timed batch work | **Timed Container Apps job** | No sleeping containers |
| Small event handlers (file created, timer, light webhooks) | **Azure Functions**, or one merged app | Many handlers, one deployable. Check plan features for networking needs |
| Several webhook receivers that fit together | One app with a **bulkhead per route** | Shared running cost, separate load |
| A "service" that only passes requests on | **Merge** into its only caller as a module | Removes a step and a deployable |
| A copy per tenant or per supplier | **One workload with settings** | Change settings, not containers |
| Different trust or compliance area | **Separate** app, identity and maybe environment | Separation matters more than savings |

> 🔗 **Deep dive:** Functions hosting, and when it is better than containers, is in [Services · Ch 8 · Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi). Cost per order as the number that matters is in [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

## What a shared machine doesn't divide for you

When several workloads share one machine, the scheduler shares out **CPU and memory**. Much else is shared without any line in your settings.

Think of flatmates who each have a room. The hot water and the internet are still one for all.

Things that are often shared:

- The processor's caches and memory bandwidth (how fast memory can be read).
- Disk speed and temporary storage.
- Network bandwidth and connection tables.
- The operating system kernel.

So one heavy job can slow a quiet, urgent one, while both stay inside their limits. This is the **noisy neighbour** problem.

First prove it. Compare the slow requests with what else ran on the **same machine** at that time. Average cluster graphs hide this.

| Step | Effect |
|---|---|
| Set honest CPU and memory requests | The scheduler places work better |
| Keep batch jobs on their own node pool | They can't disturb urgent work |
| Spread copies across nodes | One bad neighbour hits fewer requests |
| Give speed-critical work dedicated nodes | Most isolation, most cost |

**When not to consolidate:** work with strict response times, very different security needs, or heavy and sudden disk or network use. A cheaper bill isn't a gain if the important service misses its target.

**The mistake** is to raise the CPU limit again and again. If the narrow point is disk or network, more CPU changes nothing.

## How these patterns combine

"Just tell me where my retry goes," Amit says. "Orders, sidecar, gateway or ambassador?" The answer depends on who you call. So read the row "Retries and time limits" from left to right.

With the edge patterns of [Chapter 7](#dp-gateway-bff), you have the full map:

| Concern | North-south, clients to services | East-west, service to service | Outbound to one legacy system |
|---|---|---|---|
| TLS and identity | Gateway Offloading ([Chapter 7](#dp-gateway-bff)) | Sidecar mTLS plus tokens | Ambassador (certificates, sessions) |
| Retries and time limits | The BFF, one layer | Sidecar rule, or a library inside the process | Ambassador, by error type |
| Translation | BFF shapes data for clients | None: shared contracts | ACL for meaning, ambassador for the connection |
| Cost and packing | BFFs with warm minimums | Merged environments and profiles | Ambassador budgets fix replica counts |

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

How they work with patterns from other chapters:

| Combination | How it works | Watch for |
|---|---|---|
| **Ambassador + Anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The ACL translates what LedgerPro means. The ambassador handles its protocol, sessions and errors | Business codes like `7Z` slipping into the ambassador |
| **Ambassador or Sidecar + Retry, circuit breaker, bulkhead** ([Chapter 9](#dp-resilience)) | The rules live in the ambassador or in the sidecar settings, not in every service | Retrying in the app **and** the sidecar |
| **Sidecar + Gateway** ([Chapter 7](#dp-gateway-bff)) | The gateway offloads for the outside world. Sidecars offload for the inside world | Internal calls going out through the public gateway and back |
| **Sidecar + Saga and outbox** ([Chapter 3](#dp-saga)) | Dapr pub/sub carries saga events. The Dapr outbox or your own outbox avoids dual writes | Thinking a sidecar makes publishing happen together with the save |
| **Consolidation + Modular monolith** ([Chapter 2](#dp-modular-monolith-ddd)) | Merging a tiny service back makes it a module with enforced boundaries | Merging without boundaries: a big mess |
| **Consolidation + Queue-based load levelling and claim check** ([Chapter 10](#dp-claim-check-async)) | Event-driven jobs empty queues. Large files are passed as links | Putting 200 MB in a message |
| **Consolidation and Deployment stamps** ([Chapter 11](#dp-geode-stamps)) | A stamp is a consolidation unit for a group of tenants. A dedicated stamp is anti-consolidation on purpose | Putting a noisy tenant together with everyone else |
| **Sidecar + External configuration store** ([Chapter 12](#dp-ops-security)) | Dapr's secrets and configuration building blocks sit in front of Key Vault and App Configuration | Shared identities across scoped components |

> **Aha!** **An ambassador is a sidecar with one destination. An anti-corruption layer is an ambassador that also has views about meaning.** Say which one you are building in that way. Then most design review arguments end early.

The order in which NexusCommerce rolled them out, led by Kiran:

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

Kiran goes through this list before anything new goes live. For each open box, she asks: "And who gets the call at 23:52?"

- [ ] Every Dapr component is **scoped** to the apps that need it. Secret store components use an identity per app where permissions differ.
- [ ] Services wait for the sidecar's health endpoint before they say they are ready, and finish their work before the sidecar stops.
- [ ] A contract test in CI uses each service through its sidecar (call, publish, read a secret). Then a managed runtime upgrade that changes behaviour shows up in staging first.
- [ ] Only components on the platform's supported list are used (on Container Apps: GA Tier 1 and Tier 2).
- [ ] **One retry layer on each call path**. Operations that are unsafe to repeat are left out of sidecar retry rules, or made safe.
- [ ] Sidecar resiliency metrics have alerts, because retries set in files are silent.
- [ ] Each ambassador listens on **loopback only** (the same replica) and is not reachable from outside.
- [ ] The **session or connection budget** of every limited remote system is written down, and CI fails if `maxReplicas × perReplicaLimit` goes over it.
- [ ] Ambassadors log out or close connections on shutdown, and budgets leave room for ghost sessions.
- [ ] Ambassadors hold **no business mappings**. The ACL owns meaning.
- [ ] Never-retry errors (like `E1201`) open the circuit and send an alert instead of retrying.
- [ ] Jobs with helper containers have a clear way to end the run when the main work is done.
- [ ] The path where speed is critical runs on its own workload profile and never shares servers with batch jobs.
- [ ] Merged processes have a **bulkhead per route**, and separate identities where permissions differ.
- [ ] Every workload is tagged with owner and business area. A quarterly review deletes what nobody can explain.

## War stories

In the first two stories, somebody only wanted to help. Look for the sentence in quotes: it sounds sensible both times.

> **Production war story: the ambassador that multiplied.** *(NexusCommerce, illustrative.)* Two months after the ambassador went live, month-end came with more waiting work than usual. At 23:20 an engineer raised the `maxReplicas` of `ledger-integration` from 2 to 6 in the portal "to clear it faster". This skipped the pipeline and its budget check. Six replicas × 1 session, plus the reconciliation and payout jobs, made 8 sessions against a limit of 4. LedgerPro returned `E1201`. This time the ambassador did exactly what it was built for. It **did not retry**, opened its circuit and sent an alert. The account was not locked. But the 6 replicas sat half-idle with open circuits until Vivek scaled back down. **Lesson:** a budget checked only in CI can be skipped with one click in the portal. NexusCommerce added an Azure Policy that blocks changes to `maxReplicas` on budgeted apps outside the pipeline. It also made the ambassador **report its session count**, so the budget shows on the dashboard.

> **Production war story: the import that slowed checkout.** *(NexusCommerce, illustrative.)* This was the first consolidation step. The new supplier import job was put on the same Dedicated workload profile as Orders, "because the servers had spare capacity".
>
> At 09:00 on a Monday, three large suppliers uploaded catalogues at once. Ten import runs read spreadsheets at full speed on the same servers as the Orders replicas. Checkout's p99 rose from 120 ms to 900 ms for 25 minutes. Mary's chain opened a support ticket.
>
> **Lesson:** put batch work with batch work, and keep the critical path on its own capacity. The import job moved to the Consumption profile that afternoon. The "critical" profile got a rule: Orders, Credit and Payments only.

> **Production war story: the industry's own sidecar boundary.** *(A well-known public pattern, described generally.)* A sidecar proxy in every pod made service meshes popular, and also expensive. The order of start and stop caused hard-to-find failures.
>
> Two public answers followed. **Kubernetes** added built-in support for sidecar containers. So a sidecar can start before the main container and stop after it. **Istio** added an "ambient" mode. It moves most of the proxy work from a sidecar per pod to a part per server. Optional proxies per service give layer-7 features.
>
> **Lesson:** even the projects that made sidecars popular have set limits on them. Check the current status and versions of both before you design around them.

## Interview corner

Practise these interview questions. Answer each one before you read the model answer.

1. **"When would you use a sidecar instead of a shared library?"**
   Use it when the system uses several languages and the ability must work the same in every one. Also use it when you cannot change the application. With one language, a library is cheaper, faster and easier to debug. It has no extra process and no extra step, and you can test it in a unit test. A sidecar is a library in its own process. You pay one step and one process to be free of the language. *(More in [Interview bank · Junior and mid-level](#dp-interview-junior).)*

2. **"What's the difference between an ambassador, a sidecar, an API gateway and an anti-corruption layer?"**
   A sidecar offers general abilities to the service next to it. An ambassador is a sidecar only for **outgoing** calls to **one** remote service, handling its protocol, sessions and errors. A gateway is a **shared, incoming** proxy at the edge. An ACL translates an outside **model** into your business language. The ambassador knows how to talk. The ACL knows what it means.

3. **"Your ambassador talks to a system that allows four connections. How do you stop it exceeding that?"**
   Treat the limit as a budget. Give each caller a share of sessions, fix each caller's maximum replicas, and check the sum in CI and with policy. Inside the ambassador, use a concurrency limiter sized to its share, and single-flight logins. Never retry "max sessions" errors. Log out on shutdown so dead replicas do not hold slots. If you need more speed, ask for a higher limit. Do not scale past it. *(Follow-ups in [Interview bank · Senior](#dp-interview-senior).)*

4. **"How do you decide whether to consolidate workloads, and when would you merge two services back into one?"**
   Merge workloads that can fail together, scale together and share permissions. Start with the free gains: delete dead workloads and turn idle loops into jobs. Merge services back when they are always deployed together, call each other a lot and share data. They should also have one owner and no need to scale apart. Keep a module boundary when you do. Keep different trust boundaries and the critical path separate, whatever the bill says. *(Strategy questions in [Interview bank · Principal and architect](#dp-interview-principal).)*

5. **"What are the limits of Dapr on Azure Container Apps?"**
   It is managed. Azure upgrades the Dapr runtime and you cannot fix a version, so you need contract tests and you must read release notes. Only GA Tier 1 and Tier 2 components are supported. You set it up with Container Apps' own component format, and some Dapr features or settings may not be offered. In return you run no control plane at all.

## Key takeaways

- **Sidecar, ambassador and consolidation are placement decisions**: where an ability runs, compared with the code that needs it.
- A **sidecar** is a library in its own process. It is worth it for **abilities that are the same everywhere and hold no business rules, across many languages**. With one language, a library usually wins.
- Sidecars cost **resources on every replica** and add **local steps**. On Container Apps the runtime is **managed, with no version you can fix**, and with a list of supported components.
- An **ambassador** owns **how** to talk to one remote system: protocol, sessions, errors, retries, circuit breaking. It never owns **what** the talk means. That is the ACL's job.
- An ambassador per replica **multiplies** sessions and connections. Write the budget down, fix replica counts, and check it in CI and policy.
- **Compute Resource Consolidation** starts with deleting dead workloads and turning idle loops into jobs. Pack together only workloads that can fail together, scale together and share permissions.
- Merging services back into **modules** is a fair design move, not a defeat.
- Keep the **critical path** on its own capacity. Shared kitchens are for food brands that can survive each other's fires.

## Check your knowledge

**1. All your services use one language. Do you need a sidecar for shared behaviour?**

<details><summary>Show answer</summary>

Usually not. A library usually wins with one language. A sidecar pays off when many languages need the same ability.

</details>

**2. What happens to connections when each replica has its own ambassador?**

<details><summary>Show answer</summary>

They multiply. Write down the budget, fix the replica counts, and check it in CI and policy.

</details>

**3. What is the first step in compute consolidation?**

<details><summary>Show answer</summary>

Delete dead workloads and turn idle loops into jobs. Only then think about packing workloads together.

</details>

## Next steps

- [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience)
- [API gateway, BFF, aggregation and offloading](#dp-gateway-bff)

## Sources

- Microsoft Azure Architecture Center, Cloud Design Patterns: [Sidecar](https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar), [Ambassador](https://learn.microsoft.com/en-us/azure/architecture/patterns/ambassador), [Compute Resource Consolidation](https://learn.microsoft.com/en-us/azure/architecture/patterns/compute-resource-consolidation), and the [catalogue](https://learn.microsoft.com/en-us/azure/architecture/patterns/).
- Brendan Burns and David Oppenheimer, "Design Patterns for Container-based Distributed Systems" (USENIX HotCloud, 2016), and Brendan Burns, *Designing Distributed Systems* (sidecar, ambassador and adapter patterns).
- Dapr documentation ([docs.dapr.io](https://docs.dapr.io/)): service invocation and mTLS, pub/sub, state management and concurrency, secrets, resiliency, the .NET SDK.
- Microsoft Learn: Dapr on Azure Container Apps (components, supported Tier 1 and Tier 2 components, managed versions). Also Container Apps jobs, workload profiles, multiple containers in an app, scale rules and resiliency: [learn.microsoft.com/azure/container-apps](https://learn.microsoft.com/en-us/azure/container-apps/).
- KEDA documentation ([keda.sh](https://keda.sh/)): the Azure Service Bus scaler.
- Polly documentation ([pollydocs.org](https://www.pollydocs.org/)): resilience pipelines, retry, circuit breaker, timeout and rate limiter strategies.
- Microsoft Learn: ASP.NET Core rate-limiting middleware; Azure Service Bus .NET client; keyed services in .NET dependency injection.
- Kubernetes documentation: sidecar containers ([kubernetes.io](https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/)); Istio documentation: ambient mode ([istio.io](https://istio.io/latest/docs/ambient/)).
- Michael Nygard, *Release It!*, 2nd edition (integration points, bulkheads, circuit breakers).
- Chris Richardson, *Microservices Patterns* and [microservices.io](https://microservices.io/) (sidecar and service mesh patterns).
- Eric Evans, *Domain-Driven Design* (anti-corruption layer, the counterpart to the ambassador).
