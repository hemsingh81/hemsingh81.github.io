---
title: Chapter 9 · Zero-downtime deployments
track: Services
date: 2026-12-01
summary: How SwiftBite stopped being afraid of Friday releases. It covers recreate, rolling, blue-green, canary, feature flags, database changes with no downtime, infrastructure as code and CI/CD on Azure, each with real rollback examples.
---

Friday, 18:40. Coats are on, bags are packed, and somebody says in a friendly voice: "It's just one small release." You know this moment, and you know the feeling in your stomach. After this page, you can give new code to a few people first, watch it, and take it back before most customers notice.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between deploy and release
- Compare rolling, blue-green, canary and feature flags
- Change a database without downtime
- Automate releases with infrastructure as code and CI/CD
- Plan how to roll back

## In short

Releasing code should be **boring**. In this chapter, a Friday release breaks payments for 40 minutes. The rollback (going back to the old version) takes 30 of those minutes.

With the methods on this page, a rollback takes seconds, not half an hour.

> **Related tracks:** [Kubernetes and AKS: Ch 3 · Pods, deployments and pod lifecycle mastery](#k8s-pod-lifecycle);
> [Kubernetes and AKS: Ch 10 · GitOps continuous delivery with Flux and Argo CD](#k8s-gitops);
> [LLMOps and AI Evaluation: Ch 6 · Continuous evaluation in CI/CD, versioning and safe rollouts](#llmops-cicd-gates).

## Words you need

| Word | Simple meaning |
|---|---|
| Deploy | Put new code on the servers |
| Release | Let users use the new code |
| Rollback | Go back to the old version |
| Downtime | Time when the system does not work |
| Blast radius | How many users a bad change affects |
| Canary | Send a small share of users to the new version first |
| Blue-green | Two full copies; switch traffic between them |
| Feature flag | A switch that turns a feature on or off without a deploy |
| Pipeline | Automatic steps that build, test and deploy code |
| Migration | A change to the database structure |
| Smoke test | A quick check that the main things work |
| IaC | Infrastructure as code: servers described in files |
| CI/CD | Automatic build, test and release |

## The crisis

**Month 34. 7 million users. Friday, 18:40.**

The new checkout, **Checkout v2**, has taken six weeks to build. It is faster and supports split payments. The marketing team has already planned the announcement for Monday. Amit's team has tested it well on the web app. At 18:40, Amit clicks "Run pipeline" on the Ordering service.

The office is half empty. The big screen by the kitchen shows the Friday order graph going up, as it does every week at this hour. "Green everywhere," Amit says to nobody, and clicks.

The pipeline builds a new image, runs the tests (all pass), changes the database, and deploys the new revision (version) of Ordering to Container Apps. It uses single-revision mode: when the new revision is healthy, it gets **100% of traffic**. At 18:46 the deploy finishes. Amit posts a rocket emoji in the team channel.

**18:52.** Ritu's phone buzzes. Payment failures have gone up from 0.3% to 11%. She types one line in the channel: "Amit. Are you seeing this?"

**18:55.** The failures page in Application Insights shows a pattern: **every** failure comes from the **Android app**. iOS and web are fine.

**18:58.** They find the cause. The Android app (version 7.2, used by most Android customers) sends the payment method as `"paymentType": "CARD"`. Checkout v2 expects a new object, `"payment": { "method": "card" }`. The web and iOS apps were updated last week. The Android update is still waiting for the app store to review it.

**19:01.** "Roll back!" says Meera.

Then it gets worse:
- Nobody can quickly find the old image, because it has no clear tag. The pipeline must **rebuild** the old commit: 9 minutes.
- The database migration **deleted** the old `PaymentType` column and replaced it with a JSON column. The old code cannot run with the new structure. Someone must write a reverse migration by hand, under pressure, on a Friday evening, in the dinner rush: 14 minutes.
- Then deploy again: 5 more minutes.

**19:31.** The rollback finishes. Android payments work again. In total, Android customers had **40 minutes** of failing payments in the busiest hour of the week. About a third of a Friday dinner rush was lost for this group, with many angry reviews.

On Monday, Anita books a room for the review meeting. She writes three questions on the whiteboard:
1. Why did **100%** of users get the new code at once?
2. Why did rollback take **30 minutes** instead of 30 seconds?
3. Why couldn't the old code run against the new database?

By the end of this chapter, you will answer all three. Then the same Friday comes back.

> **Aha!** Most release disasters are not caused by bad code alone. They are caused by **giving bad code to everyone at once** and **not being able to undo it quickly**. Fix these two things, and bugs become small, short events, not big news.

## The concept in plain English

> [!IMPORTANT]
> Deploy puts code on servers. Release lets users see it. Keep the two apart.

### Deploy is not release

This is the most useful idea in the chapter:

- **Deploy** = putting new code onto servers.
- **Release** = letting users experience it.

In SwiftBite's Friday disaster, both happened at the same moment. If you join the two, every deploy puts every customer's evening at risk. Good teams keep them apart.

"So the code is live on Tuesday?" Meera asks.

"It's **deployed** on Tuesday," Amit says. "It's live when a customer can touch it. Maybe on Thursday."

"And if it looks wrong on Wednesday?"

"Then never. And no customer will know that it was there."

**The everyday example:** think of a **restaurant adding a new dish**.

- A bad restaurant prints new menus overnight and hopes the chef got it right.
- A good restaurant cooks the dish in the kitchen first (deploy). The staff taste it. It offers the dish to a few tables (canary) and watches their faces. Only then does it go on the menu (full release).
- If table 4 does not like it, the waiter just stops offering it (rollback).

But a waiter cannot take back a plate that was served, and your code cannot un-send an email or remove a card charge. Separating the switches limits **who** gets the bad plate, not what it already did.

**Worked example:** the replay at the end of this chapter. The code stays at 0% for two days while a flag (a switch) lets in more users, one step at a time. Each step can be undone.

> **Boundary check:** this split helps only if the new code does **nothing** while the switch is off. A deploy that also runs a destructive migration (deletes data) or starts a new background job has already released something, with or without a flag. On that Friday, for example, the old column was gone before the first customer saw the new checkout.

**Special cases:**

- **Actions at startup.** Code that creates a Service Bus subscription or adds data when it starts will act on deploy. Put it behind the flag or into a reviewed pipeline step.
- **Mobile apps.** You cannot roll back an app store release, and old app versions live for months. Release mobile features hidden (dark) and turn them on from the server.

### The two numbers that matter

For every release method, ask two questions:
1. **Blast radius:** how many users see a bad change before you notice it?
2. **Time to undo:** how long from "this is broken" to "everyone is back on good code"?

Each method below trades these against **cost** (extra servers) and **difficulty** (more parts). For example, a second full copy of the system lets you go back in seconds, but for some time you pay for two.

**The everyday example:** we judge a fire by how many rooms it reaches before the alarm, and how long the water sprinklers take. Here are Friday's numbers, with illustrative user counts:

| | Blast radius | Time to undo |
|---|---|---|
| **The real Friday** | Every Android checkout, say 6,000 people | 40 minutes |
| **5% Android canary, automatic rollback** | About 300 people | About 4 minutes |

The same bug, with about two hundred times less damage. Only the release process changed.

> **Boundary check:** both numbers measure **visible** failures. A bug that quietly writes wrong data (a delivery fee rounded wrongly) looks tiny on the dashboard but is huge in the database. Only checks on business numbers catch it.

### Strategy 1: Recreate (in-place)

**How it works.** Stop the old version, deploy the new version, and start it.

**The example.** Closing the restaurant for an hour to change the menu.

```mermaid
flowchart TB
  A["v1 running"] --> B["Stop v1<br/>DOWNTIME starts"]
  B --> C["Deploy v2"]
  C --> D["Start v2<br/>DOWNTIME ends"]
```

| | |
|---|---|
| **Why / when** | Dev and test environments. Single workers that must never run twice. A planned maintenance time for a big change that does not work with the old one. |
| **Pros** | The simplest method. Never two versions at once. No extra capacity. |
| **Cons** | Downtime on every deploy. A rollback is another full recreate. |
| **Cost** | Lowest |
| **Rollback time** | Same as a deploy (minutes) |

**On Azure:** a zip deploy to an App Service app restarts it where it is; an AKS Deployment with `strategy: Recreate`; a Container Apps job.

**SwiftBite rollback example.** The nightly payouts job (paying restaurants) uses recreate on purpose: two copies running at once could pay a restaurant twice. If a new payouts version fails, they run the old image tag again before the next night. Downtime does not matter for a job that runs once a day.

> **Boundary check:** "never two versions at once" is true only if the platform forces it. Also, stopping a program does not finish its work. A payouts run stopped halfway still needs idempotent steps (safe to repeat) to continue safely.

**Special cases:**

- **Stopping is not instant.** Kubernetes sends `SIGTERM` (a "please stop" signal) and waits for a set time. A pod that ignores it makes your downtime longer. See [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door).
- **Overlapping runs.** A job that runs past its next start time makes two copies anyway. Use a lease (a temporary lock) so only one runs.

> **Mini-challenge:** Amit wants to move the payouts job to a rolling update "so it has zero downtime like everything else". What could go wrong?
>
> <details><summary>Answer</summary>
>
> During the update, a v1 and a v2 replica could both take tonight's payouts and pay Spice Route Kitchen twice. Zero downtime has no value for a nightly job. Keep recreate, and add a lease.
>
> </details>

### Strategy 2: Rolling update

**How it works.** Replace instances a few at a time. During the update, **both versions serve traffic**.

**The example.** Training waiters one at a time, so the restaurant never closes.

```mermaid
flowchart TB
  S0["4 pods: v1 v1 v1 v1"] --> S1["Add 1 v2, wait until ready<br/>v1 v1 v1 v1 v2"]
  S1 --> S2["Remove 1 v1<br/>v1 v1 v1 v2"]
  S2 --> S3["Repeat until done<br/>v2 v2 v2 v2"]
```

**On AKS**, this is the default for Deployments:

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

`kubectl rollout undo deployment/catalog` rolls back by doing the same update in reverse.

**On App Service** with several instances, a normal deploy updates the app on all instances and restarts them. It is not a carefully controlled rolling update. So App Service teams use **slots** (the next method) instead.

**On Container Apps**, single-revision mode creates the new revision, waits until it is healthy, and then moves traffic to it. So you get no downtime by default, but the switch is **all at once** when it is ready.

| | |
|---|---|
| **Why / when** | Services that keep no state and have good health checks. Changes that still work with the old version. |
| **Pros** | No downtime. Little extra capacity. Built into Kubernetes. |
| **Cons** | Two versions run at the same time, so they must work together. A rollback is another update. A bad version slowly reaches everyone. |
| **Cost** | Low (a few extra instances) |
| **Rollback time** | Minutes (another rolling update) |

> **Watch out!** **Readiness probes** (checks that ask "can you take traffic?") make rolling updates safe. Without them, Kubernetes sends traffic to a pod that is still starting, and your "zero downtime" deploy produces many 502 errors. Make `/health/ready` check the things that really matter (can I reach my database?). Keep `/health/live` simple (am I running at all?).

**Worked example.** With the YAML above (8 replicas, `maxSurge: 25%`, `maxUnavailable: 0`):

1. Kubernetes starts 2 new pods.
2. It waits until each has been ready for 20 seconds.
3. It removes 2 old pods.
4. It repeats this four times.

For these few minutes, any menu request can go to either version. The maths is in [The rolling update maths: maxSurge and maxUnavailable](#k8s-pod-lifecycle/h-the-rolling-update-maths-maxsurge-and-maxunavailable).

> **Boundary check:** a rolling update proves that new pods are **ready**, not that they are **right**. For example, a Catalog v2 that shows every burger at the price of a cola starts fine. It passes every check and reaches 100%.

**Special cases:**

- **Readiness that checks a shared system.** If every pod checks Azure SQL and SQL has a short problem, old and new pods all become "not ready" together. The deploy has then caused an outage. Never check shared systems in the liveness check.

> **Mini-challenge:** Ritu sets `maxSurge: 0` and `maxUnavailable: 0` "to be extra safe". What happens?
>
> <details><summary>Answer</summary>
>
> The API server rejects it. With no extra pods and no missing pods, the update cannot move forward. One of them must be above zero. `maxSurge: 1, maxUnavailable: 0` is the usual safe choice.
>
> </details>

### Strategy 3: Blue-green

**How it works.** Run two complete environments: **blue** (current) and **green** (new). Deploy to green and test it with no customer traffic. Then **switch** all traffic from blue to green in one step. Blue stays running, ready for an instant switch back.

**The example.** Two identical kitchens. You prepare the new menu in the second kitchen while the first one keeps cooking. At 18:00 you change which kitchen the waiters use. A problem? Go back to the first kitchen.

```mermaid
flowchart TB
  U["Users"] --> R["Router<br/>slot swap or Front Door"]
  R -- "100% before switch" --> B["Blue: v1<br/>current production"]
  R -.->|"0% before switch, 100% after"| G["Green: v2<br/>deployed, warmed up, tested"]
  G --> DB[("Shared database<br/>must work for v1 AND v2")]
  B --> DB
```

**On App Service: deployment slots.** A slot is a running copy of your app with its own URL (for example `swiftbite-partner-portal-staging.azurewebsites.net`). The steps:

1. Deploy v2 to the **staging** slot.
2. App Service **warms it up** (it calls your app's warm-up path on every instance).
3. Run smoke tests against the staging URL.
4. **Swap.** App Service switches traffic between production and staging. The old version is now in staging, still warm.
5. A problem? **Swap back** in seconds.

```bash
# Deploy to staging, then swap into production
az webapp deploy --resource-group rg-swiftbite-prod --name swiftbite-partner-portal \
  --slot staging --src-path ./publish.zip --type zip

az webapp deployment slot swap --resource-group rg-swiftbite-prod \
  --name swiftbite-partner-portal --slot staging --target-slot production
```

Four slot features that you must know:

| Feature | What it does | Why it matters |
|---|---|---|
| **Slot settings ("sticky" settings)** | An app setting or connection string marked as a slot setting **stays with the slot** and does not move in a swap | Staging must keep using the staging database, and production the production one |
| **Swap with preview** (swap in several steps) | First gives production's settings to the staging slot, lets you check, then finishes the swap | Catches "works with staging settings, fails with production settings" bugs before customers see them |
| **Auto swap** | Swaps staging into production by itself after a good deploy and warm-up | Fast continuous release, but you lose the manual check, so you need good tests |
| **Warm-up** | App settings like `WEBSITE_SWAP_WARMUP_PING_PATH` (and the application initialization module on Windows) control what is called before the swap | No slow first requests after a swap |

*(Slots need the Standard tier or higher; the number of slots depends on the tier. Check current limits.)*

**On Front Door: blue-green for the whole environment.** Sometimes "blue" and "green" are complete stacks (say, two Container Apps environments, or two regions). Put both behind **Azure Front Door** as origins with **weights** (or in separate origin groups).

Switch by changing the weights from 100/0 to 0/100. DNS does not change, and Front Door switches quickly.

**On Container Apps:** in multiple-revision mode, deploy the new revision with 0% traffic. Test it through its **revision label URL**. Then move traffic from 0 to 100. This is blue-green with revisions.

| | |
|---|---|
| **Why / when** | You want instant rollback, and a full test of the new version on production systems before users see it |
| **Pros** | Instant switch and instant rollback. Test the real thing with no effect on customers. |
| **Cons** | Up to double capacity during the switch. **The database is shared**, so both versions must work with it. All users switch at once. |
| **Cost** | Medium to high (two environments, at least for a short time) |
| **Rollback time** | Seconds |

> **Watch out!** Blue-green makes **code** rollback instant. It does **nothing** for the **database**. If green runs a migration that blue cannot work with, swapping back puts blue on a broken database structure. This is exactly what happened to SwiftBite on Friday. See the database section below.

Real kitchens have separate fridges, but blue and green almost always share one database, cache and broker. So going back to the first kitchen works only if green has not changed the shared fridge.

**Worked example.** Amit deploys partner portal v5 to `staging` at 14:00. He runs swap with preview (production's settings are applied, with no partners yet), tests it quickly, and finishes the swap at 14:08. At 14:31 Spice Route Kitchen reports that the photo upload button is gone.

Amit swaps back. By 14:32 everyone is on v4, which was still warm in the staging slot.

> **Boundary check:** blue-green is a fast **switch**, not a slow one. At the swap, 100% of users move. So a bug in a rare case is found with everyone watching. Use it together with flags when you need a small blast radius.

**Special cases:**

- **Sessions in memory.** Session data and caches inside the program do not move with the swap, so users may be signed out. Keep sessions in a shared store.
- **Background work runs in both slots.** A WebJob or timer in staging runs too, maybe with production settings after a swap. Protect it with a lease or an environment check.

> **Mini-challenge:** after a swap, the portal suddenly lists restaurants called "Test Kitchen 7". No code changed. What is the most likely cause?
>
> <details><summary>Answer</summary>
>
> The connection string was not a slot setting. So it moved with the code, and production now reads the staging database. Mark it sticky and use swap with preview. It is the first war story below.
>
> </details>

### Blue-green with queue consumers and background workers

Blue-green runs the old version (blue) and the new one (green) side by side. You then switch web traffic. That switch doesn't touch work that arrives from queues or timers.

A background worker pulls its own messages. So SwiftBite's blue order worker keeps taking messages after the front door points at green. One order may start in old code and finish in new code. A timer job may run twice.

Make the switch of workers its own step in the release:

1. Start green with its consumers and timers turned off.
2. Stop blue from taking new messages, and let it finish the ones it holds.
3. Turn on green's consumers.
4. Keep blue ready, with consumers off, until you're sure.

An app setting can turn each listener on or off. For rollback, do the same steps the other way round. Messages written by green must still be readable by blue. Keep handlers safe to repeat, because a stopped worker's message can be delivered again.

To see that it works, log the version with every processed message. After the switch, the count for blue should fall to zero and stay there.

### Strategy 4: Canary releases and traffic splitting

**How it works.** Send a **small share** of real traffic to the new version. Watch error rates, delay and business numbers. If they are healthy, increase: 1% → 10% → 50% → 100%. If not, send 0% to the canary. Only a few users ever see a bad version.

**The example.** Coal miners used to take a canary (a small bird) into the mine. If the air was bad, the bird showed it first. Your canary version is that bird: a few users take the risk, so others do not have to.

```mermaid
flowchart TB
  U["All Ordering traffic"] --> SPLIT["Traffic split"]
  SPLIT -- "90%" --> STABLE["Stable revision<br/>ordering v41"]
  SPLIT -- "10%" --> CAN["Canary revision<br/>ordering v42"]
  CAN --> MON["Watch canary only<br/>error rate, p95 latency, payment success"]
  MON -- "Healthy" --> UP["Increase to 25, 50, 100%"]
  MON -- "Unhealthy" --> DOWN["Set canary to 0%<br/>automatic rollback"]
```

**On Container Apps: revisions and traffic weights.** This is the simplest canary on Azure without running Kubernetes.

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

**On AKS:** there are three common ways:

| Tool | How it splits traffic | Notes |
|---|---|---|
| **Argo Rollouts** | Replaces the Deployment with a Rollout resource that has canary steps (`setWeight: 10`, `pause`, analysis) | Can check Prometheus or other data automatically and stop the release by itself |
| **Flagger** | Watches a Deployment and moves traffic step by step through a mesh or ingress, using measures | Works well with Istio and several ingress controllers |
| **Istio service mesh** (AKS add-on) | `VirtualService` weights between two groups (subsets) | Detailed control, including routing by header ("send all internal staff to v42") |

This is what an Argo Rollouts canary looks like:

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

**On API Management:** APIM can spread traffic over a **backend pool** with weights. So you can send a share of calls to a new backend version. APIM **revisions** are for changing the *API definition* safely (test a revision, then make it current). Both help with canaries at API level.

**On App Service: "testing in production".** Send a share of production traffic to a slot:

```bash
az webapp traffic-routing set --resource-group rg-swiftbite-prod \
  --name swiftbite-partner-portal --distribution staging=10
```

A routing cookie keeps each user on the same slot, so they do not jump between versions.

| | |
|---|---|
| **Why / when** | Busy, high-risk services where you want proof from real traffic before the full release |
| **Pros** | Very small blast radius. Real users, data and devices. A rollback is a weight change. |
| **Cons** | Two versions stay in production longer. Needs good measures for each version. With little traffic, results are unclear. |
| **Cost** | Low to medium |
| **Rollback time** | Seconds |

> **Aha!** A canary is only as good as the **measures you watch for each version**. If your dashboards mix v41 and v42, a 10% canary that fails 100% of the time looks like "a small 10% problem" and people ignore it. Tag your telemetry with the version or revision. (Container Apps puts the revision name in the environment. Add it to OpenTelemetry resource attributes, see Ch 4.)

But the bird felt all of the air. Your canary warns only about what your measures watch, in the traffic it really got.

**Worked example: is 10% for 10 minutes enough?** Say Ordering handles 600 checkouts a minute at Friday peak, with 0.3% normal failures (illustrative):

| Canary share | Checkouts in 10 min | Failures if healthy | If v42 fails 3% |
|---|---|---|---|
| 1% | 60 | about 0.2 | about 2 |
| 10% | 600 | about 2 | about 18 |

At 1%, two failures could be luck. At 10%, 18 against 2 is a clear signal. Make each step large enough that the canary sees **enough of the events you fear**.

> **Boundary check:** a canary limits how many users meet a bug. It does not limit what the bug does to **shared** things. A damaged shared row or a broken event hurts everyone, at 1% or at 100%.

**Special cases:**

- **Queue consumers ignore weights.** Weights apply to HTTP ingress only. A canary Service Bus consumer takes messages according to the number of replicas. So control canary consumers by replica count or a filtered subscription.
- **Users moving between versions.** One user's requests can reach v41 and then v42 in the middle of checkout. Keep the versions able to talk to each other, or use sticky routing where the platform supports it (check the current docs for Container Apps with several revisions).

> **Mini-challenge:** the script rolls back when v42's failure rate goes over 2% for 5 minutes. PayFlow has problems, and failures reach 4% on **both** revisions. What happens, and what should happen?
>
> <details><summary>Answer</summary>
>
> It rolls back v42, which did nothing wrong. This is cheap, but it teaches people to ignore rollbacks. Roll back only when v42 is clearly worse than v41 in the same time period.
>
> </details>

### A/B testing is not a canary

They look alike (two versions, split traffic), but they answer different questions:

| | Canary | A/B test |
|---|---|---|
| **Question** | "Is the new version **safe**?" | "Is the new version **better** for the business?" |
| **Measures** | Errors, delay, crashes, payment failures | Conversion (share who buy), basket size, users who return |
| **Time** | Minutes to hours | Days to weeks, until the result is reliable enough (statistically) |
| **Who decides** | Engineers, often automatically | Product team, using data |
| **Usual tool** | Traffic weights, Argo Rollouts | Feature flag variants that keep each user in one group |

SwiftBite does both. First a **canary** of Checkout v2 to prove it is safe. Then an **A/B test** of a one-tap reorder button to prove it is worth keeping.

**The everyday example:** a canary is like a ten-minute taste test to check that nobody gets ill. An A/B test is like serving two versions for a month to see which one people order again. It needs hundreds of diners.

> **Boundary check:** an A/B test tells you **that** a version won, not **why**. It is true only for the people and period you tested.

### Dark launches and shadow traffic

- **Dark launch:** put the new code in production but keep it **off** (behind a feature flag) or hidden from users. It runs, you can test it inside the company, and nobody else notices.
- **Shadow (mirrored) traffic:** send a **copy** of real requests to the new version and **throw away** its answers. You compare behaviour and speed without affecting anyone.

On Azure, the Istio add-on on AKS supports traffic mirroring. In API Management, a `send-one-way-request` policy can send a copy of a request to another backend without waiting for it.

> **Watch out!** Shadow only requests that **just read** and are **safe to repeat**. A copy of "charge Geeta's card" sent to a shadow Payments service would really charge her twice. Shadow searches, menu reads and price calculations. Never payments, orders or notifications.

**The everyday example:** a trainee pilot in a simulator flies the captain's exact route at the same time. Everything is compared, and nothing moves the real plane. But the simulator has its own engines, and your shadow usually shares the real database. So its practice load is real load.

**Worked example.** For a week, APIM copies every `GET /menus/search` to the new search service. On Monday, 6% of results are different (a missing filter). By Friday only 0.5% are, mostly spelling fixes (illustrative). Only then does it get a canary.

> **Boundary check:** shadowing proves that the new version **behaves like** the old one on real reads. It says nothing about writes. It also doubles the load on anything the two share.

**Special cases:**

- **Hidden writes.** A "read" that updates a last-viewed time or fills a shared cache is not read-only. Check what the code does, not just the HTTP verb.

### Strategy 5: Feature flags, the remote control for your code

**How it works.** Put new behaviour inside an `if` that reads a **flag** (a switch) from a central settings service. Deploy the code with the flag off. Turn it on for staff, then 5% of customers, then everyone. If something goes wrong, turn it off in seconds, **with no deploy**.

**The example.** A dimmer switch on a new lamp. You install it with the light off. You can then turn it up slowly, or off at once.

On Azure, flags live in **Azure App Configuration**. .NET uses them with **Microsoft.FeatureManagement**:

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

With the **targeting filter** you can say: "on for the `staff` group, on for the `android-beta` group, and 5% of everyone else". A user stays in or out every time.

**Variant feature flags** do more. Instead of on or off, a flag returns a **variant** (for example "one-tap" or "two-step" reorder). This is how you run A/B tests:

```csharp
var variant = await variantFeatures.GetVariantAsync("ReorderButton", ct);
var style = variant?.Name ?? "two-step";
```

There are several kinds of flags, and each should live for a different time:

| Flag type | Purpose | Lifetime |
|---|---|---|
| **Release flag** | Hides unfinished or risky features; releases them step by step | Days to weeks, then delete |
| **Experiment flag** (variants) | A/B tests | Until the test ends |
| **Ops flag / kill switch** | Turns off a costly or failing feature under load | Long-lived, on purpose |
| **Permission flag** | Features for certain customers or plans | Long-lived. Real authorisation is often better. |

> **Watch out!** **Flag debt** (too many old flags) is real. Every flag doubles the number of paths through your code. For example, three flags already make eight paths. SwiftBite's rule: every release flag has an **owner** and an **end date** in its description. A weekly report lists flags older than 30 days. A feature is not "done" until its flag is removed.

| | |
|---|---|
| **Why / when** | Keeping deploy and release apart; trunk-based development (everyone works on one main branch); kill switches; experiments |
| **Pros** | Rollback in seconds without a deploy. Choose exactly who sees what. Ship unfinished code safely. |
| **Cons** | More code paths to test. Flag debt. You depend on the flag service (save flags locally and choose safe defaults). |
| **Cost** | Low |
| **Rollback time** | Seconds (flag refresh interval) |

A dimmer works at once. But a flag changes only when each instance next **refreshes** it. So for up to one period, your instances disagree.

**Worked example.** `CheckoutV2` is set to: `staff` on, `ios` 50%, `android` 5%.

- A support agent in `staff` gets v2.
- Geeta on Android falls in the lowest 5% of the hash (a fixed number made from her user ID and the flag name). So she gets v2 on every request and every instance.
- Most Android customers get v1.
- If you set Android to 0%, she goes back to v1 at the next refresh.

> **Boundary check:** a flag switches **code paths**, not **data**. Orders that v2 saved in the new shape stay in the new shape after the flag is off. So the old path must cope with them.

**Special cases:**

- **Workers do not refresh by themselves.** `UseAzureAppConfiguration()` refreshes when HTTP requests arrive. A queue consumer must call `IConfigurationRefresher.TryRefreshAsync` on a timer.
- **One request, two answers.** A refresh in the middle of a request can change a flag between two checks. `IFeatureManagerSnapshot` gives a request one fixed value.

> **Mini-challenge:** at 18:43 the action group turns `CheckoutV2` off for Android. The web API follows within 30 seconds. The `payment-confirmed` queue consumer keeps running v2 code until someone restarts it. Why?
>
> <details><summary>Answer</summary>
>
> The consumer gets no HTTP requests. So the refresh step never runs, and it keeps the values from startup. Refresh on a timer in workers, and test kill switches on every kind of host.
>
> </details>

### Test kill switches and measure what they free

A kill switch is a flag that turns a feature off quickly, often to save capacity during a rush. Teams list them by what feels optional. That doesn't tell you what each one saves.

Suppose SwiftBite can switch off reviews and live delivery estimates. Reviews come from a cache, so turning them off hardly helps the database. Estimates read it on every page view. Also, a switch that nobody has flipped may hide the panel but still make the call.

Give every switch three measured numbers: capacity freed, sales or service lost, and time to take effect. The table shows illustrative results.

| Switch off | Database load freed | What users lose | Takes effect in |
|---|---|---|---|
| Reviews | 1% | Social proof | 30 seconds |
| Delivery estimates | 25% | Arrival time on the menu | 30 seconds |

To get them, flip each switch during a load test at peak levels. Compare database reads, CPU and calls to other services before and after. Then order your list by capacity freed for each unit of harm. Repeat the test after major releases, because code changes can quietly break a switch.

### A change to a setting is a release too

A setting can change behaviour as much as code can. A rollout percentage, a timeout or a limit can reach every user in seconds.

**The everyday analogy:** turning one wrong dial on an oven ruins the food, although the oven itself is fine.

A common fault is the **unit**. One tool reads `5` as 5 per cent. Another reads a weight as a fraction, so `5` means "more than all". Seconds and milliseconds get mixed in the same way.

Treat settings like code:

1. Keep them in source control, and let a second person read each change.
2. Put the unit in the name, such as `rolloutPercent` or `timeoutMs`.
3. Check the range with a schema (a rule file), and reject values outside it.
4. Apply in steps: a small share, watch, then more.
5. Keep the last good value, and make return to it one command.
6. After the change, check the real effect, such as the share of traffic on the new version.

For illustration: SwiftBite wants 5 per cent of orders on a new fee service. The pipeline rejects `rolloutPercent: 500`. It also stops if more than 10 per cent of traffic reaches the new version in the first five minutes.

Step 6 is the one that saves you. The file can look right while the system reads it in another way.

**The mistake:** a settings screen with no review, because "it's not a deployment".

### The database: where zero downtime goes to die

Every method above runs **two versions of code** against **one database** for some time. So every change to the database structure (schema) must work for **both** versions. The pattern that makes this possible is **expand and contract** (also called **parallel change**): first add, later remove.

```mermaid
flowchart TB
  E["1 · Expand<br/>add the new column or table<br/>old code ignores it"] --> M["2 · Migrate<br/>new code writes BOTH old and new<br/>backfill old rows in batches"]
  M --> S["3 · Switch<br/>new code reads the new column<br/>old version fully retired"]
  S --> C["4 · Contract<br/>remove the old column<br/>in a LATER release"]
```

This is how the Friday change *should* have been done:

| Release | Database | Code | Safe to roll back? |
|---|---|---|---|
| **R1** | Add a nullable (may be empty) `PaymentDetails` JSON column. Keep `PaymentType` | Unchanged | Yes |
| **R2** | No change | Checkout v2 accepts **both** the old `paymentType` field and the new `payment` object, and writes **both** columns | Yes, v1 still reads `PaymentType` |
| **R3** | Fill `PaymentDetails` for old rows (backfill), in small batches | Reads `PaymentDetails` first, then `PaymentType` if empty | Yes |
| **R4** (weeks later, when no old clients are left) | Delete `PaymentType` | Support for the old field removed | Only forward from here, but nobody needs the old version |

Meera counts the rows. "Four releases, for one column?"

"On that Friday, we did it in one," Anita says.

Nobody asks for the shorter way again. These are the rules that SwiftBite now follows:
- **Never** rename or delete a column in the same release that stops using it.
- **Only adding** (new nullable columns, new tables, new indexes built online) is always safe.
- **Breaking changes** happen only in the **contract** (remove) step, at least one release later.
- Large backfills run in **batches**, not one huge `UPDATE` that locks the table (remember the locked Orders table in Chapter 1?).

**EF Core migrations in pipelines.** Do not call `Database.Migrate()` when the app starts. With 10 replicas, 10 copies would race to change the same database. Instead, run migrations as a **separate pipeline step** before the deploy:

```bash
# Option A: generate an idempotent SQL script, review it, apply it
dotnet ef migrations script --idempotent --output migrate.sql

# Option B: build a self-contained migration bundle and run it in the pipeline
dotnet ef migrations bundle --self-contained --output efbundle
./efbundle --connection "$ORDERING_DB_CONNECTION"
```

In production, the bundle connects with a managed identity (Ch 10), not with a password stored in the pipeline.

> **Aha!** The old trick "just roll back the code" works only if the database is **backward-compatible** (old code still works with it). Expand-and-contract is what makes every other method in this chapter truly safe.

**The everyday example:** replacing a busy road bridge. You build the new bridge next to the old one, move the traffic across, wait, and only then remove the old one.

But cars use one bridge at a time, and your code often writes to **both** columns at once. Keeping two copies of the data the same is the hard part.

> **Boundary check:** expand-and-contract takes **several releases and weeks**, not minutes. Some changes (the type of a primary key, splitting a huge table) are projects of their own. The deeper guide is in [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases).

**Special cases:**

- **A new `NOT NULL` column with no default.** Old code's inserts fail. Add it as nullable or with a default, and make it stricter in the contract step.
- **Two writes that drift apart.** One code path forgets the old column, and a rollback then reads empty values. Run a "do the columns differ?" check before you contract.

> **Mini-challenge:** Promotions wants to rename `Orders.DiscountCode` to `PromoCode`. Amit suggests one `sp_rename` "because it is instant". How should it be done?
>
> <details><summary>Answer</summary>
>
> Do it across three or four releases:
> - Expand: add `PromoCode`.
> - Migrate: write both, and backfill in batches.
> - Switch: read `PromoCode`.
> - Contract: delete `DiscountCode` when nothing reads it.
>
> The rename itself is instant. But the old code that is still running during the deploy fails as soon as it runs. It would be the Friday problem again in a new form.
>
> </details>

### The master comparison table

Read the rollback column first, then the price next to it.

| Strategy | Downtime | Blast radius | Rollback time | Extra cost | Complexity | Two versions live? | Best Azure tools |
|---|---|---|---|---|---|---|---|
| **Recreate** | Yes | Everyone | Minutes | None | Lowest | No | App Service in-place, AKS `Recreate`, Container Apps jobs |
| **Rolling** | No | Grows to everyone during the update | Minutes | Low | Low | Yes, for a short time | AKS Deployments, Container Apps single-revision mode |
| **Blue-green** | No | Everyone at the switch | Seconds | Medium to high | Medium | Only during the switch | App Service slots, Container Apps revisions, Front Door weights |
| **Canary** | No | Small, controlled | Seconds | Low to medium | Medium to high | Yes, for longer | Container Apps traffic weights, Argo Rollouts, Flagger, Istio, APIM weighted backends, App Service routing % |
| **Feature flags** | No | Exactly chosen users | Seconds, no deploy | Low | Medium (code paths) | Same deploy, both paths | Azure App Configuration + Microsoft.FeatureManagement |
| **Dark launch / shadow** | No | None (users do not see it) | N/A | Medium (extra load) | Medium to high | Yes | Feature flags, Istio mirroring, APIM one-way requests |

Meera puts her finger on one row. "Feature flags: seconds, no deploy, low cost. So why do we need the other five?"

"Because the code must get onto the servers first," Amit says. "A flag can't do that."

"And a flag can't bring back a column that you deleted," Ritu says.

**How to choose:** use several together. A typical SwiftBite release is:

- **rolling or revision-based deploy** for no downtime,
- a **feature flag** for the release,
- a **canary** for risky backend changes, and
- **expand-and-contract** for the database.

## Monolith vs microservices

One large app and many small services are released in different ways.

| Topic | Monolith | Microservices |
|---|---|---|
| **What gets deployed** | One big unit; every change ships everything | Each service ships by itself |
| **How often** | Not often; releases are big events | Often; many small deploys each day |
| **Blast radius** | A bad change can break every feature | A bad change usually breaks one service (unless others wait on it directly) |
| **Versions working together** | Inside one program, everything is the same version | Services and clients run different versions at the same time, always. **Contracts must be backward-compatible.** |
| **Database changes** | One schema, one migration, often in a planned time window | Each service owns its schema; expand-and-contract for each service |
| **Teamwork** | A fixed release schedule, code freeze | Separate pipelines. Consumer-driven contract tests stop one team from breaking others. |
| **Rollback** | Roll back everything | Roll back one service, if its API stayed compatible |
| **Pipelines** | One | Many; shared templates and doing things the same way become essential |

The Friday incident was really a **microservices problem**. The Android app and the Ordering service were **deployed separately**. So Ordering had to keep working with an older client.

In a monolith whose pages are built on the server, both would have shipped together. With separate mobile apps, **old clients live for months**. For example, a customer who never updates the app still sends `"paymentType": "CARD"` long after Checkout v2. Your APIs must accept that (Ch 7 covers API versions).

> **Aha!** In a distributed system, **"what version is running?" has many answers at the same time**. Design every change so that old and new can live side by side. That is the real meaning of "independently deployable".

**The everyday example:** a monolith release is like a theatre opening a new play on one night, with all actors learning the script together. Microservices are like a very long TV series where new actors arrive every week. Nobody can assume that others have read the newest script.

> **Boundary check:** you get separate deploys only when your contracts stay compatible. If two services must always ship together, they are really one unit.

> **Mini-challenge:** Promotions starts to require a `campaignId` field on `OrderPlaced` at 10:00. Ordering starts to send it at 14:00. What breaks in between, and what is the safe order?
>
> <details><summary>Answer</summary>
>
> Every event in those four hours has no such field. So Promotions rejects it, probably into a dead-letter queue. First, consumers accept the field as **optional**. Then the producer sends it. Only later (if ever) does it become required.
>
> </details>

## The Azure solution

The ideas are clear. Now SwiftBite builds them, so that nobody has to remember them at 18:40 on a Friday.

### Azure architecture at a glance

Look for the way back. At the bottom, Application Insights sends an alert to GitHub Actions, and this alert starts the rollback. No person stands on that line. Click **Enlarge** to see it full screen.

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

If someone creates a resource by clicking in the portal, nobody can create it again exactly, review it, or know that it changed. **Infrastructure as code (IaC)** describes your Azure resources in files. The files are stored in Git, reviewed in pull requests and applied by pipelines.

**The example.** A recipe card instead of the chef's memory. Anyone can cook it again, in any kitchen (environment), and you can see exactly what changed between versions.

| Tool | Language | State | Strengths | Watch out |
|---|---|---|---|---|
| **Bicep** | A short language just for Azure | No state file; Azure holds the state | Full Azure support from the first day, `what-if` previews, modules, deployment stacks | Azure only |
| **ARM templates** | JSON | No state file | Bicep turns into these; works everywhere | Long; hard to read and review |
| **Terraform** | HCL | State file (store it safely, for example in a Storage account with locking) | Works with many clouds and online services, very large community, `plan` shows drift | You must manage state. New Azure features may arrive later. |
| **Pulumi** | C#, TypeScript, Python, Go | State (managed or your own) | Real programming languages, tests with normal tools | Smaller Azure community; easy to make too complex |

**SwiftBite chose Bicep**, because they use only Azure and the team writes C#, not HCL. Teams with several clouds often choose Terraform, and that is also a good choice.

Here is a small but real Bicep module for one Container App:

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

Before you apply a change, look at a preview:

```bash
az deployment group what-if --resource-group rg-swiftbite-prod \
  --template-file main.bicep --parameters imageTag=42.0.0
```

**Drift** is when the real Azure resources no longer match your code (someone clicked in the portal at 2 a.m.). To fight it:
- **Make production portals read-only** for people. Changes go through pipelines (Ch 10 covers RBAC).
- Run **what-if** (Bicep) or **plan** (Terraform) often, and alert when they show unexpected changes.
- Use **deployment stacks** in Azure. They manage a group of resources as one unit and can block changes made outside the stack (check current features).

This loop keeps the code and the real resources the same, including the night when someone clicks in the portal:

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

**Azure Developer CLI (azd)** connects infrastructure and code for a whole app. `azd up` creates the resources from Bicep and deploys the services. It is very good for new projects, demos and one environment per developer. Many teams later move the same Bicep into their main pipelines.

But a recipe cannot stop someone adding salt at the table. In the same way, people can still change resources outside the code. That is why drift detection exists.

**Worked example.** Amit's pull request raises Ordering's `maxReplicas` from 30 to 40. The what-if posted on the pull request (shortened, illustrative) shows one change that he did not make:

```text
~ Microsoft.App/containerApps/ordering
  ~ properties.template.scale.maxReplicas: 30 => 40
  ~ properties.configuration.ingress.external: true => false
```

"The second line isn't mine," Amit says. "I changed one number."

"Then somebody changed it by hand," Ritu says. "The preview compares your file with what really runs."

They look it up. During an incident, someone had made ingress external in the portal. Without the review, the deploy would silently change it back.

> **Boundary check:** IaC rebuilds **resources**, not the **data** or **secret values** inside them. Running Bicep again gives you an empty database, not SwiftBite's orders.

**Special cases:**

- **Removing something from the file does not remove it in Azure.** Normal deployments only add and update. So a removed resource stays, unmanaged and billed. Deployment stacks with `actionOnUnmanage` can detach or delete it.

More about drift, and when to fix the code and not the resource: [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide).

### CI/CD: the conveyor belt

**Continuous integration (CI)** joins and tests every change, many times a day. **Continuous delivery (CD)** keeps every passing build ready to release. **Continuous deployment** releases it by itself. For example, with delivery Amit still presses a button. With deployment, nobody does.

SwiftBite uses **trunk-based development**: branches that live a short time (hours to a couple of days), merged into `main` behind feature flags. There are no long-lived "release branches" that drift apart for weeks.

**Environments** (separate copies of the system):

| Environment | Purpose | How it's deployed |
|---|---|---|
| **Dev / PR environments** | One per pull request, short-lived | Automatically when the PR opens; deleted on merge (Container Apps make this cheap) |
| **Test** | Integration and contract tests against other services | Every merge to `main` |
| **Staging** | Close to production; speed and quick tests; same Bicep, smaller sizes | Every merge, after the tests pass |
| **Production** | Customers | Controlled: canary + automatic checks, approvals for high-risk services |

**GitHub Actions with OIDC: no passwords to Azure.** The pipeline proves who it is with a short-lived token from GitHub. Azure swaps this for an Azure token through a **federated credential** (a trust link) on a managed identity or app registration. No client secret is stored anywhere.

Here is that sign-in, step by step:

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
        with: { dotnet-version: "10.0.x" }   # .NET 8 support ended in November 2026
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

*(Shape only: the scripts set traffic weights, wait, and ask Application Insights for the canary revision's failure rate between steps. Check action versions.)*

An **App Service** app uses the same idea with slots: deploy to `staging` with `azure/webapps-deploy`, test the staging URL, then `az webapp deployment slot swap`.

**Azure DevOps** does the same with **multi-stage YAML pipelines**. Its **environments** can have **approvals and checks**. One check asks **Azure Monitor alerts** and blocks the next stage if any alert is active:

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

**Pipeline templates.** With a dozen services, copied pipelines slowly become different. SwiftBite keeps **one reusable workflow** (GitHub) or **template** (Azure DevOps) for "build, scan, migrate, canary". Each service's pipeline is ten lines that call it.

**The everyday example:** airport security. Every bag goes through the same belt and scanner, whoever owns it. Nobody walks around the side because they are late.

**Worked example.** Amit merges at 10:00.

- By 10:07 the image `ordering:a1b2c3d` is built, tested and scanned, and the expand-only migration has run.
- By 10:52 the new revision has passed quick tests and moved up through 10, 25, 50 and 100%.

Production runs exactly the image that was tested at 10:01. **Build once, move the same package forward.** Friday's nine-minute rebuild cannot happen.

> **Boundary check:** a pipeline is only as strict as its easiest way around it. If anyone can run `az containerapp update` from a laptop with production rights, people can ignore the pipeline. Remove permanent write access (Ch 10) and keep a logged emergency path.

**Special cases:**

- **Two pipelines racing.** Two merges ten minutes apart can run two canaries that reset each other's weights. Run deploys for each service one at a time, with a `concurrency:` group or an exclusive lock.
- **Migrations run before the code.** So they must be expand steps that today's code can live with. A pipeline rule can fail the build on `DROP` outside a contract release.

> **Mini-challenge:** Ritu adds `environment: production` to the canary job. The build job still signs in, but the canary job now fails at `azure/login` with "no matching federated identity". What is wrong?
>
> <details><summary>Answer</summary>
>
> A job that targets an environment gets a token that names the **environment**, not the branch. Entra ID trusts only the branch name. Add a federated credential for the `production` environment. This is better anyway, because only approved jobs get production tokens. Setup: [GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup).
>
> </details>

### Testing many services before you release

One service is easy to test. Twelve services that call each other aren't. The tempting answer is one big shared test environment where everything runs together.

That answer fails as teams grow. Someone's half-finished change breaks the environment. Tests fail for reasons that aren't yours. Then every team waits, and you can't release alone.

**The everyday example:** a car maker doesn't build a whole car to check one bolt. It checks that the bolt and the hole match an agreed drawing.

For services, the drawing is a **contract**: the requests, replies and events that a consumer depends on. A **consumer-driven contract test** works like this:

1. The consumer (Ordering) writes a test against a fake Catalog. The test records what Ordering needs.
2. The test run saves that as a contract file.
3. Catalog's pipeline replays the contract against the real Catalog code.
4. If Catalog removes a field that Ordering reads, Catalog's build fails. Ordering doesn't have to run at all.

The table shows what each level of test finds.

| Level | What runs | What it finds | How many |
|---|---|---|---|
| Unit tests | One class | Wrong business rules | Very many |
| Service tests | One service with a real database in a container; other services faked | Wrong queries, wiring and settings | Many |
| Contract tests | One side of a boundary at a time | Breaking changes in APIs and events | One set per boundary |
| End-to-end tests | All services | Broken journeys, such as checkout | Very few |
| Checks in production | A canary with real traffic | What no test environment shows | Every release |

The drawing shows how a contract moves between the two pipelines.

```mermaid
flowchart LR
    A["Ordering pipeline"] -->|"publishes contract"| B["Contract store"]
    B -->|"contract to check"| C["Catalog pipeline"]
    C -->|"pass or fail"| B
    B -->|"safe to release?"| A
```

For event messages, the idea is the same. The consumer lists the fields it reads, and the publisher's build checks its sample event against that list.

**When to use contract tests:** where two teams release separately. **When not to:** inside one deployable unit, where a normal test is simpler. A public API with unknown callers needs versioning rules instead, because you can't collect their contracts.

Keep end-to-end tests for the few journeys that earn money, such as sign in, order and pay. Run them often, and give each one an owner.

> **Watch out!** The common mistake is a contract that copies the whole reply, with exact values. Then every harmless change breaks the build. Ask only for the fields you read, and check their type, not their value.

### Automated rollback: let the robots pull the brake

People are slow at 18:52 on a Friday. Machines are not.

1. Every service sends telemetry tagged with its **revision** or version (Ch 4).
2. An **Application Insights log alert** watches the canary. For example: "failed requests for revision X above 2% over 5 minutes", or "payment success rate below its normal range".
3. The alert's **action group** calls a webhook (a web address that starts an action): an Azure Function, a Logic App, or a GitHub `workflow_dispatch`. It sets the canary's traffic weight to 0 and turns the release flag off.
4. A message arrives in the team channel: "Canary for ordering r42 rolled back automatically. Failure rate 9.8%."

The canary script can run this KQL query (the Azure log query language) between steps:

```kusto
requests
| where timestamp > ago(10m)
| where cloud_RoleName == "ordering"
| extend revision = coalesce(tostring(customDimensions["service.version"]), application_Version)
| summarize total = count(), failed = countif(success == false) by revision
| extend failureRate = round(100.0 * failed / total, 2)
```

*(The OpenTelemetry `service.version` value usually goes to the `application_Version` column. `coalesce` covers both places. Check where your exporter puts it.)*

**The everyday example:** a train has a "dead man's handle". If the driver stops pressing it, the train brakes by itself. Nobody has to decide anything at that moment.

**Worked example: how fast is "automatic"?**

- Collecting the data takes a minute or more.
- The alert checks every minute over a 5-minute window.
- The webhook acts in seconds.
- Flags refresh within 30 seconds.

Realistically that is **3–6 minutes** from the first error (illustrative). So the size of each step matters as much as the alert.

> **Boundary check:** a rollback removes the **cause**, not the **results**. Sent emails, double charges and rows in the new format stay. Use it together with idempotency and a plan to clean up data.

**Special cases:**

- **Too little data.** Two failures in three requests is 67%. Require a minimum number of requests before the rule can fire.
- **The brake itself fails.** If the webhook's identity lost its permission, nothing happens. Practise the rollback path on purpose.

### Performance gates that compare with recent runs

A performance gate is a pipeline step that fails a build when it's too slow. A single fixed limit, such as "p95 under 500 ms", has two weaknesses. p95 is the time that 95% of requests beat.

First, a fast endpoint can get much slower and still pass. Second, test results vary from run to run, so a limit near normal values fails at random. People then learn to rerun until it's green.

Keep the fixed limit as a safety net, and add a second check against a baseline. The baseline is the typical result of recent good runs.

- Judge each important request by name, not one mixed total.
- Run the same build several times to learn the normal noise.
- Fail only when the change is clearly bigger than that noise.
- Rerun once to confirm, and record both results.

A rolling baseline can drift. Ten small slowdowns can each pass. So also compare with a fixed reference, such as the last major release.

To check the gate, add a deliberate delay to checkout in a test branch. The gate should catch it. Then run unchanged code many times, and count the false failures.

### Plan speed tests from the first design

Speed problems found just before launch are costly, because the design is already fixed. A diagram can't show whether a design is fast enough. Numbers can.

**The everyday analogy:** a builder checks the weight a floor must carry before building it, not on moving day.

At design time, ask for three things:

- **The load:** users, requests per second, data size and the busiest hour.
- **The targets:** for example, 95 in 100 orders finish within one second (for illustration).
- **A capacity model:** a rough sum of how many instances and database units that load needs.

Then agree what each measure means **before** you choose tools. Say where the clock starts and stops, which percentile you report, the load, the test data and how long you run. Without this, one tool's "p95" may mean server time and another's the whole page. You can't compare them.

Don't run one large test on every change. It's slow, so people skip it. Use stages, as the table shows.

| When | Test | Time |
|---|---|---|
| Every pull request | Small checks: query count, payload size, one hot path | Minutes |
| Every night | Load test of key journeys, compared with recent runs | Under an hour |
| Before big events | Full peak, spike and long soak tests | Hours |

A pull request check catches a new slow query. Only the big test finds what happens at peak. You need both.

**The mistake:** the first load test is two weeks before launch, with no target. Then every result starts an argument.

### Turn a pile of scripts into one tool

Teams often collect scripts in folders. Nobody knows which are old, which are safe or which version a colleague runs.

**The everyday analogy:** a drawer of unmarked keys. One labelled key ring solves most of it, and you don't need a new lock system.

Start from the real problem. If the users are a small group who like a terminal, one command-line program with subcommands is often enough. A web platform needs its own care, logins and on-call. The same small team would have to run it.

Work in this order:

1. Remove or lock any script that can destroy data, such as one that deletes backups. Do this today.
2. Find which scripts people really run, from shell history or by asking.
3. Move those few into one repository, with one version number.
4. Give commands clear names, such as `ops backup restore`.
5. Add `--help`, a dry run (show, don't do) and a log line for each run.
6. Archive the rest, and say when you'll delete them.

For illustration: of 60 scripts, 10 are used weekly. Move those 10 first.

Choose a server platform later if you need rights for each user, scheduled runs or a full audit trail.

**The mistake:** you move all the scripts at once, unchanged. You get the same mess with one front door.

### Measuring delivery: the DORA metrics

The DORA research programme (a long study of software delivery) found four measures that separate strong delivery teams from weak ones:

| Metric | Question | SwiftBite before | SwiftBite after (goal) |
|---|---|---|---|
| **Deployment frequency** | How often do we release to production? | Every two weeks per service | Several times a day |
| **Lead time for changes** | How long from commit to production? | Days | Under a day |
| **Change failure rate** | What share of deploys cause a failure? | High and not measured | Measured and going down |
| **Time to restore service** (newer reports call it failed deployment recovery time) | How long does it take to recover from a bad deploy? | 30+ minutes | Minutes, often seconds |

> **Aha!** You do **not** have to give up stability to get speed. DORA research keeps showing that teams who deploy more often also have **fewer** and **shorter** failures, because small changes are easier to understand and undo. If ten lines changed, for example, you know where to look.

**In plain English:** two numbers measure speed. Two measure how often releasing hurts and how fast you recover. If you watch all four, nobody can improve one by cheating on another.

**Worked example.** Ordering in month 33 had 2 deploys, 1 failure and 40 minutes to recover. In month 37 it had 64 deploys and 4 failures, each undone in under 2 minutes (illustrative).

"Four failures, and before it was one," Meera says. "And you call that better?"

"Four of 64, not one of two," Anita says. "The failure rate fell from 50% to about 6%. And each time we were back in under 2 minutes, not in 40."

> **Boundary check:** DORA describes a **team's way of delivering**, not one person. If you make the numbers personal targets, people will cheat with empty deploys and clever meanings of "failure". Count canary rollbacks as failures. This is the system working, and you want to see how often you need it.

### Replay: the same Friday, with the new process

**Month 36. Friday, 18:40.** Checkout v2.1 (a later change) is going out. This is what happens now:

- **Tuesday:** the **expand** migration added the new column. Nothing else changed. It is safe to roll back.
- **Wednesday:** the new Ordering code was **deployed** as revision `r9f3c2a` with **0% traffic**, behind the `CheckoutV2` flag (off). Quick tests ran against the revision's label URL.
- **Thursday:** the flag was turned on for **staff**, then for the **web** and **iOS** client groups at 10%, then 50%. The canary dashboards were green.
- **Friday 18:40:** the flag goes to **5% of Android users**, the one group that worried everybody.

**18:43.** The payment success rate of this Android group falls below its normal range. The alert fires. The action group turns `CheckoutV2` **off for Android**. Flags refresh within 30 seconds.

**18:44.** Android payments are normal again. **About fifty** customers saw an error, tried again and succeeded. Nobody had to rebuild anything. Nobody had to write a reverse migration.

"That was fast," Ritu says. "Did you turn it off?"

"No," says Amit. "I was still reading the alert."

**18:50.** Amit finds the bug (a currency rounding problem in the Android app's request) and opens a fix for Monday. Meera is at dinner. She learns about it from the automatic message, smiles, and goes back to her food.

Here is the same week as a timeline. Each day widens the blast radius a little, and only after the last step looked safe:

```mermaid
timeline
  title The replayed week, Checkout v2.1
  Tuesday : Expand migration adds the new column : Still rollback-safe
  Wednesday : New revision deployed with 0% traffic : CheckoutV2 flag off : Smoke tests on the label URL
  Thursday : Flag on for staff : Web and iOS groups at 10%, then 50%
  Friday evening : Flag on for 5% of Android users : Alert fires three minutes later : Flag off for Android within 30 seconds
```

Anita's three questions, answered:
1. **Why did 100% get it at once?** → Now: canary revisions and targeted flags. Blast radius: 5% of one platform.
2. **Why did rollback take 30 minutes?** → Now: flags and traffic weights. Rollback takes about a minute and is automatic.
3. **Why could the old code not run on the new database?** → Now: expand-and-contract. The old code always can.

> **Mini-challenge:** play it again, but now v2.1 rounds the delivery fee down by one cent on every order, for every client. There are no errors. What catches it?
>
> <details><summary>Answer</summary>
>
> No error rate alert will, because every request returns `200 OK`. Only a **business** measure for each revision (average fee or basket total, compared with the stable revision) or a next-morning reconciliation (comparing records) catches it. Watch what the business cares about.
>
> </details>

## Production war stories

Each of these four mistakes looked harmless on the day when somebody made it.

> **Production war story: the sticky setting that was not sticky.** (Illustrative, and sadly very common.) A team deployed to a staging slot that used the **staging** database. The connection string was **not** marked as a slot setting. After the swap, production used the staging database for 20 minutes and wrote real orders into a test system.
>
> **Lesson:** mark every setting that differs by environment as a **slot setting**. Use **swap with preview**, so that production settings are applied and checked before the swap finishes.

> **Production war story: the canary that only saw robots.** SwiftBite's first automatic canary looked perfect, at 1% traffic on a quiet afternoon.
>
> "Green for hours," said Amit.
>
> "And who used it?" asked Ritu.
>
> It was mostly health checks, and only a few real requests. It went to 100% and within an hour broke a rare promo code path.
>
> **Lesson:** a canary needs **enough real traffic** to mean anything. Keep each step long enough, run canaries at busy times or choose user groups that use the risky path. Watch **business** measures, not only HTTP 500s.

> **Production war story: the flag that lived longer than its feature.** A flag called `NewPricingEngine` stayed in the code for 18 months. When someone at last removed it, they found that three teams had built features that expected it to be **off** in one region. Removing it became a project of its own.
>
> **Lesson:** release flags are **temporary**. Give each an owner and an end date, send a weekly report, and count removal as part of "done".

> **Production war story: the 2 a.m. portal fix.** During an incident, an engineer opened a firewall rule more widely by hand in the portal. Two weeks later, the next infrastructure deploy put the old rule back, and the incident came back too.
>
> **Lesson:** emergency changes are fine, but you must **write them back into the IaC** the next morning. Regular what-if runs find drift before it causes harm.

## Interview corner

Practise comparing release methods out loud.

1. **"What is the difference between blue-green and canary deployments?"** Blue-green switches all traffic at once between two complete versions and gives instant rollback. Canary sends a small, growing share of traffic to the new version, so only a few users see a bad change. See [Interview · Junior and mid-level](#services-interview-junior).
2. **"How do you change a database schema with no downtime?"** Expand and contract. Add the new structures first, make the code work with both, backfill in batches, switch the reads, and remove the old structures in a later release. See [Interview · Senior](#services-interview-senior).
3. **"Deploy and release: why separate them?"** So you can put code on servers safely, and control who uses it with flags and traffic weights. Then a rollback is a settings change, not a new deploy.
4. **"How would you make rollback automatic?"** Tag telemetry with the version. Set alerts on error and business measures for each version. Let the alert start an action that resets traffic weights and flags. See [Interview · Principal and architect](#services-interview-principal).
5. **"Why should you not run EF Core migrations when the app starts?"** Many replicas would race to change the same database at once. Migrations should run once, as a pipeline step, with a reviewed script or bundle.

## Check your understanding

1. What two numbers should you ask about any release method?

<details><summary>Answer</summary>

Blast radius and time to undo. Cost and difficulty are what you pay to make them smaller.

</details>

2. A release deletes a column in the same deploy that stops using it. What happens if you roll the code back?

<details><summary>Answer</summary>

The old code finds a database without its column and fails. So the rollback fixes nothing. Delete columns only in a later contract step.

</details>

3. Your canary watches error rates only. Which bugs will it miss?

<details><summary>Answer</summary>

Bugs that return success with wrong results, like a wrongly priced basket. Add business measures for each revision.

</details>

4. The partner portal needs instant rollback and has a few hundred users. Blue-green or canary?

<details><summary>Answer</summary>

Blue-green with slots. The swap back is instant, and there is too little traffic for a useful canary.

</details>

5. A kill switch is turned off. The web API follows in 30 seconds, but a queue consumer never does. Why?

<details><summary>Answer</summary>

HTTP requests start the refresh. Workers must call the refresher themselves.

</details>

6. You delete a resource from your Bicep file and deploy. What happens in Azure?

<details><summary>Answer</summary>

Nothing. Normal deployments leave it there, unmanaged. Delete it yourself or use a deployment stack.

</details>

## Key takeaways

- **Deploy is not release.** Keep them apart with feature flags and traffic splitting.
- Every method trades **blast radius** and **time to undo** against cost and difficulty: recreate, rolling, blue-green, canary, flags, dark launches.
- On Azure: **App Service slots** for blue-green, **Container Apps revisions** for canary without Kubernetes, **Argo Rollouts / Flagger / Istio** on AKS, **App Configuration** for flags.
- **Expand and contract** keeps the database working with old and new code at the same time. Without it, no rollback is truly safe.
- Old clients (above all mobile apps) live for months. Keep APIs **backward-compatible**.
- **Infrastructure as code** (Bicep or Terraform) + **CI/CD with OIDC** + **automatic rollback from alerts** make deployments routine, frequent, small events.
- Measure delivery with the **DORA** measures. Speed and stability improve together.

## Next steps

- [Chapter 10 · Security, secrets and governance](#services-security)
- [Chapter 11 · Scale, reliability and cost](#services-scale)
- [Chapter 8 · Where do services live](#services-compute)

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
- Microsoft, Code-With Engineering Playbook: Consumer-driven contract testing — https://microsoft.github.io/code-with-engineering-playbook/automated-testing/cdc-testing/
