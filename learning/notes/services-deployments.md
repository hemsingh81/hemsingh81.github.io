---
title: Chapter 9 · Zero-downtime deployments
track: Services
date: 2026-12-01
summary: How SwiftBite stopped fearing Friday deploys, covering recreate, rolling, blue-green, canary, feature flags, zero-downtime database changes, infrastructure as code and CI/CD on Azure, each with real rollback scenarios.
---

## In short

Shipping code should be **boring**. In this chapter, a Friday deploy breaks payments for 40 minutes and the rollback takes 30 of them. You'll learn every major deployment strategy (recreate, rolling, blue-green, canary, feature flags, dark launches), how to change a database without downtime, and how to wire it all into **infrastructure as code** and **CI/CD** on Azure, so that rolling back takes seconds, not half an hour.

> **Related tracks:** [Kubernetes and AKS: Ch 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle); [Kubernetes and AKS: Ch 10 · GitOps continuous delivery with Flux and Argo CD](#k8s-gitops); [LLMOps and AI Evaluation: Ch 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates).

## The crisis

**Month 34. 7 million users. Friday, 18:40.**

The new checkout, **Checkout v2**, has been in the works for six weeks. It's faster, it supports split payments, and the marketing team has already scheduled the announcement for Monday. Dev's team has tested it thoroughly on the web app. At 18:40, Dev clicks "Run pipeline" on the Ordering service.

The pipeline builds a new image, runs the tests (green), applies a database migration, and deploys the new revision of Ordering to Container Apps. Single-revision mode: as soon as the new revision is healthy, it takes **100% of traffic**. At 18:46 the deploy finishes. Dev posts a rocket emoji in the team channel.

**18:52.** Sanjana's phone buzzes. Payment failures have jumped from 0.3% to 11%.

**18:55.** The Application Insights failures blade shows a pattern: **every** failure comes from the **Android app**. iOS and web are fine.

**18:58.** The cause is found. The Android app (version 7.2, used by most Android customers) sends the payment method as `"paymentType": "CARD"`. Checkout v2 expects a new object, `"payment": { "method": "card" }`. The web and iOS apps were updated last week. Android's update is still waiting in the store review queue.

**19:01.** "Roll back!" says Maya.

Here's where it gets worse:
- The previous image isn't tagged in a way anyone can find quickly. The pipeline has to **rebuild** the old commit: 9 minutes.
- The database migration **dropped** the old `PaymentType` column and replaced it with a JSON column. The old code can't run against the new schema. Someone has to write a reverse migration by hand, under pressure, on a Friday evening, during the dinner rush: 14 minutes.
- Then the redeploy: 5 more minutes.

**19:31.** The rollback finishes. Android payments recover. In total: **40 minutes** of failing payments for Android customers during the busiest hour of the week, roughly a third of a Friday dinner rush lost for that segment, and a pile of angry reviews.

On Monday, Lakshmi books a room for the retro. On the whiteboard she writes three questions:
1. Why did **100%** of users get the new code at once?
2. Why did rollback take **30 minutes** instead of 30 seconds?
3. Why couldn't the old code run against the new database?

By the end of this chapter, you'll have an answer to all three, and you'll replay this exact Friday with a happy ending.

> **Aha!** Most deployment disasters aren't caused by bad code. They're caused by **releasing bad code to everyone at once** and **not being able to undo it quickly**. Fix those two things and bugs become small, short-lived events instead of headlines.

## The concept in plain English

### Deploy is not release

The single most useful idea in this chapter:

- **Deploy** = putting new code onto servers.
- **Release** = letting users experience it.

In SwiftBite's Friday disaster, they were the same moment. Good teams separate them. You can deploy new code on Tuesday and release it, gradually, on Thursday. Or never, if it looks wrong.

Think of a **restaurant launching a new dish**. A bad restaurant prints new menus overnight and hopes the chef nailed it. A good restaurant cooks the dish in the kitchen first (deploy), lets the staff taste it, offers it as a special to a few tables (canary), watches their faces, and only then prints it on the menu (full release). If table 4 makes a face, the waiter just stops offering it (rollback).

### The two numbers that matter

For every deployment strategy, ask two questions:
1. **Blast radius:** how many users see a bad change before you notice?
2. **Time to undo:** how long from "this is broken" to "everyone is back on good code"?

Each strategy below trades these against **cost** (extra servers) and **complexity** (more moving parts).

### Strategy 1: Recreate (in-place)

**How it works.** Stop the old version, deploy the new version, start it again.

**The analogy.** Closing the restaurant for an hour to swap the menu.

```mermaid
flowchart TB
  A["v1 running"] --> B["Stop v1<br/>DOWNTIME starts"]
  B --> C["Deploy v2"]
  C --> D["Start v2<br/>DOWNTIME ends"]
```

| | |
|---|---|
| **Why / when** | Dev and test environments; singleton workers that must never run twice; a planned maintenance window for a big, incompatible change |
| **Pros** | Simplest possible; never two versions at once; no extra capacity |
| **Cons** | Downtime on every deploy; rollback means another full recreate |
| **Cost** | Lowest |
| **Rollback time** | Same as a deploy (minutes) |

**On Azure:** a zip deploy to an App Service app restarts it in place; an AKS Deployment with `strategy: Recreate`; a Container Apps job.

**SwiftBite rollback scenario.** The nightly payouts job is deployed with recreate on purpose: two copies running at once could pay a restaurant twice. If a new payouts version fails, they re-run the previous image tag before the next night. Downtime doesn't matter for a job that runs once a day.

### Strategy 2: Rolling update

**How it works.** Replace instances a few at a time. While the update rolls, **both versions serve traffic**.

**The analogy.** Re-training waiters one at a time, so the restaurant never closes.

```mermaid
flowchart TB
  S0["4 pods: v1 v1 v1 v1"] --> S1["Add 1 v2, wait until ready<br/>v1 v1 v1 v1 v2"]
  S1 --> S2["Remove 1 v1<br/>v1 v1 v1 v2"]
  S2 --> S3["Repeat until done<br/>v2 v2 v2 v2"]
```

**On AKS**, it's the default for Deployments:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: catalog
spec:
  replicas: 8
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%        # up to 2 extra pods during the update
      maxUnavailable: 0    # never drop below 8 ready pods
  minReadySeconds: 20      # a new pod must stay ready 20s before it counts
  template:
    spec:
      containers:
        - name: api
          image: crswiftbite.azurecr.io/catalog:3.8.0
          readinessProbe:
            httpGet: { path: /health/ready, port: 8080 }
```

`kubectl rollout undo deployment/catalog` rolls back by rolling again in reverse.

**On App Service** with several instances, a normal deploy updates the app on all instances and restarts them; it's not a carefully controlled rolling update. That's why App Service teams use **slots** (next strategy) instead.

**On Container Apps**, single-revision mode creates the new revision, waits for it to be healthy and then moves traffic to it, so you get zero downtime by default, but the switch is **all at once** once ready.

| | |
|---|---|
| **Why / when** | Stateless services with good health checks; backward-compatible changes |
| **Pros** | No downtime; little extra capacity; built into Kubernetes |
| **Cons** | Two versions run at the same time, so they must be compatible; rollback is another roll; a bad version gradually reaches everyone |
| **Cost** | Low (a few surge instances) |
| **Rollback time** | Minutes (another rolling update) |

> **Watch out!** **Readiness probes** are what make rolling updates safe. Without them, Kubernetes sends traffic to a pod that's still starting, and your "zero-downtime" deploy produces a wave of 502 errors. Make `/health/ready` check the things that really matter (can I reach my database?), and keep `/health/live` simple (am I alive at all?).

### Strategy 3: Blue-green

**How it works.** Run two complete environments: **blue** (current) and **green** (new). Deploy to green, test it with no customer traffic, then **switch** all traffic from blue to green in one move. Blue stays around, warm, ready for an instant switch back.

**The analogy.** Two identical kitchens. You prepare the new menu in the second kitchen while the first one keeps cooking. At 18:00 you swap which kitchen the waiters walk into. Problem? Walk back into the first kitchen.

```mermaid
flowchart TB
  U["Users"] --> R["Router<br/>slot swap or Front Door"]
  R -- "100% before switch" --> B["Blue: v1<br/>current production"]
  R -.->|"0% before switch, 100% after"| G["Green: v2<br/>deployed, warmed up, tested"]
  G --> DB[("Shared database<br/>must work for v1 AND v2")]
  B --> DB
```

**On App Service: deployment slots.** A slot is a live copy of your app with its own URL (for example `swiftbite-partner-portal-staging.azurewebsites.net`). The flow:

1. Deploy v2 to the **staging** slot.
2. App Service **warms it up** (it calls your app's warm-up path on every instance).
3. Run smoke tests against the staging URL.
4. **Swap.** App Service switches the routing of production and staging. The old version is now in staging, still warm.
5. Problem? **Swap back** in seconds.

```bash
# Deploy to staging, then swap into production
az webapp deploy --resource-group rg-swiftbite-prod --name swiftbite-partner-portal \
  --slot staging --src-path ./publish.zip --type zip

az webapp deployment slot swap --resource-group rg-swiftbite-prod \
  --name swiftbite-partner-portal --slot staging --target-slot production
```

Four slot features you must know:

| Feature | What it does | Why it matters |
|---|---|---|
| **Slot settings ("sticky" settings)** | An app setting or connection string marked as a slot setting **stays with the slot** and doesn't move during a swap | Staging must keep pointing at the staging database, production at production |
| **Swap with preview** (multi-phase swap) | Applies production's settings to the staging slot first, lets you validate, then completes the swap | Catches "works with staging config, breaks with production config" bugs before customers see them |
| **Auto swap** | Automatically swaps staging into production after a successful deploy and warm-up | Fast continuous deployment, but you lose the manual check, so pair it with good tests |
| **Warm-up** | App settings like `WEBSITE_SWAP_WARMUP_PING_PATH` (and the application initialization module on Windows) control what gets called before the swap | No cold first requests after a swap |

*(Slots need the Standard tier or higher; the number of slots depends on the tier. Check current limits.)*

**On Front Door: whole-environment blue-green.** Sometimes "blue" and "green" are entire stacks (say, two Container Apps environments, or two regions). Put both behind **Azure Front Door** as origins with **weights** (or in separate origin groups) and switch by changing the weights from 100/0 to 0/100. DNS doesn't change, and Front Door switches quickly.

**On Container Apps:** in multiple-revision mode, deploy the new revision with 0% traffic, test it via its **revision label URL**, then move traffic 0 → 100. That's blue-green with revisions.

| | |
|---|---|
| **Why / when** | You want instant rollback and a full test of the new version in production infrastructure before users see it |
| **Pros** | Instant switch and instant rollback; test the real thing with zero customer impact |
| **Cons** | Up to double capacity during the switch; **the database is shared**, so both versions must work with it; all users switch at once |
| **Cost** | Medium to high (two environments, at least briefly) |
| **Rollback time** | Seconds |

> **Watch out!** Blue-green makes **code** rollback instant. It does **nothing** for the **database**. If green runs a migration that blue can't live with, swapping back puts blue on a broken schema. That's exactly what happened to SwiftBite on Friday. See the database section below.

### Strategy 4: Canary releases and traffic splitting

**How it works.** Send a **small percentage** of real traffic to the new version. Watch error rates, latency and business metrics. If healthy, increase: 1% → 10% → 50% → 100%. If not, send 0% to the canary. Only a few users ever see a bad version.

**The analogy.** Coal miners used to carry a canary into the mine. If the air was bad, the canary showed it first. Your canary version is that bird: a few users take the risk so everyone else doesn't.

```mermaid
flowchart TB
  U["All Ordering traffic"] --> SPLIT["Traffic split"]
  SPLIT -- "90%" --> STABLE["Stable revision<br/>ordering v41"]
  SPLIT -- "10%" --> CAN["Canary revision<br/>ordering v42"]
  CAN --> MON["Watch canary only<br/>error rate, p95 latency, payment success"]
  MON -- "Healthy" --> UP["Increase to 25, 50, 100%"]
  MON -- "Unhealthy" --> DOWN["Set canary to 0%<br/>automatic rollback"]
```

**On Container Apps: revisions and traffic weights.** This is the cleanest canary on Azure without running Kubernetes.

```bash
# Allow several revisions to run at once
az containerapp revision set-mode --name ordering --resource-group rg-swiftbite-prod --mode multiple

# Deploy v42 with a revision suffix; it starts with no traffic share configured yet
az containerapp update --name ordering --resource-group rg-swiftbite-prod \
  --image crswiftbite.azurecr.io/ordering:42.0.0 --revision-suffix v42

# Give the new revision a stable label URL for smoke tests (no customer traffic)
az containerapp revision label add --name ordering --resource-group rg-swiftbite-prod \
  --label canary --revision ordering--v42

# Start the canary at 10%
az containerapp ingress traffic set --name ordering --resource-group rg-swiftbite-prod \
  --revision-weight ordering--v41=90 ordering--v42=10

# Roll back instantly if needed
az containerapp ingress traffic set --name ordering --resource-group rg-swiftbite-prod \
  --revision-weight ordering--v41=100 ordering--v42=0
```

*(Shape only: check flags with `az containerapp ingress traffic set --help`.)*

**On AKS:** three common approaches:

| Tool | How it splits traffic | Notes |
|---|---|---|
| **Argo Rollouts** | Replaces the Deployment with a Rollout resource that has canary steps (`setWeight: 10`, `pause`, analysis) | Can run automated analysis against Prometheus or other metric sources and abort automatically |
| **Flagger** | Watches a Deployment and shifts traffic through a mesh or ingress, step by step, using metrics | Works well with Istio and several ingress controllers |
| **Istio service mesh** (AKS add-on) | `VirtualService` weights between two subsets | Fine-grained control, including routing by header ("send all internal staff to v42") |

An Argo Rollouts canary looks like this:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: ordering
spec:
  replicas: 10
  strategy:
    canary:
      steps:
        - setWeight: 5
        - pause: { duration: 10m }
        - analysis: { templates: [{ templateName: payment-success-rate }] }
        - setWeight: 25
        - pause: { duration: 10m }
        - setWeight: 50
        - pause: { duration: 10m }
```

**On API Management:** APIM can spread traffic across a **load-balanced backend pool** with weights, so you can route a share of calls to a new backend version. APIM **revisions** are for changing the *API definition* safely (test a revision, then make it current). Both help with API-level canaries.

**On App Service: "testing in production".** Route a percentage of production traffic to a slot:

```bash
az webapp traffic-routing set --resource-group rg-swiftbite-prod \
  --name swiftbite-partner-portal --distribution staging=10
```

Users are kept on the same slot with a routing cookie, so they don't bounce between versions.

| | |
|---|---|
| **Why / when** | High-traffic, high-risk services where you want real-traffic proof before full release |
| **Pros** | Tiny blast radius; real users, real data, real devices; rollback is a weight change |
| **Cons** | Two versions in production for longer; needs good per-version monitoring; low traffic makes results noisy |
| **Cost** | Low to medium |
| **Rollback time** | Seconds |

> **Aha!** A canary is only as good as the **metrics you watch per version**. If your dashboards mix v41 and v42 together, a 10% canary failing at 100% looks like "a 10% blip" and gets ignored. Tag telemetry with the version or revision (Container Apps sets the revision name in the environment; add it to OpenTelemetry resource attributes, see Ch 4).

### A/B testing is not a canary

They look alike (two versions, split traffic) but answer different questions:

| | Canary | A/B test |
|---|---|---|
| **Question** | "Is the new version **safe**?" | "Is the new version **better** for the business?" |
| **Metrics** | Errors, latency, crashes, payment failures | Conversion, basket size, retention |
| **Duration** | Minutes to hours | Days to weeks, until statistically meaningful |
| **Who decides** | Engineers, often automatically | Product, with data |
| **Typical tool** | Traffic weights, Argo Rollouts | Feature flag variants with consistent user assignment |

SwiftBite does both: first a **canary** of Checkout v2 to prove it's safe, then an **A/B test** of a one-tap reorder button to prove it's worth keeping.

### Dark launches and shadow traffic

- **Dark launch:** ship the new code to production but keep it **off** (behind a feature flag) or invisible to users. It runs, you can test it internally, and nobody else notices.
- **Shadow (mirrored) traffic:** send a **copy** of real requests to the new version and **throw away** its responses. You compare behaviour and performance without affecting anyone.

On Azure, the Istio add-on on AKS supports traffic mirroring. In API Management, a `send-one-way-request` policy can fire a copy of a request at another backend without waiting for it.

> **Watch out!** Only shadow **read-only, idempotent** requests. Mirroring "charge Ananya's card" to a shadow Payments service would charge her twice, for real. Shadow searches, menu reads and price calculations; never payments, orders or notifications.

### Strategy 5: Feature flags, the remote control for your code

**How it works.** Wrap new behaviour in an `if` that reads a **flag** from a central configuration service. Deploy the code with the flag off. Turn it on for staff, then 5% of customers, then everyone. Turn it off in seconds if anything goes wrong, **without a deployment**.

**The analogy.** A dimmer switch on a new light. You install it with the light off, and you can turn it up slowly or off instantly.

On Azure, the home for flags is **Azure App Configuration**, used from .NET with **Microsoft.FeatureManagement**:

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddAzureAppConfiguration(options =>
{
    options.Connect(new Uri(builder.Configuration["AppConfig:Endpoint"]!),
                    new DefaultAzureCredential())          // managed identity, no keys (Ch 10)
           .UseFeatureFlags(flags => flags.SetRefreshInterval(TimeSpan.FromSeconds(30)));
});

builder.Services.AddAzureAppConfiguration();
builder.Services.AddFeatureManagement()
                .WithTargeting();                          // users, groups, percentage rollout

var app = builder.Build();
app.UseAzureAppConfiguration();                            // refresh flags on requests

app.MapPost("/checkout", async (CheckoutRequest req, IFeatureManager features, ICheckout v1, ICheckoutV2 v2) =>
{
    if (await features.IsEnabledAsync("CheckoutV2"))
        return await v2.HandleAsync(req);
    return await v1.HandleAsync(req);
});
```

*(Shape only: the targeting filter needs a targeting context, usually built from the signed-in user and client app; check the Microsoft.FeatureManagement docs for your version.)*

The **targeting filter** lets you say: "on for the `staff` group, on for the `android-beta` group, and 5% of everyone else", and a user stays in or out consistently.

**Variant feature flags** go further: instead of on/off, a flag returns a **variant** (for example "one-tap" vs "two-step" reorder), which is how you run A/B tests:

```csharp
var variant = await variantFeatures.GetVariantAsync("ReorderButton", ct);
var style = variant?.Name ?? "two-step";
```

Kinds of flags, and how long they should live:

| Flag type | Purpose | Lifetime |
|---|---|---|
| **Release flag** | Hide unfinished or risky features; gradual rollout | Days to weeks, then delete |
| **Experiment flag** (variants) | A/B tests | Until the experiment ends |
| **Ops flag / kill switch** | Turn off an expensive or failing feature under load | Long-lived, by design |
| **Permission flag** | Features for certain customers or plans | Long-lived, often better as real authorisation |

> **Watch out!** **Flag debt** is real. Every flag doubles the number of paths through your code. SwiftBite's rule: every release flag has an **owner** and an **expiry date** in its description, a weekly report lists flags older than 30 days, and removing a flag is part of the feature's "definition of done".

| | |
|---|---|
| **Why / when** | Separating deploy from release; trunk-based development; kill switches; experiments |
| **Pros** | Rollback in seconds without a deploy; target exactly who sees what; ship unfinished code safely |
| **Cons** | More code paths to test; flag debt; flag service becomes a dependency (cache flags and choose safe defaults) |
| **Cost** | Low |
| **Rollback time** | Seconds (flag refresh interval) |

### The database: where zero downtime goes to die

Every strategy above runs **two versions of code** against **one database** for some period. So every schema change must work for **both** versions. The pattern that makes this possible is **expand and contract** (also called **parallel change**):

```mermaid
flowchart TB
  E["1 · Expand<br/>add the new column or table<br/>old code ignores it"] --> M["2 · Migrate<br/>new code writes BOTH old and new<br/>backfill old rows in batches"]
  M --> S["3 · Switch<br/>new code reads the new column<br/>old version fully retired"]
  S --> C["4 · Contract<br/>remove the old column<br/>in a LATER release"]
```

Here's how the Friday change *should* have gone:

| Release | Database | Code | Safe to roll back? |
|---|---|---|---|
| **R1** | Add nullable `PaymentDetails` JSON column. Keep `PaymentType` | Unchanged | Yes |
| **R2** | No change | Checkout v2 accepts **both** the old `paymentType` field and the new `payment` object; writes **both** columns | Yes, v1 still reads `PaymentType` |
| **R3** | Backfill `PaymentDetails` for old rows, in small batches | Reads `PaymentDetails` first, falls back to `PaymentType` | Yes |
| **R4** (weeks later, when no old clients remain) | Drop `PaymentType` | Old field support removed | Only forward from here, but nobody needs the old version |

Rules SwiftBite now follows:
- **Never** rename or drop a column in the same release that stops using it.
- **Additive changes** (new nullable columns, new tables, new indexes created online) are always safe.
- **Breaking changes** happen only in the **contract** step, at least one release later.
- Big backfills run in **batches**, not one giant `UPDATE` that locks the table (remember Chapter 1's locked Orders table?).

**EF Core migrations in pipelines.** Don't call `Database.Migrate()` at app startup: with 10 replicas, 10 copies race to migrate the same database. Instead, run migrations as a **separate pipeline step** before the deploy:

```bash
# Option A: generate an idempotent SQL script, review it, apply it
dotnet ef migrations script --idempotent --output migrate.sql

# Option B: build a self-contained migration bundle and run it in the pipeline
dotnet ef migrations bundle --self-contained --output efbundle
./efbundle --connection "$ORDERING_DB_CONNECTION"
```

In production, the bundle connects with a managed identity (Ch 10), not a password in the pipeline.

> **Aha!** The old trick "just roll back the code" only works if the database is **backward-compatible**. Expand-and-contract is what makes every other strategy in this chapter actually safe.

### The master comparison table

| Strategy | Downtime | Blast radius | Rollback time | Extra cost | Complexity | Two versions live? | Best Azure tools |
|---|---|---|---|---|---|---|---|
| **Recreate** | Yes | Everyone | Minutes | None | Lowest | No | App Service in-place, AKS `Recreate`, Container Apps jobs |
| **Rolling** | No | Grows to everyone during the roll | Minutes | Low | Low | Yes, briefly | AKS Deployments, Container Apps single-revision mode |
| **Blue-green** | No | Everyone at the switch | Seconds | Medium to high | Medium | Only during the switch | App Service slots, Container Apps revisions, Front Door weights |
| **Canary** | No | Small, controlled | Seconds | Low to medium | Medium to high | Yes, for longer | Container Apps traffic weights, Argo Rollouts, Flagger, Istio, APIM weighted backends, App Service routing % |
| **Feature flags** | No | Precisely targeted | Seconds, no deploy | Low | Medium (code paths) | Same deploy, both paths | Azure App Configuration + Microsoft.FeatureManagement |
| **Dark launch / shadow** | No | None (users don't see it) | N/A | Medium (extra load) | Medium to high | Yes | Feature flags, Istio mirroring, APIM one-way requests |

**How to choose:** combine them. A typical SwiftBite release = **rolling or revision-based deploy** for zero downtime + **feature flag** for the release + **canary** for risky backend changes + **expand-and-contract** for the database.

## Monolith vs microservices

| Topic | Monolith | Microservices |
|---|---|---|
| **What gets deployed** | One big unit; every change ships everything | Each service ships on its own |
| **Deployment frequency** | Low; releases are big events | High; many small deploys per day |
| **Blast radius** | A bad change can break every feature | A bad change usually breaks one service (unless others depend on it synchronously) |
| **Version compatibility** | Inside the process, everything is always the same version | Services and clients run different versions at the same time, all the time; **contracts must be backward-compatible** |
| **Database changes** | One schema, one migration, often during a window | Each service owns its schema; expand-and-contract per service |
| **Coordination** | "Release train", code freeze | Independent pipelines; consumer-driven contract tests prevent breaking others |
| **Rollback** | Roll back everything | Roll back one service, as long as its API stayed compatible |
| **Pipelines** | One | Dozens; templates and consistency become essential |

The Friday incident was a **microservices problem** in disguise: the Android app and the Ordering service were **independently deployed**, so Ordering had to stay compatible with an older client. In a monolith with a server-rendered UI, both would have shipped together. With independent mobile apps, **old clients exist for months**. Your APIs must accept them (Ch 7 covers API versioning).

> **Aha!** In a distributed system, **"what version is running?" has many answers at once**. Design every change so that old and new can live side by side. That's the real meaning of "independently deployable".

## The Azure solution

### Azure architecture at a glance

Here's SwiftBite's release pipeline from this chapter in one picture. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  DEV["Developer push"] --> GH["GitHub Actions<br/>build, test, scan"]
  GH -->|"OIDC, no stored secrets"| ACR["Container Registry<br/>signed image"]
  GH --> BIC["Bicep what-if, then deploy"]
  ACR --> CA["Container Apps<br/>new revision gets 5% of traffic"]
  ACR --> AS["App Service<br/>staging slot, then swap"]
  FD["Front Door"] --> CA
  FD --> AS
  CA --> AC["App Configuration<br/>feature flags and kill switches"]
  CA -.->|"error rate and latency"| AI["Application Insights"]
  AI -->|"alert triggers rollback"| GH
```


### Infrastructure as code: the recipe, not the meal

If someone creates a resource by clicking in the portal, nobody can recreate it exactly, review it, or know it changed. **Infrastructure as code (IaC)** describes your Azure resources in files, stored in Git, reviewed in pull requests and applied by pipelines.

**The analogy.** A recipe card instead of a chef's memory. Anyone can cook it again, in any kitchen (environment), and you can see exactly what changed between versions.

| Tool | Language | State | Strengths | Watch out |
|---|---|---|---|---|
| **Bicep** | Azure-specific, concise DSL | No state file; Azure is the state | First-class Azure support from day one, `what-if` previews, modules, deployment stacks | Azure-only |
| **ARM templates** | JSON | No state file | What Bicep compiles to; universal | Verbose; hard to read and review |
| **Terraform** | HCL | State file (store it securely, for example in a Storage account with locking) | Multi-cloud and SaaS providers, huge ecosystem, `plan` shows drift | State management; new Azure features may arrive later in the provider |
| **Pulumi** | C#, TypeScript, Python, Go | State (managed or self-hosted) | Real programming languages, testing with normal tools | Smaller Azure community; easy to over-engineer |

**SwiftBite's choice: Bicep**, because they're Azure-only and the team writes C#, not HCL. Teams with multi-cloud needs often pick Terraform, and that's a fine choice too.

A small but real Bicep module for one Container App:

```bicep
// modules/container-app.bicep
param name string
param environmentId string
param image string
param minReplicas int = 1
param maxReplicas int = 20
param externalIngress bool = false
param location string = resourceGroup().location

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: name
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    environmentId: environmentId
    configuration: {
      activeRevisionsMode: 'Multiple'          // enables canary traffic splits
      ingress: {
        external: externalIngress
        targetPort: 8080
      }
    }
    template: {
      containers: [
        {
          name: name
          image: image
          resources: { cpu: json('0.5'), memory: '1Gi' }
          probes: [
            { type: 'Readiness', httpGet: { path: '/health/ready', port: 8080 } }
            { type: 'Liveness', httpGet: { path: '/health/live', port: 8080 } }
          ]
        }
      ]
      scale: { minReplicas: minReplicas, maxReplicas: maxReplicas }
    }
  }
}

output principalId string = app.identity.principalId
```

```bicep
// main.bicep: compose services from modules
param imageTag string

// The Container Apps environment already exists (created in Ch 8)
resource environment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: 'cae-swiftbite-prod'
}

module ordering 'modules/container-app.bicep' = {
  name: 'ordering'
  params: {
    name: 'ordering'
    environmentId: environment.id
    image: 'crswiftbite.azurecr.io/ordering:${imageTag}'
    minReplicas: 3
    maxReplicas: 30
  }
}
```

*(Shape only: check API versions; registry access via managed identity and role assignments are omitted for brevity.)*

Before every apply, preview the change:

```bash
az deployment group what-if --resource-group rg-swiftbite-prod \
  --template-file main.bicep --parameters imageTag=42.0.0
```

**Drift** is when the real Azure resources no longer match your code (someone clicked in the portal at 2 a.m.). Fight it with:
- **Read-only production portals** for humans: changes go through pipelines (Ch 10 covers RBAC).
- Regular **what-if** (Bicep) or **plan** (Terraform) runs that alert when they show unexpected changes.
- **Deployment stacks** in Azure, which manage a group of resources as one unit and can block changes made outside the stack (check current capabilities).

Here's the loop that keeps the recipe and the meal in step, including the night someone clicks in the portal:

```mermaid
flowchart LR
  git["Bicep in Git"] --> pr["Pull request review"]
  pr --> wi["what-if preview"]
  wi --> dep["Pipeline applies the change"]
  dep --> res["Real Azure resources"]
  hand["Hand change in the portal<br/>at 2 a.m."] -.->|"drift"| res
  res -.->|"compared by"| chk["Scheduled what-if run"]
  chk -->|"unexpected change, alert"| fix["Write the change back into Bicep<br/>the next morning"]
  fix --> git
```

**Azure Developer CLI (azd)** ties infrastructure and code together for a whole app: `azd up` provisions the Bicep and deploys the services. It's great for new projects, demos and per-developer environments; many teams later move the same Bicep into their main pipelines.

### CI/CD: the conveyor belt

**Continuous integration (CI)** merges and tests every change, many times a day. **Continuous delivery (CD)** makes every green build ready to release, and **continuous deployment** releases it automatically.

SwiftBite uses **trunk-based development**: short-lived branches (hours to a couple of days), merged to `main` behind feature flags. No long-lived "release branches" that drift for weeks.

**Environments:**

| Environment | Purpose | How it's deployed |
|---|---|---|
| **Dev / PR environments** | One per pull request, short-lived | Automatically on PR open; deleted on merge (Container Apps make this cheap) |
| **Test** | Integration and contract tests against other services | Every merge to `main` |
| **Staging** | Production-like; performance and smoke tests; same Bicep, smaller sizes | Every merge, after test passes |
| **Production** | Customers | Gated: canary + automated checks, approvals for high-risk services |

**GitHub Actions with OIDC: no passwords to Azure.** The pipeline proves who it is with a short-lived token from GitHub, exchanged for an Azure token through a **federated credential** on a managed identity or app registration. No client secret is stored anywhere.

Here's that login, step by step:

```mermaid
sequenceDiagram
  participant Job as GitHub Actions job
  participant GH as GitHub OIDC provider
  participant Entra as Microsoft Entra ID
  participant Az as Azure
  Job->>GH: Ask for an ID token, allowed by id-token write
  GH-->>Job: Short-lived signed token naming the repo and branch or environment
  Job->>Entra: azure/login presents the token
  Entra->>Entra: Match it to the federated credential
  Entra-->>Job: Short-lived Azure access token
  Job->>Az: az acr build, then az containerapp update
  Note over Job,Az: No client secret stored in GitHub or anywhere else
```

```yaml
name: ordering-release
on:
  push:
    branches: [main]
    paths: ["src/Ordering/**", "infra/**"]

permissions:
  id-token: write      # required for OIDC login to Azure
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      tag: ${{ steps.meta.outputs.tag }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with: { dotnet-version: "8.0.x" }
      - run: dotnet test src/Ordering --configuration Release
      - id: meta
        run: echo "tag=${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Build and push image in ACR
        run: az acr build --registry crswiftbite --image ordering:${{ steps.meta.outputs.tag }} src/Ordering
      # Image scanning: Defender for Containers scans images in ACR; fail the pipeline on critical findings

  canary:
    needs: build
    runs-on: ubuntu-latest
    environment: production          # GitHub environment: required reviewers, branch rules
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - name: Run database migrations (expand step only)
        run: ./scripts/run-ef-bundle.sh ordering
      - name: Deploy new revision with 0% traffic
        run: |
          az containerapp update -n ordering -g rg-swiftbite-prod \
            --image crswiftbite.azurecr.io/ordering:${{ needs.build.outputs.tag }} \
            --revision-suffix r${{ needs.build.outputs.tag }}
      - name: Smoke test via label URL
        run: ./scripts/smoke-test.sh ordering--r${{ needs.build.outputs.tag }}
      - name: Canary 10%, watch, then promote or roll back
        run: ./scripts/canary.sh ordering r${{ needs.build.outputs.tag }} 10 25 50 100
```

*(Shape only: the scripts set traffic weights, wait, and query Application Insights for the canary revision's failure rate between steps; check action versions.)*

For an **App Service** app, the same idea uses slots: deploy to `staging` with `azure/webapps-deploy`, smoke-test the staging URL, then `az webapp deployment slot swap`.

**Azure DevOps** does the same with **multi-stage YAML pipelines**. Its **environments** can carry **approvals and checks**, including a check that queries **Azure Monitor alerts** and blocks the next stage if any are firing:

```yaml
stages:
  - stage: Build
    jobs:
      - job: build
        steps:
          - script: dotnet test src/Ordering
          - task: AzureCLI@2
            inputs:
              azureSubscription: sc-swiftbite-prod   # workload identity federation service connection
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: az acr build -r crswiftbite -t ordering:$(Build.BuildId) src/Ordering

  - stage: Production
    dependsOn: Build
    jobs:
      - deployment: canary
        environment: swiftbite-production   # approvals + "Query Azure Monitor alerts" check
        strategy:
          runOnce:
            deploy:
              steps:
                - script: ./scripts/canary.sh ordering $(Build.BuildId) 10 25 50 100
```

*(Shape only.)*

**Pipeline templates.** With a dozen services, copy-pasted pipelines drift apart. SwiftBite keeps **one reusable workflow** (GitHub) or **template** (Azure DevOps) for "build, scan, migrate, canary", and each service's pipeline is ten lines that call it.

### Automated rollback: let the robots pull the brake

Humans are slow at 18:52 on a Friday. Machines aren't.

1. Every service sends telemetry tagged with its **revision** or version (Ch 4).
2. An **Application Insights log alert** watches the canary: for example, "failed requests for revision X above 2% over 5 minutes" or "payment success rate below its normal band".
3. The alert's **action group** calls a webhook: an Azure Function, a Logic App, or a GitHub `workflow_dispatch`, which sets the canary's traffic weight to 0 and flips the release flag off.
4. A message lands in the team channel: "Canary for ordering r42 rolled back automatically. Failure rate 9.8%."

A KQL query the canary script can run between steps:

```kusto
requests
| where timestamp > ago(10m)
| where cloud_RoleName == "ordering"
| extend revision = tostring(customDimensions["service.version"])
| summarize total = count(), failed = countif(success == false) by revision
| extend failureRate = round(100.0 * failed / total, 2)
```

### Measuring delivery: the DORA metrics

The DORA research programme found four measures that separate strong delivery teams from weak ones:

| Metric | Question | SwiftBite before | SwiftBite after (goal) |
|---|---|---|---|
| **Deployment frequency** | How often do we ship to production? | Every two weeks per service | Several times a day |
| **Lead time for changes** | Commit to production, how long? | Days | Under a day |
| **Change failure rate** | What share of deploys cause a failure? | High and unmeasured | Measured, falling |
| **Time to restore service** (newer reports call it failed deployment recovery time) | How long to recover from a bad deploy? | 30+ minutes | Minutes, often seconds |

> **Aha!** Speed and stability are **not** a trade-off. The DORA research consistently shows that teams who deploy more often also have **fewer** and **shorter** failures, because small changes are easier to understand and undo.

### Replay: the same Friday, with the new process

**Month 36. Friday, 18:40.** Checkout v2.1 (a follow-up change) is going out. Here's what happens now:

- **Tuesday:** the **expand** migration added the new column. Nothing else changed. Rollback-safe.
- **Wednesday:** the new Ordering code was **deployed** as revision `r9f3c2a` with **0% traffic**, behind the `CheckoutV2` flag (off). Smoke tests ran against the revision's label URL.
- **Thursday:** the flag went on for **staff**, then for the **web** and **iOS** client groups at 10%, then 50%. The canary dashboards were green.
- **Friday 18:40:** the flag goes to **5% of Android users**, the one group that worried everybody.

**18:43.** The Android cohort's payment success rate drops below its normal band. The alert fires. The action group flips `CheckoutV2` **off for Android**. Flags refresh within 30 seconds.

**18:44.** Android payments are back to normal. **Fifty-odd** customers saw an error and retried successfully. Nobody had to rebuild anything. Nobody had to write a reverse migration.

**18:50.** Dev finds the bug (a currency rounding issue in the Android client's request) and opens a fix for Monday. Maya is at dinner. She finds out from the automated message, smiles, and goes back to her food.

The same week as a timeline. Each day widens the blast radius a little, and only after the last step looked safe:

```mermaid
timeline
  title The replayed week, Checkout v2.1
  Tuesday : Expand migration adds the new column : Still rollback-safe
  Wednesday : New revision deployed with 0% traffic : CheckoutV2 flag off : Smoke tests on the label URL
  Thursday : Flag on for staff : Web and iOS groups at 10%, then 50%
  Friday evening : Flag on for 5% of Android users : Alert fires three minutes later : Flag off for Android within 30 seconds
```

Lakshmi's three questions, answered:
1. **Why did 100% get it at once?** → Now: canary revisions and targeted flags. Blast radius: 5% of one platform.
2. **Why did rollback take 30 minutes?** → Now: flags and traffic weights. Rollback: about a minute, automatic.
3. **Why couldn't old code run on the new database?** → Now: expand-and-contract. The old code always can.

## Production war stories

> **Production war story: the sticky setting that wasn't.** (Illustrative, and painfully common.) A team deployed to a staging slot that pointed at the **staging** database. The connection string was **not** marked as a slot setting. After the swap, production was talking to the staging database for 20 minutes, writing real orders into a test system. **Lesson:** mark every environment-specific setting as a **slot setting**, and use **swap with preview** so production settings are applied and validated before the swap completes.

> **Production war story: the canary that only saw robots.** SwiftBite's first automated canary looked perfect. At 1% traffic during a quiet afternoon, it received mostly health checks and a handful of real requests. It went to 100% and broke a rare promo-code path within an hour. **Lesson:** a canary needs **enough real traffic** to be meaningful. Hold steps long enough, run canaries at busy times, or target cohorts that exercise the risky path, and watch **business** metrics, not just HTTP 500s.

> **Production war story: the flag that outlived its feature.** A flag called `NewPricingEngine` stayed in the code for 18 months. When someone finally removed it, they discovered that three teams had built features assuming it was **off** in one region. Removing it took a project of its own. **Lesson:** release flags are **temporary**. Owner, expiry date, weekly report, and deletion as part of "done".

> **Production war story: the 2 a.m. portal fix.** During an incident, an engineer widened a firewall rule by hand in the portal. Two weeks later, the next infrastructure deploy put the old rule back, and the incident came back too. **Lesson:** emergency changes are fine, but they must be **written back into the IaC** the next morning. Regular what-if runs catch drift before it bites.

## Interview corner

1. **"What's the difference between blue-green and canary deployments?"** Blue-green switches all traffic at once between two complete versions and gives instant rollback; canary sends a small, growing share of traffic to the new version so only a few users see a bad change. See [Interview · Junior and mid-level](#services-interview-junior).
2. **"How do you change a database schema with zero downtime?"** Expand and contract: add new structures first, make code work with both, backfill in batches, switch reads, and remove the old structures in a later release. See [Interview · Senior](#services-interview-senior).
3. **"Deploy vs release: why separate them?"** So you can put code on servers safely and control who experiences it with flags and traffic weights, making rollback a configuration change instead of a redeploy.
4. **"How would you make rollback automatic?"** Tag telemetry by version, alert on per-version error and business metrics, and have the alert trigger an action that resets traffic weights and flags. See [Interview · Principal and architect](#services-interview-principal).
5. **"Why shouldn't you run EF Core migrations at app startup?"** Many replicas race to migrate the same database at once; migrations should run once, as a pipeline step, with a reviewed script or bundle.

## Key takeaways

- **Deploy is not release.** Separate them with feature flags and traffic splitting.
- Every strategy trades **blast radius** and **time to undo** against cost and complexity: recreate, rolling, blue-green, canary, flags, dark launches.
- On Azure: **App Service slots** for blue-green, **Container Apps revisions** for canary without Kubernetes, **Argo Rollouts / Flagger / Istio** on AKS, **App Configuration** for flags.
- **Expand and contract** keeps the database compatible with old and new code at the same time. Without it, no rollback is truly safe.
- Old clients (especially mobile apps) live for months. Keep APIs **backward-compatible**.
- **Infrastructure as code** (Bicep or Terraform) + **CI/CD with OIDC** + **automated rollback from alerts** turns deployments into boring, frequent, small events.
- Measure delivery with the **DORA** metrics; speed and stability improve together.

## Sources

- Microsoft Learn: Set up staging environments in Azure App Service (deployment slots, swap with preview, auto swap) — https://learn.microsoft.com/azure/app-service/deploy-staging-slots
- Microsoft Learn: Traffic splitting and revisions in Azure Container Apps — https://learn.microsoft.com/azure/container-apps/traffic-splitting
- Microsoft Learn: Blue-green deployment in Azure Container Apps — https://learn.microsoft.com/azure/container-apps/blue-green-deployment
- Microsoft Learn: Feature management overview and Azure App Configuration feature flags (.NET) — https://learn.microsoft.com/azure/azure-app-configuration/feature-management-overview
- Microsoft Learn: Variant feature flags — https://learn.microsoft.com/azure/azure-app-configuration/concept-feature-management
- Microsoft Learn: Bicep documentation, what-if and deployment stacks — https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Microsoft Learn: Use GitHub Actions to connect to Azure with OpenID Connect — https://learn.microsoft.com/azure/developer/github/connect-from-azure
- Microsoft Learn: Azure Pipelines environments, approvals and checks — https://learn.microsoft.com/azure/devops/pipelines/process/approvals
- Microsoft Learn: EF Core migrations in team environments and migration bundles — https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying
- Microsoft Learn: Azure Developer CLI overview — https://learn.microsoft.com/azure/developer/azure-developer-cli/overview
- Argo Rollouts documentation — https://argoproj.github.io/rollouts/
- Flagger documentation — https://docs.flagger.app/
- Martin Fowler: BlueGreenDeployment, CanaryRelease, ParallelChange and FeatureToggle (Pete Hodgson) articles — https://martinfowler.com/
- Jez Humble and David Farley, *Continuous Delivery* (Addison-Wesley).
- Nicole Forsgren, Jez Humble and Gene Kim, *Accelerate* (IT Revolution), and the DORA research programme — https://dora.dev/
