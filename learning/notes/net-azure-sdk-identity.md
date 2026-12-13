---
title: Ch 6 · The Azure SDK, passwordless identity and configuration
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath cut 40 seconds from every new tracking-api replica's start-up, after a leftover service principal won DefaultAzureCredential's chain, and stopped a test service from signing in as a developer, covering the Azure SDK for .NET design (Azure.Core clients, options, the HTTP pipeline, retries and diagnostics), client lifetimes and thread safety, the Azure.Identity credential families, DefaultAzureCredential's chain with fail-fast and resilient modes, AZURE_TOKEN_CREDENTIALS, ManagedIdentityCredential with a client ID and ChainedTokenCredential, Microsoft.Extensions.Azure registration, the Key Vault configuration provider and reload, Azure App Configuration with sentinel refresh, Key Vault references and feature flags, passwordless Azure SQL, Service Bus and Storage, and local development identity.
---

## In short

The **Azure SDK for .NET** is a family of client libraries (`Azure.Storage.Blobs`, `Azure.Messaging.ServiceBus`, `Azure.Security.KeyVault.Secrets` and many more) built on one shared core, **Azure.Core**. Learn the core once and every client behaves the same way:

1. **Clients are thread-safe and immutable.** Build each one once and share it as a singleton. Microsoft's guidance is blunt: there's no reason to build several clients with the same constructor arguments.
2. **Every call goes through a pipeline of policies**: telemetry headers, retries, authentication, logging and tracing, then the HTTP transport. Retries are on by default: **3 retries, exponential, starting at 0.8 s, capped at 1 minute, with a 100 s network timeout**.
3. **Authentication is a `TokenCredential`.** The client asks it for a token, caches the result and refreshes it before expiry. Reuse one credential instance for the whole process.

**Azure.Identity** supplies the credentials. `DefaultAzureCredential` is a pre-built **chain** that tries environment variables, workload identity, managed identity and then developer tools until one works. It's ideal on a laptop. Microsoft's current guidance for production is to **replace it with a deterministic credential**, normally `ManagedIdentityCredential` with the user-assigned identity's **client ID**. If you must keep `DefaultAzureCredential`, set **`AZURE_TOKEN_CREDENTIALS`** to `prod` or to a single credential name, such as `ManagedIdentityCredential`.

**Configuration** comes in layers. `appsettings.json` holds defaults. **Azure App Configuration** holds shared, refreshable settings and **feature flags**. **Key Vault** holds the few real secrets that are left. In a passwordless system, Azure SQL, Service Bus and Storage need no secret at all: the managed identity's token is the credential.

ParcelPath's rules after this chapter:

- **One credential object per process**, chosen once at start-up: `ManagedIdentityCredential` in every Azure environment, a short developer chain on laptops.
- **Every Azure client registered once** through `Microsoft.Extensions.Azure`, with retry and logging defaults set in one configuration section.
- **No connection string contains a password.**
- **App Configuration with a sentinel key** for refresh, Key Vault references for secrets, and a start-up budget of under 4 seconds per new replica, tested in the pipeline.

The concepts behind managed identity, tokens and Key Vault belong to the security track. This chapter recaps them in a sentence or two and links there. It concentrates on what a .NET engineer writes and configures.

## The 40-second start-up

### Wednesday 2 December: "one line to connect any service"

You'd been at ParcelPath for a day when **Prachi Naik**'s pull request was merged. Prachi was in her first year, and she'd taken on a job nobody else wanted. Forty services each had their own copy of the same Azure wiring code, written over five years in five styles. Some used connection strings with keys. Some built a new `BlobServiceClient` on every request. Some used managed identity explicitly and some didn't.

Her fix went into **`ParcelPath.Common`**, the shared library every service already referenced, as one extension method:

```csharp
builder.AddParcelPathAzure();   // the whole of the old wiring, in one line
```

Inside, it did four things, each the way the quickstarts showed:

1. `builder.Configuration.AddAzureAppConfiguration(o => o.Connect(endpoint, new DefaultAzureCredential()))`.
2. `builder.Configuration.AddAzureKeyVault(vaultUri, new DefaultAzureCredential())`.
3. `builder.Services.AddAzureClients(c => c.UseCredential(new DefaultAzureCredential()))`.
4. It rewrote SQL connection strings to `Authentication=Active Directory Default`.

It worked on every laptop and in the test environment. **Tushar Jadhav**'s platform team liked it because it removed keys from 14 services in a week. The review approved it and nobody asked a question, because it looked exactly like the documentation. By Thursday morning, 23 services had adopted it, including `tracking-api` and `carrier-gateway`.

### Thursday 3 December, 14:10: the scale-out rehearsal

Peak week starts on Tuesday 15 December, when ParcelPath expects up to **9 million tracking lookups an hour** (illustrative). **Sumedha Bhosle**, who owns the tracking API, ran a scale-out rehearsal with production settings on Thursday afternoon: a load test that ramps traffic fast enough to push `tracking-api` from 12 replicas to its maximum of 30 on Azure Container Apps.

The app inside each new replica took about **44 seconds** to start and begin listening. The week before, the same service had started in under 4. For the forty seconds in between, the existing replicas carried the load alone. p99 for tracking lookups went from about 180 ms to 2.4 s, well past the 300 ms target. The scale rule saw high concurrency and asked for still more replicas, which were also slow to become ready.

### 16:30: what the logs said

**Harshad Vyas**, ParcelPath's security engineer, turned on the Azure SDK's identity logging in staging and replayed the rehearsal. He expected to see managed identity. The `Azure-Identity` event source said something else:

```text
EnvironmentCredential.GetToken invoked
EnvironmentCredential.GetToken succeeded
DefaultAzureCredential credential selected:
  Azure.Identity.EnvironmentCredential
```

`EnvironmentCredential` is the **first** link in `DefaultAzureCredential`'s chain. It's available whenever `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET` are set, and on `tracking-api` they were. They belonged to `sp-tracking-legacy`, a service principal created in 2024 when the tracking API moved off App Service. The move had switched the code to an explicit `ManagedIdentityCredential`, but nobody removed the three variables from the Container App. For two years they were dead configuration. The secret was still valid until 2027, and the service principal still had App Configuration Data Reader, Key Vault Secrets User and a SQL user from the old days. So when the shared package switched `tracking-api` to `DefaultAzureCredential`, the chain found the leftover service principal first, and **everything worked, as the wrong identity**.

Then why was it slow? Because the two credentials get tokens in completely different ways:

- A **managed identity** token comes from the platform's local identity endpoint. The request never leaves the host.
- A **client-secret** token comes from Microsoft Entra ID's public token endpoint, over the internet. At ParcelPath that means through the hub firewall's egress.

During the scale-out, 46 new replicas started at once. Each built **four separate credential objects** (App Configuration, Key Vault, the Azure clients, and SqlClient's own chain), and each object has its own empty token cache, so each did its own authority discovery and token request. That burst of new outbound TLS connections landed on a firewall whose outbound ports were already busy with carrier API traffic. Connection attempts stalled, the credential's pipeline timed them out and retried them with backoff, and the App Configuration provider, whose initial load retries for up to **100 seconds** by default, waited patiently. Nothing failed. It was just slow, on every new replica. (Outbound port exhaustion itself is covered in [Outbound connectivity, NAT Gateway and SNAT exhaustion](#sa-m03/h-outbound-connectivity-nat-gateway-and-snat-exhaustion-q135-q142).)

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

*Four independent chains, each with an empty cache, each picking the leftover service principal, each going out through the firewall.*

You and Sumedha split the 40 extra seconds roughly like this (illustrative, from the replayed logs):

```mermaid
pie title Extra start-up time per new replica, illustrative
  "Entra token requests stalled at egress and retried" : 26
  "Key Vault provider reading 230 secrets" : 8
  "App Configuration start-up retries" : 4
  "SqlClient Active Directory Default, its own chain" : 2
```

*No single step was slow enough to be obvious. Together they cost forty seconds on every new replica.*

The Key Vault line deserves a note. The provider loads **every** secret in the vault, 230 of them (illustrative), most of which `tracking-api` never read, because over the years the vault had become a configuration store.

### Friday 4 December, 09:40: the identity that wasn't a service

On Friday morning, Harshad brought a second finding to your desk. He'd been reviewing Microsoft Entra sign-in logs for the test environment, looking for anything odd before peak. One user account, belonging to a developer on the carrier integrations team, signed in through the Azure CLI's application every hour or so, from a single IP address, day and night, including the days that developer had been on leave.

The IP belonged to `vm-contract-test-01`, the long-lived test VM where **Yatin Shirodkar**'s team runs `carrier-gateway` against carrier sandboxes. It has to be a VM because one carrier's sandbox only accepts traffic from an allow-listed static IP.

The chain of events took an hour to reconstruct:

1. Months earlier, the developer had debugged a sandbox problem on the VM and run `az login`. The CLI kept its refresh token on disk.
2. In November, the VM was rebuilt from a new image by a script that didn't re-enable its system-assigned managed identity.
3. On Thursday, `carrier-gateway` adopted the new `ParcelPath.Common` wiring. `DefaultAzureCredential` found no environment variables, no workload identity and no managed identity on the VM, moved on, found the Azure CLI login, and used it.

Everything worked. Tests passed. And `carrier-gateway` in the test environment was now acting as a person. That person had broad roles in the test subscription and, for an old support rota, **Storage Blob Data Reader on the production `label-print` storage account**. Test code could read production shipping labels, with names and addresses on them, and the audit trail would blame a developer who wasn't even at work.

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
    15.00 : review with Shirish, rules agreed
```

*Two symptoms, one cause: the code didn't say who it was, so the environment decided.*

### What the review found

On Friday afternoon you ran a blameless review with **Shirish Kamble**, the CTO, Prachi, Tushar, Harshad, Sumedha and Yatin. Prachi expected to be blamed. She wasn't, and you said so at the start: her change did exactly what the official quickstarts do, it removed keys from 14 services, and nothing in ParcelPath's process asked "which identity will this use in production?" The leftover variables were two years older than her change. The system allowed it, so the system needed to change.

The findings:

1. **The credential was chosen by the environment, not by the code.** In production, leftover variables picked a service principal with a secret; in test, a missing identity picked a person. Microsoft's own guidance says to replace `DefaultAzureCredential` with a deterministic credential once an app is deployed.
2. **Four credential objects, four caches, four token requests** per replica. Every consumer created its own.
3. **Start-up had no budget.** Nobody measured time-to-ready, and the App Configuration provider's generous retry turned a problem into silent slowness.
4. **Dead identity configuration wasn't dead.** Nobody owned the cleanup of `sp-tracking-legacy` after the 2024 move, and its secret was still valid.
5. **Key Vault was used as a configuration store.** 230 secrets loaded at start-up, mostly not secrets at all.
6. **People had standing access to production data**, and **test environments drifted**: a rebuilt VM silently lost its identity, the same failure as [a recreated scale set losing its managed identity](#sa-m18/h-q898-recreated-scale-set-loses-its-managed-identity).

The target you agreed with Shirish, to be in place before Tuesday 15 December:

- **Explicit identity**: every deployed service uses `ManagedIdentityCredential` with its user-assigned client ID; developer credentials exist only when `ASPNETCORE_ENVIRONMENT` is `Development`.
- **One credential, one registration**: `ParcelPath.Common` builds one credential and hands the same instance to every consumer.
- **A start-up budget**: new replicas ready in **under 4 seconds**, measured in the pipeline.
- **No service principal secrets on any Azure-hosted service**: `sp-tracking-legacy` deleted, and a policy check that fails a deployment carrying `AZURE_CLIENT_SECRET`.
- **Settings in App Configuration, secrets in Key Vault**, with only the secrets that remain after going passwordless.
- **Guardrails**: an architecture test that fails the build if `DefaultAzureCredential` appears outside development code, and a policy check on test VMs' identities.

Prachi asked to own the fix to her own change. That was the right call, and the rest of this chapter is what she built.

## How it works under the hood

### The Azure SDK for .NET in one picture

Think of Azure.Core as a postal service that every Azure client library shares. Each library is a different counter (Blob, Service Bus, Key Vault), but behind the counters there's one sorting office with the same rules: stamp it, retry if it bounces, show your ID, log it, trace it, send it.

The parts every library shares:

| Part | What it is | Why you care |
|---|---|---|
| **Client** | `BlobServiceClient`, `SecretClient`, `ServiceBusClient` | Thread-safe and immutable. One per set of constructor arguments, shared. |
| **Options** | A subclass of `ClientOptions`, such as `BlobClientOptions` | Retry, diagnostics, transport and service API version. Captured when the client is built. |
| **Pipeline** | An ordered list of `HttpPipelinePolicy` objects | Where retries, authentication, logging and tracing happen. You can add your own policies. |
| **Credential** | A `TokenCredential` from Azure.Identity | Supplies bearer tokens; the pipeline caches and refreshes them. |
| **`Response<T>`** | The result plus the raw response | `GetRawResponse()` gives status, headers and the request ID. |
| **`RequestFailedException`** | Thrown for service errors | Carries `Status` and `ErrorCode`, which is what you branch on. |
| **Pageable and LRO types** | `AsyncPageable<T>` and `Operation<T>` | Paging and long-running operations look the same in every library. |

The AMQP-based libraries, **Service Bus and Event Hubs**, follow the same design rules but don't use the HTTP pipeline: they hold a long-lived AMQP connection and have their own retry options (`ServiceBusRetryOptions`, with a per-attempt `TryTimeout`). Keep that in mind when you set "global" retry defaults; check the current docs for which options each library honours.

### Client lifetimes and thread safety

A client object is cheap to call and relatively expensive to build. Construction creates the pipeline, resolves options and, for AMQP clients, eventually opens a connection. All Azure SDK HTTP clients share one internal `HttpClient` by default, so you don't get socket exhaustion from them the way you do from `new HttpClient()` per request. You do get:

- **Repeated token requests** if each new client also gets a new credential. A high-volume app that doesn't reuse credentials can be throttled by Microsoft Entra ID with HTTP 429, which Microsoft warns can lead to outages. [Q854](#sa-m18/h-q854-new-confidential-client-per-call-throttles-token-requests) is the same failure with MSAL.
- **Repeated AMQP connections** for `ServiceBusClient`. Each one is a real connection to the namespace, with a handshake and a link per sender or receiver.
- **Wasted allocations** on every request.

The rules ParcelPath adopted:

1. **Clients are singletons.** `BlobServiceClient`, `SecretClient`, `ServiceBusClient`: one each per target, registered in DI.
2. **Sub-clients are cheap.** `GetBlobContainerClient(...)` and `GetBlobClient(...)` just build a URL on the shared pipeline. Create them per call if that reads better.
3. **Senders and receivers live long.** A `ServiceBusSender` for a queue should be created once and reused. `Microsoft.Extensions.Azure` can register them as named clients.
4. **Disposal belongs to the container.** `ServiceBusClient` is `IAsyncDisposable`, and the DI container disposes it at shutdown, which closes the connection cleanly.
5. **Models aren't thread-safe.** Clients are; the `BlobItem` or `ServiceBusMessage` you got back is not. Don't share mutable models across threads.

> **Watch out!** A singleton client captures its options and credential when it's built. If you change retry settings in configuration and expect them to apply without a restart, they won't. That's usually what you want: client behaviour shouldn't change mid-flight.

### The pipeline: policies, retries and timeouts

Every HTTP-based call flows through the pipeline. You can add your own policy either **per call** (once per logical operation) or **per retry** (once per attempt).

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

*A request goes down the list and the response comes back up it. Retries re-run everything after the retry policy, including authentication.*

The defaults in `RetryOptions`, from the Azure.Core source:

| Property | Default | Meaning |
|---|---|---|
| `MaxRetries` | 3 | Attempts after the first |
| `Delay` | 0.8 s | Base delay, doubled each time in exponential mode, with jitter |
| `MaxDelay` | 1 minute | Cap on the delay when the service sends no `Retry-After` |
| `Mode` | `Exponential` | Or `Fixed` |
| `NetworkTimeout` | 100 s | Per network operation, per attempt |

Two things make these defaults dangerous on a hot path:

1. **The 100 s network timeout is per attempt.** With three retries, a single hung blob read can take minutes. On the tracking API, whose p99 target is 300 ms, a call to Storage must fail in about a second so the caller can fall back.
2. **Retries multiply.** If your own code wraps the SDK call in a Polly retry, and the SDK retries three times inside it, one call becomes up to 16 attempts. The general maths is in [Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter); the .NET side of resilience pipelines is in [Chapter 5](#net-http-resilience).

ParcelPath's rule: **the SDK owns retries for SDK calls.** Tune `MaxRetries`, `Delay` and `NetworkTimeout` per client in configuration, and put a single overall timeout around the operation with a `CancellationToken`. Don't stack a second retry layer around an SDK client.

> **Aha!** The SDK honours `Retry-After` from the service. Key Vault, Storage and App Configuration send it when they throttle you. That's why the SDK's retry is usually better than one you write: it knows when the service has asked it to wait.

### Diagnostics: logs, traces and the request ID

The SDK writes logs to `EventSource`s named like `Azure-Core`, `Azure-Identity` and `Azure-Messaging-ServiceBus`. Two ways to see them:

- **In ASP.NET Core**, `AddAzureClients` registers `AzureEventSourceLogForwarder`, which forwards those events into `ILogger`. You control the level with the normal `Logging:LogLevel` keys. SDK `Verbose` maps to `Debug`, and `Informational` to `Information`.
- **Anywhere else**, create an `AzureEventSourceListener`, for example `AzureEventSourceListener.CreateConsoleLogger()`, and keep it alive for as long as you want logs.

`DiagnosticsOptions` on every client controls what's logged:

- **`IsLoggingContentEnabled`** is off by default; by default only the URI and headers are logged. Turn it on only in a debugging session, never in production: bodies contain data.
- **`LoggedHeaderNames` and `LoggedQueryParameters`** are allow-lists; everything else shows as `REDACTED`. Add `x-ms-request-id` and `x-ms-client-request-id` so support cases can be traced. Adding `"*"` disables redaction, which is how SAS signatures end up in logs.

For **tracing**, the SDK emits `Activity` spans through `ActivitySource`s named `Azure.*`. Add `.AddSource("Azure.*")` to your OpenTelemetry tracer. Most libraries released since late 2023 emit spans by default; the **messaging libraries still need the experimental switch** `Azure.Experimental.EnableActivitySource` (or the `AZURE_EXPERIMENTAL_ENABLE_ACTIVITY_SOURCE` environment variable). Check the current docs before relying on either. The OpenTelemetry pipeline itself, sampling and the Azure Monitor distros are taught in [OpenTelemetry end to end](#sre-otel).

> **Try this yourself:** In a scratch console app, create a `SecretClient` with `new AzureCliCredential()`, add `using var listener = AzureEventSourceListener.CreateConsoleLogger(EventLevel.Verbose);`, and call `GetSecretAsync` for a secret that doesn't exist. Read the output from top to bottom: request, 401 challenge, token acquisition, retry with the token, 404. You've just watched the whole pipeline.

### TokenCredential and the token cache

Every credential in Azure.Identity derives from `TokenCredential`, which has one job: `GetTokenAsync(TokenRequestContext, CancellationToken)` returns an `AccessToken` for the requested scope, such as `https://storage.azure.com/.default`. The token has an `ExpiresOn` and a `RefreshOn`.

What happens in a real call:

1. The client's **bearer token policy** asks the credential for a token the first time.
2. The policy **caches** the token, and refreshes it in the background once `RefreshOn` passes, before it expires. Requests keep flowing with the old token while the refresh runs.
3. The credential itself has a second cache, managed by MSAL for most credential types. **Reusing the same credential instance** across clients means one token per scope per process, not one per client.

If you call `GetTokenAsync` yourself (for SqlClient's callback, or for an HTTP API that isn't an Azure SDK client), you take on some of that job: call `GetTokenAsync` each time you need a token and let the credential's cache answer, or observe `RefreshOn` and refresh proactively. Never cache a token behind a `Lazy` that blocks request threads, which is exactly the stall in [Q402](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

> 🔗 **Deep dive:** what's inside the token (audience, issuer, `oid`, expiry and signature) and how a service validates it is in [Tokens under the hood](#sec-tokens). The grant a managed identity effectively performs, client credentials, is in [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user).

### Azure.Identity: the credential families

Managed identity is an Entra identity that Azure attaches to your compute, so the platform can hand your code tokens without any secret. The concept, system-assigned versus user-assigned, and the local token endpoint on App Service and Container Apps are covered in [Managed identities and Key Vault](#sec-managed-identity). Here's the .NET view of the credential types you'll meet:

| Family | Credentials | Use at ParcelPath |
|---|---|---|
| **Deployed service** | `ManagedIdentityCredential`, `WorkloadIdentityCredential` | Every Azure-hosted service. Workload identity only if a service moves to AKS. |
| **Application secret or certificate** | `ClientSecretCredential`, `ClientCertificateCredential`, `ClientAssertionCredential`, `EnvironmentCredential` | Only off Azure where federation is impossible. Prefer a certificate, ideally in hardware, to a secret. |
| **Developer tools** | `VisualStudioCredential`, `VisualStudioCodeCredential`, `AzureCliCredential`, `AzurePowerShellCredential`, `AzureDeveloperCliCredential` | Laptops only. They reuse a person's sign-in from that tool. |
| **Interactive** | `InteractiveBrowserCredential`, the broker (WAM on Windows via `Azure.Identity.Broker`), `DeviceCodeCredential` | Desktop tools and scripts, never services. |
| **Composite** | `DefaultAzureCredential`, `ChainedTokenCredential` | A chain you inherit, or one you build. |

Three facts about `ManagedIdentityCredential` matter for .NET code:

- **Name the identity.** If a resource has a user-assigned identity, pass its client ID with `ManagedIdentityId.FromUserAssignedClientId(clientId)`. Newer versions deprecate the older string-based constructors in favour of `ManagedIdentityId`; check the version you're on. Without a client ID, the credential asks for the system-assigned identity, which may not exist or may be a different identity with different roles.
- **It retries in production mode.** Used directly, it retries up to **five times with exponential backoff starting at 0.8 s** (configurable through `ManagedIdentityCredentialOptions.Retry`). That's what you want when a new replica's identity endpoint is slow to answer.
- **Role changes aren't instant.** Tokens are cached by your process and by the platform, so a newly granted role can take a while to apply. Grant roles in IaC before the app starts. The detail is in [Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes).

### DefaultAzureCredential, link by link

`DefaultAzureCredential` is like a hotel receptionist who tries every key on the ring until one opens the door. Helpful when you've lost track of which key you have; worrying when the door opens and you don't know which key did it.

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

The chain has changed between versions: `VisualStudioCodeCredential` was dropped and later reintroduced, `SharedTokenCacheCredential` was removed in 1.15.0, and the broker joined in 1.16.0. So "what does `DefaultAzureCredential` do?" depends on a package version, which is one more reason not to depend on it in production.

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

*The leftover service principal sits in front of the managed identity in the queue. The chain stops at the first link that works, and it worked, slowly and as the wrong identity.*

One subtlety from the Azure.Identity source: the chain only moves on when a link reports itself **unavailable**. If a link is available but fails, for example because the leftover secret has expired, `DefaultAzureCredential` stops and throws rather than trying managed identity. So a leftover service principal turns into one of three things: the wrong identity (secret valid), an outage (secret expired), or a slow start (as at ParcelPath). None of them is managed identity.

Learn names three reasons to avoid the chain in production: **debugging is hard** (you need logs to see which link failed), **probing costs time**, and **behaviour is unpredictable** because environment variables or a tool sign-in on the host change which link wins. Learn's own example is ParcelPath's test VM almost exactly: managed identity silently stops working, someone has run `az login`, and the app carries on as that person.

> 🔗 **Deep dive:** the security track's view of the same chain, including a leftover `AZURE_CLIENT_SECRET` quietly winning over the managed identity, is in [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and [Q30 in the security interview bank](#sec-interview-tier2/h-q30-what-are-the-pitfalls-of-defaultazurecredential-in-production).

### Fail-fast mode and resilient mode

This is the other way the chain bites, and the reason you shouldn't just delete the leftover variables and keep `DefaultAzureCredential`. `ManagedIdentityCredential` behaves differently depending on how you reach it:

| Mode | How you get it | Behaviour | Built for |
|---|---|---|---|
| **Fail fast** | `DefaultAzureCredential` without `AZURE_TOKEN_CREDENTIALS`, or with it set to anything other than `ManagedIdentityCredential` | No retries; a failure or short timeout on the first attempt means "unavailable", and the chain moves on | A laptop, where there's no managed identity and you want the chain to reach your CLI sign-in quickly |
| **Resilient** | `ManagedIdentityCredential` directly; a `ChainedTokenCredential` containing it; or `DefaultAzureCredential` with `AZURE_TOKEN_CREDENTIALS=ManagedIdentityCredential` (Azure.Identity 1.16.0 or later) | Up to five retries, exponential backoff from 0.8 s | Production, where the identity endpoint may be slow for a moment |

So the very feature that makes `DefaultAzureCredential` pleasant on a laptop, fast failure of managed identity, makes a deployed service fragile: a slow first answer from the identity endpoint on a brand-new replica sends the chain on to the developer tools, and either fails or, on a host where someone has signed in to a tool, succeeds as that person. ParcelPath fixed the leftover variables and the fail-fast behaviour in one move, by naming the credential.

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

*Same endpoint, same slow first answer. The direct credential waits a moment and succeeds; the chain gives up on managed identity and goes looking elsewhere.*

### Making the choice deterministic

You have four options, in order of preference for a deployed service:

1. **`ManagedIdentityCredential` directly**, with `ManagedIdentityId.FromUserAssignedClientId(...)`. One credential, one identity, resilient mode, one clear error message when it's wrong. It never reads `AZURE_CLIENT_SECRET`, so leftover service principal variables can't hijack it. This is what Microsoft's best-practice page shows and what ParcelPath chose.
2. **`ChainedTokenCredential`** that you build yourself, when you genuinely need a fallback, for example `WorkloadIdentityCredential` then `ManagedIdentityCredential` during a move from Container Apps to AKS. Order it from most to least used. A chain you wrote is a chain you can read.
3. **`DefaultAzureCredential` restricted by `AZURE_TOKEN_CREDENTIALS`.** On `tracking-api`, `ManagedIdentityCredential` here would have removed `EnvironmentCredential` from the chain and made the leftover variables harmless. Set it to `prod` to drop every developer tool (Azure.Identity 1.14.0 or later), or to a single credential name such as `ManagedIdentityCredential` (1.15.0 or later; resilient mode from 1.16.0). The comparison is case-insensitive. To make the variable **required**, use the constructor that takes an environment variable name, `new DefaultAzureCredential(DefaultAzureCredential.DefaultEnvironmentVariableName)` (added in 1.16.0, shape only; check the current docs): it fails at start-up if the variable is missing or invalid, rather than quietly walking the whole chain. This option is useful when a library you don't control insists on `DefaultAzureCredential`.
4. **`DefaultAzureCredential` with `Exclude...` options.** It works, but once you exclude more than two or three credentials, a `ChainedTokenCredential` says the same thing in less code.

> **Interview tip:** "Is `DefaultAzureCredential` OK in production?" is a favourite question, and "never" is a weaker answer than the real one. Say that Microsoft recommends a deterministic credential once deployed, explain fail-fast versus resilient mode, and offer `AZURE_TOKEN_CREDENTIALS=ManagedIdentityCredential` with the required-variable constructor as the fallback when a library forces the chain on you.

The latest stable Azure.Identity at the time of writing is 1.21.0 (April 2026), which moved the Azure.Identity types into Azure.Core behind type forwards; the changelog calls that non-breaking. Version 1.18.0 also added an **experimental** way to configure credentials from `IConfiguration` sections. It's interesting, but experimental, so ParcelPath doesn't use it in services yet. Check NuGet and the changelog before you pin a version.

### Registering clients with Microsoft.Extensions.Azure

`Microsoft.Extensions.Azure` is the glue between the Azure SDK and ASP.NET Core's DI, configuration and logging. `AddAzureClients` does four useful things:

1. **Registers each client as a singleton**, built lazily on first use.
2. **Shares one credential** across every client, through `UseCredential`.
3. **Binds options from configuration**: `ConfigureDefaults(section)` applies a shared `Retry` and `Diagnostics` block to every client; a per-client section sets the endpoint and anything else.
4. **Forwards SDK logs to `ILogger`** through `AzureEventSourceLogForwarder`.

It also supports **named clients** through `IAzureClientFactory<TClient>`: register one `ServiceBusSender` per queue with `.WithName("label-requests")`, then ask the factory for it by name. That's the clean way to keep long-lived senders without writing your own cache.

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

*One credential, one place for defaults, one instance of each client.*

> **Watch out!** The configuration providers, App Configuration and Key Vault, run while the configuration is being built, **before** the DI container exists. They can't get the credential from DI. That's why Prachi's original package created new credentials for them. The fix is to build the credential first, as a plain object, and pass the same instance both to the providers and to `UseCredential`.

### Key Vault as a configuration source

The Key Vault configuration provider (`Azure.Extensions.AspNetCore.Configuration.Secrets`) reads secrets from a vault and adds them to `IConfiguration`. Secret names can't contain `:`, so it maps `--` to `:`: a secret named `Carriers--RoyalPost--ApiKey` becomes `Carriers:RoyalPost:ApiKey`. Arrays use numeric segments, `--0--`, `--1--`.

What it does, and what it doesn't:

- **It loads every secret in the vault** at start-up, unless a custom `KeyVaultSecretManager` filters them with `Load`. Disabled secrets are never included; **expired secrets are included by default**, so filter on `ExpiresOn` if that matters to you.
- **It doesn't reload by default.** Secrets are cached for the app's lifetime. Set `AzureKeyVaultConfigurationOptions.ReloadInterval` to poll, or call `IConfigurationRoot.Reload()`.
- **Microsoft says use one vault per app per environment.** Prefixes in a shared vault are for versioning within one app, not for sharing a vault between apps or environments.

Each reload lists the vault and reads secrets again. With 40 services, many replicas and a short interval, that adds up against Key Vault's service limits; ParcelPath's on-sale cousin of that failure is [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale). And a reload only helps code that reads configuration again: `IOptionsMonitor<T>` sees the new value, `IOptions<T>` never does, and a value copied into a field at start-up stays stale. Rotation that doesn't break callers needs two valid credentials at once, as in [two alternating credentials](#sa-m19/h-q902-two-alternating-credentials-for-zero-downtime-rotation).

> 🔗 **Deep dive:** the vault itself (RBAC as the default access model, soft delete, purge protection, near-expiry events and rotation) is covered in [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist), and the control-plane API retirement in [Q904](#sa-m19/h-q904-key-vault-api-retirement-and-the-rbac-default).

### Azure App Configuration: settings, sentinel and refresh

Azure App Configuration is a managed key-value store for settings and feature flags, with labels (ParcelPath uses one per environment), snapshots and geo-replicas. The service-level overview is in [Azure App Configuration](#azs-observability-devops/h-azure-app-configuration), and the Kubernetes provider in [Azure App Configuration and the Kubernetes provider](#k8s-secrets-config/h-azure-app-configuration-and-the-kubernetes-provider). In .NET you use the configuration provider, `Microsoft.Extensions.Configuration.AzureAppConfiguration` (8.6.1 at the time of writing):

- **`Connect(endpoint, credential)`** with the **App Configuration Data Reader** role. Don't use the connection string, which contains an access key.
- **`Select(keyFilter, labelFilter)`** loads a subset. Later `Select` calls win on overlapping keys, so select the unlabelled defaults first and the environment label second.
- **`ConfigureRefresh`** opts keys into refresh. Nothing refreshes unless you register something: either **`RegisterAll()`**, which watches every selected key, or **`Register("Sentinel", refreshAll: true)`**, which watches one key and reloads everything when it changes. The default refresh interval is **30 seconds**.
- **Refresh is pulled, not pushed.** In ASP.NET Core, `app.UseAzureAppConfiguration()` adds a middleware that calls `TryRefreshAsync` on incoming requests, at most once per interval. A background worker with no HTTP requests must call `TryRefreshAsync` itself. If a refresh fails, the app keeps the last good values.
- **Start-up retries are time-based.** The initial load retries for up to **100 seconds** by default (`ConfigureStartupOptions`, `Timeout`). That's what turned ParcelPath's credential problem into silent slowness rather than a fast, visible failure.
- **Key Vault references** are App Configuration keys whose value points at a Key Vault secret. The provider resolves them through `ConfigureKeyVault`, using a registered `SecretClient` or `SetCredential`. If the app loads a reference without Key Vault configured, it throws at start-up. `SetSecretRefreshInterval` re-reads secrets even when App Configuration hasn't changed, with a minimum of one minute.
- **Health checks and tracing**: `AddHealthChecks().AddAzureAppConfiguration()` reports unhealthy when the last load or refresh failed, and the provider emits an `ActivitySource` named `Microsoft.Extensions.Configuration.AzureAppConfiguration`.

Why a sentinel? Imagine Devika's team changing three related settings for a retailer: the endpoint, the timeout and the batch size. With `RegisterAll`, a replica might refresh after the first change and run for 30 seconds with a new endpoint and an old timeout. With a sentinel, the operator changes all three and then bumps `TrackingApi:Sentinel`. Every replica reloads all three together on its next refresh.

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

1. **Change-token leaks.** Code that subscribes to `IOptionsMonitor<T>.OnChange` in a scoped service and never disposes the registration leaks one listener per request. That's [Q978](#sa-m20/h-q978-config-refresh-leaks-change-token-registrations), and it shows up only after refresh is turned on.
2. **Configuration isn't a deployment.** A value change goes to all 40 services within a refresh interval, with no canary. For risky changes, use labels plus a snapshot, or a feature flag with a gradual rollout, and treat the change like a release. The governance question across many services is in [Q54 of the patterns interview bank](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services).

### Feature flags with Microsoft.FeatureManagement

Feature flags are stored in App Configuration and evaluated by the **Microsoft.FeatureManagement** library (`Microsoft.FeatureManagement.AspNetCore` 4.8.0 at the time of writing). Feature flags aren't loaded unless you call **`UseFeatureFlags()`**; once you do, they refresh automatically every 30 seconds by default, without a `ConfigureRefresh` call.

The pieces:

- **`AddFeatureManagement()`** registers `IVariantFeatureManager`. Call `IsEnabledAsync("RetailerWebhooksV2", ct)` in code, or gate a minimal API endpoint or controller.
- **Feature filters** decide "on for whom": built-in filters include a percentage filter, a time-window filter and a **targeting** filter (named users and groups plus a percentage rollout). Targeting needs a targeting context, usually built from the authenticated caller; in ASP.NET Core you add it with `WithTargeting()`. Filter names and setup are shape only; check the current docs.
- **Variants** return a value rather than on or off, for A/B tests or configuration per audience.
- **Telemetry**: the provider can add the flag's allocation and ETag to evaluation events, so you can see which flag state a request saw.

**Devika Menon**, who owns retailer integrations, wanted to switch three large retailers to a new webhook format during peak without a deployment. The flag `RetailerWebhooksV2` uses targeting with those retailers' tenant IDs as a group, and 0% for everyone else. If the new format misbehaves, turning the flag off reaches every replica within one refresh interval.

> **Mini-challenge:** Devika asks for the flag to flip "instantly" on every replica. The refresh interval is 30 seconds and tracking-api runs up to 30 replicas at peak. What do you tell her, and what would you change if 30 seconds really isn't good enough?
>
> <details><summary>Answer</summary>
>
> A flag change reaches each replica on that replica's next refresh after the interval passes, so the worst case is about one interval plus the gap until the next request (or the worker's own refresh loop). "Instantly" isn't available from a pull model. If 30 seconds is too slow, first ask why: a kill switch for a misbehaving retailer can tolerate 30 seconds; a security block probably belongs in the API gateway instead. You could shorten the flag refresh interval for that one service, but every replica then polls App Configuration more often, which costs requests against the store's limits. App Configuration can also publish change events through Event Grid for push-style refresh; check the current docs for the .NET pattern. The honest answer is "within about 30 seconds, and here is the runbook".
>
> </details>

The general design of feature flags (kill switches, release toggles, flag debt) is taught in [Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code), and their role in schema changes in [Feature flags and deploy ordering](#db-schema-migrations/h-feature-flags-and-deploy-ordering).

### Passwordless connections: Azure SQL, Service Bus and Storage

Going passwordless means the service authenticates with its managed identity's token, and the data service authorises it with a role. The connection "string" becomes configuration you can commit, because it contains nothing secret. The per-service audiences, roles and "turn off local auth" switches are tabulated in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). The .NET side:

**Azure SQL Database** with `Microsoft.Data.SqlClient`:

- **Use a specific mode in production**: `Authentication=Active Directory Managed Identity;User ID=<client-id>`. Microsoft's SqlClient docs warn that `Active Directory Default` can make the first connection slow, because it walks the chain, and that the selected identity can change when host configuration changes.
- **SqlClient 7.0 split the package.** Entra modes now need **`Microsoft.Data.SqlClient.Extensions.Azure`** alongside the core driver, at a matching version. Without it, an `Active Directory ...` connection string fails because no provider is registered. Add the package explicitly when you upgrade; EF Core users get the driver transitively, so check what your EF Core provider version brings in.
- **Or bring your own token** with `SqlConnection.AccessTokenCallback` (SqlClient 5.2 or later). It lets you use the process's single credential. Two rules from the SqlClient docs: **the callback delegate is part of the connection-pool key**, so reuse one static delegate, or each new closure gets its own pool; and **never pick a different identity inside a shared callback** based on request state, or a pooled connection can be handed back under the wrong identity.
- **Database users** are contained users created `FROM EXTERNAL PROVIDER` for each identity, as in [Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity).

**Service Bus**: `new ServiceBusClient("sb-parcelpath-prod.servicebus.windows.net", credential)`, or `AddServiceBusClientWithNamespace(...)` in `AddAzureClients`. Roles are **Azure Service Bus Data Sender** and **Data Receiver**, scoped to the queue or topic. The messaging behaviour (PeekLock, sessions, settlement) is in [Azure Service Bus](#messaging-service-bus).

**Storage**: `new BlobServiceClient(new Uri("https://stlabelsprod.blob.core.windows.net"), credential)`, with **Storage Blob Data Contributor** on the one container the service writes. When a retailer's browser needs to download a label directly, don't hand out an account-key SAS. Ask Storage for a **user delegation key** with the identity's token and sign a short-lived **user delegation SAS** with it. That keeps working after shared-key access is switched off on the account.

> **Aha!** Once every client uses a token, you can switch off key-based "local" authentication on SQL (Entra-only), Service Bus and Storage. Only then does a leaked connection string become worthless. Code changes alone don't close the door; the platform switch does.

### Local development identity

A developer's laptop has no managed identity. The developer is the identity, and that's fine, as long as it stays on the laptop:

- **Sign in once with a tool** the credential can reuse: `az login`, `azd auth login`, Visual Studio's account settings, or VS Code with the broker package. On Windows, the broker credential can use the account signed in to the operating system.
- **Build a short chain for development**, such as `ChainedTokenCredential(new AzureCliCredential(), new VisualStudioCredential(), new AzureDeveloperCliCredential())`, or use `DefaultAzureCredential` with `AZURE_TOKEN_CREDENTIALS=dev`, which drops the deployed-service credentials and so skips the managed identity probe.
- **Grant data roles to a developer group on development resources only.** ParcelPath's `grp-parcelpath-devs` has Storage Blob Data Contributor and App Configuration Data Reader on the dev resources, and **no data roles anywhere in production**. Production data access goes through just-in-time elevation, as described in [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).
- **Local secrets** that can't be avoided (a carrier sandbox key) go in user secrets (`dotnet user-secrets set ...`), never in `appsettings.Development.json`.
- **Emulators** (Azurite for Storage, the Service Bus emulator, a SQL container) need no identity at all, and running them together is what Aspire is for, in [Chapter 8](#net-aspire).

> **Watch out!** Developer credentials are **user** identities. If one ever works in a deployed environment, a person's access is being used by a service, as on `vm-contract-test-01`. The guard is in code (developer credentials only in `Development`) and in the platform (no developer has production data roles).

## Boundaries, trade-offs and anti-patterns

### When to use it

- **`ManagedIdentityCredential` with a user-assigned client ID** for every service on App Service, Functions, Container Apps or a VM. `WorkloadIdentityCredential` on AKS.
- **`Microsoft.Extensions.Azure`** for every ASP.NET Core or worker service that uses more than one Azure client. It gives you singletons, one credential, configuration-bound options and logging in one place.
- **App Configuration** for settings shared across services or changed without a release, and for feature flags. One store per environment, or labels per environment if you accept the shared blast radius.
- **The Key Vault provider** for a service with a handful of secrets and no App Configuration. **Key Vault references through App Configuration** once you use App Configuration, so there's one refresh model.
- **Passwordless connections** for every Azure data service that supports Entra auth, followed by switching local auth off.
- **`AZURE_TOKEN_CREDENTIALS`** as a guard when a library or tool insists on `DefaultAzureCredential`.

### When NOT to use it

- **Unrestricted `DefaultAzureCredential` in a deployed environment.** It's slow when managed identity hiccups, and it can succeed as the wrong identity.
- **A credential per client, per provider or per request.** Every new instance is a new token cache and a new walk.
- **Key Vault as a configuration store.** Non-secret settings in a vault cost start-up time, reload traffic and audit noise. Keep the vault for secrets.
- **Short reload or refresh intervals "to be safe".** Every replica polls; 30 replicas polling every five seconds is a lot of requests for values that change weekly.
- **`RegisterAll` for related settings that must change together.** Use a sentinel.
- **Your own retry policy wrapped around an SDK client.** The SDK already retries and honours `Retry-After`.
- **`Active Directory Default` in a production SQL connection string.**
- **Feature flags as permanent configuration.** A flag that's been 100% on for three months is dead code with a network dependency. Remove it.

### Hard boundaries and costs

- **Token caching delays role changes.** Grant before deploying; revoke and also isolate in an incident.
- **Every refresh and reload is a request.** App Configuration and Key Vault both have request limits per store or vault; check the current limits for your tier and size refresh intervals from them.
- **The start-up path depends on two services.** If App Configuration is down at start-up, new replicas don't start, or start with defaults if you mark the source optional. Decide which, deliberately, and use geo-replicas for the store.
- **Configuration providers run before DI.** Anything they need, the credential included, must be built by hand.
- **SqlClient's callback is a pool key.** A new delegate per connection means a new pool per connection.
- **The Azure.Identity chain changes between versions.** Pin the package and read the changelog on upgrade.
- **Messaging libraries' tracing is still behind an experimental switch.** Check before you rely on end-to-end traces through Service Bus.

> **How to choose:** In every deployed environment, build one `ManagedIdentityCredential` with the service's user-assigned client ID, before anything else in `Program.cs`. Pass it to App Configuration, Key Vault references, `AddAzureClients` and SqlClient. Use App Configuration with labels and a sentinel for settings and flags; keep Key Vault for the secrets that survive going passwordless; switch off local auth on every data service. On laptops, a short developer chain or `AZURE_TOKEN_CREDENTIALS=dev`, with roles only on dev resources.

## Templates, checklists and commands

### Template 1: the service identity record

Every service's README carries this table, and the pull request template asks whether it changed. It's how "which identity does this service use?" gets a one-line answer.

| Field | tracking-api, production |
|---|---|
| Identity | User-assigned `id-tracking-api-prod`, client ID in `Identity:ClientId` |
| Credential in code | `ManagedIdentityCredential`, resilient mode |
| `AZURE_TOKEN_CREDENTIALS` | `ManagedIdentityCredential` (guard for libraries that use the chain) |
| App Configuration | Data Reader on `appcs-parcelpath-prod`, label `prod` |
| Key Vault | Secrets User on `kv-tracking-prod`, 3 secrets |
| Azure SQL | Contained user, `db_datareader`, `EXECUTE` on schema `track` |
| Service Bus | Data Sender on queue `tracking-events` |
| Storage | none |
| Local auth off on targets | SQL Entra-only, Service Bus, Storage: yes |
| Start-up budget | Ready in under 4 s, tested in the pipeline |
| Owner | Sumedha Bhosle |

### Template 2: the configuration layering contract

Later layers override earlier ones. Write the order down once, because it's the first question in every "why is this value wrong?" incident.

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

The rehearsal showed nobody knew where start-up time went. ParcelPath now logs each phase with a `Stopwatch` and checks it in the pipeline's scale-out test ([Chapter 9](#net-azure-devops) runs it; [Chapter 7](#net-hosting-aot) covers image and runtime start-up).

| Phase | Budget | Measured after the fix |
|---|---|---|
| Runtime and host start | 1.0 s | 0.7 s |
| First token, managed identity | 0.5 s | 0.2 s |
| App Configuration load, including Key Vault references | 1.2 s | 0.8 s |
| DI build and options validation | 0.3 s | 0.2 s |
| First SQL connection and warm-up query | 0.8 s | 0.5 s |
| Readiness probe passes | under 4 s total | about 2.6 s |

The figures are illustrative; the habit isn't. Set `ConfigureStartupOptions` `Timeout` far below the 100-second default (ParcelPath uses 10 seconds), so a real outage fails fast and visibly instead of hiding inside 100 seconds of retries. The replica then restarts and the readiness probe keeps traffic away from it.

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

To see which credential a service actually used, turn the `Azure.Identity` log category up to `Information` for one replica and look for the line that starts `DefaultAzureCredential credential selected:`. If that line exists in a deployed service at all, the service is still using the chain.

KQL over Microsoft Entra sign-in logs, for the pattern Harshad spotted: a user account signing in through a developer tool's application, non-interactively, from a server address (table and column names are shape only; check the current schema in your workspace):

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

### 1. The credential, chosen once

Prachi's rewrite of the Azure wiring in `ParcelPath.Common` starts with a credential factory. It runs first in `Program.cs`, before configuration providers are added.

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

The test environment uses the managed identity branch too. That's the line that would have stopped `carrier-gateway` on the test VM: with no identity attached, it fails at start-up with a clear message instead of finding someone's CLI login.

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

Shape notes: the `Register` overload with a label, `TrimKeyPrefix` and the feature-flag key filter syntax are shape only; check the current provider docs. The order of `Select` calls matters, because later selections win.

The configuration that goes with it contains no secrets and is safe to commit:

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

The client ID appears twice, which is deliberate: it isn't a secret, and having it in the SQL connection string means SqlClient uses the same identity as everything else. The deployment template sets both from one parameter.

### 3. If you need the token callback for SQL

Use this when you want SqlClient to use the process's credential object rather than its own provider, for example to share one token cache. The delegate is static, so every connection shares one pool.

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

With EF Core you'd pass such a connection to `UseSqlServer(connection)`, or apply the callback in a `DbConnectionInterceptor`; both are shape only. For most services, the connection-string mode in section 2 is simpler and is what ParcelPath uses. EF Core's own concerns, such as pooling and query shapes, are in [Chapter 4](#net-efcore).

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

The flag is one boolean at the call site, which is what keeps flag debt cheap to remove later.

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

Note that the user delegation key cache is a good idea at volume: one key can sign many SAS tokens until it expires. The identity needs a role that includes generating a user delegation key on the account (shape only; check the current role definitions).

### 6. The guardrail tests

An architecture test fails the build if the chain sneaks back in. It's crude and effective.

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

The behavioural test matters more: the pipeline's scale-out test starts a fresh replica in the test environment and fails if `/health/ready` takes 4 seconds or longer. Test strategy and gates are in [Chapter 10](#net-testing).

### 7. Bicep: identity, environment variables and roles

The full pattern (identity, role assignments, local auth off) is in [the security track's Bicep](#sec-managed-identity/h-3-bicep-user-assigned-identity-role-assignments-and-local-auth-off), and the IaC trade-offs in [Bicep vs Terraform](#az-iac). The part that changed at ParcelPath is the Container App's environment: the client ID is set once, and `AZURE_TOKEN_CREDENTIALS` guards any library that still builds the chain.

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

API versions are shape only; check the current ones. Role assignments for App Configuration Data Reader, Key Vault Secrets User, Azure Service Bus Data Sender and Storage Blob Data Contributor are created in the same deployment, **before** the app revision, so the first token already carries them.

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

`Active Directory Default` is acceptable here, and only here, because it's a laptop. Set `AZURE_TOKEN_CREDENTIALS=dev` in the launch profile so the chain skips managed identity and goes straight to the developer tools. The architecture test in section 6 allows this file because its name contains `Development`. A new developer's first-day steps are `az login`, membership of `grp-parcelpath-devs`, and `dotnet run`; with Aspire ([Chapter 8](#net-aspire)), emulators replace most of the dev resources entirely.

### Production checklist

- [ ] Every deployed service builds exactly one `TokenCredential`, a `ManagedIdentityCredential` with its user-assigned client ID.
- [ ] The same credential instance is passed to App Configuration, Key Vault references, `AddAzureClients` and SqlClient.
- [ ] No `new DefaultAzureCredential(` outside development code; the architecture test enforces it.
- [ ] `AZURE_TOKEN_CREDENTIALS` is set on every deployed app as a guard for libraries that build the chain.
- [ ] Every Azure SDK client is a singleton registered through `AddAzureClients`; Service Bus senders are named clients.
- [ ] Retry and network timeouts are tuned per client for hot paths; no second retry layer wraps SDK calls.
- [ ] `IsLoggingContentEnabled` is off in production; `x-ms-request-id` is in `LoggedHeaderNames`.
- [ ] App Configuration uses a sentinel key, a 30-second or longer refresh interval, and a start-up timeout that fits the budget.
- [ ] Key Vault holds only secrets; one vault per app per environment; references resolved through App Configuration.
- [ ] SQL connection strings use `Active Directory Managed Identity` with `User ID=<client-id>`; `Microsoft.Data.SqlClient.Extensions.Azure` matches the driver version.
- [ ] Local auth is off on SQL (Entra-only), Service Bus and Storage.
- [ ] No developer group holds data roles in production; test VMs' identities are checked by policy.
- [ ] The pipeline's scale-out test fails if a new replica isn't ready in under 4 seconds.
- [ ] No Azure-hosted service carries `AZURE_CLIENT_SECRET` or any other service principal secret; a policy check fails the deployment if one appears.

## War stories

> **War story:** *The helpful package.* ParcelPath's own week one. A shared library change that built `DefaultAzureCredential` four times removed keys from 14 services and added 40 seconds to every new tracking-api replica. Two-year-old service principal variables were still set on the Container App, so `EnvironmentCredential`, first in the chain, won four times per replica, and every token request went out through a busy egress firewall while the App Configuration provider retried quietly for up to 100 seconds. The same change let a test service on a VM with no identity sign in as a developer. **Lesson:** convenience defaults belong on laptops. In a deployed service, the code should say exactly which identity it is, once.

> **War story:** *The thousand pools.* A team moved to SqlClient's `AccessTokenCallback` and wrote the callback as a lambda inside a scoped factory, so every request built a new delegate. Because the callback is part of the connection-pool key, every request got its own pool, and the database saw thousands of logins an hour. Connections that should have been reused were opened, authenticated and abandoned. **Lesson:** one static callback per process, and read the pool-key rules before you customise authentication.

> **War story:** *Everything in the vault.* A platform team stored all configuration in Key Vault "because it's encrypted": 400 secrets, most of them URLs and timeouts, loaded by every replica with a 30-second reload interval. During a scale-out, the vault started throttling, start-ups slowed, and the slower start-ups triggered more scale-out. **Lesson:** settings go in App Configuration, secrets in Key Vault, and reload intervals are sized for the fleet, not for one replica. The on-sale version of this is [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale).

> **War story:** *The flag that never died.* A kill switch added for a carrier outage stayed in code for two years, always on. When the App Configuration store was briefly unreachable during a region incident, a service that had marked the source optional started with defaults, the flag evaluated as off, and the long-dead old code path ran in production for the first time in two years. **Lesson:** remove flags when they've done their job, and choose deliberately what an unreachable configuration store means at start-up.

## Interview corner

**Q1. Why should Azure SDK clients be singletons, and what goes wrong if they aren't?**

Azure SDK clients are thread-safe and immutable, and Microsoft's guidance is to treat them as singletons. Building one per request repeats pipeline construction and, worse, if each gets a new credential, each starts with an empty token cache, so a busy service hammers Microsoft Entra ID and can be throttled with 429s. For Service Bus, each `ServiceBusClient` is a real AMQP connection. I register clients through `Microsoft.Extensions.Azure`, which makes them lazy singletons with one shared credential, configuration-bound options and SDK logs forwarded to `ILogger`. Sub-clients like `BlobContainerClient` are cheap and can be created per call; Service Bus senders I register once per queue as named clients.

**Q2. Is `DefaultAzureCredential` acceptable in production?**

Microsoft's current guidance is to replace it with a deterministic credential once the app is deployed, normally `ManagedIdentityCredential` with the user-assigned client ID. The chain is unpredictable, because environment variables or a tool sign-in on the host change which link wins: at ParcelPath, leftover service principal variables put `EnvironmentCredential` ahead of the managed identity and cost 40 seconds of start-up per replica. It's hard to debug; and inside the chain, managed identity runs in fail-fast mode with no retries, so a slow identity endpoint on a new replica pushes the chain onward and can cost tens of seconds or a failure. A direct `ManagedIdentityCredential` retries up to five times with backoff. If a library forces `DefaultAzureCredential` on me, I set `AZURE_TOKEN_CREDENTIALS` to `ManagedIdentityCredential` (resilient mode from Azure.Identity 1.16.0) and use the constructor that makes the variable required, so a missing setting fails at start-up instead of walking the chain.

**Q3. Key Vault configuration provider or App Configuration Key Vault references?**

Both put secrets into `IConfiguration`. The Key Vault provider loads every secret in the vault (unless I filter with a `KeyVaultSecretManager`), maps `--` to `:`, and doesn't reload unless I set `ReloadInterval`. It suits a small service with a few secrets and no App Configuration. Once I use App Configuration, references are better: one place lists which secrets each service uses, one refresh model covers settings and secrets, and `SetSecretRefreshInterval` picks up rotations. Either way, reload only helps code that reads configuration again through `IOptionsMonitor` or `IConfiguration`, rotation needs two valid credentials during the overlap, and the vault holds secrets only, one vault per app per environment.

**Q4. How do you make configuration refresh safe across 40 services?**

Pull-based refresh with a sentinel key: operators change the related keys, then the sentinel, and each replica reloads everything together on its next refresh, so nobody runs with half a change. A 30-second interval or longer, because every replica polls. The ASP.NET Core middleware triggers refresh on requests; workers call `TryRefreshAsync` themselves. I keep the start-up timeout inside the readiness budget so an outage fails visibly. I treat risky configuration changes like releases, using labels, snapshots or a targeted feature flag rather than a global edit, and I watch for change-token leaks from undisposed `OnChange` registrations, which only appear once refresh is on.

**Q5. Walk me through passwordless Azure SQL from EF Core, and what changed in SqlClient 7.**

The service's user-assigned identity becomes a contained database user created `FROM EXTERNAL PROVIDER`, with the narrowest roles. The connection string uses `Authentication=Active Directory Managed Identity;User ID=<client-id>`, which contains nothing secret. Since SqlClient 7.0, Entra modes live in `Microsoft.Data.SqlClient.Extensions.Azure`, which I must reference at the driver's version, or the connection fails with no provider registered. I avoid `Active Directory Default` in production because it walks the chain on the first connection. If I want SqlClient to use my process-wide credential, I use `AccessTokenCallback` with one static delegate, because the delegate is part of the pool key. Finally I turn on Entra-only authentication on the server, so a leaked SQL password is worthless.

## Key takeaways

1. **Azure.Core is the shared engine.** Clients, options, the pipeline, retries and diagnostics work the same across every Azure library; learn them once.
2. **Clients and credentials are singletons.** One credential per process, one client per target, all through `AddAzureClients`.
3. **Know the retry defaults**: 3 retries, exponential from 0.8 s, 1-minute cap, 100 s network timeout per attempt. Tune them for hot paths; don't stack another retry layer on top.
4. **`DefaultAzureCredential` is for laptops.** In deployed services use `ManagedIdentityCredential` with a client ID; guard libraries with `AZURE_TOKEN_CREDENTIALS`.
5. **The chain stops at the first link that works.** Leftover service principal variables win before managed identity; fail-fast mode gives up on a slow identity endpoint. Both disappear when you name the credential.
6. **Configuration providers run before DI.** Build the credential first and pass the same instance everywhere.
7. **App Configuration for settings and flags, Key Vault for secrets**, a sentinel for refresh, and a start-up timeout inside your readiness budget.
8. **Passwordless, then local auth off.** Only the platform switch makes leaked keys worthless.
9. **Developer identities stay on developer machines**, with data roles on dev resources only.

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
