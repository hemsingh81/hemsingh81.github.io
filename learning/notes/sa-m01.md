---
title: Module 1 answers · Azure Compute & Serverless Architecture (Q1–Q50)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 1 scenarios on App Service, Azure Functions, VMs, Spot and Batch, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 1 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover App Service plans, scaling and slots; Azure Functions hosting; Durable Functions; VMs and scale sets; and Spot and Batch.

**Answers so far: Q1–Q15.** Q16–Q50 follow in the next batches. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-1-azure-compute-serverless-architecture-q1-q50).

Product behaviour, settings and limits were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## App Service plans, scaling and slots (Q1–Q11)

### Q1. Fourteen apps on one plan with a noisy neighbour

> **Scenario.** A UK insurer's quote portal hosts 14 apps on one Premium v3 plan. When the motor-quote app autoscales from 4 to 12 instances on Monday mornings, a memory-hungry reporting app recycles every 20 minutes on every new instance. What is wrong with the plan design, and how do you restructure it?

#### Architectural answer

**1. Root cause / core challenge**

The plan is the unit of scale, not the app. With per-app scaling off (the default, `perSiteScaling = false`), every app and every deployment slot runs on every instance in the plan. When autoscale adds 8 instances for motor-quote, App Service also starts the other 13 apps on each of them: 8 × 14 = 112 cold starts, most of them for apps nobody asked to scale. The reporting app grows its working set on every fresh worker until the instance crosses the proactive auto-heal threshold (on Windows: more than 90% of memory for more than 30 seconds), and the platform does an overlapping restart. Then it grows again, which gives the 20-minute rhythm.

The plan is also probably over-dense. Microsoft's guidance caps a P1v3 at about 16 apps and a P2v3 at about 32, and an active slot counts as an app. So 14 apps with a few staging slots is already past the P1v3 line.

How to prove it:

- Plot `MemoryPercentage` on the plan, split by instance, against the instance count.
- Plot each app's `MemoryWorkingSet`, split by instance.
- Run the Memory Analysis detector in *Diagnose and solve problems* to see the proactive auto-heal events.
- Check the activity log for the autoscale scale-out at the same minute.

**2. Production architectural fix**

1. **Stop the bleeding (same day).** Turn on per-app scaling on the existing plan. Cap the reporting app at `numberOfWorkers = 2` so new instances stop receiving it. Cap the other back-office apps at 2 as well.
2. **Split the plan by scaling profile (this sprint).** Apps that scale together belong together:
   - **Plan A, quote front end:** motor-quote and the customer-facing quote apps that follow the same Monday curve. P1v3, autoscale from 4 to 12 or more.
   - **Plan B, reporting:** a memory-optimised SKU such as P1mv3 (2 vCPU, 16 GB) or P2mv3 (4 vCPU, 32 GB), at a fixed 2 instances. This plan scales on memory if it scales at all. Better still, move report generation to a queued job so it never competes with quotes.
   - **Plan C, back office:** the remaining small apps on a high-density plan with per-app scaling and a limit of 2 workers each.
3. **Move the apps.** An app can only move to a plan in the same resource group, region, OS and webspace. A new plan in the same resource group and region lands in the same webspace. You must disable VNet integration before the move and re-enable it straight after, so schedule a short window.
4. **Guardrails.**
   - Alert when `MemoryPercentage` stays above 80% for any single instance.
   - Add a custom auto-heal rule that takes a memory dump before it recycles, so the reporting team gets evidence rather than restarts.
   - Review apps per plan (slots included) against the density table at every release.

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

- **Cost:** three plans cost more at idle than one. But Monday scale-out now adds 8 instances running only the quote apps, so the extra instance-hours buy quote capacity instead of 13 passengers.
- **Per-app scaling only (no split):** cheaper and faster to do. But placement is best effort and does not depend on metrics, and the plan still autoscales on aggregate CPU and memory that reporting skews. Treat it as a mitigation, not the design.
- **Operations:** more plans means more autoscale settings, alerts and patching to own. Use a single Bicep module so each plan is cheap to stamp.
- **Choose differently when** the 14 apps are tiny and none of them is spiky. Then one dense plan with per-app limits is the right, cheap answer.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on per-app scaling, cap reporting at 2 and keep one plan?
>
> **Quick answer:** It stops reporting from landing on all 12 instances, but the 2 workers that host it still share RAM with motor-quote, so the noisy neighbour stays, just on fewer machines. Plan autoscale also still reacts to plan-wide CPU and memory that the reporting app inflates. Per-app limits control placement; only a separate plan isolates the compute.

> 🔗 **Go deeper:** [Azure App Service in the compute chapter](#azs-compute/h-azure-app-service) · [App Service settings that save you at 2 a.m.](#services-monolith/h-app-service-settings-that-save-you-at-2-a-m)

### Q2. Autoscale flapping during a ticket on-sale

> **Scenario.** A global ticketing marketplace autoscales its App Service plan on CPU above 70%, yet during an on-sale the plan flaps between 6 and 20 instances every 10 minutes and checkout p99 hits 9 s at each scale-in. Why do the rules fight each other, and how do you redesign them?

#### Architectural answer

**1. Root cause / core challenge**

Azure Monitor autoscale has a built-in flapping guard. Before it scales in, it estimates the load on the remaining instances by dividing the total across fewer instances. If that estimate would trip a scale-out rule, it scales in by less or not at all. Do the sum: 20 instances at 25% CPU is 20 × 25 / 6 = 83% on 6 instances. That is above 70%, so a CPU-on-CPU rule pair could not legally drop to 6. The rules must be fighting in one of these ways:

- **Different metrics.** Scale-out uses `CpuPercentage`, but scale-in uses something else, such as requests or `MemoryPercentage`. The guard only checks the metrics in the rules, so it never sees the CPU spike that dropping 14 instances will cause. Microsoft's best-practice guide calls out exactly this pattern.
- **Huge steps.** Rules like "+14" or "ExactCount 20", and "−14" or "ExactCount 6", turn one breach into a 3.3× load jump on each survivor (20 / 6).
- **A lagging signal.** CPU averaged over a 10-minute `timeWindow`, plus a short cooldown, means each decision reacts to the previous swing. That is your 10-minute period.

The p99 of 9 s is the survivors absorbing 3.3× their load at once, with cold connection pools and ARR-affinity sessions re-pinned. CPU then crosses 70%, and the cycle restarts.

How to prove it:

- Export the setting with `az monitor autoscale show` and read the rule metrics and steps.
- Check the autoscale *Run history* tab.
- Query `AzureActivity` for `Microsoft.Insights/AutoscaleSettings/Flapping/Action`. If you see no flapping events at all, that tells you the guard never engaged, which points to the different-metric rules.

**2. Production architectural fix**

1. **Pin capacity for the on-sale (immediate).** Add a fixed-date profile for the sale window with minimum 20 and no aggressive scale-in rule. Fixed-date profiles win over the default profile.
2. **Scale out fast, scale in slow, on the same metric.**
   - Scale out: `CpuPercentage > 70` over 5 minutes, +4 instances, cooldown 5 minutes.
   - Add a second scale-out rule on `HttpQueueLength`, because a queue builds before CPU saturates.
   - Scale in: `CpuPercentage < 40` over 15 minutes, −1 instance, cooldown 15 minutes, plus a matching low-queue rule. Scale-in requires *all* scale-in rules to be true, so the pair stays coherent.
   - The 70 to 40 gap means removing one instance from 20 at 40% gives 40 × 20 / 19 ≈ 42%. That is nowhere near the scale-out line.
3. **Make scale-in gentle.**
   - Turn ARR affinity off so sessions are not tied to an instance that is about to disappear.
   - Turn on health check so new instances are pinged before they take traffic.
   - Keep checkout state in Redis or the database, not in memory.
4. **Consider automatic scaling** (Premium v2 to v4) for this HTTP-driven app. It scales on HTTP load with always-ready instances, and only begins a scale-in review about 5–10 minutes after load stops increasing. Run only one scaling method per plan.
5. **Guardrails.**
   - Set an activity-log alert on `Flapping` and on failed scale actions.
   - Replay the on-sale curve in Azure Load Testing before each big event.
   - Put a virtual waiting room in front of checkout so arrivals are metered.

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
| Slow scale-in (−1 every 15 minutes) | Going from 20 to 6 takes 14 × 15 = 210 minutes. About 14 × 3.5 / 2 ≈ 25 extra instance-hours per sale | Traffic falls off a cliff and cost matters more than p99: use −2 steps with a wider gap |
| Fixed-date minimum of 20 | You pay for 20 even if the sale flops | Sale size is unpredictable: use automatic scaling with always-ready instances |
| Queue-length rule | One more signal to tune per SKU | The app is CPU-bound with no request queueing |

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you are paying for 20 instances for three hours after the sale ends. What do you say?
>
> **Quick answer:** The slow tail costs roughly 25 instance-hours per on-sale. One flapping cycle cost us a 9-second checkout p99 at peak demand, which is lost revenue and refund work. If the tail still matters, shorten the scale-in cooldown only after load tests prove that −1 steps never re-trigger a scale-out.

> 🔗 **Go deeper:** [App Service: affinity off, health check on, autoscale that scales out fast](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast) · [Deep dive: the virtual waiting room](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery)

### Q3. 90 seconds of 503s under automatic scaling

> **Scenario.** After a retail product API moves to App Service automatic scaling, a 40x flash-sale surge still produces 90 seconds of 503s before new instances take traffic. Where is that time going, and which mix of prewarmed instances, minimum instances and application initialisation would you configure?

#### Architectural answer

**1. Root cause / core challenge**

Automatic scaling reacts to load. It does not predict it. The 90 seconds is three costs stacked up:

1. **Detection and allocation.** The platform checks worker health every few seconds, and checks more often under load. It adds instances as requests slow down, at a rate Microsoft describes as roughly one VM every few seconds to a minute, depending on startup time.
2. **A prewarmed buffer of one.** The default prewarmed count is 1. That single instance is ready at once; every instance after it is a cold allocation. A 40x step burns through the buffer in seconds.
3. **App start and a lenient readiness check.** Each new worker must start the runtime, JIT the code, resolve Key Vault references and prime the product cache. On Linux the default warm-up ping is `/robots933456.txt`, and *any* response, even a 404 or 502, counts as ready. So traffic reaches workers that are up but not warm, requests queue on the always-ready instances, and clients get 503s.

There is also a capacity ceiling. Suppose the baseline is 3 instances at 25% CPU. Then 40x the load is 3 × 0.25 × 40 = 30 fully busy instances, or about 43 at a safe 70%. Maximum burst for Premium v2 to v4 is 30. **App Service alone cannot absorb this surge.** Some of the load must be removed before it arrives.

How to prove it:

- Chart `AutomaticScalingInstanceCount` against `Requests` and `Http5xx` at a 1-minute grain.
- In Application Insights, group request duration by `cloud_RoleInstance` to see each instance's slow first minute.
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

1. **Shrink the surge.** Put Azure Front Door in front with caching on product and price GETs (short TTL plus purge on price change). A high edge hit ratio can cut origin load by an order of magnitude. Set the per-app **Maximum scale limit** so the database is protected.
2. **Raise always-ready instances before the sale.** The sale is scheduled, so the pipeline should set always-ready to the expected peak (say 20) 30 minutes before start, then drop it back after. Always-ready is the minimum, and you pay for it.
3. **Raise the prewarmed count modestly**, for example to 2 or 3. That covers the next step beyond always-ready while more instances start. Microsoft says the default of 1 suits most apps, and you are billed per second for prewarmed instances once the always-ready ones are busy.
4. **Make readiness truthful.**
   - Linux: set `WEBSITE_WARMUP_PATH=/health/ready` and `WEBSITE_WARMUP_STATUSES=200`, and keep `WEBSITES_CONTAINER_START_TIME_LIMIT` (default 230 s) above the real start time.
   - Windows: list the heavy paths in the `<applicationInitialization>` element in `web.config`.
   - Point the **health check** at the same endpoint, because App Service pings it on scale-out. Have it return 200 only once caches are primed.
5. **Turn ARR affinity off.** Enabling automatic scaling disables it on existing apps, but check new apps too.
6. **Guardrail.** Replay the 40x curve in Azure Load Testing before each sale, and alert on `Http5xx` above 1% for 2 minutes.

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

- **Always-ready at peak:** the most predictable option, but you pay for 20 instances for the whole window. It only works for scheduled surges.
- **More prewarmed instances:** cheap insurance, but the buffer refills only as instances are used, so it cannot absorb a 40x step on its own.
- **A strict readiness check:** fewer 503s, but slower time-to-traffic, and a broken dependency now blocks scale-out entirely. Keep the readiness check to the essential dependencies.
- **Edge caching:** the biggest win, but stale prices are a business risk. Agree the TTL and purge path with the merchandising owner.

#### Follow-up question and quick answer

> **Follow-up:** Why not set prewarmed instances to 20 and leave always-ready at 3?
>
> **Quick answer:** Prewarmed instances are allocated only once the always-ready instances are active. The buffer is consumed and refilled as the app grows, and Microsoft recommends keeping it at 1 for most apps. A known step change is a capacity-planning problem, so set always-ready ahead of time and keep prewarm as a small cushion.

> 🔗 **Go deeper:** [Autoscaling modes](#sd-scaling/h-autoscaling-modes) · [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)

### Q4. Slot swap that pointed production at staging

> **Scenario.** A retail bank swaps its staging slot into production every night. After one swap, payments fail for 4 minutes with errors showing connections to the staging database. What did the team misunderstand about slot-sticky settings and swap warm-up, and how do you make swaps safe?

#### Architectural answer

**1. Root cause / core challenge**

The team believed that config stays with the slot. In fact, **app settings and connection strings swap with the content by default**. A setting only stays put if its name is marked as a *deployment slot setting*. Most likely, that night's release added a new connection string, such as `PaymentsDb`, on both slots and nobody ticked the sticky box. The swap carried the staging value into production. The 4 minutes was detection plus a swap-back, which warms the instances all over again.

They also misread warm-up. In phase 1 of a swap, App Service applies the *target's sticky* settings to the source and restarts it. It then pings `/` on each instance, or the path in `WEBSITE_SWAP_WARMUP_PING_PATH`, and **any HTTP response counts as warm** unless `WEBSITE_SWAP_WARMUP_PING_STATUSES` says otherwise. The app ran perfectly well against the staging database, so the warm-up passed. Warm-up proves the app is alive. It does not prove the app is correct.

How to prove it:

- Look for `Swap Web App Slots` in the activity log.
- Diff the output of `az webapp config connection-string list` for both slots, and check the `slotSetting` flag on each entry.
- Read the Application Insights dependency telemetry: the SQL `target` changed at the swap minute.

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

1. **Roll back (immediate).** Swap the same two slots again to restore the last known good version. Reconcile in-flight payments: the old instances are recycled at the end of a swap, and long-running work on them is abandoned. So payment processing must be idempotent, keyed by the payment ID.
2. **Declare stickiness in code, not by clicking in the portal.** Keep the sticky list in Bicep as `slotConfigNames` on the parent app. Include every environment-bound name: database, Key Vault URI, Service Bus namespace, App Configuration label and `EXPECTED_ENVIRONMENT`.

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

3. **Make warm-up a correctness gate.**
   - Set `WEBSITE_SWAP_WARMUP_PING_PATH=/health/ready` and `WEBSITE_SWAP_WARMUP_PING_STATUSES=200`.
   - Have `/health/ready` read an environment marker row from the database it is connected to and compare it with the sticky `EXPECTED_ENVIRONMENT`. If they differ, return 503.
   - A non-listed status stops the swap. Each warm-up request waits up to 90 seconds and is retried up to five times.
4. **Use swap with preview.** Phase 1 pauses with staging running on production's sticky settings. The pipeline runs smoke tests against the staging host name, then completes or resets the swap. It cannot be used if App Service authentication is enabled on either slot.
5. **Give each slot its own identity.** Managed identities are not swapped. Grant the staging identity no access to the production vault or database, so a mis-wired setting fails closed.
6. **Guardrail.** Add a pipeline check that fails the release if any setting matching `*Db|*Uri|*Namespace` is missing from `slotConfigNames`.

**3. Key trade-offs**

- **Swap with preview** adds a manual or scripted pause of several minutes to each release, which is worth it for a payments path.
- **A strict readiness gate** blocks swaps when the database is degraded. Accept that: it is better to block a release than to swap into a broken dependency.
- **Separate identities per slot** mean more role assignments to manage, and phase-1 validation must use the production slot's settings, not its identity.
- **Choose differently** for stateless marketing sites, where a plain auto swap is enough.

#### Follow-up question and quick answer

> **Follow-up:** Should the staging slot ever point at a staging database?
>
> **Quick answer:** Not in a swap model. After phase 1 the slot runs with production's settings anyway, so it is a release vehicle, not a test environment. Functional testing belongs in a separate pre-production app and plan. Schema changes must follow expand-contract so the old and new code both work against the production database during the swap.

> 🔗 **Go deeper:** [What are App Service deployment slots?](#services-interview-junior/h-q16-what-are-app-service-deployment-slots-and-how-do-they-enable-zero-downtime-deploys) · [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green) · [The database: where zero downtime goes to die](#services-deployments/h-the-database-where-zero-downtime-goes-to-die)

### Q5. Scale out or move to Premium v4

> **Scenario.** A SaaS vendor's in-process document-rendering service is memory-bound at 85% on Premium v3. Do you scale out to 30 small instances or move to fewer Premium v4 instances with NVMe local storage? Which do you pick, and what evidence would change your mind?

#### Architectural answer

**1. Root cause / core challenge**

Be clear about which kind of memory problem this is. Scaling out lowers **concurrency per instance**. It does nothing for the **peak memory of a single render**. If a 400-page PDF needs 3 GB in-process, a 4 GB instance still falls over, however many of them you run.

The proposal also has hidden costs:

- **No headroom.** Thirty is the maximum scale-out for Premium v2, v3 and v4. Running at the limit leaves nothing for a spike.
- **Fixed overhead.** Every instance pays a baseline for the OS, the runtime and the app. Example: today's 10 × P1v3 (8 GB) is 80 GB at 85%, so about 68 GB is in use. Thirty P0v3 (4 GB) give 120 GB, but with an illustrative 1.5 GB baseline each, 45 GB goes on overhead. Five P2mv4 (4 vCPU, 32 GB) give 160 GB with about 7.5 GB of overhead.
- **Proactive auto-heal.** On Windows, an instance above 90% memory for 30 seconds gets an overlapping restart. At 85% you are one large document away from that.

How to prove it:

- Capture the distribution of peak memory per render, by document size and type: log private bytes before and after each job.
- Separate the managed heap from native memory with `dotnet-counters` and a `dotnet-gcdump`.
- Watch `MemoryPercentage` per instance next to render concurrency.

**2. Production architectural fix**

My pick: **fewer, larger, memory-optimised instances, with bounded concurrency.** Use Pmv4 where it is available, and Pmv3 as the fallback.

1. **Quick win (today).** Scale up from P1v3 to P1mv3: the same 2 vCPU with 16 GB instead of 8. It is normally an in-place scale-up within Premium v3, so you buy time without a migration. Check that your deployment unit offers Pmv3 first.
2. **Bound concurrency in code.** Use a `SemaphoreSlim` sized as (instance RAM − baseline) ÷ p99 render peak. On 32 GB with a 2 GB p99 peak, that is about 14 concurrent renders. Requests over the limit queue, or return 429 so the caller retries.
3. **Spill to local disk, not RAM.** Stream page images and fonts to temp storage instead of holding whole documents in memory. Pv4's NVMe-backed temporary storage makes this cheap. It is wiped on restart, so treat it as scratch space only.
4. **Move to Premium v4.**
   - Check availability with `az appservice list-locations --sku P2MV4`.
   - If the current webspace cannot take Pv4, create a new plan in a new resource group and redeploy.
   - **Pv4 has no stable outbound IPs.** If partners allowlist your egress, add NAT Gateway first.
   - Microsoft advises scaling Pv4 out in steps of two or fewer instances per request.
5. **Size it.** For example, 5 × P2mv4 across zones in UK South, which supports Pv4 with availability zones. Autoscale on `MemoryPercentage` with the same metric for scale-out and scale-in.
6. **Guardrails.**
   - Alert at 75% memory for any single instance.
   - Add an auto-heal rule that dumps memory before recycling.
   - Run a monthly load test that reports cost per 1,000 renders.

**3. Key trade-offs**

| Option | Wins | Loses |
|---|---|---|
| 30 small Pv3 | Small blast radius per instance | At the 30 limit, high overhead, large documents still fail |
| P1mv3 scale-up | Fastest, same plan | No CPU gain, no NVMe |
| Fewer Pmv4 | Lowest overhead, NVMe scratch, Microsoft reports over 25% better performance than Pmv3 | Bigger blast radius per instance, migration, NAT Gateway for stable egress |

**Evidence that would change my mind:**

- The p99 render peak is small (under 500 MB) and the pressure is just concurrency. Then scale out, but on medium SKUs, not 30 tiny ones.
- The service makes heavy outbound calls to allowlisting partners and NAT Gateway is not approved. Then stay on Pmv3.
- Renders are bursty and asynchronous. Then a queue with Container Apps jobs beats always-on App Service.

#### Follow-up question and quick answer

> **Follow-up:** The renderer leaks about 50 MB an hour. Does a bigger instance fix that?
>
> **Quick answer:** No. It only stretches the time until auto-heal recycles the instance, and it hides the leak from your alerts. Take two `dotnet-gcdump` snapshots an hour apart, diff the retained types, and fix the root (often cached fonts or undisposed native handles). Until then, schedule a rolling restart behind health check.

> 🔗 **Go deeper:** [The Master Compute Decision Matrix](#azs-compute/h-the-master-compute-decision-matrix) · [Egress: NAT Gateway, SNAT and default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q6. VNet integration subnet caps scale out

> **Scenario.** A public-sector benefits portal cannot scale beyond 9 instances on deadline day, and the activity log shows failed scale operations even though its tier allows far more. The plan uses regional VNet integration on a /28 subnet. What is the hidden limit, and how do you fix it without downtime?

#### Architectural answer

**1. Root cause / core challenge**

The ceiling is IP addresses, not compute. Regional VNet integration mounts a virtual interface on every plan instance, and each instance takes one address from the delegated subnet. A /28 has 16 addresses. Azure reserves 5, leaving 11. At 9 instances, only 2 are free.

Those 2 are not really spare. Microsoft Learn says platform upgrades need free addresses. It also says addresses can take a while to be released after scale operations (up to 12 hours in rare cases), so a day of autoscale flapping uses up the headroom. The worst trap is scaling **up** to a bigger SKU. That temporarily doubles the plan's IP use while new instances come online: 9 × 2 = 18, which is more than 11, so it fails as well.

The subnet cannot be resized after it is assigned, so there is no quick in-place fix.

How to prove it:
- In the activity log, filter on failed `Microsoft.Web/serverfarms/write` operations and read the error detail.
- Check the run history of the autoscale setting.
- Run `az network vnet subnet show --query addressPrefix` against the integration subnet.
- Look at the subnet's address usage on the plan's **Networking > VNet integration** blade.

**2. Production architectural fix**

1. **Stop the bleeding (deadline day).**
   - Don't scale up.
   - Freeze scale-in. Set a long scale-in cool-down or a minimum of 9, so addresses stop churning.
   - Cut the load each instance carries. Cache static and eligibility-rule pages at Azure Front Door. Put non-urgent submissions on a Service Bus queue and process them later.
2. **Build a correctly sized subnet.**
   - Create a new subnet, at least /26 (64 − 5 = 59 usable). Microsoft Learn says a /26 covers the maximum scale of one multitenant plan, which follows its "double your planned maximum" rule.
   - If several plans will share the subnet through multi-plan subnet join (MPSJ), /26 is the minimum, so go larger.
   - Delegate the subnet to `Microsoft.Web/serverFarms`.
   - Give it the **same** NSG, route table and NAT gateway as the old subnet.
3. **Move without a restart window.** Two documented facts make this awkward:
   - Moving the integration restarts the app.
   - VNet integration is **not** swapped with deployment slots.
   
   So do a parallel-stamp cutover:
   - Create plan B on the new subnet and deploy the same build.
   - Warm it up and add it as a second origin in the existing Front Door or Application Gateway.
   - Shift weight from 10% to 50% to 100%, then drain and delete plan A.
4. **Fix downstream allow-lists.** Anything that trusts the old subnet's range must also trust the new one. That includes SQL virtual network rules, storage firewalls with service endpoints and on-premises firewall rules. This is the second-order outage that teams miss.
5. **Add guardrails.**
   - Add an IaC lint rule or Azure Policy that rejects `Microsoft.Web/serverFarms`-delegated subnets smaller than /26.
   - Track integration subnets in your IPAM.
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
| Parallel stamp behind Front Door | Double plan cost for hours, plus pipeline work | Zero downtime is a hard requirement |
| Re-point the integration in a quiet window | One restart | A low-traffic window exists |
| One big MPSJ subnet for many plans | Bigger blast radius if the subnet or NSG is misconfigured | Many small plans and tight address space |
| Oversize every subnet (/24) | Wastes address space in a hub-spoke design | Rarely; /26 per plan is the documented sizing |

#### Follow-up question and quick answer

> **Follow-up:** Why not give every App Service plan a /24 so this can never happen again?
>
> **Quick answer:** Address space in a hub-spoke estate is finite and shared with on-premises ranges. A /24 per plan wastes about 190 addresses that a /26 would not use. Size each plan's subnet at /26 (double the maximum scale). Use MPSJ with a /25 or larger only when you deliberately share a subnet across several plans, and record it in IPAM.

> 🔗 **Go deeper:** [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [The subnet with no addresses left](#az-hub-spoke/h-wednesday-11-30-the-subnet-with-no-addresses-left) · [NAT Gateway and SNAT](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q7. Exposed Kudu site and basic-auth publishing

> **Scenario.** A penetration test of a clinic-booking app finds the Kudu SCM site reachable from the internet with basic-auth publishing credentials enabled, even though the main site sits behind a private endpoint. What is your remediation plan, and how do you keep CI/CD deployments working afterwards?

#### Architectural answer

**1. Root cause / core challenge**

A private endpoint adds a private way in. It does not close the public one unless you tell it to. App Service has two sites behind the default public endpoint: the main site and the advanced tools site (SCM, also called Kudu). Each site has its own access restriction rules and its own action for traffic that matches no rule.

The usual chain of events:
1. IaC sets `publicNetworkAccess` to `Enabled`. With no value set, a private endpoint would have turned public access off.
2. Someone locks down the main site with rules.
3. The SCM site has no rules and "use main site rules" is unticked, so its unmatched action is effectively allow.
4. SCM basic auth is still on, so anyone holding the publish profile can reach Kudu and Web Deploy from the internet.

Kudu means code execution, so a leaked publish profile is enough to take over the app.

How to prove it:
- Read `publicNetworkAccess`, `scmIpSecurityRestrictions`, `scmIpSecurityRestrictionsUseMain` and `scmIpSecurityRestrictionsDefaultAction` from `az webapp config show`.
- Query the `basicPublishingCredentialsPolicies/scm` and `/ftp` resources.
- Check every slot as well. Slots have their own SCM hostnames, and private endpoints are not cloned across slots.

**2. Production architectural fix**

1. **Contain it in hours, not days.**
   - Set the SCM unmatched action to `Deny`.
   - Turn off SCM and FTP basic auth on the app and on every slot, with `az resource update ... --resource-type basicPublishingCredentialsPolicies --name scm --set properties.allow=false`, then the same with `ftp`.
   - Reset the publish profile, because it has been exposed.
2. **Assess the exposure.** This is a clinic, so treat it as a possible patient-data incident.
   - Send `AppServiceAuditLogs` to Log Analytics. It logs successful and attempted FTP and Web Deploy logins with the client address.
   - Look for logins from outside your build agents during the exposure window.
   - If you find any, start the incident process.
3. **Close the public path for good.**
   - Set `publicNetworkAccess` to `Disabled`, which closes the default endpoint for both the main and SCM sites.
   - Check that the private DNS zone `privatelink.azurewebsites.net` has the `<app>.scm.privatelink` record. A zone group adds it for you.
   - Disable FTP completely (`ftpsState: Disabled`). FTP uses the public inbound address and is not supported over a private endpoint.
4. **Deploy with Entra ID, not passwords.**
   - Create a user-assigned identity or app registration with a federated credential for the repository and environment.
   - Grant it **Website Contributor** scoped to the app only.
   - In the workflow, use `azure/login@v2` with `client-id`, `tenant-id` and `subscription-id` and `permissions: id-token: write`, then `azure/webapps-deploy@v3`.
   - From Azure CLI 2.48.1, `az webapp deploy` falls back to Entra ID automatically.
   - Azure Pipelines with the `AzureWebApp` task keeps working.
5. **Make the runner reach the private SCM endpoint.**
   - GitHub-hosted runners cannot reach a private SCM endpoint. Use self-hosted runners or Managed DevOps Pools agents inside the VNet, or GitHub's Azure private networking for hosted runners (check the current docs for your plan).
6. **Add guardrails.**
   - Assign the built-in audit and remediation policies for SCM and FTP basic auth, for apps and slots.
   - Add a policy that requires public network access to be disabled (check the current built-in name).
   - Create a custom role with `NotActions` on `Microsoft.Web/sites/basicPublishingCredentialsPolicies/Write` and the slot equivalent, so nobody quietly turns basic auth back on.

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

- **Self-hosted agents.** Patching, scaling and hardening the agents is now your job. In return, deployment traffic never leaves the VNet.
- **Public access disabled.** Partners and testers now need VPN or Bastion access. Ad hoc debugging gets slower, which is the point.
- **OIDC federation.** It needs one credential per repo, branch or environment subject. It removes stored secrets entirely.
- **Entra-only Kudu.** Some legacy tools stop working: FTP clients, local Git and Bitbucket integration. Budget migration time for them.

#### Follow-up question and quick answer

> **Follow-up:** A vendor engineer needs Kudu for a one-off diagnosis next week. How do you allow it without undoing all this?
>
> **Quick answer:** Give an eligible, time-boxed Website Contributor assignment through Privileged Identity Management, scoped to that one app. The vendor connects from a jump host or Azure Bastion in the VNet, through the private endpoint, and signs in with Entra ID. `AppServiceAuditLogs` and activity logs record the session, and the access expires on its own.

> 🔗 **Go deeper:** [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [GitHub Actions with OIDC](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply)

### Q8. Moving 40 apps to Key Vault references

> **Scenario.** An education platform keeps storage keys and a payment partner's API secret as plain app settings on 40 App Service apps, and an auditor shows that any Contributor can read them. How do you move to managed identity and Key Vault references, and what breaks if you sequence the rollout wrongly?

#### Architectural answer

**1. Root cause / core challenge**

App settings are encrypted at rest, but they are not access-controlled secrets. Microsoft Learn says Owner, Contributor and Website Contributor can all read the values. So every Contributor on 40 apps holds the payment secret and full-control storage keys.

There are two different problems:
- **The storage keys should not exist at all.** Replace them with managed identity and data-plane RBAC.
- **The payment secret must exist.** It belongs in Key Vault, surfaced through a Key Vault reference.

The hard part is ordering. A Key Vault reference that cannot be resolved does not fail loudly. App Service passes the literal `@Microsoft.KeyVault(...)` string to your code. The payment client sends that string as the API key and gets a 401 at checkout.

How to prove the current exposure and progress:
- List settings whose names match `Key|Secret|ConnectionString` with Azure Resource Graph or `az webapp config appsettings list` across the 40 apps.
- Check each reference's resolution status. You can see it in the portal setting editor or with the **Key Vault Application Settings Diagnostics** detector.

**2. Production architectural fix**

1. **Identity first, then role, then reference.**
   - Use one user-assigned identity per app group. Set it as `keyVaultReferenceIdentity` on **every slot**.
   - Managed identities are not swapped. If only production's identity can read the vault, the reference passes validation in staging and then breaks in production after the swap.
   - Grant **Key Vault Secrets User**, scoped to the individual secret or vault.
   - Allow a few minutes for the role assignment to take effect before you switch settings.
2. **Fix the network path before the reference.**
   - If the vault is behind a private endpoint, Linux apps need `vnetRouteAllEnabled`.
   - The vault log will show a 403 from the public IP followed by a successful read over the private path. Microsoft documents this as expected.
3. **Change settings through a slot, in waves.**
   - Every app-setting change restarts the app, and every restart fetches all references again.
   - Put the reference in the staging slot and confirm it resolves. Then swap.
   - Afterwards, mark environment-specific references as slot settings in both slots.
   - Roll out 5 to 10 apps per wave so 40 restarts don't hit vault throttling at once (check the current Key Vault limits).
4. **Remove the storage keys entirely.**
   - Change the code to use `DefaultAzureCredential` with **Storage Blob Data Reader** or **Storage Blob Data Contributor**.
   - Before disabling Shared Key, query `StorageBlobLogs | where AuthenticationType == "AccountKey"` to find anything still using keys: storage mounts, account SAS, old jobs.
   - Then rotate both keys, because they leaked, and set `allowSharedKeyAccess=false`.
5. **Plan secret rotation.**
   - A reference without a version picks up a new secret version within 24 hours, because App Service caches the value.
   - Ask the payment partner for a two-secret overlap, or call `POST .../config/configreferences/appsettings/refresh` after each rotation.
6. **Add guardrails.**
   - An Azure Policy audit for settings that look like secrets.
   - Website Contributor only for pipeline identities, and Privileged Identity Management for humans on production.
   - SCM basic auth disabled (see Q7). Anyone who can deploy code can still read the secret through the app's identity.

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
| Key Vault reference | No code change, central audit | Up to 24 hours of staleness, a restart per change, literal string on failure |
| Key Vault SDK in code | Instant rotation, explicit errors | Code change and resilience work in 40 apps |
| Managed identity to storage | Nothing secret left to leak | Code change; must hunt down every Shared Key consumer |
| Shared user-assigned identity | Simple to grant, works before the app exists | Bigger blast radius than one identity per app |

#### Follow-up question and quick answer

> **Follow-up:** The Application Insights connection string is in the same list. Do you move it to Key Vault too?
>
> **Quick answer:** No. Microsoft does not treat it as a secret, and putting it behind a Key Vault reference stops the portal from showing the app's telemetry. Leave it as a plain setting, and protect ingestion with Entra-authenticated ingestion if spoofed telemetry is a concern.

> 🔗 **Go deeper:** [Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [Tokens are cached](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes) · [Entra auth to data services](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

### Q9. Health check evicting healthy instances

> **Scenario.** A streaming service's catalogue app on Linux App Service has instances replaced every few hours at peak, with no exceptions in its logs. Its health check endpoint also pings the database. What do you suspect, and how do you stop one sick dependency from evicting every healthy instance?

#### Architectural answer

**1. Root cause / core challenge**

The health check is measuring the database, but App Service acts on the **instance**. This is how the feature works:
- It pings the path on every instance every minute.
- After 10 failures in a row (the default for `WEBSITE_HEALTHCHECK_MAXPINGFAILURES`), it takes the instance out of the load balancer.
- A response slower than one minute counts as a failure.
- If the instance stays unhealthy for an hour, App Service replaces it. That happens at most once per hour and three times per day per plan.
- If every instance is unhealthy, none is removed, but replacement still happens.

At peak the database slows down, so the health endpoint's database ping times out on the busiest instances. Up to 50% of instances are removed (the default `WEBSITE_HEALTHCHECK_MAXUNHEALTHYWORKERPERCENT`). The survivors then carry double load, slow down and fail too. An hour later a fresh instance arrives with a cold connection pool and cache, and the cycle repeats. That matches "replaced every few hours".

There are no exceptions because health check requests are sent internally and don't appear in web server logs, and the endpoint catches its own failure and returns 503.

How to prove it:
- Look at the **Health check status** metric split by instance.
- Use the Health Check detector in **Diagnose and solve problems**.
- Run this query against Application Insights:

```kusto
AppRequests
| where Url endswith "/health"
| summarize Fails = countif(Success == false), P95 = percentile(DurationMs, 95)
    by AppRoleInstance, bin(TimeGenerated, 5m)
```

If the failures line up with database latency, and the set of `AppRoleInstance` values changes about an hour after each spike, the case is proven.

**2. Production architectural fix**

1. **Stop the churn.**
   - Point Health check at a shallow liveness path.
   - Set `WEBSITE_HEALTHCHECK_MAXUNHEALTHYWORKERPERCENT` lower, for example 25. This limits how many instances can be removed at once.
   - Both changes restart the app. Health check configuration is **not** slot-specific and moves with the swap, so make the changes in the staging slot and swap.
2. **Separate liveness from dependency health.**
   - `/health` answers only "is this process able to serve?": it is responsive, the thread pool isn't starved and it has finished warming up.
   - `/health/deep` checks the database with a 2-second timeout. It returns `Degraded` (HTTP 200) and is used for alerting and availability tests, not for eviction.
   - Microsoft Learn suggests checking critical dependencies. Apply that only to failures **specific to one instance**, such as a broken outbound route or a poisoned local pool. Never apply it to a dependency that every instance shares, because replacing instances cannot fix a shared database.
3. **Protect the request path.**
   - Put a circuit breaker and short timeouts on database calls, so request threads fail fast instead of piling up.
   - Serve stale catalogue data from cache while the database is degraded.
4. **Add guardrails.**
   - Alert when the Health check status metric drops below 100%, and when instances are replaced.
   - Keep `MAXPINGFAILURES` at 10 so short database blips don't cause evictions.
   - Inject database latency in pre-production with Azure Chaos Studio and confirm that nothing is evicted.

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

- **Shallow liveness** keeps a genuinely broken instance in rotation a little longer, unless you add checks for instance-specific faults.
- **A lower eviction cap** protects capacity during shared outages, but bad instances get removed more slowly.
- **Fewer evictions** make the database's own health more visible, so you need good alerting on `/health/deep`.
- **A single instance** gets none of the rerouting benefit. Run at least two.

#### Follow-up question and quick answer

> **Follow-up:** Microsoft's own guidance says the health path should check the database. Are you contradicting it?
>
> **Quick answer:** No, I'm narrowing it. Check what one instance can get wrong on its own, such as its route, DNS or local pool, with tight timeouts. Report the health of shared dependencies as `Degraded`, because evicting instances cannot fix a database that every instance depends on.

> 🔗 **Go deeper:** [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness) · [Health Endpoint Monitoring pattern](#dp-ops-security/h-pattern-health-endpoint-monitoring) · [App Service: affinity off, health check on](#sd-scaling/h-app-service-affinity-off-health-check-on-autoscale-that-scales-out-fast)

### Q10. ARR affinity pins traffic to one instance

> **Scenario.** After a mobile client release, one of 8 App Service instances behind a logistics tracking API runs at 95% CPU while the other 7 idle. Adding instances changes nothing. What is the root cause, and what do you change in ARR affinity and client connection behaviour?

#### Architectural answer

**1. Root cause / core challenge**

App Service session affinity (ARR affinity) sets an `ARRAffinity` cookie on the first response. After that, the front end sends every request that carries the cookie to the same instance.

That is harmless when each device gets its own cookie from whichever instance served it first. It becomes a single point of overload when clients **share one cookie value**. The new mobile release almost certainly replays a fixed cookie. Typical causes:
- A default `Cookie` header captured during testing and shipped in the build.
- A cookie store shared through a bootstrap call.

Either way, all devices present the same instance's cookie. That also explains why scaling out does nothing: new instances only receive requests that don't carry a valid affinity cookie, and there are almost none.

How to prove it with App Service HTTP logs:

```kusto
AppServiceHTTPLogs
| where TimeGenerated > ago(1h)
| extend Affinity = extract(@"ARRAffinity=([0-9a-f]+)", 1, Cookie)
| summarize Requests = count(), Devices = dcount(CIp), Agents = dcount(UserAgent)
    by ComputerName, Affinity
| order by Requests desc
```

If one `Affinity` value carries most requests from thousands of client addresses, all with the new app version in `UserAgent`, the case is proven.

**2. Production architectural fix**

1. **Turn affinity off.**
   - Microsoft Learn says session affinity can be **Off** for stateless apps. A tracking API with bearer tokens should be stateless.
   - Run `az webapp update -g rg-track -n api-tracking --client-affinity-enabled false`.
   - Check for hidden state first: in-memory session, per-instance caches that must stay consistent, or SignalR connections. Move them to Redis or Azure SignalR Service.
   - Apply the change in a quiet period or through a slot, because configuration changes restart the app.
2. **Fix the client.**
   - Ship a hotfix that stops sending cookies to the API host. Use a cookie-less session; API identity travels in the `Authorization` header.
   - Until most users have updated, turning affinity off already makes the server ignore the stale cookie.
3. **Keep connection reuse, but put a limit on it.**
   - Reusing one HTTP client per app is right for TLS cost, latency and battery.
   - Do cap the pooled connection lifetime, for example `SocketsHttpHandler.PooledConnectionLifetime` of a few minutes in .NET MAUI clients. This matters if any hop on the path balances per connection rather than per request, such as an NVA or an L4 load balancer.
   - Add jittered exponential backoff so a fleet of phones doesn't retry in lockstep after a blip.
4. **If Front Door or Application Gateway sits in front,** keep its own session affinity off as well. Turn on **Session affinity proxy** only if you genuinely need affinity through a reverse proxy on the default hostname.
5. **Add guardrails.**
   - Run a pipeline check, such as PSRule's `Azure.AppService.ARRAffinity` rule, that fails stateful-by-default templates.
   - Alert on per-instance CPU skew: the plan's `CpuPercentage` split by instance, with max minus average above an illustrative 40 points for 10 minutes.
   - Load test with real client builds, not synthetic tools that ignore cookies.

**3. Key trade-offs**

| Change | Benefit | Cost or risk |
|---|---|---|
| Affinity off | Even spread; scale-out works at once | Breaks any hidden in-memory state |
| Externalised state (Redis) | Any instance can serve any request | Extra hop, a few milliseconds, and another service to run |
| Capped connection lifetime | Rebalances after scale-out | Extra TLS handshakes; keep the cap in minutes, not seconds |
| Client hotfix | Removes the cause | App-store rollout lag means the server-side fix must come first |

#### Follow-up question and quick answer

> **Follow-up:** Product says the shipment-booking wizard needs sticky sessions. Now what?
>
> **Quick answer:** Store wizard state in Azure Managed Redis or Cosmos DB, keyed by a draft ID carried in the request, so any instance can resume it. If one legacy flow truly needs affinity, isolate it in its own app with affinity on, so the high-volume tracking API stays stateless.

> 🔗 **Go deeper:** [Sticky sessions and why they hurt](#sd-scaling/h-sticky-sessions-how-they-work-and-why-they-hurt) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly)

### Q11. ASE v3 versus multi-tenant Premium v4

> **Scenario.** A telecom self-care portal runs on App Service Environment v3 purely for network isolation, at 20% utilisation and a cost the CFO now questions. Would you move it to multi-tenant Premium v4 with private endpoints and VNet integration, and which compliance or scale facts would stop you?

#### Architectural answer

**1. Root cause / core challenge**

The portal bought a whole single-tenant stamp to get one property: no public exposure. Microsoft's own comparison page now says plainly that private inbound access alone does not require App Service Environment v3. Multi-tenant App Service gives private ingress through a private endpoint with public network access disabled, and private egress through VNet integration. So the real question is not "is multi-tenant secure enough?" but "is there any ASE-only capability the portal actually depends on?"

The cost problem has two parts. ASE v3 bills per Isolated v2 instance, and an empty environment is still billed as one Windows I1v2. At 20% utilisation, you are paying for roughly five times the compute you use.

To prove the case, take these steps:

- Pull 30 days of `CpuPercentage` and `MemoryPercentage` per App Service plan from Azure Monitor, at the p95, not the average.
- List every ASE-level setting in use: custom domain suffix, cluster settings such as TLS cipher order, the upgrade preference, and private-CA root certificates.
- Ask compliance for the exact wording of the control the ASE was bought to satisfy.

**2. Production architectural fix**

1. **Run the stop-list first.** Each item below is a hard blocker, so you stay on ASE if any one applies:
   - The control literally requires single-tenant supporting infrastructure, or hardware isolation. Only ASE v3 offers dedicated hosts.
   - Any plan needs more than **30 instances**. That is the multi-tenant per-plan cap, and it can't be raised. ASE v3 allows 100 per plan and 200 per environment.
   - Inbound TLS uses certificates from a **private CA**, or code-deployed apps present private-CA client certificates outbound.
   - Auditors require NSG blocking of non-HTTP platform ports such as FTP, Web Deploy (8172) and remote debugging. Multi-tenant can't block these at the network.
   - The portal uses a custom domain that resolves only on private DNS. Multi-tenant needs public DNS for domain verification.
   - A change-freeze policy needs the ASE **manual upgrade preference**.
2. **Check egress.** Premium v4 has **no stable outbound IPs**: the portal shows "Dynamic". If billing or CRM systems allowlist the portal's IPs, add a NAT Gateway on the integration subnet. Also compare SNAT ports: 128 per instance on multi-tenant, against 256 to 1,024 on ASE v3.
3. **Right-size on paper (illustrative arithmetic).**
   - Today: 8 × I2v2 (4 vCPU each) = 32 vCPU. At 20% that is about 6.4 vCPU busy.
   - Target 60% at peak: 6.4 / 0.6 ≈ 10.7 vCPU, so three 4-vCPU Pv4 instances (12 vCPU), spread across zones.
   - Pv4 runs on newer processors, so validate this with a load test rather than trusting the percentages.
4. **Build alongside, then cut over.** This is not an in-place conversion. Create a new Pv4 plan in a **new resource group**, so that it lands on a deployment unit that supports Pv4. Then:
   - Add a private endpoint (group `sites`) and set `publicNetworkAccess=Disabled`.
   - Add VNet integration on a dedicated `/26`, which covers a single multi-tenant plan at maximum scale, with route-all enabled.
   - Link the private DNS zone `privatelink.azurewebsites.net`.
   - Repoint the Application Gateway backend, and run both stacks in parallel for one billing cycle.
5. **Guardrail.** In an ASE, network controls sit outside the app. In multi-tenant they are per-app settings that anyone with Contributor can flip. Use Azure Policy to deny `publicNetworkAccess != Disabled` and to require VNet integration.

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

| Dimension | Stay on ASE v3 | Move to Pv4 + PE + VNet integration |
|---|---|---|
| Cost shape | Per Iv2 instance; minimum of one I1v2 even when empty | Per Pv4 instance, plus private endpoint and NAT Gateway charges |
| Scale | 100 per plan, slower scale-out | 30 per plan (hard cap), faster scale-out |
| Controls | Environment-wide, outside the app | Per app, so it needs Policy |
| Egress | Predictable | Dynamic on Pv4, so NAT Gateway is needed for allowlists |

Choose differently when one ASE hosts many workloads. A well-packed ASE amortises its cost. The fix for a near-empty ASE is to consolidate other workloads into it, not to leave it.

#### Follow-up question and quick answer

> **Follow-up:** The security team says that a shared front end means another tenant's traffic touches our requests. Is that a valid objection?
>
> **Quick answer:** Partly. Workers in a Basic-or-higher plan are dedicated to you, but the front ends and file servers are shared. If the control names shared supporting infrastructure, that is exactly the line where the comparison page says ASE v3 is the right choice. Otherwise, end-to-end TLS (encryption from the front end to the worker) and private endpoints meet "no public exposure", so ask for the control's text before you decide.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Azure App Service](#azs-compute/h-azure-app-service)

## Azure Functions hosting: cold starts, Consumption, Flex Consumption and Premium (Q12–Q23)

### Q12. Cold start anatomy on Windows Consumption

> **Scenario.** A card issuer's fraud-alert function on Windows Consumption takes 6–11 s to answer the first request after quiet periods, breaching a 2 s SLA for overnight alerts. Walk me through every contributor to that cold start, and which ones you can remove without changing plan.

#### Architectural answer

**1. Root cause / core challenge**

Windows Consumption scales to zero after a few idle minutes, and Microsoft documents no cold-start mitigation for it. The 6–11 s is not one delay but a chain of them. The platform takes a pre-warmed placeholder and specialises it: it mounts your content and applies your settings, including Key Vault references. Then the Functions host loads extensions and indexes functions. Next, the .NET isolated worker starts and JIT-compiles. Your `Program.cs` builds the DI container. Finally, the first request pays for token acquisition and TLS handshakes, plus a SQL login, to every dependency.

Each instance gets about 1.5 GB and one CPU, so heavy start-up code is CPU-bound on a single core.

To prove which link dominates:

- Read the host's start-up lines in `traces` for each new instance; the exact message text is shape only, so check the current docs.
- Correlate the first `requests` row per `cloud_RoleInstance` with its `dependencies`.
- Check whether the database is a serverless Azure SQL database that auto-pauses overnight. Its resume is a second cold start hidden behind the first.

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

Without changing plan, attack each link in order of payoff:

1. **Turn on the platform's .NET optimisations.** Set `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`. Make `netFrameworkVersion` match the target framework (.NET 8 or later) and run the app as 64-bit. Microsoft warns that a mismatch here can stop the app from starting, so test in a non-production slot first.
2. **Compile ReadyToRun** with `<PublishReadyToRun>true</PublishReadyToRun>` and `<RuntimeIdentifier>win-x64</RuntimeIdentifier>`. This removes most JIT work. Keep the worker SDK current: `Microsoft.Azure.Functions.Worker` 1.19.0 or later, plus the `Microsoft.AspNetCore.App` framework reference.
3. **Run from package** with `WEBSITE_RUN_FROM_PACKAGE=1`. A single mounted zip beats thousands of small files over the content share. Trim the package by removing unused extensions and analysers.
4. **Make start-up cheap.**
   - Register `SqlConnection` factories, the Key Vault client and the HTTP clients as singletons, created lazily.
   - Move model loading and warm-up queries out of `Program.cs`.
   - Replace start-time Key Vault calls with Key Vault references, or fetch them on first use with a cache.
5. **Remove the hidden second cold start.** If the alert path reads an auto-pausing serverless database, disable auto-pause or move that database to provisioned compute. A resume can eat the whole budget; check the current docs for typical resume times.
6. **Keep-warm, honestly labelled.** A timer trigger in the same app, firing every few minutes, usually stops the app idling to zero. It costs a few thousand cheap executions a month. It is a hack: it warms only one instance, gives no guarantee, and does nothing for scale-out instances.

```bash
az functionapp config appsettings set -g rg-fraud -n fn-fraud \
  --settings WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1 WEBSITE_RUN_FROM_PACKAGE=1
az functionapp config set -g rg-fraud -n fn-fraud \
  --net-framework-version <target-version> --use-32bit-worker-process false   # version string format: check the current docs
```

**What you can't remove on this plan:** placeholder specialisation, worker process start, and the first TLS handshake and SQL login. You can only shrink them. If p99 must hold under 2 s every night, the durable fix is a plan with pre-provisioned capacity: Flex Consumption always-ready, or Premium always-ready. That is a plan change, so take it to the business as a cost decision.

**3. Key trade-offs**

- **Placeholders and ReadyToRun.** Both are free. ReadyToRun makes the package bigger, and it ties the build to a runtime identifier, so a 32-bit or 64-bit mismatch fails at start-up.
- **Keep-warm timer.** It is close to free, but it masks the problem and won't survive a platform recycle or a second instance.
- **Disabling SQL auto-pause.** It turns a per-second bill into an always-on baseline for that database.
- **Changing plan.** It is the only guarantee. Weigh a small always-on baseline against an SLA penalty or a missed fraud alert.

#### Follow-up question and quick answer

> **Follow-up:** After all this, the first request takes 1.8 s, but when two alerts arrive together, the second takes 7 s. Why?
>
> **Quick answer:** The concurrent request triggered a scale-out, or landed while the worker was still initialising, so it paid a fresh cold start on a new instance. Keep-warm tricks only ever cover one instance. Only always-ready or pre-warmed capacity covers bursts, and that means changing plan.

> 🔗 **Go deeper:** [Azure Functions: the taxi](#services-compute/h-2-azure-functions-the-taxi) · [Azure Functions](#azs-compute/h-azure-functions)

### Q13. Triage 120 Linux Consumption apps

> **Scenario.** A UK retailer has 120 function apps on Linux Consumption, which gets no new features after 2025-09-30 and retires after 2028-09-30. How do you triage which apps move to Flex Consumption, which to Elastic Premium and which to a dedicated plan, and what breaks in each move?

#### Architectural answer

**1. Root cause / core challenge**

This is a portfolio problem, not 120 separate migrations. None of the moves is in place. Flex Consumption can't adopt an existing app, and the Consumption-to-Premium CLI migration works only on Windows. So every app becomes a new app, with a new hostname, new keys and new role assignments.

There is also a hidden urgency. Apps still on the end-of-life v3 runtime on Linux Consumption stopped running after 30 September 2026. So triage first for anything already silently down.

The second-order trap is the **Flex regional subscription memory quota**. By default it is 250 cores per subscription per region, shared by every Flex app in that subscription and region. Illustrative arithmetic: 120 apps × 3 peak instances × 1 core (2,048 MB) = 360 cores, which is more than 250. Moving everything into one subscription would throttle the whole estate's scale-out.

To prove the shape of the estate:

- Run `az functionapp flex-migration list`, which returns `eligible_apps` and `ineligible_apps`.
- Add an Azure Resource Graph export of language stack, triggers, slots, settings and 30-day instance counts from metrics.

**2. Production architectural fix**

1. **Inventory and score each app** on stack, triggers, slots, region, memory, duty cycle and network needs. Tag each app with its target plan.
2. **Default to Flex Consumption.** It is Microsoft's recommended serverless plan. An app is a candidate when it:
   - runs a supported stack: isolated .NET, Node.js, Python, Java, PowerShell, Go or custom handlers;
   - is in a supported region;
   - fits 512, 2,048 or 4,096 MB instances;
   - starts within the 30 s host-initialisation timeout;
   - can live without deployment slots.

   Use `az functionapp flex-migration start`, which carries configuration across. Pass `--maximum-instance-count` explicitly; the default is 100.
3. **Route to Elastic Premium** the apps that are:
   - near-continuously busy, or have many small executions and a high execution bill (Microsoft's own Premium criterion);
   - in need of slots (3 per app) or a custom Linux container in production (Flex containers are preview);
   - in need of up to 14 GB per instance (EP3);
   - well suited to packing, since one plan holds up to 100 apps and that amortises the always-billed minimum instance.
4. **Route to Dedicated** the apps that can sit on already-paid, under-used App Service plans, need fully predictable billing, or must live in an ASE. Accept that you then own autoscale rules and `Always On`.
5. **Fix the quota before Wave 2.** Request a Flex quota increase (Microsoft cites 250 to 1,000 cores or more as possible), or spread the apps across subscriptions. Monitor with the portal's Flex Consumption Quota tool.

```bash
az functionapp flex-migration list --query "eligible_apps[].name" -o tsv
az functionapp flex-migration start --source-name fn-stock --source-resource-group rg-old \
  --name fn-stock-flex --resource-group rg-old --maximum-instance-count 40
```

**What breaks, by target:**

| Target | Breaks or changes |
|---|---|
| Flex Consumption | The in-process .NET model is unsupported (its support ended 10 November 2026). Blob polling triggers must move to the Event Grid source. No slots. `WEBSITE_TIME_ZONE` and `TZ` are unsupported, so timer CRONs run in UTC. No PowerShell managed dependencies. Certificates are limited to 3 private and 3 public per app, and `WEBSITE_LOAD_CERTIFICATES` is ignored. Deprecated settings (`WEBSITE_RUN_FROM_PACKAGE`, `WEBSITE_CONTENTSHARE`, `FUNCTIONS_WORKER_RUNTIME`) break IaC templates. The VNet subnet must be delegated to `Microsoft.App/environments`. |
| Elastic Premium | An always-billed baseline of at least one instance per plan. Linux max scale is 20 to 100 by region. The VNet subnet needs at least 100 free addresses. Plans must share an OS. |
| Dedicated | No event-driven scale, so you write autoscale rules on queue length. `Always On` is required. You pay for idle time. |

Q16 covers the deployment and indexing checklist itself.

**3. Key trade-offs**

- **Flex-first** keeps per-execution economics and adds VNet support. Its cost is code changes for in-process and blob-polling apps.
- **Premium** buys warm capacity and slots for an always-on floor. Packing many apps into one plan is what makes it pay.
- **Dedicated** suits only spare capacity or ASE-bound apps. Otherwise it is the most expensive way to idle.
- **Waves:** run inventory, then the easy Flex moves, then code-change moves, then the Premium and Dedicated outliers. That leaves well over a year of margin before 30 September 2028.

#### Follow-up question and quick answer

> **Follow-up:** Twenty of the apps are tiny HTTP webhooks owned by teams that have disbanded. What do you do?
>
> **Quick answer:** Check the 90-day invocation counts. Delete the zero-traffic apps after a brownout: disable the app for a week and watch for complaints. Consolidate the rest into a single Flex app per domain, which also eases the quota. Give every survivor a named owner tag before migration, so ownerless apps don't come back.

> 🔗 **Go deeper:** [Q2. Azure Functions hosting plans](#azs-interview-tier1/h-q2-what-are-the-azure-functions-hosting-plans-and-which-would-you-choose-for-horizoncloud-s-order-processing-functions) · [Azure Functions](#azs-compute/h-azure-functions)

### Q14. Flex always-ready versus Premium pre-warmed

> **Scenario.** A claims-intake HTTP API needs p99 under 400 ms and private VNet access. Flex Consumption with always-ready instances, or Elastic Premium with pre-warmed instances? Which do you pick, and how does the cost comparison change between 5 million and 80 million executions a month?

#### Architectural answer

**1. Root cause / core challenge**

Both plans meet the VNet requirement, and both can hold warm capacity. The difference is **what happens just past the warm floor**, and **what you pay per request**.

On **Flex Consumption**, always-ready instances serve first. The platform then adds on-demand instances based on HTTP per-instance concurrency (default 16 at 2,048 MB). Those on-demand instances start cold, although Flex cold starts are faster than legacy Consumption.

On **Elastic Premium**, always-ready instances (`minimumElasticInstanceCount`) serve first, and one **pre-warmed** instance (`preWarmedInstanceCount`, default 1) waits as a buffer. Each scale-out step lands on an instance that is already warm, and a new buffer instance is created behind it.

The p99 risk on Flex is therefore the burst that outruns the always-ready capacity. On Premium, the risk is a burst that outruns the buffer refill.

Cost shape differs as well:

- **Flex** bills always-ready memory as a baseline (GB-s, with no free grant), plus active GB-s, plus a **per-execution** charge. The minimum billable execution period is 1,000 ms, rounded up in 100 ms steps after that.
- **Premium** bills core-seconds and memory for allocated instances, with **no execution charge** and at least one instance always billed.

To prove this, load-test with a step burst: from the baseline to 5× in 10 seconds. Read p99 in `requests`, split by whether `cloud_RoleInstance` existed before the step.

**2. Production architectural fix**

1. **Size the warm floor (illustrative arithmetic, 200 ms average).**
   - At 5 M executions a month: 5,000,000 / 2,592,000 s ≈ 1.9 req/s average. Assume a 10× peak, so 19 req/s × 0.2 s ≈ 4 concurrent requests. One instance handles that, but keep **2** for zone redundancy; Flex requires at least two always-ready instances when zone redundancy is on.
   - At 80 M executions a month: 80,000,000 / 2,592,000 ≈ 31 req/s average, so about 310 req/s at peak, × 0.2 s ≈ 62 concurrent. At concurrency 16 that is about 4 instances.
2. **At 5 M, pick Flex.** Set `http=2` always-ready, keep concurrency at 16, and put VNet integration on a delegated `/27` or larger. The execution charge on 5 M requests is small next to two always-ready baselines. Premium's comparable floor is 2 EP1 instances billed every hour, plus the buffer once traffic flows.
3. **At 80 M, recompute.** Flex's execution charge grows linearly: 16× the requests means 16× the execution meter. Premium cost grows only with peak instance-hours, so 3 to 4 EP1 instances at peak and 2 off-peak.

   Illustrative and unit-free: Premium ≈ 2 instances × 730 h + 2 extra peak instances × 200 h ≈ 1,860 instance-hours a month. Flex ≈ 2 always-ready baselines + active GB-s + 80 M execution units.

   Run both through the pricing calculator. Microsoft's own guidance names "many small executions with a high execution bill" as the Premium case, and 80 M short requests is exactly that.
4. **Close the p99 gap on whichever plan you pick.**
   - On Flex, raise always-ready to cover the known daily peak, because always-ready instances aren't subject to the on-demand scale curve.
   - On Premium, raise `preWarmedInstanceCount` only if a custom container warms slowly.
   - On Premium, note that **private-endpoint-restricted HTTP triggers scale to at most 20 instances**.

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
| Burst past the floor | Cold on-demand instances | A warm buffer instance |
| Cost driver | Baseline + GB-s + executions | Instance-seconds only |
| Slots | None (rolling updates in preview) | 3 per app |
| Scale ceiling | 1,000 per group, quota-bound | 20 to 100 by region; 20 behind a private endpoint |

Pick Premium at any volume if the claims team needs slot swaps for zero-downtime releases, or runs Windows-only code.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for one number: at what volume should we switch plans?
>
> **Quick answer:** There isn't a fixed number. It depends on duration, memory and the peak-to-average ratio. Build a cost-per-1,000-claims model from Cost Management exports for each plan, re-run it monthly, and switch when Flex's execution meter passes Premium's instance-hours for two consecutive months.

> 🔗 **Go deeper:** [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in) · [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments)

### Q15. Capping Service Bus fan-out into SQL

> **Scenario.** A gaming studio's Service Bus-triggered leaderboard function on Flex Consumption scales out hard during a tournament, and its Azure SQL database starts refusing new connections within minutes. What is the root cause, and how do you cap concurrency at the trigger, instance and app level?

#### Architectural answer

**1. Root cause / core challenge**

The function does exactly what it was told to do. On Flex, a Service Bus function scales on its own instances using target-based scaling:

desired instances = queue length ÷ target executions per instance

With single dispatch, the target is `maxConcurrentCalls`, which defaults to 16. A tournament backlog of 200,000 messages asks for 12,500 instances. The default cap of 100 instances lets through 100 × 16 = **1,600 concurrent executions**. At the 4,096 MB size, an instance has 2 cores, and `maxConcurrentCalls` is multiplied by core count, so the true figure is 3,200.

Each instance also keeps its own ADO.NET pool, with a default `Max Pool Size` of 100. An Azure SQL `GP_Gen5_8` database allows **800 concurrent workers**. The login storm from new instances also consumes workers. And leaderboard upserts on the same hot rows block each other, so each worker is held for longer.

SQL returns error **10928**, whose text says the request limit has been reached. The limit actually reached is the worker limit. Service Bus then redelivers the failed messages, which adds load and pushes messages towards dead-lettering.

To prove it:

- Read the database's `workers_percent` and `sessions_count` metrics.
- Search `exceptions` for 10928.
- Count distinct instances per minute:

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

Work out a **concurrency budget** from the database, then enforce it at three levels. Illustrative budget: give this function 50% of 800 workers, which is 400 concurrent executions at MAXDOP 1.

1. **Immediate, at the app level.** Set the maximum instance count with `az functionapp scale config set --maximum-instance-count 25`. That gives 25 × 16 = 400. On Flex the cap applies per function group and excludes always-ready instances, so add any always-ready count for `function:Leaderboard` to the budget. The backlog then waits safely in Service Bus, because the queue is the buffer.
2. **At the trigger level.** Set `maxConcurrentCalls` in `host.json`. Remember the core multiplier, and keep `maxAutoLockRenewalDuration` longer than the slowest execution. **Don't enable dynamic concurrency** here: it ignores `maxConcurrentCalls` and tunes for instance CPU and thread health, not for SQL's worker count.
3. **At the instance level.** Set `Max Pool Size=20` in the connection string, so that 25 instances × 20 gives a hard ceiling of 500 sessions. Register one `SqlConnection` factory as a singleton, and open connections late and close them early.
4. **Durable fix: batch and aggregate.**
   - Switch to batch dispatch (`IsBatched = true`, `maxMessageBatchSize` such as 500). Batch invocations run one at a time per instance. Target-based scaling then divides the backlog by 500, so the same backlog needs far fewer instances.
   - Write each batch with one set-based `MERGE` from a table-valued parameter, instead of 500 single-row upserts.
   - Better still, keep live ranks in a Redis sorted set and flush them to SQL every few seconds.
5. **Guardrails:**
   - Alert when SQL `workers_percent` passes 70%.
   - Use an Azure Policy or IaC lint rule that fails any Flex app without an explicit `maximumInstanceCount`.
   - Run a load test that replays a tournament backlog before each season.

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

- **Capping instances** trades lower throughput for database survival. Backlog drains slower, so watch lock renewal and the message time-to-live.
- **Batching** makes failure handling coarser: one poison message affects a whole batch, so settle messages individually with `ServiceBusMessageActions`.
- **Redis aggregation** adds a component, and makes SQL eventually consistent with the live leaderboard.
- **Scaling SQL up** is a valid short-term lever, but it rewards an unbounded fan-out. Do it only alongside the caps.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set the maximum instance count to 1 and run with very high `maxConcurrentCalls`?
>
> **Quick answer:** One instance is a single point of failure, and one Flex instance has 0.25 to 2 cores. You would swap a database bottleneck for CPU starvation and lock-renewal failures. Several modest instances under a hard total budget give the same database protection with resilience.

> 🔗 **Go deeper:** [The 1,000-pod database meltdown](#messaging-dapr-keda/h-the-1-000-pod-database-meltdown) · [Autoscale every compute tier, with limits that protect the database](#services-scale/h-1-autoscale-every-compute-tier-with-limits-that-protect-the-database) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down)

> **Coming next:** Q16–Q23 finish this section. Then come Durable Functions (Q24–Q31), Virtual Machines and VM Scale Sets (Q32–Q42), and Spot, Azure Batch and compute cost (Q43–Q50).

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
