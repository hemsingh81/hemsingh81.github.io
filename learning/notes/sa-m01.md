---
title: Module 1 answers · Azure Compute & Serverless Architecture (Q1–Q50)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full design answers to the Module 1 cases on App Service, Azure Functions, VMs, Spot and Batch. Each one has the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about Azure compute, from App Service to Spot and Batch. These are the choices that decide whether an app scales, survives and stays affordable.

## Learning objectives

After reading this page, you'll be able to:

- Explain how App Service plans, slots and scaling behave under load
- Choose a suitable hosting plan for Azure Functions and fix cold start problems
- Find the hidden limit behind a Durable Functions or scale set failure
- Plan compute cost with Spot capacity, Azure Batch and commitments

## In short

This page has the full answers to Module 1 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover:

- App Service plans, scaling and slots
- Azure Functions hosting
- Durable Functions
- VMs and scale sets
- Spot and Batch

**All 50 answers are here: Q1–Q50.** [Index Part 1](#sa-index-1/h-module-1-azure-compute-serverless-architecture-q1-q50) also lists the titles. The next module continues in [Module 2 answers](#sa-m02).

We checked product behaviour, settings and limits against Microsoft Learn in December 2026. The pages we used are listed under Sources. If we could not confirm something, it is marked "check the current docs" or "shape only". All companies and numbers in the cases are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage. Then the lasting fix. Then the guardrail (a check that stops it happening again). Exact Azure settings, and a short code example where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's harder next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice if you pick a bigger SKU (size or price level) before you name the real limit.

## App Service plans, scaling and slots (Q1–Q11)

In App Service, a **plan** is the set of servers your apps share. Most cases here come from what is shared: memory, scaling, settings or network addresses.

### Q1. Fourteen apps on one plan with a noisy neighbour

> **Scenario.** A UK insurer's quote website runs 14 apps on one Premium v3 plan. On Monday mornings, the motor-quote app autoscales (adds servers by itself) from 4 to 12 instances. Then a memory-hungry reporting app restarts every 20 minutes on every new instance. What is wrong with the plan design? How do you change it?

> **The idea:** You scale an App Service **plan**, not one app. By default, every app in the plan runs on every server. So one app's autoscale also copies all its neighbours.

#### Architectural answer

**1. Root cause / core challenge**

The unit of scale is the plan (the set of servers), not the app.

- Per-app scaling is off by default (`perSiteScaling = false`).
- With it off, every app and every deployment slot runs on every instance (server) in the plan.
- So when autoscale adds 8 instances for motor-quote, App Service also starts the other 13 apps on each one.
- That is 8 × 14 = 112 cold starts (apps starting from nothing). Most are for apps nobody asked to scale.

The reporting app uses more and more memory on every new server. Then the server passes the limit for proactive auto-heal (automatic restart). On Windows, the limit is more than 90% of memory for more than 30 seconds.

The platform starts a new copy before it stops the old one. Then memory grows again. That is why it repeats every 20 minutes.

The plan probably also has too many apps. Microsoft advises at most about 16 apps on a P1v3 and about 32 on a P2v3. An active slot counts as an app. So 14 apps plus a few staging slots is already over the P1v3 limit.

How to prove it:

- Plot `MemoryPercentage` on the plan, split by instance, against the number of instances.
- Plot each app's `MemoryWorkingSet` (memory in use), split by instance.
- Run the Memory Analysis detector in *Diagnose and solve problems* to see the proactive auto-heal events.
- Check the activity log for the autoscale scale-out (adding servers) at the same minute.

**2. Production architectural fix**

1. **Reduce the damage (same day).** Turn on per-app scaling on the current plan. Limit the reporting app to `numberOfWorkers = 2`. Then new instances no longer get it. Limit the other back-office apps to 2 as well.
2. **Split the plan by how apps scale (this sprint).** Put apps that scale together in the same plan:
   - **Plan A, quote front end:** motor-quote and the customer quote apps with the same Monday traffic pattern. P1v3, autoscale from 4 to 12 or more.
   - **Plan B, reporting:** a SKU with more memory, such as P1mv3 (2 vCPU, 16 GB) or P2mv3 (4 vCPU, 32 GB). Use a fixed 2 instances. If this plan scales at all, it scales on memory. Even better, make reports a queued background job. Then they never compete with quotes.
   - **Plan C, back office:** the other small apps on a plan that holds many apps. Use per-app scaling with a limit of 2 workers each.
3. **Move the apps.** An app can move only to a plan in the same resource group, region, OS and webspace (an internal hosting group). A new plan in the same resource group and region is in the same webspace. You must turn off VNet integration (the link to your private network) before the move. Turn it on again right after. So plan a short change window.
4. **Guardrails.**
   - Alert when `MemoryPercentage` stays above 80% on any one instance.
   - Add a custom auto-heal rule that saves a memory dump (a copy of memory) before it restarts. Then the reporting team gets evidence, not just restarts.
   - At every release, check apps per plan (slots included) against Microsoft's limits above.

```bash
# Plan C: high-density back office, per-app scaling on
az appservice plan create -g rg-quotes-uks -n asp-backoffice-uks \
  --sku P1V3 --number-of-workers 3 --per-site-scaling
# Each back-office app may use at most 2 of the plan's workers
az webapp config set -g rg-quotes-uks -n app-broker-admin --number-of-workers 2
# Plan B: memory-optimised, fixed size for reporting
az appservice plan create -g rg-quotes-uks -n asp-reporting-uks \
  --sku P1MV3 --number-of-workers 2
```

**3. Key trade-offs**

- **Cost:** three plans cost more than one when traffic is low. But on Monday, the 8 new instances now run only the quote apps. So the extra money buys quote capacity, not 13 other apps.
- **Per-app scaling only (no split):** cheaper and faster to do. But the platform places apps as well as it can, without looking at metrics. The plan still autoscales on total CPU and memory, and reporting distorts those numbers. Use it as a short-term fix, not as the design.
- **Operations:** more plans means more autoscale settings, alerts and patching to look after. Use one Bicep module (Azure's infrastructure code) so each plan is easy to create.
- **Choose differently when** all 14 apps are tiny and none has sudden traffic peaks. Then one full plan with per-app limits is the right, cheap answer.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on per-app scaling, limit reporting to 2 and keep one plan?
>
> **Quick answer:** Then reporting no longer lands on all 12 instances. But its 2 workers still share RAM with motor-quote, so the problem stays, just on fewer servers. Autoscale also still reacts to CPU and memory across the whole plan, which reporting pushes up. Per-app limits control where apps run. Only a separate plan separates the servers.

> 🔗 **Go deeper:** [Azure App Service in the compute chapter](#azs-compute/h-azure-app-service) · [App Service settings that save you at 2 a.m.](#services-monolith/h-app-service-settings-that-save-you-at-2-a-m)

### Q2. Autoscale flapping during a ticket on-sale

> **Scenario.** A global ticket-selling site autoscales its App Service plan when CPU is above 70%. During a ticket sale, the plan keeps jumping between 6 and 20 instances every 10 minutes. Each time it removes instances, checkout p99 (the slowest 1% of requests) reaches 9 s. Why do the rules work against each other? How do you redesign them?

> **The idea:** **Flapping** means scaling out and in again and again. Before removing servers, autoscale estimates the load on the ones that remain. Your scale-in and scale-out rules must leave a safe gap.

#### Architectural answer

**1. Root cause / core challenge**

Azure Monitor autoscale has a built-in guard against flapping (scaling up and down again and again). Before it removes servers, it estimates the load on the servers that remain. It divides the total load across fewer instances. If that estimate would trigger a scale-out rule, it removes fewer servers, or none.

Do the sum:

- 20 instances at 25% CPU.
- 20 × 25 / 6 = 83% on 6 instances.
- 83% is above 70%. So two rules that both use CPU could never drop to 6.

So the rules must be working against each other in one of these ways:

- **Different metrics.** Scale-out uses `CpuPercentage`, but scale-in (removing servers) uses something else, such as requests or `MemoryPercentage`. The guard only checks the metrics in the rules. So it does not see the CPU jump that removing 14 instances will cause. Microsoft's best-practice guide warns about exactly this.
- **Very big steps.** Rules like "+14" or "ExactCount 20", and "−14" or "ExactCount 6". Then one breach makes the load on each remaining server jump 3.3× (20 / 6).
- **A slow signal.** CPU is averaged over a 10-minute `timeWindow`, with a short cooldown (waiting time after a change). So each decision reacts to the last change. That explains the 10-minute cycle.

The p99 of 9 s happens when the remaining servers suddenly get 3.3× their load. Their connection pools (ready database and network connections) are cold. Users tied to a server by ARR affinity (sticky sessions) move to new ones. CPU then passes 70%, and the cycle starts again.

How to prove it:

- Export the setting with `az monitor autoscale show`. Read the rule metrics and step sizes.
- Check the autoscale *Run history* tab.
- Query `AzureActivity` for `Microsoft.Insights/AutoscaleSettings/Flapping/Action`. If there are no flapping events at all, the guard never worked. That points to rules with different metrics.

**2. Production architectural fix**

1. **Fix the capacity for the sale (right now).** Add a fixed-date profile for the sale period, with a minimum of 20 and no fast scale-in rule. A fixed-date profile overrides the default profile.
2. **Scale out fast, scale in slowly, on the same metric.**
   - Scale out: `CpuPercentage > 70` over 5 minutes, +4 instances, cooldown 5 minutes.
   - Add a second scale-out rule on `HttpQueueLength` (requests waiting). A queue grows before CPU is full.
   - Scale in: `CpuPercentage < 40` over 15 minutes, −1 instance, cooldown 15 minutes. Add a matching low-queue rule. Scale-in needs *all* scale-in rules to be true, so the two rules stay consistent.
   - The gap between 70 and 40 is wide. Removing one instance from 20 at 40% gives 40 × 20 / 19 ≈ 42%. That is far below the scale-out level.
3. **Make scale-in gentle.**
   - Turn ARR affinity off, so users are not tied to a server that will soon go.
   - Turn on health check, so new instances are tested before they get traffic.
   - Keep checkout state in Redis or the database, not in server memory.
4. **Consider automatic scaling** (Premium v2 to v4) for this HTTP-driven app. It scales on HTTP load and keeps always-ready instances running. It starts to consider scale-in only about 5–10 minutes after load stops growing. Use only one scaling method per plan.
5. **Guardrails.**
   - Set an activity-log alert on `Flapping` and on failed scale actions.
   - Before each big event, repeat the sale traffic in Azure Load Testing.
   - Put a virtual waiting room in front of checkout, so users arrive at a controlled rate.

```bash
# Shape only: check the current az monitor autoscale docs
az monitor autoscale rule create -g rg-tix -n as-checkout \
  --condition "CpuPercentage > 70 avg 5m" --scale out 4 --cooldown 5
az monitor autoscale rule create -g rg-tix -n as-checkout \
  --condition "HttpQueueLength > 100 avg 5m" --scale out 4 --cooldown 5
az monitor autoscale rule create -g rg-tix -n as-checkout \
  --condition "CpuPercentage < 40 avg 15m" --scale in 1 --cooldown 15
az monitor autoscale rule create -g rg-tix -n as-checkout \
  --condition "HttpQueueLength < 10 avg 15m" --scale in 1 --cooldown 15
```

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Slow scale-in (−1 every 15 minutes) | Going from 20 to 6 takes 14 × 15 = 210 minutes. That is about 14 × 3.5 / 2 ≈ 25 extra instance-hours per sale | Traffic drops very sharply and cost matters more than p99: use −2 steps with a wider gap |
| Fixed-date minimum of 20 | You pay for 20 even if the sale fails | You cannot predict the sale size: use automatic scaling with always-ready instances |
| Queue-length rule | One more signal to tune for each SKU | The app is limited by CPU and requests do not queue |

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance director) asks why you pay for 20 instances for three hours after the sale ends. What do you say?
>
> **Quick answer:** The slow scale-down costs about 25 instance-hours per sale. One flapping cycle gave us a 9-second checkout p99 at the busiest time. That means lost sales and refund work. If the cost still matters, we can shorten the scale-in cooldown. But only after load tests prove that −1 steps never trigger a scale-out again.

> 🔗 **Go deeper:** [App Service: affinity off, health check on, autoscale that scales out fast](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast) · [Deep dive: the virtual waiting room](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery)

### Q3. 90 seconds of 503s under automatic scaling

> **Scenario.** A shop's product API moves to App Service automatic scaling. A flash sale brings 40x more traffic. Users still get 503 errors for 90 seconds before new instances serve traffic. Where does that time go? Which prewarmed instances, minimum instances and application initialisation settings would you use?

> **The idea:** Automatic scaling reacts to load; it doesn't predict it. The wait is several delays added together: noticing, adding a server and starting the app on it.

#### Architectural answer

**1. Root cause / core challenge**

Automatic scaling reacts to load. It does not predict it. The 90 seconds is three delays added together:

1. **Noticing and adding servers.** The platform checks server health every few seconds, and more often under load. It adds instances when requests slow down. Microsoft describes the rate as about one VM every few seconds to a minute, depending on startup time.
2. **Only one prewarmed spare.** A prewarmed instance is already started and waiting. The default count is 1. That one spare is ready at once. Every instance after it starts from nothing. A 40x jump uses up the spare in seconds.
3. **App start and a weak readiness check.** Each new server must start the runtime and compile the code (JIT). It must also read Key Vault references and load the product cache. On Linux the default warm-up request goes to `/robots933456.txt`. *Any* response counts as ready, even a 404 or 502. So traffic reaches servers that are up but not warm. Requests queue on the always-ready instances, and users get 503s.

There is also a capacity limit. Suppose normal load is 3 instances at 25% CPU:

- 40x the load is 3 × 0.25 × 40 = 30 fully busy instances.
- At a safe 70%, that is about 43 instances.
- The maximum burst for Premium v2 to v4 is 30.

**App Service alone cannot handle this jump.** Some load must be removed before it reaches the app.

How to prove it:

- Chart `AutomaticScalingInstanceCount` against `Requests` and `Http5xx`, one point per minute.
- In Application Insights, group request duration by `cloud_RoleInstance`. This shows each instance's slow first minute.
- Count `AppServiceHTTPLogs` rows with `ScStatus == 503` by minute.

```mermaid
flowchart LR
  A["Surge hits<br/>always-ready instances"] --> B["Platform detects<br/>slow requests"]
  B --> C["Prewarmed instance<br/>joins at once"]
  B --> D["Further instances<br/>allocated cold"]
  D --> E["Runtime start, JIT,<br/>Key Vault, cache prime"]
  E --> F{"Readiness check<br/>strict?"}
  F -->|"No, any response"| G["Traffic to cold worker<br/>queueing and 503s"]
  F -->|"Yes, 200 only when warm"| H["Traffic only<br/>to warm workers"]
```

**2. Production architectural fix**

1. **Make the jump smaller.** Put Azure Front Door (a global entry point with caching) in front. Cache product and price GETs. Use a short TTL (time to live) and clear the cache when a price changes. If most requests are answered at the edge, the app's load can fall to about a tenth. Set the per-app **Maximum scale limit** to protect the database.
2. **Raise always-ready instances before the sale.** You know the sale time. So the pipeline should set always-ready to the expected peak (say 20) 30 minutes before the start. Then lower it after. Always-ready is the minimum, and you pay for it.
3. **Raise the prewarmed count a little**, for example to 2 or 3. That covers the next step above always-ready while more instances start. Microsoft says the default of 1 is right for most apps. You pay per second for prewarmed instances once the always-ready ones are busy.
4. **Make the readiness check honest.**
   - Linux: set `WEBSITE_WARMUP_PATH=/health/ready` and `WEBSITE_WARMUP_STATUSES=200`. Keep `WEBSITES_CONTAINER_START_TIME_LIMIT` (default 230 s) longer than the real start time.
   - Windows: list the slow paths in the `<applicationInitialization>` element in `web.config`.
   - Point the **health check** at the same address, because App Service calls it on scale-out. Return 200 only after the caches are loaded.
5. **Turn ARR affinity off.** Turning on automatic scaling turns it off for existing apps. Check new apps too.
6. **Guardrail.** Before each sale, repeat the 40x traffic in Azure Load Testing. Alert when `Http5xx` is above 1% for 2 minutes.

```bash
az appservice plan update -g rg-shop -n asp-products --elastic-scale true \
  --max-elastic-worker-count 30
az webapp update -g rg-shop -n app-products --minimum-elastic-instance-count 20
az webapp update -g rg-shop -n app-products --prewarmed-instance-count 3
az webapp update -g rg-shop -n app-products --client-affinity-enabled false
az webapp config appsettings set -g rg-shop -n app-products \
  --settings WEBSITE_WARMUP_PATH=/health/ready WEBSITE_WARMUP_STATUSES=200
# Shape only: check the current docs for the health check flag
az webapp config set -g rg-shop -n app-products \
  --generic-configurations '{"healthCheckPath": "/health/ready"}'
```

**3. Key trade-offs**

- **Always-ready at peak:** the most predictable choice. But you pay for 20 instances for the whole period. It only works when you know the time of the jump.
- **More prewarmed instances:** cheap protection. But new spares appear only as spares are used, so they cannot handle a 40x jump alone.
- **A strict readiness check:** fewer 503s, but new servers take longer to get traffic. A broken dependency now stops scale-out completely. So check only the dependencies you truly need.
- **Edge caching:** the biggest gain, but old prices are a business risk. Agree the TTL and the cache-clearing method with the person who owns pricing.

#### Follow-up question and quick answer

> **Follow-up:** Why not set prewarmed instances to 20 and leave always-ready at 3?
>
> **Quick answer:** Prewarmed instances are added only after the always-ready instances are active. The spares are used and replaced as the app grows. Microsoft advises keeping the count at 1 for most apps. A known sudden jump is a capacity-planning problem. So set always-ready early, and keep prewarm as a small extra margin.

> 🔗 **Go deeper:** [Autoscaling modes](#sd-scaling/h-autoscaling-modes) · [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)

### Q4. Slot swap that pointed production at staging

> **Scenario.** A retail bank swaps its staging slot (a test copy of the app) into production every night. After one swap, payments fail for 4 minutes. The errors show connections to the staging database. What did the team get wrong about slot-sticky settings and swap warm-up? How do you make swaps safe?

> **The idea:** A slot swap moves settings together with the code, unless you mark a setting as **sticky** (tied to the slot). Warm-up then checks that the new copy is ready before users reach it.

#### Architectural answer

**1. Root cause / core challenge**

The team believed that settings stay with the slot. In fact, **by default, app settings and connection strings move with the code in a swap**. A setting stays only if its name is marked as a *deployment slot setting* (also called "sticky").

Most likely:

- That night's release added a new connection string, such as `PaymentsDb`, on both slots.
- Nobody ticked the sticky box.
- The swap moved the staging value into production.

The 4 minutes was the time to notice and swap back. Swapping back warms up the servers again.

They also misunderstood warm-up:

- In phase 1 of a swap, App Service applies production's *sticky* settings to the staging slot and restarts it.
- It then calls `/` on each instance, or the path in `WEBSITE_SWAP_WARMUP_PING_PATH`.
- **Any HTTP response counts as warm**, unless `WEBSITE_SWAP_WARMUP_PING_STATUSES` says otherwise.

The app ran perfectly well with the staging database, so warm-up passed. Warm-up proves the app is running. It does not prove the app is correct.

How to prove it:

- Look for `Swap Web App Slots` in the activity log.
- Compare the output of `az webapp config connection-string list` for both slots. Check the `slotSetting` flag on each entry.
- Read the Application Insights dependency data. The SQL `target` changed at the minute of the swap.

```mermaid
sequenceDiagram
  participant P as Production slot
  participant S as Staging slot
  participant DB as Production DB
  Note over S: Phase 1 applies the sticky settings of production to staging
  S->>S: Restart all instances
  S->>DB: Readiness check asserts DB identity
  Note over S: Warm-up ping on /health/ready must return 200
  S-->>P: Routing rules switch
  Note over P: Old production instances move to staging and recycle
```

**2. Production architectural fix**

1. **Roll back (right now).** Swap the same two slots again to get the last good version back. Check the payments that were in progress. Old instances are restarted at the end of a swap, and long-running work on them is lost. So payment processing must be idempotent (safe to run twice), using the payment ID as the key.
2. **Set stickiness in code, not by clicking in the portal.** Keep the sticky list in Bicep as `slotConfigNames` on the main app. Include every name that depends on the environment: database, Key Vault URI, Service Bus namespace, App Configuration label and `EXPECTED_ENVIRONMENT`.

   ```bicep
   resource sticky 'Microsoft.Web/sites/config@2024-11-01' = {
     parent: paymentsApp
     name: 'slotConfigNames'
     properties: {
       connectionStringNames: [ 'PaymentsDb', 'LedgerDb' ]
       appSettingNames: [ 'EXPECTED_ENVIRONMENT', 'KEYVAULT_URI', 'SERVICEBUS_NAMESPACE' ]
     }
   }
   ```

3. **Make warm-up check that the app is correct.**
   - Set `WEBSITE_SWAP_WARMUP_PING_PATH=/health/ready` and `WEBSITE_SWAP_WARMUP_PING_STATUSES=200`.
   - Make `/health/ready` read an environment marker row from its connected database. Compare it with the sticky `EXPECTED_ENVIRONMENT`. If they differ, return 503.
   - A status that is not in the list stops the swap. Each warm-up request waits up to 90 seconds and is retried up to five times.
4. **Use swap with preview.** Phase 1 pauses, with staging running on production's sticky settings. The pipeline runs smoke tests (quick basic tests) against the staging host name. Then it completes or cancels the swap. You cannot use this if App Service authentication is on for either slot.
5. **Give each slot its own identity.** Managed identities (Azure-run service accounts) do not swap. Give the staging identity no access to the production vault or database. Then a wrong setting fails safely with "no access".
6. **Guardrail.** Add a pipeline check. Fail the release if any setting matching `*Db|*Uri|*Namespace` is missing from `slotConfigNames`.

**3. Key trade-offs**

- **Swap with preview** adds a pause of several minutes to each release, manual or scripted. That is worth it for payments.
- **A strict readiness check** blocks swaps when the database is slow or partly failing. Accept that. It is better to block a release than to swap into a broken dependency.
- **A separate identity per slot** means more role assignments to manage. Phase-1 testing must use the production slot's settings, not its identity.
- **Choose differently** for simple marketing sites with no state. There a plain auto swap is enough.

#### Follow-up question and quick answer

> **Follow-up:** Should the staging slot ever point at a staging database?
>
> **Quick answer:** Not when you release by swapping. After phase 1 the slot runs with production's settings anyway. So it is a tool for releasing, not a test environment. Do functional testing in a separate pre-production app and plan. Database changes must use expand-contract (add the new, move over, then remove the old). Then old and new code both work with the production database during the swap.

> 🔗 **Go deeper:** [What are App Service deployment slots?](#services-interview-junior/h-q16-what-are-app-service-deployment-slots-and-how-do-they-enable-zero-downtime-deploys) · [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green) · [The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die)

### Q5. Scale out or move to Premium v4

> **Scenario.** A software company's document-creating service runs inside the app and is limited by memory, at 85% on Premium v3. Do you scale out to 30 small instances? Or move to fewer Premium v4 instances with fast NVMe local disks? Which do you pick, and what proof would change your mind?

> **The idea:** Scaling out gives each server fewer jobs at once. It doesn't shrink the memory that one big job needs. So first find out which memory problem you have.

#### Architectural answer

**1. Root cause / core challenge**

First, know which memory problem you have:

- Scaling out means **each instance does fewer jobs at once**.
- It does nothing for the **peak memory of one render** (one document being created).
- If a 400-page PDF needs 3 GB inside the app, a 4 GB instance still crashes. This is true however many instances you run.

The 30-instance plan also has hidden costs:

- **No spare room.** 30 is the maximum scale-out for Premium v2, v3 and v4. If you run at the limit, nothing is left for a traffic peak.
- **Fixed overhead.** Every instance uses some memory just for the OS, the runtime and the app. Example with an illustrative 1.5 GB base per instance:

| Setup | Total memory | What goes on |
|---|---|---|
| Today: 10 × P1v3 (8 GB) | 80 GB | At 85%, about 68 GB is in use |
| 30 × P0v3 (4 GB) | 120 GB | 45 GB goes on overhead |
| 5 × P2mv4 (4 vCPU, 32 GB) | 160 GB | About 7.5 GB of overhead |

- **Proactive auto-heal.** On Windows, an instance above 90% memory for 30 seconds is restarted (a new copy starts first). At 85%, one large document can push you there.

How to prove it:

- Record peak memory per render, by document size and type. Log private bytes (the app's own memory) before and after each job.
- Separate .NET managed memory from native memory with `dotnet-counters` and a `dotnet-gcdump`.
- Watch `MemoryPercentage` per instance next to the number of renders running at once.

**2. Production architectural fix**

My choice: **fewer, larger, memory-optimised instances, with a limit on renders at once.** Use Pmv4 where it is available. Otherwise use Pmv3.

1. **Quick win (today).** Scale up from P1v3 to P1mv3. It has the same 2 vCPU with 16 GB instead of 8. This is normally a simple scale-up inside Premium v3. So you gain time without a migration. First check that your deployment unit (the Azure server group hosting your plan) offers Pmv3.
2. **Limit concurrency in code.** Use a `SemaphoreSlim` (a counter that limits parallel work). Set its size to (instance RAM − baseline) ÷ p99 render peak. On 32 GB with a 2 GB p99 peak, that is about 14 renders at once. Extra requests wait in a queue, or get a 429 so the caller tries again.
3. **Write to local disk, not RAM.** Stream page images and fonts to temp storage. Do not hold whole documents in memory. Pv4 has fast NVMe temporary disks, so this is cheap. The disk is wiped on restart, so use it only for temporary files.
4. **Move to Premium v4.**
   - Check availability with `az appservice list-locations --sku P2MV4`.
   - If the current webspace cannot use Pv4, create a new plan in a new resource group and deploy again.
   - **Pv4 has no stable outbound IPs.** If partners only allow your known IP addresses, add NAT Gateway (a fixed exit address) first.
   - Microsoft advises scaling Pv4 out by two instances or fewer per request.
5. **Choose the size.** For example, 5 × P2mv4 across zones in UK South, which supports Pv4 with availability zones. Autoscale on `MemoryPercentage`, using the same metric to scale out and in.
6. **Guardrails.**
   - Alert at 75% memory on any one instance.
   - Add an auto-heal rule that saves a memory dump before restarting.
   - Run a monthly load test that reports cost per 1,000 renders.

**3. Key trade-offs**

| Option | Wins | Loses |
|---|---|---|
| 30 small Pv3 | One failing instance affects little | At the 30 limit, high overhead, large documents still fail |
| P1mv3 scale-up | Fastest, same plan | No extra CPU, no NVMe |
| Fewer Pmv4 | Lowest overhead, NVMe temp disk, Microsoft reports over 25% better performance than Pmv3 | One failing instance affects more, migration work, NAT Gateway for a stable exit IP |

**Proof that would change my mind:**

- The p99 render peak is small (under 500 MB) and the only problem is many renders at once. Then scale out, but on medium SKUs, not 30 tiny ones.
- The service makes many outbound calls to partners with IP allow-lists, and NAT Gateway is not approved. Then stay on Pmv3.
- Renders come in bursts and can run later. Then a queue with Container Apps jobs is better than an App Service that is always on.

#### Follow-up question and quick answer

> **Follow-up:** The renderer leaks about 50 MB an hour. Does a bigger instance fix that?
>
> **Quick answer:** No. It only gives more time before auto-heal restarts the instance. It also hides the leak from your alerts. Take two `dotnet-gcdump` snapshots an hour apart. Compare which object types are kept, and fix the cause (often cached fonts or native handles that are never released). Until then, plan a restart one instance at a time, with health check on.

> 🔗 **Go deeper:** [The Master Compute Decision Matrix](#azs-compute/h-the-master-compute-decision-matrix) · [Egress: NAT Gateway, SNAT and default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q6. VNet integration subnet caps scale out

> **Scenario.** A government benefits website cannot go above 9 instances on deadline day. The activity log shows failed scale operations, but its tier allows far more. The plan uses regional VNet integration (a link to a private network) on a /28 subnet. What is the hidden limit? How do you fix it without downtime?

> **The idea:** With VNet integration, every plan instance takes one IP address from a subnet. A small subnet can therefore stop scale out, even when the tier allows more servers.

#### Architectural answer

**1. Root cause / core challenge**

The limit is IP addresses, not compute power.

- Regional VNet integration connects every plan instance to the network.
- Each instance takes one address from the delegated subnet (a small network range given to App Service).
- A /28 has 16 addresses. Azure keeps 5, so 11 remain.
- At 9 instances, only 2 are free.

Those 2 are not really spare. Microsoft Learn says platform upgrades need free addresses. It also says addresses can take a while to be freed after scaling (up to 12 hours in rare cases). So a day of autoscale flapping uses up the spare room.

The worst trap is scaling **up** to a bigger SKU. That doubles the IP use for a short time while new instances start. 9 × 2 = 18, which is more than 11. So it fails too.

You cannot resize the subnet after it is assigned. So there is no quick fix in place.

How to prove it:
- In the activity log, filter on failed `Microsoft.Web/serverfarms/write` operations. Read the error details.
- Check the run history of the autoscale setting.
- Run `az network vnet subnet show --query addressPrefix` on the integration subnet.
- Check how many subnet addresses are used on the plan's **Networking > VNet integration** blade (portal page).

**2. Production architectural fix**

1. **Reduce the damage (deadline day).**
   - Do not scale up.
   - Stop scale-in. Set a long scale-in cooldown, or a minimum of 9, so addresses stop changing hands.
   - Reduce the work each instance does. Cache fixed pages and eligibility-rule pages at Azure Front Door. Put non-urgent submissions on a Service Bus queue and process them later.
2. **Build a subnet of the right size.**
   - Create a new subnet, at least /26 (64 − 5 = 59 usable). Microsoft Learn says a /26 covers the maximum scale of one multitenant plan. This follows its "double your planned maximum" rule.
   - If several plans will share the subnet through multi-plan subnet join (MPSJ), /26 is the minimum, so choose a larger one.
   - Delegate the subnet to `Microsoft.Web/serverFarms`.
   - Give it the **same** NSG, route table and NAT gateway as the old subnet.
3. **Move without downtime.** Two documented facts make this harder:
   - Moving the integration restarts the app.
   - VNet integration is **not** swapped with deployment slots.
   
   So build a second copy and move traffic to it:
   - Create plan B on the new subnet and deploy the same build.
   - Warm it up. Add it as a second origin (backend) in the existing Front Door or Application Gateway.
   - Move traffic from 10% to 50% to 100%. Then let plan A finish its requests, and delete it.
4. **Fix allow-lists in other systems.** Anything that trusts the old subnet's address range must also trust the new one. That includes SQL virtual network rules, storage firewalls with service endpoints and on-premises firewall rules. Teams often forget this, and it causes a second outage.
5. **Add guardrails.**
   - Add an IaC (infrastructure as code) check or Azure Policy that rejects `Microsoft.Web/serverFarms`-delegated subnets smaller than /26.
   - Record integration subnets in your IPAM (IP address management) tool.
   - Alert when a failed scale operation appears in the activity log.

```bash
az network vnet subnet create -g rg-net --vnet-name vnet-spoke-benefits \
  -n snet-asp-int-b --address-prefixes 10.20.4.0/26 \
  --delegations Microsoft.Web/serverFarms \
  --network-security-group nsg-asp-int --nat-gateway natgw-benefits
az webapp vnet-integration add -g rg-app -n benefits-portal-b \
  --vnet vnet-spoke-benefits --subnet snet-asp-int-b
az resource update -g rg-app -n benefits-portal-b \
  --resource-type Microsoft.Web/sites \
  --set properties.outboundVnetRouting.allTraffic=true
```

**3. Key trade-offs**

| Option | Cost | When to choose it |
|---|---|---|
| Second copy behind Front Door | Double plan cost for some hours, plus pipeline work | You must have no downtime |
| Change the integration at a quiet time | One restart | There is a time with little traffic |
| One big MPSJ subnet for many plans | A wrong subnet or NSG setting affects more apps | Many small plans and few spare addresses |
| Make every subnet very big (/24) | Wastes addresses in a hub-spoke design | Rarely; /26 per plan is the documented size |

#### Follow-up question and quick answer

> **Follow-up:** Why not give every App Service plan a /24 so this can never happen again?
>
> **Quick answer:** A hub-spoke network (one central network linked to many others) has a limited number of addresses, shared with on-premises ranges. A /24 per plan wastes about 190 addresses that a /26 would not use. Size each plan's subnet at /26 (double the maximum scale). Use MPSJ with a /25 or larger only when you choose to share a subnet between several plans. Record it in IPAM.

> 🔗 **Go deeper:** [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [The subnet with no addresses left](#az-hub-spoke/h-wednesday-11-30-the-subnet-with-no-addresses-left) · [NAT Gateway and SNAT](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q7. Exposed Kudu site and basic-auth publishing

> **Scenario.** A security test of a clinic booking app finds the Kudu SCM site (the app's admin tool) open to the internet. Simple username and password publishing is turned on. This is true even though the main site uses a private endpoint. What is your plan to fix it? How do you keep CI/CD (automatic build and release) working?

> **The idea:** A private endpoint adds a private way in. It doesn't close the public way. The main site and the admin (Kudu) site each have their own access rules.

#### Architectural answer

**1. Root cause / core challenge**

A private endpoint adds a private way in. It does not close the public way unless you set that.

App Service has two sites behind the default public endpoint:

- the main site
- the advanced tools site (SCM, also called Kudu)

Each site has its own access restriction rules. Each also has its own action for traffic that matches no rule.

This is what usually happens:
1. The IaC code sets `publicNetworkAccess` to `Enabled`. If no value were set, the private endpoint would have turned public access off.
2. Someone adds rules to protect the main site.
3. The SCM site has no rules, and "use main site rules" is not ticked. So traffic that matches no rule is allowed.
4. SCM basic auth (username and password) is still on. So anyone with the publish profile (a file with deployment passwords) can reach Kudu and Web Deploy from the internet.

Kudu can run code on the server. So one leaked publish profile is enough to take over the app.

How to prove it:
- Read `publicNetworkAccess`, `scmIpSecurityRestrictions`, `scmIpSecurityRestrictionsUseMain` and `scmIpSecurityRestrictionsDefaultAction` from `az webapp config show`.
- Query the `basicPublishingCredentialsPolicies/scm` and `/ftp` resources.
- Check every slot too. Slots have their own SCM addresses. Private endpoints are not copied to slots.

**2. Production architectural fix**

1. **Close the hole within hours, not days.**
   - Set the action for unmatched SCM traffic to `Deny`.
   - Turn off SCM and FTP basic auth on the app and on every slot. Use `az resource update ... --resource-type basicPublishingCredentialsPolicies --name scm --set properties.allow=false`, then the same with `ftp`.
   - Reset the publish profile, because it has been exposed.
2. **Check whether anyone got in.** This is a clinic, so treat it as a possible leak of patient data.
   - Send `AppServiceAuditLogs` to Log Analytics. It records successful and attempted FTP and Web Deploy logins, with the client address.
   - While the site was exposed, look for logins that did not come from your build agents.
   - If you find any, start the incident process.
3. **Close the public path for good.**
   - Set `publicNetworkAccess` to `Disabled`. This closes the default endpoint for both the main and SCM sites.
   - Check that the private DNS zone `privatelink.azurewebsites.net` has the `<app>.scm.privatelink` record. A zone group adds it for you.
   - Turn FTP off completely (`ftpsState: Disabled`). FTP uses the public inbound address and does not work over a private endpoint.
4. **Deploy with Entra ID (Azure's sign-in service), not passwords.**
   - Create a user-assigned identity or app registration with a federated credential (trust without a stored password) for the repository and environment.
   - Give it the **Website Contributor** role on this app only.
   - In the workflow, use `azure/login@v2` with `client-id`, `tenant-id` and `subscription-id` and `permissions: id-token: write`, then `azure/webapps-deploy@v3`.
   - From Azure CLI 2.48.1, `az webapp deploy` switches to Entra ID by itself.
   - Azure Pipelines with the `AzureWebApp` task keeps working.
5. **Make the build runner reach the private SCM endpoint.**
   - GitHub-hosted runners cannot reach a private SCM endpoint. Use self-hosted runners or Managed DevOps Pools agents inside the VNet, or GitHub's Azure private networking for hosted runners (check the current docs for your plan).
6. **Add guardrails.**
   - Assign the built-in audit and fix policies for SCM and FTP basic auth, for apps and slots.
   - Add a policy that requires public network access to be off (check the current built-in name).
   - Create a custom role with `NotActions` on `Microsoft.Web/sites/basicPublishingCredentialsPolicies/Write` and the slot version. Then nobody can silently turn basic auth back on.

```mermaid
flowchart LR
  pen["Internet client"] --> pub["Default public endpoint"]
  pub --> mainR{"Main site rules"}
  pub --> scmR{"SCM site rules"}
  mainR -->|"unmatched: deny"| blocked["403"]
  scmR -->|"no rules: allow"| kudu["Kudu and Web Deploy<br/>basic auth on"]
  runner["Build agent in VNet"] --> pe["Private Endpoint"]
  pe --> app["Main site and SCM site"]
```

**3. Key trade-offs**

- **Self-hosted agents.** You must now patch, scale and secure the agents yourself. In return, deployment traffic never leaves the VNet.
- **Public access off.** Partners and testers now need VPN or Azure Bastion (a secure way to reach private servers). Quick debugging gets slower. That is the intention.
- **OIDC federation** (the trust-without-password method). It needs one credential per repo, branch or environment. It removes stored secrets completely.
- **Entra-only Kudu.** Some old tools stop working: FTP clients, local Git and Bitbucket integration. Plan time to move them.

#### Follow-up question and quick answer

> **Follow-up:** A vendor engineer needs Kudu for a one-off diagnosis next week. How do you allow it without undoing all this?
>
> **Quick answer:** Use Privileged Identity Management to give Website Contributor on that one app, for a limited time. The vendor connects from a jump server or Azure Bastion inside the VNet, through the private endpoint, and signs in with Entra ID. `AppServiceAuditLogs` and activity logs record the session. The access ends by itself.

> 🔗 **Go deeper:** [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [GitHub Actions with OIDC](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply)

### Q8. Moving 40 apps to Key Vault references

> **Scenario.** An education platform stores storage keys and a payment partner's API secret as plain app settings on 40 App Service apps. An auditor shows that any Contributor can read them. How do you move to managed identity and Key Vault references? What breaks if you roll out the steps in the wrong order?

> **The idea:** App settings are encrypted when stored, but people with roles such as Contributor can still read them. A **managed identity** (an Azure-managed sign-in for the app) removes stored keys. Key Vault holds the secrets that must remain.

#### Architectural answer

**1. Root cause / core challenge**

App settings are encrypted when stored. But they are not secrets with their own access control. Microsoft Learn says Owner, Contributor and Website Contributor can all read the values. So every Contributor on 40 apps can read the payment secret and the full-access storage keys.

There are two different problems:
- **The storage keys should not exist at all.** Replace them with managed identity and data-plane RBAC (roles for reading and writing data).
- **The payment secret must exist.** Keep it in Key Vault (Azure's secret store). The app reads it through a Key Vault reference.

The hard part is the order of steps. If a Key Vault reference cannot be read, there is no clear error. App Service gives your code the raw text `@Microsoft.KeyVault(...)`. The payment client sends that text as the API key, and checkout gets a 401.

How to prove what is exposed now, and track progress:
- List settings with names matching `Key|Secret|ConnectionString` across the 40 apps. Use Azure Resource Graph or `az webapp config appsettings list`.
- Check whether each reference resolves (can be read). See it in the portal setting editor or with the **Key Vault Application Settings Diagnostics** detector.

**2. Production architectural fix**

1. **Identity first, then role, then reference.**
   - Use one user-assigned identity per group of apps. Set it as `keyVaultReferenceIdentity` on **every slot**.
   - Managed identities do not swap. Suppose only production's identity can read the vault. Then the reference passes checks in staging, and breaks in production after the swap.
   - Give the **Key Vault Secrets User** role, on the single secret or on the vault.
   - Wait a few minutes for the role to take effect before you change settings.
2. **Fix the network path before the reference.**
   - If the vault is behind a private endpoint, Linux apps need `vnetRouteAllEnabled`.
   - The vault log will show a 403 from the public IP, then a successful read over the private path. Microsoft documents this as expected.
3. **Change settings through a slot, in groups.**
   - Every app setting change restarts the app. Every restart reads all references again.
   - Put the reference in the staging slot and check that it resolves. Then swap.
   - After that, mark environment-specific references as slot settings in both slots.
   - Do 5 to 10 apps at a time, so 40 restarts do not hit Key Vault request limits together (check the current Key Vault limits).
4. **Remove the storage keys completely.**
   - Change the code to use `DefaultAzureCredential` with **Storage Blob Data Reader** or **Storage Blob Data Contributor**.
   - Before you turn off Shared Key (access by account key), run `StorageBlobLogs | where AuthenticationType == "AccountKey"`. This finds anything still using keys: storage mounts, account SAS, old jobs.
   - Then rotate (replace) both keys, because they leaked, and set `allowSharedKeyAccess=false`.
5. **Plan secret rotation.**
   - A reference without a version picks up a new secret version within 24 hours, because App Service caches the value.
   - Ask the payment partner to accept two secrets for a short time. Or call `POST .../config/configreferences/appsettings/refresh` after each rotation.
6. **Add guardrails.**
   - An Azure Policy audit for settings that look like secrets.
   - Website Contributor only for pipeline identities. People get production access through Privileged Identity Management.
   - SCM basic auth turned off (see Q7). Anyone who can deploy code can still read the secret through the app's identity.

```bash
az webapp identity assign -g rg-edu -n app-07 --slot staging --identities $UAMI_ID
az webapp update -g rg-edu -n app-07 --slot staging --set keyVaultReferenceIdentity=$UAMI_ID
az role assignment create --role "Key Vault Secrets User" \
  --assignee-object-id $UAMI_PRINCIPAL_ID --assignee-principal-type ServicePrincipal \
  --scope "$KV_ID/secrets/payment-api-key"
az webapp config appsettings set -g rg-edu -n app-07 --slot staging \
  --settings PAYMENT_API_KEY="@Microsoft.KeyVault(VaultName=kv-edu-prod;SecretName=payment-api-key)"
# repeat identity + keyVaultReferenceIdentity for production before the swap
az webapp deployment slot swap -g rg-edu -n app-07 --slot staging --target-slot production
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Key Vault reference | No code change, one place to audit | Value can be up to 24 hours old, a restart per change, raw text if it fails |
| Key Vault SDK in code | New secrets apply at once, clear errors | Code changes and error-handling work in 40 apps |
| Managed identity to storage | No secret left to leak | Code change; you must find every user of Shared Key |
| Shared user-assigned identity | Easy to set up, works before the app exists | One leaked identity affects more than with one identity per app |

#### Follow-up question and quick answer

> **Follow-up:** The Application Insights connection string is in the same list. Do you move it to Key Vault too?
>
> **Quick answer:** No. Microsoft does not treat it as a secret. A Key Vault reference for it stops the portal from showing the app's monitoring data. Leave it as a plain setting. If you worry about fake monitoring data, require Entra sign-in for sending it.

> 🔗 **Go deeper:** [Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [Tokens are cached](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes) · [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

### Q9. Health check evicting healthy instances

> **Scenario.** A streaming service runs its catalogue app on Linux App Service. At busy times, instances are replaced every few hours, with no errors in the logs. Its health check also calls the database. What do you suspect? How do you stop one sick dependency from removing every healthy instance?

> **The idea:** Health check acts on the server, not on the database behind it. If the check calls a shared dependency, one sick database can make every server look unhealthy.

#### Architectural answer

**1. Root cause / core challenge**

The health check is testing the database, but App Service acts on the **instance** (the server). This is how the feature works:
- It calls the health path on every instance every minute.
- After 10 failures in a row (the default for `WEBSITE_HEALTHCHECK_MAXPINGFAILURES`), it removes the instance from the load balancer.
- A response slower than one minute counts as a failure.
- If the instance stays unhealthy for an hour, App Service replaces it. This happens at most once per hour and three times per day per plan.
- If every instance is unhealthy, none is removed, but replacement still happens.

This is what happens here:

- At peak, the database slows down.
- So the health endpoint's database test times out on the busiest instances.
- Up to 50% of instances are removed (the default `WEBSITE_HEALTHCHECK_MAXUNHEALTHYWORKERPERCENT`).
- The other instances now carry double load. They slow down and fail too.
- An hour later, a new instance starts with a cold connection pool and cache. Then it all happens again.

That matches "replaced every few hours".

There are no exceptions for two reasons. Health check requests are sent internally and do not appear in web server logs. And the endpoint catches its own failure and returns 503.

How to prove it:
- Look at the **Health check status** metric, split by instance.
- Use the Health Check detector in **Diagnose and solve problems**.
- Run this query in Application Insights:

```kusto
AppRequests
| where Url endswith "/health"
| summarize Fails = countif(Success == false), P95 = percentile(DurationMs, 95)
    by AppRoleInstance, bin(TimeGenerated, 5m)
```

Check two things. Do the failures happen at the same times as slow database calls? Do the `AppRoleInstance` values (server names) change about an hour after each peak? If both, you have proved it.

**2. Production architectural fix**

1. **Stop the constant replacing.**
   - Point Health check at a simple liveness path (a test that only asks "is the app running?").
   - Set `WEBSITE_HEALTHCHECK_MAXUNHEALTHYWORKERPERCENT` lower, for example 25. This limits how many instances can be removed at once.
   - Both changes restart the app. Health check settings do **not** stay with the slot. They move in a swap. So make the changes in the staging slot and then swap.
2. **Separate "am I alive?" from "are my dependencies healthy?"**
   - `/health` answers only "can this process serve requests?". It responds, it has free threads, and it has finished warming up.
   - `/health/deep` tests the database with a 2-second timeout. It returns `Degraded` (HTTP 200). Use it for alerts and availability tests, not for removing instances.
   - Microsoft Learn suggests testing critical dependencies. Do that only for failures **that affect one instance**, such as a broken outbound route or a bad local connection pool. Never do it for a dependency that all instances share. Replacing instances cannot fix a shared database.
3. **Protect the request path.**
   - Put a circuit breaker (stops calls to a failing service for a while) and short timeouts on database calls. Then requests fail fast instead of piling up.
   - While the database is slow, show slightly old catalogue data from the cache.
4. **Add guardrails.**
   - Alert when the Health check status metric drops below 100%, and when instances are replaced.
   - Keep `MAXPINGFAILURES` at 10, so short database problems do not remove instances.
   - In pre-production, add database delay with Azure Chaos Studio (a tool that causes faults on purpose). Check that nothing is removed.

```csharp
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: new[] { "live" })
    .AddSqlServer(catalogueConn, name: "catalogue-db",          // shape only — check the current docs
        failureStatus: HealthStatus.Degraded, timeout: TimeSpan.FromSeconds(2),
        tags: new[] { "deep" });

app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = c => c.Tags.Contains("live") });
app.MapHealthChecks("/health/deep", new HealthCheckOptions { Predicate = c => c.Tags.Contains("deep") });
```

```mermaid
flowchart TD
  peak["Peak load slows database"] --> ping["Health path pings DB<br/>and times out"]
  ping --> evict["Up to 50 percent of instances<br/>leave the load balancer"]
  evict --> overload["Survivors carry double load"]
  overload --> ping
  evict --> replace["Unhealthy for 1 hour:<br/>instance replaced cold"]
  replace --> overload
```

**3. Key trade-offs**

- **A simple liveness test** keeps a truly broken instance in use a bit longer, unless you add tests for faults on that one instance.
- **A lower removal limit** keeps capacity during shared outages, but bad instances are removed more slowly.
- **Fewer removals** mean database problems now show only in the database's own health. So you need good alerts on `/health/deep`.
- **A single instance** gets no benefit from rerouting. Run at least two.

#### Follow-up question and quick answer

> **Follow-up:** Microsoft's own guidance says the health path should check the database. Are you contradicting it?
>
> **Quick answer:** No, I am making it more precise. Test what one instance can get wrong by itself, such as its route, DNS or local pool, with short timeouts. Report shared dependencies as `Degraded`. Removing instances cannot fix a database that every instance needs.

> 🔗 **Go deeper:** [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness) · [Health Endpoint Monitoring pattern](#dp-ops-security/h-pattern-health-endpoint-monitoring) · [App Service: affinity off, health check on](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast)

### Q10. ARR affinity pins traffic to one instance

> **Scenario.** A new mobile app version is released. Then one of 8 App Service instances behind a delivery tracking API runs at 95% CPU. The other 7 sit idle, and adding instances changes nothing. What is the root cause? What do you change in ARR affinity (sticky sessions) and in how clients connect?

> **The idea:** **ARR affinity** (sticky sessions) uses a cookie to send a client back to the same server. If many clients share one cookie value, they all land on one server.

#### Architectural answer

**1. Root cause / core challenge**

App Service session affinity (ARR affinity) sets an `ARRAffinity` cookie on the first response. After that, every request with that cookie goes to the same instance.

This is fine when each device gets its own cookie from the server that answered it first. It overloads one server when many clients **share one cookie value**.

The new mobile release almost certainly sends a fixed cookie again and again. Usual causes:
- A default `Cookie` header, copied during testing and shipped in the app.
- A cookie store shared through a startup call.

Either way, all devices send the same instance's cookie. This also explains why adding instances does nothing. New instances only get requests without a valid affinity cookie, and there are almost none.

How to prove it with App Service HTTP logs:

```kusto
AppServiceHTTPLogs
| where TimeGenerated > ago(1h)
| extend Affinity = extract(@"ARRAffinity=([0-9a-f]+)", 1, Cookie)
| summarize Requests = count(), Devices = dcount(CIp), Agents = dcount(UserAgent)
    by ComputerName, Affinity
| order by Requests desc
```

Look for one `Affinity` value that carries most requests, from thousands of client addresses, all with the new app version in `UserAgent`. If you see that, you have proved it.

**2. Production architectural fix**

1. **Turn affinity off.**
   - Microsoft Learn says session affinity can be **Off** for stateless apps (apps that keep no user data in memory). A tracking API with bearer tokens should be stateless.
   - Run `az webapp update -g rg-track -n api-tracking --client-affinity-enabled false`.
   - First look for hidden state: session data in memory, per-server caches that must match, or SignalR connections. Move them to Redis or Azure SignalR Service.
   - Make the change at a quiet time or through a slot, because configuration changes restart the app.
2. **Fix the client.**
   - Release a quick fix that stops sending cookies to the API host. Use a client with no cookies. The API identity is already in the `Authorization` header.
   - Many users will not update at once. But with affinity off, the server already ignores the old cookie.
3. **Keep reusing connections, but set a limit.**
   - One reused HTTP client per app is right. It saves TLS setup cost, time and battery.
   - Do limit how long a pooled connection lives. For example, set `SocketsHttpHandler.PooledConnectionLifetime` to a few minutes in .NET MAUI clients. This matters if any step on the path balances per connection, not per request, such as an NVA (network virtual appliance) or an L4 load balancer.
   - Add exponential backoff (wait longer after each failure) with jitter (a random extra delay). Then many phones do not all retry at the same moment.
4. **If Front Door or Application Gateway is in front,** keep its own session affinity off too. Turn on **Session affinity proxy** only if you truly need affinity through a reverse proxy on the default host name.
5. **Add guardrails.**
   - Run a pipeline check, such as PSRule's `Azure.AppService.ARRAffinity` rule, that fails templates that keep affinity on by default.
   - Alert when one instance is much busier than the rest. Use the plan's `CpuPercentage` split by instance. Alert when max minus average is above an illustrative 40 points for 10 minutes.
   - Load test with real app builds, not test tools that ignore cookies.

**3. Key trade-offs**

| Change | Benefit | Cost or risk |
|---|---|---|
| Affinity off | Load spreads evenly; adding instances works at once | Breaks any hidden data kept in memory |
| State stored outside (Redis) | Any instance can serve any request | One extra network step, a few milliseconds, and one more service to run |
| Limited connection lifetime | Load spreads again after adding instances | Extra TLS handshakes; keep the limit in minutes, not seconds |
| Quick client fix | Removes the cause | App-store updates take time, so the server-side fix must come first |

#### Follow-up question and quick answer

> **Follow-up:** Product says the shipment-booking wizard needs sticky sessions. Now what?
>
> **Quick answer:** Store the wizard's progress in Azure Managed Redis or Cosmos DB. Use a draft ID, sent with each request, as the key. Then any instance can continue it. If one old flow truly needs affinity, put it in its own app with affinity on. Then the busy tracking API stays stateless.

> 🔗 **Go deeper:** [Sticky sessions and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly)

### Q11. ASE v3 versus multi-tenant Premium v4

> **Scenario.** A telecom customer self-service website runs on App Service Environment v3 only to isolate its network. It is 20% used, and the CFO (finance head) now questions the cost. Would you move it to shared Premium v4 with private endpoints and VNet integration? Which compliance or scale facts would stop you?

> **The idea:** Private inbound access alone doesn't need an App Service Environment. Normal App Service offers private endpoints and VNet integration. So ask what else the environment gives you.

#### Architectural answer

**1. Root cause / core challenge**

The team bought a whole private copy of App Service to get one thing: no public access. Microsoft's own comparison page now says clearly that private inbound access alone does not need App Service Environment v3.

Normal multi-tenant App Service can do it:

- Private inbound: a private endpoint, with public network access turned off.
- Private outbound: VNet integration.

So the question is not "is multi-tenant secure enough?". It is "does the portal truly need any feature that only ASE has?".

The cost problem has two parts. ASE v3 bills per Isolated v2 instance. An empty environment is still billed as one Windows I1v2. At 20% use, you pay for about five times the compute you use.

To build the case:

- Get 30 days of `CpuPercentage` and `MemoryPercentage` per App Service plan from Azure Monitor. Use p95, not the average.
- List every ASE-level setting in use: custom domain suffix, cluster settings such as TLS cipher order, the upgrade preference, and private-CA root certificates.
- Ask compliance for the exact words of the rule the ASE was bought to meet.

**2. Production architectural fix**

1. **Check the blockers first.** Each item below is a firm blocker. If any one applies, stay on ASE:
   - The rule truly requires infrastructure used by one tenant only, or separate hardware. Only ASE v3 offers dedicated hosts.
   - Any plan needs more than **30 instances**. That is the multi-tenant limit per plan, and it cannot be raised. ASE v3 allows 100 per plan and 200 per environment.
   - Inbound TLS uses certificates from a **private CA** (your own certificate authority). Or apps deployed as code send private-CA client certificates outbound.
   - Auditors require NSG (network security group) rules that block non-HTTP platform ports such as FTP, Web Deploy (8172) and remote debugging. Multi-tenant cannot block these at network level.
   - The portal uses a custom domain that exists only in private DNS. Multi-tenant needs public DNS to verify the domain.
   - A change-freeze policy needs the ASE **manual upgrade preference**.
2. **Check outbound traffic.** Premium v4 has **no stable outbound IPs**: the portal shows "Dynamic". If billing or CRM systems only allow the portal's known IPs, add a NAT Gateway on the integration subnet. Also compare SNAT ports (ports for outbound connections): 128 per instance on multi-tenant, against 256 to 1,024 on ASE v3.
3. **Estimate the size on paper (illustrative numbers).**
   - Today: 8 × I2v2 (4 vCPU each) = 32 vCPU. At 20%, about 6.4 vCPU are busy.
   - Aim for 60% at peak: 6.4 / 0.6 ≈ 10.7 vCPU. So use three 4-vCPU Pv4 instances (12 vCPU), spread across zones.
   - Pv4 runs on newer processors. So check this with a load test, do not just trust the percentages.
4. **Build the new one next to the old, then switch.** You cannot convert in place. Create a new Pv4 plan in a **new resource group**, so it lands on a deployment unit that supports Pv4. Then:
   - Add a private endpoint (group `sites`) and set `publicNetworkAccess=Disabled`.
   - Add VNet integration on its own `/26` subnet. That covers one multi-tenant plan at maximum scale. Turn route-all on.
   - Link the private DNS zone `privatelink.azurewebsites.net`.
   - Point the Application Gateway backend at the new app. Run both sets side by side for one billing cycle.
5. **Guardrail.** In an ASE, network controls are outside the app. In multi-tenant they are per-app settings that any Contributor can change. Use Azure Policy to deny `publicNetworkAccess != Disabled` and to require VNet integration.

```bash
# shape only — check the current docs for flag names
az appservice plan create -g rg-portal-pv4 -n plan-portal --sku P1V4 \
  --zone-redundant --number-of-workers 3
az webapp vnet-integration add -g rg-portal-pv4 -n portal \
  --vnet vnet-spoke --subnet snet-appsvc-int
az webapp config set -g rg-portal-pv4 -n portal --vnet-route-all-enabled true
az webapp update -g rg-portal-pv4 -n portal --set publicNetworkAccess=Disabled
```

**3. Key trade-offs**

| Topic | Stay on ASE v3 | Move to Pv4 + PE + VNet integration |
|---|---|---|
| How you pay | Per Iv2 instance; at least one I1v2 even when empty | Per Pv4 instance, plus private endpoint and NAT Gateway charges |
| Scale | 100 per plan, slower to scale out | 30 per plan (firm limit), faster to scale out |
| Controls | One set for the whole environment, outside the app | Set per app, so you need Policy |
| Outbound IPs | Predictable | Dynamic on Pv4, so you need NAT Gateway for allow-lists |

Choose differently when one ASE hosts many workloads. A full ASE spreads its cost well. For an almost empty ASE, another fix is to move more workloads into it instead of leaving it.

#### Follow-up question and quick answer

> **Follow-up:** The security team says that a shared front end means another tenant's traffic touches our requests. Is that a valid objection?
>
> **Quick answer:** Partly. In a Basic or higher plan, the workers (servers running your code) are yours alone. But the front ends and file servers are shared. If the rule names shared supporting infrastructure, the comparison page says ASE v3 is the right choice. Otherwise, end-to-end TLS (encrypted from the front end to the worker) and private endpoints meet "no public exposure". So ask for the rule's text before you decide.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Azure App Service](#azs-compute/h-azure-app-service)

## Azure Functions hosting: cold starts, Consumption, Flex Consumption and Premium (Q12–Q23)

Azure Functions runs your code when something happens, such as a request or a message. The **hosting plan** decides how fast it starts, how far it scales and what you pay.

### Q12. Cold start anatomy on Windows Consumption

> **Scenario.** A card company's fraud alert function runs on Windows Consumption. After quiet periods, the first request takes 6–11 s. This breaks a 2 s SLA (promised limit) for night alerts. Explain everything that adds to that cold start (slow first start). Which parts can you remove without changing plan?

> **The idea:** A **cold start** is the delay while an app that scaled to zero starts again. It is a chain of steps, not one delay. You shorten it by shortening the steps you control.

#### Architectural answer

**1. Root cause / core challenge**

Windows Consumption scales to zero after a few idle minutes. A cold start is the delay while the app starts again from nothing. Microsoft documents no fix for it on this plan.

The 6–11 s is not one delay. It is a chain:

1. The platform takes a pre-warmed empty worker and makes it yours. It connects your files and applies your settings, including Key Vault references.
2. The Functions host (the runtime program) loads extensions and finds your functions.
3. The .NET isolated worker (your code's separate process) starts and compiles the code (JIT).
4. Your `Program.cs` builds the DI container (the object that creates your services).
5. The first request gets tokens, sets up TLS and signs in to SQL, for every dependency.

Each instance has about 1.5 GB and one CPU. So heavy startup code runs on a single core and is slow.

To prove which step takes longest:

- Read the host's startup lines in `traces` for each new instance. The exact message text is shape only, so check the current docs.
- Match the first `requests` row per `cloud_RoleInstance` with its `dependencies`.
- Check if the database is a serverless Azure SQL database that pauses itself overnight. Waking it is a second cold start, hidden behind the first.

```kusto
// shape only — check the current docs
requests
| where name == "FraudAlert" and timestamp > ago(7d)
| summarize arg_min(timestamp, duration, operation_Id) by cloud_RoleInstance
| join kind=leftouter (dependencies) on operation_Id
| project timestamp, cloud_RoleInstance, firstReqMs = duration, target, depMs = duration1
| order by firstReqMs desc
```

```mermaid
flowchart LR
  A["Idle: scaled to zero"] --> B["Placeholder specialised<br/>content mount, settings"]
  B --> C["Host start<br/>extensions, indexing"]
  C --> D["Isolated worker start<br/>JIT, DI container"]
  D --> E["First request<br/>token, TLS, SQL login"]
  E --> F["Response to caller"]
```

**2. Production architectural fix**

Without changing plan, shorten each step. Start with the biggest gain:

1. **Turn on the platform's .NET speed-ups.** Set `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`. Make `netFrameworkVersion` match your target framework (.NET 8 or later). Run the app as 64-bit. Microsoft warns that a mismatch here can stop the app from starting. So test in a non-production slot first.
2. **Compile ReadyToRun** (compile the code before deployment) with `<PublishReadyToRun>true</PublishReadyToRun>` and `<RuntimeIdentifier>win-x64</RuntimeIdentifier>`. This removes most JIT work. Keep the worker SDK up to date: `Microsoft.Azure.Functions.Worker` 1.19.0 or later, plus the `Microsoft.AspNetCore.App` framework reference.
3. **Run from package** with `WEBSITE_RUN_FROM_PACKAGE=1`. One zip file is much faster than thousands of small files on the file share. Make the package smaller by removing unused extensions and analysers.
4. **Make startup cheap.**
   - Register `SqlConnection` factories, the Key Vault client and the HTTP clients as singletons (one shared copy), created only when first used.
   - Move model loading and warm-up queries out of `Program.cs`.
   - Replace Key Vault calls at startup with Key Vault references. Or read the secret on first use and cache it.
5. **Remove the hidden second cold start.** If the alert path reads a serverless database that auto-pauses, turn auto-pause off, or move the database to fixed (provisioned) compute. Waking it can use the whole 2 s budget. Check the current docs for typical wake-up times.
6. **Keep it warm, and be honest about it.** A timer trigger in the same app, every few minutes, usually stops the app going to zero. It costs a few thousand cheap runs a month. It is a hack (a trick, not a real fix). It warms only one instance, gives no guarantee, and does not help new instances added under load.

```bash
az functionapp config appsettings set -g rg-fraud -n fn-fraud \
  --settings WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1 WEBSITE_RUN_FROM_PACKAGE=1
az functionapp config set -g rg-fraud -n fn-fraud \
  --net-framework-version <target-version> --use-32bit-worker-process false   # version string format: check the current docs
```

**What you cannot remove on this plan:** making the empty worker yours, starting the worker process, and the first TLS handshake and SQL sign-in. You can only make them shorter.

If p99 must stay under 2 s every night, the lasting fix is a plan that keeps servers ready: Flex Consumption always-ready, or Premium always-ready. That changes the plan, so take it to the business as a cost decision.

**3. Key trade-offs**

- **Placeholders and ReadyToRun.** Both are free. ReadyToRun makes the package bigger. It also ties the build to one platform type, so a 32-bit or 64-bit mismatch fails at startup.
- **Keep-warm timer.** It is almost free. But it hides the problem, and it does not help after a platform restart or on a second instance.
- **Turning off SQL auto-pause.** You now pay for that database all the time, not per second of use.
- **Changing plan.** It is the only guarantee. Compare a small always-on cost with an SLA penalty or a missed fraud alert.

#### Follow-up question and quick answer

> **Follow-up:** After all this, the first request takes 1.8 s, but when two alerts arrive together, the second takes 7 s. Why?
>
> **Quick answer:** The second request came at the same time, so the platform added an instance, or it arrived while the worker was still starting. So it had its own cold start on a new instance. Keep-warm tricks only cover one instance. Only always-ready or pre-warmed capacity covers bursts, and that means changing plan.

> 🔗 **Go deeper:** [Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi) · [Azure Functions](#azs-compute/h-azure-functions)

### Q13. Triage 120 Linux Consumption apps

> **Scenario.** A UK shop chain has 120 function apps on Linux Consumption. It gets no new features after 2025-09-30, and it retires after 2028-09-30. How do you decide which apps move to Flex Consumption, Elastic Premium or a dedicated plan? What breaks in each move?

> **The idea:** You can't convert these apps in place. Each move creates a new app, with a new host name, keys and roles. So plan the apps as one group, by their needs.

#### Architectural answer

**1. Root cause / core challenge**

Think of these as one group to plan, not 120 separate moves. No move can be done in place:

- Flex Consumption cannot take over an existing app.
- The Consumption-to-Premium CLI migration works only on Windows.

So every app becomes a new app, with a new host name, new keys and new role assignments.

Some of it is already urgent. Apps still on the old v3 runtime (end of life) on Linux Consumption stopped running after 30 September 2026. So first look for apps that are already down without anyone noticing.

The hidden trap is the **Flex regional subscription memory quota** (a memory limit per subscription per region). By default it is 250 cores. All Flex apps in that subscription and region share it. Illustrative maths:

- 120 apps × 3 instances at peak × 1 core (2,048 MB) = 360 cores.
- 360 is more than 250.

So if everything moves into one subscription, scaling out would be blocked for all of them.

To see what you have:

- Run `az functionapp flex-migration list`. It returns `eligible_apps` and `ineligible_apps`.
- Also export from Azure Resource Graph: language stack, triggers (what starts a function), slots, settings and 30-day instance counts from metrics.

**2. Production architectural fix**

1. **List and score each app** on language stack, triggers, slots, region, memory, how often it runs and network needs. Tag each app with its target plan.
2. **Use Flex Consumption by default.** Microsoft recommends it as the serverless plan. An app can use it when it:
   - runs a supported stack: isolated .NET, Node.js, Python, Java, PowerShell, Go or custom handlers;
   - is in a supported region;
   - fits 512, 2,048 or 4,096 MB instances;
   - starts within the 30 s host-initialisation timeout (time limit for startup);
   - can live without deployment slots.

   Use `az functionapp flex-migration start`, which copies the configuration. Set `--maximum-instance-count` yourself; the default is 100.
3. **Send to Elastic Premium** the apps that:
   - are busy almost all the time, or have many short runs and a high bill for runs (Microsoft's own reason for Premium);
   - need slots (3 per app) or a custom Linux container in production (containers on Flex are still in preview);
   - need up to 14 GB per instance (EP3);
   - can share a plan. One plan holds up to 100 apps, which spreads the cost of the always-billed minimum instance.
4. **Send to Dedicated** (a normal App Service plan) the apps that fit on plans you already pay for but under-use. Also those that need a fully predictable bill, or must run in an ASE. Then you must write your own autoscale rules and turn on `Always On`.
5. **Fix the quota before the second group of moves.** Ask for a higher Flex quota (Microsoft says 250 to 1,000 cores or more is possible). Or spread the apps across subscriptions. Watch usage with the portal's Flex Consumption Quota tool.

```bash
az functionapp flex-migration list --query "eligible_apps[].name" -o tsv
az functionapp flex-migration start --source-name fn-stock --source-resource-group rg-old \
  --name fn-stock-flex --resource-group rg-old --maximum-instance-count 40
```

**What breaks, by target:**

| Target | Breaks or changes |
|---|---|
| Flex Consumption | The in-process .NET model is not supported (its support ended 10 November 2026). Blob polling triggers must move to the Event Grid source. No slots. `WEBSITE_TIME_ZONE` and `TZ` are not supported, so timer schedules (CRON) run in UTC. No PowerShell managed dependencies. Certificates are limited to 3 private and 3 public per app. `WEBSITE_LOAD_CERTIFICATES` is ignored. Old settings (`WEBSITE_RUN_FROM_PACKAGE`, `WEBSITE_CONTENTSHARE`, `FUNCTIONS_WORKER_RUNTIME`) break IaC templates. The VNet subnet must be delegated to `Microsoft.App/environments`. |
| Elastic Premium | At least one instance per plan is always billed. Maximum scale on Linux is 20 to 100, depending on region. The VNet subnet needs at least 100 free addresses. Apps in a plan must use the same OS. |
| Dedicated | Events do not trigger scaling, so you write autoscale rules on queue length. `Always On` is required. You pay even when idle. |

Q16 has the checklist for deployment and function indexing.

**3. Key trade-offs**

- **Flex first** keeps pay-per-run pricing and adds VNet support. The price is code changes for in-process and blob-polling apps.
- **Premium** gives ready servers and slots, but you always pay a minimum. It is worth it when many apps share one plan.
- **Dedicated** suits only spare capacity or apps that must stay in an ASE. Otherwise it is the most expensive way to run idle apps.
- **Order of work:** first the inventory, then the easy Flex moves, then the moves that need code changes, then the special Premium and Dedicated cases. That still leaves more than a year before 30 September 2028.

#### Follow-up question and quick answer

> **Follow-up:** Twenty of the apps are tiny HTTP webhooks owned by teams that have disbanded. What do you do?
>
> **Quick answer:** Check the number of calls in the last 90 days. For apps with no traffic, first switch them off for a week and watch for complaints. Then delete them. Merge the others into one Flex app per business area, which also helps with the quota. Give every remaining app a named owner tag before the move, so apps without owners do not return.

> 🔗 **Go deeper:** [Q2. Azure Functions hosting plans](#azs-interview-tier1/h-q2-what-are-the-azure-functions-hosting-plans-and-which-would-you-choose-for-horizoncloud-s-order-processing-functions) · [Azure Functions](#azs-compute/h-azure-functions)

### Q14. Flex always-ready versus Premium pre-warmed

> **Scenario.** An HTTP API that receives insurance claims needs p99 under 400 ms and private VNet access. Do you use Flex Consumption with always-ready instances, or Elastic Premium with pre-warmed instances? Which do you pick? How does the cost compare at 5 million and at 80 million executions a month?

> **The idea:** Both plans support VNet and can keep servers ready. The real difference is what happens above the ready servers, and what you pay for each request.

#### Architectural answer

**1. Root cause / core challenge**

Both plans support VNet. Both can keep servers ready. The difference is **what happens when load goes above the ready servers**, and **what you pay per request**.

On **Flex Consumption**:

- Always-ready instances take requests first.
- Then the platform adds on-demand instances, based on how many HTTP requests each instance handles at once (default 16 at 2,048 MB).
- Those new instances start cold. Flex cold starts are still faster than on the old Consumption plan.

On **Elastic Premium**:

- Always-ready instances (`minimumElasticInstanceCount`) take requests first.
- One **pre-warmed** instance (`preWarmedInstanceCount`, default 1) waits as a spare.
- Each scale-out step uses an instance that is already warm. A new spare is then created.

So the p99 risk on Flex is a sudden jump bigger than the always-ready capacity. On Premium, the risk is a jump faster than the spare can be replaced.

The billing is different too:

- **Flex** charges for always-ready memory all the time (GB-s, with no free amount), plus active GB-s, plus a charge **per run**. The minimum billed time per run is 1,000 ms, then rounded up in 100 ms steps.
- **Premium** charges core-seconds and memory for the instances you hold, with **no charge per run**. At least one instance is always billed.

To test this, run a load test with a sudden jump: from normal load to 5× in 10 seconds. Read p99 in `requests`. Split it by whether that `cloud_RoleInstance` existed before the jump.

**2. Production architectural fix**

1. **Choose the number of ready instances (illustrative maths, 200 ms average).**
   - At 5 M runs a month: 5,000,000 / 2,592,000 s ≈ 1.9 requests per second on average. Assume a 10× peak, so 19 req/s × 0.2 s ≈ 4 requests at the same time. One instance can handle that. But keep **2** for zone redundancy. Flex needs at least two always-ready instances when zone redundancy is on.
   - At 80 M runs a month: 80,000,000 / 2,592,000 ≈ 31 req/s on average. So about 310 req/s at peak, × 0.2 s ≈ 62 at once. At concurrency 16, that is about 4 instances.
2. **At 5 M, choose Flex.** Set `http=2` always-ready, keep concurrency at 16, and put VNet integration on a delegated `/27` or larger. The per-run charge on 5 M requests is small compared with two always-ready instances. The matching minimum on Premium is 2 EP1 instances billed every hour, plus the spare once traffic flows.
3. **At 80 M, calculate again.** The Flex per-run charge grows in a straight line: 16× the requests means 16× that charge. Premium cost grows only with instance-hours at peak. So it needs 3 to 4 EP1 instances at peak and 2 off-peak.

   Illustrative example without prices:
   - Premium ≈ 2 instances × 730 h + 2 extra peak instances × 200 h ≈ 1,860 instance-hours a month.
   - Flex ≈ 2 always-ready instances + active GB-s + 80 M run units.

   Put both into the pricing calculator. Microsoft's own guidance says Premium suits "many small executions with a high execution bill". 80 M short requests is exactly that.
4. **Fix the p99 problem on the plan you choose.**
   - On Flex, set always-ready high enough for the known daily peak. Always-ready instances do not wait for on-demand scaling.
   - On Premium, raise `preWarmedInstanceCount` only if a custom container warms up slowly.
   - On Premium, note that **HTTP triggers restricted to private endpoints scale to at most 20 instances**.

```bash
az functionapp scale config always-ready set -g rg-claims -n fn-claims --settings http=2
az functionapp scale config set -g rg-claims -n fn-claims \
  --trigger-type http --trigger-settings perInstanceConcurrency=16
# Premium alternative
az functionapp update -g rg-claims -n fn-claims-ep --set siteConfig.minimumElasticInstanceCount=2
```

**3. Key trade-offs**

| Factor | Flex + always-ready | Premium + pre-warmed |
|---|---|---|
| Jump above the ready servers | Cold on-demand instances | A warm spare instance |
| What drives cost | Fixed ready memory + GB-s + runs | Instance-seconds only |
| Slots | None (rolling updates in preview) | 3 per app |
| Maximum scale | 1,000 per group, limited by quota | 20 to 100 by region; 20 behind a private endpoint |

Choose Premium at any volume if the claims team needs slot swaps to release without downtime, or runs Windows-only code.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for one number: at what volume should we switch plans?
>
> **Quick answer:** There is no fixed number. It depends on run time, memory and how high peaks are compared with the average. For each plan, build a cost per 1,000 claims from Cost Management exports. Run it every month. Switch when the Flex per-run charge is more than Premium's instance-hour cost for two months in a row.

> 🔗 **Go deeper:** [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q15. Capping Service Bus fan-out into SQL

> **Scenario.** A game company's leaderboard function reads from Service Bus and runs on Flex Consumption. During a tournament, it scales out very fast. Within minutes, its Azure SQL database refuses new connections. What is the root cause? How do you limit concurrency (work done at once) per trigger, instance and app?

> **The idea:** On Flex, Service Bus scaling follows the queue length. A big backlog means many instances, each taking several messages, and all of them open database connections. You must cap that total.

#### Architectural answer

**1. Root cause / core challenge**

The function does exactly what it was set to do. On Flex, a Service Bus function scales on its own instances using target-based scaling (instances are chosen from the queue length):

desired instances = queue length ÷ target executions per instance

With single dispatch (one message per run), the target is `maxConcurrentCalls` (messages handled at once). Its default is 16.

- A tournament backlog of 200,000 messages asks for 12,500 instances.
- The default limit of 100 instances allows 100 × 16 = **1,600 runs at once**.
- At the 4,096 MB size, an instance has 2 cores. `maxConcurrentCalls` is multiplied by the core count. So the real number is 3,200.

The database has much lower limits:

- Each instance keeps its own ADO.NET connection pool, with a default `Max Pool Size` of 100.
- An Azure SQL `GP_Gen5_8` database allows **800 concurrent workers** (threads that run requests).
- Many new instances signing in at once also use workers.
- Leaderboard updates on the same busy rows block each other. So each worker is held longer.

SQL returns error **10928**. Its text says the request limit has been reached. The limit really reached is the worker limit. Service Bus then delivers the failed messages again. That adds load and pushes messages towards the dead-letter queue (where failed messages go).

To prove it:

- Read the database's `workers_percent` and `sessions_count` metrics.
- Search `exceptions` for 10928.
- Count different instances per minute:

```kusto
requests
| where cloud_RoleName == "fn-leaderboard"
| summarize instances = dcount(cloud_RoleInstance), execs = count() by bin(timestamp, 1m)
```

```mermaid
flowchart LR
  Q["Service Bus<br/>200k backlog"] --> S["Scale controller<br/>backlog / 16"]
  S --> I["Up to 100 instances<br/>x 16 calls each"]
  I --> P["Pool per instance<br/>up to 100 connections"]
  P --> D["Azure SQL Database<br/>800 workers"]
  D --> E["Error 10928<br/>redelivery storm"]
  E --> Q
```

**2. Production architectural fix**

Work out how much parallel work the database can take (a **concurrency budget**). Then enforce it at three levels. Illustrative budget: give this function 50% of 800 workers. That is 400 runs at once at MAXDOP 1 (each query uses one core).

1. **Right away, at the app level.** Set the maximum instance count with `az functionapp scale config set --maximum-instance-count 25`. That gives 25 × 16 = 400. On Flex the limit applies per function group and does not count always-ready instances. So add any always-ready count for `function:Leaderboard` to the budget. The backlog then waits safely in Service Bus, because the queue is a buffer.
2. **At the trigger level.** Set `maxConcurrentCalls` in `host.json`. Remember it is multiplied by cores. Keep `maxAutoLockRenewalDuration` longer than the slowest run. **Do not turn on dynamic concurrency** here. It ignores `maxConcurrentCalls`. It tunes for instance CPU and thread health, not for SQL's worker limit.
3. **At the instance level.** Set `Max Pool Size=20` in the connection string. Then 25 instances × 20 gives a firm limit of 500 sessions. Register one `SqlConnection` factory as a singleton. Open connections late and close them early.
4. **Lasting fix: work in batches and combine updates.**
   - Switch to batch dispatch (`IsBatched = true`, `maxMessageBatchSize` such as 500). Each instance runs one batch at a time. Scaling then divides the backlog by 500, so the same backlog needs far fewer instances.
   - Write each batch with one `MERGE` over all the rows, using a table-valued parameter, instead of 500 single-row updates.
   - Even better, keep live ranks in a Redis sorted set and save them to SQL every few seconds.
5. **Guardrails:**
   - Alert when SQL `workers_percent` passes 70%.
   - Use an Azure Policy or IaC check that fails any Flex app without a set `maximumInstanceCount`.
   - Before each season, run a load test that repeats a tournament backlog.

```json
{
  "version": "2.0",
  "extensions": {
    "serviceBus": {
      "maxConcurrentCalls": 16,
      "maxMessageBatchSize": 500,
      "maxAutoLockRenewalDuration": "00:05:00"
    }
  }
}
```

**3. Key trade-offs**

- **Limiting instances** gives slower processing in return for a database that survives. The backlog drains more slowly. So watch lock renewal and message time-to-live (how long a message is kept).
- **Batching** makes failure handling less precise. One bad message affects a whole batch. So complete or reject messages one by one with `ServiceBusMessageActions`.
- **Redis** adds one more component. SQL will be a few seconds behind the live leaderboard.
- **A bigger SQL size** helps for a short time, but it allows the unlimited fan-out to continue. Do it only together with the limits.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the maximum instance count to 1 and run with very high `maxConcurrentCalls`?
>
> **Quick answer:** If that one instance fails, everything stops. And one Flex instance has only 0.25 to 2 cores. You would replace a database problem with CPU shortage and lock-renewal failures. Several medium instances with a firm total limit protect the database just as well and survive failures.

> 🔗 **Go deeper:** [The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown) · [Autoscale every compute tier, with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down)

### Q16. Flex deployments that index no functions

> **Scenario.** A team moves a ticket checking function app from Linux Consumption to Flex Consumption. Deployments report success, but no functions are found and every call returns 404. What changed in how Flex deploys and sets up apps? What checklist do you give the 30 other teams?

> **The idea:** Flex deploys and reads code in a different way from Linux Consumption. An old pipeline can report success while putting the code where Flex never looks.

#### Architectural answer

**1. Root cause / core challenge**

The pipeline shows success because it still runs a Linux Consumption deployment, and every step still works.

- On Linux Consumption, the usual way is an **external package URL**: upload the zip to a blob, then point `WEBSITE_RUN_FROM_PACKAGE` at it.
- On Flex, Microsoft lists that setting as deprecated and "not used for deployments".
- Flex reads code only from the **deployment storage container** named in `properties.functionAppConfig.deployment.storage`.

So the setting update succeeds. The host starts with an empty or old container, finds no functions, and every route returns 404.

Three other causes give the same result. Check them at the same time:

- **The package does not match the worker.** Common cases are an in-process .NET build, or a Python package built on Windows without a remote build. Another is a zip with `host.json` one folder too deep. The host starts but finds nothing.
- **IaC still sets old settings.** Examples are `FUNCTIONS_WORKER_RUNTIME`, `FUNCTIONS_EXTENSION_VERSION`, `WEBSITE_CONTENTSHARE` and `linuxFxVersion`. The runtime and version are now set in `functionAppConfig.runtime`.
- **The app cannot read the container.** The identity for deployment storage does not have `Storage Blob Data Contributor` on that account.

"Success" also proves less than it seems. Flex tests a new package on a temporary instance. If that test fails, is skipped or takes too long, Flex uses the older deployment process. Microsoft says a successful deployment does not always mean the test passed.

To find which cause it is:

- Open **Diagnose and solve problems**, then **Flex Consumption Deployment**. It shows deployment history and package status.
- List the blobs in the deployment container.
- Run `az functionapp function list`. Zero rows means no functions were found.
- Search `traces` for the host's startup line about functions found. The exact message text is shape only, so check the current docs.

**2. Production architectural fix**

1. **Fix this app first.** Deploy with a method made for Flex: `az functionapp deployment source config-zip`, Core Tools, or `Azure/functions-action` with OIDC. For Python, add a remote build (`--build-remote true`, or `remote-build: true` in the action). Delete `WEBSITE_RUN_FROM_PACKAGE` and every other old setting.
2. **Fix the template, not each app.** Provide one shared Bicep module per language, containing:
   - an `FC1` (`FlexConsumption`) plan;
   - a `functionAppConfig` block with `deployment.storage` (type `blobContainer`, a **separate container per app**, identity authentication);
   - `runtime` name and version;
   - `scaleAndConcurrency`, with a set `maximumInstanceCount` and `instanceMemoryMB`.

   Only `AzureWebJobsStorage__accountName` and the Application Insights settings stay as app settings.
3. **Give the 30 teams this checklist:**
   - **Code.** Use the .NET isolated worker, because in-process support ended on 10 November 2026. Non-C# apps need extension bundle `[4.0.0, 5.0.0)` or later. Move blob triggers to the Event Grid source. Remove `WEBSITE_TIME_ZONE`, `TZ` and PowerShell managed dependencies. Startup must finish within the 30 s host-initialisation timeout.
   - **Identity.** Give `Storage Blob Data Contributor` on deployment storage and `Storage Blob Data Owner` on host storage. Create again every role the old system-assigned identity had.
   - **Pipeline.** Sign in with OIDC. If you still use a publish profile, add `sku: flexconsumption`. Remove `scm-do-build-during-deployment` and `enable-oryx-build`.
   - **Network.** Delegate the subnet to `Microsoft.App/environments` and register the `Microsoft.App` provider.
   - **Switch-over.** The new app has a new host name and new keys. So update the callers before you move traffic.
4. **Guardrail: a check after deployment.** The pipeline fails if fewer functions are found than the code repository declares.

```bash
az functionapp deployment source config-zip -g rg-tickets -n fn-ticketval-flex --src app.zip
indexed=$(az functionapp function list -g rg-tickets -n fn-ticketval-flex --query "length(@)" -o tsv)
if [ "$indexed" -lt "$EXPECTED_FUNCTIONS" ]; then
  echo "Indexed $indexed of $EXPECTED_FUNCTIONS functions"; exit 1
fi
host=$(az functionapp show -g rg-tickets -n fn-ticketval-flex --query defaultHostName -o tsv)
curl -fsS "https://$host/api/health" > /dev/null
```

[Q13](#sa-m01/h-q13-triage-120-linux-consumption-apps) has the full list of what else breaks for each target plan.

**3. Key trade-offs**

- **A shared module** gives teams less freedom. With 30 apps, that is the goal.
- **The function-count check** adds about a minute per release. In return, an empty deployment can never reach production silently again.
- **One storage account with a container per app** is simpler to run. An account per app gives cleaner access control and limits damage, but you manage 30 more accounts.
- **Remote builds** make deployments slower. But they stop Python packages built on Windows from reaching a Linux host.
- **No slots.** Rolling updates are still in preview. If a team needs releases without downtime today, it runs two Flex apps behind API Management or Front Door, or stays on Premium.

#### Follow-up question and quick answer

> **Follow-up:** Without slots, how do you roll back a bad Flex release in minutes?
>
> **Quick answer:** Keep every released zip as a saved, versioned build file that never changes. To roll back, deploy the last good one again with the same checked pipeline. Microsoft also documents how to recover from bad Flex deployments; check it for the current options. For instant rollback, run two Flex apps (blue and green) behind API Management and switch the backend.

> 🔗 **Go deeper:** [Deploy is not release](#services-deployments/h-deploy-is-not-release) · [Azure Functions](#azs-compute/h-azure-functions)

### Q17. Event Hubs lag with a flat instance count

> **Scenario.** A factory sensor data pipeline uses a function triggered by Event Hubs on Elastic Premium. At peak, it falls 40 minutes behind, but the instance count stays at 3. Its storage and Event Hubs can be reached only privately. Why does Azure not add instances? What do you change?

> **The idea:** The **scale controller** decides how many instances to run by reading the event source. It sits outside your network. If the source is private only, it can't see the backlog.

#### Architectural answer

**1. Root cause / core challenge**

On Elastic Premium, the **scale controller** (the part that decides how many instances to run) reads the event source. Here that means the count of unprocessed events per partition. The scale controller runs outside your virtual network.

So it cannot read an Event Hubs namespace or checkpoint store (saved reading position) that is reachable only through private endpoints.

Microsoft says clearly what happens by default: virtual network triggers do not scale the app beyond its warm instance count. The flat 3 is the plan's always-ready minimum. To go higher, you need **runtime scale monitoring**. With it, the function host inside the VNet reports how many instances it needs.

**Illustrative maths.** At peak, 20,000 events/s arrive. Each instance processes about 4,000 events/s.

- 3 instances process 12,000 events/s. So 8,000 events/s are left over.
- After 100 minutes of peak, the backlog is 8,000 × 6,000 s = 48 M events.
- At 20,000 events/s, 48 M events is 40 minutes of incoming data. That is the delay.

Even with monitoring on, there are other limits:

- **Partitions** (parallel lanes in the hub). The partition count limits the target instance count. With 32 partitions, the valid counts are 1–9, 11, 16 and 32.
- **Region.** Linux Premium allows 20 to 100 instances, depending on the region.
- **Content share** (the file share holding the app). Without `vnetContentShareEnabled`, an app with storage limited to the VNet scales only within one stamp (one server group), about 1–20 instances.

To prove it:

- Check `functionsRuntimeScaleMonitoringEnabled` in the site config.
- Set `SCALE_CONTROLLER_LOGGING_ENABLED=AppInsights:Verbose` (preview) and read the scaling decisions.
- Compare Event Hubs `IncomingMessages` with `OutgoingMessages`, next to a flat `InstanceCount`.

```mermaid
flowchart LR
  EH["Event Hubs<br/>private endpoint only"] --> W["3 warm instances<br/>inside the VNet"]
  SC["Scale controller<br/>outside the VNet"] -.->|"cannot read backlog"| EH
  SC --> F["No scale-out<br/>stays at the warm floor"]
  W -->|"runtime scale monitoring on"| R["Host reports<br/>unprocessed events"]
  R --> P["Platform scales<br/>to a valid count up to 32"]
```

**2. Production architectural fix**

1. **Clear the backlog now.** Raise the always-ready minimum to 8 (`minimumElasticInstanceCount=8`, a valid count for 32 partitions). Always-ready instances are given to you whatever the scale decision says. But you pay for all 8 all the time.
2. **Turn on runtime scale monitoring.** This change restarts the app.
3. **Upgrade the Event Hubs extension** to 5.2.0 or later. That allows target-based scaling with runtime monitoring. Older versions use a rougher scaling method. For the isolated worker, check which version the `Microsoft.Azure.Functions.Worker.Extensions.EventHubs` package uses.
4. **Remove the other limits:**
   - Set `vnetContentShareEnabled=true`.
   - Check the subnet has at least 100 free addresses.
   - Raise the plan's maximum burst (`--max-burst`) to at least 32. Set an app scale limit to protect the system you write to.
   - Check the region allows 32 or more Linux instances.
5. **Tune the target.** The default `maxEventBatchSize` is 100 from extension v6.0.0 (10 before). You can set `targetUnprocessedEventThreshold` to tune scaling without changing batch size. Keep `batchCheckpointFrequency` at 1. Higher values make the platform count too many unprocessed events.
6. **Check the other side.** On the Standard tier, throughput units limit outgoing data, so check they cover the peak. Check that the destination can take writes from 32 instances. If not, limit the app as in [Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql).
7. **Guardrails:**
   - Alert on delay in minutes. Measure it as the last added sequence number compared with the checkpoint.
   - Alert when `InstanceCount` stays flat while the delay grows for 10 minutes.
   - Add a policy or IaC check: any Premium app with private trigger sources must have runtime scale monitoring on.

```bash
az resource update -g rg-telemetry -n fn-telemetry/config/web --resource-type Microsoft.Web/sites \
  --set properties.functionsRuntimeScaleMonitoringEnabled=1 properties.vnetContentShareEnabled=true
az functionapp plan update -g rg-telemetry -n plan-telemetry-ep2 --max-burst 40
az functionapp update -g rg-telemetry -n fn-telemetry --set siteConfig.minimumElasticInstanceCount=8
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Runtime scale monitoring | Real scale-out on a private network | A little extra host work; only listed extensions scale |
| Higher always-ready minimum | Capacity whatever the scale decisions say | Billed 24/7 |
| More partitions | A higher scaling limit | Often fixed at creation; plan the number early |
| Move to Flex Consumption | VNet triggers scale by default, each function on its own | A new app, no slots, and the Flex quota to manage |

#### Follow-up question and quick answer

> **Follow-up:** After the fix, it scales to 32 instances but lag still grows. What next?
>
> **Quick answer:** You have hit the partition limit, so more instances cannot help. Make each instance faster: bigger batches, async I/O (not blocking while waiting) and fewer network calls per event. Check for a hot partition (one lane gets most events) caused by an uneven partition key. Check for outgoing throttling on the namespace. The lasting fix is more partitions on a tier that allows it, or splitting the stream by factory line or site.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)

### Q18. Flex concurrency versus instance memory for images

> **Scenario.** An image resizing function on Flex Consumption passes load tests. In production, it times out and runs out of memory. This happens when each instance handles hundreds of requests at once. How do concurrency per instance and instance memory size affect each other? How do you tune them?

> **The idea:** On Flex, instance memory sets the size of each server. **Concurrency** sets how many requests share it. Raise the second without the first, and each request gets less memory.

#### Architectural answer

**1. Root cause / core challenge**

On Flex, two settings work together:

- **Instance memory** picks the size of the server.
- **Per-instance concurrency** decides how many requests share it at once.

The three sizes are:

| Instance memory | Cores | Default HTTP concurrency |
|---|---|---|
| 512 MB | 0.25 | 4 |
| 2,048 MB | 1 | 16 |
| 4,096 MB | 2 | 32 |

Python apps have a default concurrency of 1. The platform also adds 272 MB as a spare amount for the host. Your code shares the instance with the Functions host.

"Hundreds per instance" means someone set `perInstanceConcurrency` by hand. Probably they did it after a load test with small thumbnail images, to use fewer instances. Once you set this value, it **no longer changes with the instance size**.

**Illustrative maths.** Real uploads are 12 MP (megapixel) photos:

- An unpacked image in memory (RGBA) is 4,000 × 3,000 × 4 bytes = 48 MB.
- Add the resized copy and output buffers. The peak is about 80 MB per request.
- 200 requests at once × 80 MB = 16 GB, on a 4 GB instance. That is the out-of-memory error.
- In practice CPU runs out first. If one resize takes 300 ms of CPU, 2 cores finish about 6.7 resizes a second.
- By Little's law (time = items waiting ÷ rate), 200 waiting ÷ 6.7/s ≈ 30 s average wait.
- In bursts, the slowest requests pass the **230 s HTTP response limit** of the load balancer. `functionTimeout` does not change this limit.

To prove it, chart these per instance and compare them with the load test numbers:

- `MemoryWorkingSet` and `CpuPercentage`;
- `requests` duration by image size, logged as a custom dimension;
- Gen 2 GC (garbage collection) counts. Large image buffers go to the LOH (large object heap) and break it into small pieces.

**2. Production architectural fix**

1. **Set the limit from a calculation, not a guess.** Take the smaller of two numbers:
   - Memory limit: (4,096 − about 500 MB base) ÷ 80 MB ≈ 45.
   - CPU limit: rate × target response time = 6.7/s × 2 s ≈ 13.

   Set 12. Then set the number of instances to match. A peak of 300 req/s ÷ 6.7 per instance needs about 45 instances. That is 90 cores of the 250-core regional quota. Raise `maximumInstanceCount` to cover this, and check the quota.
2. **Choose the instance size from the peak memory of one request.** At 2,048 MB, the same plan gives concurrency 6 on 90 instances. That is the same cores and GB-s, but scaling in smaller steps. Use 4,096 MB only when one image needs the extra memory.
3. **Refuse what you cannot handle.** Read the image header before opening the full image. Reject anything over an agreed megapixel limit. The host's 210 MB request limit is much too high for this.
4. **Make the code cheaper.**
   - Stream from Blob Storage. Do not copy whole uploads into a `MemoryStream`.
   - If your image library can shrink while reading and reuse buffers, use that; check your library's docs.
   - Free image objects as soon as you finish.
   - Keep temp files small: Flex has about 0.8 GB of temporary storage.
5. **Lasting fix: move resizing out of the HTTP request.**
   - Clients upload straight to Blob Storage with a user delegation SAS (a short-lived access link). The API returns `202` (accepted) with a status URL.
   - A blob trigger fed by Event Grid does the resize. It scales in the `blob` group, separate from the `http` group. So heavy CPU work no longer slows the API, and the 230 s limit is gone.
   - Set its concurrency limit the same way. Check in the current docs which setting controls the Event Grid blob trigger's concurrency.
6. **Guardrails:**
   - Alert at 75% of instance memory, per instance.
   - Load test with the same mix of image sizes as production, at p50, p95 and p99 megapixels.
   - Add a `SemaphoreSlim` limit in code (a bulkhead), with the same number, as a second layer of protection.

```bash
# Illustrative budget at 4,096 MB: ~80 MB peak per resize, ~6.7 resizes/s per instance
az functionapp scale config set -g rg-media -n fn-resize \
  --trigger-type http --trigger-settings perInstanceConcurrency=12
az functionapp scale config set -g rg-media -n fn-resize --maximum-instance-count 60
```

**3. Key trade-offs**

| Setting or change | Gain | Cost |
|---|---|---|
| Lower concurrency | Stable memory and predictable response time | More instances, more cold starts, more quota used |
| 4,096 MB instances | Room for very large images | Scaling in bigger steps; each failure loses more work in progress |
| Async blob pipeline | No 230 s limit; API separated from CPU work | Clients must check again or subscribe; more parts to run |
| Megapixel limit | The worst case is known | Some uploads are refused, so product must agree the limit |

#### Follow-up question and quick answer

> **Follow-up:** Why not run 512 MB instances with a concurrency of 1, like Python's default?
>
> **Quick answer:** With a quarter of a core, each CPU-heavy resize is about four times slower. An 80 MB peak plus the host's own use leaves little room in 512 MB. You would also need about four times as many instances within the same maximum and quota. 512 MB is good for light work that mostly waits on I/O, not for processing images.

> 🔗 **Go deeper:** [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down)

### Q19. Timer jobs across the clock change

> **Scenario.** A UK bank has a nightly timer function that creates statements. On the October night when clocks changed, it posted every statement twice. In March, it skipped a run. Nobody changed the code. What is wrong in the schedule settings? How do you make scheduled money jobs safe?

> **The idea:** A clock change repeats one local hour and skips another. A job scheduled in local time inside that hour can run twice or not at all. Money jobs must also be safe to repeat.

#### Architectural answer

**1. Root cause / core challenge**

The job is set to run at a **local UK time, inside the hour that the clock change repeats or removes**.

- NCRONTAB schedules (the timer format) use UTC unless `WEBSITE_TIME_ZONE` is set.
- Here it was set to the UK zone (`GMT Standard Time` on Windows, `Europe/London` on Linux Premium or Dedicated).
- The schedule was something like `0 30 1 * * *` (01:30 every day).

Microsoft documents that the schedule then follows daylight saving changes. That is exactly the problem:

- **Last Sunday in March:** at 01:00 GMT, clocks jump to 02:00 BST. Local 01:30 never happens, so the run was skipped.
- **Last Sunday in October:** at 02:00 BST, clocks go back to 01:00 GMT. Local 01:30 happens twice, at 00:30 UTC and 01:30 UTC, so the job ran twice.

The timer's storage lock does not help. It stops two instances running the same scheduled run. But these are two separate runs, one hour apart. Microsoft Learn does not say how the scheduler handles a missing or repeated local time. So treat the behaviour as unknown and design around it.

The deeper fault is this: **the job is not safe to run twice for one business date** (not idempotent). A timer can also be missed after a restart (`IsPastDue`). And a timer never retries after a failure.

To prove it, find days that did not have exactly one run. Then compare with a calendar to find days with none, because days with zero runs do not appear in this query.

```kusto
requests
| where name == "NightlyStatements" and timestamp > ago(400d)
| summarize runs = count(), utc = make_list(format_datetime(timestamp, "HH:mm")) by day = bin(timestamp, 1d)
| where runs != 1
```

**2. Production architectural fix**

1. **Fix the damage now.**
   - Use the posting table to find statements posted twice for the same account and period. Reverse the duplicates.
   - Run the missed March date again through the timer's manual start endpoint.
2. **Move the schedule out of the risky hour.** The safest choice:
   - Remove `WEBSITE_TIME_ZONE`.
   - Schedule in UTC.
   - Work out the London business date in code.

   02:30 UTC is 02:30 GMT or 03:30 BST. Both are outside the change hour. This also helps portability: `WEBSITE_TIME_ZONE` is not supported on Flex or Linux Consumption. Setting it there can cause SSL problems and break metrics.
3. **Make the job safe to run twice for one business date.**
   - Create a run record table (a ledger) with a unique key on (job, business date).
   - The function claims the date by inserting a row. A second run hits the unique key and stops.
   - Each posting has a key of account and statement period. So running part of the job again cannot post twice.
   - If a claimed run never finishes, it can be retried after a time limit.
4. **Detect missed runs.** A second timer runs every hour. It checks that yesterday's ledger row is `Completed` by 06:00 London time. If not, it calls the on-call engineer, or starts the run. This covers clock changes, platform restarts and failed runs, because timers do not retry.
5. **Guardrails:**
   - A unit test calculates the next run times across both UK clock-change dates.
   - An IaC check rejects local-time schedules between 01:00 and 01:59 UK time.
   - An alert fires when the ledger shows zero or two completed runs for any business date.

```csharp
[Function("NightlyStatements")]
public async Task Run([TimerTrigger("0 30 2 * * *")] TimerInfo timer) // UTC, no WEBSITE_TIME_ZONE
{
    var london = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");
    var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, london));
    var businessDate = today.AddDays(-1);

    // Unique index on (JobName, BusinessDate) makes the claim atomic
    if (!await _ledger.TryClaimAsync("statements", businessDate))
    {
        _log.LogWarning("Statements already claimed for {Date}", businessDate);
        return;
    }
    await _statements.PostForAsync(businessDate);   // upsert keyed by account and period
    await _ledger.CompleteAsync("statements", businessDate);
}
```

**3. Key trade-offs**

- **UTC scheduling** means the local run time moves by an hour between summer and winter. Agree this with the business. Or keep local time, but stay outside 01:00–01:59.
- **The ledger** adds a table and a dependency. It is also the audit record a regulator will ask for.
- **A detector that starts missed runs itself** is faster than calling someone. But it must use the same ledger claim, or it becomes a third source of duplicates.
- **An orchestrator** (a workflow that coordinates steps), such as Durable Functions with a business-calendar entity, suits month-end processes with many steps. For one nightly job it is too much.

#### Follow-up question and quick answer

> **Follow-up:** Operations insists the run happens at 01:30 UK time every night. Can you honour that?
>
> **Quick answer:** Not exactly: 01:30 does not exist on one night in March. Agree a rule, such as "the first moment at or after 01:30 local". Build it as a UTC timer every 15 minutes that checks the local time and the ledger. The ledger makes sure there is exactly one completed run per business date, whatever the clock does.

> 🔗 **Go deeper:** [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) · [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [6. Scheduled jobs: a root with links, and a flush before exit](#sre-async-tracing/h-6-scheduled-jobs-a-root-with-links-and-a-flush-before-exit)

### Q20. Keyless AzureWebJobsStorage across 60 apps

> **Scenario.** The security team wants account keys removed from every function app. You switch `AzureWebJobsStorage` to sign in with an identity. HTTP functions work, but queue and timer triggers stop running. Which roles and settings are missing? How do you roll this out to 60 apps without downtime?

> **The idea:** A connection string gives full access, so permissions were never a problem. An identity can do only what its roles allow. Each trigger type needs storage in a different way.

#### Architectural answer

**1. Root cause / core challenge**

A connection string gives full access to the account. So every trigger worked without anyone thinking about permissions. An identity gets **only the data-plane roles (roles to read and write data) that you assign**. And each trigger uses host storage (the app's own storage account) in a different way.

HTTP keeps working because it needs little more than blob access for host keys. The two failing triggers need more:

- **Timer triggers** take blob locks through `AzureWebJobsStorage` and save the schedule status there. Microsoft documents **Storage Blob Data Owner** as the minimum for host storage and timer locks. A rollout script that gives only Storage Blob Data Contributor, or Reader, is not enough.
- **Queue triggers** on the host account use the `AzureWebJobsStorage` connection by default. They need **Storage Queue Data Reader** plus **Storage Queue Data Message Processor**. They also need a sender role for output bindings (writing results) and poison queues (for failed messages). A blob-only rollout gives them nothing.

Three setting mistakes give the same result:

- **User-assigned identity without the right settings.** Without `AzureWebJobsStorage__credential=managedidentity` and `__clientId`, the app silently uses its system-assigned identity, which has no roles. Setting `AZURE_CLIENT_ID` instead does not help on Consumption, where the platform ignores those variables for scaling.
- **The `accountName` shortcut on other connections.** `__accountName` works only for `AzureWebJobsStorage`. A separate queue connection needs `<prefix>__queueServiceUri`.
- **Old extensions.** The extension version must support identity-based connections. In-process apps on old Storage extensions cannot use them.

To prove it, search the account's resource logs for 403s. The error code to look for is `AuthorizationPermissionMismatch`.

```kusto
union StorageQueueLogs, StorageBlobLogs   // shape only — check the current columns
| where StatusCode == 403 and AuthenticationType == "OAuth"
| summarize count() by OperationName, RequesterObjectId, bin(TimeGenerated, 5m)
```

**2. Production architectural fix**

1. **Give the roles that this app's triggers need, on host storage:**
   - Storage Blob Data Owner, for the host and timers;
   - Storage Queue Data Contributor, for queue triggers, output bindings and poison queues;
   - Storage Table Data Contributor, for diagnostic events.

   Add roles for each trigger type: Event Hubs Data Receiver for Event Hubs triggers, and blob, queue and table contributor roles for Durable Functions.
2. **Set the identity settings and remove the key in one change.** In IaC this is one deployment. The CLI example after this list restarts the app twice.
3. **Know which apps cannot be fully keyless yet.** On Consumption and Elastic Premium, the Azure Files content share (`WEBSITE_CONTENTAZUREFILECONNECTIONSTRING`) does not support managed identity. Move that one string to a Key Vault reference. Do not turn off Shared Key on that account until the app moves to Flex or Dedicated, or runs without Azure Files.
4. **Roll out to the 60 apps in groups.**
   - Build a table of roles from each app's triggers.
   - Give roles first. Role assignments take time to apply, so check the current docs before you change settings.
   - Start with 3 test apps (a canary), then 10, then the other 47.
   - Check each group before the next: every timer shows its next run, a test queue message is processed, and there are no 403s for 30 minutes.
   - Keep the old string as a Key Vault reference for 7 days, so rollback is one setting.
5. **Close the old way for good.**
   - Rotate (replace) the storage keys. This makes copies in pipelines and laptops useless.
   - Use the Azure Policy "Storage accounts should prevent Shared Key access", first in audit mode, then in deny mode. Leave out content-share accounts until their apps move.

```bash
SA_ID=$(az storage account show -g rg-orders -n storders --query id -o tsv)
PID=$(az identity show -g rg-orders -n id-fn-orders --query principalId -o tsv)
CID=$(az identity show -g rg-orders -n id-fn-orders --query clientId -o tsv)
for ROLE in "Storage Blob Data Owner" "Storage Queue Data Contributor" "Storage Table Data Contributor"; do
  az role assignment create --assignee-object-id $PID --assignee-principal-type ServicePrincipal \
    --role "$ROLE" --scope $SA_ID
done
az functionapp config appsettings set -g rg-orders -n fn-orders --settings \
  AzureWebJobsStorage__accountName=storders AzureWebJobsStorage__credential=managedidentity \
  AzureWebJobsStorage__clientId=$CID
az functionapp config appsettings delete -g rg-orders -n fn-orders --setting-names AzureWebJobsStorage
```

```mermaid
flowchart LR
  A["Inventory 60 apps<br/>plan, triggers, extensions"] --> B["Grant roles first<br/>wait for propagation"]
  B --> C["Canary 3 apps<br/>identity settings on, key off"]
  C --> D{"Timers and queues fire<br/>and no 403s?"}
  D -->|"yes"| E["Waves of 10, then 47"]
  D -->|"no"| F["Restore Key Vault<br/>connection reference"]
  E --> G["Rotate storage keys"]
  G --> H["Policy audit, then deny<br/>Shared Key access"]
```

**3. Key trade-offs**

- **Queue Data Contributor instead of Reader plus Message Processor** is one role to manage, but it gives slightly more rights. Use the smaller pair where an auditor requires it.
- **One user-assigned identity per app** limits the damage if it leaks. One identity per business area means fewer role assignments, but one stolen identity exposes every app in that area.
- **Key Vault for the content share** is a middle way. Fully keyless on pay-per-use plans means Flex.
- **Groups** take about a week. Changing everything at once saves days, but risks 60 timers stopping without anyone noticing.

#### Follow-up question and quick answer

> **Follow-up:** Two Premium apps share one host storage account. Does switching to identity change anything between them?
>
> **Quick answer:** Yes. Each identity needs its own roles on the shared account. The host ID risk also stays. If timers in two apps have the same host ID, they share one storage lock, so only one runs. Host IDs come from the app name, so check the current docs about clashes. Even better, give each app its own host account. That makes least privilege (only the rights needed) and a move to Flex simpler.

> 🔗 **Go deeper:** [Template 2: role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment) · [3. Bicep: user-assigned identity, role assignments and local auth off](#sec-managed-identity/h-3-bicep-user-assigned-identity-role-assignments-and-local-auth-off) · [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint)

### Q21. Private-only function app build order

> **Scenario.** A hospital scheduling function app must not use the public internet. When its storage account is locked behind private endpoints, the app does not start at all. Which dependency did the team miss? What is the correct setup order for a private-only function app?

> **The idea:** The Functions host needs its storage account before it can load any code. It is like a computer's start-up disk. The private path to storage must work first.

#### Architectural answer

**1. Root cause / core challenge**

For the Functions host, the storage account works like the start-up disk of a computer. On Elastic Premium (and Windows Consumption), the app's code and configuration are in an **Azure Files content share** (a network file share). `WEBSITE_CONTENTSHARE` names it, and `WEBSITE_CONTENTAZUREFILECONNECTIONSTRING` connects to it. The host connects the share before it loads any function.

The same account also holds:

- function keys and leases (locks) in Blob;
- diagnostic events in Table;
- Durable Functions task hubs (workflow data stores) in Queue and Table.

The common mistake: only a `blob` private endpoint is added, then public access is turned off. The file share connection still goes the public way. The storage firewall blocks it, and the host never starts. Two other mistakes are easy to miss:

- **Content share routing is off.** On Premium and Dedicated, traffic to the content share uses the virtual network only when `vnetContentShareEnabled` is `true` (before, `WEBSITE_CONTENTOVERVNET=1`).
- **DNS.** The private DNS zones are not linked to the integration VNet. Or a custom DNS server does not forward to `168.63.129.16` (Azure's DNS address). Then the app finds the public IP for `<account>.file.core.windows.net`.

To prove it:

- In the Kudu console, run `nslookup <account>.file.core.windows.net`. A public address means DNS is wrong.
- In the storage account's resource logs (`StorageFileLogs`, `StorageBlobLogs`), look for requests that network rules blocked. Check the exact status text in the current docs.
- Read the app's site properties for `vnetRouteAllEnabled` and `vnetContentShareEnabled`.

```mermaid
flowchart TD
  A["1. VNet: integration subnet<br/>plus endpoint subnet"] --> B["2. Private DNS zones<br/>blob, file, queue, table"]
  B --> C["3. Storage Account<br/>public access disabled"]
  C --> D["4. File share created<br/>by the template"]
  D --> E["5. Four private endpoints<br/>with DNS zone groups"]
  E --> F["6. Plan and app with<br/>VNet integration"]
  F --> G["7. Route all plus<br/>content share over VNet"]
  G --> H["8. App private endpoint<br/>public access off"]
  H --> I["9. Deploy from an agent<br/>inside the VNet"]
```

**2. Production architectural fix**

1. **Reduce the damage first.** Do not open the firewall to "Allow all". Add the missing `file` endpoint and routing settings. Or, for a short time, allow only the integration subnet through a `Microsoft.Storage` service endpoint.
2. **Choose the plan on purpose.**
   - **Flex Consumption** does not need Azure Files at all. Apps deployed as code packages load from a Blob container. They support managed identity connections and use the DNS of the connected VNet. That makes it the cleanest private-only design. Microsoft recommends it for locked-down storage with dynamic scaling.
   - **Elastic Premium** needs Azure Files, and Azure Files still does not support identity-based connections. So a key stays in `WEBSITE_CONTENTAZUREFILECONNECTIONSTRING`. The other option is to run from an external package URL without Azure Files and accept limited scaling.
   - The old Consumption plan cannot use a storage account protected by network rules at all.
3. **Build in this order** (see the diagram):
   - Create the VNet. Delegate the integration subnet to `Microsoft.Web/serverFarms` (Premium; `/26` is recommended on Linux) or to `Microsoft.App/environments` (Flex; at least `/27`).
   - Create private DNS zones `privatelink.{blob,file,queue,table}.core.windows.net` and link them to the VNet. Or use the hub network's central zones.
   - Create the storage account. **Create the file share in the same template.** Set a clear, unique `WEBSITE_CONTENTSHARE` for each slot. Do not make it a slot setting.
   - Add private endpoints for `blob`, `file`, `queue` and `table`. Microsoft lists `file`, `blob` and `table`, plus `queue` for Durable Functions. A scheduling app with queue or blob triggers needs `queue` anyway.
   - Create the app with VNet integration. Then set `vnetRouteAllEnabled=true` and `vnetContentShareEnabled=true`. Without the content share setting, a Premium app scales only within one stamp, about 1–20 instances.
   - On Premium, set `WEBSITE_DNS_SERVER=168.63.129.16` if your custom DNS cannot find the private zones.
   - Add an inbound private endpoint for the app (`sites`) and turn off public network access. Deploy from a self-hosted build agent inside the VNet.
4. **Close the other internet paths.** Send Application Insights data through an Azure Monitor Private Link Scope. Put Key Vault behind its own private endpoint. Send `0.0.0.0/0` (all outbound traffic) through Azure Firewall, which blocks everything not allowed. "No public internet" includes monitoring data too.
5. **Guardrails.** Azure Policy rejects storage with public access and function apps without route-all. A pipeline smoke test restarts a staging copy and waits for a healthy host. Use `WEBSITE_SKIP_CONTENTSHARE_VALIDATION=1` only as a last option.

```bash
# Premium plan; shape only — check the current docs for exact flags
az functionapp vnet-integration add -g rg-sched -n fn-sched --vnet vnet-spoke --subnet snet-func
az resource update -g rg-sched -n fn-sched --resource-type Microsoft.Web/sites \
  --set properties.vnetRouteAllEnabled=true properties.vnetContentShareEnabled=true
```

**3. Key trade-offs**

| Choice | Cost or risk | Choose differently when |
|---|---|---|
| Flex Consumption | No slots; new app and host name | You need slots or Windows |
| Premium with Azure Files | A storage key stays in settings; four endpoints | Flex cannot run your language stack |
| Premium without Azure Files | You look after the package URL; scaling may be limited | Having no secrets matters more than flexible scaling |
| Private endpoint on the app | Premium HTTP triggers then scale to at most 20 instances | Peak needs more than 20; then put Application Gateway in front with access restrictions instead |

#### Follow-up question and quick answer

> **Follow-up:** Two Premium apps in the same plan share one storage account for content. After the change, one starts and the other doesn't. Why?
>
> **Quick answer:** Apps and slots that share a content share account must all use the same `vnetContentShareEnabled` value and VNet integration. If not, one goes the public way and is blocked. Make them the same. Even better, give each app its own storage account, which Microsoft also recommends for performance.

> 🔗 **Go deeper:** [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q13. Triage 120 Linux Consumption apps](#sa-m01/h-q13-triage-120-linux-consumption-apps)

### Q22. Functions or App Service for fare search

> **Scenario.** A travel search site has a fare search API. It keeps long connections to 15 supplier APIs. It runs at a steady 50 RPS all day and jumps to 900 RPS during sales. Should it run on Functions at all, or on App Service? What cost and speed proof would decide it?

> **The idea:** Serverless saves money when an app is idle. This API is never idle, jumps sharply in sales and needs warm connections. Weigh each of those facts before you choose.

#### Architectural answer

**1. Root cause / core challenge**

This workload has three features that point to different choices:

- **It is never idle.** Serverless saves money on idle time, and this API has none.
- **It jumps 18×** during sales.
- **Its speed depends on warm connection pools.** Each pool and each TLS session to a supplier lives inside one process.

Do the maths (illustrative; assume each search takes 0.8 s to call all 15 suppliers):

- **Executions.** The steady 50 requests per second alone is 50 × 3,600 × 730 ≈ 131 M runs a month, before any sale.
- **Requests at the same time** (Little's Law: rate × time). Steady: 50 × 0.8 = 40. Sale: 900 × 0.8 = 720.
- **Outbound connections.** At the sale peak: 720 × 15 = 10,800 supplier calls at once. Over HTTP/1.1 that is about one connection each.

On **Flex Consumption**, with the default HTTP concurrency of 16 per instance, the sale needs about 45 instances. Each new instance starts with empty pools. So it must do a new TLS handshake with each supplier exactly when speed matters most.

You also pay per run on more than 131 M requests. Microsoft's own guidance advises against consumption billing for apps that run all the time with many small runs.

The hidden limit is **SNAT** (the ports used for outbound connections). Multi-tenant App Service gives each instance 128 SNAT ports in advance. 10,800 connections across a few instances use them all up, unless outbound traffic goes through a NAT Gateway (64,512 ports per public IP, up to 16 IPs).

**2. Production architectural fix**

1. **Decide with test results, not opinions.** Build one container image. Run the same Azure Load Testing script against three options: Flex Consumption, App Service Premium v4 and Azure Container Apps. Repeat the traffic pattern of the last sale. Measure:
   - p95 and p99 response time, overall and for the first 60 s of the jump;
   - what share of supplier calls opened a new connection (compare new and reused handshakes in `dependencies`);
   - SNAT or connection failures;
   - cost per 1,000 searches from Cost Management exports, split into the normal month and the sale days.
2. **Expected result: an always-running host, not Functions.**
   - **App Service Pv4.** Run three instances across zones for the steady load. Add a **scheduled** autoscale profile 30 minutes before each sale. Also add a metric rule as a safety net, because metric-based autoscale takes minutes to react.
   - **Container Apps.** Set `minReplicas` to 3 and an HTTP rule. The rule counts requests over the last 15 seconds, divided by 15. So `concurrentRequests=50` asks for 18 replicas (copies) at 900 RPS. Scale-out steps go 1, 4, 8, 16 and so on. At 50 RPS the replicas never count as idle, so price them at the active rate.
3. **Set up the pools on purpose.** Use one named `HttpClient` per supplier. Limit how long pooled connections live, so DNS changes are picked up. Use HTTP/2 where the supplier supports it.
4. **Fix outbound traffic.** Put a NAT Gateway on the integration subnet. This also gives suppliers a fixed IP address for their allow-list.
5. **Keep Functions for background tasks**: filling caches, price-drop alerts and calculating sale data in advance.

```csharp
builder.Services.AddHttpClient("supplier-07", c => c.BaseAddress = new(cfg["Suppliers:07:Url"]!))
  .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
  {
      PooledConnectionLifetime = TimeSpan.FromMinutes(5),   // pick up DNS changes
      PooledConnectionIdleTimeout = TimeSpan.FromMinutes(2),
      MaxConnectionsPerServer = 400,                       // per supplier, per instance
      EnableMultipleHttp2Connections = true
  });
```

**3. Key trade-offs**

| Option | Strength | Cost |
|---|---|---|
| Flex Consumption | Fastest scaling for jumps, no capacity planning | Per-run charge on 131 M+ requests a month; cold pools on every new instance |
| Elastic Premium | Warm spare instance, no per-run charge | Linux scale stops at 20–100 instances; you still pay for the Functions model |
| App Service Pv4 | Warm pools, slots, predictable bill | Reacts to load more slowly, so you need scheduled profiles |
| Container Apps | Fast KEDA (event-based scaler) steps, can scale down to the minimum replica count | No idle discount at 50 RPS; you must build and look after container images |

Choose Flex in one case. The steady 50 RPS turns out to be bots, which you can answer from an edge cache. Then the real load is only the peaks.

#### Follow-up question and quick answer

> **Follow-up:** A supplier caps you at 200 concurrent connections. What does horizontal scale do to that?
>
> **Quick answer:** It breaks the limit. Each instance has its own pool. So 10 instances × 400 per instance goes far over 200. Divide the supplier's limit by your maximum number of instances, and use that for `MaxConnectionsPerServer`. Or send that supplier's traffic through one shared outbound service, with a single limited pool and a queue in front.

> 🔗 **Go deeper:** [App Service, Container Apps and VMs: requests per instance](#sd-numbers/h-app-service-container-apps-and-vms-requests-per-instance) · [The giant comparison table](#services-compute/h-the-giant-comparison-table) · [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)

### Q23. Isolated worker cold start regression

> **Scenario.** A delivery company moves its .NET function app from the in-process model to the isolated worker model. Cold starts grow from 2 s to 7 s. Memory per instance rises 40%. What changed in the process model? Which improvements win back the loss?

> **The idea:** The isolated model runs **two processes**: the Functions host and your .NET worker. That costs extra start-up time and memory. Some speed settings must be turned on to win it back.

#### Architectural answer

**1. Root cause / core challenge**

With in-process, your code loaded into the Functions host's own .NET runtime. So there was one process, one JIT compiler and one memory heap. Microsoft's comparison table rates in-process cold start as **"Optimized"**. For the isolated model it says **"Configurable optimizations"**. This means the speed is possible, but you must turn it on.

Isolated means **two processes**:

1. The host starts.
2. The host starts your app as a separate `dotnet` worker.
3. That worker loads its own runtime, compiles the worker SDK, gRPC (the link between the two) and ASP.NET Core integration, and builds your DI container.
4. The worker tells the host which functions it has.
5. Only then does the first request run.

Two runtimes also means two memory heaps (garbage collection areas) and two copies of framework libraries. That explains most of the 40%. Some of it is the permanent cost of isolation.

The 5 s slowdown usually comes from speed-ups that were never turned on:

- `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED` is not set. For .NET 8 and later, you must turn placeholders on yourself.
- `netFrameworkVersion` does not match the target framework, or the app is still 32-bit. Some speed-ups work only for 64-bit apps.
- ReadyToRun is not used. Publishing with the default "Portable" target produces no ReadyToRun code.
- The packages are old. `Microsoft.Azure.Functions.Worker` is below 1.19.0. Or the project is older than the faster executor (on by default from SDK 1.16.2) and `Azure.Functions.Sdk`.

To find which step takes longest:

- In Kudu's process view, check you see two processes and their memory use.
- In `traces`, measure the time between host start, worker startup and the first call, per `cloud_RoleInstance`. The exact message text is shape only, so check the current docs.
- Run `az functionapp config show --query "{bit32:use32BitWorkerProcess,fx:netFrameworkVersion}"`.

**2. Production architectural fix**

Q12 explains the general cold start steps. The steps here are only for this migration:

1. **Update the project.** Use `Azure.Functions.Sdk` 1.0.0 or later as the project SDK, `Microsoft.Azure.Functions.Worker` 1.19.0 or later (2.50.0 or later for .NET 10), and a `FrameworkReference` to `Microsoft.AspNetCore.App`. These are Microsoft's minimum versions for the speed features.
2. **Turn on placeholders.** Set `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`. Make `netFrameworkVersion` match the target framework. Set `use32BitWorkerProcess=false`. Microsoft warns that if any of these is wrong, the app may not start. So apply them together in a staging slot.
3. **Publish ReadyToRun** with the runtime identifier that matches the host (`win-x64` or `linux-x64`). Linux 32-bit is not supported, and a mismatch fails at startup.
4. **Make worker startup lighter.**
   - Create Azure SDK clients only when first used.
   - Move warm-up queries out of `Program.cs`.
   - Check that the migration did not copy `FUNCTIONS_WORKER_PROCESS_COUNT` above 1. Each extra worker is another runtime and heap. On Flex this setting is not valid at all.
5. **Get memory back where you can.**
   - Measure both processes with `dotnet-counters` and `dotnet-gcdump`.
   - Remove double monitoring: set up the worker's Application Insights once, and lower the host's log levels in `host.json`.
   - Treat a change of GC mode (workstation or server GC) as a test, measured under load. Check the current docs for the worker's default.
6. **Accept what is left and resize.** After measuring, memory per instance may still be clearly higher. Then move from 2,048 MB to 4,096 MB instances on Flex, or lower per-instance concurrency. Do not fight the process model.
7. **Guardrail.** Add a build check (CI) that fails if `PublishReadyToRun`, the runtime identifier or the placeholder setting is missing. Alert on the p95 time of the first request per instance.

```xml
<Project Sdk="Azure.Functions.Sdk/1.0.0">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <RuntimeIdentifier>win-x64</RuntimeIdentifier>
    <PublishReadyToRun>true</PublishReadyToRun>
  </PropertyGroup>
  <ItemGroup>
    <FrameworkReference Include="Microsoft.AspNetCore.App" />
    <PackageReference Include="Microsoft.Azure.Functions.Worker" Version="2.52.0" />
    <PackageReference Include="Microsoft.Azure.Functions.Worker.Extensions.Http.AspNetCore" Version="2.1.0" />
  </ItemGroup>
</Project>
```

**3. Key trade-offs**

- **Placeholders** are free, but the setup becomes fragile: one wrong setting stops the app from starting.
- **ReadyToRun** makes the package bigger and ties the build to one OS and 32/64-bit type. So you need one build for each target.
- **Bigger instances** get spare memory back, but cost money. Lower concurrency also gets it back, but needs more instances.
- **Going back to in-process is not possible.** Its support ended on 10 November 2026, and Flex never supported it.

#### Follow-up question and quick answer

> **Follow-up:** After all the fixes, Windows Premium cold start is 2.5 s, but on Flex it is still 4 s. Why?
>
> **Quick answer:** On Premium you have an always-ready instance plus a pre-warmed spare. So scaling out usually uses a warm worker. On Flex, new on-demand instances start cold unless you set always-ready instances. Flex also manages the runtime through `functionAppConfig`. So the `netFrameworkVersion` and 32-bit settings do not apply there; check the current docs for how placeholders work on Flex. Set always-ready instances for the HTTP group to cover the known normal load.

> 🔗 **Go deeper:** [Q12. Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption) · [Azure Functions](#azs-compute/h-azure-functions)

## Durable Functions and stateful serverless workflows (Q24–Q31)

**Durable Functions** are functions that remember their progress. These cases are about the saved history behind that memory, and what can go wrong with it.

### Q24. Rescuing a non-deterministic orchestration deploy

> **Scenario.** An online shop runs orders with Durable Functions (functions that remember their progress). It deploys a new step in the middle of the flow. Now 3,000 running instances fail with non-deterministic workflow errors. What is the root cause? How do you save those instances, and how should the team have handled versions?

> **The idea:** An orchestrator doesn't save its place in the code. It saves a **history** and runs the code again from the top, called **replay**. If new code no longer matches old history, the run fails.

#### Architectural answer

**1. Root cause / core challenge**

An orchestrator (the function that controls the workflow steps) does not save its place in the code. It saves a **history** that only grows. Each time it wakes up, it runs the function again from the top (this is called replay). Each `CallActivityAsync` is matched, in order, against the history.

Take an order that finished `ValidateOrder` and `ProcessPayment` under the old code. It wakes up with the new code and asks for `ApplyDiscount`, but the history says `ShipOrder`. The runtime raises a non-deterministic orchestration error (the code and history do not match).

Microsoft's list of breaking changes names exactly this: adding, removing or reordering calls to activities, timers, sub-orchestrations or events. Renaming an activity, or changing its input or output types, breaks replay in the same way.

A second effect: **the failures arrive slowly over time, not all at once.** An instance fails only when it next wakes up. That is when its activity finishes, its timer fires or its event arrives. Orders waiting for a "wait for warehouse pick" event can fail days later. So 3,000 is today's count, not the final count.

To find how many are affected:

- Query instances with status `Failed` that were created before the deployment time T0.
- Query instances still `Running` that were created before T0. These have not failed yet.
- Check the failure details for the non-determinism error type. Microsoft notes that breaking changes can also leave instances stuck in `Running`, so query both statuses.

**2. Production architectural fix**

1. **Stop new failures with a fix that handles both paths, not a simple rollback.** Orders created after T0 already have `ApplyDiscount` in their history. So a rollback would break *them*. Release a build that:
   - sets `defaultVersion: "2.0"` in `host.json`, and keeps the defaults `versionMatchStrategy: CurrentOrOlder` and `versionFailureStrategy: Reject`;
   - sends orders without a version, created before T0, down the old path.

   At the very top of the orchestrator, before any `await`, `context.CurrentUtcDateTime` is the time of the first run, read back from history. So it gives the same answer on every replay, and you can use it to choose the path. Orchestration versioning needs `Microsoft.Azure.Functions.Worker.Extensions.DurableTask` 1.14.0 or later.
2. **Bring back the failed 3,000.** A failed instance does not continue on its own.
   - Rewind (`RewindInstanceAsync` in .NET isolated) sets a failed instance back to `Running`. Microsoft says it is for unexpected failures, and it does not support instances that use durable timers. First test it on 10 instances in staging. Then rewind in controlled groups of about 100 a minute, so the payment and warehouse APIs are not overloaded.
   - If the workflow uses timers, or the rewind test fails, **reconcile** instead. Read each order's last completed step from the business data. Start a new versioned orchestration (`resume-{orderId}`) from that step. Every activity must be idempotent (safe to run twice) on the order ID.
3. **Stop it happening again.**
   - Make orchestration versioning standard. Increase `defaultVersion` on every breaking change.
   - Keep the old code branches until a query shows no running instances on that version.
   - Use a separate task hub, running next to the old one, only for complete rewrites.
   - In CI (the build pipeline), flag any change to an orchestrator that does not change the version. The Roslyn analyzer (a code checking tool) finds type mismatches (DURABLE2001/2002) but not added steps.

```csharp
[Function("OrderOrchestrator")]
public static async Task<string> Run([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    DateTime startedAt = ctx.CurrentUtcDateTime;            // first-episode time, replay-safe
    bool legacy = ctx.Version is null && startedAt < Cutover.T0Utc;
    var order = ctx.GetInput<Order>()!;
    await ctx.CallActivityAsync("ValidateOrder", order.Id);
    await ctx.CallActivityAsync("ProcessPayment", order.Id);
    if (!legacy)
        await ctx.CallActivityAsync("ApplyDiscount", order.Id); // v2 and post-T0 un-versioned
    await ctx.CallActivityAsync("ShipOrder", order.Id);
    return "done";
}
```

The code above is a simple version of the real steps. Keep the exact order of calls for each version. `Cutover.T0Utc` is a fixed value compiled into the build, not a setting.

**3. Key trade-offs**

| Strategy | Gain | Cost |
|---|---|---|
| Orchestration versioning | One codebase, works with any backend, deploys without downtime | Old code branches collect until old instances finish |
| Second task hub side by side | Full separation | Two apps, double monitoring, and old instances finish on old code |
| Rewind | Keeps history, so no new approvals needed | Does not work with timers; only for unexpected failures |
| Reconciliation | Works for every kind of failure | Needs idempotent activities and lookups in business data |

Stopping all running instances is acceptable only in development.

#### Follow-up question and quick answer

> **Follow-up:** Why not put the new step at the end of the orchestration, where it can't clash with history?
>
> **Quick answer:** For an instance that has not reached that point, a step added at the end is new work, not a replay mismatch. So it usually survives. But it silently changes what happens to orders already in progress. And the next change may not fit so neatly at the end. Use a version anyway: "it happens to replay correctly" is not a release strategy.

> 🔗 **Go deeper:** [7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions) · [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions)

### Q25. Replay bugs that activate SIMs twice

> **Scenario.** A telecom company activates SIM cards with an orchestrator (a function that controls the steps). The orchestrator code calls `DateTime.Now` and creates GUIDs. After restarts under load, it activates some SIMs twice. Explain the replay model, why the bug appears only under load, and the fix.

> **The idea:** Because orchestrator code replays, it must give the same result every time. Clock time and new GUIDs change on each run. So the workflow can treat one activation as a new one.

#### Architectural answer

**1. Root cause / core challenge**

**How replay works.** An orchestrator runs in short pieces, called episodes. At each `await` on a durable task, the framework:

- adds new events to the history;
- puts messages on a queue for the activities (the steps that do real work);
- removes the orchestrator from memory.

When a result arrives, the orchestrator runs again from the top. Calls that are already in the history return their saved results and do not run again. This works only if the code makes the same decisions every time. Microsoft's code rules clearly ban `DateTime.Now`, `DateTime.UtcNow` and `Guid.NewGuid()` in orchestrators.

**How a SIM gets activated twice.** There are two ways, and both need a restart.

- **An episode runs again with a new key.** The Azure Storage backend (where the state is kept) does not save its table writes and queue messages as one all-or-nothing step. A host can stop after it sends the `ActivateSim` message, but before it stores the episode's checkpoint (save point). Then the episode runs again. With `Guid.NewGuid()`, the second message has a *different* request ID. So the carrier's duplicate check sees two different requests and activates twice.
- **A decision that changes.** Suppose the code uses `DateTime.Now` to decide "send the activation again if more than 60 s have passed". The second run checks this at a different time, and can take the other path.

Also, activities run at least once by design. So `ActivateSim` must be idempotent (safe to run twice) in any case.

**Why only under load:**

- Restarts happen more under load: removing instances, memory pressure, and partitions (work groups) moving between servers.
- Storage throttling (slowing requests) makes the gap longer between sending messages and saving the checkpoint.
- A full queue makes the gap between the first run and the rerun grow from milliseconds to minutes. So time-based decisions change.

```mermaid
sequenceDiagram
  participant O as Orchestrator
  participant S as Task hub storage
  participant C as Carrier API
  O->>O: Episode 1, Guid.NewGuid gives key A
  O->>S: Enqueue ActivateSim with key A
  Note over O,S: Host restarts before the checkpoint is safe
  S->>C: Activity runs, activate with key A
  O->>O: Episode re-runs, Guid.NewGuid gives key B
  O->>S: Enqueue ActivateSim with key B
  S->>C: Activate with key B, a duplicate the carrier accepts
```

To prove it, find SIMs (by ICCID, the SIM's number) where activation calls to the carrier have two different request IDs. Join them to host start events in `traces`:

```kusto
// shape only — custom dimension names are illustrative
dependencies
| where target has "carrier" and name has "activate"
| summarize keys = dcount(tostring(customDimensions.requestId)) by iccid = tostring(customDimensions.iccid)
| where keys > 1
```

**2. Production architectural fix**

1. **Stop the harm today.** Make `ActivateSim` check before it acts. Read the SIM's state from the carrier or the provisioning database, and do nothing if it is already active. Use **ICCID plus operation** as the carrier's idempotency key (the key that marks duplicates), not a GUID.
2. **Make the orchestrator deterministic** (same decisions on every run).
   - Replace `DateTime.Now` with `context.CurrentUtcDateTime`.
   - Replace `Guid.NewGuid()` with `context.NewGuid()`. It returns name-based (type 5) UUIDs that are the same on every replay. A business key is even better.
   - Replace `Task.Delay` with `context.CreateTimer`.
   - Log through `context.CreateReplaySafeLogger()`.
3. **Remove duplicates at the entry point.** Start one orchestration per SIM with instance ID `activate-{iccid}`. Then a retried HTTP start does not create a second copy.
4. **Release it as a new orchestration version.** The change can alter the path of instances already running (see Q24).
5. **Guardrails.**
   - The Durable Task Roslyn analyzer (a code checker) comes with `Microsoft.Azure.Functions.Worker.Extensions.DurableTask` 1.6.0 and later. Set DURABLE0001 (`DateTime`), DURABLE0002 (`Guid.NewGuid`) and DURABLE0003 (sleep or delay) to `error` in `.editorconfig`.
   - Run a chaos test that stops the host during activation, under load.
   - Every night, compare carrier activations with orchestrations.

```csharp
[Function("ProvisionSim")]
public static async Task Run([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var req = ctx.GetInput<SimRequest>()!;
    var log = ctx.CreateReplaySafeLogger("ProvisionSim");
    string key = $"{req.Iccid}:activate";                 // stable business key
    DateTime deadline = ctx.CurrentUtcDateTime.AddMinutes(2);
    await ctx.CallActivityAsync("ActivateSim", new ActivateCmd(req.Iccid, key));
    while (ctx.CurrentUtcDateTime < deadline)
    {
        if (await ctx.CallActivityAsync<bool>("IsActive", req.Iccid)) return;
        await ctx.CreateTimer(ctx.CurrentUtcDateTime.AddSeconds(15), CancellationToken.None);
    }
    log.LogWarning("Activation unconfirmed for {Iccid}", req.Iccid);
}
```

**3. Key trade-offs**

- **Business-key idempotency** needs the carrier to respect the key, or a record table on your provisioning side. That is one more table, but it is the only real protection against "at least once" running.
- **Analyzer errors** will break builds with old code. So fix all of those first, in one go.
- **Durable Task Scheduler or MSSQL backends** keep data more consistently than Azure Storage. That makes the rerun window smaller. But you still need idempotency, and it is a migration.
- **Polling with timers** (checking again and again) adds history rows for each SIM. Limit the number of loops.

#### Follow-up question and quick answer

> **Follow-up:** If `context.NewGuid()` returns the same value on replay, can you use it as the carrier idempotency key?
>
> **Quick answer:** Inside one instance, yes. It is safe for replay, so the same call in the same place gives the same value. But a second orchestration for the same SIM gets a different value. So it cannot stop duplicates between instances. Use the key based on ICCID for anything outside. Keep `NewGuid()` for linking internal records.

> 🔗 **Go deeper:** [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button) · [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) · [Singletons with Durable Functions](#sd-coordination/h-singletons-with-durable-functions)

### Q26. Hierarchical fan-out for 200,000 policies

> **Scenario.** One orchestration scores 200,000 insurance policies by running many tasks in parallel and collecting the results. After 40 minutes it becomes very slow, and its history grows to millions of rows. How do you redesign it with sub-orchestrations and batches? How do you choose where to store its state?

> **The idea:** Starting many tasks at once (**fan-out**) is cheap. Collecting all the results (**fan-in**) happens in one orchestration on one server. Its history grows with every task, so split the work.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out (starting many tasks at once) is cheap. Fan-in (collecting all the results) is not. Activities spread across all the workers. But one orchestration instance lives on one partition and one VM. Microsoft's own guidance says fan-in is limited to a single VM.

The second problem is the cost of replay:

- With Azure Storage, each activity adds at least two rows to the History table: `TaskScheduled` and `TaskCompleted`.
- So 200,000 activities means 400,000 or more rows for one instance.
- Results arrive in control-queue batches of up to 32 messages. Each batch starts a new episode.
- Unless instance caching is on, each episode loads and replays the whole history.
- Extended sessions (the Azure Storage cache) work only on the .NET in-process worker, and support for that model ended on 10 November 2026.

Illustrative maths: 200,000 / 32 ≈ 6,250 episodes, each replaying a history of up to 400,000 rows. The cost grows with the square of the size. That is why the run was fine for 40 minutes and then became extremely slow.

There is also a firm limit. The host.json reference lists `maxOrchestrationActions` with a default of 100,000 actions per run cycle. One episode that schedules 200,000 activities can pass it.

How to prove it:

- In Application Insights, chart the time of each orchestrator episode: `requests | where name == "ScorePolicies" | summarize p95=percentile(duration,95), n=count() by bin(timestamp,5m)`. If p95 rises while the count stays flat, the replay cost is the cause.
- Count the History rows for the instance ID partition key.
- Check the Storage account's `Transactions` metric, split by `ResponseType`, for throttling.

```mermaid
flowchart TD
  P["Parent orchestration<br/>200 sub-orchestration calls"] --> S1["Sub-orchestration b000<br/>1,000 policies"]
  P --> S2["Sub-orchestration b199<br/>1,000 policies"]
  S1 --> A1["20 activities<br/>50 policies each"]
  S2 --> A2["20 activities<br/>50 policies each"]
  A1 --> D["Azure SQL Database<br/>scores, upsert by policy"]
  A2 --> D
  B["Storage Account<br/>policy ID ranges"] --> A1
  B --> A2
```

**2. Production architectural fix**

1. **Reduce the damage first.** Activities should already upsert (insert or update) scores by policy ID, so the finished work is safe. Stop the very large instance, purge it (delete its history), and queue again only the policies without a score.
2. **Do batches inside activities.** Score 50 policies per activity call, not one. 200,000 / 50 = 4,000 activities. That makes history and messages 50× smaller.
3. **Add levels.** The parent starts 200 sub-orchestrations (child workflows) of 1,000 policies each. Each child starts 20 activities. Every history stays small: about 400 events in the parent and about 40 in each child. Fan-in now happens on many VMs.
4. **Pass references, not data.** Inputs are `{runId, batchNo}`. Activities read their own policies from storage and return only counts. Otherwise, outputs above 45 KB are compressed into the `-largemessages` blob container and read again on every replay.
5. **Release the work in groups** of about 25 sub-orchestrations, so the backend and the scoring database are not overloaded. Use predictable child instance IDs, so a rerun cannot create duplicates. For idempotency, follow that one rule; Module 5 explains the patterns.

```csharp
// shape only — check the current docs for SubOrchestrationOptions
var run = ctx.GetInput<RunRef>()!;               // { RunId, BatchCount = 200 }
int scored = 0;
for (int w = 0; w < run.BatchCount; w += 25)
{
    var wave = Enumerable.Range(w, Math.Min(25, run.BatchCount - w))
        .Select(b => ctx.CallSubOrchestratorAsync<int>(nameof(ScoreBatch),
            new BatchRef(run.RunId, b),
            new SubOrchestrationOptions { InstanceId = $"{run.RunId}-b{b:D3}" }));
    scored += (await Task.WhenAll(wave)).Sum();
}
return scored;
```

6. **Choose the backend (state store) using facts:**
   - **Durable Task Scheduler.** Microsoft recommends this provider. It is generally available (GA), and existing apps move to it without code changes. The Dedicated SKU gives 2,000 actions/s per capacity unit, up to 3 CUs. Consumption gives 500 actions/s. One run is about 4,000 × 2 + 200 × 2 + 1 ≈ 8,400 actions, which is very small.
   - **Azure Storage.** Cheapest and most mature, but rated "moderate" speed, with at most 16 partitions.
   - **MSSQL.** For systems that are not connected, or that must be portable.
   - **Netherite.** Do not use it for new work, because support ends on 31 March 2028.
7. **Guardrail.** Purge finished runs on a schedule, and alert on episode p95. You cannot move data between providers. So a change means a new app and task hub, while the old one finishes its work.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Batching in activities | 50× fewer tasks | A failed batch retries 50 policies |
| Sub-orchestrations | Small histories, fan-in done in parallel | More instances to purge and trace |
| Groups | Protects the backend and the database | The whole job takes longer |
| Durable Task Scheduler | Speed, dashboard, automatic purge | A separate bill, and 1 MB data limits |

If the whole job is a nightly batch with no steps done by people, Azure Batch or a Spark job may be simpler than any orchestrator.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `partitionCount` to 16 and add workers?
>
> **Quick answer:** Partitions spread out *many* instances. One orchestration instance still lives on one partition. So its fan-in and replay stay on one VM. Also, you cannot change the partition count on an existing task hub: you would need a new one.

> 🔗 **Go deeper:** [Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern) · [Azure Functions](#azs-compute/h-azure-functions)

### Q27. Eternal monitor drowning in its own history

> **Scenario.** A never-ending monitoring orchestration checks a partner API every 30 seconds. After three months, each wake-up spends 20 s replaying history, and memory keeps rising. What did the design miss? How do you fix it without losing state?

> **The idea:** Every wake-up replays the whole history. An endless loop never stops adding to it. `ContinueAsNew` starts a fresh history and carries your state forward.

#### Architectural answer

**1. Root cause / core challenge**

The orchestrator is an endless `while` loop without `ContinueAsNew` (which starts again with an empty history). An orchestrator rebuilds its state on every wake-up by replaying its whole history. Microsoft's guidance on eternal (never-ending) orchestrations says it clearly: a loop without continue-as-new builds up history until it causes slowness and very high memory use.

Illustrative maths:

- Every 30 seconds is 2 polls a minute × 1,440 minutes = 2,880 loops a day. Over about 91 days that is about 262,000 loops.
- Each loop writes timer created and fired events, activity scheduled and completed events, and orchestrator start and end markers for two episodes. That is about 8 events. So the history is about 2 million events.
- Every wake-up loads all of it into memory, converts it back into objects, and runs the loop 262,000 times to reach the current line. The 20 s replay and the growing memory are the same problem.

The design also missed that the monitor's real state is very small: a position marker (cursor), a failure count and maybe the last ETag (version tag). None of it needs history.

To prove it:

- Chart the orchestrator run time in the `requests` table for the monitor function. It should rise steadily with each day.
- Compare worker memory just before and after each wake-up.
- Count the instance's rows in the History table (Azure Storage provider), or open its timeline in the Durable Task Scheduler dashboard.

**2. Production architectural fix**

1. **Do not patch the running code.** Adding `ContinueAsNew` to the existing orchestrator changes its replay path. That is the non-deterministic deployment trap in [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy). Release a new orchestrator name instead, `PartnerMonitorV2`.
2. **Get the state back, once.** If the cursor is only in local variables, read the last `TaskCompleted` result with the status API, using `showHistory=true&showHistoryOutput=true`. This is slow and costly on this instance, so run it once, at a quiet time. If the custom status already holds the cursor, read that instead.
3. **Switch over without polling twice.** Stop (terminate) the old instance. Then start V2 with a fixed, single instance ID such as `partner-monitor`, and pass it the saved state. Then purge the old instance: purge works only on Completed, Failed or Terminated instances. You miss one 30-second poll, and that is acceptable.
4. **The lasting pattern.** Each round polls once, waits, and calls `ContinueAsNew` with a small state record. The instance ID stays the same, a new execution ID is created, and the history starts empty.

```csharp
public record MonitorState(string? Cursor, int Failures);

[Function(nameof(PartnerMonitorV2))]
public static async Task PartnerMonitorV2([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var s = ctx.GetInput<MonitorState>() ?? new MonitorState(null, 0);
    var r = await ctx.CallActivityAsync<PollResult>(nameof(PollPartner), s.Cursor);
    var next = new MonitorState(r.Cursor ?? s.Cursor, r.Ok ? 0 : s.Failures + 1);
    if (next.Failures == 10) await ctx.CallActivityAsync(nameof(RaiseAlert), next);

    using var cts = new CancellationTokenSource();
    var timer = ctx.CreateTimer(ctx.CurrentUtcDateTime.AddSeconds(30), cts.Token);
    var stop  = ctx.WaitForExternalEvent<bool>("Stop");
    if (await Task.WhenAny(timer, stop) == stop) { cts.Cancel(); return; } // completes
    ctx.ContinueAsNew(next);   // history resets; C# keeps unprocessed events by default
}
```

5. **Keep the state outside the instance too.** Make `PollPartner` also upsert the cursor to a table row. If someone stops the instance by mistake, you restart from the row, not from history.
6. **Guardrails:**
   - Start the monitor safely: check the status of the fixed ID before you schedule it.
   - Alert when orchestrator episode p95 goes above 2 s.
   - Do not rely on caching. Extended sessions only ever worked on the .NET in-process worker, whose support ended on 10 November 2026. And caching reduces replay but cannot remove it.

**3. Key trade-offs**

- **`ContinueAsNew` on every loop** writes new input each time, a small extra cost. Calling it every *N* loops spreads that cost, but lets history grow *N* times larger. At 30 seconds, every loop is simplest.
- **Unfinished tasks are thrown away on continue-as-new.** A waiting timer, for example, is dropped. So call it only at the end of the loop, after all `await`s.
- **Automatic purge never removes this instance.** Durable Task Scheduler autopurge skips `ContinuedAsNew` instances because they are not finished. That is right for a monitor, but include it in the storage budget.
- **Ask if it should be an orchestration at all.** A timer trigger plus a table row is cheaper, but runs can overlap if a poll is slow. If the partner offers webhooks or Event Grid, being told (push) is much better than asking (polling).

#### Follow-up question and quick answer

> **Follow-up:** A `Stop` event arrives during the few milliseconds between `ContinueAsNew` and the next generation. Is it lost?
>
> **Quick answer:** In C# and Java, `ContinueAsNew` keeps unhandled external events by default. So `WaitForExternalEvent` in the next round receives it. In Python you must pass `save_events=True`, and JavaScript needs a `saveEvents` flag. Otherwise the event is silently lost.

> 🔗 **Go deeper:** [Singletons with Durable Functions](#sd-coordination/h-singletons-with-durable-functions) · [Module 1 answers](#sa-m01)

### Q28. Patient data in task hub history

> **Scenario.** A clinic scheduling workflow passes patient details as inputs to the orchestration. An auditor finds them in plain text in the stored history of every instance since launch. How do you remove the exposure, delete the old history and redesign the data you pass?

> **The idea:** Durable Functions saves every input and output so that it can replay. That data stays after the run finishes, until you purge it. So don't pass sensitive data through the workflow.

#### Architectural answer

**1. Root cause / core challenge**

Durable Functions saves every input and output of orchestrators, activities and entities. It also saves external event data, custom status, errors and Durable HTTP data. That is how replay works. This data is **not** deleted when an orchestration finishes. It stays until someone purges it.

With Azure Storage, patient details are in several places:

- the `Instances` table (input, output and custom status);
- the `History` table (the `ExecutionStarted` input and every `TaskCompleted` result);
- the `<hub>-largemessages` blob container, for any data over 45 KB (compressed, not encrypted);
- queue messages, for a short time.

The team probably thought "encrypted at rest" (encrypted on disk) meant protected. Microsoft's guidance says clearly that anyone with access to the storage account still reads the data unencrypted. That includes people with account keys, SAS tokens or Storage Table Data Reader, and anyone using Storage Explorer.

To find how big the problem is:

- Query the History table for a sample of instances.
- List data-plane role assignments, and check if shared-key access is on for the account.
- Check if `traceInputsAndOutputs` was ever `true`, because that copies full data into Application Insights.
- If table diagnostic logs were on, search them for reads by unexpected identities. The shape is `StorageTableLogs | where OperationName == "QueryEntities" | summarize count() by RequesterObjectId, AuthenticationType` (shape only, check the current docs). If logs were off, you cannot prove who read the data. Treat it as a possible data breach, and involve the data protection officer.

**2. Production architectural fix**

1. **Limit access within hours:**
   - Move the app to an identity-based connection; the extension supports this from v2.7.0. Give the managed identity Storage Blob, Queue and Table Data Contributor.
   - Set `allowSharedKeyAccess=false`, remove people's data-plane roles, add private endpoints, and send `StorageRead` and `StorageWrite` logs to Log Analytics.
2. **Stop new exposure.** The starter passes only an `appointmentId` that says nothing about the patient. Activities read patient details from the main record system using the managed identity. They return results that identify nobody, such as a slot ID or a status. Use the same rule for external events, custom status and error messages. Release this as a new orchestrator name, not an edit in place; see [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy).
3. **Purge the old data.** Purge works only on Completed, Failed or Terminated instances. A large purge causes heavy disk and network work on Azure Storage. So do it one creation day at a time, starting from go-live:

```csharp
// shape only — check the current docs. Cursor is your own small table row.
[Function("PurgeLegacyHistory")]
public static async Task Run([TimerTrigger("0 */10 * * * *")] TimerInfo t,
    [DurableClient] DurableTaskClient client, ILogger log)
{
    DateTime day = await Cursor.GetAsync();   // starts at go-live date
    var filter = new PurgeInstancesFilter(day, day.AddDays(1), new[] {
        OrchestrationRuntimeStatus.Completed, OrchestrationRuntimeStatus.Failed,
        OrchestrationRuntimeStatus.Terminated });
    PurgeResult r = await client.PurgeAllInstancesAsync(filter);
    log.LogInformation("Purged {N} created on {Day:d}", r.PurgedInstanceCount, day);
    await Cursor.SetAsync(day.AddDays(1));
}
```

4. **Handle instances still running.** Either let them finish on the old code and remove them in a last purge. Or stop them, start them again with reference inputs, then purge.
5. **Clean up what is left:**
   - Check that the `-largemessages` container is empty for purged instances. Check how long soft delete and versioning keep old copies.
   - Look for old task hubs left over from past `hubName` changes.
   - Check how long Application Insights keeps data, if payload tracing was ever on.
6. **Guardrails:**
   - Run a daily purge by age, for example finished instances older than 30 days.
   - Or move new work to Durable Task Scheduler. Its automatic purge is on by default with 30-day retention, and you can set it from 0 to 90 days. It applies only to finished instances.
   - Add an Azure Policy that denies shared-key access.
   - Add a code review rule: orchestration inputs are IDs, never full records.

**3. Key trade-offs**

- **Purging destroys evidence of the workflow.** Clinical audit may need it. If so, first write an audit record with personal details removed. Write it to a store where records can only be added.
- **Passing references adds a read in each activity.** That means more delay and a dependency on the main record system. But the read is inside activities, which can retry.
- **Encrypting data in the app with a custom serialiser is possible.** Microsoft recommends it only for short orchestrations. A long-running instance can live longer than the key that encrypted its history.
- **Customer-managed keys on the storage account** meet rules about who holds keys. But they do not stop people who have data-plane access from reading.

#### Follow-up question and quick answer

> **Follow-up:** Can we isolate the data by giving each clinic its own task hub in the same storage account?
>
> **Quick answer:** No. Microsoft says that task hubs in the same backend are not a security boundary. Anyone with access to the storage account or database can reach every hub. Real separation between clinics needs separate storage accounts, or separate Durable Task Scheduler instances.

> 🔗 **Go deeper:** [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) · [Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service)

### Q29. Durable Functions or Logic Apps for approvals

> **Scenario.** A purchase approval flow waits up to 30 days for people to approve. It makes 12 calls to external systems, and business analysts want to change the steps. Durable Functions or Logic Apps Standard? Which do you choose, and where does each one break first?

> **The idea:** Both tools can wait 30 days cheaply. The deciding point is who changes the steps: developers who write code, or analysts using a visual designer.

#### Architectural answer

**1. Root cause / core challenge**

Both tools can wait 30 days cheaply. The deciding point is who makes the changes.

- **Durable Functions** is written as code. Changing a step needs a developer, a build and a deployment. Each deployment must also work with every instance already running.
- **Logic Apps Standard** is built in a visual designer. It has more than 1,400 ready-made connectors. Its stateful workflows save the state of every action to storage.

The hidden problem is long running time combined with frequent change. Suppose the team deploys every week and approvals last up to 30 days. Then about 30 / 7 ≈ 4–5 versions of the process are running at the same time.

In Durable Functions, every version is code that you must keep compatible with replay. In Logic Apps, it is a deployment rule that you must enforce.

Compare each requirement:

| Requirement | Durable Functions | Logic Apps Standard |
|---|---|---|
| 30-day waits | Durable timer plus `WaitForExternalEvent`. .NET and Java timers can be as long as you like. JavaScript, Python and PowerShell allow at most 6 days, so you loop. | A stateful run can last 90 days by default. |
| 12 external calls | You write the sign-in, retry and throttling code for each one. | Ready-made or custom connectors. |
| Analysts edit steps | Not realistic. | In the visual designer, with the workflow JSON kept in Git. |
| Monitoring | Application Insights, plus the Durable Task Scheduler dashboard. | Run history in the portal, Azure Monitor Logs and Application Insights. |

**2. Production architectural fix**

Choose **Logic Apps Standard** to run the process, with guardrails. Call Functions only where code is clearly better.

1. **Build the approval as a stateful workflow.** Use an approval or webhook action for each approver. Add a parallel reminder branch with a delay, for example a reminder on day 7 and a move to a manager on day 14.
2. **Keep run history longer than the longest run.** In Standard, how long a run can last depends on the history retention setting in force when the run started. A run should never be longer than that. 30-day approvals plus escalations fit inside the 90-day default. If you raise it, set both values:

```bash
# shape only — check the current docs; values are illustrative
az logicapp config appsettings set -g rg-procurement -n la-procurement \
  --settings Workflows.RuntimeConfiguration.RetentionInDays=120
# Host setting Runtime.FlowMaintenanceJob.RetentionCooldownInterval
# controls how often old runs are swept (default 7 days).
```

3. **Control analyst changes.** Analysts edit a Logic App in the dev environment. Save the workflow JSON to Git and move it through a pipeline to test and production. Never edit production in the designer. For a breaking change, create a new workflow (`procurement-v2`). New requests start there while old runs finish. Before you rely on editing in place, check the current docs for how your version treats runs already in progress.
4. **Put heavy logic in code.** Complex scoring, large data changes or large fan-out run as Azure Functions that the workflow calls. Use a Durable sub-process only for steps that need thousands of parallel tasks.
5. **Protect the run history.** Turn on Secure Inputs and Secure Outputs on actions that carry supplier bank or personal data. Then the run history does not become the next audit problem (see Q28).
6. **Undoing changes across the 12 systems** is a saga problem (a chain of steps, each with an undo step). Keep it to "each step has a named undo action". Module 5 explains the pattern in detail.

**Where each one breaks first:**

- **Logic Apps Standard:**
  - Branches with many expressions become hard to read.
  - `Until` loops default to 60 rounds and a 1-hour timeout (maximum 5,000 rounds). This affects reminder loops.
  - Runs longer than the retention time disappear from history.
  - People edit production in the designer without control.
- **Durable Functions:**
  - Analysts cannot make changes.
  - Versioning long-running instances across weekly deployments (Q24).
  - Twelve integrations written by hand to look after.
  - Keeping sensitive data out of the task hub.

**3. Key trade-offs**

- **Operations.** Logic Apps Standard runs on a hosting plan, plus storage transactions for stateful runs. Durable runs on a Functions plan plus its backend. Waiting is not free in either, but both do almost nothing while waiting.
- **Testing.** Durable Functions are C# that you can unit test. Testing Logic Apps is getting better; a code-first C# SDK for Standard is in preview.
- **When I would choose Durable Functions:** developers own the steps, the flow is mostly logic rather than system connections, or it needs a very large fan-out.
- **Mixing both is normal.** Microsoft's comparison clearly supports calling functions from workflows and workflows from functions.

#### Follow-up question and quick answer

> **Follow-up:** Analysts want to insert a new approval tier while 400 requests are mid-approval. What happens?
>
> **Quick answer:** Treat it as a new workflow version. Send new requests to `procurement-v2` and let the 400 runs finish on v1. If those 400 also need the new level, cancel them and send them again on purpose, with an audit note. In Durable Functions this is orchestration versioning. Weekly deployments with 30-day instances make that painful.

> 🔗 **Go deeper:** [Q38. Asynchronous request-reply with Durable Functions](#dp-interview-senior/h-q38-how-do-you-implement-asynchronous-request-reply-with-durable-functions-and-what-are-the-edge-cases) · [Pattern: Saga](#dp-saga/h-pattern-saga)

### Q30. Sharding a hot seat-inventory entity

> **Scenario.** A concert ticket site keeps seat stock in Durable Entities (small stored objects). The entity for one very popular show gets 2,000 updates per second and becomes the slow point. Why does one entity handle its work one at a time? How do you split it without selling a seat twice?

> **The idea:** A **durable entity** handles one operation at a time. That single writer stops overselling, and it also limits speed. To go faster, split the seats between several entities.

#### Architectural answer

**1. Root cause / core challenge**

A durable entity is a tiny object that holds its own state (an actor). To stop conflicts, it runs operations **one after another**, on one thread, and it lives on one partition. This single writer is exactly what stops overselling. It is also exactly why one entity cannot scale.

Microsoft's Azure Storage performance target for one entity is about 64 operations per second, measured with extended sessions on a small VM. You need 2,000 updates/s. 2,000 / 64 ≈ 31×, so you are far over the limit.

Two other things make it worse:

- **State size.** A seat map for a whole show holds tens of thousands of seats. Every batch loads and rewrites all of it. On Azure Storage, anything over 45 KB is compressed into a blob. On Durable Task Scheduler, entity state is limited to 1 MB.
- **Batching.** Up to 5,000 operations per batch outside Consumption (50 on Consumption) helps speed, but each operation still waits its turn. Any database or network call inside an operation blocks every buyer in the queue.

To prove it:

- Watch the length of the one control queue (`<hub>-control-0N`) that owns the entity, while other partitions have nothing to do.
- Chart the time between sending a signal and processing the operation.
- Measure the entity state size per batch.

```mermaid
flowchart LR
  U["Buyers via<br/>waiting room"] --> R["Hold router function"]
  R --> V["Availability read model<br/>approximate, cached"]
  R --> E1["SeatBlock entity<br/>show42:block-01"]
  R --> E2["SeatBlock entity<br/>show42:block-02"]
  R --> E3["SeatBlock entity<br/>show42:block-100"]
  E1 --> O["Checkout orchestration<br/>payment in activities"]
  E2 --> O
  E3 --> O
```

**2. Production architectural fix**

1. **Right away.** Limit demand before it reaches the entity. Use admission control or a waiting room, and limit how many seats one user can hold.
2. **Shard by ownership, not by counter.** Sharding means splitting the data into parts. Each seat belongs to exactly one `SeatBlock` entity, keyed `{showId}:{blockId}`. Illustratively, 60,000 seats / 100 blocks = 600 seats per shard. And 2,000 / 100 = 20 operations/s per shard on average. Every seat still has one writer, so this design cannot oversell. There is no single "seats left" counter, because that would be a hot entity again.
3. **Check and change inside one operation.** `Hold` works only if every requested seat in that block is free. Then it marks them held, with an expiry time. Pass the time in instead of reading the clock, so you can test the operation.

```csharp
// shape only — check the current docs for TaskEntity<T> in the isolated worker
public class SeatBlock : TaskEntity<SeatBlockState>
{
    public HoldResult Hold(HoldRequest r)
    {
        if (r.SeatIds.Any(id => State.Seats[id].IsTaken(r.NowUtc)))
            return HoldResult.Rejected;              // router tries another block
        foreach (var id in r.SeatIds)
            State.Seats[id] = Seat.Held(r.HoldId, r.NowUtc.AddMinutes(8));
        return HoldResult.Accepted;
    }
    public void Release(string holdId) => State.ReleaseHold(holdId);
}
```

4. **For "best available" requests**, use a rough read copy refreshed every few seconds. The copy is only a hint. The entity makes the final decision. A rejection means "try the next block", never "sold".
5. **For groups that cross blocks**, use an orchestration that locks both block entities with `LockAsync` (a critical section). Critical sections cannot deadlock by design. But you cannot nest them or start sub-orchestrations inside them. Another option is to keep group bookings inside one block.
6. **Keep operations simple and free of outside calls.** No payment or database calls inside entity operations. Checkout runs in an orchestration with activities. It calls `Release` when a hold expires or a payment fails.
7. **Size it for the backend:**
   - On Azure Storage, entities are spread over at most 16 partitions. So entity work cannot use more than 16 workers. Load test it.
   - Durable Task Scheduler processed about 5× more work items in Microsoft's test, and it respects `maxConcurrentEntityFunctions`.
   - If you still miss the target, use one record per seat in Azure Cosmos DB with optimistic concurrency. This uses ETags: a change is rejected if someone else changed the record first. That suits inventory with many competing buyers better.

**3. Key trade-offs**

- **More shards mean less waiting, but more wrong guesses.** Best-available requests may jump between blocks. Premium blocks are also much busier, so split them into smaller parts.
- **The read copy is a little behind** (eventually consistent). It can show seats that are already held. That is fine for display and for choosing a block, never for a decision.
- **Locks across blocks block both blocks** while held, so keep them short.
- **Entities give a simple one-writer model.** A database gives more speed, but you must handle concurrent changes yourself.

#### Follow-up question and quick answer

> **Follow-up:** How do you show "seats remaining" to 200,000 browsers without touching the entities?
>
> **Quick answer:** A timer function reads the block states every few seconds through the entity client. It saves the totals in Redis or at the CDN (content delivery network). Browsers read only that cache. The number is approximate on purpose. Only the block entities decide whether a hold succeeds.

> 🔗 **Go deeper:** [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim)

### Q31. Two slots sharing one task hub

> **Scenario.** The staging and production slots of a Durable Functions app share one storage account and task hub name. Now production orchestrations stall at random, or finish with staging code. What happened? How do you separate task hubs for each slot and environment?

> **The idea:** A **task hub** is the set of storage queues and tables that one workflow app uses. Two slots using the same hub compete for the same messages. Give each slot and environment its own.

#### Architectural answer

**1. Root cause / core challenge**

A task hub is just a shared name start in storage: queues, the `Instances` and `History` tables, and lease blobs (lock files). To the runtime, two slots with the same `hubName` and connection are two apps on one hub.

Microsoft says apps that share a task hub compete for messages. The result is unpredictable, including stuck orchestrations. Each staging slot needs its own hub name.

The symptoms come from the **app lease** (a lock). Since extension 2.3.0, `useAppLease` is `true` by default. The first app to start takes an app-level lock on a blob. Only that app processes the hub's queues. The others wait until the lock expires.

- When **staging** holds the lock, it runs every production instance on staging code. Those instances finish with the wrong logic, or fail replay if the code is different (see [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)).
- Who holds the lock depends on restart order. Every deploy, restart or scale change can move it. Production stalls while it waits for the lock to expire. That is why it looks random.

How the names became the same: either `hubName` is written directly in `host.json`, which is identical in both slots. Or it comes from an app setting that nobody marked as a slot setting, so a swap moved it.

To prove it:

- Find the hub name in both slots: check `host.json` and `az functionapp config appsettings list --slot staging`.
- List the storage account. One set of `<hub>Instances`, `<hub>History` and `<hub>-control-0N` objects means there is one hub.
- In Application Insights, group orchestrator runs for production instance IDs by `cloud_RoleInstance`. If staging servers appear there, that is the proof.

```mermaid
flowchart LR
  subgraph acct["Storage Account"]
    H["Task hub ordershub<br/>queues, History, Instances"]
    L["App lease blob<br/>one holder at a time"]
  end
  P["Production slot<br/>release 41"] -->|"starts orders"| H
  S["Staging slot<br/>release 42"] -->|"wins the lease"| L
  H -->|"all work items"| S
```

**2. Production architectural fix**

1. **Contain it.** Stop the staging slot, so production can take the lock when it expires. Stop staging deployments.
2. **Rename staging, never production.** A new hub name creates a new, empty hub. The old data is not deleted. Renaming production would leave its running instances behind.
3. **Check the period of overlap.** Compare instances that staging servers completed with the business data. Handle failed ones with the steps in Q24.
4. **Make the hub name a setting, and tie it to the slot.** Use `"hubName": "%TaskHubName%"`. Names use only letters and numbers, start with a letter and are 3–45 characters. So use `ordersprod`, not `orders-prod`. Give each slot its own storage account through its own connection, so the slots share neither a name nor storage.

```jsonc
// host.json: identical in every slot
{ "version": "2.0",
  "extensions": { "durableTask": {
    "hubName": "%TaskHubName%",
    "storageProvider": { "connectionName": "DurableStorage" } } } }
```

```bicep
// shape only — identity-based connection setting names: check the current docs
resource sticky 'Microsoft.Web/sites/config@2024-11-01' = {
  parent: ordersFunc
  name: 'slotConfigNames'
  properties: { appSettingNames: [ 'TaskHubName'
    'DurableStorage__queueServiceUri', 'DurableStorage__tableServiceUri'
    'DurableStorage__blobServiceUri' ] }
}
```

5. **Choose one swap model on purpose:**
   - **The hub stays with the slot** (the sticky settings above). Production always processes the production hub. After a swap, new code replays old instances, so you must use orchestration versioning.
   - **The hub moves with the code.** This is Microsoft's status-check pattern. The Durable connection is *not* a slot setting, and each slot uses its own storage account. Old instances keep finishing on old code in the staging slot. But you must let that hub finish before the next deployment replaces the code. Microsoft suggests it for orchestrations shorter than 24 hours, with quiet periods.
6. **Separate environments as security boundaries.** Dev, test and production get separate storage accounts, or separate Durable Task Scheduler task hubs. Task hubs in one backend are not a security boundary ([Q28](#sa-m01/h-q28-patient-data-in-task-hub-history)). On Durable Task Scheduler, give the **Durable Task Worker** role for one task hub only to each slot identity. Slot identities do not swap, so a wrongly set staging slot fails safely with no access.
7. **Guardrails.** Fail the build if `hubName` is not a `%setting%`, or if `slotConfigNames` is missing the hub settings. Add a staging smoke test that checks its hub name is different from production's. Keep `useAppLease` on: it limited the damage to one slot at a time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hub stays with the slot | Easy to understand, no waiting periods | Every breaking change needs versioning |
| Hub moves with the code | Old instances finish on old code | Check the hub is empty before each deployment; not for 24/7 workflows |
| Storage account per slot | No shared names or keys | Extra accounts, role assignments and monitoring |
| Durable Task Scheduler per environment | Access control per task hub, dashboard | A separate resource and bill |

#### Follow-up question and quick answer

> **Follow-up:** Why not rely on the default task hub name, which comes from the app name?
>
> **Quick answer:** Microsoft's own guidance still says to give each staging slot a unique name that you set yourself. So the default does not promise that slots are separate. Names you set and tie to the slot can also be checked by the pipeline. And a blue-green move to a new app silently gets a new, empty hub. The old app's running instances are then left behind.

> 🔗 **Go deeper:** [Q4. Slot swap that pointed production at staging](#sa-m01/h-q4-slot-swap-that-pointed-production-at-staging) · [Q20. Keyless AzureWebJobsStorage across 60 apps](#sa-m01/h-q20-keyless-azurewebjobsstorage-across-60-apps)

## Virtual Machines and VM Scale Sets (Q32–Q42)

A **VM Scale Set** is a group of similar servers that you manage together. These cases cover networking, safe updates, capacity and access.

### Q32. Private subnet strands a new scale set

> **Scenario.** A manufacturer deploys a new VM Scale Set (a group of identical servers) into a VNet created in May 2026. It uses last year's template with no changes. The servers start, but extensions cannot download agents and OS activation fails. What is the root cause? Which explicit outbound (internet exit) option do you choose?

> **The idea:** Azure used to give VMs a hidden route to the internet, called **default outbound access**. Subnets in new VNets are now private by default. You must choose an outbound path yourself.

#### Architectural answer

**1. Root cause / core challenge**

**Default outbound access** was a hidden public IP, owned by Microsoft, that VMs used when nobody set up outbound traffic. In the networking API version released after 31 March 2026, subnets in **new** VNets have `defaultOutboundAccess=false` by default. That makes them private. The portal already worked this way. Existing VNets have not changed.

The point about "unchanged template": deployments that use an older API version keep the old, hidden behaviour. So find which of two ways removed the internet access:

- **The subnet really is private.** The VNet was created in a way that uses the new API. Examples: the portal, a CLI or PowerShell command, or a shared module with a newer API version.
- **The scale set uses Flexible orchestration** (the newer scale set mode). Flexible instances never get default outbound access, whatever the subnet says. Since November 2023, CLI and PowerShell create Flexible scale sets when you give no mode.

Either way, the instances cannot reach public addresses:

- Windows activation calls `azkms.core.windows.net:1688` and fails with 0xC004F074 ("No Key Management Service (KMS) could be contacted").
- Extensions that download agents or packages from vendor or Linux distribution servers time out.
- VMs in a private subnet can still reach Azure Storage in the same region. So only some things fail, which is confusing.

To prove it:

- `az network vnet subnet show --query defaultOutboundAccess` returns `false`.
- `az vmss show --query orchestrationMode` shows the mode.
- On an instance, `Test-NetConnection azkms.core.windows.net -Port 1688` fails. A Network Watcher connection test to a package server fails too.

**2. Production architectural fix**

1. **Do not "fix" it by turning default outbound back on.** You are allowed to make the subnet non-private again. But that IP can change without notice, it is different for each scale set instance, and Flexible instances would not get it anyway.
2. **Choose an outbound method. My default for these servers is NAT Gateway StandardV2 on the scale set subnet.** NAT Gateway gives a whole subnet one managed way out to the internet.
   - It is set on the subnet, so every new instance gets it with no settings per VM.
   - It gives outbound access at once, with no route table.
   - It works across zones (zone-redundant).
   - It gives you fixed IPs that you own. Suppliers and licence servers can allow them.

| Option | Choose it when |
|---|---|
| NAT Gateway StandardV2 | The default for groups of VMs |
| Hub firewall through a UDR (custom route) to 0.0.0.0/0 | Policy requires filtering by domain name or traffic inspection. This is common when connected to a factory network. The UDR takes priority over NAT, so put NAT on the firewall subnet instead |
| Load balancer outbound rules | A public Standard load balancer is already in front of the servers. You then manage the SNAT ports per instance |
| A public IP on each instance | Almost never: every instance is then open to attacks from outside |

Microsoft Learn documents the order of priority as: UDR to an appliance or gateway, then NAT gateway, then instance public IP, then load balancer outbound rules.

3. **Run the failed steps again.** Apply the extensions again (`az vmss update-instances`, or reimage, which rebuilds the VM from the image). Activation retries by itself.
4. **Need less from the internet.** Put agents into an Azure Compute Gallery image (your stored server image), so startup downloads nothing. This also makes scaling out faster. Keep private copies of packages, and use private endpoints for Azure services.
5. **Fix the template, not only the subnet.** State `defaultOutboundAccess: false` and the NAT link clearly. Choose API versions on purpose:

```bicep
// shape only — check the current docs for StandardV2 API versions
resource pip 'Microsoft.Network/publicIPAddresses@2025-07-01' = {
  name: 'pip-vmss-egress'
  location: location
  sku: { name: 'StandardV2' }
  properties: { publicIPAllocationMethod: 'Static' }
}
resource nat 'Microsoft.Network/natGateways@2025-07-01' = {
  name: 'nat-vmss'
  location: location
  sku: { name: 'StandardV2' }
  properties: { publicIpAddresses: [ { id: pip.id } ] }
}
// subnet properties: defaultOutboundAccess: false, natGateway: { id: nat.id }
```

6. **Guardrail.** Add a build check such as PSRule's `Azure.VNET.PrivateSubnet`. Add an Azure Policy that reports subnets with VMs but no NAT gateway or firewall route. Check the current built-in policy list before you write your own.

SNAT design and port calculations are in [Module 3](#sa-index-1/h-outbound-connectivity-nat-gateway-and-snat-exhaustion).

**3. Key trade-offs**

- **StandardV2 needs StandardV2 public IPs.** You cannot upgrade in place from Standard. A few regions do not offer it (for example Canada East and West India). There, use a zonal Standard NAT gateway.
- **New outbound IPs** mean every supplier allow-list must be updated before go-live.
- **A hub firewall** adds a charge per GB and one extra network step, but gives you domain name rules and logs.
- **Ready-made images** need an image pipeline. It is worth it for fast scale-out that does not need the internet.

#### Follow-up question and quick answer

> **Follow-up:** The template pins an old API version, so the subnet isn't private. Why do Flexible instances still have no egress?
>
> **Quick answer:** Flexible orchestration is secure by default. Its instances never get a default outbound IP, so they need an explicit method whatever the subnet setting says. Uniform (the older mode) instances in the same subnet would have worked. That is why the template "worked last year".

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration)

### Q33. Inventory 300 VMs on default outbound

> **Scenario.** A shop chain has 300 old VMs in older VNets that still use default outbound access. An auditor wants proof of which ones can reach the internet. They also want explicit internet exits set up before any new subnet is added. How do you list the VMs and switch them without breaking patching?

> **The idea:** Default outbound access is a behaviour, not a resource, so no portal list shows it. To prove what can reach the internet, you need evidence, not one setting.

#### Architectural answer

**1. Root cause / core challenge**

Default outbound access is a **behaviour, not a resource**. So there is nothing to list in the portal. The 2026 change made only *new* VNets private by default. Existing VNets still give out default outbound IPs, even to new VMs, until someone makes the subnet private.

"Can reach the internet" needs three separate kinds of proof, and the auditor needs all three:

1. **Settings:** the VM has no chosen outbound method (NAT gateway, firewall route, public IP or load balancer outbound), and it is in a non-private subnet.
2. **Actual path:** the network card's (NIC) effective route for 0.0.0.0/0 is `Internet`, and the effective NSG (network rules) still allows outbound.
3. **Real traffic:** the VM really connected to public IPs.

There is a trap in the first kind. A NIC can have a default outbound IP (`defaultOutboundConnectivityEnabled=true`) while its traffic really leaves through a NAT gateway or firewall. Microsoft Learn says that IP is not used unless the chosen method is removed. So the flag alone reports too many VMs.

Patching (installing updates) is the hidden dependency. Windows Update, KMS activation and Linux package servers all use default outbound today. Learn also warns that once a subnet is private, UDRs with next hop `Internet` stop working. Old hub-and-spoke designs often use exactly these routes to skip the firewall for KMS or service tags.

**2. Production architectural fix**

1. **Build the list in one evening:**
   - Azure Advisor, under Operational Excellence, has two recommendations: "Add explicit outbound method to disable default outbound", one for VMs and one for scale sets. Each lists the affected NICs.
   - Check again with Azure Resource Graph (a search over all your resources). A Microsoft community query finds default outbound by checking that there is no NAT, firewall route, public IP or load balancer outbound. It also flags Basic load balancers. Add the NIC flag:

```kusto
// shape only — check the current property path in Resource Graph
resources
| where type =~ 'microsoft.network/networkinterfaces'
| where tobool(properties.defaultOutboundConnectivityEnabled) == true
| extend vmId = tostring(properties.virtualMachine.id),
         subnetId = tostring(properties.ipConfigurations[0].properties.subnet.id)
| summarize vms = count() by subnetId
| order by vms desc
```

2. **Collect proof of real traffic.** Turn on VNet flow logs (records of network connections) with traffic analytics for two to four weeks. You can no longer create NSG flow logs, and they are retired on 30 September 2027. The result shows, per VM, which public addresses it really uses: update servers, KMS, suppliers. Give the auditor a table: each VM, its flag, its chosen method and the public traffic seen.
3. **Find partners that depend on your source IP.** Any supplier that allows today's outbound IP needs the new NAT IPs *before* the switch. Default outbound IPs can change without notice, so a hidden allow-list is already a risk.
4. **Switch one subnet at a time, because NAT is set per subnet.** First try about 10% (30 VMs) in one subnet. This order keeps patching working:
   - Attach NAT Gateway StandardV2. Or attach a UDR to the hub firewall, with rules for Windows Update, `azkms.core.windows.net:1688` and your Linux package servers. NAT takes all new connections at once, with no route change.
   - Test: an on-demand Azure Update Manager assessment, `slmgr /ato`, and `apt-get update` or `dnf check-update`. Replace any `Internet` next-hop UDRs.
   - Then set `defaultOutboundAccess=false`. Running VMs do not change.
   - Clear each VM's flag at its next maintenance time. Only a stop and deallocate (release the server) removes the default IP, so plan it together with patching.
   - If you do the steps in the wrong order, for example private and deallocate before NAT, the next patch run fails.
5. **Check every new subnet.** Templates state `defaultOutboundAccess: false` plus an outbound method. A build check (`Azure.VNET.PrivateSubnet`) and an Azure Policy audit support this. A weekly Resource Graph export feeds the auditor's dashboard until it shows zero.

The design of SNAT, and the cost of firewall against NAT, are in [Module 3](#sa-index-1/h-outbound-connectivity-nat-gateway-and-snat-exhaustion).

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Flow logs for 2–4 weeks | Charge per GB collected, plus traffic analytics | Use 1 week for subnets with no partner traffic |
| NAT per subnet | One NAT gateway and IPs per VNet | Central inspection is required: use the hub firewall |
| Deallocate at patch time | One restart per VM | Never for a single VM that runs 24/7; plan a failover (backup server) first |
| Firewall rules for update servers | Keep rules up to date as addresses change | Use service tags or domain name (FQDN) tags where they exist |

#### Follow-up question and quick answer

> **Follow-up:** Advisor still flags a VM whose subnet already has a NAT gateway. Is the auditor right that it uses default outbound?
>
> **Quick answer:** Not always. Microsoft Learn says a default outbound IP can stay assigned in a non-private subnet, even with NAT or a firewall route. But it is not used for outbound traffic while that chosen method exists. Show flow logs that leave through the NAT IP. Then make the subnet private and deallocate the VM to clear the flag for good.

> 🔗 **Go deeper:** [Q33. How does outbound internet access work in Azure, what is SNAT port exhaustion, and why use NAT Gateway?](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control)

### Q34. Health signal that lets a bad image roll

> **Scenario.** A payment service's VM Scale Set rolls out a new image with rolling upgrades. The load balancer health checks pass, but 30% of payments fail. Servers report healthy before the app has finished warming up. How do you fix the health check and upgrade policy so a bad image stops itself?

> **The idea:** A rolling upgrade has one brake: the health of each new server. If "healthy" only means the port is open, a broken image passes. The check must prove the app can do its job.

#### Architectural answer

**1. Root cause / core challenge**

A rolling upgrade (updating servers a few at a time) has only one brake: **health of each instance**. Suppose "healthy" only means that the process is listening on its port. Then every group passes. The load balancer sends payments to servers that are not ready:

- keys not loaded;
- HSM (hardware security module) or tokeniser sessions not open;
- connection pools not warm;
- busy code not yet compiled.

The health test (probe) only checked that the app was running. The business needed to know it was ready.

The default policy makes it worse. Groups of 20%, unhealthy limits of 20% and a 2-second pause between groups mean there is no time to watch each group.

Illustrative maths: with 20 instances in groups of 4, the second group is upgraded while the first is still cold. 6 cold instances out of 20, behind a load balancer that spreads traffic evenly, is 6 / 20 = 30% of new transactions.

A *bad* image fails in the same way and never triggers `maxUnhealthyUpgradedInstancePercent`, because it also looks "healthy".

To prove it:

- `az vmss rolling-upgrade get-latest` shows every instance succeeded.
- Chart the failure rate per `cloud_RoleInstance` against minutes since the instance started. Failures group in the first minutes.
- The load balancer's health status for each backend IP was "up" during those minutes.

**2. Production architectural fix**

1. **Stop and roll back.** Run `az vmss rolling-upgrade cancel`. Point the scale set model (its settings) back at the last good Azure Compute Gallery image version. Always name a version, never `latest`. Then start a new rolling upgrade.
2. **Build a real readiness address, `/health/ready`:**
   - While warming up, return 503.
   - When warm, and after a test transaction succeeds, return 200 with `{"ApplicationHealthState": "Healthy"}`.
   - Return `Unhealthy` only for faults on that one instance.
3. **Use the Application Health extension with Rich Health States** (type handler version 2.0). Flexible scale sets need this extension for rolling upgrades. Uniform sets can use it instead of the load balancer probe. A scale set uses only one health source. So remove the load balancer probe as the *scale set's* source.

   Rich states add **Initializing** (still starting). It ends only after `numberOfProbes` Healthy or Unhealthy results in a row, or when `gracePeriod` (maximum 14,400 s) ends, which gives Unknown. A rolling upgrade waits while an instance is Initializing, and treats Unknown as Unhealthy. So the 503s keep the instance in Initializing. A bad image that never warms up ends as Unknown and counts against the upgrade.
4. **Point the load balancer's HTTP probe at the same path.** Then traffic routing and upgrade checks agree.
5. **Make the rolling policy stricter:**
   - Groups of 10%, which is 2 of 20.
   - `maxUnhealthyUpgradedInstancePercent` of 5%: 20 × 5% = 1. So two bad instances in the first group cancel the upgrade.
   - A 5-minute pause to catch slow failures.
   - `prioritizeUnhealthyInstances` and `maxSurge` (extra new instances first), so new ones must be healthy before old ones are removed.
   - On Uniform, `rollbackFailedInstancesOnPolicyBreach`.
6. **Turn on automatic instance repairs** (replace unhealthy VMs) with a grace period longer than warm-up (10–90 minutes). Repairs change at most 5% of instances at once, or one at a time below 20 instances.

```bash
cat > health.json <<'EOF'
{ "protocol": "https", "requestPath": "/health/ready",
  "intervalInSeconds": 5, "numberOfProbes": 3, "gracePeriod": 600 }
EOF
az vmss extension set -g rg-pay --vmss-name vmss-gw --name ApplicationHealthLinux \
  --publisher Microsoft.ManagedServices --version 2.0 --settings health.json
az vmss update -g rg-pay -n vmss-gw --set upgradePolicy.mode=Rolling \
  --max-batch-instance-percent 10 --max-unhealthy-instance-percent 20 \
  --max-unhealthy-upgraded-instance-percent 5 --pause-time-between-batches PT5M \
  --prioritize-unhealthy-instances true --max-surge true
az vmss update -g rg-pay -n vmss-gw --enable-automatic-repairs true \
  --automatic-repairs-grace-period 30
```

```mermaid
stateDiagram-v2
  [*] --> Initializing: extension starts, app returns 503
  Initializing --> Healthy: 3 consecutive Healthy bodies
  Initializing --> Unhealthy: 3 consecutive Unhealthy bodies
  Initializing --> Unknown: grace period expires
  Healthy --> Unknown: non-2xx or timeout
  Unknown --> Healthy: Healthy reported again
  Unknown --> Unhealthy: Unhealthy reported
```

**3. Key trade-offs**

- **Slower rollouts.** 10 groups × (about 3 minutes warm-up + a 5-minute pause) ≈ 80 minutes for 20 instances.
- **`maxSurge`** costs extra instances during the rollout, and needs quota for them.
- **A long `gracePeriod`** delays finding a broken image. Set it to about twice the p99 warm-up time, not the maximum.
- **Repairs create new VMs from the current model.** The model may have the bad image. Then repairs create bad VMs again and again, until the platform sets repairs to `Suspended`. Alert on that state, and fix the model first.

#### Follow-up question and quick answer

> **Follow-up:** Your readiness check calls the HSM, and the HSM has a 10-minute outage. What happens to the fleet?
>
> **Quick answer:** Every instance becomes Unhealthy. The load balancer removes them all, and repairs start replacing healthy VMs. A small dependency problem has become a full outage. So the readiness and repair signal must only check the instance itself (warm, configured, able to serve). Report the health of shared dependencies to alerts and circuit breakers, not to the health extension.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) · [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster)

### Q35. Autoscale blind to a request queue

> **Scenario.** A news site's VM Scale Set autoscales on average CPU. During a breaking news spike, requests wait 12 s in a queue, but CPU stays at 40%. Why did autoscale never start? Which measurement should drive it, and how do you feed it into the autoscale rules?

> **The idea:** CPU shows how busy the processor is. Requests that wait while CPU is low are blocked on something else. Scale on a measure that follows the waiting.

#### Architectural answer

**1. Root cause / core challenge**

CPU measures how busy the processor is. But the site fails because it is **full in another way**. Requests that wait 12 s at 40% CPU are blocked, not computing. Usual causes:

- no free threads, because threads wait on slow calls to the CMS (content system) or database;
- a used-up connection pool;
- limits on outbound connections;
- the web server's own queue limits.

None of these uses CPU. So a CPU rule does nothing while the queue grows. When threads run out, CPU can even *go down*.

Three things make it worse:

- **Averaging.** `Percentage CPU` is averaged across instances, over a `timeWindow` of at least 5 minutes. A few very busy servers disappear in the average.
- **The reaction time.** The autoscale job runs every 30–60 seconds. Then new VMs still need to boot, run extensions and warm up. Breaking news grows in seconds.
- **Predictive autoscale does not help.** It predicts only `Percentage CPU` (Average), only for repeating patterns with at least 7 days of history. And it only scales out.

To prove it:

- Read the autoscale run history: no rule fired.
- Application Gateway timing metrics: `BackendFirstByteResponseTime` goes up while `BackendConnectTime` stays flat. So the delay is in the application, not the network.
- Per instance, compare `requests | summarize p95=percentile(duration,95), n=count() by bin(timestamp,1m), cloud_RoleInstance` with server CPU. Then a `dotnet-counters` reading of the thread pool queue confirms that threads ran out ([Module 9](#sa-index-2/h-thread-pool-starvation-sync-over-async-and-deadlocks)).

**2. Production architectural fix**

1. **Quick relief.** Raise the minimum instance count by hand. Even more important, cache article pages at the edge for 30–60 s. Breaking news is a few pages read millions of times ([Module 4](#sa-index-1/h-azure-front-door-global-routing-caching-and-private-link-origins)).
2. **Fix the blockage that CPU does not show.** Make the CMS calls async, and limit how many database calls run at once. Otherwise new instances just add more blocked threads and more database pressure.
3. **Scale out on a per-instance load or queue signal.** Autoscale can use a metric from another resource. Options, best first:
   - **Application Gateway `AvgRequestCountPerHealthyHost`** (average requests per healthy server). It is already per server, and the rule can filter on its `BackendSettingsPool` dimension.
   - **An Application Insights metric**, such as requests in progress per instance. Autoscale supports only the `Standard` and `Azure.ApplicationInsights` namespaces. Use `dividePerInstance` for Sum or Count metrics.
   - **Guest counters** (measured inside the VM), such as the web server's queue length. Check in the current docs whether Azure Monitor Agent guest metrics can be chosen for scale set autoscale.
4. **Set the numbers from a load test.** Say one instance handles 1,200 requests a minute with p95 under 500 ms. Scale out at 900, about 75%. Keep CPU as a second scale-out rule. Any one rule that fires scales out to the highest capacity, but scale-in needs *all* rules. Flapping works as described in [Q2](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale).
5. **Scale out in big steps.** You need to go from 10 to 34 instances (30,000 / 900). At +1 per 5-minute cooldown, that takes 24 × 5 = 120 minutes. At +50% it is 10 → 15 → 23 → 35: three steps in about 15 minutes.

```json
{ "metricTrigger": {
    "metricName": "AvgRequestCountPerHealthyHost",
    "metricResourceUri": "<application gateway resource ID>",
    "dimensions": [ { "DimensionName": "BackendSettingsPool",
                      "Operator": "Equals", "Values": [ "<pool and settings>" ] } ],
    "timeGrain": "PT1M", "statistic": "Average",
    "timeWindow": "PT5M", "timeAggregation": "Average",
    "operator": "GreaterThan", "threshold": 900 },
  "scaleAction": { "direction": "Increase", "type": "PercentChangeCount",
                   "value": "50", "cooldown": "PT5M" } }
```

The code piece above is shape only: check the current docs for the dimension value format.

6. **Make new servers ready faster:**
   - Standby pools keep VMs prepared in advance, stopped (deallocated) or hibernated. Microsoft suggests this together with autoscale. They need Flexible orchestration and a fault domain count of 1.
   - Put agents into the image.
   - Use predictive autoscale in forecast-only mode for the daily travel-time peak, starting servers 5–60 minutes early.
7. **Guardrail.** Alert when p95 is worse than the SLO (target) while the scale set is below its maximum. That means autoscale cannot see the problem again.

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Edge caching of articles | Old pages until the TTL ends | Live blogs: clear the cache when you publish, or use a shorter TTL |
| Request-count signal | Must be measured again when the code changes | The app really is limited by CPU: keep CPU as the main signal |
| +50% steps | Extra cost on false alarms | Smooth traffic: use smaller steps |
| Standby pool | Disks and IPs billed while idle | You always know about peaks early: use a scheduled profile |

#### Follow-up question and quick answer

> **Follow-up:** Even with the right signal, VMs take minutes and the spike peaks in 90 seconds. What carries those 90 seconds?
>
> **Quick answer:** Spare capacity and the edge cache, not autoscale. A minimum sized for a "normal big story", plus edge caching, takes the first wave. Load shedding (refusing some requests) stops a queue from forming: return a small page or a 503 with `Retry-After` when requests in progress pass a limit. Autoscale then catches up for the rest of the event.

> 🔗 **Go deeper:** [Autoscaling modes](#sd-scaling/h-autoscaling-modes) · [CDNs and the edge: bringing the far end closer](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)

### Q36. Flexible or Uniform for new scale sets

> **Scenario.** In 2026, a platform team creating new scale sets wants Uniform mode, because its old Terraform modules use it. Flexible or Uniform? Which do you choose? How does it affect spreading across zones, mixing Spot (cheap spare servers) with regular VMs, and managing single servers?

> **The idea:** You choose the orchestration mode when you create a scale set, and you can't change it later. So ask which mode you can live with for good.

#### Architectural answer

**1. Root cause / core challenge**

The real question is not "which mode do we like?". It is "which mode can we never change?". You set the orchestration mode when you create the scale set.

You cannot change it later, and there is no automatic tool to turn a Uniform set into a Flexible one. Choosing Uniform today because a module is old locks every new system into the mode that Microsoft no longer recommends.

Microsoft Learn names Flexible as the recommended mode for new scale sets. The Azure CLI and PowerShell now create Flexible by default.

The hidden link is the type of server:

- Flexible instances are normal `Microsoft.Compute/virtualMachines` resources.
- Uniform instances are child VMs of the scale set. The normal VM APIs, per-VM tags and access roles, Azure Backup and Azure Site Recovery do not see them.

Most of the feeling that "Uniform is simpler" comes from the old Terraform resource, not from the platform. `azurerm_linux_virtual_machine_scale_set` creates Uniform. Flexible needs `azurerm_orchestrated_virtual_machine_scale_set` (shape only — check the current provider docs).

To find what you have today: run an Azure Resource Graph query on `Microsoft.Compute/virtualMachineScaleSets` and show `properties.orchestrationMode`. Then list which sets need Backup, Spot or actions on single VMs.

**2. Production architectural fix**

1. **Use Flexible by default for every new general scale set.** Keep a short, written list of exceptions for Uniform. These are Service Fabric node types and node pools managed by AKS (AKS owns those). Also InfiniBand HPC (high-performance computing) that needs a single placement group.
2. **Rewrite the module once, not once per team.** The Microsoft Learn migration checklist lists the changes:
   - Remove the load balancer NAT pool (use NAT rules per instance) and the overprovisioning setting.
   - Set `platformFaultDomainCount` (1 for maximum spreading) and `singlePlacementGroup = false`.
   - Use a user-assigned managed identity (Flexible does not accept system-assigned).
   - Replace the load balancer health probe with the Application Health extension. Flexible needs it for rolling upgrades and automatic instance repairs.
   - Set up outbound access yourself (NAT Gateway on the subnet). Flexible instances created by autoscale get no default outbound access.
3. **Spreading across zones.** Both modes spread across 1, 2 or 3 zones. Flexible also lets you place one VM in a chosen zone and fault domain (hardware group). It keeps fault domain guarantees up to 1,000 instances. For stateless servers, use zones 1–3 with maximum spreading and best-effort zone balance.
4. **Spot with regular VMs.** Spot VMs are cheap spare capacity that Azure can take back. Only Flexible can mix them with regular VMs. Spot Priority Mix keeps `baseRegularPriorityCount` regular VMs and splits the rest by `regularPriorityPercentageAboveBase`. Instance mix (up to five VM sizes in one set) is also only in Flexible. A Uniform set is all Spot or all regular.
5. **Single instances.** In Flexible you can start, stop, back up, tag, protect, attach or detach single VMs with the normal VM APIs. You can also keep or delete a VM's network card and disks.
6. **Guardrail.** Add a policy (or a Terraform module test) that rejects `orchestrationMode = Uniform` unless the set has an approved exception tag.

```bash
# Flexible, zone-spanning, 6 regular VMs then 50/50 regular/Spot above that
az vmss create -g rg-saas-prod -n vmss-api-flex \
  --orchestration-mode Flexible --zones 1 2 3 \
  --platform-fault-domain-count 1 --single-placement-group false \
  --image "$GALLERY_IMAGE_ID" --vm-sku Standard_D4as_v5 \
  --instance-count 6 --priority Spot --eviction-policy Deallocate \
  --regular-priority-count 6 --regular-priority-percentage 50
```

**3. Key trade-offs**

| Topic | Flexible | Uniform |
|---|---|---|
| Spot plus regular, several sizes | Yes | No |
| Backup, Site Recovery, per-VM access roles and tags | Yes | No |
| Automatic OS upgrades from new images | Preview | Generally available |
| Default outbound access | None, so you must design outbound traffic | Yes |
| Service Fabric, AKS node pools | No | Yes |

- **Cost of the change:** rewriting one module, and some learning for operators (Resource Graph instead of the scale set VM APIs).
- **Choose Uniform** only for the exception list above. Or if a set depends on the generally available (GA) automatic OS image upgrades and cannot wait for the Flexible preview to become GA.

#### Follow-up question and quick answer

> **Follow-up:** The AKS team says its node pools are Uniform scale sets. Doesn't that contradict your rule?
>
> **Quick answer:** No. AKS creates and owns those Uniform sets, and you never write them in Terraform. The Flexible default is for scale sets that your teams build and run themselves, where Backup, Spot mixing and control of single VMs matter.

> 🔗 **Go deeper:** [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration) · [Virtual Machines and Virtual Machine Scale Sets](#azs-compute/h-virtual-machines-and-virtual-machine-scale-sets)

### Q37. Zonal allocation failure blocks a scale-out

> **Scenario.** A travel booking system's VM Scale Set runs in several zones. During high demand in the region, it cannot grow from 30 to 60 servers. One zone cannot give servers, while two zones have room. How do you get capacity now? How do you design so it cannot happen again?

> **The idea:** A balanced scale set asks each **zone** (a separate group of data centres) for its share of one VM size. If one zone runs out of that size, the whole scale-out can fail.

#### Architectural answer

**1. Root cause / core challenge**

The scale set never asked for "60 VMs in the region". It asked for 10 more of one exact size in *each* zone (a separate group of data centres). 30 is 10/10/10, and a balanced 60 is 20/20/20.

One zone has no more of that size. So every request there fails with `ZonalAllocationFailed`. Or it fails with `OverconstrainedZonalAllocationRequest` if extra requirements make the choice smaller. Examples are Accelerated Networking, Ultra Disk, Premium SSD v2 or a proximity placement group.

Quota is not capacity. Quota is permission. Capacity is the real hardware in that zone.

Zone balance then decides how bad it gets. A scale set is balanced when every zone is within ±1 VM.

- With **strict** balancing (`zoneBalance = true`), any scale-out that would leave the set unbalanced is blocked. So the 20 VMs that the other two zones could run are refused too.
- With **best-effort** balancing, Microsoft Learn allows a temporary imbalance when one zone is unavailable. Do not assume that a shortage of capacity counts as "unavailable"; check what really happened.

How to prove it:

- In the activity log, filter for failed `Microsoft.Compute` writes on the scale set. Read the error codes per zone.
- Count instances per zone with Resource Graph (`properties.zones` or the VM's `zones` field).
- Read `zoneBalance` and the SKU from the scale set model. For Uniform, also read `singlePlacementGroup`. A single placement group limits allocation to one hardware cluster.

**2. Production architectural fix**

*Get capacity now (minutes):*

1. **Add an extra scale set in the two healthy zones.** Use the same image and the same load balancer backend pool. Limit it to the two zones with room, and scale it to 20. That gives 50 at once. The main set can catch up later.
2. **Try a similar size in the zone without capacity.** The error often suggests other sizes. Pick one with the same storage interface, generation and security profile (for example, the AMD and Intel versions of the same v5 size). Add it through the extra set.
3. **Drop work that can wait.** Serve cached fare search at the edge and queue confirmation emails. Then the 50 instances can handle bookings.

*Stop it happening again:*

4. **Reserve the minimum with On-demand Capacity Reservations** (Azure holds the hardware for you). Create a capacity reservation group with zones 1–3, and one reservation of the size in each zone. Reserve what you cannot lose, say 15 per zone (45 in all).
   - You pay the pay-as-you-go rate whether you use it or not.
   - Reserved Instances and savings plans (discounts for a commitment) apply to it.
   - It comes with a capacity SLA (guarantee).
   - VMs above the reserved number "overallocate" the group, which has no SLA.
5. **Put burst capacity on a second scale set with instance mix** (several VM sizes). Instance mix (Flexible only) takes up to five sizes with `allocationStrategy = capacityOptimized`. The sizes must share CPU architecture, storage interface, local disk layout and security profile. Instance mix does not support capacity reservations. That is why the reserved core and the flexible burst are in two scale sets.
6. **Keep zones balanced after the peak.** Use best-effort balancing for these stateless servers, and turn on Automatic Zone Balance. It moves one VM at a time, and creates the new VM before it deletes the old one. So keep room for one VM in quota and autoscale limits.
7. **Guardrails.** Alert on failed scale actions in the activity log. Scale up in advance with a scheduled autoscale profile before known peaks. Review the reservation size every quarter.

```mermaid
flowchart LR
  lb["Load Balancer"] --> core["Core scale set<br/>15 per zone"]
  lb --> burst["Burst scale set<br/>instance mix, 4 sizes"]
  crg["Capacity reservation group<br/>zones 1, 2, 3"] --> core
  burst --> z["Any zone with capacity<br/>capacityOptimized"]
  core --> zz["Zones 1, 2, 3<br/>SLA-backed"]
```

**3. Key trade-offs**

- **Reserving 45 while you run 30 at quiet times** means paying for 15 unused VMs (15 × the VM rate). A reservation or savings plan can cover that cost. Reserve the minimum you must have, not the peak.
- **Instance mix** gets capacity more often, but performance is mixed. Keep the sizes close in vCPU and memory. The load balancer spreads traffic evenly, so the small ones fill up first.
- **Strict zone balance** protects against losing a zone, but a shortage in one zone stops all scale-out. Use it only where an uneven spread is worse than missing capacity.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the set regional (non-zonal), so Azure can put VMs wherever there is room?
>
> **Quick answer:** It does give more places to find capacity. But you lose the promise that VMs are spread across zones. One zone failure could take most or all instances, and you get the lower non-zonal SLA. For a booking engine, reserve the minimum per zone and let the burst capacity be flexible instead.

> 🔗 **Go deeper:** [Availability zones vs regions](#services-scale/h-availability-zones-vs-regions) · [Availability zones vs availability sets](#az-interview-tier2/h-q30-availability-zones-vs-availability-sets-what-does-each-protect-against)

### Q38. Bake-off and rollout from v5 to v7

> **Scenario.** A platform team wants to move 800 v5 D-series VMs to the v7 families. The options are AMD Turin `Dasv7` and Intel Xeon 6 `Dsv7`. They expect 20% lower cost per transaction. How do you compare them fairly, what can break in images and disks, and how do you roll it out?

> **The idea:** "20% cheaper" is a guess until you test cost per transaction at your performance target. Moving to v7 also changes boot and disk details, so it isn't a simple resize.

#### Architectural answer

**1. Root cause / core challenge**

Two things are hidden in this request.

First, "20% cheaper" is a guess that must be tested. It is about *cost per transaction while meeting the SLO* (the performance target). It is not about the hourly price or a benchmark score.

Second, v5 to v7 is not a simple resize. Microsoft Learn's v6/v7 upgrade guide lists what changes underneath:

- **Boot:** v6 and v7 are Generation 2 (UEFI, the newer boot method). Trusted Launch (protected boot) is the default for Gen2 but is not required.
- **Storage:** disks connect through NVMe (a faster disk interface). The disk controller is fixed when the VM is created. So you cannot resize a SCSI size into a size with remote NVMe. On Windows you also cannot resize between sizes with and without a temp disk.
- **Networking:** the MANA network adapter needs a current driver (Linux kernel 5.15 or later).
- **Local disk:** only on sizes with a `d` (such as `Ddsv7`), seen as NVMe. On Linux it is raw (not formatted for you), and it is created again after every deallocate.
- **Encryption and hibernation:** Azure Disk Encryption is not available on v6 or v7, so you need encryption at host. No v6 or v7 sizes are listed for hibernation yet.
- **Money:** quota, Reserved Instances and savings plan scope are set per VM family.

How to check readiness: use Resource Graph to list the size, `securityProfile.securityType`, image reference and any Azure Disk Encryption extension for all 800 VMs. Inside each VM, search `/etc/fstab` and scripts for `/dev/sd*` and `/dev/disk/azure/scsi1/lun*`, and check the kernel version.

**2. Production architectural fix**

1. **Sort the 800 into groups.** Use the guide's patterns. Replace whole groups built from images. Redeploy VMs that the customer manages one by one. Appliances (vendor-supplied products) need vendor approval first. Most of the gain comes from the image-based groups.
2. **Fix the image once.** Build a Gen2 image that works with NVMe and MANA, using Azure VM Image Builder. Publish it to Azure Compute Gallery. Mount disks by UUID or label, update the VM agent, and format and mount the local disk of `d` sizes at boot if you use it.
3. **Run the comparison test (bake-off).** Use three groups in the same region and zone: `D8s_v5` (the baseline), `D8as_v7` and `D8s_v7`. Put at least 3 VMs in each group, all from the same image. Replay production traffic (or use Azure Load Testing) until p99 reaches the SLO limit. Then:
   - Cost per transaction = (VM, disk and licence cost per hour) ÷ (transactions per hour while meeting the SLO).
   - Illustrative example: v7 handles 1,300 tx/s against v5's 1,000, at 1.05× the price. The ratio is 1.05 ÷ 1.3 = 0.81, so 19% cheaper. That is just short of the target, so also test `D4` v7 sizes. Much of the saving comes from choosing the right size.
   - Check whether a vCPU is a full core or one thread on each size, because licences priced per core change the result.
4. **Secure capacity and discounts before the rollout.** Ask for quota for the new family early. Hold On-demand Capacity Reservations in the zones each group will use. Exchange or move reservations, so the discount follows the work.
5. **Roll out next to the old, not in place.** Microsoft recommends this: deploy new, move the work, check, remove the old.
   - For each app, create a new Flexible scale set behind the same load balancer. You cannot mix v5 and v7 in one instance-mix set, because SCSI and NVMe sizes cannot be mixed.
   - Stages (rings): non-production, then about 2% of production (16 VMs), then 10%, 50% and 100%.
   - Check each stage on error rate, p99, cost per transaction and boot diagnostics before the next.
   - Keep the v5 set, scaled down but complete, for two weeks so you can go back.
6. **Guardrail.** Add an allowed-SKUs policy so no new v5 sizes appear. Add a pipeline test that boots every image version on a v7 size.

**3. Key trade-offs**

- **Running old and new together** needs double quota during each stage and costs double for a short time. But going back is just moving traffic back.
- **AMD or Intel:** choose by measured cost per transaction, then by availability in your region and zones. `Dasv7` became generally available (GA) in January 2026 and `Dsv7` in May 2026, so check stock in your zones.
- **VMs that keep their own state on the OS disk** ("pets") may justify Microsoft Learn's in-place change from SCSI to NVMe. It carries more risk: take a backup and keep a SCSI copy that can boot.

#### Follow-up question and quick answer

> **Follow-up:** Both families beat 20%. What breaks the tie?
>
> **Quick answer:** Supply. Check availability per zone and support for capacity reservations. The capacity reservation list shows `Dsv7` as preview, while AMD `Das` v4 and newer are listed as supported. Then check which you can cover with reservations. A family you can reserve in all three zones is better than a slightly cheaper one you cannot be sure of.

> 🔗 **Go deeper:** [Block storage for virtual machines](#azs-storage/h-block-storage-for-virtual-machines) · [Azure Reservations or savings plans for compute?](#ea-interview-tier2/h-q23-azure-reservations-or-azure-savings-plans-for-compute-how-do-you-decide)

### Q39. Fsv2 capacity restrictions on a render farm

> **Scenario.** A video rendering farm uses `Fsv2` scale sets. In mid-2026, adding servers starts to fail in its home region. The quota is large enough and nothing else changed. What changed on Azure's side? How do you pick and test a new VM family without losing picture quality?

> **The idea:** VM families age and reach **End of Life**. Azure then limits their growth, even if your quota looks fine. Choose a new family by testing it with your own work.

#### Architectural answer

**1. Root cause / core challenge**

The F, Fs and Fsv2 series are in the End of Life stage. Limits on their capacity growth started in July 2026. They will be retired on 15 November 2028. Under these limits:

- Existing subscriptions can still deploy within the quota they already have, *if capacity is available*.
- No extra quota is approved, and new subscriptions cannot deploy these series at all.
- Azure no longer adds hardware for them.

Microsoft Learn says it plainly: quota is an approved limit, not a promise of capacity.

A render farm (many servers that create video frames) is the worst case. It shrinks to almost nothing overnight and grows back to hundreds of VMs for a job. Every time it shrinks, it gives hardware back to a smaller and smaller pool.

Every time it grows, it asks again and may now get `AllocationFailed`. Reserved Instances do not help. They are a billing discount, not a capacity promise.

To prove it:

- Read the error codes on failed scale-outs in the activity log.
- Check that the portal no longer offers a quota increase for the family.
- Check Service Health and Advisor for the retirement notices.

**2. Production architectural fix**

1. **Do not lose what you have now.** Raise the farm's minimum instance count to the normal working level. Create On-demand Capacity Reservations for Fsv2 *within your existing quota, in the same subscription*. Reservations shared across subscriptions can fail, because the other subscription cannot get new quota.
2. **Choose candidate replacements by their features, not their names.**
   - Fsv2 is Intel with Hyper-Threading (two threads per core), about 2 GiB of memory per vCPU, and a local temp disk.
   - **`Falsv7`** (AMD Turin, up to 4.5 GHz, 2 GiB per vCPU) has the same memory ratio. `Faldsv7` adds local NVMe for temporary files. `Fasv7` gives 4 GiB per vCPU.
   - `Falsv6` (Genoa) is the backup choice if v7 stock is low.
   - The F v7 series have no SMT (no thread sharing), so each vCPU is a full core. An `F16s_v2` has 8 physical cores; an `F16als_v7` has 16. Expect to need far fewer vCPUs, and recalculate renderer licences priced per core.
3. **Fix the image.** `Fasv7` supports only Gen2 and only images that work with NVMe. It does not support ephemeral (temporary) OS disks, which many farms use. Its local disk is raw NVMe. So format and mount the temporary disk at boot with cloud-init, and change any path that expected `/dev/sdb`.
4. **Check picture quality before speed.** Build a test set of 20–50 typical shots. Render them on Fsv2 with a fixed renderer version and fixed random seeds, in deterministic mode if the renderer has one. Render them again on each candidate and compare pixel by pixel against an agreed tolerance. Use a measure close to human vision, such as SSIM or FLIP. Look carefully at denoised and motion-blurred shots. Different CPU instructions and thread counts can change decimal calculation results.
5. **Then measure cost.** Frames per hour per pound, and peak RAM per frame. This stops a smaller memory ratio causing out-of-memory failures on heavy shots.
6. **Roll out as new scale sets.** Queue failed work again on the new set. Use Spot Priority Mix for frames that can safely restart. If you add instance mix, list only sizes with the same storage interface and local disk layout: `Falsv7` with `Fasv7` works, but `Faldsv7` cannot join them. Add a policy that denies new F, Fs and Fsv2 deployments.

**3. Key trade-offs**

- **Keeping servers running** costs idle hours. But it is the only Fsv2 capacity you can be sure of. Reduce it as the new family takes over.
- **Full-core v7 sizes** cost more per vCPU, but usually less per frame. Per-core licences can change that, so calculate both.
- **A quality test with a tolerance** accepts very small number differences. Some clients need exactly identical re-renders, for example for long series. Finish their work on the old family with a reservation.

#### Follow-up question and quick answer

> **Follow-up:** Finance bought three-year Fsv2 Reserved Instances last year. Are we stuck?
>
> **Quick answer:** The reserved instances (RIs) still give a discount on matching use for their term. But they never promised capacity. For the affected v1–v3 series, Microsoft Learn says RI exchanges are available until 1 February 2027. After that, each eligible active reservation keeps one final exchange. Before that date, move the commitment to the new family or to a compute savings plan.

> 🔗 **Go deeper:** [Capacity planning on Azure: methods, not magic numbers](#sd-numbers/h-capacity-planning-on-azure-methods-not-magic-numbers) · [Transcoding compute](#sd-case-video/h-transcoding-compute)

### Q40. Trusted Launch golden image pipeline rebuild

> **Scenario.** A bank still builds old Gen1 standard images with an old agent and no Trusted Launch. Regulators now require secure boot and vTPM for every new VM. How do you rebuild the image process with Azure Compute Gallery? How do you update all servers without breaking old workloads?

> **The idea:** A **golden image** is the master copy that new VMs are built from. Trusted Launch needs Generation 2 images. So the image pipeline must change before the servers can.

#### Architectural answer

**1. Root cause / core challenge**

The image pipeline is the cause of the rule breaking. A golden image is the standard master image that VMs are created from.

- Gen1 VMs boot with BIOS and MBR (the old method).
- Trusted Launch (Secure Boot plus a TPM 2.0 vTPM, a virtual security chip) exists only on Generation 2 UEFI VMs.
- Azure VM Image Builder always produces an image of the same generation as its source. So a Gen1 source gives Gen1 VMs for ever.

Two more traps:

- Trusted Launch does not support managed images. Images must be in Azure Compute Gallery.
- Image Builder accepts a `TrustedLaunchSupported` source only when the target is also `TrustedLaunchSupported`. A `TrustedLaunch` image (one that carries VM guest state) cannot be used as a source.

How to prove the gap:

- Run a Resource Graph query on `properties.securityProfile.securityType` and on `hyperVGeneration` of the Gallery image definitions.
- Assign the built-in Trusted Launch policy set ("Virtual machine should have Trusted launch enabled", plus the check for a capable OS and size).
- Read the Defender for Cloud recommendations for Secure Boot, vTPM and the Guest Attestation extension.

**2. Production architectural fix**

1. **Stop new non-compliant VMs first.** Deploy with Compute API 2025-11-01 or later. Then new Gen2 VMs and scale sets use Trusted Launch by default when the image and size support it. Add a deny policy for any VM or scale set whose `securityType` is not `TrustedLaunch` with Secure Boot and vTPM on. This is a custom policy (shape only — check the current aliases).
2. **Rebuild the image.** Start from a Gen2 Marketplace image. Add the current Azure VM Agent, signed security and backup agents, and the bank's security settings. Publish to a Gallery image definition created as V2 and `TrustedLaunchSupported`. It can build both Gen2 and Trusted Launch VMs.
3. **Test every version.** Publish with `excludeFromLatest = true` (not used automatically yet). Boot a test VM with Secure Boot and vTPM on, and the Guest Attestation extension installed (allow the `AzureAttestation` service tag outbound). Attestation is a check that the boot was trustworthy. Release the version only when attestation is healthy and basic tests pass.
4. **Update the stateless servers.**
   - Change the scale set's image reference and `securityProfile` (generally available for Uniform, preview for Flexible). Sets with data disks need a rolling upgrade with MaxSurge. A blue/green switch to a new scale set is cleaner.
   - After that, automatic OS image upgrades take each new Gallery version once it is copied to the region.
5. **Upgrade the old Gen1 pet servers in place, where allowed.** (Pets are servers that are kept and repaired, not replaced.)
   - Move off unsupported size families (Dv2, Dv3, A-family).
   - Windows Server 2016 is not supported, so upgrade the OS first.
   - On Windows, make C: bigger before you run `MBR2GPT /validate` and then `/convert`, because you cannot extend the system volume afterwards. Turn off BitLocker on the OS volume first.
   - Move Azure Backup to the Enhanced policy, and turn off Site Recovery during the change.
   - Take a restore point first. You cannot roll Trusted Launch back to Gen1.
   - The image reference stays Gen1 afterwards, so never reimage these VMs.
6. **Handle old workloads honestly.** Some have unsigned kernel drivers, or use sizes that do not support Trusted Launch. Put them on an exception list, with other protections and an end date. The rule covers *new* VMs. So old workloads need a written plan, not a silent exception.

```bash
az sig image-definition create -g rg-images -r galBank -i win2022-hardened \
  --publisher Bank --offer Win2022 --sku hardened-tl \
  --os-type Windows --os-state Generalized \
  --hyper-v-generation V2 --features SecurityType=TrustedLaunchSupported
```

```mermaid
flowchart LR
  src["Gen2 Marketplace image"] --> aib["Azure VM Image Builder<br/>agent, hardening"]
  aib --> acg["Azure Compute Gallery<br/>TrustedLaunchSupported, hidden"]
  acg --> test["Test VM: Secure Boot,<br/>vTPM, attestation"]
  test --> gate{"Attestation and<br/>smoke tests pass?"}
  gate -->|"Yes"| promote["Promote version"]
  gate -->|"No"| stop["Block and fix"]
  promote --> fleet["Scale sets roll<br/>batch by batch"]
```

**3. Key trade-offs**

- **Redeploy or upgrade in place:** redeploying from the new image is clean and repeatable. Upgrading in place keeps IPs and state, but cannot be undone and is difficult (MBR2GPT, BitLocker, Backup policy).
- **Secure Boot blocks unsigned drivers.** Old antivirus or backup drivers may stop loading. So test all the agents in the test step.
- **Cost:** Trusted Launch adds no VM charge. The cost is the pipeline work and the rollout stages.
- **Choose differently** for appliances that the vendor supports only on Gen1: keep them on the exception list until the vendor releases a Gen2 image.

#### Follow-up question and quick answer

> **Follow-up:** A vendor's Linux kernel module is unsigned. Can we just turn Secure Boot off for those VMs?
>
> **Quick answer:** You can, and vTPM stays on, but attestation then fails and you break the regulator's rule. Ask the vendor for a signed module. Otherwise sign it yourself, and add your key to the image's Secure Boot UEFI database using Azure Compute Gallery's custom UEFI key support (check the current docs). Record an exception with an end date while you do that.

> 🔗 **Go deeper:** [Patching](#az-ops-hybrid/h-patching) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q41. Purging a contractor's SSH key from 200 VMs

> **Scenario.** A contractor has left, but their SSH key is still on 200 Linux VMs. Many VMs also keep public IPs to make admin work easy. How do you remove permanent access on all of them? How do you replace it with Entra ID sign-in, Bastion and just-in-time access?

> **The idea:** An SSH key stored on a VM is a way in that stays until someone removes it. Disabling a user's account doesn't remove it. Central sign-in ends access in one place.

#### Architectural answer

**1. Root cause / core challenge**

An SSH public key in the `authorized_keys` file is a permanent way in. It is stored on the VM, not in the central user directory. Disabling the contractor's Entra account removed portal and RBAC (role) access.

But `sshd` (the SSH service) still trusts anyone who has the private key. With public IPs and port 22 open, that key works from anywhere on the internet.

There are two hidden traps:

- **The model adds the key again.** If the key was added at deployment, it is also in the VM or scale set model (`osProfile.linuxConfiguration.ssh.publicKeys`). So new scale set instances get it again.
- **Shared accounts.** Keys get copied into `azureuser` or `root`.

How to find the size of the problem:

- **Exposure.** Query Resource Graph for network cards with a public IP. Look for NSG rules that allow port 22 from `Internet`.
- **Presence.** A read-only Run Command script makes a fingerprint (short ID) of every `authorized_keys` file with `ssh-keygen -lf`.
- **Use.** Search the sign-in logs for `Accepted publickey` with the key's SHA256 fingerprint after the contractor left. One match makes this a security incident.

```kusto
resources
| where type =~ 'microsoft.network/networkinterfaces'
| mv-expand ipc = properties.ipConfigurations
| where isnotempty(ipc.properties.publicIPAddress.id)
| project nic = name, vm = tostring(properties.virtualMachine.id)
```

**2. Production architectural fix**

1. **Hour 0: block the route first, not the key.** Add a priority-100 NSG rule on each subnet that denies inbound port 22 from `Internet`. A deny at this priority beats any allow rule with a lower priority. So all 200 VMs are closed within minutes, whatever their key files contain.
2. **Remove the key from all VMs with Run Command.** It works through the VM agent, so it needs no open port. It runs one script at a time per VM, returns only the last 4,096 bytes of output, and stops after 90 minutes. Run it on many VMs in parallel, and keep the output as proof for audit. Check `sshd -T | grep authorizedkeysfile` for key files in unusual places.

```bash
# purge.sh (shape only — check the current docs). KEY = base64 blob of the contractor's public key
KEY='AAAAC3NzaC1lZDI1NTE5AAAAIExampleOnly'
for f in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do
  [ -f "$f" ] || continue
  grep -q "$KEY" "$f" && sed -i.bak "\|$KEY|d" "$f" && echo "REMOVED $(hostname) $f"
  ssh-keygen -lf "$f" 2>/dev/null | sed "s|^|$(hostname) $f |"
done

az vm list -g rg-fleet --query "[?storageProfile.osDisk.osType=='Linux'].name" -o tsv |
  xargs -P 20 -I{} az vm run-command invoke -g rg-fleet -n {} \
    --command-id RunShellScript --scripts @purge.sh \
    --query "value[0].message" -o tsv >> purge-results.txt
```

   For a named contractor account, VMAccess `remove_user` is cleaner. Do not use VMAccess to manage keys: `az vm user update` only *adds* keys. And user updates rewrite `sshd_config` to `PasswordAuthentication yes`.

3. **Fix the models.** Rebuild the affected scale sets and templates without the key, using the image pipeline from [Q40](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild). Most of `osProfile` cannot be changed after creation: check the current docs before you plan a change in place.
4. **Entra ID sign-in** (sign in with the company account).
   - Turn on a system-assigned managed identity and install the `AADSSHLoginForLinux` extension. The built-in policy "Configure Windows and Linux virtual machines to use Microsoft Entra ID for sign-in" (DeployIfNotExists) does this across all VMs.
   - Give Virtual Machine Administrator Login or Virtual Machine User Login to groups, at resource group level. Owner and Contributor roles do not allow sign-in to the VM.
   - Require MFA (a second sign-in step) with Conditional Access on the "Azure Linux VM Sign-In" app.
   - Users get short-lived OpenSSH certificates with `az ssh vm`. So disabling the account ends access. This is what was missing before.
   - The VM needs outbound port 443 to `login.microsoftonline.com`, `pas.windows.net` and `packages.microsoft.com`. On private subnets you must set up outbound access yourself (Q32).
5. **Use Azure Bastion, then remove the public IPs.** Bastion is a managed, safe entry point to your VMs.
   - Signing in with your own SSH client (`az network bastion ssh --auth-type "AAD"`) needs the Standard tier or higher.
   - Premium adds session recording and private-only deployment.
   - Basic is fixed at 80 SSH sessions. Standard and Premium scale to 50 instances × 40 sessions.
   - Allow port 22 only from `AzureBastionSubnet` (/26 or larger). Then remove the public IPs.
6. **Use JIT (just-in-time access) only for emergency paths.** It opens a port for a limited time. It needs Defender for Servers Plan 2 and an NSG or Azure Firewall. The default maximum window is 3 hours. Keep one emergency key in Key Vault, and alert when it is used.
7. **Guardrails.**
   - Assign "Network interfaces should not have public IPs" (Deny), with named exceptions.
   - Report with "Management ports should be closed on your virtual machines".
   - Try "Configure Linux Server to disable local users." on a test group before you enforce it.
   - Run the key check again every week.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| NSG deny first | Closes the exposure in minutes | Admins cannot SSH directly until Bastion is working |
| Run Command removal | No port needed, can be audited | Slow across many VMs; output limited to 4 KB |
| Entra certificates | Access ends with the account; MFA | The VM needs outbound access; the extension needs at least 1 GB of memory |
| Bastion Premium | Recording, no public IP | Hourly cost per hub network; needs a /26 subnet |
| JIT | A direct path for a limited time | Needs a Plan 2 licence; it is still a public path |

#### Follow-up question and quick answer

> **Follow-up:** Entra ID or Bastion is unavailable during a P1 incident. How do engineers get in?
>
> **Quick answer:** Run Command still works through the Azure management layer and the VM agent, with no open port. For deeper work, use an emergency local account. Its key is in Key Vault, and you use it through Bastion's `ssh-key` sign-in type, after approval and with an alert. Test both ways every three months, or they will fail when you need them.

> 🔗 **Go deeper:** [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q42. Zone-wide maintenance wipes the route cache

> **Scenario.** A delivery company's VM Scale Set keeps a route cache in memory. Azure maintenance restarts every server in one zone at once. The app then takes 25 minutes to rebuild its data. How do you use maintenance configurations, Scheduled Events and instance protection so this does not happen again?

> **The idea:** Azure updates one zone at a time, so losing a whole zone together is expected. The weak point is data that lives only in the app's memory.

#### Architectural answer

**1. Root cause / core challenge**

The platform worked as designed. Microsoft says that one deployment that needs a restart is updated **one zone at a time**. A zone is the platform's unit for both failures and updates.

So losing a whole zone together is expected, not bad luck. The real fault is that the data lived only in the app's memory.

Then two things made it worse:

- **Less capacity.** With an illustrative 30 instances, 10 per zone, the remaining servers carry 1.5× load.
- **The stampede** (many requests hitting the same thing at once). All ten restarted instances rebuilt their caches together from the routing database. Each one rejoined the load balancer as soon as its port answered. It had no cached data, and added to the pressure. That is why recovery took 25 minutes, not two.

The three tools in the question also need a correction:

- **Maintenance configurations.** The host type applies only to isolated VMs, isolated scale sets and dedicated hosts. A normal scale set cannot delay host maintenance with it.
- **Instance protection.** It blocks autoscale scale-in and scale set actions such as upgrade, reimage and deallocate. It does **not** block platform maintenance.
- **Scheduled Events** (advance notices to the VM). This is the only one of the three that helps directly. It turns on with the first request, and turns off after 24 hours without one. So nobody was listening.

To prove it, compare the cache hit rate and p95 response time of each instance with its zone. Then check Resource Health and the Resource Graph VM availability data for the restart period, and database CPU during the 25 minutes.

**2. Production architectural fix**

```mermaid
sequenceDiagram
  participant P as Azure platform
  participant D as Event daemon
  participant A as Route service
  participant L as Load balancer
  participant B as Blob snapshot
  P->>D: Reboot, Scheduled, NotBefore in 15 min
  D->>A: stop accepting work
  A->>L: health endpoint returns 503
  A->>B: write cache snapshot
  P->>A: reboot at NotBefore
  A->>B: load snapshot, then apply deltas
  A->>L: health 200 once warm
```

1. **Listen.** Run a background program on every instance. It asks `http://169.254.169.254/metadata/scheduledevents?api-version=2020-07-01` once a second, with the `Metadata:true` header.
   - The minimum notice is 15 minutes for `Reboot` and `Freeze`, and 10 for `Redeploy`.
   - Events for a placement group are sent to every VM in it, in any zone. So act only when your name is in `Resources`.
   - On an event: drain (finish current requests, take no new ones), make the health check fail, and save a snapshot.
   - Do not approve early. A `StartRequests` approval releases *every* listed resource. So let the `NotBefore` time come, unless a leader instance confirms that all affected instances are ready.
2. **Keep the data so a restart can reload it.**
   - Save the route cache to Blob storage every few minutes, and on each event. After a restart, load the snapshot and apply later changes from a change feed. Managed disks survive a restart, but the temp disk is lost on `Redeploy`, so do not keep the snapshot there.
   - Or put Azure Managed Redis behind a small in-memory cache in the app (L1, first level). Then a restart is warm within seconds.
3. **Do not report ready too early.** Report healthy only when the cache is at least, say, 95% loaded (the warm-up check from [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll)). Limit the rebuild rate and add random delays, so ten instances cannot flood the database.
4. **Choose the timing yourself where the platform allows it.** For maintenance that needs a restart, there is a self-service window, usually 35 days for host maintenance. When `isCustomerInitiatedMaintenanceAllowed` is true, restart the instances one at a time yourself at 03:00:

```bash
# shape only — check the current CLI reference
az vmss list-instances -g rg-routes -n vmss-routes --expand instanceView \
  --query "[].{id:instanceId, mw:instanceView.maintenanceRedeployStatus}"
az vmss perform-maintenance -g rg-routes -n vmss-routes --instance-ids 7
```

5. **Use maintenance configurations where they really apply.**
   - The OS image type controls *your own* automatic OS image upgrades. It needs a window of at least 5 hours. So set it so upgrades never happen at busy times.
   - If the business really needs to control host maintenance, the only ways are isolated sizes or Dedicated Hosts with host-type configurations. These need a window of at least 2 hours, allow at most 35 days of delay, and cost much more.
6. **Use instance protection for its real purpose.** Set `protectFromScaleIn` on the remaining warm instances during recovery, so autoscale does not delete them. Also turn on Terminate notifications (5 to 15 minutes), so scale-in hands over work cleanly.
7. **Keep a spare zone's worth of capacity (N+1).** Size the set so two zones can carry peak load. If 20 instances handle the peak, run 30, about 66% used at peak. Practise it: a restart that you start yourself raises a real `Reboot` event. So restart one zone's instances during a game day (a planned failure drill).

**3. Key trade-offs**

- **Snapshot to blob** is cheap and keeps the cache close. Applying later changes adds complexity.
- **Redis as a second level (L2)** removes most of the cold-start problem. It adds one network step, a bill and a dependency.
- **N+1 spare capacity** costs about 50% more.
- **Self-service maintenance** gives you control of timing, but it is boring manual work unless you script it.
- **Dedicated Hosts** are the only full control over host maintenance. Choose them only for workloads that cannot survive a restart.

#### Follow-up question and quick answer

> **Follow-up:** The event is a 5-second `Freeze` for live migration, not a reboot. Do you still drain?
>
> **Quick answer:** No. Memory and the cache survive a freeze. So if `DurationInSeconds` is short, approve it at once. Drain only on `Reboot`, `Redeploy`, `Preempt` or `Terminate`. Do set `TCP_USER_TIMEOUT`, so stuck connections fail in seconds, not in the 15 minutes that Linux allows by default.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration)

## Spot capacity, Azure Batch and compute cost strategy (Q43–Q50)

**Spot** servers are cheap spare capacity that Azure can take back at any time. These cases show how to use them, and Azure Batch, without losing work.

### Q43. Spot eviction wave sinks a Monte Carlo deadline

> **Scenario.** A drug research team runs a long risk simulation (Monte Carlo) at night on a Spot scale set. At 03:00, Azure takes back 70% of the servers at once, and the whole job restarts from zero. How do you redesign saving progress, handling eviction and the Spot and regular mix, so the 07:00 deadline holds?

> **The idea:** **Spot** VMs can be taken back with very little notice, many at once. Treat that as normal: save progress often and keep a mix of VM types.

#### Architectural answer

**1. Root cause / core challenge**

The design treated Spot VMs like cheap normal VMs. Spot is spare capacity that Azure can take back at any time (eviction).

- Spot has no SLA.
- It gives at most about 30 seconds' notice, through a `Preempt` event that is not guaranteed to arrive.
- It evicts many VMs together.

Every instance was the same size in the same region, so they all used one pool of capacity.

The deadly choice was to make the whole *run* the unit of work, not a small *piece* (chunk). Illustrative maths:

- The job needs 600 instance-hours. On 100 Spot instances it runs from 23:00 to 05:00, leaving 2 spare hours.
- At 03:00, 400 instance-hours are done when 70 instances disappear.
- Starting from zero needs 600 instance-hours in 4 hours, which is 150 instances. The deadline is lost, although two thirds of the work was already paid for.

How to prove it:

- Compare the scale set's instance count over time with the job's progress counter. You will see one sharp drop and progress going back to zero.
- Check Spot eviction rates for that size and region in the Resource Graph `SpotResources` table.

```mermaid
flowchart LR
  P["Planner<br/>3,600 chunks, fixed seeds"] --> Q["Service Bus<br/>chunk queue"]
  Q --> S["Spot workers<br/>5 sizes, 3 zones"]
  Q --> R["Regular workers<br/>deadline insurance"]
  S --> B["Storage Account<br/>one blob per chunk"]
  R --> B
  B --> G["Deadline guard<br/>work left vs time left"]
  G -->|"scale out"| R
  B --> A["Reducer<br/>merge when all chunks land"]
```

**2. Production architectural fix**

1. **Make the chunk the unit of work.** Split the run into 3,600 chunks of about 10 instance-minutes each. A planner gives each chunk its own seed (random start number). Use a fixed, counter-based random number generator. Then a rerun gives exactly the same results, bit for bit. So reruns are safe (idempotent), and regulators can reproduce the results.
2. **Save progress by finishing chunks, not by snapshots.** Write each chunk's partial totals to `runId/chunk-NNNNNN` with `If-None-Match: *`, so writing twice does no harm. The most you can lose is work in progress: 70 × 10 minutes ≈ 12 instance-hours, not 400. For chunks longer than about 15 minutes, also save the random generator's counter and running totals every few minutes.

```csharp
// shape only — check the current Azure SDK docs
await foreach (var msg in receiver.ReceiveMessagesAsync(stop))          // peek-lock
{
    if (preempt.IsSet) { await receiver.AbandonMessageAsync(msg); break; } // redeliver now
    var c = msg.Body.ToObjectFromJson<Chunk>();                            // RunId, ChunkId, Seed, Paths
    var blob = results.GetBlobClient($"{c.RunId}/chunk-{c.ChunkId:D6}.bin");
    if (!await blob.ExistsAsync())
    {
        var partial = Simulate(c.Paths, new CounterRng(c.Seed));           // your pinned RNG
        try { await blob.UploadAsync(partial, new BlobUploadOptions {
                Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All } }); }
        catch (RequestFailedException e) when (e.Status == 409) { }      // a twin finished first
    }
    await receiver.CompleteMessageAsync(msg);
}
```

3. **Handle eviction, but do not depend on the notice.**
   - A sidecar (a small helper process) checks Scheduled Events every second. On `Preempt` it stops taking work and gives back the current message. Then the message is delivered again at once, not after its lock expires.
   - `Preempt` is not guaranteed, and an immediate eviction may give no signal. So an outside watcher also treats a missing instance as a released lock.
4. **Spread the Spot capacity.** Use a Flexible scale set with instance mix: up to 5 sizes from the D, E and F families, across three zones. Use the `lowestPrice` or `capacityOptimized` strategy. At 22:30, check the Spot placement score (a chance-of-success rating) for the planned count. It covers up to 8 regions and 5 sizes, scored High, Medium or Low. Use the Delete eviction policy, so replacements can appear in any size or zone.
5. **Keep a minimum of regular VMs with Spot Priority Mix.** For example, set `baseRegularPriorityCount` to 20 and `regularPriorityPercentageAboveBase` to 0. Those 20 regular instances are never evicted.
6. **Add a deadline check.** Every 5 minutes, calculate the capacity needed: remaining chunks ÷ (time until 06:30). Now repeat the same eviction wave on the new design: 20 regular plus 80 Spot, and 70% of the Spot instances (56) are evicted.
   - Work left is about 200 + 9 in progress = 209 instance-hours.
   - At 03:05 that needs 209 ÷ 3.4 hours ≈ 62 instances.
   - 44 survive (20 regular + 24 Spot). So the check scales up a separate regular scale set by about 18.
   - The regular quota for that extra capacity must be approved in advance.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 10-minute chunks | A wave loses at most 12 instance-hours | Queue and blob transactions, plus a step that combines results |
| Minimum of 20 regular VMs | Progress is guaranteed | About 20% of the servers at full price |
| Deadline check | Meets the 07:00 deadline | Regular quota is reserved but unused most nights |
| Instance mix | Evictions do not all happen together | Does not support ephemeral OS disks (`diffDiskSettings`) |

If the team does not want to run a queue and a deadline check itself, Azure Batch is the managed option (Q46). It puts interrupted tasks back in the queue by itself, and lets autoscale formulas read `$PreemptedNodeCount`. But Batch Spot nodes cannot set a maximum price, and you still have to save progress yourself.

#### Follow-up question and quick answer

> **Follow-up:** Why not checkpoint the whole simulation state when the `Preempt` notice arrives?
>
> **Quick answer:** The notice is not guaranteed, lasts at most about 30 seconds, and sometimes does not arrive. 70 instances cannot each save several gigabytes in that time. Design so that the notice only saves a few seconds of repeated work. Finishing chunks all the time is the real save point.

> 🔗 **Go deeper:** [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q44. Moving a 400-agent CI farm to Spot

> **Scenario.** A game company runs 400 build agents (servers that build the code) on regular VMs. Finance wants all of them on Spot. Which work goes to Spot? Which eviction policy and maximum price do you set? How do you stop release builds being evicted on release day?

> **The idea:** The real cost of an eviction is the work you must run again. Long jobs are more likely to be hit and lose more. So sort jobs by length and urgency.

#### Architectural answer

**1. Root cause / core challenge**

"Everything on Spot" counts the VM price but not the cost of running jobs again. The cost of an eviction is the time the job has run, multiplied by the chance of eviction during it.

Spot eviction rates are published per hour. So long jobs suffer much more than short ones. Illustrative, at a 10% hourly rate:

- A 20-minute PR (pull request) build has about 1 − 0.9^(1/3) ≈ 3.5% risk.
- A 4-hour full asset cook (processing all game art and data) has about 1 − 0.9^4 ≈ 34% risk. About one in three cooks must run again, and the release date moves.

There is also a tool limit:

- Azure Pipelines scale set agent pools document Uniform orchestration, with autoscale off and no instance protection.
- Spot Priority Mix and instance mix both need Flexible orchestration.
- Spot in Managed DevOps Pools is still on the roadmap with no date, as of the page's December 2026 update.

So one mixed pool is not available ready-made. The design needs **separate pools**.

How to prove it: export 30 days of pipeline history and group jobs by run time, branch and type. Then get the eviction rates for possible VM sizes from Resource Graph `SpotResources`. Calculate the expected number of reruns for each group.

**2. Production architectural fix**

1. **Sort the jobs.**

| Spot | Regular |
|---|---|
| PR checks and unit test parts | Release candidate and ship builds |
| Shader and asset cook *parts* under about 45 minutes | Code signing and packaging for platform submission |
| Static analysis and nightly performance runs | Single large link steps or cooks over 2 hours |
| Integration test sets with retries | Agents that hold large warm incremental caches |

   An illustrative split is 300 agents on Spot and 100 regular. Splitting the long cook into parts moves even more work to Spot.

2. **Set the eviction policy to Delete.** Agents are "cattle" (easy to replace). Deallocate keeps using quota and charging for disks, for VMs you will never restart. And Azure Pipelines replaces lost agents anyway. Use ephemeral (temporary) OS disks for fast reimage. The agent guidance recommends this where the size supports it.
3. **Set the maximum price to `-1`.** Then eviction happens only when capacity is needed. You are never charged more than the pay-as-you-go price, and price never causes eviction. A low price limit adds evictions and saves little. Use one only if finance needs a firm limit, then measure how often jobs rerun.
4. **Build the Spot pool to survive.**
   - Run two or three Spot pools on different sizes, so one capacity shortage does not empty them all.
   - Check the Spot placement score before you scale them.
   - On every agent, a Scheduled Events helper marks the agent offline on `Preempt` and uploads the test results so far.
   - Store build caches remotely, so a rerun starts warm.
   - Retry jobs automatically when the failure is in the infrastructure. Check how your Azure Pipelines version reports a lost agent, and retry only that kind of failure.
5. **Protect ship day.**
   - Release pipelines use a required YAML template that ties them to the regular `ci-release` pool. Branch policy enforces the template.
   - In ship week, raise the number of standby agents in the release pool. Consider an on-demand capacity reservation for its VM size. It guarantees the VMs but is billed whether used or not (check the current docs).
   - Keep a written switch that sends PR builds to regular capacity if Spot evictions rise sharply.
6. **Give finance an honest number.** Report the cost per *successful* build, including reruns, not only the VM price.

```bash
# shape only — Spot pool scale set for Azure Pipelines (Uniform, as the agent docs require)
az vmss create -g rg-ci -n vmss-ci-spot-d16 --orchestration-mode Uniform \
  --image <gallery-image-id> --vm-sku Standard_D16as_v5 --instance-count 0 \
  --priority Spot --eviction-policy Delete --max-price -1 \
  --ephemeral-os-disk true --os-disk-caching ReadOnly \
  --disable-overprovision --upgrade-policy-mode manual \
  --single-placement-group false --platform-fault-domain-count 1 --load-balancer ""
```

   Spot on Azure Pipelines scale set pools is not clearly documented. So test one pool before you move the whole farm.

**3. Key trade-offs**

- **Savings.** Spot can be up to 90% cheaper, but the discount changes. Illustratively, 300 of 400 agents at a 70% discount cuts compute cost by about 52%, before reruns.
- **Reruns cost developer time.** A PR that waits 20 extra minutes costs more than the VM saving. Track waiting time in the queue as a service target (SLO).
- **Separate pools mean more work**: images, capacity and alerts for each pool.
- **Capacity reservations** remove the ship-day risk, but you pay for them whether you use them or not. Buy them for the ship period, not all year.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a savings plan or reserved instances beat Spot for the 100 regular agents?
>
> **Quick answer:** For the steady normal load, yes. Commit to the minimum that runs 24/7. Keep the changing part on pay-as-you-go or Spot. Spot and commitments work together: commit to what never stops, and use Spot for what can stop.

> 🔗 **Go deeper:** [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) · [The architectural cost levers](#ea-finops/h-the-architectural-cost-levers)

### Q45. Deallocated Spot instances exhausting quota

> **Scenario.** A video converting fleet on Spot uses the Deallocate eviction policy. Adding servers now fails with quota errors. Only 20 instances are running, and the quota should allow 200. What is using up the quota? How do you change the eviction design?

> **The idea:** With the **Deallocate** policy, an evicted Spot VM is stopped but still exists. It doesn't run, yet it still counts against your quota.

#### Architectural answer

**1. Root cause / core challenge**

The quota is used by evicted instances that do not show as running. With the Deallocate policy, an evicted Spot VM becomes stopped-deallocated (stopped, with its server released). Microsoft's Spot documentation says clearly: deallocated VMs **count against your quota**, and you keep paying for their disks.

Spot vCPU quota is a separate pool per region, across all VM families. Single VMs and scale set instances share it. Illustrative maths, if the servers use 8-vCPU sizes with a 1,600 Spot vCPU quota (200 instances):

- 20 running × 8 = 160 vCPUs;
- 180 deallocated × 8 = 1,440 vCPUs;
- the total is 1,600, so there is no room left.

Two more effects meant nobody noticed:

- **Deallocated instances still count as capacity.** Autoscale's idea of capacity no longer matched the running workers. Each scale-out added new VMs on top of the stopped ones, and every new VM hit the quota check.
- **Nothing restarts them.** Try & restore (automatic restart of evicted VMs) is off on scale sets that use autoscale. So the evicted instances stayed there for weeks, using quota and billing for 180 OS disks.

Microsoft's scale set guidance says to use autoscale on Spot only with the Delete policy, for exactly these two reasons.

How to prove it:

- Run `az vm list-usage -l <region> -o table` and find the Spot vCPU line (named `lowPriorityCores` in the API; check the current docs). It will be at the limit while only 20 are running.
- Count instances by power state in Resource Graph:

```kusto
resources
| where type =~ 'microsoft.compute/virtualmachines'
| where properties.priority =~ 'Spot'
| extend state = tostring(properties.extended.instanceView.powerState.code)
| summarize vms = count() by state, vmss = tostring(properties.virtualMachineScaleSet.id)
```

That query covers Flexible scale sets, whose instances are normal VMs. Uniform instances are in a different Resource Graph table; check the current examples.

**2. Production architectural fix**

1. **Free the quota now.**
   - First check that no evicted instance has output on its data disk that was not saved elsewhere. Workers should upload each segment before they confirm it, but check.
   - Then delete the deallocated instances with `az vmss delete-instances --instance-ids …`. The quota is free at once and the disk charges stop.
2. **Change to the Delete eviction policy.** Eviction then removes the VM and its disks and frees quota. So a replacement can appear in any size or zone. If the current scale set does not accept the change, build a new Flexible scale set and empty the old one.
3. **Redesign the scale set for frequent changes:**
   - Use instance mix with 3 to 5 sizes and `lowestPrice`, across zones. Then a shortage of one size does not stop the whole group.
   - Set the maximum price to `-1`, so eviction happens only when Azure needs the capacity.
   - You must choose between instance mix and ephemeral OS disks: instance mix does not support `diffDiskSettings`. For a transcoder (video converter) that keeps no state, a mix of sizes usually matters more.
   - Set `singlePlacementGroup` to false.
4. **Scale on the amount of work, not on CPU.** Drive autoscale from queue depth (number of waiting messages: Service Bus active messages, or Storage queue length). Keep the maximum instance count below the quota. With Delete, capacity equals running instances again, so the rules mean what they say.
5. **Keep lost work small.**
   - Split each video into parts of a few seconds, cut at group-of-pictures boundaries (natural cut points in video).
   - A Scheduled Events helper gives back the current message on `Preempt`, so it is delivered again.
   - Write outputs using the part ID, so doing the same part twice does no harm.
6. **Guardrails.**
   - Alert at 80% of the Spot vCPU quota.
   - Alert when the number of deallocated Spot VMs is above zero. This is an easy check in Resource Graph.
   - Check the Spot placement score before large backlog runs.
   - If urgent titles with an SLA need a minimum of regular VMs, add Spot Priority Mix with `baseRegularPriorityCount`. Plan the *regular* quota for it separately.

**3. Key trade-offs**

| Policy | When it wins | What it costs |
|---|---|---|
| Delete | Workers that keep no state and can replace each other; autoscale; several sizes | Every replacement takes the full setup time |
| Deallocate | One specific size, a long install, local data worth keeping | Uses quota and costs disk money; needs something of your own to restart VMs; tied to its original zone |

Deallocate makes sense only if you have a planned restart process and quota for all the stopped VMs. For a transcoding farm it is the wrong default.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the disk bill rose 40% while compute fell. What happened, and how do you stop it recurring?
>
> **Quick answer:** The 180 deallocated instances kept their managed OS disks, and disks are billed whether the VM runs or not. Delete-on-eviction removes them. Run a weekly Resource Graph check for stopped-deallocated Spot VMs, plus an unusual-cost alert on the disk charge. These find the problem before the quota does.

> 🔗 **Go deeper:** [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) · [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)

### Q46. Batch pool cold start eats the first hour

> **Scenario.** An insurer runs a disaster risk model on Azure Batch, with 50,000 tasks a night. The pool starts from zero only when jobs arrive, and start tasks install 6 GB of software. So the first hour is lost. How do you redesign the server images, autoscale formulas and task packaging?

> **The idea:** A Batch **pool** is a group of servers that runs tasks. Time goes on waiting for autoscale, starting servers and installing software. Move as much of that work as possible before the run.

#### Architectural answer

**1. Root cause / core challenge**

Azure Batch is a service that runs many tasks on a pool of servers (nodes). Three delays add up here, and the autoscale formula makes them worse instead of hiding them.

- **The formula reacts late on purpose.** Batch runs the formula every 15 minutes by default (the minimum is 5). Samples are recorded every 30 seconds but take about a minute to reach the formula. The usual safety check, `GetSamplePercent(TimeInterval_Minute * 15) < 70`, uses a starting value while there is little history. So the first one or two runs after 22:00 ask for almost nothing: up to 30 minutes with nearly no capacity.
- **Every node then sets itself up.** Each new node downloads and installs 6 GB. With 100 nodes, that is 600 GB pulled from one storage account at the same moment. So every start task (setup script on the node) runs slowly. With `waitForSuccess` on, no task starts until the install finishes.
- **Task packaging adds more.** If each of the 50,000 tasks lists its own resource files, storage and the scheduler also see 50,000 small downloads.

Illustrative maths:

- 50,000 tasks × 6 slot-minutes = 5,000 slot-hours.
- From 22:00 to 06:00 that needs 625 slots, or 79 nodes of 8 slots.
- If you lose the first hour, you need 714 slots (90 nodes). That is about 14% more servers, every night, just to finish on time.

How to prove it:

- Read the `PoolAutoScaleEvent` history to see the target chosen at each run.
- Plot node states over time: how long nodes stay in `creating`, `starting` and `waitingForStartTask`.
- Compare the start task `startTime` and `endTime` per node. If install time grows with the number of nodes, storage is the bottleneck.

**2. Production architectural fix**

1. **Start servers early with a time-based minimum.** Set the evaluation interval to 5 minutes. Add a minimum that starts before the data arrives. The formula uses `max` of the latest sample and the average, as in Microsoft's task-based example. So a new queue is seen at once.

```
// shape only — check the current docs; times are UTC, adjust for BST
$h = time().hour;
$prewarm = $h >= 21 && $h < 23;
$pct = $ActiveTasks.GetSamplePercent(TimeInterval_Minute * 10);
$queued = $pct < 70 ? max(0, $ActiveTasks.GetSample(1)) :
          max($ActiveTasks.GetSample(1), avg($ActiveTasks.GetSample(TimeInterval_Minute * 10)));
$running = max(0, $RunningTasks.GetSample(1));
slots = 8; floorNodes = 20; maxNodes = 120;
need = min(maxNodes, ceil(($queued + $running) / slots));
$TargetDedicatedNodes = max($prewarm ? floorNodes : 0, need);
$NodeDeallocationOption = taskcompletion;
```

2. **Put the 6 GB into an Azure Compute Gallery image.** Microsoft's guidance is to install on the OS disk in advance. This is faster and fails less than a start task.
   - Batch accepts only generalised (reusable, with machine-specific details removed) gallery images.
   - Keep at least one replica (copy) per 300 nodes.
   - Build the image from a VM with ReadWrite OS disk caching, which Microsoft recommends for faster pool setup.
   - The start task then only does configuration and a health check, still with `waitForSuccess` on.
   - Rebuild the image every month with the image pipeline (see [Q40](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild)).
3. **If the model is delivered as containers,** download images early with `containerImageNames`, from an Azure Container Registry in the same region, using the pool's user-assigned identity (`AcrPull`). This still downloads on every new node. So also put the large base layers into the gallery image (shape only — check the current docs).
4. **Package by how often things change.**
   - Libraries and reference data that rarely change go into the image.
   - Model code that changes weekly goes into an application package. Packages are kept on the node between tasks, with up to 10 per pool.
   - For each task's inputs, use one resource file with `storageContainerUrl` and `blobPrefix`, not long file lists. Long lists can make Batch reject a task as too large.
   - Data for one job goes into a job preparation task, which runs once per node.
   - Set `taskSlotsPerNode` to match the cores.
5. **Guardrail.** Set a target: "90% of target slots busy within 10 minutes of submission". Alert using autoscale events and node state counts. Fail the image build if the start task takes more than 2 minutes.

**3. Key trade-offs**

- **Early minimum.** 20 idle nodes for up to an hour is a small, known cost. Compare it with 90 nodes running an hour late. If the data feed is unreliable, start the minimum from the "data arrived" event instead of the clock.
- **Gallery images** add an image pipeline to look after, but remove a whole group of start task failures.
- **A 5-minute interval** means the pool changes size more often. Keep `taskcompletion`, so shrinking never stops running work.
- **Application packages** suit programs that change slowly. Inputs for each task stay as resource files.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the pool at full size all night with a fixed target?
>
> **Quick answer:** The run has a long ending. The last few thousand tasks take an hour or more while most nodes wait. A fixed size pays for that waiting every night. Start early, scale on the number of waiting tasks in the middle, and let `taskcompletion` empty the pool at the end.

> 🔗 **Go deeper:** [Q43](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q47. Rebuilding a Batch pool with no public IPs

> **Scenario.** A bank's risk calculation Batch pool gives every server a public IP. Its start task holds a storage SAS token (an access key) in plain text, valid for a year. How do you rebuild it with no public IPs, managed identities and an explicit internet exit from a private-by-default subnet?

> **The idea:** Public IPs and long-lived keys are two separate risks. Remove the public addresses, give nodes an identity, and provide one controlled way out.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate security holes, plus a design made for an older version of the platform.

- **Public IPs are the Batch default.** By default, every node in a VM configuration pool gets a public IP for inbound and outbound access. The old "classic" node communication also needed inbound ports 29876 and 29877 from `BatchNodeManagement.<region>`. Classic mode was retired on 31 March 2026, so this pool could stop working at any time.
- **The SAS is a secret in plain text.** A SAS token is a link with built-in access: anyone who holds it can use it. A start task's command line and file URLs are pool settings. Anyone who can read the pool through the Batch API, portal or ARM can see them. They often appear in output and logs too.
  - You cannot cancel a year-long SAS by itself. You can only cancel it by deleting its stored access policy, if it has one, or by changing the account key that signed it.
- **The new subnet is private by default.** Since default outbound access was retired (2026-03-31), new VNets have private subnets by default. So a pool with no public IPs also has no internet access by default. Without a planned path to the Batch node management address, nodes go `unusable`.

How to prove it:

- Run `az batch pool show` and check `networkConfiguration`, `startTask.commandLine` and `currentNodeCommunicationMode`.
- Find who has used the SAS:

```kusto
StorageBlobLogs
| where TimeGenerated > ago(90d) and AuthenticationType == "SAS"
| summarize calls = count() by CallerIpAddress, AccountName
| order by calls desc
```

Any caller outside the pool's addresses means the token has leaked.

**2. Production architectural fix**

1. **Contain it today.** Cancel the SAS: delete its stored access policy, or rotate (replace) the signing key. Check `StorageBlobLogs` for use since it was created. When every user of the account uses Entra ID, set `allowSharedKeyAccess` to false. That also stops SAS tokens signed with account keys.
2. **Give the pool an identity.** Create a user-assigned managed identity and give it:
   - `Storage Blob Data Reader` on the input container;
   - `Storage Blob Data Contributor` on the output container (output files support identity);
   - `Key Vault Secrets User` on the vault;
   - `AcrPull` on the registry.

   Resource files then use `identityReference`, and tasks get other tokens from IMDS (the local Azure service on each VM). Pools with managed identities can only be created through the management layer with Entra sign-in. You cannot change identities on nodes that are running.
3. **Build a new pool on a private subnet.**
   - Create the subnet with `defaultOutboundAccess=false`.
   - Set `publicIPAddressConfiguration.provision` to `NoPublicIPAddresses` and `targetNodeCommunicationMode` to `Simplified`.
   - Set the Batch account's `publicNetworkAccess` to Disabled. Add private endpoints for the `batchAccount` part (sending jobs) and `nodeManagement` (the nodes), and link the `privatelink.batch.azure.com` zone.
   - Add private endpoints for Blob, Key Vault and Container Registry.
   - Pools without public IPs do not support the task authentication token. This is another reason to use managed identity.
4. **Set up outbound access yourself.** If nodes need package servers or OS updates, send `0.0.0.0/0` through a UDR to Azure Firewall with an allow-list of domain names (FQDNs). A NAT Gateway gives access but no filtering, and a bank's auditors will question that.
5. **Switch over.** Run both pools for one night and compare the risk results. Then empty the old pool with `taskcompletion` and delete it. For debugging, use Bastion with an IP-based connection, never public SSH.

```bicep
// shape only — check the current Microsoft.Batch API version and property names
resource pool 'Microsoft.Batch/batchAccounts/pools@2024-07-01' = {
  parent: batch
  name: 'risk-npip'
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uami.id}': {} } }
  properties: {
    vmSize: 'Standard_D16as_v5'
    targetNodeCommunicationMode: 'Simplified'
    networkConfiguration: {
      subnetId: poolSubnet.id
      publicIPAddressConfiguration: { provision: 'NoPublicIPAddresses' }
    }
    startTask: {
      commandLine: '/bin/bash -c ./bootstrap.sh'
      resourceFiles: [ { storageContainerUrl: toolsUrl, identityReference: { resourceId: uami.id } } ]
      waitForSuccess: true
    }
  }
}
```

6. **Guardrail.** Add a custom Azure Policy that denies Batch pools without `NoPublicIPAddresses`, and storage accounts with shared key turned on (shape only — check the aliases). Add secret scanning on pipeline and pool definitions.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `nodeManagement` private endpoint | No inbound rules, no need for the internet | A private endpoint and DNS to look after |
| Azure Firewall outbound | An allow-list that can be audited | Firewall cost, and a new rule for every new dependency |
| NAT Gateway outbound | Cheap and simple | No filtering |
| Managed identity | No secret to leak or replace | The pool must be rebuilt, and roles take some minutes to apply |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a SAS minted per job, valid for two hours, have been good enough?
>
> **Quick answer:** It is much better than a year. But it is still a secret that works for whoever holds it, stored in task settings and logs, and usable from anywhere until it ends. Managed identity removes the secret, and roles limit access to the container. Use short-lived user delegation SAS only for tools that cannot use an identity.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is)

### Q48. Phantom crashes on Batch Spot nodes

> **Scenario.** An engineering simulation runs on Azure Batch Spot servers. 30% of tasks fail with exit codes that look like app crashes, but running them again by hand always works. What is really happening? How do you set up retries, saving task progress and a minimum number of dedicated servers?

> **The idea:** An evicted node doesn't simply fail its task: Batch puts the task back in the queue. The errors come from what the stopped attempt left behind, such as half-written files.

#### Architectural answer

**1. Root cause / core challenge**

The eviction (preemption) itself does not fail the tasks. When a Spot node is preempted, Batch marks it `Preempted` and in effect deletes the VM with its local data. It puts the running task back in the queue for another node by itself. The failures are side effects of this:

- **Half-written checkpoints.** A checkpoint is saved progress. The stopped attempt was writing over `ckpt.bin` in shared storage. The new attempt continues from a half-written file, and the solver (simulation program) crashes. A manual rerun starts with a clean output path, so it "always succeeds".
- **Half-built nodes.** Replacement nodes keep their IDs but are set up again, going through `creating` and `starting`. If the start task has `waitForSuccess` set to false, or the solver installs only on first use, tasks arrive before everything is ready (exit 127, missing libraries).
- **No retries.** `maxTaskRetryCount` is 0 by default, so one failure caused by the environment is final.

Microsoft Learn says the stopped task is queued again, but not which counter goes up:

- `retryCount` counts retries after a non-zero exit code.
- `requeueCount` counts requeues that a user asked for.
- `systemTaskVersion` counts internal retries.

Run a test eviction and check all three.

```mermaid
sequenceDiagram
  participant S as Batch scheduler
  participant A as Spot node A
  participant B as Replacement node B
  participant F as Blob checkpoint store
  S->>A: run task 4127, attempt 1
  A->>F: overwrite ckpt.bin, half written
  Note over A: capacity eviction
  S->>S: mark node Preempted, requeue task 4127
  S->>B: run task 4127 while solver still installing
  B->>F: read ckpt.bin
  F-->>B: torn file
  B-->>S: exit 139, looks like a crash
  Note over S: retry count 0, so the failure is final
```

How to prove it:

- Split the failure rate by node type, using `isDedicated` or `AZ_BATCH_NODE_IS_DEDICATED`. Almost 0% on dedicated (normal) nodes and 30% on Spot means evictions are the cause, not the code.
- For each failed task, compare its `startTime` with the time the node's start task ended.
- Compare the last change time of the checkpoint blob with the end of the previous attempt. A checkpoint written seconds before an eviction is the proof.

**2. Production architectural fix**

1. **Reduce the damage first.** Set the job's `maxTaskRetryCount` to 3, and a `maxWallClockTime` per task to stop stuck tasks. Make the application return a special exit code for bad input. Use `exitConditions` to block dependent tasks on that code, instead of carrying on.
2. **Never run tasks on a half-built node.** Set `waitForSuccess` to true. The start task checks the solver's checksum (a value that proves the file is complete) and exits with an error if it is wrong. A node whose start task fails gets no tasks. Even better, put the solver into the image ([Q46](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)).
3. **Make checkpoints all-or-nothing, and outputs safe to repeat.**
   - Write each checkpoint as a new blob, `ckpt/<task>/<step>.bin`, with a checksum. Then update a small `latest` pointer blob with `If-Match` on its ETag (change only if nobody else changed it).
   - When resuming, check the checksum, and go back one step if it is wrong.
   - When a task succeeds, upload final results with `outputFiles` to a fixed path, so a second attempt writes the same bytes over them.
4. **Keep a minimum of dedicated nodes that grows near the deadline.**

```
// shape only — check the current docs; 4 slots per node, UTC
$h = time().hour;
$late = $h >= 3 && $h < 6;
$pct = $PendingTasks.GetSamplePercent(TimeInterval_Minute * 10);
$work = $pct < 70 ? max(0, $PendingTasks.GetSample(1)) : avg($PendingTasks.GetSample(TimeInterval_Minute * 10));
need = min(300, ceil($work / 4));
floorDed = ceil(need * 0.25);
lost = max(0, $PreemptedNodeCount.GetSample(1));
$TargetDedicatedNodes = $late ? min(need, floorDed + lost) : floorDed;
$TargetLowPriorityNodes = max(0, need - $TargetDedicatedNodes);
$NodeDeallocationOption = taskcompletion;
```

5. **Use job priority.** Give deadline jobs priority 500 and test runs −500 (the range is −1000 to 1000). Priority decides which task runs next in a pool, but it never stops running tasks. Tasks longer than about an hour without checkpoints go to a dedicated pool.
6. **Guardrail.** Alert on the Preempted Node Count metric, together with the failure rate by node type. Report cost per *completed* job, including repeated work, as Microsoft's Spot guidance recommends.

**3. Key trade-offs**

- **Retries** hide short-lived failures, but they also hide real bugs. Limit them, and watch the retry rate.
- **All-or-nothing checkpoints** cost storage transactions and a little code. They remove the whole half-written file problem.
- **A minimum of 25% dedicated nodes** costs full price for a quarter of the pool. It gives guaranteed progress, so the deadline is met.
- Batch Spot nodes cannot set a maximum price and are evicted only when capacity is needed. Ephemeral OS disks are not supported, because the eviction policy managed by the service is Stop-Deallocate.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `maxTaskRetryCount` to −1 and stop worrying?
>
> **Quick answer:** With unlimited retries, a real bug or a bad input file becomes an endless Spot bill and a job that never finishes. Limit retries to 2–3. Give "bad input" different exit codes from environment failures. Alert when the retry rate passes a limit.

> 🔗 **Go deeper:** [Q43](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button)

### Q49. Choosing a scheduler for 64-node MPI

> **Scenario.** A manufacturer runs nightly simulations where 64 servers work closely together (MPI). They run on a hand-built scale set with a home-made scheduler that only one engineer understands. Azure Batch, Azure CycleCloud with Slurm, or keep the scale set? Which do you pick, and what decides it?

> **The idea:** The weak point is not the scale set but one engineer's knowledge. MPI servers work as one, so someone must own scheduling, fast networking and failures.

#### Architectural answer

**1. Root cause / core challenge**

The scale set is not the problem. The dependence on one person is. Also, in an MPI job (where servers work closely together), the failure of any one of the 64 nodes stops the job.

The real decision is this: who looks after scheduling, InfiniBand placement (the very fast network between nodes), images and failures when that engineer is on holiday?

The fixed limits are:

- **InfiniBand placement.** RDMA (direct memory access over the network) works only between VMs in the same scale set or availability set. The scale set must be limited to a single placement group (`singlePlacementGroup=true`). That is 100 VMs by default, and can be raised to 300 on request.
- **Address space.** The RDMA network uses `172.16.0.0/16`. Your VNet must not overlap it.
- **Spot does not fit.** Microsoft's Batch guidance says long-running MPI jobs on many nodes are not suited to Spot. One evicted VM means the whole job runs again.

How to study the current system:

- Sit with the engineer and list what the home-made scheduler really does: queues, dependencies, licence token checks, node health checks, retries, placement.
- Measure the job failure rate, idle node-hours, and the time from node start until ready for MPI.
- That list becomes the requirements for the replacement.

**2. Production architectural fix**

| Criterion | Keep the scale set | Azure Batch (multi-instance tasks) | Azure CycleCloud Workspace for Slurm |
|---|---|---|---|
| Scheduler skills | Known by one person | Batch API: new to the team | Slurm: the industry standard, you can hire people who know it |
| Scale ceiling for MPI | 100, can be raised to 300 per placement group | Pools with node-to-node traffic are limited to 100 nodes (Batch service mode) or 80 (user subscription mode). 64 fits, with little room to grow | CycleCloud creates and scales groups of nodes (check placement group sizing) |
| Failure model | Your own code | If any subtask fails, the whole task fails and is retried up to the limit | Slurm puts the job back in the queue, plus your application's restart files |
| Images and drivers | Built by hand | Gallery image or HPC Marketplace images | Already set up with PMIx, Pyxis and enroot |
| Who operates it | Your code | Microsoft runs scheduling; you look after pools | You look after CycleCloud, Slurm, upgrades and security: it is *not* PaaS (a fully managed service) |
| Migration effort | None | Rewrite job submission as multi-instance tasks | Change scripts to use `sbatch` |

**My choice is CycleCloud Workspace for Slurm.**

- Engineers who use MPI already think in job scripts and partitions (node queues).
- Slurm skills fix the one-person risk, because you can hire for them.
- Batch's limit on connected pools leaves little room to grow from 64 to 96 nodes.
- Batch is at its best with many independent tasks, not with one job that needs all 64 nodes together.

Workspace for Slurm is a ready solution template from the Azure Marketplace. It deploys CycleCloud, Slurm, networking and storage into your own subscription. Microsoft's own decision table points teams towards it when they want Slurm without building the scheduler setup from nothing.

Steps:

1. **Make things safe now.** Put a second engineer with the owner for two weeks. Write the runbook (operating guide), and save the current node image in Azure Compute Gallery.
2. **Deploy into your existing hub-and-spoke network** (a brownfield deployment, meaning into what already exists). Use no public IPs, with access through Bastion. Use an HB-series VM size for the HPC partition, and get the quota approved in advance.
3. **Choose storage.** Use Azure Managed Lustre for temporary working data and Azure NetApp Files for users' home folders. Measure the speed of both before you decide.
4. **Test and run both side by side.** Run the same case on 64 nodes. Compare total run time and how well speed grows with more nodes. Run both systems in parallel for two weeks, then remove the home-made scheduler.

```bash
#!/bin/bash
# shape only — partition name and MPI module depend on your deployment and image
#SBATCH --job-name=nightly-cfd
#SBATCH --partition=hpc
#SBATCH --nodes=64
#SBATCH --exclusive
#SBATCH --time=06:00:00
#SBATCH --requeue
module load mpi/hpcx
srun --mpi=pmix ./solver -i case.inp -restart latest
```

5. **Guardrail.** Keep the cluster definition in IaC, and keep Slurm accounting turned on. If the nightly run is critical for the business, consider an on-demand capacity reservation for the HB-series nodes. It guarantees the VMs but is billed whether used or not.

**3. Key trade-offs**

- **Workspace for Slurm** gives you skills you can hire for and scheduler features. But you still patch and upgrade CycleCloud and Slurm yourself.
- **Batch** removes the work of running a scheduler. Choose it when jobs are mostly independent tasks, MPI runs stay well under 80–100 nodes, and the team is comfortable with APIs.
- **Keeping the scale set** is the cheapest choice this quarter and the most expensive on the day the engineer leaves. Accept it only for a short time, with documentation.

#### Follow-up question and quick answer

> **Follow-up:** Could the nightly run use Spot to halve the cost?
>
> **Quick answer:** Not for one job that needs all 64 nodes together. Suppose each node has a 1% chance of eviction per hour (illustrative). Then the chance that all 64 survive one hour is 0.99^64 ≈ 53%. That is like tossing a coin every hour, and every loss runs the whole job again. Use Spot for the independent work before and after the simulation, and commit (reserve) the minimum for MPI instead.

> 🔗 **Go deeper:** [Virtual Machines and Virtual Machine Scale Sets](#azs-compute/h-virtual-machines-and-virtual-machine-scale-sets) · [Q46](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)

### Q50. Commitment strategy for a £1.2M compute bill

> **Scenario.** A data analytics company spends £1.2M a year on servers. 40% is steady API servers, 35% is nightly batch and 25% is uneven traffic. Plan the mix of reservations, savings plan, Spot and autoscale minimums. What happens to the plan when half the servers move to v7 families next year?

> **The idea:** A **commitment** is a promise to pay for some use in return for a discount. Match each discount to the shape of the usage, hour by hour.

#### Architectural answer

**1. Root cause / core challenge**

A commitment is a promise to pay for some use, in return for a discount. Each type of discount suits one *shape* of usage. A yearly total hides those shapes. Commitments are measured hour by hour:

- **Reservations** fix one VM family and region, for the biggest discount. Instance size flexibility (the discount moving between sizes) works only inside one size flexibility group.
- **A savings plan for compute** is a fixed amount of spend per hour, across families and regions. Any commitment not used in an hour is lost. You cannot cancel the plan or get a refund.
- **Reservations apply first**, then the savings plan. Neither covers software licences.

So the commitment must be below the lowest point of the *hourly* usage curve. A nightly batch minimum that runs 8 hours would waste 16 hours of any 24-hour commitment.

How to find the shapes:

- Export 60 days of hourly amortised cost (with up-front payments spread over time).
- Group it by workload tag and VM family.
- For each group, take the 5th-percentile hour (only 5% of hours are lower).
- Compare with Azure Advisor's recommendations.

```mermaid
flowchart TB
  U["Hourly compute usage<br/>£1.2M a year at pay-as-you-go"] --> R["Layer 1: reservations<br/>steady floor on families that stay<br/>£228k"]
  R --> SP["Layer 2: savings plan for compute<br/>families moving to v7 plus burst floor<br/>£348k"]
  SP --> SPOT["Layer 3: Spot<br/>interruptible nightly batch<br/>£294k"]
  SPOT --> P["Layer 4: pay-as-you-go<br/>batch dedicated floor, peaks, headroom<br/>£330k"]
```

**2. Production architectural fix**

1. **Right-size first** (choose correct sizes). Discounts lower the price, not the waste. This is also the order Microsoft recommends.
2. **Divide up the bill.** These are amounts at pay-as-you-go prices, with illustrative minimum levels.

| Workload | Annual | Shape | Instrument | Amount |
|---|---|---|---|---|
| Steady API | £480k | 95% runs 24/7 = £456k | Reservations on the half that stays on its family | £228k |
| | | | Savings plan for the half moving to v7 | £228k |
| | | | Pay-as-you-go spare room | £24k |
| Nightly batch | £420k | 8 hours a night | Spot nodes, 70% | £294k |
| | | | Dedicated minimum, pay-as-you-go | £126k |
| Bursty | £300k | Autoscale minimum is 40% | Savings plan | £120k |
| | | | Peaks, pay-as-you-go | £180k |

   Totals:
   - reservations £228k;
   - savings plan £348k;
   - Spot £294k;
   - pay-as-you-go £330k.

   Together that is £1,200k. About 48% is committed.
3. **Show the savings without guessing discounts.** Annual saving = 228r + 348s + 294p. Here r, s and p are the discounts on the pricing pages for your SKUs and region.
   - Each percentage point is worth £2.3k on reservations, £3.5k on the savings plan and £2.9k on Spot.
   - The savings plan's hourly commitment is £348k × (1 − s) ÷ 8,760 ≈ £39.73 × (1 − s) an hour.
4. **Set autoscale minimums from the data.** Use the measured 5th percentile, not hope. If the minimum is too high, you pay committed money for idle servers.
5. **Plan for v7. This is where timing matters.**
   - **Reservations do not follow the move.** A v5 reservation will not cover v7 VMs, because they are in different flexibility groups (check the ratios with the API).
   - **Exchange rules change on 1 February 2027.** For services that savings plans cover, including VMs, reservations bought *after* that date cannot be exchanged. Reservations bought before it keep one last exchange.
   - **So the order matters.** Buy reservations only for the half that stays. Cover the moving half with the savings plan, which follows the move to Dasv7 or Dsv7 automatically. Reserve v7 only after 30 days of stable v7 use.
   - **If a reservation is left unused,** you can trade it for a savings plan (the trade-in policy has not changed). Or refund it, within the limit of USD 50,000 per rolling 12 months.
   - **Older series are already closed.** From 1 July 2026, you cannot buy or renew one-year RIs for older series (Dv2, Fsv2 and others). The same applies to all RIs for Dv3, Dsv3, Ev3 and Esv3. Put any that still run under the savings plan, or move them.
6. **Guardrail.** Alert when use of reservations or the savings plan drops below 95%. Repeat the 5th-percentile study before every renewal.

**3. Key trade-offs**

- **Reservations** give the biggest commitment discount but fix the family and region. They are wrong for anything that is moving.
- **A savings plan** still works after the v7 move but gives a smaller discount. You cannot cancel it. Microsoft Learn notes that the current savings plan prices apply even to existing plans. For MCA (Microsoft Customer Agreement) customers the rates are in USD, so a budget in pounds has currency risk.
- **Spot** gives the biggest discount, but needs saved progress (checkpoints) and a minimum of dedicated nodes ([Q48](#sa-m01/h-q48-phantom-crashes-on-batch-spot-nodes)).
- **48% committed** misses some savings. But committing too much turns every right-sizing gain into idle time you pay for. Increase the commitment step by step each quarter.

#### Follow-up question and quick answer

> **Follow-up:** The CFO wants 80% committed for a bigger headline discount. What do you say?
>
> **Quick answer:** Only the part that runs 24/7 can be committed safely. Above it, every unused hour of a savings plan is wasted money. And because of the v7 move, reservations on moving families could be left unused. Show the hourly curve with the 5th-percentile line. Commit to that line now. Increase each quarter as usage becomes stable after the move.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q39. Reservations vs savings plans vs Azure Hybrid Benefit](#az-interview-tier2/h-q39-reservations-vs-savings-plans-vs-azure-hybrid-benefit-how-do-you-choose) · [Q44](#sa-m01/h-q44-moving-a-400-agent-ci-farm-to-spot)

> **Module 1 is complete.** The answers continue in [Module 2 answers · Kubernetes (AKS) & Container Orchestration](#sa-m02).

## Summary

- On App Service, the plan is what scales and what your apps share.
- For Functions, choose the hosting plan by cold start, scale, network and cost needs.
- Durable orchestrators replay their history, so their code must be repeatable.
- Choose outbound access, health checks and access rules on purpose for VMs.
- Spot work must survive eviction, and discounts must match the shape of your usage.

## Next steps

- [Module 2 answers, Kubernetes and containers](#sa-m02)
- [Index Part 1, Modules 1 to 5](#sa-index-1)
- [Choosing and configuring Azure compute](#azs-compute)

## Sources

- [App Service VNet integration overview](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration)
- [Enable VNet integration in App Service](https://learn.microsoft.com/en-us/azure/app-service/configure-vnet-integration-enable)
- [Disable basic authentication in App Service deployments](https://learn.microsoft.com/en-us/azure/app-service/configure-basic-auth-disable)
- [App Service access restrictions overview](https://learn.microsoft.com/en-us/azure/app-service/overview-access-restrictions)
- [Set up App Service access restrictions](https://learn.microsoft.com/en-us/azure/app-service/app-service-ip-restrictions)
- [Private endpoints for App Service apps](https://learn.microsoft.com/en-us/azure/app-service/overview-private-endpoint)
- [Deploy to App Service with GitHub Actions](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions)
- [Key Vault references in App Service and Azure Functions](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references)
- [Monitor App Service instances with health check](https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check)
- [Configure common App Service settings](https://learn.microsoft.com/en-us/azure/app-service/configure-common)
- [Set up staging slots in App Service](https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots)
- [AppServiceHTTPLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appservicehttplogs)
- [App Service Environment v3 overview](https://learn.microsoft.com/en-us/azure/app-service/environment/overview)
- [App Service Environment v3 and multi-tenant comparison](https://learn.microsoft.com/en-us/azure/app-service/environment/ase-multi-tenant-comparison)
- [Configure the Premium v4 tier](https://learn.microsoft.com/en-us/azure/app-service/app-service-configure-premium-v4-tier)
- [App Service networking features](https://learn.microsoft.com/en-us/azure/app-service/networking-features)
- [Azure Functions hosting options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan)
- [Create and manage Flex Consumption apps](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-how-to)
- [Azure Functions Premium plan](https://learn.microsoft.com/en-us/azure/azure-functions/functions-premium-plan)
- [Event-driven scaling in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/event-driven-scaling)
- [Concurrency in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-concurrency)
- [Target-based scaling](https://learn.microsoft.com/en-us/azure/azure-functions/functions-target-based-scaling)
- [Azure Service Bus bindings for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus)
- [.NET isolated worker model guide](https://learn.microsoft.com/en-us/azure/azure-functions/dotnet-isolated-process-guide)
- [Run functions from a package file](https://learn.microsoft.com/en-us/azure/azure-functions/run-functions-from-deployment-package)
- [Migrate Consumption plan apps to Flex Consumption](https://learn.microsoft.com/en-us/azure/azure-functions/migration/migrate-plan-consumption-to-flex?pivots=platform-linux)
- [Manage connections in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/manage-connections)
- [Azure SQL resource limits for logical servers](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-logical-server)
- [Azure SQL vCore resource limits for single databases](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-single-databases)
- [SQL Server connection pooling in ADO.NET](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql-server-connection-pooling)
- [Scale apps independently with per-app scaling](https://learn.microsoft.com/en-us/azure/app-service/manage-scale-per-app)
- [App Service plans overview](https://learn.microsoft.com/en-us/azure/app-service/overview-hosting-plans)
- [Manage an App Service plan](https://learn.microsoft.com/en-us/azure/app-service/app-service-plan-manage)
- [Autoscale flapping](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-flapping)
- [Autoscale best practices](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-best-practices)
- [Understand autoscale settings](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-understanding-settings)
- [Autoscale common metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-common-metrics)
- [App Service automatic scaling](https://learn.microsoft.com/en-us/azure/app-service/manage-automatic-scaling)
- [App Service app settings reference](https://learn.microsoft.com/en-us/azure/app-service/reference-app-settings)
- [Routine maintenance and downtime in App Service](https://learn.microsoft.com/en-us/azure/app-service/routine-maintenance-downtime)
- [Premium v4 general availability announcement](https://techcommunity.microsoft.com/blog/appsonazureblog/-/4446204)
- [Azure subscription and service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Introducing Proactive Auto Heal (App Service team blog)](https://azure.github.io/AppService/2017/08/17/Introducing-Proactive-Auto-Heal.html)
- [Durable Task storage providers](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-storage-providers)
- [Durable Functions performance and scale](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-perf-and-scale)
- [Durable Functions Azure Storage provider](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-azure-storage-provider)
- [Durable Functions host.json settings](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-host-json-settings)
- [Eternal orchestrations](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-eternal-orchestrations)
- [Durable Functions data persistence and serialisation](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-serialization-and-persistence)
- [Durable Task instance management](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-instance-management)
- [Durable Functions HTTP API](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-http-api)
- [Durable Task Scheduler overview](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler)
- [Durable Task Scheduler billing](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler-billing)
- [Durable Task Scheduler auto-purge](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler-auto-purge)
- [Durable Task Scheduler work item throughput](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler-work-item-throughput)
- [Durable Task Scheduler Dedicated SKU GA announcement](https://techcommunity.microsoft.com/blog/appsonazureblog/-/4465328)
- [Durable timers](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-timers)
- [Durable Entities](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-entities)
- [Logic Apps limits and configuration](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-limits-and-config)
- [Compare Azure Functions and Logic Apps](https://learn.microsoft.com/en-us/azure/azure-functions/functions-compare-logic-apps-ms-flow-webjobs)
- [Use a secured storage account with Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/configure-networking-how-to)
- [Azure Functions networking options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-networking-options)
- [App settings reference for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-app-settings)
- [Storage considerations for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/storage-considerations)
- [Scaling in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Billing in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/billing)
- [SNAT with Azure NAT Gateway](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-snat)
- [Differences between the in-process and isolated worker models](https://learn.microsoft.com/en-us/azure/azure-functions/dotnet-isolated-in-process-differences)
- [Versioning in Durable Functions](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-versioning)
- [Orchestration versioning](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-orchestration-versioning)
- [Durable orchestrations overview](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-orchestrations)
- [Orchestrator code constraints](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-code-constraints)
- [Durable Task Roslyn analyzer](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-roslyn-analyzer)
- [Deploy Azure Functions with GitHub Actions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-how-to-github-actions)
- [Timer trigger for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-timer)
- [AZFD0010 diagnostic event](https://learn.microsoft.com/en-us/azure/azure-functions/errors-diagnostics/diagnostic-events/azfd0010)
- [Azure Functions monitoring data reference](https://learn.microsoft.com/en-us/azure/azure-functions/monitor-functions-reference?tabs=flex-consumption-plan)
- [VM Scale Set orchestration modes](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-orchestration-modes)
- [Migrate to Flexible orchestration](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/flexible-virtual-machine-scale-sets-migration-resources)
- [VMSS create default orchestration mode changes to Flexible](https://azure.microsoft.com/updates/breaking-change-notice-vmss-create-default-orchestration-mode-changing-from-uniform-to-flexible-on-powershell-azure-cli/)
- [Spot Priority Mix](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/spot-priority-mix)
- [Instance mix for scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/instance-mix-overview)
- [Scale set upgrade policy](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-upgrade-policy)
- [Automatic OS image upgrades](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-automatic-upgrade)
- [Scale sets and availability zones](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-use-availability-zones)
- [Zone balancing for scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-zone-balancing)
- [Automatic Zone Balance](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/auto-zone-balance-overview)
- [On-demand Capacity Reservations](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Troubleshoot allocation failures](https://learn.microsoft.com/en-us/troubleshoot/azure/virtual-machines/windows/allocation-failure)
- [v6 and v7 modernisation overview](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/sizes-v6-v7-modernization-overview)
- [v6 and v7 modernisation plan](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/sizes-v6-v7-modernization-plan)
- [VM size retirements and capacity restrictions](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/retirements-and-capacity-restrictions)
- [F family sizes](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/compute-optimized/f-family)
- [Fasv7 series](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/compute-optimized/fasv7-series)
- [Trusted Launch for Azure VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch)
- [Upgrade Gen1 VMs to Trusted Launch](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch-existing-vm-gen-1)
- [Enable Trusted Launch on existing scale sets](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch-existing-vmss)
- [Deploy Trusted Launch VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch-portal)
- [Azure VM Image Builder overview](https://learn.microsoft.com/en-us/azure/virtual-machines/image-builder-overview)
- [Sign in to Linux VMs with Entra ID and OpenSSH](https://learn.microsoft.com/en-us/entra/identity/devices/howto-vm-sign-in-azure-ad-linux)
- [Azure Bastion SKU comparison](https://learn.microsoft.com/en-us/azure/bastion/bastion-sku-comparison)
- [Connect to a Linux VM with the Bastion native client](https://learn.microsoft.com/en-us/azure/bastion/connect-vm-native-client-linux)
- [Just-in-time VM access in Defender for Cloud](https://learn.microsoft.com/en-us/azure/defender-for-cloud/just-in-time-access-usage)
- [VMAccess extension for Linux](https://learn.microsoft.com/en-us/azure/virtual-machines/extensions/vmaccess-linux)
- [Run Command for Linux VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/run-command)
- [Built-in policies for Virtual Network](https://learn.microsoft.com/en-us/azure/virtual-network/policy-reference)
- [Built-in policies for Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/policy-reference)
- [Scheduled Events for Linux VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/scheduled-events)
- [Maintenance configurations](https://learn.microsoft.com/en-us/azure/virtual-machines/maintenance-configurations)
- [Maintenance and updates for VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/maintenance-and-updates)
- [Maintenance notifications with the Azure CLI](https://learn.microsoft.com/en-us/azure/virtual-machines/maintenance-notifications-cli)
- [Scale set Perform Maintenance REST API](https://learn.microsoft.com/rest/api/compute/virtual-machine-scale-sets/perform-maintenance)
- [Scale set instance protection](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-instance-protection)
- [Azure Spot Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms)
- [Spot VMs in scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/use-spot)
- [Spot Placement Score](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/spot-placement-score)
- [Build workloads on Spot VMs (Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/guide/spot/spot-eviction)
- [Spot vCPU quotas](https://learn.microsoft.com/en-us/azure/quotas/spot-quota)
- [Azure Batch Spot VMs](https://learn.microsoft.com/en-us/azure/batch/batch-spot-vms)
- [Azure Pipelines scale-set agents](https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/scale-set-agents)
- [Managed DevOps Pools features timeline](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/features-timeline)
- [Durable Task hubs](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-hubs)
- [Zero-downtime deployment for Durable Functions](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-zero-downtime-deployment)
- [Durable Functions disaster recovery and geo-distribution](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-disaster-recovery-geo-distribution)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Private subnets by default in Azure virtual networks](https://techcommunity.microsoft.com/t5/azure-networking-blog/private-subnets-by-default-in-azure-virtual-networks-what/ba-p/4513778)
- [How to identify Azure resources using default outbound access](https://techcommunity.microsoft.com/blog/coreinfrastructureandsecurityblog/how-to-identify-azure-resources-using-default-outbound-internet-access/4400755)
- [NAT Gateway overview](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-overview)
- [Troubleshoot Windows VM activation](https://learn.microsoft.com/en-us/troubleshoot/azure/virtual-machines/windows/troubleshoot-activation-problems)
- [NSG flow logs overview and retirement](https://learn.microsoft.com/en-us/azure/network-watcher/nsg-flow-logs-overview)
- [Configure rolling upgrades for scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-configure-rolling-upgrades)
- [Application Health extension](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-health-extension)
- [Automatic instance repairs](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-automatic-instance-repairs)
- [Standby pools for scale sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/standby-pools-overview)
- [Autoscale with a custom metric](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-custom-metric)
- [Predictive autoscale](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-predictive)
- [Autoscale settings template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.insights/autoscalesettings)
- [Application Gateway metrics](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-metrics)
- [Application Gateway monitoring reference](https://learn.microsoft.com/en-us/azure/application-gateway/monitor-application-gateway-reference)
- [Batch: automatically scale compute nodes](https://learn.microsoft.com/en-us/azure/batch/batch-automatic-scaling)
- [Batch: simplified compute node communication](https://learn.microsoft.com/en-us/azure/batch/simplified-compute-node-communication)
- [Batch: pool without public IP addresses](https://learn.microsoft.com/en-us/azure/batch/simplified-node-communication-pool-no-public-ip)
- [Batch: job and task error checking](https://learn.microsoft.com/en-us/azure/batch/batch-job-task-error-checking)
- [Batch: task fail event](https://learn.microsoft.com/en-us/azure/batch/batch-task-fail-event)
- [Batch: managed identities on pools](https://learn.microsoft.com/en-us/azure/batch/managed-identity-pools)
- [Batch: container workloads](https://learn.microsoft.com/en-us/azure/batch/batch-docker-container-workloads)
- [Batch: pools from Azure Compute Gallery images](https://learn.microsoft.com/en-us/azure/batch/batch-sig-images)
- [Batch: resource files](https://learn.microsoft.com/en-us/azure/batch/resource-files)
- [Batch: MPI multi-instance tasks](https://learn.microsoft.com/en-us/azure/batch/batch-mpi)
- [Batch: quotas and limits](https://learn.microsoft.com/en-us/azure/batch/batch-quota-limit)
- [Batch: RDMA and GPU sizes](https://learn.microsoft.com/en-us/azure/batch/batch-pool-compute-intensive-sizes)
- [Batch: jobs and tasks](https://learn.microsoft.com/azure/batch/jobs-and-tasks)
- [Batch .NET: StartTask.WaitForSuccess](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.batch.starttask.waitforsuccess)
- [Set up InfiniBand on HPC VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/setup-infiniband)
- [Azure CycleCloud Workspace for Slurm overview](https://learn.microsoft.com/en-us/azure/cyclecloud/overview-ccws)
- [CycleCloud Workspace for Slurm GA announcement](https://techcommunity.microsoft.com/blog/azurehighperformancecomputing/announcing-the-general-availability-of-azure-cyclecloud/4252607)
- [Reservations: exchange and refund](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations)
- [Reserved VM instance size flexibility](https://learn.microsoft.com/en-us/azure/virtual-machines/reserved-vm-instance-size-flexibility)
- [Azure savings plan for compute overview](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/savings-plan-overview)
- [Savings plan or reservation?](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation)
- [Prepay for reserved VM instances](https://learn.microsoft.com/en-us/azure/virtual-machines/prepay-reserved-vm-instances)
- [Legacy VM reservations after 1 July 2026](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/manage-legacy-vm-reservations-after-july-1-2026)
- [v6 and v7 size migration overview](https://learn.microsoft.com/azure/virtual-machines/migration/sizes/sizes-v6-v7-migration-overview)
