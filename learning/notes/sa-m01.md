---
title: Module 1 answers · Azure Compute & Serverless Architecture (Q1–Q50)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: Full architectural answers to the Module 1 scenarios on App Service, Azure Functions, VMs, Spot and Batch, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 1 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover App Service plans, scaling and slots; Azure Functions hosting; Durable Functions; VMs and scale sets; and Spot and Batch.

**All 50 answers are here: Q1–Q50.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-1-azure-compute-serverless-architecture-q1-q50), and the next module continues in [Module 2 answers](#sa-m02).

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

### Q16. Flex deployments that index no functions

> **Scenario.** After migrating a ticket-validation function app from Linux Consumption to Flex Consumption, deployments report success but no functions are indexed and every call returns 404. What changed in how Flex deploys and configures apps, and what checklist do you hand the 30 remaining teams?

#### Architectural answer

**1. Root cause / core challenge**

The pipeline is green because it is still running a Linux Consumption deployment, and every step of that still succeeds. On Linux Consumption, the standard pipeline path is an **external package URL**: upload the zip to a blob, then point `WEBSITE_RUN_FROM_PACKAGE` at it. On Flex, Microsoft lists that setting as deprecated and "not used for deployments". Flex reads code only from the **deployment storage container** named in `properties.functionAppConfig.deployment.storage`. So the setting update succeeds, the host starts against an empty or stale container, indexes nothing, and every route returns 404.

Three other causes give the same symptom. Rule them out in the same pass:

- **The package doesn't match the worker.** Typical cases are an in-process .NET build, a Python package built on Windows without a remote build, or a zip with `host.json` one folder too deep. The host starts, but indexing finds nothing.
- **IaC still sets deprecated settings.** Examples are `FUNCTIONS_WORKER_RUNTIME`, `FUNCTIONS_EXTENSION_VERSION`, `WEBSITE_CONTENTSHARE` and `linuxFxVersion`. The runtime and version now live in `functionAppConfig.runtime`.
- **The app can't read the container.** The identity named for deployment storage lacks `Storage Blob Data Contributor` on that account.

"Success" also proves less than it looks. Flex validates a new package on a temporary instance. If validation fails, is skipped or times out, it falls back to the older deployment process. Microsoft says a successful deployment doesn't necessarily mean validation passed.

To prove which cause it is:

- Open **Diagnose and solve problems**, then **Flex Consumption Deployment**. It shows deployment history and package status.
- List the deployment container's blobs.
- Run `az functionapp function list`. Zero rows confirms nothing was indexed.
- Search `traces` for the host's start-up line about functions found. The exact message text is shape only, so check the current docs.

**2. Production architectural fix**

1. **Unblock this app.** Deploy with a Flex-native method: `az functionapp deployment source config-zip`, Core Tools, or `Azure/functions-action` with OIDC. Add a remote build for Python (`--build-remote true`, or `remote-build: true` in the action). Delete `WEBSITE_RUN_FROM_PACKAGE` and every other deprecated setting.
2. **Fix the template, not each app.** Ship one shared Bicep module per language stack, containing:
   - an `FC1` (`FlexConsumption`) plan;
   - a `functionAppConfig` block with `deployment.storage` (type `blobContainer`, a **unique container per app**, identity authentication);
   - `runtime` name and version;
   - `scaleAndConcurrency`, with an explicit `maximumInstanceCount` and `instanceMemoryMB`.

   Only `AzureWebJobsStorage__accountName` and the Application Insights settings stay as app settings.
3. **Hand the 30 teams this checklist:**
   - **Code.** Use the .NET isolated worker, because in-process support ended on 10 November 2026. Non-C# apps need extension bundle `[4.0.0, 5.0.0)` or later. Move blob triggers to the Event Grid source. Remove `WEBSITE_TIME_ZONE`, `TZ` and PowerShell managed dependencies. Start-up must finish within the 30 s host-initialisation timeout.
   - **Identity.** Grant `Storage Blob Data Contributor` on deployment storage and `Storage Blob Data Owner` on host storage. Re-create every role the old system-assigned identity held.
   - **Pipeline.** Log in with OIDC. If a publish profile remains, add `sku: flexconsumption`. Drop `scm-do-build-during-deployment` and `enable-oryx-build`.
   - **Network.** Delegate the subnet to `Microsoft.App/environments` and register the `Microsoft.App` provider.
   - **Cut-over.** The new app has a new hostname and new keys, so update callers before switching traffic.
4. **Guardrail: a post-deploy gate.** The pipeline fails when fewer functions are indexed than the repo declares.

```bash
az functionapp deployment source config-zip -g rg-tickets -n fn-ticketval-flex --src app.zip
indexed=$(az functionapp function list -g rg-tickets -n fn-ticketval-flex --query "length(@)" -o tsv)
if [ "$indexed" -lt "$EXPECTED_FUNCTIONS" ]; then
  echo "Indexed $indexed of $EXPECTED_FUNCTIONS functions"; exit 1
fi
host=$(az functionapp show -g rg-tickets -n fn-ticketval-flex --query defaultHostName -o tsv)
curl -fsS "https://$host/api/health" > /dev/null
```

[Q13](#sa-m01/h-q13-triage-120-linux-consumption-apps) has the full list of what else breaks per target plan.

**3. Key trade-offs**

- **A shared module** takes freedom away from teams. At 30 apps, that is the point.
- **The indexing gate** adds about a minute per release. In exchange, a silent empty deployment can never reach production again.
- **One storage account with a container per app** keeps operations simple. An account per app gives cleaner RBAC and a smaller blast radius, but you manage 30 more accounts.
- **Remote builds** slow deployments down, but they stop Windows-built Python wheels from reaching a Linux host.
- **No slots.** Rolling updates are still preview. If a team needs zero-downtime releases today, it runs two Flex apps behind API Management or Front Door, or stays on Premium.

#### Follow-up question and quick answer

> **Follow-up:** Without slots, how do you roll back a bad Flex release in minutes?
>
> **Quick answer:** Keep every released zip as an immutable, versioned build artefact and redeploy the last good one through the same gated pipeline. Microsoft also documents a recovery procedure for bad Flex deployments; check it for the current options. For instant rollback, run blue and green Flex apps behind API Management and flip the backend.

> 🔗 **Go deeper:** [Deploy is not release](#services-deployments/h-deploy-is-not-release) · [Azure Functions](#azs-compute/h-azure-functions)

### Q17. Event Hubs lag with a flat instance count

> **Scenario.** A factory telemetry pipeline's Event Hubs-triggered function on Elastic Premium falls 40 minutes behind at peak while the instance count sits flat at 3. Its storage and Event Hubs are reachable only privately. Why is the platform not adding instances, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

On Elastic Premium, the **scale controller** decides instance counts by reading the event source, here unprocessed events per partition. The scale controller runs outside your virtual network, so it can't read an Event Hubs namespace or checkpoint store that is reachable only through private endpoints.

Microsoft is explicit about the default: virtual network triggers don't scale the app beyond its warm instance count. The flat 3 is the plan's always-ready floor. Lifting it requires **runtime scale monitoring**, where the function host inside the VNet reports its own scale needs.

**Illustrative arithmetic.** Ingress at peak is 20,000 events/s, and each instance processes about 4,000 events/s:

- 3 instances drain 12,000 events/s, a deficit of 8,000 events/s.
- After 100 minutes of peak, the backlog is 8,000 × 6,000 s = 48 M events.
- At 20,000 events/s, 48 M events is 40 minutes of production. That is the lag.

Even with monitoring on, there are other ceilings:

- **Partitions.** The hub's partition count caps the target instance count. With 32 partitions, the valid counts are 1–9, 11, 16 and 32.
- **Region.** Linux Premium allows 20 to 100 instances, depending on the region.
- **Content share.** Without `vnetContentShareEnabled`, an app with VNet-restricted storage scales only within one stamp, roughly 1–20 instances.

To prove it:

- Check `functionsRuntimeScaleMonitoringEnabled` on the site config.
- Set `SCALE_CONTROLLER_LOGGING_ENABLED=AppInsights:Verbose` (preview) and read the scale decisions.
- Compare Event Hubs `IncomingMessages` with `OutgoingMessages`, alongside a flat `InstanceCount`.

```mermaid
flowchart LR
  EH["Event Hubs<br/>private endpoint only"] --> W["3 warm instances<br/>inside the VNet"]
  SC["Scale controller<br/>outside the VNet"] -.->|"cannot read backlog"| EH
  SC --> F["No scale-out<br/>stays at the warm floor"]
  W -->|"runtime scale monitoring on"| R["Host reports<br/>unprocessed events"]
  R --> P["Platform scales<br/>to a valid count up to 32"]
```

**2. Production architectural fix**

1. **Drain now.** Raise the always-ready floor to 8 (`minimumElasticInstanceCount=8`, a valid count for 32 partitions). Always-ready instances are allocated whatever the scale decision says. Remember that you pay for all 8 continuously.
2. **Turn on runtime scale monitoring.** The change restarts the app.
3. **Upgrade the Event Hubs extension** to 5.2.0 or later. That unlocks target-based scaling under runtime monitoring; older versions fall back to coarser scaling. For the isolated worker, check which version the `Microsoft.Azure.Functions.Worker.Extensions.EventHubs` package references.
4. **Remove the other ceilings:**
   - Set `vnetContentShareEnabled=true`.
   - Confirm the subnet has at least 100 free addresses.
   - Raise the plan's maximum burst (`--max-burst`) to at least 32, and set an app scale limit for the downstream.
   - Confirm the region allows 32 or more Linux instances.
5. **Tune the target.** The default `maxEventBatchSize` is 100 from extension v6.0.0 (10 before). You can set `targetUnprocessedEventThreshold` to tune scaling without changing batch size. Keep `batchCheckpointFrequency` at 1, because higher values make the platform over-count unprocessed events.
6. **Check the other side.** On Standard, throughput units limit egress, so confirm they cover peak egress. Make sure the sink can take 32 instances' worth of writes; if not, cap the app as in [Q15](#sa-m01/h-q15-capping-service-bus-fan-out-into-sql).
7. **Guardrails:**
   - Alert on lag in minutes, measured as the last enqueued sequence number against the checkpoint.
   - Alert when `InstanceCount` stays flat while lag rises for 10 minutes.
   - Add a policy or IaC lint rule: any Premium app with private trigger sources must have runtime scale monitoring on.

```bash
az resource update -g rg-telemetry -n fn-telemetry/config/web --resource-type Microsoft.Web/sites \
  --set properties.functionsRuntimeScaleMonitoringEnabled=1 properties.vnetContentShareEnabled=true
az functionapp plan update -g rg-telemetry -n plan-telemetry-ep2 --max-burst 40
az functionapp update -g rg-telemetry -n fn-telemetry --set siteConfig.minimumElasticInstanceCount=8
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Runtime scale monitoring | Real scale-out on a private network | A small host overhead; only listed extensions scale |
| Higher always-ready floor | Capacity regardless of scale decisions | Billed 24/7 |
| More partitions | A higher scale ceiling | Often fixed at creation; plan the count up front |
| Move to Flex Consumption | VNet triggers scale natively, with per-function scaling | A new app, no slots, and the Flex quota to manage |

#### Follow-up question and quick answer

> **Follow-up:** After the fix, it scales to 32 instances but lag still grows. What next?
>
> **Quick answer:** You are now at the partition ceiling, so more instances can't help. Raise per-instance throughput with larger batches, async I/O and fewer per-event round trips. Check for a hot partition from a skewed partition key, and check egress throttling on the namespace. The durable fix is more partitions on a tier that allows them, or splitting the stream by line or site.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)

### Q18. Flex concurrency versus instance memory for images

> **Scenario.** An image-resizing function on Flex Consumption passes load tests, but in production it times out and runs out of memory once instances handle hundreds of concurrent requests each. How do per-instance concurrency and instance memory size interact, and how do you tune them?

#### Architectural answer

**1. Root cause / core challenge**

On Flex, **instance memory picks the box** and **per-instance concurrency decides how many requests share it**. The three sizes are:

| Instance memory | Cores | Default HTTP concurrency |
|---|---|---|
| 512 MB | 0.25 | 4 |
| 2,048 MB | 1 | 16 |
| 4,096 MB | 2 | 32 |

Python apps default to a concurrency of 1. The platform also adds 272 MB as a buffer for the host, and your code shares the instance with the Functions host.

"Hundreds per instance" means someone set `perInstanceConcurrency` by hand, probably after a load test with small thumbnails, to cut the instance count. Once you set the value, it **no longer follows the instance size**.

**Illustrative arithmetic.** Production uploads are 12 MP photos:

- Decoded RGBA is 4,000 × 3,000 × 4 bytes = 48 MB. Add the resized copy and encoder buffers, and the peak is about 80 MB per request.
- 200 concurrent requests × 80 MB = 16 GB, on a 4 GB instance. That is the out-of-memory error.
- CPU fails first in practice. If one resize costs 300 ms of CPU, 2 cores finish about 6.7 resizes a second. By Little's law, 200 in flight ÷ 6.7/s ≈ 30 s average latency.
- Bursts push the tail past the **230 s HTTP response limit** set by the load balancer, whatever `functionTimeout` says.

To prove it, chart these per instance against the load test's numbers:

- `MemoryWorkingSet` and `CpuPercentage`;
- `requests` duration by image size, logged as a custom dimension;
- Gen 2 GC counts, because large pixel buffers land on the LOH and fragment it.

**2. Production architectural fix**

1. **Cap concurrency from a budget, not a guess.** Take the minimum of two bounds:
   - Memory bound: (4,096 − about 500 MB baseline) ÷ 80 MB ≈ 45.
   - CPU bound: throughput × latency target = 6.7/s × 2 s ≈ 13.

   Set 12. Then size scale-out to match. A peak of 300 req/s ÷ 6.7 per instance needs about 45 instances, which is 90 cores of the 250-core regional quota. Raise `maximumInstanceCount` to cover that, and check the quota.
2. **Pick the instance size from per-request peak memory.** At 2,048 MB, the same budget gives concurrency 6 on 90 instances: the same cores and GB-s, but finer scaling. Use 4,096 MB only when a single image's working set needs the headroom.
3. **Refuse what you can't afford.** Read the image header before decoding, and reject anything over an agreed megapixel cap. The host's 210 MB request limit is far too generous for this.
4. **Make the code cheaper.**
   - Stream from Blob Storage instead of copying whole uploads into a `MemoryStream`.
   - Use the imaging library's decode-with-downscale and pooled buffers where it offers them; check your library's docs.
   - Dispose images promptly.
   - Keep temp files small: Flex has about 0.8 GB of temporary storage.
5. **Durable fix: take resizing off the HTTP path.**
   - Clients upload directly to Blob Storage with a user delegation SAS, and the API returns `202` with a status URL.
   - An Event Grid-sourced blob trigger resizes. It scales in the `blob` group, separately from the `http` group, so CPU-heavy work no longer hurts API latency and the 230 s limit disappears.
   - Budget its concurrency the same way. Check which setting governs the Event Grid blob trigger's concurrency in the current docs.
6. **Guardrails:**
   - Alert at 75% of instance memory per instance.
   - Load-test with the production size distribution, at p50, p95 and p99 megapixels.
   - Add a `SemaphoreSlim` bulkhead in code, sized to the same number, as defence in depth.

```bash
# Illustrative budget at 4,096 MB: ~80 MB peak per resize, ~6.7 resizes/s per instance
az functionapp scale config set -g rg-media -n fn-resize \
  --trigger-type http --trigger-settings perInstanceConcurrency=12
az functionapp scale config set -g rg-media -n fn-resize --maximum-instance-count 60
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Lower concurrency | Stable memory and predictable latency | More instances, more cold starts, more quota |
| 4,096 MB instances | Headroom for huge images | Coarser scaling; each failure loses more in-flight work |
| Async blob pipeline | No 230 s limit; API isolated from CPU work | Clients must poll or subscribe; more moving parts |
| Megapixel cap | Bounded worst case | Some uploads are refused, so product must agree the limit |

#### Follow-up question and quick answer

> **Follow-up:** Why not run 512 MB instances with a concurrency of 1, like Python's default?
>
> **Quick answer:** A quarter of a core makes each CPU-bound resize about four times slower. An 80 MB peak plus host overhead leaves little room in 512 MB. You'd also need roughly four times as many instances against the same maximum and quota. 512 MB suits light, I/O-bound handlers, not image decoders.

> 🔗 **Go deeper:** [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down)

### Q19. Timer jobs across the clock change

> **Scenario.** A UK bank's nightly statement timer function posted every statement twice on the October clock-change night and skipped a run in March. Nobody changed the code. What is the root cause in the schedule configuration, and how do you make scheduled financial jobs safe?

#### Architectural answer

**1. Root cause / core challenge**

The job is scheduled in **local wall-clock time, inside the hour that the UK's clock changes repeat or remove**. NCRONTAB schedules run in UTC unless `WEBSITE_TIME_ZONE` is set. Here it was set to the UK zone (`GMT Standard Time` on Windows, `Europe/London` on Linux Premium or Dedicated), with a schedule such as `0 30 1 * * *`. Microsoft documents that the schedule then adjusts for daylight saving changes. That is exactly the problem:

- **Last Sunday in March:** at 01:00 GMT, clocks jump to 02:00 BST. Local 01:30 never exists, so the run was skipped.
- **Last Sunday in October:** at 02:00 BST, clocks fall back to 01:00 GMT. Local 01:30 happens twice, at 00:30 UTC and 01:30 UTC, so the job ran twice.

The timer's storage lock doesn't help. It stops two instances running the same occurrence, but these are two separate occurrences an hour apart. Learn doesn't document how the scheduler resolves a missing or repeated local time, so treat the behaviour as undefined and design around it.

The real flaw sits underneath: **the job isn't idempotent per business date**. A timer can also be missed after a restart (`IsPastDue`), and a timer never retries after a failure.

To prove it, find the days without exactly one run. Then compare against a calendar to spot days with none, because days with zero runs don't appear in this query.

```kusto
requests
| where name == "NightlyStatements" and timestamp > ago(400d)
| summarize runs = count(), utc = make_list(format_datetime(timestamp, "HH:mm")) by day = bin(timestamp, 1d)
| where runs != 1
```

**2. Production architectural fix**

1. **Contain the damage now.**
   - Use the posting table to find statements posted twice for the same account and period, and reverse the duplicates.
   - Re-run the missed March date through the timer's manual-invoke endpoint.
2. **Move the schedule out of the ambiguous hour.** The safest option is to remove `WEBSITE_TIME_ZONE`, schedule in UTC, and compute the London business date in code. 02:30 UTC is 02:30 GMT or 03:30 BST, both outside the changeover. This also matters for portability: `WEBSITE_TIME_ZONE` isn't supported on Flex or Linux Consumption, where setting it can cause SSL problems and break metrics.
3. **Make the job idempotent per business date.**
   - Create a run-ledger table with a unique key on (job, business date).
   - The function claims the date with an insert. A second run hits the key and exits.
   - Each posting is keyed by account and statement period, so a partial rerun can't double-post.
   - A claimed run that never finished becomes retryable after a timeout.
4. **Detect missed runs.** A second, hourly timer checks that yesterday's ledger row is `Completed` by 06:00 London time. If it isn't, it pages the on-call engineer, or triggers the run. This covers clock changes, platform restarts and failed runs, because timers don't retry.
5. **Guardrails:**
   - A unit test computes next occurrences across both UK changeover dates.
   - An IaC lint rule rejects local-time schedules between 01:00 and 01:59 UK time.
   - An alert fires when the ledger shows zero or two completions for any business date.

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

- **UTC scheduling** makes the local run time shift by an hour between seasons. Agree that with the business, or keep local time but stay outside 01:00–01:59.
- **The ledger** adds a table and a dependency. It is also the audit trail a regulator will ask for.
- **A missed-run detector that auto-runs** is faster than paging, but it must use the same ledger claim, or it becomes a third source of duplicates.
- **An orchestrator**, such as Durable Functions with a business-calendar entity, suits multi-step close processes. For one nightly job it's overkill.

#### Follow-up question and quick answer

> **Follow-up:** Operations insists the run happens at 01:30 UK time every night. Can you honour that?
>
> **Quick answer:** Not literally: 01:30 doesn't exist one night in March. Agree a rule, such as "first moment at or after 01:30 local". Implement it as a UTC timer every 15 minutes that checks the local time and the ledger. The ledger guarantees exactly one completed run per business date, whatever the clock does.

> 🔗 **Go deeper:** [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) · [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [6. Scheduled jobs: a root with links, and a flush before exit](#sre-async-tracing/h-6-scheduled-jobs-a-root-with-links-and-a-flush-before-exit)

### Q20. Keyless AzureWebJobsStorage across 60 apps

> **Scenario.** Security wants account keys removed from every function app. After switching `AzureWebJobsStorage` to an identity-based connection, HTTP functions work but queue and timer triggers stop firing. Which roles and settings are missing, and how do you roll this out across 60 apps without an outage?

#### Architectural answer

**1. Root cause / core challenge**

A connection string carries full account access, so every trigger worked by accident. An identity gets **only the data-plane roles you assign**, and each trigger uses host storage differently.

HTTP keeps working because it needs little more than blob access for host keys. The two failing triggers need more:

- **Timer triggers** take blob locks through `AzureWebJobsStorage` and persist schedule status. Microsoft documents **Storage Blob Data Owner** as the minimum for host storage and for timer locks. A rollout script that grants only Storage Blob Data Contributor, or Reader, falls short of that.
- **Queue triggers** on the host account default to the `AzureWebJobsStorage` connection. They need **Storage Queue Data Reader** plus **Storage Queue Data Message Processor**, and a sender role for output bindings and poison queues. A blob-only rollout gives them nothing.

Three setting mistakes produce the same symptom:

- **User-assigned identity without the right settings.** Without `AzureWebJobsStorage__credential=managedidentity` and `__clientId`, the app silently uses its system-assigned identity, which has no roles. Setting `AZURE_CLIENT_ID` instead doesn't help on Consumption, where the platform ignores those variables for scaling.
- **The `accountName` shortcut on other connections.** `__accountName` works only for `AzureWebJobsStorage`. A separate queue connection needs `<prefix>__queueServiceUri`.
- **Old extensions.** The extension version must support identity-based connections. In-process apps on old Storage extensions can't use them.

To prove it, query the account's resource logs for 403s. The error code to look for is `AuthorizationPermissionMismatch`.

```kusto
union StorageQueueLogs, StorageBlobLogs   // shape only — check the current columns
| where StatusCode == 403 and AuthenticationType == "OAuth"
| summarize count() by OperationName, RequesterObjectId, bin(TimeGenerated, 5m)
```

**2. Production architectural fix**

1. **Grant the roles this app's triggers need, on host storage:**
   - Storage Blob Data Owner, for the host and timers;
   - Storage Queue Data Contributor, for queue triggers, output bindings and poison queues;
   - Storage Table Data Contributor, for diagnostic events.

   Add roles per trigger type: Event Hubs Data Receiver for Event Hubs triggers, and blob, queue and table contributor roles for Durable Functions.
2. **Set the identity settings and remove the key in one change.** In IaC this is one deployment; the CLI sketch after this list restarts the app twice.
3. **Know which apps can't go fully keyless yet.** On Consumption and Elastic Premium, the Azure Files content share (`WEBSITE_CONTENTAZUREFILECONNECTIONSTRING`) doesn't support managed identity. Move that one string to a Key Vault reference. Don't disable Shared Key on that account until the app moves to Flex or Dedicated, or runs without Azure Files.
4. **Roll out across 60 apps in waves.**
   - Generate a role matrix from each app's triggers.
   - Grant roles first. Role assignments take time to propagate, so check the current docs before you switch settings.
   - Start with a 3-app canary, then a wave of 10, then the remaining 47.
   - Gate each wave: every timer shows its next run firing, a test queue message is processed, and no 403s appear for 30 minutes.
   - Keep the old string as a Key Vault reference for 7 days, so rollback is one setting.
5. **Close the door.**
   - Rotate the storage keys, which invalidates copies lying in pipelines and laptops.
   - Use Azure Policy in audit mode, then deny mode, for "Storage accounts should prevent Shared Key access". Exclude content-share accounts until their apps move.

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

- **Queue Data Contributor instead of Reader plus Message Processor** is one role to manage, at the cost of slightly broader rights. Choose the minimum pair where an auditor demands it.
- **A user-assigned identity per app** keeps the blast radius small. One identity per domain means fewer role assignments, but one compromise exposes every app in that domain.
- **Key Vault for the content share** is a compromise. Full keyless operation on dynamic plans means Flex.
- **Waves** take about a week. A big-bang change saves days and risks 60 silent timer outages.

#### Follow-up question and quick answer

> **Follow-up:** Two Premium apps share one host storage account. Does switching to identity change anything between them?
>
> **Quick answer:** Yes. Each identity needs its own role assignments on the shared account. The host-ID risk stays too: timers in two apps with the same host ID share one storage lock, so only one runs. Host IDs come from the app name, so check the current docs on collisions. Better still, give each app its own host account: it simplifies least privilege and the move to Flex.

> 🔗 **Go deeper:** [Template 2: role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment) · [3. Bicep: user-assigned identity, role assignments and local auth off](#sec-managed-identity/h-3-bicep-user-assigned-identity-role-assignments-and-local-auth-off) · [App Service, Functions and Container Apps: the identity endpoint](#sec-managed-identity/h-app-service-functions-and-container-apps-the-identity-endpoint)

### Q21. Private-only function app build order

> **Scenario.** A hospital-scheduling function app must not touch the public internet, but locking its storage account behind private endpoints stops the app from starting at all. Which dependency did the team miss, and what is the correct build order for a private-only function app?

#### Architectural answer

**1. Root cause / core challenge**

For the Functions host, the storage account is the boot disk. On Elastic Premium (and Windows Consumption), the app's code and configuration live in an **Azure Files content share**, named by `WEBSITE_CONTENTSHARE` and reached through `WEBSITE_CONTENTAZUREFILECONNECTIONSTRING`. The host mounts that share before it loads a single function. The same account also holds function keys and leases in Blob, diagnostic events in Table, and Durable Functions task hubs in Queue and Table.

The usual miss: a `blob` private endpoint only, then public access disabled. The file mount still goes the public way, hits the storage firewall, and the host never starts. Two quieter misses sit alongside it:

- **Content share routing is off.** On Premium and Dedicated, traffic to the content share uses the virtual network only when `vnetContentShareEnabled` is `true` (formerly `WEBSITE_CONTENTOVERVNET=1`).
- **DNS.** The private DNS zones aren't linked to the integration VNet, or a custom DNS server doesn't forward to `168.63.129.16`. The app then resolves `<account>.file.core.windows.net` to the public IP.

To prove it:

- From the Kudu console, run `nslookup <account>.file.core.windows.net`. A public address means DNS is wrong.
- In the storage account's resource logs (`StorageFileLogs`, `StorageBlobLogs`), look for requests the network rules denied. Check the exact status text in the current docs.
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

1. **Mitigate.** Don't reopen the firewall to "Allow all". Add the missing `file` endpoint and routing settings, or temporarily allow only the integration subnet through a `Microsoft.Storage` service endpoint.
2. **Choose the plan deliberately.**
   - **Flex Consumption** removes the Azure Files dependency altogether. Code-package apps deploy from a Blob container, support managed-identity connections, and inherit DNS from the integrated VNet. That makes it the cleanest private-only design, and Microsoft recommends it for secured storage with dynamic scale.
   - **Elastic Premium** needs Azure Files, and Azure Files still doesn't support identity-based connections. A key therefore stays in `WEBSITE_CONTENTAZUREFILECONNECTIONSTRING`, unless you run from an external package URL without Azure Files and accept limited scaling.
   - The legacy Consumption plan can't use a network-secured storage account at all.
3. **Build in this order** (see the diagram):
   - Create the VNet. The integration subnet is delegated to `Microsoft.Web/serverFarms` (Premium; `/26` is recommended on Linux) or to `Microsoft.App/environments` (Flex; `/27` minimum).
   - Create private DNS zones `privatelink.{blob,file,queue,table}.core.windows.net` and link them to the VNet, or use the hub's central zones.
   - Create the storage account, **create the file share in the same template**, and set an explicit, unique `WEBSITE_CONTENTSHARE` per slot. Don't make it a slot setting.
   - Add private endpoints for `blob`, `file`, `queue` and `table`. Microsoft lists `file`, `blob` and `table`, plus `queue` for Durable Functions. A scheduling app with queue or blob triggers needs `queue` anyway.
   - Create the app with VNet integration, then set `vnetRouteAllEnabled=true` and `vnetContentShareEnabled=true`. Without the content-share property, a Premium app scales only within one stamp, roughly 1–20 instances.
   - On Premium, set `WEBSITE_DNS_SERVER=168.63.129.16` if custom DNS can't resolve the private zones.
   - Add an inbound private endpoint for the app (`sites`) and disable public network access. Deploy from a self-hosted agent inside the VNet.
4. **Close the other internet paths.** Send Application Insights through an Azure Monitor Private Link Scope, put Key Vault behind its own private endpoint, and route `0.0.0.0/0` through Azure Firewall with deny-by-default. "No public internet" covers telemetry too.
5. **Guardrails.** Azure Policy denies storage with public access and function apps without route-all. A pipeline smoke test restarts a staging copy and waits for a healthy host. `WEBSITE_SKIP_CONTENTSHARE_VALIDATION=1` is a last resort only.

```bash
# Premium plan; shape only — check the current docs for exact flags
az functionapp vnet-integration add -g rg-sched -n fn-sched --vnet vnet-spoke --subnet snet-func
az resource update -g rg-sched -n fn-sched --resource-type Microsoft.Web/sites \
  --set properties.vnetRouteAllEnabled=true properties.vnetContentShareEnabled=true
```

**3. Key trade-offs**

| Choice | Cost or risk | Choose differently when |
|---|---|---|
| Flex Consumption | No slots; new app and hostname | You need slots or Windows |
| Premium with Azure Files | A storage key stays in settings; four endpoints | Flex can't host the stack |
| Premium without Azure Files | You maintain the package URL; scaling may be limited | Zero secrets outrank elastic scale |
| Private endpoint on the app | Premium HTTP triggers then scale to 20 instances at most | Peak needs more than 20; front the app with Application Gateway and access restrictions instead |

#### Follow-up question and quick answer

> **Follow-up:** Two Premium apps in the same plan share one storage account for content. After the change, one starts and the other doesn't. Why?
>
> **Quick answer:** Apps and slots sharing a content-share account must all use the same `vnetContentShareEnabled` value and VNet integration, or one routes publicly and is blocked. Align them, or better, give each app its own storage account, which Microsoft also recommends for performance.

> 🔗 **Go deeper:** [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q13. Triage 120 Linux Consumption apps](#sa-m01/h-q13-triage-120-linux-consumption-apps)

### Q22. Functions or App Service for fare search

> **Scenario.** A travel aggregator's fare-search API holds long-lived connections to 15 supplier APIs, runs at a steady 50 RPS around the clock and spikes to 900 RPS during sales. Should it run on Functions at all, or on App Service, and what cost and latency evidence would settle it?

#### Architectural answer

**1. Root cause / core challenge**

The workload has three properties that point in different directions:

- **It never idles.** The serverless discount is idle time, and this API has none.
- **It bursts 18×** during sales.
- **Its latency depends on warm connection pools.** Each pool and each TLS session to a supplier lives inside one process.

Run the numbers (illustrative; assume 0.8 s per search for the fan-out to 15 suppliers):

- **Executions.** The steady 50 RPS alone is 50 × 3,600 × 730 ≈ 131 M executions a month, before any sale.
- **Concurrency** (Little's Law). Steady: 50 × 0.8 = 40 requests in flight. Sale: 900 × 0.8 = 720.
- **Outbound connections.** At the sale peak: 720 × 15 = 10,800 supplier calls in flight. Over HTTP/1.1 that is roughly one connection each.

On **Flex Consumption**, at the default per-instance HTTP concurrency of 16, the sale needs about 45 instances. Each new instance starts with empty pools, so it pays a fresh TLS handshake per supplier exactly when latency matters most. You also pay the execution meter on more than 131 M requests. Microsoft's own guidance points continuously running apps with many small executions away from consumption billing.

The hidden limit is **SNAT**. Multi-tenant App Service pre-allocates 128 SNAT ports per instance. 10,800 connections across a handful of instances exhausts that unless egress goes through a NAT Gateway (64,512 ports per public IP, up to 16 IPs).

**2. Production architectural fix**

1. **Settle it with evidence, not opinion.** Build one container image and run the same Azure Load Testing script against three candidates: Flex Consumption, App Service Premium v4 and Azure Container Apps. Replay the last sale's traffic shape. Measure:
   - p95 and p99 latency, overall and for the first 60 s of the spike;
   - the share of supplier dependency calls that opened a new connection (compare new against reused handshakes in `dependencies`);
   - SNAT or connection failures;
   - cost per 1,000 searches from Cost Management exports, split into the steady month and the sale days.
2. **Expected outcome: a long-running host, not Functions.**
   - **App Service Pv4.** Run three zone-spread instances for the steady load. Add a **scheduled** autoscale profile 30 minutes before each sale, plus a metric rule as a backstop, because rule-based autoscale reacts in minutes.
   - **Container Apps.** Set `minReplicas` to 3 and an HTTP rule. The rule counts requests over the past 15 seconds divided by 15, so `concurrentRequests=50` asks for 18 replicas at 900 RPS. Scale-out steps run 1, 4, 8, 16 and so on. At 50 RPS replicas never qualify for the idle rate, so price them at the active rate.
3. **Make the pools explicit.** Use one named `HttpClient` per supplier, with a bounded pool lifetime so DNS changes are picked up, and HTTP/2 where the supplier supports it.
4. **Fix egress.** Put a NAT Gateway on the integration subnet. This also gives suppliers a stable IP allowlist.
5. **Keep Functions for the asynchronous edges**: cache warmers, price-drop alerts and sale pre-computation.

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
| Flex Consumption | Fastest burst scale, no capacity planning | Execution meter on 131 M+ requests a month; cold pools on every new instance |
| Elastic Premium | Warm buffer instance, no execution meter | Linux scale tops out at 20–100 instances; you still pay for the Functions model |
| App Service Pv4 | Warm pools, slots, predictable bill | Slower reactive scale, so you need scheduled profiles |
| Container Apps | Fast KEDA steps, scale to the minimum replica count | Idle discount unused at 50 RPS; you run a container supply chain |

Choose Flex if the steady 50 RPS turns out to be bots you can cache at the edge, and the real load is the spikes.

#### Follow-up question and quick answer

> **Follow-up:** A supplier caps you at 200 concurrent connections. What does horizontal scale do to that?
>
> **Quick answer:** It breaks it. Each instance has its own pool, so 10 instances × 400 per instance blows through 200. Divide the supplier's cap by your maximum instance count to set `MaxConnectionsPerServer`, or route that supplier through a shared egress service with a single bounded pool and a queue in front of it.

> 🔗 **Go deeper:** [App Service, Container Apps and VMs: requests per instance](#sd-numbers/h-app-service-container-apps-and-vms-requests-per-instance) · [The giant comparison table](#services-compute/h-the-giant-comparison-table) · [Q14. Flex always-ready versus Premium pre-warmed](#sa-m01/h-q14-flex-always-ready-versus-premium-pre-warmed)

### Q23. Isolated worker cold start regression

> **Scenario.** After a logistics team moves its .NET function app from the in-process model to the isolated worker model, cold starts grow from 2 s to 7 s and memory per instance rises 40%. What changed in the process model, and which optimisations recover the loss?

#### Architectural answer

**1. Root cause / core challenge**

In-process, your class library loaded into the Functions host's own .NET runtime, so there was one process, one JIT and one heap. Microsoft's comparison table rates in-process cold start as **"Optimized"**. For the isolated model it says **"Configurable optimizations"**. In other words, the speed is there, but you have to switch it on.

Isolated means **two processes**:

1. The host starts.
2. The host launches your app as a separate `dotnet` worker.
3. That worker loads its own runtime, JIT-compiles the worker SDK, gRPC and ASP.NET Core integration, and builds your DI container.
4. The worker reports its function metadata back to the host.
5. Only then does the first request run.

Two runtimes also means two GC heaps and duplicate framework assemblies. That accounts for most of the 40%, and some of it is the permanent price of isolation.

The 5 s regression usually comes from optimisations that were never enabled:

- `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED` isn't set. Placeholders are opt-in for .NET 8 and later.
- `netFrameworkVersion` doesn't match the target framework, or the app is still 32-bit. Only 64-bit apps get some of the optimisations.
- ReadyToRun isn't used. Publishing with the default "Portable" target produces no ReadyToRun code.
- The packages are old. `Microsoft.Azure.Functions.Worker` is below 1.19.0, or the project predates the optimised executor (on by default from SDK 1.16.2) and `Azure.Functions.Sdk`.

To prove which link dominates:

- In Kudu's process view, confirm the two processes and their working sets.
- In `traces`, time the gap between host start, worker start-up and the first invocation per `cloud_RoleInstance`. The exact message text is shape only, so check the current docs.
- Run `az functionapp config show --query "{bit32:use32BitWorkerProcess,fx:netFrameworkVersion}"`.

**2. Production architectural fix**

Q12 covers the generic cold-start chain. These steps are specific to the migration:

1. **Update the project.** Use `Azure.Functions.Sdk` 1.0.0 or later as the project SDK, `Microsoft.Azure.Functions.Worker` 1.19.0 or later (2.50.0 or later for .NET 10), and a `FrameworkReference` to `Microsoft.AspNetCore.App`. These are Microsoft's minimums for the performance features.
2. **Turn on placeholders.** Set `WEBSITE_USE_PLACEHOLDER_DOTNETISOLATED=1`, make `netFrameworkVersion` match the target framework, and set `use32BitWorkerProcess=false`. Microsoft warns that if any of these is wrong, the app may fail to start, so apply them together in a staging slot.
3. **Publish ReadyToRun** with the runtime identifier that matches the host (`win-x64` or `linux-x64`). Linux 32-bit isn't supported, and a mismatch fails at start-up.
4. **Slim the worker's start-up.**
   - Register Azure SDK clients lazily.
   - Move warm-up queries out of `Program.cs`.
   - Check that the migration didn't copy `FUNCTIONS_WORKER_PROCESS_COUNT` above 1. Each extra worker is another runtime and heap; on Flex this setting isn't valid at all.
5. **Recover memory where it is optional.**
   - Profile both processes with `dotnet-counters` and `dotnet-gcdump`.
   - Remove duplicate telemetry pipelines: configure the worker's Application Insights once, and lower the host's log levels in `host.json`.
   - Treat GC-mode changes (workstation or server GC) as an experiment, measured under load; check the current docs for the worker's default.
6. **Accept the residual and re-size.** If memory per instance stays materially higher after profiling, move from 2,048 MB to 4,096 MB instances on Flex, or lower per-instance concurrency. Don't fight the process model.
7. **Guardrail.** Add a CI check that fails the build if `PublishReadyToRun`, the runtime identifier or the placeholder setting goes missing. Alert on p95 duration of the first request per instance.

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

- **Placeholders** are free, but they make the configuration brittle: one mismatched setting stops the app starting.
- **ReadyToRun** gives a bigger package and ties the build to one OS and bitness, so you need one build per target.
- **Bigger instances** buy back headroom for money. Lower concurrency buys it back at the cost of more instances.
- **Going back to in-process isn't an option.** Its support ended on 10 November 2026, and Flex never supported it.

#### Follow-up question and quick answer

> **Follow-up:** After all the fixes, Windows Premium cold start is 2.5 s, but on Flex it is still 4 s. Why?
>
> **Quick answer:** On Premium you have an always-ready instance plus a pre-warmed buffer, so scale-out usually lands on a warm worker. On Flex, on-demand instances start cold unless you configure always-ready instances. Flex also manages the runtime through `functionAppConfig`, so the `netFrameworkVersion` and 32-bit levers don't apply there; check the current docs for how placeholders behave on Flex. Set always-ready instances for the HTTP group to cover the known baseline.

> 🔗 **Go deeper:** [Q12. Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption) · [Azure Functions](#azs-compute/h-azure-functions)

## Durable Functions and stateful serverless workflows (Q24–Q31)

### Q24. Rescuing a non-deterministic orchestration deploy

> **Scenario.** An online retailer redeployed its Durable Functions order orchestration with a new activity inserted mid-sequence, and 3,000 in-flight instances now fail with non-deterministic workflow errors. What is the root cause, how do you rescue those instances, and what versioning strategy should the team have used?

#### Architectural answer

**1. Root cause / core challenge**

An orchestrator doesn't store its position in the code. It stores an append-only **history**, and every time it wakes it re-runs the function from the top. Each `CallActivityAsync` is matched in order against the history.

Take an order that completed `ValidateOrder` and `ProcessPayment` under the old code. It wakes under the new code and asks for `ApplyDiscount` where the history says `ShipOrder`. The runtime raises a non-deterministic orchestration error.

Microsoft's breaking-change checklist names exactly this: adding, removing or reordering activity, timer, sub-orchestration or event calls. Renaming an activity or changing its input or output types breaks replay in the same way.

The second-order effect: **the failures arrive as a slow wave, not a spike.** An instance fails only when it next wakes, when its awaited activity completes, its timer fires or its event arrives. Orders parked on a "wait for warehouse pick" event can fail days later. So 3,000 is today's count, not the final count.

To prove the scope:

- Query instances whose status is `Failed` and that were created before the deployment time T0.
- Query instances still `Running` and created before T0. These are the ones still to come.
- Check the failure details for the non-determinism error type. Microsoft notes that breaking changes can also leave instances stuck in `Running`, so query both statuses.

**2. Production architectural fix**

1. **Stop the wave with a two-path hotfix, not a blind rollback.** Orders created after T0 already have `ApplyDiscount` in their history, so rolling back would break *them*. Ship a build that:
   - sets `defaultVersion: "2.0"` in `host.json`, keeping the defaults `versionMatchStrategy: CurrentOrOlder` and `versionFailureStrategy: Reject`;
   - routes un-versioned orders created before T0 down the old path.

   At the very top of the orchestrator, before any `await`, `context.CurrentUtcDateTime` is the time of the first episode, replayed from history. That makes it a deterministic discriminator. Orchestration versioning needs `Microsoft.Azure.Functions.Worker.Extensions.DurableTask` 1.14.0 or later.
2. **Revive the failed 3,000.** Failed is terminal for normal processing.
   - Rewind (`RewindInstanceAsync` in .NET isolated) puts a failed instance back to `Running`. Microsoft scopes it to unexpected failures, and it doesn't support instances that use durable timers. Rehearse it on 10 instances in staging first, then rewind in throttled batches of about 100 a minute, so payment and warehouse APIs aren't flooded.
   - If the flow uses timers, or the rewind rehearsal fails, **reconcile** instead. Read each order's last completed step from its business state. Start a new versioned orchestration (`resume-{orderId}`) that begins at that step. Every activity must be idempotent on the order ID.
3. **Prevent a repeat.**
   - Make orchestration versioning standard and bump `defaultVersion` on every breaking change.
   - Keep the old branches until a query shows no running instances on that version.
   - Use a separate task hub, side by side, only for full rewrites.
   - In CI, flag any diff that touches an orchestrator without a version bump. The Roslyn analyzer catches type mismatches (DURABLE2001/2002) but not added steps.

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

The code above simplifies the real sequence; keep each version's exact order of calls. `Cutover.T0Utc` is a constant compiled into the build, not configuration.

**3. Key trade-offs**

| Strategy | Gain | Cost |
|---|---|---|
| Orchestration versioning | One codebase, works with any backend, zero-downtime deploys | Branches pile up until old instances drain |
| Side-by-side task hub | Full isolation | Two apps, double monitoring, and old instances drain on old code |
| Rewind | Keeps history and avoids re-approvals | Doesn't work with timers; only for unexpected failures |
| Reconciliation | Works for every failure mode | Needs idempotent activities and business-state lookups |

Stopping all in-flight instances is acceptable only in development.

#### Follow-up question and quick answer

> **Follow-up:** Why not put the new step at the end of the orchestration, where it can't clash with history?
>
> **Quick answer:** For an instance that hasn't reached that point, an appended call is new work rather than a replay mismatch, so it usually survives. But it silently changes behaviour for orders already in flight, and the next change won't be so conveniently placed. Version it anyway: "it happens to replay" isn't a release strategy.

> 🔗 **Go deeper:** [7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions) · [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions)

### Q25. Replay bugs that activate SIMs twice

> **Scenario.** A telecom SIM-provisioning orchestrator calls `DateTime.Now` and creates GUIDs inside orchestrator code, and after host restarts under load it activates some SIMs twice. Explain the replay model, why the bug only shows under load, and the fix.

#### Architectural answer

**1. Root cause / core challenge**

**The replay model.** An orchestrator runs in episodes. At each `await` on a durable task, the framework:

- appends new events to the history;
- enqueues messages for the activities to run;
- unloads the orchestrator.

When a result arrives, the orchestrator re-executes from the top. Calls that already appear in the history return their recorded results instead of running again. That only works if the code makes the same decisions on every run. Microsoft's code constraints explicitly ban `DateTime.Now`, `DateTime.UtcNow` and `Guid.NewGuid()` in orchestrators.

**How a SIM gets activated twice.** There are two paths, and both need a restart.

- **Re-executed episode with a new key.** The Azure Storage backend gives no transactional guarantee between its table writes and its queue messages. A host can die after the `ActivateSim` message has left but before the episode's checkpoint is safe. The episode then runs again. With `Guid.NewGuid()`, the second message carries a *different* request ID, so the carrier's de-duplication sees two distinct requests and activates twice.
- **A branch that flips.** If the code decides "resend activation if more than 60 s have passed" using `DateTime.Now`, the re-run evaluates that at a different wall-clock time and can take the other branch.

Separately, activities are at-least-once by design, so `ActivateSim` must be idempotent no matter what.

**Why only under load:**

- Restarts cluster under load: scale-in, memory pressure and partition lease moves.
- Storage throttling widens the gap between sending messages and committing the checkpoint.
- Queue backlog stretches the wall-clock gap between the original run and the re-run from milliseconds to minutes, so time-based branches flip.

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

To prove it, count carrier activation calls per ICCID that have two distinct request IDs, and join them to host start events in `traces`:

```kusto
// shape only — custom dimension names are illustrative
dependencies
| where target has "carrier" and name has "activate"
| summarize keys = dcount(tostring(customDimensions.requestId)) by iccid = tostring(customDimensions.iccid)
| where keys > 1
```

**2. Production architectural fix**

1. **Stop the harm today.** Make `ActivateSim` check before it acts: read the SIM's state from the carrier or the provisioning database, and skip if it is already active. Use **ICCID plus operation** as the carrier's idempotency key, not a GUID.
2. **Make the orchestrator deterministic.**
   - Replace `DateTime.Now` with `context.CurrentUtcDateTime`.
   - Replace `Guid.NewGuid()` with `context.NewGuid()`, which returns name-based (type 5) UUIDs that are the same on every replay. A business key is better still.
   - Replace `Task.Delay` with `context.CreateTimer`.
   - Log through `context.CreateReplaySafeLogger()`.
3. **De-duplicate at the front door.** Start one orchestration per SIM with instance ID `activate-{iccid}`, so a retried HTTP starter doesn't spawn a twin.
4. **Ship it as a new orchestration version.** The change can alter branches for instances already in flight (see Q24).
5. **Guardrails.**
   - The Durable Task Roslyn analyzer ships with `Microsoft.Azure.Functions.Worker.Extensions.DurableTask` 1.6.0 and later. Raise DURABLE0001 (`DateTime`), DURABLE0002 (`Guid.NewGuid`) and DURABLE0003 (sleep or delay) to `error` in `.editorconfig`.
   - Run a chaos test that kills the host mid-activation under load.
   - Run a nightly reconciliation of carrier activations against orchestrations.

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

- **Business-key idempotency** needs the carrier to honour the key, or a provisioning-side ledger. That is one more table, but it is the only real defence against at-least-once execution.
- **Analyzer errors** will fail builds on legacy code, so fix those in one sweep first.
- **Durable Task Scheduler or MSSQL backends** offer stronger consistency than Azure Storage. That narrows the re-execution window, but doesn't remove the need for idempotency, and it is a migration.
- **Polling with timers** adds history rows per SIM. Keep the loop bounded.

#### Follow-up question and quick answer

> **Follow-up:** If `context.NewGuid()` returns the same value on replay, can you use it as the carrier idempotency key?
>
> **Quick answer:** Within one instance, yes: it is replay-safe, so the same call position yields the same value. But a second orchestration for the same SIM gets a different value, so it can't stop duplicates across instances. Use the ICCID-based key for anything external, and keep `NewGuid()` for internal correlation.

> 🔗 **Go deeper:** [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button) · [Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) · [Singletons with Durable Functions](#sd-coordination/h-singletons-with-durable-functions)

### Q26. Hierarchical fan-out for 200,000 policies

> **Scenario.** A fan-out/fan-in orchestration that scores 200,000 insurance policies in one instance slows to a crawl after 40 minutes, while its task hub history grows into millions of rows. How do you redesign it with sub-orchestrations and batching, and how do you choose a storage backend?

#### Architectural answer

**1. Root cause / core challenge**

Fan-out is cheap, but fan-in is not. Activities spread across every worker. The single orchestration instance, though, lives on one partition and one VM, and Microsoft's own guidance says fan-in is limited to a single VM.

The second-order effect is replay cost. On the Azure Storage provider, every activity adds at least a `TaskScheduled` and a `TaskCompleted` row to the History table. So 200,000 activities means 400,000 or more rows for one instance. Completions arrive in control-queue batches of up to 32 messages, and each batch starts a new episode. Unless instance caching is on, each episode reloads and replays the whole history. Extended sessions, the Azure Storage cache, only work on the .NET in-process worker, and support for that model ended on 10 November 2026. Illustrative arithmetic: 200,000 / 32 ≈ 6,250 episodes, each replaying a history of up to 400,000 rows. That cost grows quadratically, which explains why the run was fine for 40 minutes and then collapsed.

There is also a hard ceiling. The host.json reference lists `maxOrchestrationActions` with a default of 100,000 actions per execution cycle. One episode that schedules 200,000 activities can breach it.

How to prove it:

- In Application Insights, chart orchestrator episode duration: `requests | where name == "ScorePolicies" | summarize p95=percentile(duration,95), n=count() by bin(timestamp,5m)`. A rising p95 with a flat count confirms the replay cost.
- Count History rows for the instance ID partition key.
- Check the Storage account's `Transactions` metric split by `ResponseType` for throttling.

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

1. **Stop the bleeding.** Activities should already upsert scores by policy ID, so the work done so far is safe. Terminate the giant instance, purge it, and requeue only the unscored policies.
2. **Batch inside activities.** Score 50 policies per activity call, not one. That gives 200,000 / 50 = 4,000 activities, a 50× cut in history and in messages.
3. **Add a hierarchy.** The parent starts 200 sub-orchestrations of 1,000 policies each. Each sub-orchestration fans out 20 activities. Every history stays small: the parent holds about 400 events, and each child about 40. Fan-in now happens on many VMs.
4. **Pass references, not data.** Inputs are `{runId, batchNo}`. Activities read their policy ranges from storage and return only counts. Outputs above 45 KB would otherwise be compressed into the `-largemessages` blob container and re-read on every replay.
5. **Release work in waves** of about 25 sub-orchestrations, so the backend and the scoring database aren't flooded. Use deterministic child instance IDs, so a rerun can't create duplicates. Keep idempotency mechanics to the one rule above; Module 5 covers the patterns.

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

6. **Choose the backend on evidence:**
   - **Durable Task Scheduler.** This is Microsoft's recommended provider. It is GA, and existing apps move to it with no code changes. The Dedicated SKU gives 2,000 actions/s per capacity unit, up to 3 CUs; Consumption gives 500 actions/s. One run is about 4,000 × 2 + 200 × 2 + 1 ≈ 8,400 actions, which is trivial.
   - **Azure Storage.** Cheapest and most mature, but rated "moderate" throughput, with at most 16 partitions.
   - **MSSQL.** For disconnected or portable needs.
   - **Netherite.** Avoid for new work, because support ends on 31 March 2028.
7. **Guardrail.** Purge completed runs on a schedule and alert on episode p95. Data can't be migrated between providers, so a switch means a new app and task hub, with the old one drained.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Batching in activities | 50× fewer tasks | A failed batch retries 50 policies |
| Sub-orchestrations | Small histories, parallel fan-in | More instances to purge and trace |
| Waves | Protects the backend and the database | Longer wall-clock time |
| Durable Task Scheduler | Throughput, dashboard, autopurge | Separate resource bill, and 1 MB payload limits |

If the whole job is a nightly batch with no human steps, Azure Batch or a Spark job may be simpler than any orchestrator.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise `partitionCount` to 16 and add workers?
>
> **Quick answer:** Partitions spread *many* instances. One orchestration instance still lives on one partition, so its fan-in and replay stay on one VM. Also, the partition count can't be changed on an existing task hub: you would need a new hub.

> 🔗 **Go deeper:** [Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern) · [Azure Functions](#azs-compute/h-azure-functions)

### Q27. Eternal monitor drowning in its own history

> **Scenario.** An eternal monitoring orchestration that polls a partner API every 30 seconds has run for three months, and each wake-up now spends 20 s replaying history while memory climbs. What did the design miss, and how do you fix it without losing state?

#### Architectural answer

**1. Root cause / core challenge**

The orchestrator is an infinite `while` loop with no `ContinueAsNew`. An orchestrator's state is rebuilt by replaying its entire history on every wake-up. Microsoft's eternal-orchestration guidance is explicit: an orchestrator that loops forever without continue-as-new accumulates history until it causes performance problems and excessive memory use.

The illustrative arithmetic:

- A 30-second cadence is 2 polls a minute × 1,440 minutes = 2,880 iterations a day. Over about 91 days that is roughly 262,000 iterations.
- Each iteration writes a timer created/fired pair, an activity scheduled/completed pair, and orchestrator start/complete markers for two episodes. That is about 8 events, so the history is around 2 million events.
- Every wake-up loads all of it into memory, deserialises it and replays the loop 262,000 times to reach the current line. The 20 s replay and the climbing memory are the same cost seen from two sides.

The design also missed that the monitor's real state is tiny: a cursor, a failure count and maybe a last-seen ETag. None of it needs history.

To prove it:

- Chart orchestrator duration in the `requests` table for the monitor function. It should rise linearly with calendar time.
- Compare worker memory just before and after each wake-up.
- Count the instance's rows in the History table (Azure Storage provider), or open its timeline in the Durable Task Scheduler dashboard.

**2. Production architectural fix**

1. **Don't hot-patch the running code.** Adding `ContinueAsNew` to the existing orchestrator changes its replay path. That is the non-deterministic deployment trap covered in [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy). Ship a new orchestrator name instead, `PartnerMonitorV2`.
2. **Recover the state once.** If the cursor lives only in local variables, read the last `TaskCompleted` result with the status API, using `showHistory=true&showHistoryOutput=true`. This is expensive on this instance, so run it once, off-peak. If the custom status already carries the cursor, read that instead.
3. **Cut over with no double polling.** Terminate the old instance, then start V2 with a fixed singleton instance ID such as `partner-monitor`, passing the recovered state as input. Then purge the old instance: purge accepts only Completed, Failed or Terminated instances. One missed 30-second poll is the price.
4. **The durable pattern.** Each generation polls once, waits, and calls `ContinueAsNew` with a small state record. The instance ID stays the same, a new execution ID is created and the history resets.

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

5. **Make the state survive the instance.** Have `PollPartner` also upsert the cursor to a table row. If the instance is ever terminated by mistake, you restart from the row rather than from history.
6. **Guardrails:**
   - Start the monitor idempotently: check the status of the fixed ID before scheduling it.
   - Alert when orchestrator episode p95 goes above 2 s.
   - Don't count on caching. Extended sessions only ever applied to the .NET in-process worker, whose support ended on 10 November 2026, and caching reduces replay but can't eliminate it.

**3. Key trade-offs**

- **`ContinueAsNew` every iteration.** This writes a fresh input each time, a small extra cost. Calling it every *N* iterations amortises that, but lets history grow *N* times larger. At a 30 s cadence, every iteration is simplest.
- **Incomplete tasks are discarded on continue-as-new.** A pending timer, for example, is dropped. So call it only at the end of the loop, after awaiting.
- **Autopurge never removes the instance.** Durable Task Scheduler autopurge skips `ContinuedAsNew` instances because they are not terminal. That is correct for a monitor, but count it in the storage budget.
- **Ask whether it should be an orchestration at all.** A timer trigger plus a table row is cheaper, but runs can overlap if a poll is slow. If the partner offers webhooks or Event Grid, push beats polling outright.

#### Follow-up question and quick answer

> **Follow-up:** A `Stop` event arrives during the few milliseconds between `ContinueAsNew` and the next generation. Is it lost?
>
> **Quick answer:** In C# and Java, `ContinueAsNew` preserves unprocessed external events by default, so the next generation's `WaitForExternalEvent` receives it. In Python you must pass `save_events=True`, and JavaScript requires an explicit `saveEvents` flag. Otherwise the event is silently dropped.

> 🔗 **Go deeper:** [Singletons with Durable Functions](#sd-coordination/h-singletons-with-durable-functions) · [Module 1 answers](#sa-m01)

### Q28. Patient data in task hub history

> **Scenario.** A clinic-scheduling workflow passes patient details as orchestration inputs, and an auditor finds them in plain text in the task hub's history for every instance since go-live. How do you remove the exposure, purge existing history and redesign the payloads?

#### Architectural answer

**1. Root cause / core challenge**

Durable Functions persists every orchestrator, activity and entity input and output, along with external event payloads, custom status, exceptions and Durable HTTP payloads. That is how replay works. Instance state is **not** deleted when an orchestration completes; it stays until someone purges it.

On the Azure Storage provider, patient details therefore sit in several places:

- the `Instances` table (input, output and custom status);
- the `History` table (the `ExecutionStarted` input and every `TaskCompleted` result);
- the `<hub>-largemessages` blob container, for any payload over 45 KB (compressed, not encrypted);
- queue messages, briefly.

The team probably assumed "encrypted at rest" meant protected. Microsoft's guidance says plainly that storage encryption at rest still lets anyone with access to the storage account read the data in unencrypted form. That includes holders of account keys, SAS tokens or Storage Table Data Reader, and anyone using Storage Explorer.

To prove the extent:

- Query the History table for a sample of instances.
- List data-plane role assignments and whether shared-key access is enabled on the account.
- Check whether `traceInputsAndOutputs` was ever `true`, because that copies full payloads into Application Insights.
- If table diagnostic logs were on, query them for reads by unexpected identities. The shape is `StorageTableLogs | where OperationName == "QueryEntities" | summarize count() by RequesterObjectId, AuthenticationType` (shape only, check the current docs). If logs were off, you can't prove who read the data. Treat it as a potential breach and involve the data protection officer.

**2. Production architectural fix**

1. **Contain within hours:**
   - Move the app to an identity-based connection; the extension supports this from v2.7.0. Grant the managed identity Storage Blob, Queue and Table Data Contributor.
   - Set `allowSharedKeyAccess=false`, remove human data-plane roles, add private endpoints, and send `StorageRead` and `StorageWrite` logs to Log Analytics.
2. **Stop new exposure.** The starter passes only an opaque `appointmentId`. Activities fetch patient details from the system of record using the managed identity, and return non-identifying results such as a slot ID or a status. Apply the same rule to external events, custom status and exception messages. Ship this as a new orchestrator name, not an in-place edit; see [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy).
3. **Purge the backlog.** Purge works only on Completed, Failed or Terminated instances, and bulk purge is I/O-heavy on Azure Storage. So walk it one creation-day at a time, from go-live:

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

4. **Deal with in-flight instances.** Either let them finish on the old code and catch them in a final purge pass, or terminate them, restart them with reference inputs, then purge.
5. **Sweep the leftovers:**
   - Check that the `-largemessages` container is empty for purged instances, and check its blob soft-delete and versioning retention.
   - Look for older task hubs left behind by past `hubName` changes.
   - Check Application Insights retention, if payload tracing was ever on.
6. **Guardrails:**
   - Run a daily retention purge, for example completed instances older than 30 days.
   - Or move new work to Durable Task Scheduler: its autopurge is on by default with 30-day retention, adjustable from 0 to 90 days. It applies only to terminal instances.
   - Add an Azure Policy that denies shared-key access.
   - Add a code-review rule: orchestration inputs are identifiers, never records.

**3. Key trade-offs**

- **Purging destroys workflow evidence.** If clinical audit needs it, first write a redacted audit record to an append-only store.
- **Reference passing adds a read per activity.** That means more latency and a runtime dependency on the system of record, but the read happens in activities, which can retry.
- **App-level encryption through a custom serialiser is possible**, but Microsoft recommends it only for short-lived orchestrations. A long-running instance can outlive the key that encrypted its history.
- **Customer-managed keys on the storage account** satisfy key-custody controls, but they don't stop readers who hold data-plane access.

#### Follow-up question and quick answer

> **Follow-up:** Can we isolate the data by giving each clinic its own task hub in the same storage account?
>
> **Quick answer:** No. Microsoft states that task hubs in the same backend are not a security boundary: anyone with access to the storage account or database reaches every hub. Real tenant isolation needs separate storage accounts, or separate Durable Task Scheduler instances.

> 🔗 **Go deeper:** [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) · [Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service)

### Q29. Durable Functions or Logic Apps for approvals

> **Scenario.** A procurement approval flow has human approvals lasting up to 30 days, 12 external system calls and business analysts who want to change the steps. Durable Functions or Logic Apps Standard? Which do you choose, and where does each one break first?

#### Architectural answer

**1. Root cause / core challenge**

Both tools can wait 30 days cheaply. What decides it is who owns change.

- **Durable Functions** is code-first. A step change needs a developer, a build and a deployment. Each deployment must also stay compatible with every in-flight instance.
- **Logic Apps Standard** is designer-first. It has more than 1,400 prebuilt connectors and stateful workflows that persist every action's state to storage.

The hidden coupling is time multiplied by change rate. Suppose the team deploys weekly and approvals last up to 30 days. Then at any moment about 30 / 7 ≈ 4–5 generations of the process are running at once. In Durable Functions, every generation is code you must keep replay-compatible. In Logic Apps, it is a deployment discipline you must enforce.

Map each requirement to each tool:

| Requirement | Durable Functions | Logic Apps Standard |
|---|---|---|
| 30-day waits | Durable timer plus `WaitForExternalEvent`. .NET and Java timers can be arbitrarily long; JavaScript, Python and PowerShell cap at 6 days, so you loop. | Stateful run duration defaults to 90 days. |
| 12 external calls | You write the auth, retry and throttling code for each one. | Prebuilt or custom connectors. |
| Analysts edit steps | Not realistic. | The designer, with the workflow JSON kept in Git. |
| Monitoring | Application Insights, plus the Durable Task Scheduler dashboard. | Run history in the portal, Azure Monitor Logs and Application Insights. |

**2. Production architectural fix**

Choose **Logic Apps Standard** as the process owner, with guardrails. Delegate to Functions only where code clearly wins.

1. **Model the approval as a stateful workflow.** Use an approval or webhook action for each approver, plus a parallel escalation branch on a delay, for example a reminder on day 7 and escalation on day 14.
2. **Size retention above the longest run.** In Standard, run duration is tied to the run-history retention in force when the run started, and it should never exceed that retention. Approvals of 30 days plus escalations fit inside the 90-day default. If you raise it, set both values:

```bash
# shape only — check the current docs; values are illustrative
az logicapp config appsettings set -g rg-procurement -n la-procurement \
  --settings Workflows.RuntimeConfiguration.RetentionInDays=120
# Host setting Runtime.FlowMaintenanceJob.RetentionCooldownInterval
# controls how often old runs are swept (default 7 days).
```

3. **Govern analyst change.** Analysts edit in a dev Logic App. Export the workflow JSON to Git and promote it through a pipeline to test and production. Never edit production in the designer. Make breaking changes as a new workflow (`procurement-v2`), so new requests start there while old runs drain. Check the current docs for how your version treats runs already in flight before you rely on in-place edits.
4. **Push heavy logic into code.** Complex scoring, large data shaping or bulk fan-out run as Azure Functions called from the workflow. A Durable sub-process is reserved for steps needing thousands of parallel tasks.
5. **Protect run history.** Turn on Secure Inputs and Secure Outputs on actions that carry supplier bank or personal data, so the run history doesn't become the next audit finding (see Q28).
6. **Compensation across the 12 systems** is a saga problem. Keep it to "each step has a named undo action", and see Module 5 for the pattern depth.

**Where each one breaks first:**

- **Logic Apps Standard:**
  - Expression-heavy branching becomes unreadable.
  - `Until` loops default to 60 iterations and a 1-hour timeout (maximum 5,000 iterations), which bites reminder loops.
  - Runs that outlive retention vanish from history.
  - Uncontrolled designer edits in production.
- **Durable Functions:**
  - Analysts are locked out.
  - Long-lived instance versioning across weekly deployments (Q24).
  - Twelve hand-written integrations to maintain.
  - Payload hygiene in the task hub.

**3. Key trade-offs**

- **Operations.** Logic Apps Standard runs on a hosting plan plus storage transactions for stateful runs. Durable runs on a Functions plan plus its backend. Neither is free while waiting, but both are near-idle.
- **Testability.** Durable Functions are unit-testable C#. Logic Apps testing is improving; a code-first C# SDK for Standard is in preview.
- **When I would choose Durable Functions:** developers own the steps, the flow is algorithmic rather than integration-heavy, or it needs high-throughput fan-out.
- **Hybrid is normal.** The Microsoft comparison explicitly supports calling functions from workflows and workflows from functions.

#### Follow-up question and quick answer

> **Follow-up:** Analysts want to insert a new approval tier while 400 requests are mid-approval. What happens?
>
> **Quick answer:** Treat it as a new workflow version. Route new requests to `procurement-v2` and let the 400 runs finish on v1. If those 400 also need the tier, cancel and resubmit them deliberately, with an audit note. The Durable equivalent is orchestration versioning, which is exactly what weekly deployments against 30-day instances make painful.

> 🔗 **Go deeper:** [Q38. Asynchronous request-reply with Durable Functions](#dp-interview-senior/h-q38-how-do-you-implement-asynchronous-request-reply-with-durable-functions-and-what-are-the-edge-cases) · [Pattern: Saga](#dp-saga/h-pattern-saga)

### Q30. Sharding a hot seat-inventory entity

> **Scenario.** A concert-ticketing site keeps seat inventory in Durable Entities, and one hot entity for a headline show becomes the bottleneck at 2,000 updates per second. Why does a single entity serialise its work, and how do you shard it without overselling seats?

#### Architectural answer

**1. Root cause / core challenge**

A durable entity is a tiny actor. To prevent conflicts, it runs operations **serially, one after another**, on one thread, and it is pinned to one partition. That single-writer design is exactly what stops overselling, and exactly why one entity can't scale.

Microsoft's Azure Storage performance target for a single entity is about 64 operations per second, measured with extended sessions on a small VM. Against 2,000 updates/s, that is 2,000 / 64 ≈ 31× over the line.

Two hidden multipliers make it worse:

- **State size.** A whole-show seat map holds tens of thousands of seats, and every batch deserialises and rewrites it. On Azure Storage, anything over 45 KB is compressed into a blob. On Durable Task Scheduler, entity state is capped at 1 MB.
- **Batching.** Up to 5,000 operations per batch outside Consumption (50 on Consumption) improves throughput, but each operation still waits its turn. Any I/O inside an operation blocks every queued buyer.

To prove it:

- Watch the queue length of the one control queue (`<hub>-control-0N`) that owns the entity, while the other partitions sit idle.
- Chart the gap between a signal being sent and the operation being processed.
- Measure entity state size per batch.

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

1. **Immediate.** Throttle demand before it reaches the entity, using admission control or a waiting room and a per-user limit on holds.
2. **Shard by ownership, not by counter.** Each seat belongs to exactly one `SeatBlock` entity, keyed `{showId}:{blockId}`. Illustratively, 60,000 seats / 100 blocks = 600 seats per shard, and 2,000 / 100 = 20 operations/s per shard on average. Every seat still has a single writer, so overselling is impossible by construction. There is no global "seats left" counter, which would simply recreate the hot entity.
3. **Check and set inside one operation.** `Hold` succeeds only if every requested seat in that block is free, then marks them held with an expiry. Pass in the time rather than reading the clock, so the operation is testable.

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

4. **Route "best available" requests** using an approximate read model refreshed every few seconds. The read model is only a hint; the entity is the arbiter. A rejection means "try the next block", never "sold".
5. **Handle groups that span blocks** with an orchestration that opens a critical section using `LockAsync` on both block entities. Critical sections are deadlock-free by design, but they can't be nested or start sub-orchestrations. Alternatively, keep group bookings inside one block.
6. **Keep operations pure.** No payment or database calls inside entity operations. Checkout runs in an orchestration with activities, and calls `Release` when a hold expires or a payment fails.
7. **Size against the backend:**
   - On Azure Storage, entities hash onto at most 16 partitions, so entity work can't spread beyond 16 workers. Load-test it.
   - Durable Task Scheduler processed about 5× more work items in Microsoft's benchmark, and honours `maxConcurrentEntityFunctions`.
   - If you still miss the target, per-seat records with optimistic concurrency (ETags) in Azure Cosmos DB are the better tool for a high-contention inventory.

**3. Key trade-offs**

- **More shards mean less contention, but more routing misses.** Best-available requests can bounce between blocks. Premium blocks also skew hot, so shard them more finely.
- **The read model is eventually consistent.** It can show seats that are already held. That is acceptable for display and routing, never for a decision.
- **Cross-block locks serialise both blocks** while they are held, so keep critical sections short.
- **Entities give simple single-writer semantics.** A database gives higher throughput but needs explicit concurrency control.

#### Follow-up question and quick answer

> **Follow-up:** How do you show "seats remaining" to 200,000 browsers without touching the entities?
>
> **Quick answer:** A timer-triggered function reads block states every couple of seconds through the entity client. It caches the totals in Redis or at the CDN, and the browsers read only the cache. The number is approximate by design. The block entities remain the only authority on whether a hold succeeds.

> 🔗 **Go deeper:** [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes) · [Deep dive 3: the inventory gate and the slot claim](#sd-case-flash-sale/h-deep-dive-3-the-inventory-gate-and-the-slot-claim)

### Q31. Two slots sharing one task hub

> **Scenario.** Staging and production slots of a Durable Functions app share one storage account and task hub name. Production orchestrations now stall at random or complete with staging code. What happened, and how do you isolate task hubs across slots and environments?

#### Architectural answer

**1. Root cause / core challenge**

A task hub is just a name prefix in storage: queues, the `Instances` and `History` tables and lease blobs. Two slots with the same `hubName` and connection are, to the runtime, two apps on one hub. Microsoft says apps sharing a task hub compete for messages, with undefined behaviour including stuck orchestrations, and that each staging slot needs a unique hub name.

The symptoms come from the **app lease**. Since extension 2.3.0, `useAppLease` defaults to `true`. The first app to start takes an app-level blob lease, and only that app processes the hub's queues. The others wait until the lease expires.

- When **staging** holds the lease, it runs every production instance on staging code. Those instances complete with the wrong logic, or fail replay if the code differs (see [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)).
- Who holds the lease depends on restart order. Every deploy, restart or scale event can move it, and production stalls while the handover waits for expiry. That is why it looks random.

How the names collided: either `hubName` is hard-coded in `host.json`, which ships identically to both slots, or it comes from an app setting nobody marked as a slot setting, so a swap carried it across.

To prove it:

- Resolve the hub name in both slots: `host.json` plus `az functionapp config appsettings list --slot staging`.
- List the storage account. One set of `<hub>Instances`, `<hub>History` and `<hub>-control-0N` objects means one hub.
- In Application Insights, group orchestrator executions for production instance IDs by `cloud_RoleInstance`. Staging hosts appearing there is the smoking gun.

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

1. **Contain.** Stop the staging slot so production can take the lease when it expires. Freeze staging deploys.
2. **Rename staging, never production.** A new hub name creates a new, empty hub, and the old data is not deleted. Renaming production would strand its in-flight instances.
3. **Triage the overlap window.** Reconcile instances that staging hosts completed against business state; handle failed ones with the Q24 playbook.
4. **Make the hub name configuration, and pin it to the slot.** Use `"hubName": "%TaskHubName%"`. Names must be alphanumeric, start with a letter and be 3–45 characters, so `ordersprod`, not `orders-prod`. Give each slot its own storage account through a dedicated connection, so the slots share neither a name nor a namespace.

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

5. **Pick one swap model deliberately:**
   - **Hub stays with the slot** (the sticky settings above). Production always drains the production hub. After a swap, new code replays old instances, so orchestration versioning is mandatory.
   - **Hub travels with the code.** This is Microsoft's status-check pattern: the Durable connection is *not* a slot setting, and each slot uses its own storage account. Old instances keep draining on old code in the staging slot, but you must drain that hub before the next deploy overwrites it. Microsoft positions it for orchestrations under 24 hours with idle windows.
6. **Isolate environments as security boundaries.** Dev, test and production get separate storage accounts, or separate Durable Task Scheduler task hubs. Task hubs in one backend are not a security boundary ([Q28](#sa-m01/h-q28-patient-data-in-task-hub-history)). On Durable Task Scheduler, scope **Durable Task Worker** to one task hub per slot identity. Slot identities don't swap, so a mis-wired staging slot fails closed.
7. **Guardrails.** Fail CI if `hubName` isn't a `%setting%`, or if `slotConfigNames` misses the hub settings. Add a staging smoke test that asserts its resolved hub differs from production's. Keep `useAppLease` on: it limited the damage to one slot at a time.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hub stays with the slot | Simple mental model, no drain windows | Every breaking change needs versioning |
| Hub travels with the code | Old instances finish on old code | Drain gate before each deploy; not for 24/7 flows |
| Storage account per slot | No shared namespace or keys | Extra accounts, role assignments and monitoring |
| Durable Task Scheduler per environment | RBAC per task hub, dashboard | Separate resource and bill |

#### Follow-up question and quick answer

> **Follow-up:** Why not rely on the default task hub name, which comes from the app name?
>
> **Quick answer:** Microsoft's own guidance still says to give each staging slot a unique, explicitly configured name, so the default is not a slot-isolation guarantee. Explicit, slot-sticky names are also auditable in a pipeline check. And any blue-green move to a new app silently gets a new, empty hub, which strands the old app's in-flight instances.

> 🔗 **Go deeper:** [Q4. Slot swap that pointed production at staging](#sa-m01/h-q4-slot-swap-that-pointed-production-at-staging) · [Q20. Keyless AzureWebJobsStorage across 60 apps](#sa-m01/h-q20-keyless-azurewebjobsstorage-across-60-apps)

## Virtual Machines and VM Scale Sets (Q32–Q42)

### Q32. Private subnet strands a new scale set

> **Scenario.** A manufacturer deploys a new VM Scale Set into a VNet created in May 2026 from last year's unchanged template. Instances boot, but extensions cannot download agents and OS activation fails. What is the root cause, and which explicit outbound option do you choose for this fleet?

#### Architectural answer

**1. Root cause / core challenge**

**Default outbound access** was an implicit, Microsoft-owned public IP that VMs used when nobody configured egress. For the networking API version released after 31 March 2026, subnets in **new** VNets default to `defaultOutboundAccess=false`, which makes them private. The portal already behaved that way. Existing VNets are unchanged.

The catch in "unchanged template": deployments that use an older API version keep the old, implicit behaviour. So check which of two paths removed the egress:

- **The subnet really is private.** The VNet was created through a path that uses the new API: the portal, a CLI or PowerShell call, or a shared module whose API version was bumped.
- **The scale set uses Flexible orchestration.** Flexible instances never get default outbound access, whatever the subnet says. Since November 2023, CLI and PowerShell create Flexible scale sets when no mode is given.

Either way, the instances have no route to public endpoints:

- Windows activation calls `azkms.core.windows.net:1688` and fails with 0xC004F074 ("No Key Management Service (KMS) could be contacted").
- Extensions that fetch agents or packages from vendor or distribution endpoints time out.
- VMs in a private subnet can still reach Azure Storage in the same region. That makes the failure look partial and confusing.

To prove it:

- `az network vnet subnet show --query defaultOutboundAccess` returns `false`.
- `az vmss show --query orchestrationMode` shows the mode.
- On an instance, `Test-NetConnection azkms.core.windows.net -Port 1688` fails. A Network Watcher connectivity check to a package mirror fails too.

**2. Production architectural fix**

1. **Don't "fix" it by re-enabling default outbound.** Setting the subnet back to non-private is allowed. But the IP can change without notice and differs between scale set instances, and Flexible instances wouldn't get it anyway.
2. **Choose the egress option. My default for this fleet is NAT Gateway StandardV2 on the scale set subnet:**
   - It is subnet-level, so every new instance inherits it with no per-VM configuration.
   - It provides outbound immediately, with no route table.
   - It is zone-redundant.
   - It gives you customer-owned static IPs that suppliers and licence servers can allowlist.

| Option | Choose it when |
|---|---|
| NAT Gateway StandardV2 | The default for VM fleets |
| Hub firewall through a UDR to 0.0.0.0/0 | Policy requires FQDN filtering or inspection, typical for plant-network integration. The UDR overrides NAT, so put NAT on the firewall subnet instead |
| Load balancer outbound rules | A public Standard load balancer already fronts the fleet. You then own the SNAT port allocation per instance |
| Instance-level public IPs | Almost never: they expose inbound attack surface on every instance |

Learn documents the precedence as: UDR to an appliance or gateway, then NAT gateway, then instance public IP, then load balancer outbound rules.

3. **Re-run the failed steps.** Reapply the extensions (`az vmss update-instances`, or reimage). Activation retries on its own.
4. **Shrink what needs the internet.** Bake agents into an Azure Compute Gallery image, so boot downloads nothing. That also speeds up scale-out. Mirror packages privately, and use private endpoints for Azure services.
5. **Fix the template, not just the subnet.** Declare `defaultOutboundAccess: false` and the NAT association explicitly, and pin API versions on purpose:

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

6. **Guardrail.** Add a CI rule such as PSRule's `Azure.VNET.PrivateSubnet`, plus an Azure Policy that audits subnets with VMs but no NAT gateway or firewall route. Check the current built-in policy list before you write a custom one.

SNAT design and port maths belong to [Module 3](#sa-index-1/h-outbound-connectivity-nat-gateway-and-snat-exhaustion).

**3. Key trade-offs**

- **StandardV2 needs StandardV2 public IPs.** It has no in-place upgrade from Standard, and it isn't offered in a few regions (for example Canada East and West India). There, use a zonal Standard NAT gateway.
- **New egress IPs** mean every supplier allowlist must be updated before go-live.
- **A hub firewall** adds per-GB processing and a hop of latency, but it gives you FQDN rules and logs.
- **Baked images** need an image pipeline, which is worth it for fast, internet-independent scale-out.

#### Follow-up question and quick answer

> **Follow-up:** The template pins an old API version, so the subnet isn't private. Why do Flexible instances still have no egress?
>
> **Quick answer:** Flexible orchestration is secure by default: its instances never get a default outbound IP, so they need an explicit method regardless of the subnet flag. Uniform instances in the same subnet would have worked, which is why the template "worked last year".

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration)

### Q33. Inventory 300 VMs on default outbound

> **Scenario.** A retail chain's 300 legacy VMs in older VNets still depend on default outbound access, and an auditor wants proof of which ones can reach the internet and explicit egress before any new subnet is added. How do you inventory them and cut over without breaking patching?

#### Architectural answer

**1. Root cause / core challenge**

Default outbound access is a **behaviour, not a resource**, so there is nothing to list in the portal. The 2026 change made only *new* VNets private by default. Existing VNets keep handing out default outbound IPs, even to new VMs, until someone makes the subnet private.

"Can reach the internet" has three separate layers of evidence, and the auditor needs all three:

1. **Configuration:** the VM has no explicit method (NAT gateway, firewall route, public IP or load balancer outbound) and sits in a non-private subnet.
2. **Effective path:** the NIC's effective route for 0.0.0.0/0 is `Internet`, and the effective NSG still allows outbound.
3. **Observed traffic:** the VM actually opened flows to public IPs.

There is a trap in layer 1. A NIC can carry a default outbound IP (`defaultOutboundConnectivityEnabled=true`) while its traffic really leaves through a NAT gateway or firewall. Learn says that IP isn't used unless the explicit method is removed. So the flag alone over-reports.

Patching is the hidden dependency: Windows Update, KMS activation and Linux distribution mirrors all ride on default outbound today. Learn also warns that, once a subnet is private, UDRs with next hop `Internet` break. Old hub-and-spoke designs often use exactly such routes to bypass the firewall for KMS or service tags.

**2. Production architectural fix**

1. **Build the inventory in one evening:**
   - Azure Advisor, under Operational Excellence, has two recommendations: "Add explicit outbound method to disable default outbound", one for VMs and one for scale sets. Each lists the affected NICs.
   - Cross-check with Azure Resource Graph. A Microsoft community query infers default outbound from the absence of NAT, firewall route, public IP and load balancer outbound, and it flags Basic load balancers too. Add the NIC flag:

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

2. **Collect evidence of real traffic.** Turn on VNet flow logs with traffic analytics for two to four weeks. NSG flow logs can no longer be created and retire on 30 September 2027. The output tells you, per VM, which public destinations it actually uses: patch endpoints, KMS, suppliers. Give the auditor a matrix of VM × flag × explicit method × observed public flows.
3. **Find source-IP dependencies.** Any supplier that allowlists today's egress needs the new NAT IPs *before* the cutover. Default outbound IPs can change without notice, so a hidden allowlist is already a risk.
4. **Cut over by subnet, because NAT is per subnet.** Pilot about 10% (30 VMs) in one subnet. The order is what keeps patching alive:
   - Attach NAT Gateway StandardV2, or a UDR to the hub firewall with rules for Windows Update, `azkms.core.windows.net:1688` and your Linux mirrors. NAT takes over all new connections at once, with no route change.
   - Validate: an on-demand Azure Update Manager assessment, `slmgr /ato`, and `apt-get update` or `dnf check-update`. Replace any `Internet` next-hop UDRs.
   - Then set `defaultOutboundAccess=false`. Running VMs are untouched.
   - Clear each VM's flag at its next maintenance window. Only a stop and deallocate removes the default IP, so schedule it with patching.
   - Do these steps in the wrong order, for example private and deallocate before NAT, and the next patch run fails.
5. **Gate every new subnet.** Templates declare `defaultOutboundAccess: false` plus an egress association. A CI rule (`Azure.VNET.PrivateSubnet`) and an Azure Policy audit back that up. A weekly Resource Graph export feeds the auditor's dashboard until it reads zero.

Design-level SNAT and firewall-versus-NAT economics live in [Module 3](#sa-index-1/h-outbound-connectivity-nat-gateway-and-snat-exhaustion).

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Flow logs for 2–4 weeks | Per-GB collection plus traffic analytics | Use 1 week for subnets with no partner traffic |
| NAT per subnet | One NAT gateway and IPs per VNet | Central inspection mandated: use the hub firewall |
| Deallocate in patch windows | A reboot per VM | Never for a 24/7 single-instance VM; plan a failover first |
| Firewall rules for patch endpoints | Rule upkeep as endpoints change | Use service tags or FQDN tags where they exist |

#### Follow-up question and quick answer

> **Follow-up:** Advisor still flags a VM whose subnet already has a NAT gateway. Is the auditor right that it uses default outbound?
>
> **Quick answer:** Not necessarily. Learn says a default outbound IP can stay assigned in a non-private subnet even with NAT or a firewall route, but it isn't used for egress while that explicit method exists. Show flow logs leaving through the NAT IP. Then make the subnet private and deallocate the VM to clear the flag for good.

> 🔗 **Go deeper:** [Q33. How does outbound internet access work in Azure, what is SNAT port exhaustion, and why use NAT Gateway?](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control)

### Q34. Health signal that lets a bad image roll

> **Scenario.** A payments gateway's VM Scale Set rolls out a new image with rolling upgrades. Load balancer probes pass, but 30% of transactions fail because instances report healthy before the app finishes warming up. How do you fix the health signal and upgrade policy so a bad image stops itself?

#### Architectural answer

**1. Root cause / core challenge**

A rolling upgrade has exactly one brake: **per-instance health**. If that signal says "healthy" when the process merely listens on its port, every batch passes. The load balancer then routes payments to instances that haven't loaded keys, opened HSM or tokeniser sessions, warmed connection pools or JIT-compiled hot paths. The probe checked liveness while the business needed readiness.

The default policy makes it worse. A batch size of 20%, unhealthy thresholds of 20% and a 2-second pause between batches mean nothing bakes.

Illustrative arithmetic: with 20 instances in batches of 4, the second batch is upgraded while the first is still cold. Six cold instances out of 20 behind an evenly spreading load balancer is 6 / 20 = 30% of new transactions.

A *bad* image fails in the same way and never trips `maxUnhealthyUpgradedInstancePercent`, because it is "healthy" too.

To prove it:

- `az vmss rolling-upgrade get-latest` shows every instance succeeded.
- Chart the failure rate per `cloud_RoleInstance` against minutes since instance start. Failures cluster in the first minutes.
- The load balancer's health-probe status per backend IP was "up" during those minutes.

**2. Production architectural fix**

1. **Stop and roll back.** Run `az vmss rolling-upgrade cancel`, point the model back at the last good Azure Compute Gallery image version (pin versions, never `latest`), and start a new rolling upgrade.
2. **Build a real readiness endpoint, `/health/ready`:**
   - While warming up, return 503.
   - When warm, after a synthetic transaction succeeds, return 200 with `{"ApplicationHealthState": "Healthy"}`.
   - Return `Unhealthy` only for instance-local faults.
3. **Use the Application Health extension with Rich Health States** (type handler version 2.0). Flexible scale sets require the extension for rolling upgrades. Uniform sets can use it instead of the probe. A scale set takes one health source, so drop the load balancer probe as the *scale set's* source.

   Rich states add **Initializing**. It ends only after `numberOfProbes` consecutive identical Healthy or Unhealthy results, or when `gracePeriod` (maximum 14,400 s) expires, which yields Unknown. A rolling upgrade waits while an instance is Initializing, and treats Unknown as Unhealthy. So the 503s keep the instance Initializing, and a never-warming bad image ends Unknown and counts against the upgrade.
4. **Point the load balancer's HTTP probe at the same path**, so routing and upgrade gating agree.
5. **Tighten the rolling policy:**
   - Batches of 10%, which is 2 of 20.
   - `maxUnhealthyUpgradedInstancePercent` of 5%: 20 × 5% = 1, so two bad instances in the first batch cancel the upgrade.
   - A 5-minute pause to catch slow failures.
   - `prioritizeUnhealthyInstances` and `maxSurge`, so new instances must be healthy before old ones go.
   - On Uniform, `rollbackFailedInstancesOnPolicyBreach`.
6. **Enable automatic instance repairs** with a grace period longer than warm-up (10–90 minutes). Repairs touch at most 5% of the instances at once, or one at a time below 20 instances.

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

- **Slower rollouts.** Ten batches × (about 3 minutes of warm-up + a 5-minute pause) ≈ 80 minutes for 20 instances.
- **`maxSurge`** pays for extra instances during the rollout, and needs quota for them.
- **A long `gracePeriod`** delays detecting a dead image. Set it to about twice the p99 warm-up, not the maximum.
- **Repairs replace instances from the current model.** If the model holds the bad image, repairs recreate bad VMs until the platform sets repairs to `Suspended`. Alert on that state, and revert the model first.

#### Follow-up question and quick answer

> **Follow-up:** Your readiness check calls the HSM, and the HSM has a 10-minute outage. What happens to the fleet?
>
> **Quick answer:** Every instance turns Unhealthy, the load balancer drains them all, and repairs start replacing healthy VMs, so you have amplified a dependency blip into a full outage. Keep the readiness and repair signal instance-local (warm, configured, able to serve). Report shared-dependency health to alerts and circuit breakers, not to the health extension.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) · [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster)

### Q35. Autoscale blind to a request queue

> **Scenario.** A news site's VM Scale Set autoscales on average CPU, but during a breaking-news spike requests queue for 12 s while CPU sits at 40%. Why did autoscale never fire, which signal should drive it, and how do you get that signal into the autoscale rules?

#### Architectural answer

**1. Root cause / core challenge**

CPU measures utilisation, but the site is failing on **saturation**. Requests waiting 12 s at 40% CPU are blocked, not computing. Typical causes:

- thread-pool starvation from synchronous calls to the CMS or database;
- an exhausted connection pool;
- outbound connection limits;
- the web server's own request-queue limits.

None of these burns CPU, so a CPU rule stays silent while the queue grows. Under starvation, CPU can even *fall*.

Three amplifiers sit on top:

- **Averaging.** `Percentage CPU` is averaged across instances and over a `timeWindow` of at least 5 minutes. A hot subset disappears into the mean.
- **The control loop.** The autoscale job runs every 30–60 seconds, and then new VMs still need boot, extensions and warm-up. Breaking news ramps in seconds.
- **Predictive autoscale doesn't help.** It forecasts only `Percentage CPU` (Average), and only for cyclical patterns with at least 7 days of history. It scales out only.

To prove it:

- Read the autoscale run history: no rule was triggered.
- Application Gateway timing metrics: `BackendFirstByteResponseTime` rises while `BackendConnectTime` stays flat. That puts the delay in the application, not the network.
- Per instance, `requests | summarize p95=percentile(duration,95), n=count() by bin(timestamp,1m), cloud_RoleInstance` set against host CPU. Then a `dotnet-counters` thread-pool queue reading confirms starvation ([Module 9](#sa-index-2/h-thread-pool-starvation-sync-over-async-and-deadlocks)).

**2. Production architectural fix**

1. **Immediate relief.** Raise the profile minimum by hand. More importantly, cache article pages at the edge for 30–60 s: breaking news is a handful of URLs read millions of times ([Module 4](#sa-index-1/h-azure-front-door-global-routing-caching-and-private-link-origins)).
2. **Fix the bottleneck CPU hides.** Make the CMS calls async and cap concurrency to the database. Otherwise new instances just add blocked threads and more database pressure.
3. **Drive scale-out with a per-instance load or saturation signal.** Autoscale can use a metric from another resource. Options, best first:
   - **Application Gateway `AvgRequestCountPerHealthyHost`.** It is already per host and has a `BackendSettingsPool` dimension that the rule can filter on.
   - **An Application Insights metric**, such as in-flight requests per instance. Autoscale supports only the `Standard` and `Azure.ApplicationInsights` namespaces. Use `dividePerInstance` for Sum or Count metrics.
   - **Guest counters**, such as the web server's queue length. Whether Azure Monitor Agent guest metrics are selectable for scale set autoscale needs checking in the current docs.
4. **Calibrate from a load test.** Say one instance holds 1,200 requests per minute at p95 under 500 ms. Scale out at 900, about 75%. Keep CPU as a second scale-out rule: any triggered rule scales out to the highest capacity, while scale-in needs *all* rules. Flapping mechanics are as in [Q2](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale).
5. **Scale out in big steps.** Going from 10 to 34 instances (30,000 / 900) at +1 per 5-minute cooldown takes 24 × 5 = 120 minutes. At +50% it is 10 → 15 → 23 → 35, three actions in about 15 minutes.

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

The fragment above is shape only: check the current docs for the dimension value format.

6. **Cut provisioning time:**
   - Standby pools keep pre-provisioned VMs, stopped (deallocated) or hibernated, which is what Microsoft suggests alongside autoscale. They need Flexible orchestration and a fault domain count of 1.
   - Bake agents into the image.
   - Use predictive autoscale in forecast-only mode for the daily commute peak, with a 5–60 minute pre-launch.
7. **Guardrail.** Alert when p95 breaches the SLO while capacity is below maximum, because that means autoscale is blind again.

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Edge caching of articles | Stale pages for up to the TTL | Live blogs: purge on publish, or use a shorter TTL |
| Request-rate signal | Needs recalibration when the code changes | The app is genuinely CPU-bound: keep CPU primary |
| +50% steps | Overshoot cost on false alarms | Smooth traffic: use smaller steps |
| Standby pool | Disks and IPs billed while idle | Spikes always arrive with warning: use a scheduled profile |

#### Follow-up question and quick answer

> **Follow-up:** Even with the right signal, VMs take minutes and the spike peaks in 90 seconds. What carries those 90 seconds?
>
> **Quick answer:** Headroom and the edge, not autoscale. A minimum sized for a "normal big story" and edge caching absorb the first wave. Load shedding keeps it from becoming a queue: return a lightweight page or 503 with `Retry-After` when in-flight requests pass a limit. Autoscale then catches up for the long tail.

> 🔗 **Go deeper:** [Autoscaling modes](#sd-scaling/h-autoscaling-modes) · [CDNs and the edge: bringing the far end closer](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer)

### Q36. Flexible or Uniform for new scale sets

> **Scenario.** A SaaS platform team creating new scale sets in 2026 wants Uniform orchestration because its old Terraform modules use it. Flexible or Uniform? Which do you choose, and how does the choice affect zone spreading, mixing Spot with regular VMs and managing single instances?

#### Architectural answer

**1. Root cause / core challenge**

The real decision is not "which mode do we like" but "which mode can we never change". The orchestration mode is set when the scale set is created and cannot be updated later, and there is no automated tool to turn a Uniform set into a Flexible one. Picking Uniform today because a module is old locks every new estate into the mode Microsoft no longer recommends. Microsoft Learn names Flexible as the recommended mode for new scale sets, and the Azure CLI and PowerShell now create Flexible by default.

The hidden coupling is the instance type. Flexible instances are ordinary `Microsoft.Compute/virtualMachines` resources. Uniform instances are scale-set child VMs that the standard VM APIs, per-VM tags and RBAC, Azure Backup and Azure Site Recovery do not see. Most of the "Uniform is simpler" feeling comes from the old Terraform resource (`azurerm_linux_virtual_machine_scale_set` creates Uniform; Flexible needs `azurerm_orchestrated_virtual_machine_scale_set`, shape only — check the current provider docs), not from the platform.

How to prove what you have today: run an Azure Resource Graph query on `Microsoft.Compute/virtualMachineScaleSets` and project `properties.orchestrationMode`, then list which sets need Backup, Spot or per-VM operations.

**2. Production architectural fix**

1. **Default to Flexible for every new general-purpose scale set.** Keep a short, written exception list for Uniform: Service Fabric node types, AKS-managed node pools (AKS owns those), and InfiniBand HPC that needs a single placement group.
2. **Rewrite the module once, not per team.** The Learn migration checklist tells you what changes:
   - Remove the load balancer NAT pool (use per-instance NAT rules) and the overprovisioning flag.
   - Set `platformFaultDomainCount` (1 for max spreading) and `singlePlacementGroup = false`.
   - Use a user-assigned managed identity (Flexible does not take system-assigned).
   - Replace the load balancer health probe with the Application Health extension; Flexible needs it for rolling upgrades and automatic instance repairs.
   - Give explicit outbound access (NAT Gateway on the subnet). Flexible instances created by autoscale get no default outbound access.
3. **Zone spreading.** Both modes spread across 1, 2 or 3 zones. Flexible also lets you place one VM in a named zone and fault domain, and keeps fault-domain guarantees up to 1,000 instances. Use zones 1–3 with max spreading and best-effort zone balance for stateless tiers.
4. **Spot with regular VMs.** Only Flexible can mix them. Spot Priority Mix keeps `baseRegularPriorityCount` regular VMs and splits the rest by `regularPriorityPercentageAboveBase`. Instance mix (up to five VM sizes in one set) is also Flexible-only. A Uniform set is all Spot or all regular.
5. **Single instances.** In Flexible you start, stop, back up, tag, protect or attach and detach individual VMs with the normal VM APIs, and you can keep or delete a VM's NIC and disks.
6. **Guardrail.** Add a policy (or a Terraform module test) that rejects `orchestrationMode = Uniform` unless the set carries an approved exception tag.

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
| Spot plus regular, multiple sizes | Yes | No |
| Backup, Site Recovery, per-VM RBAC and tags | Yes | No |
| Image-based automatic OS upgrades | Preview | Generally available |
| Default outbound access | None, so you must design egress | Yes |
| Service Fabric, AKS node pools | No | Yes |

- **Cost of the change:** one module rewrite and a learning curve for operators (Resource Graph instead of the scale-set VM APIs).
- **Choose Uniform** only for the exception list above, or if a set depends on GA automatic OS image upgrades and cannot wait for the Flexible preview to reach GA.

#### Follow-up question and quick answer

> **Follow-up:** The AKS team says its node pools are Uniform scale sets. Doesn't that contradict your rule?
>
> **Quick answer:** No. AKS creates and owns those Uniform sets, and you never author them in Terraform. The Flexible default applies to scale sets your teams build and operate themselves, where Backup, Spot mixing and per-VM control matter.

> 🔗 **Go deeper:** [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration) · [Virtual Machines and Virtual Machine Scale Sets](#azs-compute/h-virtual-machines-and-virtual-machine-scale-sets)

### Q37. Zonal allocation failure blocks a scale-out

> **Scenario.** A zone-redundant VM Scale Set for a travel booking engine fails to grow from 30 to 60 instances during a regional demand spike, with allocation failures in one zone while two zones have room. How do you get capacity now, and how do you design so it cannot happen again?

#### Architectural answer

**1. Root cause / core challenge**

The scale set never asked for "60 VMs in the region". It asked for 10 more of one exact size in *each* zone: 30 is 10/10/10, and a balanced 60 is 20/20/20. One zone has run out of that size, so every request there fails with `ZonalAllocationFailed`, or with `OverconstrainedZonalAllocationRequest` if extra constraints such as Accelerated Networking, Ultra Disk, Premium SSD v2 or a proximity placement group narrow the pool. Quota is not capacity: quota is permission, capacity is hardware in that zone.

Zone balance then decides how bad it gets. A scale set counts as balanced when every zone is within ±1 VM. With **strict** balancing (`zoneBalance = true`), any scale-out that would leave the set unbalanced is blocked, so the 20 VMs the other two zones could host are refused as well. With **best-effort** balancing, Learn allows a temporary imbalance when one zone is unavailable. Do not assume a capacity shortfall counts as "unavailable"; check what actually happened.

How to prove it:

- Filter the activity log for failed `Microsoft.Compute` writes on the scale set and read the error codes per zone.
- Count instances per zone with Resource Graph (`properties.zones` or the VM's `zones` field).
- Read `zoneBalance` and the SKU from the scale set model. For Uniform, also read `singlePlacementGroup`: a single placement group scopes allocation to one cluster.

**2. Production architectural fix**

*Capacity now (minutes):*

1. **Add an overflow scale set in the two healthy zones.** Use the same image and the same load balancer backend pool, pin it to the two zones that have room, and scale it to 20. That gives 50 at once, and the main set can catch up later.
2. **Try a sibling size in the starved zone.** The error often suggests alternative sizes. Pick one with the same storage interface, generation and security profile (for example, the AMD and Intel variants of the same v5 size) and add it through the overflow set.
3. **Shed non-critical load.** Serve cached fare search at the edge and queue confirmation emails, so the 50 instances carry bookings.

*So it cannot recur:*

4. **Reserve the floor with On-demand Capacity Reservations.** Create a capacity reservation group with eligible zones 1–3 and one reservation of the size per zone. Reserve what you cannot lose, say 15 per zone (45 in all). It is billed at the pay-as-you-go rate whether used or not, but Reserved Instances and savings plans apply to it, and it carries a capacity SLA. VMs beyond the reserved quantity "overallocate" the group, which has no SLA.
5. **Put burst on a second, instance-mix scale set.** Instance mix (Flexible only) takes up to five sizes with `allocationStrategy = capacityOptimized`. The sizes must share architecture, storage interface, local disk layout and security profile, and instance mix does not support capacity reservations. That is why the reserved core and the flexible burst live in two scale sets.
6. **Keep zones honest after the spike.** Use best-effort balancing for this stateless tier and turn on Automatic Zone Balance. It moves one VM at a time, creating the new VM before it deletes the old one, so leave one VM of quota and autoscale headroom.
7. **Guardrails.** Alert on failed scale actions in the activity log, pre-scale with a scheduled autoscale profile before known peaks, and review reservation size every quarter.

```mermaid
flowchart LR
  lb["Load Balancer"] --> core["Core scale set<br/>15 per zone"]
  lb --> burst["Burst scale set<br/>instance mix, 4 sizes"]
  crg["Capacity reservation group<br/>zones 1, 2, 3"] --> core
  burst --> z["Any zone with capacity<br/>capacityOptimized"]
  core --> zz["Zones 1, 2, 3<br/>SLA-backed"]
```

**3. Key trade-offs**

- **Reserving 45 while you run 30 off-peak** means paying for 15 idle units (15 × the VM rate), unless a reservation or savings plan absorbs them. Reserve the must-have floor, not the peak.
- **Instance mix** buys allocation success at the price of mixed performance. Keep the sizes close in vCPU and memory: the load balancer spreads flows evenly, so the small ones saturate first.
- **Strict zone balance** protects zone resilience, but it turns a single-zone shortage into a total scale-out failure. Use it only where an uneven spread is worse than missing capacity.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the set regional (non-zonal), so Azure can put VMs wherever there is room?
>
> **Quick answer:** It does widen the allocation pool, but you lose any guarantee of spread across zones: a zone outage could take most or all of the instances, and you drop to the non-zonal SLA. For a booking engine, reserve the zonal floor and let burst capacity be flexible instead.

> 🔗 **Go deeper:** [Availability zones vs regions](#services-scale/h-availability-zones-vs-regions) · [Availability zones vs availability sets](#az-interview-tier2/h-q30-availability-zones-vs-availability-sets-what-does-each-protect-against)

### Q38. Bake-off and rollout from v5 to v7

> **Scenario.** A platform team wants to move 800 v5 D-series VMs to the v7 families, AMD Turin `Dasv7` or Intel Xeon 6 `Dsv7`, for an expected 20% lower cost per transaction. How do you run the bake-off, what can break in images and disks, and how do you roll it out?

#### Architectural answer

**1. Root cause / core challenge**

Two things are hidden in this request. First, "20% cheaper" is a hypothesis about *cost per transaction at the SLO*, not about the hourly price or a benchmark. Second, v5 to v7 is not a resize. Learn's v6/v7 modernisation guide lists what changes underneath:

- **Boot:** v6 and v7 are Generation 2 (UEFI). Trusted Launch is the default for Gen2 but is not required.
- **Storage:** disks are presented over NVMe. The disk controller is fixed when the VM is created, so you cannot resize a SCSI size into a remote-NVMe size. On Windows you also cannot resize between a size with a temp disk and one without.
- **Networking:** the MANA adapter needs a current driver (Linux kernel 5.15 or later).
- **Local disk:** only on sizes with a `d` (such as `Ddsv7`), presented as NVMe. On Linux it is raw, not auto-formatted, and re-created on every deallocate.
- **Encryption and hibernation:** Azure Disk Encryption is not available on v6 or v7, so you need encryption at host. No v6 or v7 sizes are listed for hibernation yet.
- **Commercial:** quota, Reserved Instances and savings plan scoping are per family.

How to prove readiness: use Resource Graph to list size, `securityProfile.securityType`, image reference and any Azure Disk Encryption extension for all 800 VMs. In the guest, grep `/etc/fstab` and scripts for `/dev/sd*` and `/dev/disk/azure/scsi1/lun*`, and check the kernel version.

**2. Production architectural fix**

1. **Classify the 800.** Use the guide's patterns: image-based pools (replace the whole pool), customer-managed VMs (redeploy one by one) and appliances (vendor certification is a gate). Most of the gain comes from the pools.
2. **Fix the image once.** Build a Gen2 image that is NVMe- and MANA-ready with Azure VM Image Builder and publish it to Azure Compute Gallery. Mount disks by UUID or label, refresh the VM agent, and format and mount the `d`-size local disk at boot if you use it.
3. **Run the bake-off.** Use three arms in the same region and zone: `D8s_v5` (control), `D8as_v7` and `D8s_v7`. Put at least 3 VMs in each arm, all from the same image. Replay production traffic (or use Azure Load Testing) up to the p99 SLO knee. Then:
   - Compute cost per transaction = (VM, disk and licence cost per hour) ÷ (transactions per hour at the SLO).
   - Illustrative example: if v7 sustains 1,300 tx/s against v5's 1,000 at 1.05× the price, the ratio is 1.05 ÷ 1.3 = 0.81, so 19% cheaper. That is just short of the target, so also test `D4` v7 sizes. Rightsizing is where much of the saving comes from.
   - Check whether a vCPU is a full core or a thread on each size, because per-core licences change the result.
4. **Secure supply and money before waves.** Request quota for the new family early. Hold On-demand Capacity Reservations in the zones each wave must land in. Exchange or re-scope reservations so the discount follows the workload.
5. **Roll out in parallel, not in place.** Microsoft recommends this pattern: deploy new, move the workload, validate, retire old.
   - For each app, create a new Flexible scale set behind the same load balancer. You cannot blend v5 and v7 in one instance-mix set, because SCSI and NVMe sizes cannot be mixed.
   - Rings: non-production, then about 2% of production (16 VMs), then 10%, 50% and 100%.
   - Gate each ring on error rate, p99, cost per transaction and boot diagnostics.
   - Keep the v5 set scaled down but intact for a two-week rollback window.
6. **Guardrail.** Add an allowed-SKUs policy so no new v5 sizes appear, and a pipeline test that boots every image version on a v7 size.

**3. Key trade-offs**

- **Parallel deploy** needs double quota during each wave and a short spell of double cost, but rollback is just moving traffic back.
- **AMD or Intel:** pick on measured cost per transaction, then on regional and zonal availability. `Dasv7` reached GA in January 2026 and `Dsv7` in May 2026, so check stock in your zones.
- **Pets with OS-disk state** may justify Learn's in-place SCSI-to-NVMe conversion, but it carries more risk: take a backup and keep a bootable SCSI clone.

#### Follow-up question and quick answer

> **Follow-up:** Both families beat 20%. What breaks the tie?
>
> **Quick answer:** Supply. Check zonal availability and capacity reservation support: the capacity reservation list shows `Dsv7` as preview, while AMD `Das` v4 and newer are listed as supported. Then check reservation coverage. A family you can reserve in all three zones beats a slightly cheaper one you cannot guarantee.

> 🔗 **Go deeper:** [Block storage for virtual machines](#azs-storage/h-block-storage-for-virtual-machines) · [Azure Reservations or savings plans for compute?](#ea-interview-tier2/h-q23-azure-reservations-or-azure-savings-plans-for-compute-how-do-you-decide)

### Q39. Fsv2 capacity restrictions on a render farm

> **Scenario.** A media rendering farm built on `Fsv2` scale sets starts failing scale-outs in its home region in mid-2026, although its quota is ample and nothing else changed. What changed on the platform side, and how do you pick and validate a replacement family without a rendering-quality regression?

#### Architectural answer

**1. Root cause / core challenge**

The F, Fs and Fsv2 series are in the End of Life stage. Capacity growth restrictions for them began in July 2026, and they are scheduled to retire on 15 November 2028. Under the restrictions:

- Existing subscriptions can still deploy within quota they already have, *subject to capacity availability*.
- Extra quota is not approved, and new subscriptions cannot deploy these series at all.
- Azure is no longer expanding the underlying hardware.

Learn says it plainly: quota is an approved limit, not a capacity guarantee.

A render farm is the worst case for this. It scales in to near zero overnight and back to hundreds of VMs for a job. Every scale-in hands hardware back to a shrinking pool, and every scale-out is a fresh allocation that may now fail with `AllocationFailed`. Reserved Instances do not help, because they are a billing discount, not a capacity guarantee.

How to prove it:

- Read the error codes on failed scale-outs in the activity log.
- Confirm that the portal no longer offers a quota increase for the family.
- Check Service Health and Advisor for the retirement notices.

**2. Production architectural fix**

1. **Stop losing what you hold.** Raise the farm's minimum instance count to the normal working floor. Create On-demand Capacity Reservations for Fsv2 *within existing quota in the same subscription*. Shared reservations across subscriptions can fail, because the consuming subscription cannot get new quota.
2. **Shortlist replacements by shape, not name.**
   - Fsv2 is Intel with Hyper-Threading and about 2 GiB per vCPU, with a local temp disk.
   - **`Falsv7`** (AMD Turin, up to 4.5 GHz, 2 GiB per vCPU) matches that memory ratio. `Faldsv7` adds local NVMe for scratch. `Fasv7` gives 4 GiB per vCPU.
   - `Falsv6` (Genoa) is the fallback if v7 stock is thin.
   - The F v7 series have no SMT, so each vCPU is a full core. An `F16s_v2` has 8 physical cores; an `F16als_v7` has 16. Expect to need far fewer vCPUs, and re-cost any per-core renderer licences.
3. **Fix the image.** `Fasv7` supports Gen2 only and works only on NVMe-capable images. It does not support ephemeral OS disks, which many farms use. Its local disk is raw NVMe, so format and mount the scratch volume at boot with cloud-init, and update any path that assumed `/dev/sdb`.
4. **Validate quality before throughput.** Build a golden-frame suite from 20–50 representative shots, rendered on Fsv2 with the same renderer version, fixed sampler seeds and deterministic mode where the renderer has one. Re-render them on each candidate and compare pixel by pixel against an agreed tolerance, using a perceptual metric such as SSIM or FLIP. Look hard at denoised and motion-blurred shots: different vector code paths and thread counts can change the floating-point results.
5. **Then measure economics.** Frames per hour per pound, with peak RAM per frame, so a leaner memory ratio does not cause out-of-memory failures on heavy shots.
6. **Roll out as new scale sets.** Re-queue failed buckets on the new set. Use Spot Priority Mix for frames that tolerate restart. If you add instance mix, list only sizes with the same storage interface and local disk layout: `Falsv7` with `Fasv7` works, but `Faldsv7` cannot join them. Add a policy that denies new F, Fs and Fsv2 deployments.

**3. Key trade-offs**

- **Holding a warm floor** costs idle hours, but it is the only certain Fsv2 capacity left. Shrink it as the new family takes load.
- **Full-core v7 sizes** cost more per vCPU but usually less per frame. Per-core licences can reverse that, so model both.
- **A tolerance-based quality gate** accepts tiny numeric differences. Where clients need bit-identical re-renders, such as long-running series, finish them on the old family under reservation.

#### Follow-up question and quick answer

> **Follow-up:** Finance bought three-year Fsv2 Reserved Instances last year. Are we stuck?
>
> **Quick answer:** The RIs keep discounting matching usage for their term, but they never guaranteed capacity. For the affected v1–v3-era series, Learn says RI exchanges are available until 1 February 2027, after which each eligible active reservation keeps one final exchange. Move the commitment to the new family or to a compute savings plan before that date.

> 🔗 **Go deeper:** [Capacity planning on Azure: methods, not magic numbers](#sd-numbers/h-capacity-planning-on-azure-methods-not-magic-numbers) · [Transcoding compute](#sd-case-video/h-transcoding-compute)

### Q40. Trusted Launch golden image pipeline rebuild

> **Scenario.** A bank's image pipeline still produces Gen1 golden images with an outdated agent and no Trusted Launch, and regulators now require secure boot and vTPM for every new VM. How do you rebuild the pipeline with Azure Compute Gallery and roll the fleet without breaking legacy workloads?

#### Architectural answer

**1. Root cause / core challenge**

The pipeline is the source of the non-compliance. Gen1 VMs boot through BIOS and MBR, and Trusted Launch (Secure Boot plus a TPM 2.0 vTPM) exists only on Generation 2 UEFI VMs. Azure VM Image Builder always distributes an image of the same generation as its source, so a Gen1 source produces Gen1 VMs for ever.

Two more traps:

- Trusted Launch does not support managed images. Images must live in Azure Compute Gallery.
- Image Builder accepts a `TrustedLaunchSupported` source only when the distribution target is also `TrustedLaunchSupported`. A `TrustedLaunch` image (one carrying VM guest state) is not supported as a build source.

How to prove the gap:

- Run a Resource Graph query on `properties.securityProfile.securityType` and the Gallery image definitions' `hyperVGeneration`.
- Assign the built-in Trusted Launch policy initiative ("Virtual machine should have Trusted launch enabled", plus the check for capable OS and size).
- Read the Defender for Cloud recommendations for Secure Boot, vTPM and the Guest Attestation extension.

**2. Production architectural fix**

1. **Stop new leaks first.** Deploy with Compute API 2025-11-01 or later, so new Gen2 VMs and scale sets default to Trusted Launch when the image and size support it. Add a deny policy for any VM or scale set whose `securityType` is not `TrustedLaunch` with Secure Boot and vTPM on (custom policy; shape only — check the current aliases).
2. **Rebuild the image.** Start from a Gen2 Marketplace image. Customise with the current Azure VM Agent, signed security and backup agents, and the bank's hardening. Distribute to a Gallery image definition created as V2 and `TrustedLaunchSupported`, which can build either Gen2 or Trusted Launch VMs.
3. **Gate every version.** Publish with `excludeFromLatest = true`. Boot a test VM with Secure Boot and vTPM on and the Guest Attestation extension installed (allow the `AzureAttestation` service tag outbound). Promote only when attestation is healthy and smoke tests pass.
4. **Roll the stateless fleet.**
   - Update the scale set's image reference and `securityProfile` (generally available for Uniform, preview for Flexible). Sets with data disks need a rolling upgrade with MaxSurge. Blue/green into a new scale set is the cleaner path.
   - After that, automatic OS image upgrades pick up each new Gallery version as it replicates to the region.
5. **Upgrade the Gen1 pets in place, where allowed.**
   - Resize off unsupported families (Dv2, Dv3, A-family).
   - Windows Server 2016 is not supported, so upgrade the OS first.
   - On Windows, extend C: before you run `MBR2GPT /validate` and then `/convert`, because the system volume cannot be extended afterwards. Disable OS-volume BitLocker first.
   - Move Azure Backup to the Enhanced policy, and disable Site Recovery during the change.
   - Take a restore point first: the change to Trusted Launch cannot be rolled back to Gen1.
   - The image reference stays Gen1 afterwards, so never reimage these VMs.
6. **Handle legacy honestly.** Workloads with unsigned kernel drivers, or on sizes that do not support Trusted Launch, go on an exception register with compensating controls and an end date. The rule covers *new* VMs, so legacy workloads need a documented path, not a silent waiver.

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

- **Redeploying versus in-place upgrade:** redeploying from the new image is clean and repeatable. In-place upgrade keeps IPs and state but is one-way and fiddly (MBR2GPT, BitLocker, Backup policy).
- **Secure Boot blocks unsigned drivers.** Older antivirus or backup filter drivers may stop loading, so test the full agent stack in the gate.
- **Cost:** Trusted Launch adds no VM charge. The cost is the pipeline work and the waves.
- **Choose differently** for appliances the vendor certifies only on Gen1: keep them on the exception register until the vendor ships a Gen2 image.

#### Follow-up question and quick answer

> **Follow-up:** A vendor's Linux kernel module is unsigned. Can we just turn Secure Boot off for those VMs?
>
> **Quick answer:** Technically yes, and vTPM stays on, but attestation then fails and you breach the regulator's rule. Ask the vendor for a signed module. Otherwise, sign it yourself and add your key to the image's Secure Boot UEFI database through Azure Compute Gallery's custom UEFI key support (check the current docs), and record a time-boxed exception while that is done.

> 🔗 **Go deeper:** [Patching](#az-ops-hybrid/h-patching) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q41. Purging a contractor's SSH key from 200 VMs

> **Scenario.** An offboarded contractor's SSH key is still present on 200 Linux VMs, and many VMs keep public IPs for admin convenience. How do you remove standing access at fleet scale and replace it with Entra ID sign-in, Bastion and just-in-time access?

#### Architectural answer

**1. Root cause / core challenge**

An SSH public key in `authorized_keys` is a standing credential that lives on the VM, not in the directory. Disabling the contractor's Entra account removed portal and RBAC access, but `sshd` still trusts whoever holds the private key. Public IPs with port 22 open mean that key works from anywhere on the internet.

There are two second-order traps:

- **The model re-plants the key.** If the key was injected at deployment, it is also in the VM or scale-set model (`osProfile.linuxConfiguration.ssh.publicKeys`), so new scale-set instances get it again.
- **Shared accounts.** Keys get copied into `azureuser` or `root`.

How to prove the extent:

- **Exposure.** Query Resource Graph for NICs with a public IP, and look for NSG rules allowing 22 from `Internet`.
- **Presence.** A read-only Run Command script fingerprints every `authorized_keys` file with `ssh-keygen -lf`.
- **Use.** Search the auth logs for `Accepted publickey` with the key's SHA256 fingerprint after offboarding. A hit makes this a security incident.

```kusto
resources
| where type =~ 'microsoft.network/networkinterfaces'
| mv-expand ipc = properties.ipConfigurations
| where isnotempty(ipc.properties.publicIPAddress.id)
| project nic = name, vm = tostring(properties.virtualMachine.id)
```

**2. Production architectural fix**

1. **Hour 0: cut the path, not the key.** Add a priority-100 NSG rule on each subnet that denies inbound 22 from `Internet`. A deny at that priority beats any lower-priority allow, so all 200 VMs are closed in minutes, whatever their key files hold.
2. **Remove the key at fleet scale with Run Command.** It works through the VM agent, so it needs no open port. It runs one script at a time per VM, returns only the last 4,096 bytes of output, and times out after 90 minutes. Fan out in parallel and keep the output as audit evidence. Check `sshd -T | grep authorizedkeysfile` for non-default key paths.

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

   For a named contractor account, VMAccess `remove_user` is cleaner. Don't use VMAccess to manage keys: `az vm user update` only *appends* keys, and user updates rewrite `sshd_config` to `PasswordAuthentication yes`.
3. **Fix the models.** Rebuild the affected scale sets and templates without the key, using the image pipeline from [Q40](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild). `osProfile` is largely immutable after creation: check the current docs before you plan an in-place change.
4. **Entra ID sign-in.**
   - Enable a system-assigned managed identity and install `AADSSHLoginForLinux`. The built-in policy "Configure Windows and Linux virtual machines to use Microsoft Entra ID for sign-in" (DeployIfNotExists) does this at scale.
   - Assign Virtual Machine Administrator Login or Virtual Machine User Login to groups at resource-group scope. Owner and Contributor don't grant sign-in.
   - Require MFA through Conditional Access on the "Azure Linux VM Sign-In" app.
   - Users get short-lived OpenSSH certificates through `az ssh vm`, so disabling the account ends access. That is the property that was missing.
   - The VM needs outbound 443 to `login.microsoftonline.com`, `pas.windows.net` and `packages.microsoft.com`, which means explicit egress on private subnets (Q32).
5. **Bastion, then drop the public IPs.** Native-client SSH (`az network bastion ssh --auth-type "AAD"`) needs Standard or higher. Premium adds session recording and private-only deployment. Basic is fixed at 80 SSH sessions; Standard and Premium scale to 50 instances × 40 sessions. Allow 22 only from `AzureBastionSubnet` (/26 or larger), then dissociate the public IPs.
6. **JIT for break-glass paths only.** It needs Defender for Servers Plan 2 and an NSG or Azure Firewall. The default maximum window is 3 hours. Keep one break-glass key in Key Vault, and alert on its use.
7. **Guardrails.**
   - Assign "Network interfaces should not have public IPs" (Deny), with named exemptions.
   - Audit with "Management ports should be closed on your virtual machines".
   - Pilot "Configure Linux Server to disable local users." before enforcing it.
   - Rerun the fingerprint inventory weekly.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| NSG deny first | Closes the exposure in minutes | Admins lose direct SSH until Bastion is live |
| Run Command purge | No port needed, auditable | Slow at scale; 4 KB output cap |
| Entra certificates | Access dies with the account; MFA | VM egress needed; extension needs at least 1 GB of memory |
| Bastion Premium | Recording, no public IP | Hourly cost per hub; a /26 subnet |
| JIT | Time-boxed direct path | Plan 2 licence; still a public path |

#### Follow-up question and quick answer

> **Follow-up:** Entra ID or Bastion is unavailable during a P1 incident. How do engineers get in?
>
> **Quick answer:** Run Command still works through the control plane and the VM agent, with no open port. For deeper work, a break-glass local account whose key lives in Key Vault is used through Bastion's `ssh-key` auth type, behind an approval and an alert. Test both paths quarterly, or they will fail when you need them.

> 🔗 **Go deeper:** [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q42. Zone-wide maintenance wipes the route cache

> **Scenario.** A logistics firm's VM Scale Set holds an in-memory route cache, and a platform maintenance event restarts every instance in one zone at once, leaving the app rebuilding state for 25 minutes. How do you use maintenance configurations, Scheduled Events and instance protection so it never recurs?

#### Architectural answer

**1. Root cause / core challenge**

The platform behaved as designed. Microsoft states that a single deployment that needs a reboot rolls out **one zone at a time**. A zone is the platform's fault and update unit, so losing a whole zone together is the expected shape, not bad luck. The real defect is that the state lived only in process memory.

Two things then compounded:

- **The capacity hit.** With an illustrative 30 instances, 10 per zone, the survivors carry 1.5× load.
- **The stampede.** All ten restarted instances rebuilt their caches at once from the routing database. Each one rejoined the load balancer as soon as the port answered, served cache misses, and added to the stampede. That is why recovery took 25 minutes and not two.

The scenario's three tools also deserve a correction:

- **Maintenance configurations.** The host scope applies only to isolated VMs, isolated scale sets and dedicated hosts. A normal scale set can't defer host maintenance with it.
- **Instance protection.** It blocks autoscale scale-in and scale-set actions such as upgrade, reimage and deallocate. It does **not** block platform maintenance.
- **Scheduled Events.** This is the only one of the three that helps directly. It is enabled by the first request and disabled after 24 hours without one, so nobody was listening.

To prove it, correlate per-instance cache hit ratio and p95 latency with the zone. Then check Resource Health and the Resource Graph VM availability data for the reboot window, and database CPU during the 25 minutes.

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

1. **Listen.** Run a daemon on every instance that polls `http://169.254.169.254/metadata/scheduledevents?api-version=2020-07-01` once a second with the `Metadata:true` header.
   - Minimum notice is 15 minutes for `Reboot` and `Freeze`, and 10 for `Redeploy`.
   - Events for a placement group are broadcast to every VM regardless of zone, so act only when your name is in `Resources`.
   - On an event, drain, fail the health endpoint and snapshot.
   - Don't approve early. A `StartRequests` approval releases *every* listed resource, so let `NotBefore` arrive unless a leader confirms that all affected instances are ready.
2. **Make the state restartable.**
   - Snapshot the route cache to Blob storage every few minutes and on each event. Restart loads the snapshot and applies deltas from a change feed. Managed disks survive a reboot, but the temp disk is lost on `Redeploy`, so don't keep the snapshot there.
   - Alternatively, put Azure Managed Redis behind a small in-process L1 cache, so a restart is warm in seconds.
3. **Gate readiness.** Report healthy only when the cache is at least, say, 95% loaded (the warm-up gate from [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll)). Add jittered, rate-limited rebuilds so ten instances can't stampede the database.
4. **Take control of timing where the platform allows it.** For reboot-requiring maintenance there is a self-service window, typically 35 days for host maintenance. When `isCustomerInitiatedMaintenanceAllowed` is true, walk the instances one at a time at 03:00 yourself:

```bash
# shape only — check the current CLI reference
az vmss list-instances -g rg-routes -n vmss-routes --expand instanceView \
  --query "[].{id:instanceId, mw:instanceView.maintenanceRedeployStatus}"
az vmss perform-maintenance -g rg-routes -n vmss-routes --instance-ids 7
```

5. **Use maintenance configurations where they actually apply.**
   - The OS image scope controls *your own* automatic OS image upgrades. It needs a window of at least 5 hours, so they never coincide with peak.
   - If the business truly needs to control host maintenance, the only routes are isolated sizes or Dedicated Hosts with host-scope configurations. Those need a 2-hour minimum window and a 35-day maximum deferral, at a much higher price.
6. **Use instance protection for what it does.** Set `protectFromScaleIn` on the surviving warm instances during recovery, so autoscale doesn't delete them. Also enable Terminate notifications (5 to 15 minutes) so scale-in hands off cleanly.
7. **Add N+1 zone headroom.** Size the set so that two zones can carry peak load: if 20 instances handle the peak, run 30, about 66% utilised at peak. Rehearse it: a user-initiated restart raises a real `Reboot` event, so restart one zone's instances during a game day.

**3. Key trade-offs**

- **Snapshot to blob** is cheap and keeps the cache local. Its deltas add complexity.
- **Redis as L2** removes most cold-start pain, but adds a hop, a bill and a dependency.
- **N+1 headroom** costs about 50% more capacity.
- **Self-service maintenance** controls timing, but is toil unless scripted.
- **Dedicated Hosts** are the only true control over host maintenance. Choose them only for workloads that can't tolerate a reboot.

#### Follow-up question and quick answer

> **Follow-up:** The event is a 5-second `Freeze` for live migration, not a reboot. Do you still drain?
>
> **Quick answer:** No. Memory and the cache survive a freeze, so approve it immediately if `DurationInSeconds` is short. Drain only on `Reboot`, `Redeploy`, `Preempt` or `Terminate`. Do tune `TCP_USER_TIMEOUT` so stalled connections fail in seconds, not the 15 minutes that Linux defaults allow.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Virtual Machine Scale Sets (Flexible orchestration)](#sd-scaling/h-virtual-machine-scale-sets-flexible-orchestration)

## Spot capacity, Azure Batch and compute cost strategy (Q43–Q50)

### Q43. Spot eviction wave sinks a Monte Carlo deadline

> **Scenario.** A pharmaceutical analytics team's overnight Monte Carlo run on a Spot scale set loses 70% of its instances in one eviction wave at 03:00, and the whole job restarts from zero. How do you redesign checkpointing, eviction handling and the Spot-to-regular mix so the 07:00 deadline holds?

#### Architectural answer

**1. Root cause / core challenge**

The design treated Spot as cheap regular capacity. Spot has no SLA, gives at most about 30 seconds' notice through a best-effort `Preempt` event, and evicts in correlated waves. Every instance was the same size in the same region, so they all shared one capacity pool.

The fatal choice was making the *run*, not the *chunk*, the unit of work. Illustrative arithmetic:

- The job needs 600 instance-hours. On 100 Spot instances it runs from 23:00 to 05:00, leaving 2 hours of buffer.
- At 03:00, 400 instance-hours are done when 70 instances vanish.
- Restarting from zero needs 600 instance-hours in 4 hours, which is 150 instances. The deadline is lost, though two-thirds of the work had already been paid for.

How to prove it:

- Compare the scale set's instance count over time with the job's progress counter. You'll see one cliff and progress reset to zero.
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

1. **Make the chunk the unit of work.** Split the run into 3,600 chunks of about 10 instance-minutes each. Each chunk gets a planner-assigned seed and a pinned, counter-based random number generator, so a rerun produces bit-identical results. That keeps reruns idempotent and keeps results reproducible for regulators.
2. **Checkpoint by completion, not by snapshot.** Write each chunk's partial sums to `runId/chunk-NNNNNN` with `If-None-Match: *`, so a duplicate write is harmless. The worst-case loss is in-flight work: 70 × 10 minutes ≈ 12 instance-hours, not 400. For chunks longer than about 15 minutes, also persist the RNG counter and running sums every few minutes.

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

3. **Handle eviction without relying on it.**
   - A sidecar polls Scheduled Events every second. On `Preempt` it stops taking work and abandons the in-flight message, so the message is redelivered at once rather than after its lock expires.
   - Because `Preempt` is best-effort, and an immediate eviction may give no signal, an external watcher also treats a disappeared instance as an abandoned lock.
4. **Diversify the Spot capacity.** Use a Flexible scale set with instance mix: up to 5 sizes from the D, E and F families, with the `lowestPrice` or `capacityOptimized` strategy, across three zones. At 22:30, check the Spot placement score for the planned count (up to 8 regions and 5 sizes, scored High, Medium or Low). Use the Delete eviction policy so replacements can land in any size or zone.
5. **Set a regular floor with Spot Priority Mix.** For example, set `baseRegularPriorityCount` to 20 and `regularPriorityPercentageAboveBase` to 0. Those 20 regular instances are never evicted.
6. **Add a deadline guard.** Every 5 minutes, compute the required capacity: remaining chunks ÷ (time to 06:30). Replay the same wave on the new design: 20 regular plus 80 Spot, with 70% of the Spot instances (56) evicted.
   - Remaining work is about 200 + 9 in-flight = 209 instance-hours.
   - At 03:05 that needs 209 ÷ 3.4 hours ≈ 62 instances.
   - 44 survive (20 regular + 24 Spot), so the guard scales a separate regular scale set by about 18.
   - The regular quota for that burst must be pre-approved.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| 10-minute chunks | Loses at most 12 instance-hours to a wave | Queue and blob transactions, plus a reducer |
| Regular floor of 20 | Guaranteed progress | About 20% of the fleet at full price |
| Deadline guard | Holds the 07:00 deadline | Regular quota reserved but idle most nights |
| Instance mix | Uncorrelated evictions | Doesn't support ephemeral OS disks (`diffDiskSettings`) |

If the team doesn't want to own a queue and a guard, Azure Batch is the managed alternative (Q46). It requeues preempted tasks automatically and lets autoscale formulas read `$PreemptedNodeCount`. But Batch Spot nodes can't set a maximum price, and you still own checkpointing.

#### Follow-up question and quick answer

> **Follow-up:** Why not checkpoint the whole simulation state when the `Preempt` notice arrives?
>
> **Quick answer:** The notice is best-effort, at most about 30 seconds, and sometimes absent. A multi-gigabyte state dump from 70 instances at once can't finish in that window. Design so the notice is an optimisation that saves seconds of rework, and continuous chunk completion is the real checkpoint.

> 🔗 **Go deeper:** [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q44. Moving a 400-agent CI farm to Spot

> **Scenario.** A game studio's CI farm runs 400 build agents on regular VMs, and finance wants everything on Spot. Which workloads go to Spot, which eviction policy and maximum price do you set, and how do you stop release builds being evicted on ship day?

#### Architectural answer

**1. Root cause / core challenge**

"Everything on Spot" prices the VM but not the rerun. The cost of an eviction is the job's elapsed time multiplied by the chance of eviction during it. Spot eviction rates are published per hour, so long jobs suffer much more than short ones. Illustrative, at a 10% hourly rate:

- A 20-minute PR build has about 1 − 0.9^(1/3) ≈ 3.5% risk.
- A 4-hour full asset cook has about 1 − 0.9^4 ≈ 34% risk. Roughly one in three cooks reruns, and the release timeline slips.

There is also a tooling constraint. Azure Pipelines scale-set agent pools document Uniform orchestration, disabled autoscale and no instance protection. Spot Priority Mix and instance mix both need Flexible orchestration. Spot in Managed DevOps Pools is still on the roadmap with no date, as of the page's December 2026 update. So one mixed pool isn't available off the shelf: the design needs **separate pools**.

How to prove it: export 30 days of pipeline history and bucket jobs by duration, branch and type. Then pull the eviction rates for candidate sizes from Resource Graph `SpotResources`, and compute the expected reruns per bucket.

**2. Production architectural fix**

1. **Classify the jobs.**

| Spot | Regular |
|---|---|
| PR validation and unit-test shards | Release-candidate and ship builds |
| Shader and asset-cook *shards* under about 45 minutes | Code signing and platform submission packaging |
| Static analysis and nightly performance runs | Monolithic links or cooks over 2 hours |
| Integration-test matrices with retries | Agents holding large warm incremental caches |

   An illustrative split is 300 agents on Spot and 100 regular. Splitting the long cook into shards moves even more work to Spot.
2. **Set the eviction policy to Delete.** Agents are cattle. Deallocate keeps quota and disk charges for VMs you will never restart, and Azure Pipelines replaces lost agents anyway. Use ephemeral OS disks for fast reimage, which the agent guidance recommends where the size supports it.
3. **Set the maximum price to `-1`.** That makes eviction capacity-only: you are never charged above the pay-as-you-go price, and you get no price evictions. A low cap adds evictions to save little. Use one only if finance needs a hard ceiling, then measure the rerun rate.
4. **Shape the Spot pool for survival.**
   - Run two or three Spot pools on different sizes, so one capacity squeeze doesn't empty them all.
   - Check the Spot placement score before you scale them.
   - On every agent, a Scheduled Events sidecar marks the agent offline on `Preempt` and uploads partial test results.
   - Push build caches to remote storage, so a rerun starts warm.
   - Add automatic job retry for infrastructure failures. Check how your Azure Pipelines version reports a lost agent, and retry only that failure class.
5. **Protect ship day.**
   - Release pipelines extend a required YAML template that pins them to the regular `ci-release` pool, and branch policy enforces the template.
   - In ship week, raise the release pool's standby count. Consider an on-demand capacity reservation for its VM size, which guarantees allocation but bills whether used (check the current docs).
   - Keep a documented switch that reroutes PR builds to regular capacity if Spot eviction spikes.
6. **Make finance's number honest.** Report cost per *successful* build, including reruns, rather than VM price alone.

```bash
# shape only — Spot pool scale set for Azure Pipelines (Uniform, as the agent docs require)
az vmss create -g rg-ci -n vmss-ci-spot-d16 --orchestration-mode Uniform \
  --image <gallery-image-id> --vm-sku Standard_D16as_v5 --instance-count 0 \
  --priority Spot --eviction-policy Delete --max-price -1 \
  --ephemeral-os-disk true --os-disk-caching ReadOnly \
  --disable-overprovision --upgrade-policy-mode manual \
  --single-placement-group false --platform-fault-domain-count 1 --load-balancer ""
```

   Spot on Azure Pipelines scale-set pools isn't explicitly documented, so pilot one pool before the farm.

**3. Key trade-offs**

- **Savings.** Spot can be up to 90% cheaper, but the discount varies. Illustratively, 300 of 400 agents at a 70% discount cuts compute by about 52% before reruns.
- **Reruns cost developer time.** A PR that waits 20 extra minutes is more expensive than the VM saving. Track queue time as a service-level objective.
- **Separate pools mean more admin**: images, capacity and alerts per pool.
- **Capacity reservations** remove ship-day risk, but bill whether you use them. Buy them for the ship window, not all year.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a savings plan or reserved instances beat Spot for the 100 regular agents?
>
> **Quick answer:** For the steady regular baseline, yes. Commit to the floor that runs 24/7, and leave the bursty remainder on pay-as-you-go or Spot. Spot and commitments are complementary: commit to what never stops, and use Spot for what can stop.

> 🔗 **Go deeper:** [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) · [The architectural cost levers](#ea-finops/h-the-architectural-cost-levers)

### Q45. Deallocated Spot instances exhausting quota

> **Scenario.** A transcoding fleet on Spot with the Deallocate eviction policy starts failing scale-outs with quota errors, although only 20 instances are running and the quota should allow 200. What is consuming the quota, and how do you change the eviction design?

#### Architectural answer

**1. Root cause / core challenge**

The quota is held by evicted instances that nobody can see as running. Under the Deallocate policy, an evicted Spot VM moves to stopped-deallocated. Microsoft's Spot documentation is explicit: deallocated VMs **count against your quota**, and you keep paying for their disks.

Spot vCPU quota is a separate regional pool across all VM families, shared between standalone VMs and scale-set instances. Illustrative arithmetic, if the fleet uses 8-vCPU sizes against a 1,600 Spot vCPU quota (200 instances):

- 20 running × 8 = 160 vCPUs;
- 180 deallocated × 8 = 1,440 vCPUs;
- that totals 1,600, so there is zero headroom.

Two second-order effects made it silent:

- **Deallocated instances still count toward capacity.** Autoscale's view of capacity no longer matched the running workers. Each scale-out added new VMs on top of the stopped ones, and every new VM hit the quota check.
- **Nothing restarts them.** Try & restore is disabled on scale sets that use autoscale, so the evicted instances sat there for weeks, holding quota and billing 180 OS disks.

Microsoft's scale-set guidance says to use autoscale on Spot only with the Delete policy, for exactly these two reasons.

How to prove it:

- Run `az vm list-usage -l <region> -o table` and find the Spot vCPU line (named `lowPriorityCores` in the API; check the current docs). It will be at the limit while the running count is 20.
- Count instances by power state in Resource Graph:

```kusto
resources
| where type =~ 'microsoft.compute/virtualmachines'
| where properties.priority =~ 'Spot'
| extend state = tostring(properties.extended.instanceView.powerState.code)
| summarize vms = count() by state, vmss = tostring(properties.virtualMachineScaleSet.id)
```

That query covers Flexible scale sets, whose instances are ordinary VMs. Uniform instances live in a different Resource Graph table; check the current samples.

**2. Production architectural fix**

1. **Free the quota now.**
   - First confirm that no evicted instance holds unsynced output on its data disk. Workers should upload each segment before they acknowledge it, but verify.
   - Then delete the deallocated instances with `az vmss delete-instances --instance-ids …`. The quota returns at once and the disk charges stop.
2. **Switch to the Delete eviction policy.** Eviction then removes the VM and its disks, and frees quota, so a replacement can land in any size or zone. If the existing scale set won't accept the change, build a new Flexible scale set and drain the old one.
3. **Redesign the scale set for churn:**
   - Use instance mix with 3 to 5 sizes and `lowestPrice`, across zones, so one size's capacity squeeze doesn't stall the fleet.
   - Set the maximum price to `-1`, which gives capacity-only eviction.
   - Choose between instance mix and ephemeral OS disks: instance mix doesn't support `diffDiskSettings`. For a stateless transcoder, size diversity usually matters more.
   - Set `singlePlacementGroup` to false.
4. **Scale on the work, not on CPU.** Drive autoscale from queue depth (Service Bus active messages, or Storage queue length) and keep a maximum instance count below the quota. With Delete, capacity equals running instances again, so the rules mean what they say.
5. **Keep the evicted work small.**
   - Split each title into segments of a few seconds each, aligned to group-of-pictures boundaries.
   - A Scheduled Events sidecar abandons the in-flight message on `Preempt`, so the message is redelivered.
   - Outputs are written idempotently by segment ID, so a duplicate encode is harmless.
6. **Guardrails.**
   - Alert at 80% of Spot vCPU quota usage.
   - Alert when the deallocated Spot count is above zero, a cheap signal in Resource Graph.
   - Check the Spot placement score before large backlog runs.
   - If a regular floor is needed for SLA titles, add Spot Priority Mix with `baseRegularPriorityCount`, and size the *regular* quota for it separately.

**3. Key trade-offs**

| Policy | When it wins | What it costs |
|---|---|---|
| Delete | Stateless, interchangeable workers; autoscale; multiple sizes | Full provisioning time on every replacement |
| Deallocate | One specific size, a long install, local state worth keeping | Holds quota and disk costs; needs an external restarter; stuck in its original zone |

Deallocate is defensible only with a deliberate restart pipeline and quota budgeted for the whole stopped fleet. For a transcoding farm it is the wrong default.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the disk bill rose 40% while compute fell. What happened, and how do you stop it recurring?
>
> **Quick answer:** The 180 deallocated instances kept their managed OS disks, and those bill whether the VM runs or not. Delete-on-evict removes them. A weekly Resource Graph check for stopped-deallocated Spot VMs, plus a cost-anomaly alert on the disk meter, catches the pattern before quota does.

> 🔗 **Go deeper:** [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero) · [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)

### Q46. Batch pool cold start eats the first hour

> **Scenario.** An insurer's catastrophe-modelling run on Azure Batch has 50,000 tasks a night. The pool autoscales from zero only once jobs appear, and start tasks install 6 GB of dependencies, so the first hour is lost. How do you redesign pool images, autoscale formulas and task packaging?

#### Architectural answer

**1. Root cause / core challenge**

Three delays stack, and the autoscale formula adds to them instead of hiding them.

- **The formula reacts late by design.** Batch evaluates the formula every 15 minutes by default (the minimum is 5). Samples are recorded every 30 seconds but take about a minute to reach the formula. The common guard, `GetSamplePercent(TimeInterval_Minute * 15) < 70`, falls back to a starting value while history is thin. So the first one or two evaluations after 22:00 ask for almost nothing: up to 30 minutes of near-zero capacity.
- **Every node then builds itself.** Each new node downloads and installs 6 GB. At 100 nodes that is 600 GB pulled from one storage account at the same moment, so every start task runs slowly. With `waitForSuccess` on, no task starts until the install finishes.
- **Packaging adds overhead.** If each of the 50,000 tasks lists its own resource files, storage and the scheduler see 50,000 small download bursts as well.

Illustrative arithmetic: 50,000 tasks × 6 slot-minutes = 5,000 slot-hours. Over a 22:00–06:00 window that needs 625 slots, or 79 nodes of 8 slots. Lose the first hour and you need 714 slots (90 nodes): about 14% more pool, every night, just to stand still.

How to prove it:

- Read the `PoolAutoScaleEvent` history to see each evaluation's target.
- Plot node states over time: how long nodes sit in `creating`, `starting` and `waitingForStartTask`.
- Compare start-task `startTime` and `endTime` per node. If install time grows with node count, storage is the bottleneck.

**2. Production architectural fix**

1. **Pre-warm with a time-based floor.** Set the evaluation interval to 5 minutes, and add a floor that starts before the data lands. The formula uses `max` of the latest sample and the average, as Microsoft's task-based example does, so a fresh queue is seen at once.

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

2. **Bake the 6 GB into an Azure Compute Gallery image.** Microsoft's guidance is that pre-installing on the OS disk is more efficient and less error-prone than a start task. Batch only accepts generalised gallery images. Keep at least one replica per 300 nodes, and build the image from a VM with ReadWrite OS disk caching, which Microsoft recommends for faster pool provisioning. The start task shrinks to configuration and a health check, still with `waitForSuccess` on. Rebuild the image monthly through the image pipeline (see [Q40](#sa-m01/h-q40-trusted-launch-golden-image-pipeline-rebuild)).
3. **If the model ships as containers,** prefetch images with `containerImageNames` from an Azure Container Registry in the same region, pulled with the pool's user-assigned identity (`AcrPull`). Prefetch still pulls on every new node, so bake the large base layers into the gallery image as well (shape only — check the current docs).
4. **Repackage the tasks by how often things change.**
   - Static libraries and reference data go in the image.
   - Model code that changes weekly goes in an application package. Packages are cached between tasks, with up to 10 per pool.
   - Per-task inputs use one resource file with `storageContainerUrl` and `blobPrefix`, not long file lists, which can make Batch reject a task as too large.
   - Per-job data goes in a job preparation task, which runs once per node.
   - Set `taskSlotsPerNode` to match cores.
5. **Guardrail.** Track an objective of "90% of target slots busy within 10 minutes of submission". Alert from autoscale events and node-state counts, and fail the image build if the start task exceeds 2 minutes.

**3. Key trade-offs**

- **Pre-warm floor.** 20 idle nodes for up to an hour is a known, small cost compared with 90 nodes running an hour late. If the data feed is unreliable, trigger the floor from the "data landed" event instead of the clock.
- **Gallery images** add an image pipeline to own, but remove a whole class of start-task failures.
- **A 5-minute interval** means more resize churn. Keep `taskcompletion` so scale-in never kills running work.
- **Application packages** suit slow-changing binaries. Per-task inputs stay as resource files.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the pool at full size all night with a fixed target?
>
> **Quick answer:** The run has a long tail: the last few thousand tasks finish over an hour or more while most nodes sit idle. A fixed size pays for that idle tail every night. Pre-warm the start, scale on queue depth in the middle, and let `taskcompletion` drain the tail.

> 🔗 **Go deeper:** [Q43](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [The levers: commitments, licences, Spot and scale-to-zero](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero)

### Q47. Rebuilding a Batch pool with no public IPs

> **Scenario.** A bank's risk-engine Batch pool gives every node a public IP, and its start task carries a storage SAS token valid for a year in plain text. How do you rebuild it with no public IPs, managed identities and explicit egress from a private-by-default subnet?

#### Architectural answer

**1. Root cause / core challenge**

These are two separate exposures, plus a design built for an older platform.

- **Public IPs are the Batch default.** By default, every node in a VM configuration pool gets a public IP for inbound and outbound access. Classic node communication also needed inbound ports 29876 and 29877 from `BatchNodeManagement.<region>`. Classic mode was retired on 31 March 2026, so this pool is on borrowed time anyway.
- **The SAS is a bearer secret in plain sight.** A start task's command line and resource file URLs are pool properties. Anyone who can read the pool through the Batch API, portal or ARM can see them, and they often leak into stdout and logs.
  - A year-long SAS can't be revoked on its own. You can only revoke it by deleting its stored access policy, if it has one, or by rotating the account key that signed it.
- **The new subnet is private by default.** Since default outbound access retired (2026-03-31), new VNets default to private subnets. A pool with no public IPs gets no internet egress by default either. Without a planned path to the Batch node management endpoint, nodes go `unusable`.

How to prove it:

- Run `az batch pool show` and check `networkConfiguration`, `startTask.commandLine` and `currentNodeCommunicationMode`.
- Find who has used the SAS:

```kusto
StorageBlobLogs
| where TimeGenerated > ago(90d) and AuthenticationType == "SAS"
| summarize calls = count() by CallerIpAddress, AccountName
| order by calls desc
```

Any caller outside the pool's addresses means the token has escaped.

**2. Production architectural fix**

1. **Contain it today.** Revoke the SAS: delete its stored access policy, or rotate the signing key. Check `StorageBlobLogs` for use since it was issued. Once every consumer uses Entra ID, set `allowSharedKeyAccess` to false, which also kills key-signed SAS.
2. **Give the pool an identity.** Create a user-assigned managed identity and grant it:
   - `Storage Blob Data Reader` on the input container;
   - `Storage Blob Data Contributor` on the output container (output files support identity);
   - `Key Vault Secrets User` on the vault;
   - `AcrPull` on the registry.

   Resource files then use `identityReference`, and tasks fetch other tokens from IMDS. Pools with managed identities can only be created through the management plane with Entra authentication. Identities can't be changed in place on active nodes.
3. **Build a new pool on a private subnet.**
   - Create the subnet with `defaultOutboundAccess=false`.
   - Set `publicIPAddressConfiguration.provision` to `NoPublicIPAddresses` and `targetNodeCommunicationMode` to `Simplified`.
   - Set the Batch account's `publicNetworkAccess` to Disabled. Add private endpoints for the `batchAccount` sub-resource (job submission) and `nodeManagement` (the nodes), with the `privatelink.batch.azure.com` zone linked.
   - Add private endpoints for Blob, Key Vault and Container Registry.
   - No-public-IP pools don't support the task authentication token: another reason for managed identity.
4. **Make egress explicit.** If nodes need package mirrors or OS updates, route `0.0.0.0/0` through a UDR to Azure Firewall with an FQDN allow-list. A NAT Gateway gives egress but no filtering, which a bank's auditors will question.
5. **Cut over.** Run both pools for one night and compare risk outputs. Then drain the old pool with `taskcompletion` and delete it. Debug access is through Bastion with IP-based connection, never public SSH.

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

6. **Guardrail.** Add custom Azure Policy that denies Batch pools without `NoPublicIPAddresses` and storage accounts with shared key enabled (shape only — check the aliases). Add secret scanning on pipeline and pool definitions.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `nodeManagement` private endpoint | No inbound rules, no internet dependency | Private endpoint and DNS to own |
| Azure Firewall egress | Auditable allow-list | Firewall cost, and a rule for every new dependency |
| NAT Gateway egress | Cheap and simple | No filtering |
| Managed identity | No secret to leak or rotate | Pool must be rebuilt, and RBAC propagation adds minutes |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a SAS minted per job, valid for two hours, have been good enough?
>
> **Quick answer:** Far better than a year, but still a bearer token in task properties and logs, usable from anywhere until it expires. Managed identity removes the secret, and RBAC scopes access to the container. Keep short-lived user delegation SAS only for tools that can't take an identity.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is)

### Q48. Phantom crashes on Batch Spot nodes

> **Scenario.** An engineering simulation job on Azure Batch Spot nodes shows 30% of tasks failing with exit codes that look like application crashes, yet manual reruns always succeed. What is really happening, and how do you configure retries, task checkpointing and a dedicated-node floor?

#### Architectural answer

**1. Root cause / core challenge**

Preemption itself isn't failing the tasks. When a Spot node is preempted, Batch marks it `Preempted`, effectively deletes the VM along with its local data, and automatically requeues the running task to another node. The failures are second-order effects of that churn:

- **Torn checkpoints.** The interrupted attempt was overwriting `ckpt.bin` in shared storage. The requeued attempt resumes from a half-written file, and the solver segfaults. A manual rerun starts from a clean output path, so it "always succeeds".
- **Half-built nodes.** Replacement nodes keep their IDs but are reinitialised, going through `creating` and `starting` again. If the start task has `waitForSuccess` set to false, or the solver installs lazily on first use, tasks land before dependencies are ready (exit 127, missing libraries).
- **No retries.** `maxTaskRetryCount` defaults to 0, so one environmental failure is final.

Learn says the interrupted task is requeued, but not which counter that increments. `retryCount` counts non-zero-exit retries, `requeueCount` counts user-requested requeues, and `systemTaskVersion` counts internal retries. Run a test preemption and check all three.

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

- Split the failure rate by node type, using `isDedicated` or `AZ_BATCH_NODE_IS_DEDICATED`. Near 0% on dedicated nodes and 30% on Spot points at churn, not code.
- For each failed task, compare its `startTime` with the node's start-task end time.
- Compare the checkpoint blob's last-modified time with the previous attempt's end. A checkpoint written seconds before a preemption is the smoking gun.

**2. Production architectural fix**

1. **Stop the bleeding.** Set the job's `maxTaskRetryCount` to 3 and a `maxWallClockTime` per task to catch hangs. Make the application return a distinct exit code for bad input, and use `exitConditions` to block dependent tasks on that code instead of carrying on.
2. **Never schedule onto a half-built node.** Set `waitForSuccess` to true. The start task verifies the solver's checksum and exits non-zero on mismatch, and a node whose start task fails is assigned no tasks. Better still, bake the solver into the image ([Q46](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)).
3. **Make checkpoints atomic and outputs idempotent.**
   - Write each checkpoint as a new blob, `ckpt/<task>/<step>.bin`, with a checksum. Then update a small `latest` pointer blob with `If-Match` on its ETag.
   - On resume, validate the checksum and fall back one step if it fails.
   - Upload final results with `outputFiles` on task success to a deterministic path, so a duplicate attempt overwrites identical bytes.
4. **Add a dedicated floor that grows near the deadline.**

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

5. **Use job priority.** Give deadline jobs priority 500 and exploratory sweeps −500 (the range is −1000 to 1000). Priority orders scheduling within a pool, but it never preempts running tasks. Tasks longer than about an hour without checkpoints go to a dedicated pool.
6. **Guardrail.** Alert on the Preempted Node Count metric alongside the failure rate by node type. Report cost per *completed* job, including duplicate compute, as Microsoft's Spot guidance recommends.

**3. Key trade-offs**

- **Retries** hide transient failures, but they also hide real bugs. Cap them, and watch the retry rate.
- **Atomic checkpoints** cost storage transactions and a little code. They remove the whole torn-file class of bug.
- **A 25% dedicated floor** costs full price on a quarter of the pool. It buys guaranteed progress and a deadline that holds.
- Batch Spot nodes can't set a maximum price and are evicted only for capacity. Ephemeral OS disks aren't supported, because the service-managed eviction policy is Stop-Deallocate.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `maxTaskRetryCount` to −1 and stop worrying?
>
> **Quick answer:** Unlimited retries turn a deterministic bug or a bad input file into an endless Spot bill and a job that never finishes. Cap retries at 2–3, separate "bad input" exit codes from environmental ones, and alert when the retry rate crosses a threshold.

> 🔗 **Go deeper:** [Q43](#sa-m01/h-q43-spot-eviction-wave-sinks-a-monte-carlo-deadline) · [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Idempotency: the lift button](#services-resilience/h-idempotency-the-lift-button)

### Q49. Choosing a scheduler for 64-node MPI

> **Scenario.** A manufacturer runs nightly tightly coupled MPI simulations across 64 nodes on a hand-built scale set with a homegrown scheduler that only one engineer understands. Azure Batch, Azure CycleCloud with Slurm, or keep the scale set? Which do you pick, and what decides it?

#### Architectural answer

**1. Root cause / core challenge**

The scale set isn't the problem. The single person is. A tightly coupled MPI job also makes every one of the 64 nodes a single point of failure. The real decision is who owns scheduling, InfiniBand placement, images and failure handling once that engineer is on holiday.

The hard constraints are:

- **InfiniBand placement.** RDMA works only between VMs in the same scale set or availability set. A scale set must be limited to a single placement group (`singlePlacementGroup=true`), which defaults to 100 VMs and can be raised to 300 on request.
- **Address space.** The RDMA network reserves `172.16.0.0/16`. The VNet must not overlap it.
- **Spot doesn't fit.** Microsoft's Batch guidance says long-running multi-node MPI jobs aren't suited to Spot. One preempted VM reruns the whole job.

How to assess it:

- Sit with the engineer and list what the homegrown scheduler actually does: queues, dependencies, licence-token checks, node health checks, retries, placement.
- Measure the job failure rate, idle node-hours, and the time from node boot to MPI-ready.
- That inventory is the requirements list for the replacement.

**2. Production architectural fix**

| Criterion | Keep the scale set | Azure Batch (multi-instance tasks) | Azure CycleCloud Workspace for Slurm |
|---|---|---|---|
| Scheduler skills | Known by one person | Batch API: new to the team | Slurm: industry standard, hireable |
| Scale ceiling for MPI | 100, raisable to 300 per placement group | Inter-node pools are capped at 100 nodes (Batch service mode) or 80 (user subscription mode). 64 fits, with little headroom | CycleCloud creates and scales the node arrays (check placement-group sizing) |
| Failure model | Custom code | If any subtask fails, the whole task fails and is retried up to the limit | Slurm requeue, plus your application's restart files |
| Images and drivers | Hand-built | Gallery image or HPC Marketplace images | Preconfigured with PMIx, Pyxis and enroot |
| Who operates it | Your code | Microsoft runs scheduling; you own pools | You own CycleCloud, Slurm, upgrades and security: it is *not* PaaS |
| Migration effort | None | Rewrite submission into multi-instance tasks | Port scripts to `sbatch` |

**My pick is CycleCloud Workspace for Slurm.** Engineering MPI users think in job scripts and partitions. Slurm skills fix the bus factor: you can hire for them. Batch's cap on inter-node pools leaves little room to grow from 64 to 96 nodes, and Batch earns its keep on independent, high-throughput tasks rather than one 64-rank job. Workspace for Slurm is a Marketplace solution template that deploys CycleCloud, Slurm, networking and storage into your own subscription. Microsoft's own decision table steers teams that want Slurm without operating scheduler plumbing from scratch towards it.

Steps:

1. **Stabilise now.** Pair a second engineer with the owner for two weeks. Write the runbook, and capture the current node image into Azure Compute Gallery.
2. **Deploy into the existing hub and spoke as a brownfield deployment.** Use no public IPs and Bastion access. Put an HPC partition on an HB-series size, and pre-approve quota.
3. **Choose storage.** Use Azure Managed Lustre for scratch and Azure NetApp Files for home directories, and benchmark both before you commit.
4. **Benchmark and run in parallel.** Run the same case at 64 nodes and compare wall-clock time and scaling efficiency. Run both systems in parallel for two weeks, then retire the homegrown scheduler.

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

5. **Guardrail.** Keep the cluster definition in IaC and Slurm accounting turned on. Consider an on-demand capacity reservation for the HB-series nodes if the nightly run is business-critical. It guarantees allocation but bills whether used.

**3. Key trade-offs**

- **Workspace for Slurm** gives you skills you can hire for and scheduler features, but you still patch and upgrade CycleCloud and Slurm.
- **Batch** removes scheduler operations. Choose it when jobs are mostly independent tasks, MPI runs stay well under 80–100 nodes, and the team is comfortable with APIs.
- **Keeping the scale set** is the cheapest option this quarter and the most expensive the day the engineer resigns. Accept it only as an interim, with documentation.

#### Follow-up question and quick answer

> **Follow-up:** Could the nightly run use Spot to halve the cost?
>
> **Quick answer:** Not for a 64-rank coupled job. If each node has an illustrative 1% chance of eviction per hour, the chance that all 64 survive an hour is 0.99^64 ≈ 53%. That is a coin toss each hour, and every loss reruns the whole job. Put Spot on the independent pre- and post-processing, and commit to the MPI floor instead.

> 🔗 **Go deeper:** [Virtual Machines and Virtual Machine Scale Sets](#azs-compute/h-virtual-machines-and-virtual-machine-scale-sets) · [Q46](#sa-m01/h-q46-batch-pool-cold-start-eats-the-first-hour)

### Q50. Commitment strategy for a £1.2M compute bill

> **Scenario.** A SaaS analytics vendor spends £1.2M a year on compute: 40% steady API servers, 35% nightly batch and 25% bursty traffic. Build the commitment strategy across reservations, savings plan, Spot and autoscale floors, and explain what happens to it when half the fleet moves to v7 families next year.

#### Architectural answer

**1. Root cause / core challenge**

Each instrument fits one usage *shape*, and the bill hides those shapes behind a yearly total. Commitments are measured hourly:

- **Reservations** lock a family and region for the deepest discount. Instance size flexibility only works within one instance size flexibility group.
- **A savings plan for compute** is a fixed hourly spend across families and regions. Unused commitment in any hour expires, and the plan can't be cancelled or refunded.
- **Reservations apply first**, then the savings plan, and neither covers licences.

So the commitment must sit below the trough of the *hourly* curve. A nightly batch floor that runs 8 hours would waste 16 hours of any 24-hour commitment.

How to prove the shapes: export 60 days of hourly amortised cost, group it by workload tag and VM family, and take the 5th-percentile hour per group. Cross-check with Advisor's recommendations.

```mermaid
flowchart TB
  U["Hourly compute usage<br/>£1.2M a year at pay-as-you-go"] --> R["Layer 1: reservations<br/>steady floor on families that stay<br/>£228k"]
  R --> SP["Layer 2: savings plan for compute<br/>families moving to v7 plus burst floor<br/>£348k"]
  SP --> SPOT["Layer 3: Spot<br/>interruptible nightly batch<br/>£294k"]
  SPOT --> P["Layer 4: pay-as-you-go<br/>batch dedicated floor, peaks, headroom<br/>£330k"]
```

**2. Production architectural fix**

1. **Right-size first.** Discounts reduce rates, not waste. That is Microsoft's own recommended order.
2. **Allocate the bill.** These are pay-as-you-go-equivalent amounts, with illustrative floors.

| Workload | Annual | Shape | Instrument | Amount |
|---|---|---|---|---|
| Steady API | £480k | 95% is a 24/7 floor = £456k | Reservations on the half that stays on its family | £228k |
| | | | Savings plan for the half moving to v7 | £228k |
| | | | Pay-as-you-go headroom | £24k |
| Nightly batch | £420k | 8 hours a night | Spot nodes, 70% | £294k |
| | | | Dedicated floor, pay-as-you-go | £126k |
| Bursty | £300k | Autoscale floor is 40% | Savings plan | £120k |
| | | | Peaks, pay-as-you-go | £180k |

   Totals: reservations £228k, savings plan £348k, Spot £294k and pay-as-you-go £330k, which sums to £1,200k. About 48% is committed.
3. **Show the savings without guessing discounts.** Annual saving = 228r + 348s + 294p, where r, s and p are the discounts on the pricing pages for your SKUs and region. Each percentage point is worth £2.3k on reservations, £3.5k on the savings plan and £2.9k on Spot. The savings plan's hourly commitment is £348k × (1 − s) ÷ 8,760 ≈ £39.73 × (1 − s) an hour.
4. **Set autoscale floors from the data.** Use the measured 5th-percentile, not hope. A floor set too high turns committed spend into paid idle.
5. **Plan for v7, which is where the timing matters.**
   - **Reservations don't follow the move.** A v5 reservation won't cover v7 VMs, because they sit in different flexibility groups (check the ratios via the API).
   - **Exchange rules change on 1 February 2027.** Reservations bought *after* that date for services that savings plans cover, including VMs, can't be exchanged. Reservations bought before it keep one final exchange.
   - **So the order matters.** Buy reservations only for the half that stays. Cover the moving half with the savings plan, which follows the move to Dasv7 or Dsv7 automatically. Reserve v7 only after 30 days of stable v7 usage.
   - **If a reservation strands,** you can trade it in for a savings plan (trade-in policy is unchanged), or refund it within the USD 50,000 per rolling 12-month cap.
   - **Older series are already out.** One-year RIs for older series (Dv2, Fsv2 and others) and all RIs for Dv3, Dsv3, Ev3 and Esv3 could no longer be bought or renewed from 1 July 2026. Any of those still running belong under the savings plan, or should be migrated.
6. **Guardrail.** Alert when reservation or savings plan utilisation drops below 95%, and re-run the 5th-percentile analysis before every renewal.

**3. Key trade-offs**

- **Reservations** give the deepest discount but lock family and region. They're wrong for anything that is migrating.
- **A savings plan** survives the v7 move but discounts less. It can't be cancelled, and Learn notes that current savings plan pricing applies even to existing plans. For MCA customers the rates are in USD, so a sterling budget carries currency risk.
- **Spot** gives the biggest discount, but needs checkpointing and a dedicated floor ([Q48](#sa-m01/h-q48-phantom-crashes-on-batch-spot-nodes)).
- **48% committed** leaves some money on the table, but over-committing turns every right-sizing win into paid idle. Ratchet up quarterly.

#### Follow-up question and quick answer

> **Follow-up:** The CFO wants 80% committed for a bigger headline discount. What do you say?
>
> **Quick answer:** Only the 24/7 floor can be committed safely. Above it, every uncovered hour of a savings plan is money spent for nothing, and the v7 move makes reservations on moving families a stranding risk. Show the hourly curve with the 5th-percentile line: commit to that line now, and ratchet up each quarter as the post-migration usage settles.

> 🔗 **Go deeper:** [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) · [Q39. Reservations vs savings plans vs Azure Hybrid Benefit](#az-interview-tier2/h-q39-reservations-vs-savings-plans-vs-azure-hybrid-benefit-how-do-you-choose) · [Q44](#sa-m01/h-q44-moving-a-400-agent-ci-farm-to-spot)

> **Module 1 is complete.** The answers continue in [Module 2 answers · Kubernetes (AKS) & Container Orchestration](#sa-m02).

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
