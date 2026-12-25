---
title: Ch 6 · The Azure SDK, passwordless identity and configuration
track: .NET & Azure
date: 2026-12-12
summary: A leftover service principal (an app identity with a secret) won DefaultAzureCredential's chain at ParcelPath. Every new tracking-api replica then took 40 seconds longer to start. In a test service, the chain signed in as a developer. This page shows how ParcelPath fixed both. Topics: the Azure SDK for .NET design (Azure.Core clients, options, the HTTP pipeline, retries and diagnostics); client lifetimes and thread safety; the Azure.Identity credential families; DefaultAzureCredential's chain with fail-fast and resilient modes; AZURE_TOKEN_CREDENTIALS; ManagedIdentityCredential with a client ID and ChainedTokenCredential; Microsoft.Extensions.Azure registration; the Key Vault configuration provider and reload; Azure App Configuration with sentinel refresh, Key Vault references and feature flags; passwordless Azure SQL, Service Bus and Storage; and identity for local development.
---

"One line to connect any service." No password, no long setup, and it works the first time. When something sounds that good, it's fair to ask what happens behind the line. After this chapter, you can connect a .NET service to Azure without a stored password. You can also say exactly which identity it uses, and start new replicas fast.

## Learning objectives

After reading this page, you'll be able to:

- Explain how Azure SDK clients, the pipeline and tokens work
- Choose the right credential for a laptop and for production
- Fix slow start-up caused by the credential chain or configuration
- Choose what goes in App Configuration and what goes in Key Vault

## In short

The **Azure SDK for .NET** is a family of client libraries (`Azure.Storage.Blobs`, `Azure.Messaging.ServiceBus`, `Azure.Security.KeyVault.Secrets` and many more). They are all built on one shared core, **Azure.Core**. Learn the core once, and every client behaves the same way:

1. **Clients are thread-safe and cannot change after they are built.** Build each one once and share it as a singleton. Microsoft says clearly: there is no reason to build several clients with the same constructor arguments.
2. **Every call goes through a pipeline of policies** (small steps in a fixed order): telemetry headers, retries, authentication, logging and tracing, then the HTTP transport. Retries are on by default: **3 retries, exponential, starting at 0.8 s, capped at 1 minute, with a 100 s network timeout**.
3. **Authentication uses a `TokenCredential`.** A token is a short-lived signed pass. The client asks the credential for a token, saves it and renews it before it expires. Reuse one credential object for the whole process.

**Azure.Identity** provides the credentials. `DefaultAzureCredential` is a ready-made **chain**. It tries environment variables, workload identity, managed identity and then developer tools, until one works.

It is very good on a laptop. For production, Microsoft's current advice is to **replace it with a credential that always behaves the same way**. Normally that is `ManagedIdentityCredential` with the **client ID** of the user-assigned identity.

If you must keep `DefaultAzureCredential`, set **`AZURE_TOKEN_CREDENTIALS`** to `prod` or to a single credential name, such as `ManagedIdentityCredential`.

**Configuration** (settings) comes in layers. `appsettings.json` holds default values. **Azure App Configuration** holds shared settings that can refresh, and **feature flags** (on/off switches).

**Key Vault** holds the few real secrets that are left. In a passwordless system, Azure SQL, Service Bus and Storage need no secret at all. The managed identity's token is the proof of identity.

ParcelPath's rules after this chapter:

- **One credential object per process**, chosen once at start-up: `ManagedIdentityCredential` in every Azure environment, and a short developer chain on laptops.
- **Every Azure client registered once** through `Microsoft.Extensions.Azure`, with retry and logging defaults in one settings section.
- **No connection string holds a password.**
- **App Configuration with a sentinel key** (one key that signals "reload") for refresh, and Key Vault references for secrets. New replicas must start within 4 seconds, tested in the pipeline.

The ideas behind managed identity, tokens and Key Vault belong to the security track. This chapter gives a sentence or two and links there. It focuses on what a .NET engineer writes and sets up.

## Words you need

| Word | Simple meaning |
|---|---|
| SDK | Ready-made libraries for calling a service |
| Credential | An object that proves who your app is |
| Token | A short-lived signed pass to use a service |
| Microsoft Entra ID | Azure's sign-in service (identity provider) |
| Managed identity | An identity that Azure manages, with no password for you |
| Service principal | An app's identity in Entra ID, here with a secret |
| Client ID | The ID that says which identity you mean |
| Credential chain | Several sign-in methods tried one after another |
| Environment variable | A named setting given to a running process |
| Replica | One running copy of the app |
| Key Vault | Azure's safe store for secrets |
| Passwordless | Signing in with identity, not a stored password |
| Retry and timeout | Try again, and the longest time you wait |
| Cache | A saved copy, so you need not ask again |

## The 40-second start-up

Nothing breaks in this story. No red light, no error message. That's why nobody asked a question on the first day.

### Wednesday 2 December: "one line to connect any service"

You had been at ParcelPath for a day when **Neha**'s pull request was merged. Neha was in her first year and had taken a job nobody else wanted. Forty services each had their own copy of the same Azure connection code, written over five years in five styles.

"If I ask how a service signs in, I get five answers," Neha said to Manoj. Some used connection strings with keys. Some built a new `BlobServiceClient` on every request. Some used managed identity directly and some did not.

Her fix went into **`ParcelPath.Common`**, the shared library that every service already used, as one extension method:

```csharp
builder.AddParcelPathAzure();   // the whole of the old wiring, in one line
```

Inside, it did four things, each the way the quickstart guides show:

1. `builder.Configuration.AddAzureAppConfiguration(o => o.Connect(endpoint, new DefaultAzureCredential()))`.
2. `builder.Configuration.AddAzureKeyVault(vaultUri, new DefaultAzureCredential())`.
3. `builder.Services.AddAzureClients(c => c.UseCredential(new DefaultAzureCredential()))`.
4. It rewrote SQL connection strings to `Authentication=Active Directory Default`.

It worked on every laptop and in the test environment. **Manoj**'s platform team liked it, because it removed keys from 14 services in one week. The review approved it and nobody asked a question, because it looked exactly like the documentation. By Thursday morning, 23 services used it, including `tracking-api` and `carrier-gateway`.

### Thursday 3 December, 14:10: the scale-out rehearsal

Peak week starts on Tuesday 15 December. ParcelPath expects up to **9 million tracking lookups an hour** (illustrative). **Kavita**, who owns the tracking API, ran a practice scale-out with production settings on Thursday afternoon.

It was a load test that raised traffic fast enough to push `tracking-api` from 12 replicas to its maximum of 30 on Azure Container Apps.

The app in each new replica took about **44 seconds** to start and begin listening. The week before, the same service had started in under 4. During those forty seconds, the old replicas carried the load alone.

The p99 for tracking lookups went from about 180 ms to 2.4 s, far past the 300 ms target. The scaling rule saw many requests at once and asked for even more replicas. They were also slow to become ready.

At 14:16 Kavita turned her screen towards you. The replica count said 30, but the ready column said 12, then 13, then 14. Each new replica took its time. "They're running," she said, "they're just not listening. What are they *doing* for forty seconds?"

### 16:30: what the logs said

**Sanjay**, ParcelPath's security engineer, turned on the Azure SDK's identity logging in staging and ran the practice again. "I expect one line, and it says managed identity," he said. The `Azure-Identity` event source said something else:

```text
EnvironmentCredential.GetToken invoked
EnvironmentCredential.GetToken succeeded
DefaultAzureCredential credential selected:
  Azure.Identity.EnvironmentCredential
```

`EnvironmentCredential` is the **first** step in `DefaultAzureCredential`'s chain. It works whenever `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` are set, and on `tracking-api` they were. They belonged to `sp-tracking-legacy`, a service principal created in 2024 when the tracking API moved off App Service.

That move had changed the code to an explicit `ManagedIdentityCredential`, but nobody removed the three variables from the Container App. For two years, they did nothing. The secret was still valid until 2027.

The service principal still had App Configuration Data Reader, Key Vault Secrets User and a SQL user from the old days. So when the shared package changed `tracking-api` to `DefaultAzureCredential`, the chain found the old service principal first. **Everything worked, as the wrong identity.**

Then why was it slow? Because the two credentials get tokens in completely different ways:

- A **managed identity** token comes from the platform's own local identity address. The request never leaves the machine.
- A **client-secret** token comes from Microsoft Entra ID's public token address, over the internet. At ParcelPath that means going out through the firewall of the central network (hub).

During the scale-out, 18 new replicas started at once. Each built **four separate credential objects** (App Configuration, Key Vault, the Azure clients, and SqlClient's own chain). Each object has its own empty token cache, so each found the sign-in server and asked for a token by itself.

That burst of new outgoing connections hit a firewall whose outgoing ports were already busy with carrier API traffic.

Connection attempts stuck. The credential's pipeline timed them out and retried them after longer and longer waits. The App Configuration provider, which retries its first load for up to **100 seconds** by default, just waited.

Nothing failed. It was only slow, on every new replica. (Running out of outgoing ports is covered in [Outbound connectivity, NAT Gateway and SNAT exhaustion](#sa-m03/h-outbound-connectivity-nat-gateway-and-snat-exhaustion-q135-q142).)

```mermaid
flowchart LR
  subgraph rep["New tracking-api replica, start-up"]
    A["Build configuration"] --> B["App Configuration provider<br/>new DefaultAzureCredential"]
    B --> C["Key Vault provider<br/>new DefaultAzureCredential"]
    C --> D["AddAzureClients<br/>new DefaultAzureCredential"]
    D --> E["EF Core first query<br/>Active Directory Default"]
    E --> F["Readiness probe passes"]
  end
  ENV["Leftover env vars<br/>sp-tracking-legacy"] -.->|"wins the chain<br/>four times"| B
  B -.->|"client-secret token<br/>over the internet"| FW["Azure Firewall"]
  C -.-> FW
  D -.-> FW
  E -.-> FW
  FW --> ENTRA["Microsoft Entra ID"]
  MI["Managed identity endpoint<br/>on the host, never asked"]
```

*Four separate chains, each with an empty cache, each choosing the old service principal, each going out through the firewall.*

You and Kavita divided the 40 extra seconds roughly like this (illustrative, from the replayed logs):

```mermaid
pie title Extra start-up time per new replica, illustrative
  "Entra token requests stalled at egress and retried" : 26
  "Key Vault provider reading 230 secrets" : 8
  "App Configuration start-up retries" : 4
  "SqlClient Active Directory Default, its own chain" : 2
```

*No single step was slow enough to notice. Together they cost forty seconds on every new replica.*

The Key Vault line needs a note. The provider loads **every** secret in the vault. There were 230 (illustrative). `tracking-api` never read most of them, because over the years the vault had become a store for settings.

> **Why app settings, and not Key Vault, for plain values?** Key Vault is right for a carrier's API key: it has versions, own rights and a log of each read. But one vault allows 4,000 reads of secrets in 10 seconds. Here, 18 new replicas × 230 values are 4,140 reads. A page size or a URL doesn't need that protection. **I'd change when** the value would help an attacker. [Duel in detail](#why-identity/h-key-vault-or-app-settings)

### Friday 4 December, 09:40: the identity that wasn't a service

On Friday morning, Sanjay brought a second finding to your desk. Before peak, he was checking Microsoft Entra sign-in logs for the test environment for anything odd. One user account, of a developer on the carrier integrations team, signed in through the Azure CLI's application about once an hour.

It came from one IP address, day and night. "This person never sleeps," said Sanjay. "And they're on leave."

The IP belonged to `vm-contract-test-01`, the long-lived test virtual machine (VM) where **Deepak**'s team runs `carrier-gateway` against carrier test systems. It has to be a VM because one carrier's test system only accepts traffic from a listed fixed IP.

It took an hour to rebuild the chain of events:

1. Months earlier, the developer had investigated a test problem on the VM and run `az login`. The CLI saved its refresh token (used to get new tokens) on disk.
2. In November, a script rebuilt the VM from a new image and did not turn its system-assigned managed identity back on.
3. On Thursday, `carrier-gateway` started using the new `ParcelPath.Common` setup. `DefaultAzureCredential` found no environment variables, no workload identity and no managed identity on the VM. So it moved on, found the Azure CLI login and used it.

Everything worked and tests passed. And `carrier-gateway` in the test environment was now acting as a person. That person had wide roles in the test subscription.

Because of an old support rota, they also had **Storage Blob Data Reader on the production `label-print` storage account**. Test code could read production shipping labels, with names and addresses on them. The audit log would blame a developer who was not even at work.

```mermaid
timeline
  title Week one, the credential chain
  section Wednesday 2 December
    Shared wiring merged : DefaultAzureCredential in four places in ParcelPath.Common
  section Thursday 3 December
    Morning : 23 services adopt it, carrier-gateway in test picks up an old az login
    14.10 : scale-out rehearsal, new replicas ready in 44 s instead of under 4 s
    16.30 : identity logging shows EnvironmentCredential selected, a leftover service principal
  section Friday 4 December
    09.40 : sign-in logs show a developer account used by a test VM
    11.00 : roles removed, sp-tracking-legacy disabled, VM identity restored
    15.00 : review with Vikram, rules agreed
```

*Two symptoms, one cause: the code did not say who it was, so the environment decided.*

### What the review found

On Friday afternoon you ran a blameless review (it looks for system causes, not guilty people) with **Vikram**, the CTO. Neha, Manoj, Sanjay, Kavita and Deepak joined. Neha expected to be blamed.

She was not, and you said so at the start. Her change did exactly what the official quickstarts do. It removed keys from 14 services.

Nothing in ParcelPath's process asked "which identity will this use in production?" The leftover variables were two years older than her change. The system allowed it, so the system needed to change.

What the team found:

1. **The environment chose the credential, not the code.** In production, leftover variables chose a service principal with a secret. In test, a missing identity chose a person. Microsoft's own advice says to replace `DefaultAzureCredential` with a fixed, predictable credential once an app is deployed.
2. **Each replica had four credential objects, four caches and four token requests.** Every user of a credential created its own.
3. **Start-up had no time limit.** Nobody measured time until ready. The App Configuration provider's long retry turned a problem into silent slowness.
4. **The old identity settings were not really dead.** Nobody was responsible for removing `sp-tracking-legacy` after the 2024 move, and its secret still worked.
5. **Key Vault was used as a settings store.** 230 secrets were loaded at start-up, and most were not secrets at all.
6. **People had permanent access to production data**, and **test environments drifted** (slowly became different). A rebuilt VM silently lost its identity. This is the same failure as [a recreated scale set losing its managed identity](#sa-m18/h-q898-recreated-scale-set-loses-its-managed-identity).

The target you agreed with Vikram, to be done before Tuesday 15 December:

- **Explicit identity**: every deployed service uses `ManagedIdentityCredential` with its user-assigned client ID. Developer credentials exist only when `ASPNETCORE_ENVIRONMENT` is `Development`.
- **One credential, one registration**: `ParcelPath.Common` builds one credential and gives the same object to everyone who needs it.
- **A start-up time limit**: new replicas are ready in **under 4 seconds**, measured in the pipeline.
- **No service principal secrets on any Azure-hosted service**: delete `sp-tracking-legacy`, and add a policy check that fails a deployment that carries `AZURE_CLIENT_SECRET`.
- **Settings in App Configuration, secrets in Key Vault**, with only the secrets that remain after going passwordless.
- **Guard rails**: an architecture test that fails the build if `DefaultAzureCredential` appears outside development code, and a policy check on the identities of test VMs.

Neha asked to own the fix to her own change. That was the right choice, and the rest of this chapter is what she built.

## How it works under the hood

Two questions lead through this part. Who does the service say it is? And what does it wait for before it's ready?

> [!IMPORTANT]
> Build one credential per process and one client per target. Share them as singletons.

### The Azure SDK for .NET in one picture

**In plain English:** every modern Azure library for .NET is a thin layer on one shared engine. Learn how the engine builds requests, retries, signs in and logs, and you understand every client at once.

**The everyday comparison:** think of Azure.Core as a post service that every Azure client library shares. Each library is a different counter (Blob, Service Bus, Key Vault). Behind the counters there is one sorting office with the same rules: stamp it, retry if it comes back, show your ID, log it, trace it, send it.

Where this comparison fails: one sorting office does not mean one destination. Each Azure service still has its own limits, throttling (slowing you down) and error codes. The shared rules only make the *calls* look alike.

The parts that every library shares:

| Part | What it is | Why you care |
|---|---|---|
| **Client** | `BlobServiceClient`, `SecretClient`, `ServiceBusClient` | Thread-safe and immutable. One per set of constructor arguments, shared. |
| **Options** | A subclass of `ClientOptions`, such as `BlobClientOptions` | Retry, diagnostics, transport and service API version. Captured when the client is built. |
| **Pipeline** | An ordered list of `HttpPipelinePolicy` objects | Retries, authentication, logging and tracing happen here. You can add your own policies. |
| **Credential** | A `TokenCredential` from Azure.Identity | Provides bearer tokens; the pipeline saves and renews them. |
| **`Response<T>`** | The result plus the raw response | `GetRawResponse()` gives status, headers and the request ID. |
| **`RequestFailedException`** | Thrown for service errors | Carries `Status` and `ErrorCode`, which is what you branch on. |
| **Pageable and LRO types** | `AsyncPageable<T>` and `Operation<T>` | Paging and long-running operations (LRO) look the same in every library. |

The libraries that use AMQP (a messaging protocol), **Service Bus and Event Hubs**, follow the same design rules but do not use the HTTP pipeline. They keep a long-lived AMQP connection and have their own retry settings (`ServiceBusRetryOptions`, with a `TryTimeout` per attempt).

For example, a shorter `NetworkTimeout` for all clients changes Blob and Key Vault, but not the Service Bus sender. Check the current docs for which settings each library respects.

> **Boundary check:** the shared design covers the **data-plane** libraries, which work with the data itself (`Azure.Storage.*`, `Azure.Messaging.*`, `Azure.Security.KeyVault.*`). The management libraries (`Azure.ResourceManager.*`) use the same Azure.Core engine but talk to Azure Resource Manager, with different roles. Being Contributor on a storage account does not let you read a blob.

**Edge cases and exceptions:**

- **Old `Microsoft.Azure.*` packages do not follow these rules.** They are older than Azure.Core and have their own retry and sign-in methods. Several are retired. If `dotnet list package` shows them, plan to move off them before you tune anything.
- **`ErrorCode` is not always set.** Some responses carry only a status. Check `Status` first and `ErrorCode` second.

### Client lifetimes and thread safety

**In plain English:** build each Azure client once and share it. Building one per request repeats costly setup, and worse, repeats sign-ins.

**The everyday comparison:** a restaurant does not install a new oven for every order. It installs one, keeps it hot and lets every cook use it. Building a client per request is like installing an oven per order, and asking the gas company for a new connection each time.

"A new client each time feels cleaner. Nothing is shared," says Neha. Here, sharing is the clean way: a client object is cheap to call and fairly costly to build. Building it creates the pipeline, reads the options and, for AMQP clients, later opens a connection. All Azure SDK HTTP clients share one internal `HttpClient` by default.

So you do not run out of sockets from them, as you do with a `new HttpClient()` per request. You do get:

- **Repeated token requests** if each new client also gets a new credential. A busy app that does not reuse credentials can be throttled by Microsoft Entra ID with HTTP 429. Microsoft warns that this can lead to outages. [Q854](#sa-m18/h-q854-new-confidential-client-per-call-throttles-token-requests) is the same failure with MSAL (another Microsoft sign-in library).
- **Repeated AMQP connections** for `ServiceBusClient`. Each one is a real connection to the namespace, with a handshake (setup talk) and a link for each sender or receiver.
- **Wasted memory work** on every request.

ParcelPath's rules:

1. **Clients are singletons.** `BlobServiceClient`, `SecretClient` and `ServiceBusClient`: one of each per target, registered in DI.
2. **Sub-clients are cheap.** `GetBlobContainerClient(...)` and `GetBlobClient(...)` only build a URL on the shared pipeline. You can create them per call if that reads better.
3. **Senders and receivers live long.** Create a `ServiceBusSender` for a queue once and reuse it. `Microsoft.Extensions.Azure` can register them as named clients.
4. **The container disposes of them.** `ServiceBusClient` is `IAsyncDisposable`. The DI container disposes of it at shutdown, which closes the connection cleanly.
5. **Models are not thread-safe.** Clients are. The `BlobItem` or `ServiceBusMessage` you got back is not. Do not share objects that can change between threads.

> **Watch out!** A singleton client captures its options and credential when it is built. If you change retry settings and expect them to apply without a restart, they will not. That is usually what you want: a client's behaviour should not change while it runs.

#### Worked example: a client per request at peak

Suppose an older service built `new BlobServiceClient(uri, new DefaultAzureCredential())` inside each request, at 2,500 requests a second across its replicas (illustrative). Every request brings an empty token cache. So every request asks Entra ID for a token: 2,500 token requests a second for the same identity and scope (the service the token is for).

That is exactly the pattern Entra ID throttles. Make the client and the credential singletons, and the same load needs one token per scope per replica, renewed in the background before it expires.

> **Boundary check:** "one client" means one per set of constructor arguments. A service that uses a different storage account for each retailer needs one client per account. It must also limit that cache, or a long list of small retailers becomes a slow memory leak.

**Edge cases and exceptions:**

- **Someone disposes of a shared client.** A `using var client = ...` around a `ServiceBusClient` that DI gave you closes the shared connection. Every later call then fails with `ObjectDisposedException`. Never dispose of what the container owns.
- **Processors live long too.** A `ServiceBusProcessor` started per request is a new receiver link every time. Start processors once, in a hosted service.

### The pipeline: policies, retries and timeouts

**In plain English:** every call goes down an ordered line of small steps (add headers, maybe retry, attach a token, log, send). The response travels back up the same line.

**The everyday comparison:** airport baggage handling. Your bag goes through tagging, screening and sorting before it reaches the plane. If loading fails, it goes back through screening, not only the last belt. That is why retries run authentication again: each attempt gets a valid token.

Every HTTP call goes through the pipeline. You can add your own policy **per call** (once per whole operation) or **per retry** (once per attempt).

```mermaid
flowchart LR
  APP["Your code<br/>GetBlobAsync"] --> PC["Per-call policies<br/>telemetry, request ID,<br/>your PerCall policy"]
  PC --> RT["Retry policy<br/>3 retries, exponential,<br/>0.8 s base, 1 min cap"]
  RT --> PR["Per-retry policies<br/>your PerRetry policy"]
  PR --> AUTH["Bearer token policy<br/>cached token, proactive refresh"]
  AUTH --> LOG["Logging and<br/>distributed tracing"]
  LOG --> TR["HTTP transport<br/>shared HttpClient,<br/>100 s network timeout"]
  TR --> SVC["Storage Account"]
```

*A request goes down the list, and the response comes back up. Retries run everything after the retry policy again, including authentication.*

The default values in `RetryOptions`, from the Azure.Core source code:

| Property | Default | Meaning |
|---|---|---|
| `MaxRetries` | 3 | Attempts after the first one |
| `Delay` | 0.8 s | Base delay, doubled each time in exponential mode, with jitter |
| `MaxDelay` | 1 minute | Upper limit on the wait when the service sends no `Retry-After` |
| `Mode` | `Exponential` | Or `Fixed` |
| `NetworkTimeout` | 100 s | Per network operation, per attempt |

"100 seconds?" Kavita reads the last row again. "My page has 300 milliseconds." Two things make these defaults dangerous on a busy path:

1. **The 100 s network timeout is per attempt.** With three retries, one stuck blob read can take minutes. On the tracking API, whose p99 target is 300 ms, a call to Storage must fail in about a second. Then the caller can use a fallback.
2. **Retries multiply.** If your own code wraps the SDK call in a Polly retry, and the SDK retries three times inside it, count the attempts. One call becomes up to 16. The general maths is in [Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter). The .NET side of resilience pipelines is in [Chapter 5](#net-http-resilience).

ParcelPath's rule: **the SDK owns retries for SDK calls.** Set `MaxRetries`, `Delay` and `NetworkTimeout` for each client in settings. Put one overall timeout around the operation with a `CancellationToken`. Do not add a second retry layer around an SDK client.

#### Worked example: the worst case for one blob read

With the defaults, a stuck blob read gets four attempts of up to 100 s each, plus waits of roughly 0.8, 1.6 and 3.2 s. So the SDK gives up after about **6 minutes and 45 seconds**.

ParcelPath's settings for the labels client are `MaxRetries = 2` and `NetworkTimeout = 2 s`. With these, the same failure takes about 3 x 2 s plus 0.8 and 1.6 s of waiting. That is roughly **8.4 seconds**.

The request's own `CancellationToken` cuts it even shorter. The defaults are not wrong. They suit a batch job, not a 300 ms tracking lookup.

> **Boundary check:** the SDK retries **temporary** failures (timeouts, throttling, server errors). It cannot know if your write already happened. A retried `SendMessageAsync` can deliver a message twice. That is why `LabelService` sets `MessageId` for duplicate detection, and why consumers are safe to run twice (idempotent).

**Edge cases and exceptions:**

- **`NetworkTimeout` is per network operation, not per download.** Each read of a streamed response gets its own timeout. So a slow 50 MB download can take far longer than 2 s and never time out. Limit large downloads with a `CancellationToken`.
- **A long `Retry-After`** from a throttled service is obeyed, even if it is longer than your caller can wait. Your cancellation token decides, so pass it.

> **Aha!** The SDK obeys `Retry-After` from the service. Key Vault, Storage and App Configuration send it when they throttle you. That is why the SDK's retry is usually better than your own: it knows when the service has asked it to wait.

### Diagnostics: logs, traces and the request ID

**In plain English:** the SDK can tell you exactly what it sent, what came back and how long it took. But you must turn on logging and decide what is safe to record.

**The everyday comparison:** the `x-ms-request-id` header is a parcel tracking number. Give it to Azure support, and they can find your request in their systems. Without it, "it went missing on Tuesday afternoon" gets you nowhere. ParcelPath, of all companies, should know that.

The SDK writes logs to `EventSource`s (.NET's built-in event channels) with names like `Azure-Core`, `Azure-Identity` and `Azure-Messaging-ServiceBus`. There are two ways to see them:

- **In ASP.NET Core**, `AddAzureClients` registers `AzureEventSourceLogForwarder`, which sends those events to `ILogger`. You set the level with the normal `Logging:LogLevel` keys. SDK `Verbose` becomes `Debug`, and `Informational` becomes `Information`.
- **Anywhere else**, create an `AzureEventSourceListener`, for example `AzureEventSourceListener.CreateConsoleLogger()`, and keep it alive for as long as you want logs.

`DiagnosticsOptions` on every client controls what is logged:

- **`IsLoggingContentEnabled`** is off by default, so only the URI and headers are logged. Turn it on only while debugging, never in production, because bodies contain data.
- **`LoggedHeaderNames` and `LoggedQueryParameters`** are allow-lists (only listed items are shown). Everything else appears as `REDACTED` (hidden). Add `x-ms-request-id` and `x-ms-client-request-id`, so support cases can be traced. Adding `"*"` turns hiding off, and that is how SAS signatures (temporary access keys) end up in logs.

For **tracing**, the SDK creates `Activity` spans (timed steps) through `ActivitySource`s named `Azure.*`. Add `.AddSource("Azure.*")` to your OpenTelemetry tracer. Most libraries released since late 2023 create spans by default.

The **messaging libraries still need the experimental switch** `Azure.Experimental.EnableActivitySource` (or the `AZURE_EXPERIMENTAL_ENABLE_ACTIVITY_SOURCE` environment variable). Check the current docs before you rely on either. The OpenTelemetry pipeline, sampling and the Azure Monitor distros are taught in [OpenTelemetry end to end](#sre-otel).

> **Try this yourself:** in a small console app, create a `SecretClient` with `new AzureCliCredential()`. Add `using var listener = AzureEventSourceListener.CreateConsoleLogger(EventLevel.Verbose);` and call `GetSecretAsync` for a secret that does not exist. Read the output from top to bottom: request, 401 challenge, getting a token, retry with the token, 404. You have just watched the whole pipeline.

> **Boundary check:** SDK logs tell you what the client did, not why your request was slow from start to end. For that you need traces that join the SDK's spans with your own. For the messaging libraries, that still means the experimental switch.

**Edge cases and exceptions:**

- **`Azure.Core` at `Information` logs every request.** At 9 million lookups an hour, that is a flood of lines and a large bill for stored logs. Keep it at `Warning` in production, and raise it on one replica when you investigate.
- **There are two request IDs.** Your client creates `x-ms-client-request-id`. The service creates `x-ms-request-id`. Support needs the service's ID, so make sure it is in `LoggedHeaderNames`.

### TokenCredential and the token cache

**In plain English:** a credential's only job is to hand out short-lived access tokens for a named service. It also avoids asking Entra ID again while the last token is still good.

**The everyday comparison:** a festival wristband. You queue once at the gate, then show the band at every stage until it expires. A sensible visitor changes it at the help tent before it runs out, not at the gate at midnight.

Where this comparison fails: one wristband opens every stage, but a token is for one *audience* (service). The Storage token will not open Key Vault.

Every credential in Azure.Identity is based on `TokenCredential`, which has one job. `GetTokenAsync(TokenRequestContext, CancellationToken)` returns an `AccessToken` for the requested scope, such as `https://storage.azure.com/.default`. The token has an `ExpiresOn` and a `RefreshOn`.

What happens in a real call:

1. The first time, the client's **bearer token policy** asks the credential for a token.
2. The policy **saves** the token. Once `RefreshOn` passes, it renews it in the background, before it expires. Requests keep using the old token while the renewal runs.
3. The credential has a second cache of its own, managed by MSAL for most credential types. **Reusing the same credential object** across clients means one token per scope per process, not one per client.

If you call `GetTokenAsync` yourself (for SqlClient's callback, say), you take on part of that job. The same applies to an HTTP API with no Azure SDK client. Either call `GetTokenAsync` each time you need a token and let the credential's cache answer, or watch `RefreshOn` and renew early.

For example, a token that you save in a field at start-up works all morning, and then every call fails at the same moment. Also never keep a token behind a `Lazy` that blocks request threads. That is exactly the stall in [Q402](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

> **Boundary check:** saving tokens makes them cheap. It also makes removing access slow. Removing a role does not cancel tokens already issued. Until they expire, the old rights still work. In an incident, isolate the service as well as removing the role.

**Edge cases and exceptions:**

- **Each scope has its own token.** `tracking-api` needs tokens for App Configuration, Key Vault, SQL, Service Bus and Storage. That is five token requests at start-up, even with one credential. That is why the time limit for the first token matters.
- **A credential per service** (one for SQL, one for Storage) also works, but each has its own cache and its own retries. One object is simpler and cheaper.

> 🔗 **Deep dive:** what is inside a token (audience, issuer, `oid`, expiry and signature) and how a service checks it are in [Tokens under the hood](#sec-tokens). A managed identity in effect uses the client credentials flow, described in [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user).

### Azure.Identity: the credential families

**In plain English:** Azure.Identity has one credential type for each way of proving who you are. You can be an Azure resource, an app with a secret, or a person using a tool. You can also use a chain of these.

**The everyday comparison:** ID types in a hospital. Staff badges are given out by the building to whoever works there (managed identity). A visiting doctor carries a signed letter that anyone could copy (a client secret).

Your passport proves *you*, the person (developer tools). Only one of these should open the medicine cabinet at 03:00 with no human there. "The badge," says Deepak. "And on my test machine, it was the passport."

Managed identity is an Entra identity that Azure attaches to your compute (the thing running your code). The platform can then give your code tokens without any secret. The idea, system-assigned against user-assigned, and the local token address on App Service and Container Apps are covered in [Managed identities and Key Vault](#sec-managed-identity).

Here is the .NET view of the credential types you will meet:

| Family | Credentials | Use at ParcelPath |
|---|---|---|
| **Deployed service** | `ManagedIdentityCredential`, `WorkloadIdentityCredential` | Every Azure-hosted service. Workload identity only if a service moves to AKS. |
| **Application secret or certificate** | `ClientSecretCredential`, `ClientCertificateCredential`, `ClientAssertionCredential`, `EnvironmentCredential` | Only outside Azure where federation (trust between sign-in systems) is impossible. Choose a certificate, ideally held in hardware, over a secret. |
| **Developer tools** | `VisualStudioCredential`, `VisualStudioCodeCredential`, `AzureCliCredential`, `AzurePowerShellCredential`, `AzureDeveloperCliCredential` | Laptops only. They reuse a person's sign-in from that tool. |
| **Interactive** | `InteractiveBrowserCredential`, the broker (WAM on Windows via `Azure.Identity.Broker`), `DeviceCodeCredential` | Desktop tools and scripts, never services. |
| **Composite** | `DefaultAzureCredential`, `ChainedTokenCredential` | A chain you inherit, or one you build. |

Three facts about `ManagedIdentityCredential` matter for .NET code:

- **Name the identity.** If a resource has a user-assigned identity, pass its client ID with `ManagedIdentityId.FromUserAssignedClientId(clientId)`. Newer versions deprecate the older constructors that take a string, in favour of `ManagedIdentityId`. Check your version. Without a client ID, the credential asks for the system-assigned identity. It may not exist, or may be a different identity with different roles.
- **It retries in production mode.** Used directly, it retries up to **five times with exponential backoff starting at 0.8 s** (you can change this through `ManagedIdentityCredentialOptions.Retry`). That is what you want when a new replica's identity address is slow to answer.
- **Role changes are not instant.** Your process and the platform both save tokens, so a new role can take a while to apply. Grant roles in IaC (infrastructure as code) before the app starts. The details are in [Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes).

> **Boundary check:** managed identity only exists where Azure (or Azure Arc) can attach it. A build server in another cloud or a partner's data centre cannot use it. There, use workload identity federation or a certificate, never a long-lived secret.

**Edge cases and exceptions:**

- **System-assigned identities are removed with their resource.** Rebuild the VM and you get a new identity with no roles, or none at all. That is half of what happened to `vm-contract-test-01`. User-assigned identities survive rebuilds. Attach them in the same IaC that builds the VM.
- **With more than one user-assigned identity on a resource** and no client ID in code, the credential cannot tell which you mean. Always give the client ID.

### DefaultAzureCredential, link by link

**In plain English:** `DefaultAzureCredential` tries a fixed list of ways to sign in, in order. It uses the first one that works, and does not tell you which unless you turn on logging.

**The everyday comparison:** `DefaultAzureCredential` is like a hotel receptionist who tries every key on the ring until one opens the door. That helps when you have forgotten which key you have. It is worrying when the door opens and you do not know which key did it.

The current chain for .NET, in order, from Microsoft Learn:

| Order | Credential | On by default? |
|---|---|---|
| 1 | Environment (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and a secret or certificate) | Yes |
| 2 | Workload identity | Yes |
| 3 | Managed identity | Yes |
| 4 | Visual Studio | Yes |
| 5 | Visual Studio Code (needs `Azure.Identity.Broker`) | Yes |
| 6 | Azure CLI | Yes |
| 7 | Azure PowerShell | Yes |
| 8 | Azure Developer CLI | Yes |
| 9 | Interactive browser | No |
| 10 | Broker (needs `Azure.Identity.Broker`) | Yes |

The chain has changed between versions. `VisualStudioCodeCredential` was removed and later added back, `SharedTokenCacheCredential` was removed in 1.15.0, and the broker joined in 1.16.0. So the answer to "what does `DefaultAzureCredential` do?" depends on the package version. That is one more reason not to depend on it in production.

```mermaid
sequenceDiagram
  participant App as tracking-api start-up
  participant DAC as DefaultAzureCredential
  participant Env as EnvironmentCredential
  participant Entra as Microsoft Entra ID
  participant MI as Managed identity endpoint
  App->>DAC: GetToken for App Configuration
  DAC->>Env: tenant, client ID and secret all set
  Env->>Entra: client-secret token request via the firewall
  Entra-->>Env: token for sp-tracking-legacy, after stalls and retries
  Env-->>DAC: token
  DAC-->>App: token, EnvironmentCredential now selected
  Note over DAC,MI: the chain stops at the first success, so the managed identity is never asked
  Note over App,DAC: the Key Vault provider, AddAzureClients and SqlClient each repeat this with their own instance
```

*The old service principal stands before the managed identity in the queue. The chain stops at the first step that works. It worked, slowly and as the wrong identity.*

One detail from the Azure.Identity source code: the chain only moves on when a step says it is **unavailable**. If a step is available but fails, for example because the old secret has expired, `DefaultAzureCredential` stops and throws.

It does not try managed identity. So an old service principal leads to one of three results: the wrong identity (secret still valid), an outage (secret expired) or a slow start (as at ParcelPath). None of them is managed identity.

Learn gives three reasons to avoid the chain in production. **Debugging is hard** (you need logs to see which step failed). **Trying steps takes time**. And **behaviour is hard to predict**. This is because environment variables or a tool sign-in on the machine change which step wins.

Learn's own example is almost exactly ParcelPath's test VM. Managed identity silently stops working, someone has run `az login`, and the app carries on as that person.

> **Mini-challenge:** `vm-contract-test-01` gets its identity back. But the developer's `az login` is still on disk, and `carrier-gateway` still uses unrestricted `DefaultAzureCredential`. On a normal start, which credential wins? And on a start where the identity address is slow to answer its first request?
>
> <details><summary>Answer</summary>
>
> Normally managed identity wins, because it comes before the Azure CLI in the chain. But inside the chain, managed identity works in fail-fast mode (no retries). So if the address is slow or errors on the first try, the chain marks it unavailable and moves on. The Azure CLI sign-in then wins. The service then signs in as the developer, only sometimes, depending on how fast the address answered. That is why the fix was to name the credential *and* sign the CLI out on the VM.
>
> </details>

> **Boundary check:** the chain decides *how* to get a token, never *whether that identity should be used*. Any step that works is accepted, including a person's sign-in on a server.

**Edge cases and exceptions:**

- **A half-set environment.** With only `AZURE_CLIENT_ID` set, `EnvironmentCredential` is unavailable. But `DefaultAzureCredential` also uses `AZURE_CLIENT_ID` as the client ID of the user-assigned managed identity. So an old client ID from an old service principal makes the managed identity step ask for an identity that is not attached, and fail.
- **Developer tools on build agents.** A CI agent where someone ran `az login` to debug has the same problem as the test VM. Sign tools out on shared machines, and keep the chain out of deployed code.

> 🔗 **Deep dive:** the security track also covers this chain. This includes an old `AZURE_CLIENT_SECRET` quietly winning over the managed identity. See [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and [Q30 in the security interview bank](#sec-interview-tier2/h-q30-what-are-the-pitfalls-of-defaultazurecredential-in-production).

### Fail-fast mode and resilient mode

**In plain English:** the same managed identity credential either gives up after one quick try or retries patiently, depending on whether it is part of a chain. Laptops want the first. Servers want the second.

**The everyday comparison:** phoning a busy doctor's surgery. Fail-fast is hanging up after one ring and calling the next number in your contacts. Resilient is calling again a few times with longer gaps, because this is the only number that can really help you.

"So we delete the three old variables, and we're done?" asks Vikram. Sanjay shakes his head. "Then the chain takes the next one that answers." That's the other trouble with the chain, and it depends on patience. `ManagedIdentityCredential` behaves differently depending on how you reach it:

| Mode | How you get it | Behaviour | Built for |
|---|---|---|---|
| **Fail fast** | `DefaultAzureCredential` without `AZURE_TOKEN_CREDENTIALS`, or with it set to anything other than `ManagedIdentityCredential` | No retries. A failure or short timeout on the first try means "unavailable", and the chain moves on | A laptop, where there is no managed identity and you want the chain to reach your CLI sign-in quickly |
| **Resilient** | `ManagedIdentityCredential` directly; a `ChainedTokenCredential` that contains it; or `DefaultAzureCredential` with `AZURE_TOKEN_CREDENTIALS=ManagedIdentityCredential` (Azure.Identity 1.16.0 or later) | Up to five retries, exponential backoff from 0.8 s | Production, where the identity address may be slow for a moment |

So the feature that makes `DefaultAzureCredential` nice on a laptop, a quick managed identity failure, makes a deployed service fragile. A slow first answer on a brand-new replica sends the chain on to the developer tools.

It then fails, or, on a machine where someone signed in to a tool, succeeds as that person. ParcelPath fixed both the old variables and the fail-fast behaviour in one step, by naming the credential.

```mermaid
stateDiagram-v2
  [*] --> FirstRequest
  FirstRequest --> Token: endpoint answers in time
  FirstRequest --> FailFast: slow or error, chain credential
  FirstRequest --> Backoff: slow or error, direct credential
  FailFast --> NextLink
  NextLink --> [*]
  Backoff --> FirstRequest: retry, up to five times
  Backoff --> Failed: retries exhausted
  Token --> [*]
  Failed --> [*]
```

*Same address, same slow first answer. The direct credential waits a moment and succeeds. The chain gives up on managed identity and looks elsewhere.*

#### Worked example: how long "resilient" takes to give up

With the defaults (five retries, exponential from 0.8 s), a truly missing identity address costs about 0.8 + 1.6 + 3.2 + 6.4 + 12.8 s. That is roughly **25 seconds** of waiting before the error, ignoring jitter. It alone breaks a 4-second start-up limit.

ParcelPath reduced it to four retries starting at 0.5 s (about 0.5 + 1 + 2 + 4 = **7.5 seconds**). That is long enough to get past a slow first answer on a new replica. It is short enough that a truly broken identity fails, restarts and shows up on a dashboard.

> **Boundary check:** resilient mode helps with a *slow* identity address, not a *wrong* identity. If the client ID names an identity that is not attached, five patient retries just fail five times.

### Making the choice deterministic

**In plain English:** say in code exactly which identity a deployed service is, so the environment cannot choose for you.

**The everyday comparison:** the receptionist does not try every key on the ring. You hand over the one key with the room number on its label. If it does not open the door, you know at once which key and which door to check.

For a deployed service you have four options, best first:

1. **`ManagedIdentityCredential` directly**, with `ManagedIdentityId.FromUserAssignedClientId(...)`. One credential, one identity, resilient mode, and one clear error when it is wrong. It never reads `AZURE_CLIENT_SECRET`, so old service principal variables cannot take over. This is what Microsoft's best practice page shows, and what ParcelPath chose.
2. **A `ChainedTokenCredential`** that you build yourself, when you truly need a fallback. One example is `WorkloadIdentityCredential` then `ManagedIdentityCredential` during a move from Container Apps to AKS. Order it from most to least used. A chain you wrote is a chain you can read.
3. **`DefaultAzureCredential` limited by `AZURE_TOKEN_CREDENTIALS`.** On `tracking-api`, `ManagedIdentityCredential` here would have removed `EnvironmentCredential` from the chain and made the old variables harmless. Set it to `prod` to drop every developer tool (Azure.Identity 1.14.0 or later). Or set it to one credential name such as `ManagedIdentityCredential` (1.15.0 or later; resilient mode from 1.16.0). Upper and lower case do not matter.

   To make the variable **required**, use the constructor that takes an environment variable name: `new DefaultAzureCredential(DefaultAzureCredential.DefaultEnvironmentVariableName)`. It was added in 1.16.0 (shape only; check the current docs). It fails at start-up if the variable is missing or wrong, and does not quietly walk the whole chain. This option helps when a library you do not control insists on `DefaultAzureCredential`.
4. **`DefaultAzureCredential` with `Exclude...` options.** It works. But once you exclude more than two or three credentials, a `ChainedTokenCredential` says the same thing in less code.

> **Interview tip:** "Is `DefaultAzureCredential` OK in production?" is a favourite question, and "never" is a weak answer. Say that Microsoft advises a fixed, predictable credential once deployed. Explain fail-fast against resilient mode. Offer `AZURE_TOKEN_CREDENTIALS=ManagedIdentityCredential` with the required-variable constructor as the fallback when a library forces the chain on you.

The newest stable Azure.Identity at the time of writing is 1.21.0 (April 2026). It moved the Azure.Identity types into Azure.Core, with type forwards, so old references still work. The changelog calls this non-breaking.

Version 1.18.0 also added an **experimental** way to set up credentials from `IConfiguration` sections. It is interesting, but experimental, so ParcelPath does not use it in services yet. Check NuGet and the changelog before you fix a version.

> **Boundary check:** predictable is not the same as correct. Give the wrong client ID, and you get either a clear start-up failure (good) or a real identity with the wrong roles (bad, and quiet). The service identity record in Template 1 keeps the client ID correct.

**Edge cases and exceptions:**

- **Libraries that build their own chain.** Some packages create `DefaultAzureCredential` inside. `AZURE_TOKEN_CREDENTIALS` affects those too. That is why ParcelPath sets it, even though its own code never uses the chain.
- **Older packages ignore the variable.** A version of Azure.Identity from before the variable existed (1.14.0) does not read it. Fix the package version and check versions pulled in by other packages, or the protection is only for show.

### Registering clients with Microsoft.Extensions.Azure

**In plain English:** `AddAzureClients` is one place in `Program.cs` where you declare every Azure client, the one credential they share and their default settings.

**The everyday comparison:** a hotel help desk. You hand over your room key once. The desk books the taxi, the restaurant and the theatre in your name, with the same house rules. You do not queue at three counters.

`Microsoft.Extensions.Azure` connects the Azure SDK to ASP.NET Core's DI, configuration and logging. `AddAzureClients` does four useful things:

1. **Registers each client as a singleton**, built when first used.
2. **Shares one credential** across every client, through `UseCredential`.
3. **Reads settings from configuration.** `ConfigureDefaults(section)` applies one shared `Retry` and `Diagnostics` block to every client. A section per client sets the address and anything else.
4. **Forwards SDK logs to `ILogger`** through `AzureEventSourceLogForwarder`.

It also supports **named clients** through `IAzureClientFactory<TClient>`. Register one `ServiceBusSender` per queue with `.WithName("label-requests")`, then ask the factory for it by name. That is the clean way to keep long-lived senders without writing your own cache.

```mermaid
flowchart TB
  subgraph boot["Program.cs, once"]
    CRED["One TokenCredential<br/>ManagedIdentityCredential"]
    REG["AddAzureClients"]
    DEF["ConfigureDefaults<br/>AzureDefaults section"]
  end
  subgraph di["DI container, singletons"]
    KV["SecretClient"]
    BLOB["BlobServiceClient"]
    SB["ServiceBusClient"]
    SND["Named ServiceBusSender<br/>per queue"]
  end
  CRED --> REG
  DEF --> REG
  REG --> KV
  REG --> BLOB
  REG --> SB
  SB --> SND
  KV --> V["Key Vault"]
  BLOB --> ST["Storage Account"]
  SND --> Q["Service Bus"]
```

*One credential, one place for defaults, one object of each client.*

> **Watch out!** The configuration providers (App Configuration and Key Vault) run while the settings are being loaded, **before** the DI container exists. So they cannot get the credential from DI. That is why Neha's first package created new credentials for them. The fix is to build the credential first, as a plain object, and give the same object to the providers and to `UseCredential`.

> **Boundary check:** `AddAzureClients` manages clients in the DI container. It cannot reach the configuration providers, a client you create with `new` yourself, or SqlClient's own authentication. You must give those the same credential by hand.

**Edge cases and exceptions:**

- **Creating on first use moves the cost to the first request.** A client is built, and gets its first token, when something first asks for it. Create the busy clients in a warm-up step before the readiness probe passes. If not, the first unlucky request pays.
- **Defaults are shared, but retry types are not.** `ConfigureDefaults` applies the HTTP `Retry` block to HTTP clients. Service Bus has its own retry settings, so set them in its own section (check the current binding names).

### Key Vault as a configuration source

**In plain English:** the Key Vault provider copies secrets from a vault into your app's configuration at start-up. So code reads them like any other setting.

**The everyday comparison:** a safe box at a bank, not a filing cabinet. You keep your house papers and passport in it. You do not put the office phone list there, because every visit means queuing, signing and someone walking with you.

The Key Vault configuration provider (`Azure.Extensions.AspNetCore.Configuration.Secrets`) reads secrets from a vault and adds them to `IConfiguration`. Secret names cannot contain `:`, so it turns `--` into `:`. A secret named `Carriers--RoyalPost--ApiKey` becomes `Carriers:RoyalPost:ApiKey`. Lists use number parts, `--0--`, `--1--`.

What it does, and what it does not do:

- **It loads every secret in the vault** at start-up, unless a custom `KeyVaultSecretManager` filters them with `Load`. Disabled secrets are never included. **Expired secrets are included by default**, so filter on `ExpiresOn` if that matters to you.
- **It does not reload by default.** Secrets are saved for as long as the app runs. Set `AzureKeyVaultConfigurationOptions.ReloadInterval` to check regularly, or call `IConfigurationRoot.Reload()`.
- **Microsoft says use one vault per app per environment.** Prefixes in a shared vault are for versions inside one app. They are not for sharing a vault between apps or environments.

Each reload lists the vault and reads the secrets again. With 40 services, many replicas and a short interval, that counts against Key Vault's limits. ParcelPath's on-sale version of that failure is [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale).

"I changed the carrier's key an hour ago, and the service still sends the old one," says Manoj. That's normal: a reload only helps code that reads configuration again. `IOptionsMonitor<T>` sees the new value. `IOptions<T>` never does. A value copied into a field at start-up stays old. Changing a secret without breaking callers needs two working credentials at once, as in [two alternating credentials](#sa-m19/h-q902-two-alternating-credentials-for-zero-downtime-rotation).

#### Worked example: 230 secrets times 30 replicas

At the practice run, each new replica listed the vault and then read 230 secrets one by one. Eighteen replicas starting together (12 to 30) is over 4,000 secret reads in under a minute, against one vault's request limits (check the current numbers).

`tracking-api` mostly never used those values. After the fix, `kv-tracking-prod` holds three secrets, read as Key Vault references through App Configuration. That is about 54 reads for the same scale-out.

> **Boundary check:** the provider loads at start-up. It is not a live view. Without `ReloadInterval`, a changed secret reaches the app only after a restart. With it, every replica checks the vault regularly. Either way, changing a secret needs a time when both old and new values work.

**Edge cases and exceptions:**

- **Names are limited.** Secret names allow only letters, digits and dashes. So `Carriers:RoyalPost` cannot be a name, which is why the `--` mapping exists. A secret called `Carriers-RoyalPost-ApiKey` (single dashes) becomes one flat key, not a section.
- **Expired does not mean missing.** Expired secrets load by default. If you rely on expiry to retire a value, filter it out in a `KeyVaultSecretManager`.

> 🔗 **Deep dive:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) covers the vault itself. This includes RBAC as the default access method, soft delete, purge protection, near-expiry events and rotation. The retirement of the control-plane API is in [Q904](#sa-m19/h-q904-key-vault-api-retirement-and-the-rbac-default).

### Azure App Configuration: settings, sentinel and refresh

**In plain English:** App Configuration is a central store of settings. Services read it at start-up and check it again from time to time. So you can change a value without deploying again.

**The everyday comparison:** a train station departure board. Suppose staff changed platform, time and destination one line at a time. A passenger looking up in the middle would run for the wrong train. A sentinel is the staff changing the whole board at once, when it is ready.

Azure App Configuration is a managed store of keys and values for settings and feature flags. It has labels (ParcelPath uses one per environment), snapshots and copies in other regions. The overview of the service is in [Azure App Configuration](#azs-observability-devops/h-azure-app-configuration).

The Kubernetes provider is in [Azure App Configuration and the Kubernetes provider](#k8s-secrets-config/h-azure-app-configuration-and-the-kubernetes-provider). In .NET you use the configuration provider, `Microsoft.Extensions.Configuration.AzureAppConfiguration` (8.6.1 at the time of writing):

- **`Connect(endpoint, credential)`** with the **App Configuration Data Reader** role. Don't use the connection string, which contains an access key.
- **`Select(keyFilter, labelFilter)`** loads part of the store. A later `Select` wins when keys overlap. So load the values without a label first and the environment label second.
- **`ConfigureRefresh`** chooses which keys can refresh. Nothing refreshes unless you register something: either **`RegisterAll()`**, which watches every loaded key, or **`Register("Sentinel", refreshAll: true)`**, which watches one key and reloads everything when it changes. The default refresh interval is **30 seconds**.
- **Refresh is pulled by the app, not pushed to it.** In ASP.NET Core, `app.UseAzureAppConfiguration()` adds middleware that calls `TryRefreshAsync` on incoming requests, at most once per interval. A background worker with no HTTP requests must call `TryRefreshAsync` itself. If a refresh fails, the app keeps the last good values.
- **Start-up retries are limited by time.** The first load retries for up to **100 seconds** by default (`ConfigureStartupOptions`, `Timeout`). That is what turned ParcelPath's credential problem into silent slowness and not a quick, visible failure.
- **Key Vault references** are App Configuration keys whose value points to a Key Vault secret. The provider reads them through `ConfigureKeyVault`, using a registered `SecretClient` or `SetCredential`. If the app loads a reference without Key Vault set up, it throws at start-up. `SetSecretRefreshInterval` reads secrets again even when App Configuration has not changed, with a minimum of one minute.
- **Health checks and tracing**: `AddHealthChecks().AddAzureAppConfiguration()` reports unhealthy when the last load or refresh failed. The provider also creates an `ActivitySource` named `Microsoft.Extensions.Configuration.AzureAppConfiguration`.

Why use a sentinel? Say Divya's team changes three related settings for a retailer: the address, the timeout and the batch size. With `RegisterAll`, a replica might refresh after the first change.

It then runs for 30 seconds with a new address and an old timeout. With a sentinel, the operator changes all three and then changes `TrackingApi:Sentinel`. Every replica reloads all three together on its next refresh.

```mermaid
sequenceDiagram
  participant Op as Operator or pipeline
  participant AC as App Configuration
  participant MW as Refresh middleware
  participant Prov as Configuration provider
  participant Mon as IOptionsMonitor
  Op->>AC: update three keys, label prod
  Op->>AC: bump TrackingApi Sentinel
  MW->>Prov: request arrives, interval elapsed, TryRefreshAsync
  Prov->>AC: conditional read of the sentinel
  AC-->>Prov: changed
  Prov->>AC: reload every selected key
  Prov->>Mon: raise change token
  Mon-->>MW: next request sees all three new values together
```

*Change the data, then change the sentinel. Readers never see half a change.*

Two traps:

1. **Change listener leaks.** Code in a scoped service subscribes to `IOptionsMonitor<T>.OnChange` and never removes the subscription. That leaks one listener per request. This is [Q978](#sa-m20/h-q978-config-refresh-leaks-change-token-registrations), and it only shows up after refresh is turned on.
2. **A setting change is not a deployment.** A new value reaches all 40 services within one refresh interval, with no canary (a small test group first). For risky changes, use labels plus a snapshot, or a feature flag released gradually, and treat the change like a release. Managing this across many services is in [Q54 of the patterns interview bank](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services).

> **Boundary check:** a sentinel makes each *replica* see a change all at once. It does not make *all replicas* change at the same moment. For up to one refresh interval, some replicas use old values and some new ones. Design settings so both versions can live together for a short time.

**Edge cases and exceptions:**

- **Forgot to change the sentinel.** The keys change in the store and nothing happens in the app. Put "change the sentinel" in the same script that changes the values.
- **Middleware order.** If `UseAzureAppConfiguration()` comes after middleware that ends the request early (health checks, static files), those requests never trigger a refresh. Put it early, as section 2 does.
- **Optional at start-up hides outages.** If you mark the source optional, a replica can start with default values when the store cannot be reached. The war story below shows this. Choose a short start-up timeout and a visible failure.

### Feature flags with Microsoft.FeatureManagement

**In plain English:** a feature flag is a switch, stored outside the code. While the app runs, it decides whether a piece of code is on, and for whom.

**The everyday comparison:** a light dimmer with a guest list. It can light one room for three named guests, a fifth of the house for everyone else, or nothing at all, without an electrician.

Feature flags are stored in App Configuration and checked by the **Microsoft.FeatureManagement** library (`Microsoft.FeatureManagement.AspNetCore` 4.8.0 at the time of writing). Feature flags are not loaded unless you call **`UseFeatureFlags()`**. Once you do, they refresh by themselves every 30 seconds by default, without a `ConfigureRefresh` call.

The parts:

- **`AddFeatureManagement()`** registers `IVariantFeatureManager`. Call `IsEnabledAsync("RetailerWebhooksV2", ct)` in code, or use it to open or close a minimal API endpoint or controller.
- **Feature filters** decide "on for whom". Built-in filters include a percentage filter, a time window filter and a **targeting** filter (named users and groups, plus a percentage rollout). Targeting needs a targeting context, usually built from the signed-in caller. In ASP.NET Core you add it with `WithTargeting()`. Filter names and setup are shape only; check the current docs.
- **Variants** return a value, not just on or off, for A/B tests (comparing two versions) or settings per audience.
- **Telemetry**: the provider can add the flag's choice and ETag to evaluation events. So you can see which flag state a request saw.

**Divya**, who owns retailer integrations, wanted to move three large retailers to a new webhook format during peak without a deployment. The flag `RetailerWebhooksV2` targets those retailers' tenant IDs as a group, and 0% of everyone else. If the new format goes wrong, turning the flag off reaches every replica within one refresh interval.

> **Mini-challenge:** Divya asks for the flag to change "instantly" on every replica. The refresh interval is 30 seconds, and tracking-api runs up to 30 replicas at peak. What do you tell her, and what would you change if 30 seconds really is not good enough?
>
> <details><summary>Answer</summary>
>
> A flag change reaches each replica on that replica's next refresh after the interval ends. So the worst case is about one interval plus the gap until the next request (or the worker's own refresh loop). A pull model cannot give "instantly". If 30 seconds is too slow, first ask why. A kill switch (emergency off switch) for a misbehaving retailer can wait 30 seconds. A security block probably belongs in the API gateway instead.
>
> You could shorten the flag refresh interval for that one service. But then every replica asks App Configuration more often, which uses up the store's request limits. App Configuration can also send change events through Event Grid for push-style refresh; check the current docs for the .NET pattern. The honest answer is "within about 30 seconds, and here is the runbook (step-by-step guide)".
>
> </details>

> **Boundary check:** a flag changes behaviour, not data. Webhooks already sent in V2 format stay with retailers after the flag goes off. So the V1 path must cope with anything V2 left behind.

**Edge cases and exceptions:**

- **A missing flag counts as off.** Name kill switches so that "off" is the safe state. Use `RetailerWebhooksV2`, not `DisableLegacyWebhooks`, where deleting the flag silently turns the risky path on.
- **Targeting needs a stable ID.** Say it is built from something that changes per request. Then the percentage rollout puts the same retailer in and out of the group. Use the retailer's tenant ID.

Feature flags have a general design: kill switches, release switches and flag debt (old flags left in code). It is taught in [Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Their role in schema changes is in [Feature flags and deploy ordering](#db-schema-migrations/h-feature-flags-and-deploy-ordering).

### Passwordless connections: Azure SQL, Service Bus and Storage

**In plain English:** the service does not use a password in a connection string. It shows a token that proves which identity it is. The database or queue decides what that identity may do.

**The everyday comparison:** a staff badge instead of a door code on a sticky note. The code works for anyone who reads the note. The badge works only for its owner and can be cancelled from one place.

Going passwordless means the service signs in with its managed identity's token, and the data service allows it through a role. The connection "string" becomes a setting you can commit, because it holds nothing secret.

The audiences, roles and "turn off local auth" switches per service are in a table in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). The .NET side:

**Azure SQL Database** with `Microsoft.Data.SqlClient`:

- **Use a specific mode in production**: `Authentication=Active Directory Managed Identity;User ID=<client-id>`. Microsoft's SqlClient docs warn that `Active Directory Default` can make the first connection slow, because it walks the chain. They also warn that the identity it picks can change when the host's settings change.
- **SqlClient 7.0 split the package.** Entra modes now need **`Microsoft.Data.SqlClient.Extensions.Azure`** next to the core driver, at a matching version. Without it, an `Active Directory ...` connection string fails, because no provider is registered. Add the package when you upgrade. EF Core users get the driver indirectly, so check which version your EF Core provider brings in.
- **Or give your own token** with `SqlConnection.AccessTokenCallback` (SqlClient 5.2 or later). This lets you use the process's single credential. The SqlClient docs give two rules. **The callback function is part of the connection pool key**, so reuse one static function, or each new one gets its own pool. And **never pick a different identity inside a shared callback** based on request data, or a pooled connection can be reused under the wrong identity.
- **Database users** are contained users created `FROM EXTERNAL PROVIDER` for each identity, as in [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

**Service Bus**: `new ServiceBusClient("sb-parcelpath-prod.servicebus.windows.net", credential)`, or `AddServiceBusClientWithNamespace(...)` in `AddAzureClients`. Roles are **Azure Service Bus Data Sender** and **Data Receiver**, scoped to the queue or topic. The messaging behaviour (PeekLock, sessions, settlement) is in [Azure Service Bus](#messaging-service-bus).

**Storage**: `new BlobServiceClient(new Uri("https://stlabelsprod.blob.core.windows.net"), credential)`, with **Storage Blob Data Contributor** on the one container the service writes to. When a retailer's browser must download a label directly, do not give out an account-key SAS. Ask Storage for a **user delegation key** with the identity's token, and use it to sign a short-lived **user delegation SAS**.

That keeps working after shared-key access is turned off on the account.

> **Aha!** Once every client uses a token, you can turn off key-based "local" authentication on SQL (Entra-only), Service Bus and Storage. Only then is a leaked connection string useless. Code changes alone do not close the door. The platform switch does.

> **Boundary check:** passwordless removes the secret, not the need for least privilege (only the rights needed). A managed identity with `db_owner` is as dangerous as a password with `db_owner`. It is only harder to leak.

**Edge cases and exceptions:**

- **Turning local auth off breaks tools that use keys.** Some operators look into Service Bus or Storage with a connection string. They lose access as soon as local auth is off. First give them Entra-based tools and data roles (with just-in-time, temporary, elevation in production).
- **The contained user's name is the identity's name.** `CREATE USER [id-tracking-api-prod] FROM EXTERNAL PROVIDER` finds the identity by its display name. Two identities with the same name cause confusion, so keep names unique in each tenant.

### Local development identity

**In plain English:** on a laptop, the code borrows the developer's own sign-in from a tool like the Azure CLI. That borrowing must never happen anywhere else.

**The everyday comparison:** your house key works on your own front door and nowhere else. If it ever opens the office, something is very wrong with the office.

"Then `DefaultAzureCredential` is forbidden now?" asks Neha. No. A developer's laptop has no managed identity. The developer is the identity, and that is fine, as long as it stays on the laptop:

- **Sign in once with a tool** that the credential can reuse: `az login`, `azd auth login`, Visual Studio's account settings, or VS Code with the broker package. On Windows, the broker credential can use the account signed in to the operating system.
- **Build a short chain for development**, such as `ChainedTokenCredential(new AzureCliCredential(), new VisualStudioCredential(), new AzureDeveloperCliCredential())`. Or use `DefaultAzureCredential` with `AZURE_TOKEN_CREDENTIALS=dev`, which drops the deployed-service credentials and so skips the managed identity check.
- **Give data roles to a developer group on development resources only.** ParcelPath's `grp-parcelpath-devs` has Storage Blob Data Contributor and App Configuration Data Reader on the dev resources. It has **no data roles anywhere in production**. Production data access uses temporary just-in-time elevation, as described in [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).
- **Local secrets** that you cannot avoid (a carrier test system key) go in user secrets (`dotnet user-secrets set ...`), never in `appsettings.Development.json`.
- **Emulators** (local copies of services: Azurite for Storage, the Service Bus emulator, a SQL container) need no identity at all. Running them together is what Aspire is for, in [Chapter 8](#net-aspire).

> **Watch out!** Developer credentials are **user** identities. If one ever works in a deployed environment, a service is using a person's access, as on `vm-contract-test-01`. The protection is in code (developer credentials only in `Development`) and in the platform (no developer has production data roles).

**Edge cases and exceptions:**

- **Wrong tenant (directory).** A developer signed in to a client's tenant with `az login` gets tokens from the wrong directory and a confusing `401`. Pass the tenant ID to the developer credentials, or sign in with `--tenant`.
- **"Development" is only a setting.** `ParcelPathCredential` chooses the developer chain when `ASPNETCORE_ENVIRONMENT` is `Development`. If someone sets that on a deployed app, the chain comes back. Add a policy check that rejects `Development` on Azure resources.

## Boundaries, trade-offs and anti-patterns

The same line of code can be right on a laptop and wrong on a server. For example, `az login` helps Neha at the desk, and it turned a test VM into a person.

### When to use it

Sanjay reads this list with one question: "If this identity does something wrong at night, do I know whose it is?" With the first point, the answer is yes.

- **`ManagedIdentityCredential` with a user-assigned client ID** for every service on App Service, Functions, Container Apps or a VM. Use `WorkloadIdentityCredential` on AKS.
- **`Microsoft.Extensions.Azure`** for every ASP.NET Core or worker service that uses more than one Azure client. It gives you singletons, one credential, settings bound from configuration and logging in one place.
- **App Configuration** for settings shared between services or changed without a release, and for feature flags. Use one store per environment, or labels per environment if you accept that one mistake can affect all.
- **The Key Vault provider** for a service with a few secrets and no App Configuration. Once you use App Configuration, use **Key Vault references through App Configuration**, so there is one way of refreshing.
- **Passwordless connections** for every Azure data service that supports Entra sign-in, then turn local auth off.
- **`AZURE_TOKEN_CREDENTIALS`** as a protection when a library or tool insists on `DefaultAzureCredential`.

### When NOT to use it

"But it worked in every test," says Neha about the first point. "It worked," says Kavita, "and it didn't tell us as whom." Most of these points work well, until the day when somebody asks a second question.

- **Unrestricted `DefaultAzureCredential` in a deployed environment.** It is slow when managed identity has a short problem, and it can succeed as the wrong identity.
- **A new credential for each client, provider or request.** Every new object is a new token cache and a new walk through the chain.
- **Key Vault as a settings store.** Non-secret settings in a vault cost start-up time, reload traffic and extra audit records. Keep the vault for secrets.
- **Short reload or refresh intervals "to be safe".** Every replica checks. 30 replicas checking every five seconds is many requests for values that change weekly.
- **`RegisterAll` for related settings that must change together.** Use a sentinel.
- **Your own retry policy around an SDK client.** The SDK already retries and obeys `Retry-After`.
- **`Active Directory Default` in a production SQL connection string.**
- **Feature flags as permanent settings.** A flag that has been 100% on for three months is dead code that depends on the network. Remove it.

### Hard boundaries and costs

"I took the role away. Why can it still read?" That's the question for the first point, and it always comes on a bad day.

- **Saved tokens delay role changes.** Grant roles before you deploy. When you remove a role in an incident, also isolate the service.
- **Every refresh and reload is a request.** App Configuration and Key Vault both limit requests per store or vault. Check the current limits for your tier and choose refresh intervals from them.
- **Start-up depends on two services.** If App Configuration is down at start-up, new replicas do not start. Or they start with defaults, if you mark the source optional. Choose which on purpose, and use copies of the store in other regions.
- **Configuration providers run before DI.** Anything they need, including the credential, must be built by hand.
- **SqlClient's callback is part of the pool key.** A new function per connection means a new pool per connection.
- **The Azure.Identity chain changes between versions.** Fix the package version, and read the changelog when you upgrade.
- **Tracing for the messaging libraries is still behind an experimental switch.** Check before you rely on traces from start to end through Service Bus.

> **Mini-challenge:** Deepak's `carrier-gateway` must run on `vm-contract-test-01` because of its fixed IP. Choose an identity design so that a rebuild cannot silently turn it into a person again.
>
> <details><summary>Answer</summary>
>
> Use a **user-assigned** managed identity, created and attached in the same IaC that builds the VM. Then a rebuild attaches the same identity with the same roles. In code, use `ManagedIdentityCredential` with that client ID. Then a missing identity fails at start-up and does not fall back to a CLI sign-in. Sign the Azure CLI out on the VM, and keep developer data roles out of production. Add the policy check on test VMs' identities from the review.
>
> </details>

> **How to choose:** in every deployed environment, build one `ManagedIdentityCredential` with the service's user-assigned client ID, before anything else in `Program.cs`. Pass it to App Configuration, Key Vault references, `AddAzureClients` and SqlClient. Use App Configuration with labels and a sentinel for settings and flags. Keep Key Vault for the secrets that remain after going passwordless. Turn off local auth on every data service. On laptops, use a short developer chain or `AZURE_TOKEN_CREDENTIALS=dev`, with roles only on dev resources.

## Templates, checklists and commands

Fill in the first template for one service today. The empty row is your next task.

### Template 1: the service identity record

Every service's README has this table, and the pull request template asks if it changed. It answers "which identity does this service use?" in one line.

| Field | tracking-api, production |
|---|---|
| Identity | User-assigned `id-tracking-api-prod`, client ID in `Identity:ClientId` |
| Credential in code | `ManagedIdentityCredential`, resilient mode |
| `AZURE_TOKEN_CREDENTIALS` | `ManagedIdentityCredential` (protection for libraries that use the chain) |
| App Configuration | Data Reader on `appcs-parcelpath-prod`, label `prod` |
| Key Vault | Secrets User on `kv-tracking-prod`, 3 secrets |
| Azure SQL | Contained user, `db_datareader`, `EXECUTE` on schema `track` |
| Service Bus | Data Sender on queue `tracking-events` |
| Storage | none |
| Local auth off on targets | SQL Entra-only, Service Bus, Storage: yes |
| Start-up budget | Ready in under 4 s, tested in the pipeline |
| Owner | Kavita |

### Template 2: the configuration layering contract

A later layer overrides an earlier one. Write the order down once, because it is the first question in every "why is this value wrong?" incident.

```text
Configuration layers, lowest to highest priority

 1  appsettings.json            defaults, in the image
 2  appsettings.{Env}.json      per-environment, in image
 3  App Configuration, no label shared defaults
 4  App Configuration, env label environment overrides
    with Key Vault references   secrets, resolved here
 5  Environment variables       platform-set: client ID,
                                endpoints, ASPNETCORE_*
 6  Command line                local runs only

Rules
 - Secrets live only in layer 4, as references
 - Layer 5 never holds a secret
 - Refresh applies to layers 3 and 4 only
```

### Template 3: the start-up budget

The practice run showed that nobody knew where start-up time went. "Four seconds for what?" asked Vikram, and nobody could say. ParcelPath now logs each phase with a `Stopwatch` and checks it in the pipeline's scale-out test. ([Chapter 9](#net-azure-devops) runs it, and [Chapter 7](#net-hosting-aot) covers image and runtime start-up.)

| Phase | Budget | Measured after the fix |
|---|---|---|
| Runtime and host start | 1.0 s | 0.7 s |
| First token, managed identity | 0.5 s | 0.2 s |
| App Configuration load, including Key Vault references | 1.2 s | 0.8 s |
| DI build and options validation | 0.3 s | 0.2 s |
| First SQL connection and warm-up query | 0.8 s | 0.5 s |
| Readiness probe passes | under 4 s total | about 2.6 s |

The numbers are illustrative, but the habit is not. Set `ConfigureStartupOptions` `Timeout` far below the 100-second default (ParcelPath uses 10 seconds). Then a real outage fails quickly and visibly, and does not hide inside 100 seconds of retries. The replica restarts, and the readiness probe keeps traffic away from it.

### Commands: find out who a service really is

```bash
# Which identities are attached to the Container App, and which client ID does the app use?
az containerapp identity show -n tracking-api -g rg-parcelpath-prod
az containerapp show -n tracking-api -g rg-parcelpath-prod \
  --query "properties.template.containers[0].env[?name=='AZURE_CLIENT_ID' || name=='Identity__ClientId']"

# Is a test VM's identity still enabled? (the failure on vm-contract-test-01)
az vm identity show -n vm-contract-test-01 -g rg-parcelpath-test

# Which data roles does a principal hold, anywhere in the subscription?
az role assignment list --assignee <object-id> --all -o table
```

To see which credential a service really used, set the `Azure.Identity` log category to `Information` on one replica. Look for the line that starts `DefaultAzureCredential credential selected:`. If that line appears in a deployed service at all, the service still uses the chain.

This KQL over Microsoft Entra sign-in logs finds Sanjay's pattern. A user account signs in through a developer tool's application, with no person present, from a server address. (Table and column names are shape only; check the current schema in your workspace.)

```kusto
AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(14d)
| where AppDisplayName in ("Microsoft Azure CLI", "Microsoft Azure PowerShell")
| summarize SignIns = count(), Hours = dcount(bin(TimeGenerated, 1h))
    by UserPrincipalName, IPAddress
| where Hours > 48            // signing in around the clock is not a person
| order by Hours desc
```

## Azure and code implementation

Section 1 is short, and it's the heart of the fix. All other sections only pass its credential on.

> [!CAUTION]
> `DefaultAzureCredential` is for laptops. In deployed services, use `ManagedIdentityCredential` with a client ID.

### 1. The credential, chosen once

Neha's rewrite of the Azure setup in `ParcelPath.Common` starts with a credential factory. It runs first in `Program.cs`, before the configuration providers are added.

```csharp
using Azure.Core;
using Azure.Identity;

namespace ParcelPath.Common.Azure;

public static class ParcelPathCredential
{
    // Called once per process. The same instance goes to every consumer.
    public static TokenCredential Create(IHostEnvironment env, IConfiguration bootstrapConfig)
    {
        if (env.IsDevelopment())
        {
            // Laptops: the developer's own sign-in, from a short chain we can read.
            return new ChainedTokenCredential(
                new AzureCliCredential(),
                new VisualStudioCredential(),
                new AzureDeveloperCliCredential());
        }

        // Every deployed environment, test included: the service's own identity, nothing else.
        string clientId = bootstrapConfig["Identity:ClientId"]
            ?? throw new InvalidOperationException(
                "Identity:ClientId is required outside Development. Refusing to guess an identity.");

        var options = new ManagedIdentityCredentialOptions(
            ManagedIdentityId.FromUserAssignedClientId(clientId))
        {
            // Resilient mode is the default for a direct credential (five retries from 0.8 s).
            // Tightened to fit the start-up budget.
            Retry = { MaxRetries = 4, Delay = TimeSpan.FromSeconds(0.5) }
        };

        return new ManagedIdentityCredential(options);
    }
}
```

The test environment also uses the managed identity branch. That is the line that would have stopped `carrier-gateway` on the test VM. With no identity attached, it fails at start-up with a clear message and does not find someone's CLI sign-in.

**Edge cases and exceptions:**

- **The retry time is part of the start-up time.** Four retries from 0.5 s is about 7.5 seconds before a broken identity fails. That is above the 4-second target on purpose. A slow address gets a chance, and a broken one still fails within one or two probe cycles.
- **`Identity:ClientId` comes from the platform, not the image.** The Bicep in section 7 sets it as an environment variable from the identity it creates. So the value cannot drift away from the identity that is really attached.

### 2. Program.cs: configuration, clients and data access

```csharp
using Azure.Core;
using Azure.Messaging.ServiceBus;
using Microsoft.Extensions.Azure;
using Microsoft.Extensions.Configuration.AzureAppConfiguration;
using Microsoft.FeatureManagement;
using ParcelPath.Common.Azure;

var builder = WebApplication.CreateBuilder(args);

// 1. One credential, built before anything needs it.
TokenCredential credential = ParcelPathCredential.Create(builder.Environment, builder.Configuration);
builder.Services.AddSingleton(credential);

string envLabel = builder.Environment.EnvironmentName.ToLowerInvariant(); // "prod", "test", "development"

// 2. App Configuration: settings, Key Vault references and feature flags, with one refresh model.
builder.Configuration.AddAzureAppConfiguration(options =>
{
    options.Connect(new Uri(builder.Configuration["AppConfig:Endpoint"]!), credential)
        .Select("TrackingApi:*", LabelFilter.Null)   // shared defaults first
        .Select("TrackingApi:*", envLabel)           // environment overrides win
        .TrimKeyPrefix("TrackingApi:")
        .ConfigureRefresh(refresh => refresh
            .Register("TrackingApi:Sentinel", envLabel, refreshAll: true)
            .SetRefreshInterval(TimeSpan.FromSeconds(30)))
        .ConfigureKeyVault(kv => kv
            .SetCredential(credential)               // same instance, same token cache
            .SetSecretRefreshInterval(TimeSpan.FromHours(1)))
        .UseFeatureFlags(flags => flags
            .Select("TrackingApi.*", envLabel)
            .SetRefreshInterval(TimeSpan.FromSeconds(30)))
        .ConfigureStartupOptions(startup => startup.Timeout = TimeSpan.FromSeconds(10));
});

builder.Services.AddAzureAppConfiguration();   // refresher for the middleware
builder.Services.AddFeatureManagement();
builder.Services.AddHealthChecks().AddAzureAppConfiguration();

// 3. Azure SDK clients: singletons, one credential, defaults from configuration.
builder.Services.AddAzureClients(clients =>
{
    clients.UseCredential(credential);
    clients.ConfigureDefaults(builder.Configuration.GetSection("AzureDefaults"));

    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]!);

    // One long-lived sender per queue, resolved by name.
    foreach (string queue in new[] { "tracking-events", "label-requests" })
    {
        clients.AddClient<ServiceBusSender, ServiceBusClientOptions>(
            (_, _, sp) => sp.GetRequiredService<ServiceBusClient>().CreateSender(queue))
            .WithName(queue);
    }

    clients.AddBlobServiceClient(new Uri(builder.Configuration["Storage:LabelsEndpoint"]!))
        .ConfigureOptions(o =>
        {
            // The tracking path can't wait 100 s for a blob. Fail fast, let the caller fall back.
            o.Retry.MaxRetries = 2;
            o.Retry.NetworkTimeout = TimeSpan.FromSeconds(2);
        });
});

// 4. Azure SQL through EF Core, with a specific Entra mode (needs Microsoft.Data.SqlClient.Extensions.Azure on SqlClient 7.x).
builder.Services.AddDbContextPool<TrackingDb>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("Tracking")));

var app = builder.Build();

app.UseAzureAppConfiguration();   // early, so no middleware short-circuits it
app.MapHealthChecks("/health/ready");
app.MapTrackingEndpoints();
app.Run();
```

Shape notes: the `Register` overload with a label, `TrimKeyPrefix` and the feature-flag key filter syntax are shape only; check the current provider docs. The order of `Select` calls matters, because later ones win.

The matching settings file holds no secrets and is safe to commit:

```json
{
  "Identity": { "ClientId": "3f1c9b2e-0000-4000-8000-00000000a1b2" },
  "AppConfig": { "Endpoint": "https://appcs-parcelpath-prod.azconfig.io" },
  "ServiceBus": { "Namespace": "sb-parcelpath-prod.servicebus.windows.net" },
  "Storage": { "LabelsEndpoint": "https://stlabelsprod.blob.core.windows.net" },
  "ConnectionStrings": {
    "Tracking": "Server=tcp:sql-parcelpath-prod.database.windows.net,1433;Database=tracking;Authentication=Active Directory Managed Identity;User ID=3f1c9b2e-0000-4000-8000-00000000a1b2;Encrypt=True;"
  },
  "AzureDefaults": {
    "Retry": { "MaxRetries": 3, "Mode": "Exponential", "NetworkTimeout": "00:00:10" },
    "Diagnostics": { "IsLoggingContentEnabled": false, "IsTelemetryDisabled": false }
  },
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Azure.Core": "Warning",
      "Azure.Identity": "Warning",
      "Azure.Messaging.ServiceBus": "Warning"
    }
  }
}
```

The client ID appears twice on purpose. It is not a secret, and having it in the SQL connection string means SqlClient uses the same identity as everything else. The deployment template sets both from one parameter.

### 3. If you need the token callback for SQL

Use this when you want SqlClient to use the process's credential object, not its own provider, for example to share one token cache. The function is static, so every connection shares one pool.

```csharp
using Azure.Core;
using Microsoft.Data.SqlClient;

public static class SqlTokens
{
    private static TokenCredential? _credential;

    // Set once at start-up, before the first connection opens.
    public static void Initialise(TokenCredential credential) => _credential = credential;

    // One delegate instance for the whole process: the callback is part of the pool key.
    public static readonly Func<SqlAuthenticationParameters, CancellationToken, Task<SqlAuthenticationToken>>
        Callback = async (parameters, ct) =>
        {
            string scope = parameters.Resource.EndsWith("/.default", StringComparison.Ordinal)
                ? parameters.Resource
                : parameters.Resource + "/.default";
            AccessToken token = await _credential!.GetTokenAsync(new TokenRequestContext([scope]), ct);
            return new SqlAuthenticationToken(token.Token, token.ExpiresOn);
        };
}

// Usage: no Authentication keyword in the connection string when you use the callback.
// var connection = new SqlConnection(connectionString) { AccessTokenCallback = SqlTokens.Callback };
```

With EF Core you would pass such a connection to `UseSqlServer(connection)`, or set the callback in a `DbConnectionInterceptor`. Both are shape only. For most services, the connection string mode in section 2 is simpler, and ParcelPath uses it. EF Core's own topics, such as pooling and query shapes, are in [Chapter 4](#net-efcore).

### 4. Feature flags in a minimal API

```csharp
using Microsoft.FeatureManagement;

public static class WebhookEndpoints
{
    public static void MapWebhookEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/retailers/{retailerId}/webhooks/test",
            async (string retailerId, IVariantFeatureManager features,
                   IWebhookSender sender, CancellationToken ct) =>
            {
                // Targeting context comes from the authenticated retailer (registered with WithTargeting, shape only).
                bool v2 = await features.IsEnabledAsync("RetailerWebhooksV2", ct);

                await (v2 ? sender.SendV2Async(retailerId, ct) : sender.SendV1Async(retailerId, ct));
                return Results.Accepted();
            });
    }
}
```

The flag is one true/false check where you use it. That keeps it cheap to remove later.

### 5. Service Bus and Storage, passwordless

```csharp
using Azure.Messaging.ServiceBus;
using Azure.Storage.Blobs;
using Azure.Storage.Sas;
using Microsoft.Extensions.Azure;

public sealed class LabelService(
    IAzureClientFactory<ServiceBusSender> senders,
    BlobServiceClient blobs,
    TimeProvider clock)
{
    private readonly ServiceBusSender _labelRequests = senders.CreateClient("label-requests");

    public Task RequestLabelAsync(LabelRequest request, CancellationToken ct) =>
        _labelRequests.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(request))
        {
            MessageId = request.ParcelId,     // duplicate detection and idempotent consumers
            Subject = "label.requested"
        }, ct);

    // A retailer's browser downloads a label directly, with a 10-minute user delegation SAS.
    public async Task<Uri> GetLabelDownloadUriAsync(string parcelId, CancellationToken ct)
    {
        DateTimeOffset now = clock.GetUtcNow();
        var key = await blobs.GetUserDelegationKeyAsync(now.AddMinutes(-5), now.AddMinutes(15), ct);

        BlobClient blob = blobs.GetBlobContainerClient("labels").GetBlobClient($"{parcelId}.pdf");
        var sas = new BlobSasBuilder
        {
            BlobContainerName = "labels",
            BlobName = blob.Name,
            Resource = "b",
            ExpiresOn = now.AddMinutes(10)
        };
        sas.SetPermissions(BlobSasPermissions.Read);

        return new BlobUriBuilder(blob.Uri)
        {
            Sas = sas.ToSasQueryParameters(key.Value, blobs.AccountName)
        }.ToUri();
    }
}
```

Saving the user delegation key is a good idea at high volume. One key can sign many SAS tokens until it expires. The identity needs a role that allows creating a user delegation key on the account (shape only; check the current role definitions).

### 6. The guardrail tests

An architecture test fails the build if the chain comes back. It is simple and it works.

```csharp
public class IdentityRules
{
    [Fact]
    public void Deployed_code_does_not_construct_DefaultAzureCredential()
    {
        string root = Path.Combine(AppContext.BaseDirectory, "../../../../../src");
        var offenders = Directory.EnumerateFiles(root, "*.cs", SearchOption.AllDirectories)
            .Where(f => !f.Contains("Development", StringComparison.OrdinalIgnoreCase))
            .Where(f => File.ReadAllText(f).Contains("new DefaultAzureCredential("))
            .ToList();

        Assert.Empty(offenders);
    }

    [Fact]
    public void Connection_strings_do_not_use_Active_Directory_Default()
    {
        string root = Path.Combine(AppContext.BaseDirectory, "../../../../../src");
        var offenders = Directory.EnumerateFiles(root, "appsettings*.json", SearchOption.AllDirectories)
            .Where(f => File.ReadAllText(f).Contains("Active Directory Default", StringComparison.OrdinalIgnoreCase))
            .ToList();

        Assert.Empty(offenders);
    }
}
```

The behaviour test matters more. The pipeline's scale-out test starts a new replica in the test environment. It fails if `/health/ready` takes 4 seconds or longer. Test strategy and gates are in [Chapter 10](#net-testing).

### 7. Bicep: identity, environment variables and roles

The full pattern (identity, role assignments, local auth off) is in [the security track's Bicep](#sec-managed-identity/h-3-bicep-user-assigned-identity-role-assignments-and-local-auth-off). The IaC trade-offs are in [Bicep vs Terraform](#az-iac). What changed at ParcelPath is the Container App's environment. The client ID is set once, and `AZURE_TOKEN_CREDENTIALS` protects any library that still builds the chain.

```bicep
param location string = resourceGroup().location
param environmentId string
param image string

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-tracking-api-prod'
  location: location
}

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'tracking-api'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identity.id}': {} }
  }
  properties: {
    environmentId: environmentId
    template: {
      containers: [
        {
          name: 'tracking-api'
          image: image
          env: [
            { name: 'Identity__ClientId', value: identity.properties.clientId }
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
            { name: 'AZURE_TOKEN_CREDENTIALS', value: 'ManagedIdentityCredential' }
          ]
          probes: [
            { type: 'Readiness', httpGet: { path: '/health/ready', port: 8080 }, periodSeconds: 2 }
          ]
        }
      ]
    }
  }
}

output principalId string = identity.properties.principalId
```

API versions are shape only; check the current ones. There are role assignments for App Configuration Data Reader, Key Vault Secrets User, Azure Service Bus Data Sender and Storage Blob Data Contributor. All are created in the same deployment. This happens **before** the app revision. So the first token already includes them.

### 8. Local development

```json
// appsettings.Development.json: endpoints of the dev resources, nothing secret
{
  "AppConfig": { "Endpoint": "https://appcs-parcelpath-dev.azconfig.io" },
  "ServiceBus": { "Namespace": "sb-parcelpath-dev.servicebus.windows.net" },
  "Storage": { "LabelsEndpoint": "https://stlabelsdev.blob.core.windows.net" },
  "ConnectionStrings": {
    "Tracking": "Server=tcp:sql-parcelpath-dev.database.windows.net,1433;Database=tracking;Authentication=Active Directory Default;Encrypt=True;"
  }
}
```

`Active Directory Default` is acceptable here, and only here, because it is a laptop. Set `AZURE_TOKEN_CREDENTIALS=dev` in the launch profile, so the chain skips managed identity and goes straight to the developer tools. The architecture test in section 6 allows this file because its name contains `Development`.

A new developer's first-day steps are `az login`, joining `grp-parcelpath-devs`, and `dotnet run`. With Aspire ([Chapter 8](#net-aspire)), emulators replace most of the dev resources completely.

### Production checklist

- [ ] Every deployed service builds exactly one `TokenCredential`: a `ManagedIdentityCredential` with its user-assigned client ID.
- [ ] The same credential object is passed to App Configuration, Key Vault references, `AddAzureClients` and SqlClient.
- [ ] No `new DefaultAzureCredential(` outside development code; the architecture test enforces it.
- [ ] `AZURE_TOKEN_CREDENTIALS` is set on every deployed app, to protect against libraries that build the chain.
- [ ] Every Azure SDK client is a singleton registered through `AddAzureClients`; Service Bus senders are named clients.
- [ ] Retry and network timeouts are set per client for busy paths. No second retry layer wraps SDK calls.
- [ ] `IsLoggingContentEnabled` is off in production; `x-ms-request-id` is in `LoggedHeaderNames`.
- [ ] App Configuration uses a sentinel key, and a refresh interval of 30 seconds or more. The start-up timeout fits the time limit.
- [ ] Key Vault holds only secrets. There is one vault per app per environment. References are read through App Configuration.
- [ ] SQL connection strings use `Active Directory Managed Identity` with `User ID=<client-id>`; `Microsoft.Data.SqlClient.Extensions.Azure` matches the driver version.
- [ ] Local auth is off on SQL (Entra-only), Service Bus and Storage.
- [ ] No developer group holds data roles in production. A policy checks test VMs' identities.
- [ ] The pipeline's scale-out test fails if a new replica is not ready in under 4 seconds.
- [ ] No Azure-hosted service has `AZURE_CLIENT_SECRET` or any other service principal secret. A policy check fails the deployment if one appears.

## War stories

In these stories, too, everything works for a long time. Look for the moment when the good news should have made somebody curious.

> **War story:** *The helpful package.* This is ParcelPath's own week one. A shared library change that built `DefaultAzureCredential` four times removed keys from 14 services. It also added 40 seconds to every new tracking-api replica. Two-year-old service principal variables were still set on the Container App. So `EnvironmentCredential`, first in the chain, won four times per replica. Every token request went out through a busy firewall, while the App Configuration provider quietly retried for up to 100 seconds. The same change let a test service on a VM with no identity sign in as a developer. **Lesson:** easy defaults belong on laptops. In a deployed service, the code should say exactly which identity it is, once.

> **War story:** *The thousand pools.* A team moved to SqlClient's `AccessTokenCallback` and wrote the callback as a lambda inside a scoped factory. So every request built a new function. The callback is part of the connection pool key, so every request got its own pool. The database saw thousands of logins an hour. Connections that should have been reused were opened, authenticated and thrown away. **Lesson:** one static callback per process, and read the pool key rules before you customise authentication.

> **War story:** *Everything in the vault.* A platform team stored all settings in Key Vault "because it's encrypted": 400 secrets, mostly URLs and timeouts. Every replica loaded them, with a 30-second reload interval. During a scale-out, the vault started throttling. Start-ups slowed, and the slow start-ups caused more scale-out. **Lesson:** settings go in App Configuration and secrets in Key Vault. Choose reload intervals for all replicas together, not for one. The on-sale version of this is [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale).

> **War story:** *The flag that never died.* A kill switch added for a carrier outage stayed in the code for two years, always on. During a regional incident, the App Configuration store could not be reached for a short time. A service that had marked the source optional started with default values. The flag counted as off. The long-dead old code path ran in production for the first time in two years. **Lesson:** remove flags when their job is done, and decide on purpose what an unreachable settings store means at start-up.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Why should Azure SDK clients be singletons, and what goes wrong if they aren't?**

Azure SDK clients are thread-safe and do not change once built, and Microsoft advises using them as singletons.

Building one per request repeats building the pipeline. Worse, if each gets a new credential, each starts with an empty token cache. A busy service then floods Microsoft Entra ID and can be throttled with 429s. For Service Bus, each `ServiceBusClient` is a real AMQP connection.

I register clients through `Microsoft.Extensions.Azure`. It makes them lazy (built on first use) singletons with one shared credential, settings from configuration and SDK logs sent to `ILogger`. Sub-clients like `BlobContainerClient` are cheap and can be created per call. Service Bus senders I register once per queue as named clients.

**Q2. Is `DefaultAzureCredential` acceptable in production?**

Microsoft's current advice is to replace it with a fixed, predictable credential once the app is deployed. Normally that is `ManagedIdentityCredential` with the user-assigned client ID.

The chain is hard to predict, because environment variables or a tool sign-in on the machine change which step wins. At ParcelPath, leftover service principal variables put `EnvironmentCredential` ahead of the managed identity and cost 40 seconds of start-up per replica.

It is also hard to debug. And inside the chain, managed identity works in fail-fast mode with no retries. So a slow identity address on a new replica pushes the chain onward, which can cost tens of seconds or fail.

A direct `ManagedIdentityCredential` retries up to five times with backoff.

If a library forces `DefaultAzureCredential` on me, I set `AZURE_TOKEN_CREDENTIALS` to `ManagedIdentityCredential` (resilient mode from Azure.Identity 1.16.0). I also use the constructor that makes the variable required, so a missing setting fails at start-up and does not walk the chain.

**Q3. Key Vault configuration provider or App Configuration Key Vault references?**

Both put secrets into `IConfiguration`. The Key Vault provider loads every secret in the vault (unless I filter with a `KeyVaultSecretManager`), and turns `--` into `:`. It does not reload unless I set `ReloadInterval`. It suits a small service with a few secrets and no App Configuration.

Once I use App Configuration, references are better. One place lists which secrets each service uses, one way of refreshing covers settings and secrets, and `SetSecretRefreshInterval` picks up changed secrets. Either way, a reload only helps code that reads configuration again through `IOptionsMonitor` or `IConfiguration`.

Changing a secret needs two working credentials during the changeover. And the vault holds secrets only, one vault per app per environment.

**Q4. How do you make configuration refresh safe across 40 services?**

Pull-based refresh with a sentinel key. Operators change the related keys and then the sentinel. Each replica reloads everything together on its next refresh, so nobody runs with half a change.

I use an interval of 30 seconds or longer, because every replica checks. The ASP.NET Core middleware triggers refresh on requests, and workers call `TryRefreshAsync` themselves. I keep the start-up timeout inside the readiness time limit, so an outage fails visibly.

I treat risky setting changes like releases: labels, snapshots or a targeted feature flag, not a change for everyone at once. I also watch for leaks from `OnChange` subscriptions that are never removed, which only show up once refresh is on.

**Q5. Walk me through passwordless Azure SQL from EF Core, and what changed in SqlClient 7.**

The service's user-assigned identity becomes a contained database user, created `FROM EXTERNAL PROVIDER`, with the smallest roles that work. The connection string uses `Authentication=Active Directory Managed Identity;User ID=<client-id>`, which holds nothing secret.

Since SqlClient 7.0, the Entra modes live in `Microsoft.Data.SqlClient.Extensions.Azure`. I must reference it at the same version as the driver, or the connection fails because no provider is registered. I avoid `Active Directory Default` in production, because it walks the chain on the first connection.

If I want SqlClient to use my one credential for the process, I use `AccessTokenCallback` with one static function. The function is part of the pool key. Finally I turn on Entra-only authentication on the server, so a leaked SQL password is useless.

## Check your understanding

1. Why did `tracking-api` sign in as `sp-tracking-legacy` rather than its managed identity?

<details><summary>Answer</summary>

`EnvironmentCredential` is the first step in `DefaultAzureCredential`'s chain, and the three leftover `AZURE_*` variables made it available. The chain stops at the first step that works, so managed identity was never asked.

</details>

2. A service builds a new `SecretClient` with a new `DefaultAzureCredential` on every request. What fails first under load?

<details><summary>Answer</summary>

Token requests. Each new credential has an empty cache, so every request asks Entra ID for a token, and Entra ID throttles with `429`. Build one credential and one client, and share them.

</details>

3. What happens if the identity endpoint is slow on a new replica's first token request, in a chain versus with `ManagedIdentityCredential` directly?

<details><summary>Answer</summary>

In the chain, managed identity is in fail-fast mode. It is marked unavailable and the chain moves on, to a developer tool or to failure. Used directly, it is in resilient mode and retries with backoff, so it succeeds a moment later.

</details>

4. Three related settings must change together on 30 replicas. `RegisterAll` or a sentinel, and what is still not guaranteed?

<details><summary>Answer</summary>

A sentinel. Change the three keys, then change the sentinel, and each replica reloads all three together. It does not make every replica switch at the same moment. For up to one refresh interval, replicas differ.

</details>

5. Why can't the App Configuration provider get its credential from the DI container?

<details><summary>Answer</summary>

Configuration providers run while settings are being loaded, before the container exists. Build the credential first as a plain object, and give the same object to the providers and to `UseCredential`.

</details>

6. Which would you choose for a production SQL connection string: `Active Directory Default` or `Active Directory Managed Identity` with `User ID`, and why?

<details><summary>Answer</summary>

`Active Directory Managed Identity` with the client ID. `Active Directory Default` walks a chain, can make the first connection slow and can pick a different identity if the machine changes. On SqlClient 7, add `Microsoft.Data.SqlClient.Extensions.Azure` in both cases.

</details>

## Key takeaways

1. **Azure.Core is the shared engine.** Clients, options, the pipeline, retries and diagnostics work the same in every Azure library. Learn them once.
2. **Clients and credentials are singletons.** One credential per process and one client per target, all through `AddAzureClients`.
3. **Know the retry defaults**: 3 retries, exponential from 0.8 s, 1-minute upper limit, 100 s network timeout per attempt. Change them for busy paths, and do not add another retry layer on top.
4. **`DefaultAzureCredential` is for laptops.** In deployed services, use `ManagedIdentityCredential` with a client ID, and protect libraries with `AZURE_TOKEN_CREDENTIALS`.
5. **The chain stops at the first step that works.** Leftover service principal variables win before managed identity, and fail-fast mode gives up on a slow identity address. Both problems go away when you name the credential.
6. **Configuration providers run before DI.** Build the credential first and pass the same object everywhere.
7. **Use App Configuration for settings and flags, and Key Vault for secrets.** Use a sentinel for refresh, and keep the start-up timeout inside your readiness limit.
8. **Go passwordless, then turn local auth off.** Only the platform switch makes leaked keys useless.
9. **Developer identities stay on developer machines**, with data roles on dev resources only.

## Next steps

- [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot)
- [Ch 8 · Aspire for local development and deployment](#net-aspire)

## Sources

- Microsoft Learn: [Credential chains in the Azure Identity library for .NET](https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains)
- Microsoft Learn: [Authentication best practices with the Azure Identity library for .NET](https://learn.microsoft.com/dotnet/azure/sdk/authentication/best-practices) (deterministic credentials, credential reuse, fail-fast and resilient managed identity modes)
- Azure SDK for .NET: [Azure.Identity changelog](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/identity/Azure.Identity/CHANGELOG.md) and [Azure.Identity on NuGet](https://www.nuget.org/packages/Azure.Identity)
- Microsoft Learn: [Best practices for using the Azure SDK with ASP.NET Core](https://learn.microsoft.com/dotnet/azure/sdk/aspnetcore-guidance) and [Dependency injection with the Azure SDK for .NET](https://learn.microsoft.com/dotnet/azure/sdk/dependency-injection)
- Microsoft Learn: [Thread safety and client lifetime management for Azure SDK objects](https://learn.microsoft.com/dotnet/azure/sdk/thread-safety)
- Azure SDK for .NET: [RetryOptions source](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/core/Azure.Core/src/RetryOptions.cs) and [Azure.Core diagnostics samples](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/core/Azure.Core/samples/Diagnostics.md)
- Microsoft Learn: [Logging with the Azure SDK for .NET](https://learn.microsoft.com/dotnet/azure/sdk/logging)
- Microsoft Learn: [Azure Key Vault configuration provider in ASP.NET Core](https://learn.microsoft.com/aspnet/core/security/key-vault-configuration)
- Microsoft Learn: [.NET configuration provider for Azure App Configuration](https://learn.microsoft.com/azure/azure-app-configuration/reference-dotnet-provider) and [the provider's release notes](https://github.com/Azure/AppConfiguration/blob/master/releaseNotes/MicrosoftExtensionsConfigurationAzureAppConfiguration.md)
- Microsoft Learn: [Tutorial: use dynamic configuration in an ASP.NET Core app](https://learn.microsoft.com/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core) and [.NET feature management](https://learn.microsoft.com/azure/azure-app-configuration/feature-management-dotnet-reference)
- NuGet: [Microsoft.FeatureManagement.AspNetCore](https://www.nuget.org/packages/Microsoft.FeatureManagement.AspNetCore)
- Microsoft Learn: [Microsoft Entra authentication with Microsoft.Data.SqlClient](https://learn.microsoft.com/sql/connect/ado-net/sql/azure-active-directory-authentication) (modes, the 7.0 package split, `AccessTokenCallback` and pool keys)
- Microsoft Tech Community: [Microsoft.Data.SqlClient 7.0 is here](https://techcommunity.microsoft.com/t5/sql-server-blog/microsoft-data-sqlclient-7-0-is-here-a-leaner-more-modular/ba-p/4503173)
- Microsoft Learn: [Azure Service Bus client library for .NET](https://learn.microsoft.com/dotnet/api/overview/azure/messaging.servicebus-readme) and [Authenticate to Service Bus with Microsoft Entra ID](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-authentication-and-authorization)
- Microsoft Learn: [Create a user delegation SAS with .NET](https://learn.microsoft.com/azure/storage/blobs/storage-blob-user-delegation-sas-create-dotnet) and [Prevent Shared Key authorization](https://learn.microsoft.com/azure/storage/common/shared-key-authorization-prevent)
- Microsoft Learn: [Managed identities in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/managed-identity) and [Managed identity best practice recommendations](https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations)
- Microsoft Learn: [Safe storage of app secrets in development in ASP.NET Core](https://learn.microsoft.com/aspnet/core/security/app-secrets)
