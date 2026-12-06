---
title: Index Part 1 · Modules 1–5 (Q1–Q250)
track: Solution Architect Interview Encyclopedia
date: 2026-12-06
summary: The first 250 of 1,000 real production scenarios, covering compute and serverless, AKS, enterprise networking, edge and API gateways, and distributed system patterns.
---

## In short

This is the master index for the first five modules of a 1,000-question Solution Architect encyclopedia. Every entry is a real production scenario, never a textbook definition: an outage, a scale bottleneck, a security hole or a hard trade-off, with numbers.

This part lists the **titles only** for Q1–Q250. Full answers come in batches of 15 and will appear as module pages in this track.

All companies, workloads and numbers in the scenarios are invented for illustration. Azure dates and product changes are as of December 2026; check the current docs before you rely on one.

## How each answer will be written

Every question in the encyclopedia gets the same three-part treatment:

| Part | What it contains |
|---|---|
| **Q[n]: the scenario** | A concrete production situation: the symptom, the scale, the constraint and what the interviewer wants from you. |
| **Architectural answer** | (1) **Root cause or core challenge**: what is really going on, including the hidden limit or second-order effect. (2) **Production architectural fix**: the step-by-step change, naming Azure services, settings and code where they matter. (3) **Key trade-offs**: what the fix costs in money, latency, complexity or risk, and when you would choose differently. |
| **Follow-up question and quick answer** | The curveball a bar-raiser asks next, with a 2–3 sentence answer. |

> **Interview tip:** Practise with the index alone first. Read a title, talk through root cause, fix and trade-offs out loud in five minutes, then compare with the full answer when it is published.

## The 20 modules

| Module | Questions | Scope | Index |
|---|---|---|---|
| 1 · Azure Compute and Serverless | Q1–Q50 | App Service, Functions, Durable Functions, VMs and VMSS, Spot, Batch | Part 1 (this page) |
| 2 · Kubernetes (AKS) and Containers | Q51–Q100 | Node pools, KEDA, Node Auto Provisioning, CNI, Gateway API, service mesh, PDBs, Container Apps | Part 1 (this page) |
| 3 · Enterprise Networking and Hybrid | Q101–Q150 | Hub-spoke, Virtual WAN, Private Link, DNS, ExpressRoute, VPN, NAT Gateway and SNAT, firewalls | Part 1 (this page) |
| 4 · Edge, Load Balancing and API Gateways | Q151–Q200 | Front Door, Application Gateway, Load Balancer, Traffic Manager, API Management | Part 1 (this page) |
| 5 · Microservices and Distributed Patterns | Q201–Q250 | Saga, outbox, CQRS, event sourcing, BFF, strangler fig, resilience, consensus | Part 1 (this page) |
| 6 · Messaging and Event Streaming | Q251–Q300 | Service Bus, Event Grid, Event Hubs, Kafka, idempotency | Part 2 |
| 7 · GenAI, LLMs and RAG | Q301–Q350 | Azure OpenAI, Foundry, RAG pipelines, TPM throttling, semantic caching, hallucinations | Part 2 |
| 8 · AI Agents and Responsible AI | Q351–Q400 | Agent orchestration, tool use, memory, prompt injection, Content Safety, AI FinOps | Part 2 |
| 9 · .NET Runtime, Memory and Concurrency | Q401–Q450 | Thread pool starvation, deadlocks, leaks, GC, `Span<T>`, `Channel<T>`, workers | Part 2 |
| 10 · .NET Web APIs and Data Access | Q451–Q500 | EF Core, pooling, Dapper, minimal APIs, gRPC, SignalR, serialization | Part 2 |
| 11 · Caching and Distributed State | Q501–Q550 | Azure Managed Redis, stampedes, locks, write strategies, CDN | Part 3 |
| 12 · Azure SQL and SQL Server at Scale | Q551–Q600 | Elastic pools, Hyperscale, Query Store, parameter sniffing, deadlocks, AGs | Part 3 |
| 13 · PostgreSQL at Scale | Q601–Q650 | Flexible Server, MVCC, autovacuum, wraparound, PgBouncer, replication | Part 3 |
| 14 · NoSQL and Global Databases | Q651–Q700 | Cosmos DB partitioning, RU/s, consistency, change feed, multi-region writes | Part 3 |
| 15 · Snowflake and Analytics | Q701–Q750 | Warehouses, clustering, Snowpipe, streams and tasks, Private Link, Synapse | Part 3 |
| 16 · Vector Databases and Hybrid Search | Q751–Q800 | AI Search, Qdrant, Pinecone, pgvector, HNSW, quantization, hybrid ranking | Part 4 |
| 17 · Data Engineering and Lakehouse | Q801–Q850 | Data Factory, Databricks, Fabric, OneLake, Delta Lake, CDC | Part 4 |
| 18 · Identity Protocols | Q851–Q900 | OAuth 2.0 flows, OIDC, SAML, JWTs, RBAC vs ABAC vs ReBAC, Entra, workload identity | Part 4 |
| 19 · Zero Trust and DevSecOps | Q901–Q950 | Key Vault, WAF, DDoS, CMK, IaC drift, GitOps, canary, expand-contract | Part 4 |
| 20 · HA, Observability and Live Debugging | Q951–Q1000 | DR, chaos, OpenTelemetry, KQL, dumps, traces, packet captures, post-mortems | Part 4 |

## Module 1 · Azure Compute & Serverless Architecture (Q1–Q50)

This module tests whether you can pick the right compute host for a workload and then keep it fast, cheap and safe once real traffic arrives. A bar-raiser listens for the hidden coupling behind the symptom (shared plans, shared storage, replay, quotas, capacity) and for a fix that names its trade-off, not just a bigger SKU.


> 🔗 **Study first:** [Azure Services Field Guide: compute](#azs-compute), [Services: where do services live?](#services-compute).

### App Service plans, scaling and slots

- **Q1.** A UK insurer's quote portal hosts 14 apps on one Premium v3 plan. When the motor-quote app autoscales from 4 to 12 instances on Monday mornings, a memory-hungry reporting app recycles every 20 minutes on every new instance. What is wrong with the plan design, and how do you restructure it?
- **Q2.** A global ticketing marketplace autoscales its App Service plan on CPU above 70%, yet during an on-sale the plan flaps between 6 and 20 instances every 10 minutes and checkout p99 hits 9 s at each scale-in. Why do the rules fight each other, and how do you redesign them?
- **Q3.** After a retail product API moves to App Service automatic scaling, a 40x flash-sale surge still produces 90 seconds of 503s before new instances take traffic. Where is that time going, and which mix of prewarmed instances, minimum instances and application initialisation would you configure?
- **Q4.** A retail bank swaps its staging slot into production every night. After one swap, payments fail for 4 minutes with errors showing connections to the staging database. What did the team misunderstand about slot-sticky settings and swap warm-up, and how do you make swaps safe?
- **Q5.** A SaaS vendor's in-process document-rendering service is memory-bound at 85% on Premium v3. Do you scale out to 30 small instances or move to fewer Premium v4 instances with NVMe local storage? Which do you pick, and what evidence would change your mind?
- **Q6.** A public-sector benefits portal cannot scale beyond 9 instances on deadline day, and the activity log shows failed scale operations even though its tier allows far more. The plan uses regional VNet integration on a /28 subnet. What is the hidden limit, and how do you fix it without downtime?
- **Q7.** A penetration test of a clinic-booking app finds the Kudu SCM site reachable from the internet with basic-auth publishing credentials enabled, even though the main site sits behind a private endpoint. What is your remediation plan, and how do you keep CI/CD deployments working afterwards?
- **Q8.** An education platform keeps storage keys and a payment partner's API secret as plain app settings on 40 App Service apps, and an auditor shows that any Contributor can read them. How do you move to managed identity and Key Vault references, and what breaks if you sequence the rollout wrongly?
- **Q9.** A streaming service's catalogue app on Linux App Service has instances replaced every few hours at peak, with no exceptions in its logs. Its health check endpoint also pings the database. What do you suspect, and how do you stop one sick dependency from evicting every healthy instance?
- **Q10.** After a mobile client release, one of 8 App Service instances behind a logistics tracking API runs at 95% CPU while the other 7 idle. Adding instances changes nothing. What is the root cause, and what do you change in ARR affinity and client connection behaviour?
- **Q11.** A telecom self-care portal runs on App Service Environment v3 purely for network isolation, at 20% utilisation and a cost the CFO now questions. Would you move it to multi-tenant Premium v4 with private endpoints and VNet integration, and which compliance or scale facts would stop you?

### Azure Functions hosting: cold starts, Consumption, Flex Consumption and Premium

- **Q12.** A card issuer's fraud-alert function on Windows Consumption takes 6–11 s to answer the first request after quiet periods, breaching a 2 s SLA for overnight alerts. Walk me through every contributor to that cold start, and which ones you can remove without changing plan.
- **Q13.** A UK retailer has 120 function apps on Linux Consumption, which gets no new features after 2025-09-30 and retires after 2028-09-30. How do you triage which apps move to Flex Consumption, which to Elastic Premium and which to a dedicated plan, and what breaks in each move?
- **Q14.** A claims-intake HTTP API needs p99 under 400 ms and private VNet access. Flex Consumption with always-ready instances, or Elastic Premium with pre-warmed instances? Which do you pick, and how does the cost comparison change between 5 million and 80 million executions a month?
- **Q15.** A gaming studio's Service Bus-triggered leaderboard function on Flex Consumption scales out hard during a tournament, and its Azure SQL database starts refusing new connections within minutes. What is the root cause, and how do you cap concurrency at the trigger, instance and app level?
- **Q16.** After migrating a ticket-validation function app from Linux Consumption to Flex Consumption, deployments report success but no functions are indexed and every call returns 404. What changed in how Flex deploys and configures apps, and what checklist do you hand the 30 remaining teams?
- **Q17.** A factory telemetry pipeline's Event Hubs-triggered function on Elastic Premium falls 40 minutes behind at peak while the instance count sits flat at 3. Its storage and Event Hubs are reachable only privately. Why is the platform not adding instances, and what do you change?
- **Q18.** An image-resizing function on Flex Consumption passes load tests, but in production it times out and runs out of memory once instances handle hundreds of concurrent requests each. How do per-instance concurrency and instance memory size interact, and how do you tune them?
- **Q19.** A UK bank's nightly statement timer function posted every statement twice on the October clock-change night and skipped a run in March. Nobody changed the code. What is the root cause in the schedule configuration, and how do you make scheduled financial jobs safe?
- **Q20.** Security wants account keys removed from every function app. After switching `AzureWebJobsStorage` to an identity-based connection, HTTP functions work but queue and timer triggers stop firing. Which roles and settings are missing, and how do you roll this out across 60 apps without an outage?
- **Q21.** A hospital-scheduling function app must not touch the public internet, but locking its storage account behind private endpoints stops the app from starting at all. Which dependency did the team miss, and what is the correct build order for a private-only function app?
- **Q22.** A travel aggregator's fare-search API holds long-lived connections to 15 supplier APIs, runs at a steady 50 RPS around the clock and spikes to 900 RPS during sales. Should it run on Functions at all, or on App Service, and what cost and latency evidence would settle it?
- **Q23.** After a logistics team moves its .NET function app from the in-process model to the isolated worker model, cold starts grow from 2 s to 7 s and memory per instance rises 40%. What changed in the process model, and which optimisations recover the loss?

### Durable Functions and stateful serverless workflows

- **Q24.** An online retailer redeployed its Durable Functions order orchestration with a new activity inserted mid-sequence, and 3,000 in-flight instances now fail with non-deterministic workflow errors. What is the root cause, how do you rescue those instances, and what versioning strategy should the team have used?
- **Q25.** A telecom SIM-provisioning orchestrator calls `DateTime.Now` and creates GUIDs inside orchestrator code, and after host restarts under load it activates some SIMs twice. Explain the replay model, why the bug only shows under load, and the fix.
- **Q26.** A fan-out/fan-in orchestration that scores 200,000 insurance policies in one instance slows to a crawl after 40 minutes, while its task hub history grows into millions of rows. How do you redesign it with sub-orchestrations and batching, and how do you choose a storage backend?
- **Q27.** An eternal monitoring orchestration that polls a partner API every 30 seconds has run for three months, and each wake-up now spends 20 s replaying history while memory climbs. What did the design miss, and how do you fix it without losing state?
- **Q28.** A clinic-scheduling workflow passes patient details as orchestration inputs, and an auditor finds them in plain text in the task hub's history for every instance since go-live. How do you remove the exposure, purge existing history and redesign the payloads?
- **Q29.** A procurement approval flow has human approvals lasting up to 30 days, 12 external system calls and business analysts who want to change the steps. Durable Functions or Logic Apps Standard? Which do you choose, and where does each one break first?
- **Q30.** A concert-ticketing site keeps seat inventory in Durable Entities, and one hot entity for a headline show becomes the bottleneck at 2,000 updates per second. Why does a single entity serialise its work, and how do you shard it without overselling seats?
- **Q31.** Staging and production slots of a Durable Functions app share one storage account and task hub name. Production orchestrations now stall at random or complete with staging code. What happened, and how do you isolate task hubs across slots and environments?

### Virtual Machines and VM Scale Sets

- **Q32.** A manufacturer deploys a new VM Scale Set into a VNet created in May 2026 from last year's unchanged template. Instances boot, but extensions cannot download agents and OS activation fails. What is the root cause, and which explicit outbound option do you choose for this fleet?
- **Q33.** A retail chain's 300 legacy VMs in older VNets still depend on default outbound access, and an auditor wants proof of which ones can reach the internet and explicit egress before any new subnet is added. How do you inventory them and cut over without breaking patching?
- **Q34.** A payments gateway's VM Scale Set rolls out a new image with rolling upgrades. Load balancer probes pass, but 30% of transactions fail because instances report healthy before the app finishes warming up. How do you fix the health signal and upgrade policy so a bad image stops itself?
- **Q35.** A news site's VM Scale Set autoscales on average CPU, but during a breaking-news spike requests queue for 12 s while CPU sits at 40%. Why did autoscale never fire, which signal should drive it, and how do you get that signal into the autoscale rules?
- **Q36.** A SaaS platform team creating new scale sets in 2026 wants Uniform orchestration because its old Terraform modules use it. Flexible or Uniform? Which do you choose, and how does the choice affect zone spreading, mixing Spot with regular VMs and managing single instances?
- **Q37.** A zone-redundant VM Scale Set for a travel booking engine fails to grow from 30 to 60 instances during a regional demand spike, with allocation failures in one zone while two zones have room. How do you get capacity now, and how do you design so it cannot happen again?
- **Q38.** A platform team wants to move 800 v5 D-series VMs to the v7 families, AMD Turin `Dasv7` or Intel Xeon 6 `Dsv7`, for an expected 20% lower cost per transaction. How do you run the bake-off, what can break in images and disks, and how do you roll it out?
- **Q39.** A media rendering farm built on `Fsv2` scale sets starts failing scale-outs in its home region in mid-2026, although its quota is ample and nothing else changed. What changed on the platform side, and how do you pick and validate a replacement family without a rendering-quality regression?
- **Q40.** A bank's image pipeline still produces Gen1 golden images with an outdated agent and no Trusted Launch, and regulators now require secure boot and vTPM for every new VM. How do you rebuild the pipeline with Azure Compute Gallery and roll the fleet without breaking legacy workloads?
- **Q41.** An offboarded contractor's SSH key is still present on 200 Linux VMs, and many VMs keep public IPs for admin convenience. How do you remove standing access at fleet scale and replace it with Entra ID sign-in, Bastion and just-in-time access?
- **Q42.** A logistics firm's VM Scale Set holds an in-memory route cache, and a platform maintenance event restarts every instance in one zone at once, leaving the app rebuilding state for 25 minutes. How do you use maintenance configurations, Scheduled Events and instance protection so it never recurs?

### Spot capacity, Azure Batch and compute cost strategy

- **Q43.** A pharmaceutical analytics team's overnight Monte Carlo run on a Spot scale set loses 70% of its instances in one eviction wave at 03:00, and the whole job restarts from zero. How do you redesign checkpointing, eviction handling and the Spot-to-regular mix so the 07:00 deadline holds?
- **Q44.** A game studio's CI farm runs 400 build agents on regular VMs, and finance wants everything on Spot. Which workloads go to Spot, which eviction policy and maximum price do you set, and how do you stop release builds being evicted on ship day?
- **Q45.** A transcoding fleet on Spot with the Deallocate eviction policy starts failing scale-outs with quota errors, although only 20 instances are running and the quota should allow 200. What is consuming the quota, and how do you change the eviction design?
- **Q46.** An insurer's catastrophe-modelling run on Azure Batch has 50,000 tasks a night. The pool autoscales from zero only once jobs appear, and start tasks install 6 GB of dependencies, so the first hour is lost. How do you redesign pool images, autoscale formulas and task packaging?
- **Q47.** A bank's risk-engine Batch pool gives every node a public IP, and its start task carries a storage SAS token valid for a year in plain text. How do you rebuild it with no public IPs, managed identities and explicit egress from a private-by-default subnet?
- **Q48.** An engineering simulation job on Azure Batch Spot nodes shows 30% of tasks failing with exit codes that look like application crashes, yet manual reruns always succeed. What is really happening, and how do you configure retries, task checkpointing and a dedicated-node floor?
- **Q49.** A manufacturer runs nightly tightly coupled MPI simulations across 64 nodes on a hand-built scale set with a homegrown scheduler that only one engineer understands. Azure Batch, Azure CycleCloud with Slurm, or keep the scale set? Which do you pick, and what decides it?
- **Q50.** A SaaS analytics vendor spends £1.2M a year on compute: 40% steady API servers, 35% nightly batch and 25% bursty traffic. Build the commitment strategy across reservations, savings plan, Spot and autoscale floors, and explain what happens to it when half the fleet moves to v7 families next year.

## Module 2 · Kubernetes (AKS) & Container Orchestration (Q51–Q100)

This module tests whether you can run containers as a production platform rather than a demo: pool layout, the full scaling chain from queue to pod to node, pod networking that will not run out of addresses, the move off Ingress-NGINX, and knowing when Azure Container Apps is enough. A bar-raiser listens for the hidden coupling (KEDA to nodes, PDBs to upgrades, mesh to latency) and for candidates who name what each choice gives away.


> 🔗 **Study first:** [Kubernetes and AKS](#k8s-story), [AKS autoscaling](#k8s-autoscaling), [Ingress and Gateway API](#k8s-ingress-gateway), [AKS or Container Apps?](#k8s-aks-vs-aca).

### Node pools, upgrades and disruption budgets

- **Q51.** A global ticketing marketplace runs payment APIs and nightly re-pricing batch jobs on one shared user node pool. Every evening payment p99 jumps from 180 ms to 4 s, although every pod's CPU requests are met. What is really being contended, and how do you redesign pools, taints and limits?
- **Q52.** A SaaS provider's cluster loses CoreDNS and metrics-server for 20 minutes when a tenant workload with no taints or tolerations floods its only node pool during a scale-out storm. What went wrong in the system pool design, and how do you protect critical add-ons from tenant load?
- **Q53.** An insurer's node pool scale-out fails at 02:00 during month-end claims processing with an image-not-found error, even though nothing was deployed for weeks. The pool still runs Azure Linux 2.0. What is the root cause, and how do you migrate 14 pools without a change freeze?
- **Q54.** A UK retail bank still runs 40 AKS clusters on 1.34 after its standard support ended, and the regulator allows one change window a month. Do you buy Premium-tier LTS, try to jump straight to 1.37, or stage Fleet Manager update runs, and how do you sequence it?
- **Q55.** After upgrading to 1.37, a media streaming platform sees 3% of pods crash-looping on new Ubuntu 24.04 nodes with containerd 2.x, while the same images ran cleanly on 1.35 nodes. Walk me through your triage, and how a pre-production gate would have caught it.
- **Q56.** A 30-person start-up with no platform team must host 25 microservices on containers. The CTO is choosing between AKS Automatic, AKS Standard with hand-picked add-ons, and Azure Container Apps. Which do you recommend, and what does each option lock in or give away?
- **Q57.** A logistics firm adopted AKS Automatic for speed, but its security team now needs a privileged DaemonSet for an EDR agent and a node hardening step, and the platform's guardrails block both. How do you resolve this without abandoning Automatic or weakening the security control?
- **Q58.** A public sector agency runs Windows containers for a legacy .NET Framework case system beside Linux services in one cluster, and Windows node patching now lags Linux by two months. How do you design pools, scheduling and the patch cadence, and when do you re-platform off Windows?
- **Q59.** A gaming studio moved game servers onto very large VMs to cut per-node overhead, but each upgrade surge now drains 200 live player sessions per node and takes 45 minutes per node. How do you rebalance node size, max surge, drain timeouts and session hand-off?
- **Q60.** A platform team of six serves 50 product teams, and an audit shows a quarter of their PDBs either block every eviction or protect nothing, with selectors matching no pods. How do you enforce sane PDBs through policy while teams still own their availability targets?
- **Q61.** A SaaS company's node image upgrade stalls at 60% for nine hours because two crash-looping pods leave their PDB with zero allowed disruptions, and an engineer force-drains the nodes. What is the root cause, and what PDB and upgrade settings prevent the stall safely?
- **Q62.** A logistics firm's three-replica consensus store loses quorum during a node image upgrade, even though its PDB says minAvailable 2, because a zone blip killed one pod while another was draining. What do PDBs not protect against, and how do you redesign placement and the upgrade?

### Autoscaling: KEDA, Node Auto Provisioning and right-sizing

- **Q63.** A parcel carrier scales label-printing workers with KEDA on Service Bus queue length. At the 08:00 peak the queue reaches 400,000 messages, KEDA asks for 600 pods, and pods sit Pending for 12 minutes. Where is the bottleneck in the scaling chain, and how do you fix it end to end?
- **Q64.** A bank's KEDA-scaled fraud-scoring workers scale to zero overnight, so the first card authorisations after 06:00 wait 90 s for a pod. The risk team wants no cold start; finance wants no idle cost. What do you design, and how do you settle the argument with numbers?
- **Q65.** After the cluster moved to 1.37 and its KEDA 2.20 add-on, a retailer's scalers silently stopped scaling because their TriggerAuthentication still used pod identity. What happened, how do you migrate to workload identity, and how do you detect a dead scaler before customers do?
- **Q66.** An events platform has an HPA on CPU and a KEDA ScaledObject on Kafka consumer lag targeting the same Deployment, and replicas flap between 8 and 60 every two minutes. What is the root cause, and how do you design one coherent scaling policy with sensible stabilisation windows?
- **Q67.** A telecom's KEDA scaler on Event Hubs lag adds consumer pods up to 120, yet throughput stays flat at what 32 consumers deliver and lag keeps climbing. What hidden limit is the autoscaler ignoring, and how do you redesign both the scaling rule and the stream?
- **Q68.** A manufacturing IoT team scales line-telemetry processors with a KEDA Prometheus scaler. During a shift change, Managed Prometheus ingestion lagged, the query returned empty, and KEDA scaled the processors to zero while 2 million readings queued. How do you make scaling fail safe?
- **Q69.** A healthcare-like appointment scheduling service's Java pods need 3 CPU for 90 s at start-up and 0.4 CPU afterwards, so requests are set high and the cluster runs at 22% utilisation. How do you use in-place pod resize, start-up probes and VPA to cut cost without slowing rollouts?
- **Q70.** A media company replaced the cluster autoscaler with Node Auto Provisioning, and its compute bill rose 30% because NAP keeps choosing large general-purpose SKUs for small, spiky transcode pods. How do you shape NodePool constraints and consolidation to get the savings you expected?
- **Q71.** After enabling NAP consolidation, a travel booking platform sees a burst of 502s every 20 minutes during peak search as nodes are emptied and replaced. What is the root cause, and how do you tune consolidation policy, node disruption budgets and pod-level protections?
- **Q72.** A risk-analytics team wants NAP to use Spot capacity for overnight Monte Carlo runs and on-demand nodes for its pricing API. Last week Spot evictions took out the API because both landed on the same nodes. How do you design NodePools, taints and capacity fallback?
- **Q73.** A retailer's platform team needs Windows node pools and IPv6 dual-stack in a new region and learns NAP supports neither. Do you run NAP beside cluster-autoscaler pools, stay on the cluster autoscaler, or split clusters, and what does each cost to operate?
- **Q74.** An insurer's NAP-provisioned nodes drift into a single availability zone over a month, and a zonal incident takes out 70% of claims API capacity at once. Why did provisioning skew, and how do you enforce zone spread across both pod scheduling and node provisioning?
- **Q75.** A bank's audit finds that NAP can create nodes from any VM family the subscription has quota for, including SKUs without confidential computing that regulated workloads must use. How do you make sure regulated pods only ever land on approved, compliant node types?

### Pod networking: Azure CNI, Overlay and Cilium

- **Q76.** A UK retail bank's cluster on flat Azure CNI exhausts its subnet at 900 pods during a Black Friday scale-out, and new pods hang in ContainerCreating. Do you grow the VNet, move to Azure CNI Overlay, or use dynamic pod IP allocation, and what breaks with each?
- **Q77.** A SaaS provider must move 12 kubenet clusters to Azure CNI Overlay before kubenet retires in 2028, and two of them depend on on-premises firewalls that allow-list pod IP ranges. What is your migration path, and how do you handle pod IPs that are no longer routable from the network?
- **Q78.** A healthcare-like scheduling platform switched to Azure CNI Powered by Cilium, and its old Calico GlobalNetworkPolicies were silently ignored, leaving a PII service open to every namespace for three weeks. How did this get through, and how do you migrate and continuously verify policy?
- **Q79.** A fintech must restrict egress from payment pods to three partner FQDNs, and the security team rejects IP-based rules because partner IPs rotate weekly. Do you use ACNS FQDN filtering on Cilium, a central firewall, or a mesh egress gateway, and why?
- **Q80.** A telecom's latency-sensitive signalling pods gain 2 ms of p99 per hop as the cluster grows past 8,000 Services, and node CPU in kernel networking keeps rising. How do you prove kube-proxy's iptables rules are the cause, and what does moving to Cilium's eBPF dataplane change and risk?
- **Q81.** A media streaming company's pods fail about 5% of DNS lookups under load, with 5 s stalls on calls to external APIs, while CoreDNS CPU looks healthy. Walk me through the likely root causes and the cluster-level design fix, not just a bigger CoreDNS.
- **Q82.** A retailer builds a new AKS cluster in a freshly created VNet for a new region, and nodes cannot pull images or reach required endpoints, while an identical older cluster works. What changed in Azure networking defaults, and how do you choose the cluster's outbound type?
- **Q83.** A manufacturer must run 40 small AKS clusters, one per plant, and each plant's VNet is a /24 that the central network team will not enlarge or renumber. How do you design pod, service and node addressing so plants can still talk to the central cluster, and which CNI do you pick?

### Ingress, Gateway API and service mesh

- **Q84.** A global e-commerce marketplace still runs the app routing add-on's managed NGINX, which stopped getting patches after 30 November 2026, and an unpatched CVE now blocks its next release. How do you migrate 300 Ingress objects to Gateway API without a big-bang cutover?
- **Q85.** During a move from Ingress-NGINX to Gateway API, a SaaS company finds its rewrite annotations, sticky sessions and per-route rate limits have no direct equivalents, and 15% of routes behave differently in testing. How do you map, test and cut over those routes safely?
- **Q86.** A bank must choose between app routing's Gateway API on Istio and Application Gateway for Containers with WAF for internet-facing APIs that need OWASP protection and client certificate validation. Which do you pick, and what protection gaps must you cover elsewhere?
- **Q87.** A platform team gave each of 40 product teams its own Gateway, and the cluster now has 40 load balancers, 40 public IPs and certificate renewals failing weekly. How do you redesign ownership with shared Gateways, ListenerSets and ReferenceGrants without losing team autonomy?
- **Q88.** An airline's ingress controller pods restart during every rolling update, and long-lived WebSocket connections for 60,000 gate agents drop at the same moment. What is the root cause, and how do you design ingress rollouts, connection draining and client reconnection?
- **Q89.** After a retailer injected Istio sidecars, its batch Jobs never complete because the proxy keeps running after the main container exits, and init containers cannot reach the network. How do native sidecar containers fix both problems, and what do you check before switching?
- **Q90.** An insurer adopted a sidecar service mesh for mTLS, and p99 on a nine-hop claims call chain rose from 120 ms to 410 ms while proxies took 35% of cluster memory. Do you tune it, move to Istio ambient mode, switch to Linkerd, or drop the mesh?
- **Q91.** An auditor finds that a payments namespace in a meshed cluster still accepts plaintext traffic because mTLS was left in permissive mode after the migration. How do you move 120 services to strict mTLS without an outage, and how do you prove the result to the auditor?
- **Q92.** A SaaS provider runs Istio across two AKS clusters in different regions. When three pods fail in one region, the mesh shifts 30% of traffic cross-region, tripling latency and inter-region data charges. What is missing in locality and outlier detection settings, and how do you fix it?

### Azure Container Apps

- **Q93.** A retail chain's checkout API on the Container Apps Consumption plan scales to zero overnight, and 8 s cold starts at store opening back up tills in 300 shops. Do you set minimum replicas, move to a Dedicated workload profile, or rethink the start-up path, and what does each cost?
- **Q94.** A document-processing SaaS runs OCR inference on Container Apps serverless GPUs; cost is fine, but the first request after idle takes 40 s while the model loads. The team then finds it cannot add a Dedicated GPU profile to the existing environment. What do you do?
- **Q95.** A retailer's Dapr-enabled order processor on Container Apps loses about 0.3% of orders whenever it scales in, because replicas are stopped while still handling messages. What is the root cause, and how do you make scale-in and shutdown safe on Container Apps?
- **Q96.** An education platform's Container Apps service uses single revision mode, so a bad release went to 100% of traffic at once and broke exam submissions for 18 minutes. How do you redesign revisions, traffic splitting, health checks and rollback so the next bad build reaches 5% of users at most?
- **Q97.** A clinic appointment-booking SaaS on Container Apps copies database passwords into plain environment variables from its pipeline, and a debug console session exposed one in a shared screen recording. How do you redesign secrets with Key Vault references and managed identity, and control console access?
- **Q98.** A logistics company's nightly Container Apps job processes 2 million shipment events from Service Bus, but now runs for 9 hours and overlaps the morning peak because its parallelism and replica settings were never revisited. Do you tune the job, split the work, or move it to AKS?
- **Q99.** A gaming company's Container Apps environment exposed three internal admin apps to the internet because an infrastructure template defaulted ingress to external, and it went unnoticed for two months. How do you fix the exposure and stop template defaults from deciding your attack surface?
- **Q100.** A fintech with 25 services on Container Apps now needs per-service mTLS policy, custom network policies and a DaemonSet-based security agent. When does Container Apps stop being the right platform, and how do you move to AKS one service at a time without a second platform team?

## Module 3 · Enterprise Cloud Networking & Hybrid Connectivity (Q101–Q150)

This module tests whether you can reason about packets, routes and names across a whole estate: hub-spoke and Virtual WAN, private endpoints and the DNS that makes them work, ExpressRoute and VPN with BGP, and explicit outbound now that new subnets are private by default. A bar-raiser listens for longest-prefix-match thinking, symmetric flows, the hidden limit behind a misleading symptom, and a design that a small platform team can still govern at 100 spokes.


> 🔗 **Study first:** [Hub-spoke](#az-hub-spoke), [Private Endpoints and DNS](#az-private-endpoints-dns), [Hybrid connectivity](#az-ops-hybrid), [Field Guide: networking](#azs-networking).

### Hub-spoke topology and Azure Virtual WAN

- **Q101.** A logistics firm's two spokes talked for a year through a direct peering added during an incident. A clean-up script deleted it and 30 services broke, though both spokes still show Connected to the hub. Why doesn't the hub carry this traffic, and how should spoke-to-spoke routing work?
- **Q102.** A UK retail bank's on-premises users reach 11 of 12 spokes over ExpressRoute. The twelfth, peered by a new Terraform module, never appears in the on-premises BGP table, yet its peering shows Connected and its NSGs allow everything. Walk me through your triage and the peering settings you check first.
- **Q103.** A SaaS provider runs customer-managed hubs in 6 regions with 120 spokes, 40 branch offices and a three-person network team that spends most weeks editing route tables. Leadership asks whether to move to Azure Virtual WAN. Which do you pick, what do you give up, and what would change your mind?
- **Q104.** A telecom operator turns on Virtual WAN routing intent with a private traffic policy so every hub sends east-west traffic through Azure Firewall. Within minutes, eight spokes that relied on static routes to an NVA in a spoke VNet lose connectivity. What is the root cause, and how do you migrate those spokes safely?
- **Q105.** A public-sector agency must send all internet-bound traffic from Azure back to its on-premises proxy over ExpressRoute. It advertises 0.0.0.0/0 into its Virtual WAN hub, but spokes keep breaking out locally and a regulator's audit is due in three weeks. How do you design forced tunnelling in Virtual WAN correctly?
- **Q106.** An insurer runs secured Virtual WAN hubs in two regions. After a change, cross-region calls between policy and claims services time out at the TCP handshake, while same-region calls work and both firewalls log only half of each flow. What is happening, and how do you make inter-hub inspection symmetric?
- **Q107.** A gaming company buys three studios whose Azure VNets all use 10.0.0.0/16, overlapping each other and HQ. The board wants shared build pipelines and player-data services connected in six weeks. Do you re-IP, NAT at the edge, or expose services through Private Link, and why?
- **Q108.** A media streaming company finds 14 spoke VNets with their own public IPs and peerings that bypass the hub firewall, created by product teams moving fast. How do you use Azure Policy and Azure Virtual Network Manager to stop hub bypass without becoming the bottleneck for 25 delivery teams?
- **Q109.** A global ticketing marketplace runs one hub in a single region holding Azure Firewall, gateways and DNS for workloads in three regions. A regional incident took all three regions offline for 90 minutes. How do you redesign the hub topology, and how much extra cost do you accept for it?

### Private Link, Private Endpoints and split-horizon DNS

- **Q110.** An insurer adds a private endpoint to the storage account that receives 2 TB of nightly claims files and disables public access. Azure VMs upload fine, but on-premises uploaders now fail with 403s because they still resolve the public IP. What is the root cause, and how do you fix resolution end to end?
- **Q111.** A retail platform team creates a privatelink.blob.core.windows.net private DNS zone in the hub for one new storage account. The next night, backups to 40 partner-owned storage accounts without private endpoints fail with name-resolution errors. Why did one zone break unrelated accounts, and what are your options?
- **Q112.** In a bank's landing zone, each spoke team created its own privatelink.database.windows.net zone. Now the same SQL server resolves to different IPs depending on the caller, and on-premises reporting jobs hit a stale address after a failover. How do you centralise private DNS and keep it correct at scale?
- **Q113.** A healthcare scheduling SaaS must prove to an auditor that all traffic to its Azure SQL private endpoint passes through the hub firewall. The spoke already has a 0.0.0.0/0 route to the firewall, yet firewall logs show no SQL traffic at all. Why, and exactly what do you change?
- **Q114.** A penetration tester copies 5 GB from a locked-down spoke at a building society to a storage account in an external tenant. NSGs allow outbound only to the Storage service tag, and every internal account uses private endpoints. How did the data leave, and how do you close the path?
- **Q115.** A manufacturing group must lock down 300 PaaS resources across 50 subscriptions. The network team proposes private endpoints for everything; app teams want service endpoints because they are free and simpler. On-premises plants need access to about a third of them. Which do you choose, resource by resource, and why?
- **Q116.** A B2B SaaS creates a private endpoint per tenant for each customer's dedicated storage and Key Vault. At 240 tenants, onboarding fails because the private-endpoint subnet has no free IPs, and sales expects 2,000 tenants next year. How do you redesign the isolation model and the address plan?
- **Q117.** A market-data SaaS exposes its API to 60 enterprise customers through Private Link service. Customers connect fine, but per-customer IP allowlists and rate limits stopped working, because every request now arrives from an IP in your own NAT subnet. How do you recover the caller's identity and redesign the controls?
- **Q118.** A manufacturer points its on-premises DNS conditional forwarders at a DNS Private Resolver inbound endpoint in one Azure region. When that region has an incident, plant systems cannot resolve private endpoints in the healthy region either, and production lines stop for 40 minutes. How do you make hybrid resolution survive a region loss?
- **Q119.** A university forwards its campus domain from a DNS Private Resolver outbound ruleset to on-premises DNS, which forwards privatelink zones back to the resolver. After someone adds a broad forwarding rule, lookups take 3 to 5 seconds and some time out. Walk me through the root cause and the guardrails you add.
- **Q120.** A travel company wants to retire four Windows DNS forwarder VMs in its hub and move 70 VNets to DNS Private Resolver. A pilot cutover left half the VMs still querying the old servers for two days. How do you plan the migration without a resolution outage?
- **Q121.** An audit at a public-sector body finds public network access re-enabled on a production Key Vault, because remote contractors on point-to-site VPN could not resolve its private endpoint. What is the real DNS gap, and how do you give contractors private access without reopening the public endpoint?

### ExpressRoute, BGP and VPN Gateway

- **Q122.** A European bank has two ExpressRoute circuits at different peering locations. On-premises prefers circuit A, but Azure sends return traffic over circuit B, and the stateful on-premises firewall drops 30% of sessions after a maintenance window. How do you engineer BGP so both directions agree, and how do you prove it?
- **Q123.** During a data-centre network refresh at a parcel carrier, the on-premises team de-aggregates its summaries and advertises several thousand prefixes over ExpressRoute private peering. Minutes later the BGP session drops and every hybrid workload goes dark. What hidden limit did they hit, and what guardrails stop it happening again?
- **Q124.** An on-premises router at a retail chain starts advertising 0.0.0.0/0 over ExpressRoute by mistake. All Azure VM internet traffic hairpins through the data centre, the 1 Gbps circuit saturates and calls to SaaS partners time out. Walk me through your triage, and how you stop a default-route leak reaching Azure again.
- **Q125.** A media company moves 400 TB of archive footage over a 10 Gbps ExpressRoute circuit into storage behind a private endpoint, but transfers plateau at a fraction of the circuit and the circuit graph is nowhere near full. Where is the bottleneck, does FastPath help here, and what would you change?
- **Q126.** A payments processor needs hybrid connectivity that survives a full peering-location failure, with a target of under 5 minutes of disruption. Compare ExpressRoute Metro, two standard circuits in different metros, and one circuit with site-to-site VPN backup. Which failures does each survive, and which do you choose?
- **Q127.** A shipping line has data centres in Rotterdam and Singapore, each with its own ExpressRoute circuit, and today routes DC-to-DC replication through an NVA in an Azure VNet that keeps saturating. Do you use ExpressRoute Global Reach, Virtual WAN hub-to-hub, or keep the carrier MPLS, and why?
- **Q128.** A pharmaceutical distributor uses site-to-site VPN as a backup for ExpressRoute. In normal running, latency to a warehouse system doubles and the VPN tunnels carry 40% of traffic, though ExpressRoute is healthy. What routing rule is overriding the ExpressRoute preference, and how do you fix the advertisements?
- **Q129.** A grocery chain connects 900 stores to Azure over site-to-site VPN into a single VPN Gateway. On the busiest trading weekend, tunnels flap, point-of-sale sync lags by 20 minutes and the gateway's throughput graph shows a flat ceiling. What limits did you hit, and how do you redesign branch connectivity?
- **Q130.** A factory's IoT gateways reach Azure over site-to-site VPN. Pings and small API calls work, but large telemetry batches and SQL result sets hang mid-transfer, with no errors in the application logs. What is the root cause, and what do you change on each side of the tunnel?
- **Q131.** An airline's Azure VPN Gateway is active-active, but the on-premises firewall was configured with only one tunnel. Roughly once a month, crew-scheduling users lose access for about 90 seconds at unpredictable times. What is causing it, and how do you make planned Azure maintenance invisible?
- **Q132.** An education provider runs point-to-site VPN with certificate authentication for 5,000 staff. A contractor's laptop with an exported client certificate is stolen, and revoking access takes a day. How do you redesign remote access with Entra ID, MFA and Conditional Access, and what breaks during the move?
- **Q133.** A card-payments company sends cardholder data over ExpressRoute private peering, and its QSA notes the circuit does not encrypt traffic by default. Which encryption option do you choose for 8 Gbps of steady traffic, and what does it cost you in throughput, operations and failover design?
- **Q134.** A SaaS company pays for a 10 Gbps ExpressRoute circuit that runs at 6% utilisation. The CFO wants to replace it with site-to-site VPN to save money. Customers have a 50 ms latency SLA and there is a nightly bulk sync. What do you recommend, and what data would change your answer?

### Outbound connectivity, NAT Gateway and SNAT exhaustion

- **Q135.** Your App Service makes thousands of outbound HTTPS calls per minute to a payment partner and suddenly starts failing with intermittent `SocketException` errors even though CPU is at 15%. What Azure networking limit did you hit, and how do you configure Azure NAT Gateway to fix it?
- **Q136.** A batch-analytics team builds a new VNet in late 2026 for a VM scale set. The VMs cannot download packages, reach Windows Update or activate, while identical VMs in a 2023 VNet work and nothing is blocked in the NSGs. What changed in Azure, and which explicit egress option do you pick?
- **Q137.** A retailer's hub Azure Firewall has one public IP, and at peak about 2% of outbound calls to a SaaS CRM fail to connect. The vendor allowlists your source IPs. Do you add public IPs to the firewall or attach a NAT Gateway, and how do you handle the allowlist?
- **Q138.** A telecom billing service holds pooled connections to a partner API through a NAT Gateway. After quiet periods of a few minutes, the first request on each connection fails with a reset and retries succeed. What is silently killing the connections, and how do you fix it without disabling pooling?
- **Q139.** A travel-booking platform's zonal NAT Gateway sits in zone 1. A zone 1 outage took outbound traffic down for all three zones, and 20 airline partners allowlist the current public IPs. How do you move to NAT Gateway StandardV2, given there is no in-place upgrade?
- **Q140.** Your platform policy requires NAT Gateway StandardV2 on every subnet in a new private-by-default VNet. The PostgreSQL flexible server rollout keeps failing on its delegated subnet, and the team wants a blanket exemption. What is the conflict, and how do you give that subnet explicit outbound access safely?
- **Q141.** A sports-streaming service scales a VM scale set from 10 to 60 instances for a cup final, behind a Standard Load Balancer with outbound rules. Outbound calls to the DRM licence service start failing just as traffic peaks, and adding instances makes it worse. Why, and what is the fix?
- **Q142.** A multi-tenant SaaS sends all tenants' outbound traffic through one NAT Gateway because a partner bank allowlists those IPs. One tenant's compromised workload sends abusive traffic, the bank blocks the IPs, and every tenant loses the integration. How do you design egress identity and blast radius?

### UDRs, NVAs and Azure Firewall

- **Q143.** A manufacturer runs two active-active third-party firewall NVAs behind an internal Load Balancer in its hub. About 5% of connections reset at random, mostly long-running ones, and each NVA's logs show half-open sessions. What is the root cause, and how do you design NVA high availability correctly?
- **Q144.** An auditor at an energy retailer finds that traffic from spokes to shared services in the hub VNet never reaches the hub firewall, although every spoke route table sends 10.0.0.0/8 to it. Why does the other route win, and how do you force inspection without breaking the hub?
- **Q145.** A card issuer must add TLS inspection and signature-based IDPS for outbound traffic from its payment spokes. Azure Firewall Premium can do both, but several partner SDKs pin certificates. How do you roll out TLS inspection, which traffic do you exempt, and how do you justify exemptions to the assessor?
- **Q146.** A start-up's hub was built with Azure Firewall Basic for a proof of concept and is now in production. Nightly data syncs take three times longer, firewall throughput flatlines at a few hundred Mbps and the VMs' CPUs are idle. What did you hit, and how do you change SKU with minimal downtime?
- **Q147.** A bank's security team wants the same third-party firewall vendor in Azure that it runs on-premises, to reuse 4,000 rules and staff skills. The platform team prefers Azure Firewall. Compare HA, scale, cost and operations. Which do you recommend, and under what conditions would you choose the other?
- **Q148.** A freight platform uses FQDNs in Azure Firewall network rules for a CDN-hosted carrier API. Connections fail intermittently because the VMs and the firewall resolve the name to different IPs. What is the root cause, and how do you configure DNS so the firewall and its clients always agree?
- **Q149.** With new subnets private by default, a SaaS company must choose outbound for 60 spokes sending 40 TB a month, mostly to package mirrors and SaaS APIs. Do you centralise egress through the hub firewall or give each spoke a NAT Gateway? Weigh inspection, cost and blast radius.
- **Q150.** A pensions provider lets app teams own child Azure Firewall policies under a platform parent. One team's broad allow rule exposed an internal admin API to every spoke for three weeks. How do you structure policy hierarchy, rule-collection priority and change review so teams keep their autonomy?

## Module 4 · Edge Delivery, Load Balancing & API Gateways (Q151–Q200)

This module tests whether a candidate can place traffic at the right layer: global edge, regional layer 7, layer 4, DNS, or the API gateway. It also tests whether they can explain why a healthy-looking probe, cache or limit still lets customers down. A bar-raiser listens for clear reasoning about failure detection, cache keys, counter scope and control-plane dependencies, and for honest costing of every extra hop.


> 🔗 **Study first:** [Azure load balancing](#az-load-balancing), [Services: gateways](#services-gateways), [Design Patterns: gateway and BFF](#dp-gateway-bff), [Field Guide: integration and APIM](#azs-integration).

### Azure Front Door: global routing, caching and Private Link origins

- **Q151.** A global ticketing marketplace runs Azure Front Door Premium over two regional App Service stacks. During a 40,000 RPS on-sale, one region returns 30% 5xx, yet Front Door keeps sending it half the traffic for four minutes. Which probe and load-balancing settings explain this, and what do you change?
- **Q152.** A media streaming service caches its catalogue API on Front Door. After a price change, European viewers see old prices for 40 minutes while US viewers see new ones, even though the purge reported success. Which cache-key, query-string and Cache-Control mistakes explain this, and what is the fix?
- **Q153.** A news publisher's Front Door cache-hit ratio falls from 92% to 31% overnight, and origin CPU triples with no rise in traffic. The only change was marketing adding UTM tags and a consent cookie. What is the root cause, and how do you restore the hit ratio without serving anyone the wrong content?
- **Q154.** A UK insurer moves its quote API behind Front Door Premium with a Private Link origin, so the origin has no public endpoint. For a day after go-live every request returns 502 and the origin logs stay empty. Walk me through your triage, and what would have caught it in the pipeline?
- **Q155.** A B2B SaaS vendor finds attackers bypassing Front Door and its WAF by calling the App Service origin's default hostname directly at 3,000 RPS. How do you lock the origin to your own Front Door profile, and why is an access restriction on the Front Door service tag alone not enough?
- **Q156.** A retail group still runs Azure Front Door (classic) with 140 custom domains plus a classic CDN profile, and leadership wants to wait for the 2027 retirement deadlines. What is your migration plan, which risks do you retire first, and what can break with managed certificates and DNS cut-over?
- **Q157.** A travel booking site's apex domain suddenly shows certificate errors on Front Door while www works. Six weeks earlier the DNS team moved the zone to a new provider. What has broken in domain validation and managed-certificate renewal, and how do you stop it recurring across 60 domains?
- **Q158.** A games studio serves 2 TB a day of patch downloads and a latency-sensitive login API from one Front Door profile. On patch days, login p95 jumps from 120 ms to 900 ms and the edge bill doubles. How do you separate the two workloads' origins, caching, rules and WAF?
- **Q159.** A logistics firm's proof-of-delivery upload endpoint sits behind Front Door. Photos over 20 MB from drivers on slow mobile networks fail with 504s at the edge, while the origin logs show no errors. Which timeouts and limits are in play, and do you tune them or redesign the upload path?
- **Q160.** A university's admissions portal moves from Application Gateway to Front Door, and sign-in breaks with redirect loops to the origin's azurewebsites.net hostname. The app builds its redirect URLs from the incoming request. What is the root cause, and how do you fix it at the edge and in the app?
- **Q161.** A public-sector benefits portal adds a Front Door WAF geo-filter and a rate-limit rule. The next morning its own synthetic monitors and a partner's nightly batch integration are blocked with 403s. How do you scope WAF policies per route and per caller so a security rule never becomes an availability outage?

### Application Gateway: the regional layer-7 tier

- **Q162.** A UK retail bank enables TLS to its backend App Service Environment using an internal CA. Application Gateway v2 then returns 502s for 8% of requests while the health probe stays green. What is the root cause, and how do you fix certificate trust without dropping end-to-end TLS?
- **Q163.** A telecom's self-care portal on an autoscaling Application Gateway v2 returns 503s for about 90 seconds every weekday at 08:00, when traffic rises fivefold in under a minute. Autoscale catches up eventually. How do you set minimum capacity, and how do you justify its standing cost to finance?
- **Q164.** An insurer discovers an Application Gateway v1 still carrying 35 listeners and custom rewrites after v1 was retired in April 2026, leaving it unsupported and at risk of being stopped. Walk me through a zero-downtime move to v2, including the new public IP, DNS TTLs and pre-cut-over tests.
- **Q165.** A SaaS company chains Front Door to an Application Gateway in each of three regions. It pays for two WAFs, and double TLS handshakes add 40 ms at p50. When is the chained design justified, and when would you remove Application Gateway entirely?
- **Q166.** A payments processor must enforce mutual TLS for 200 partner systems and pass each verified client identity to its backends. Where do you terminate mTLS, how do you handle revocation and certificate renewal across partners, and what header-spoofing gap must you close behind the gateway?
- **Q167.** An airline's Application Gateway keeps serving an expiring certificate two days after the new version landed in Key Vault. The vault was recently rebuilt, and new vaults now default to Azure RBAC. Walk me through the failure chain and a rotation design that alerts long before expiry.
- **Q168.** A clinic-scheduling platform behind Application Gateway with WAF starts returning intermittent 400s after a single sign-on change makes session cookies much larger. Only users with many group memberships are affected. What is the root cause, and do you fix it at the gateway, the identity provider or the app?
- **Q169.** An online grocer removes VMs from an Application Gateway backend pool during each deployment, and about 1% of in-flight checkouts fail with connection resets. What do connection draining, probe timing and deployment order each contribute, and how do you make releases invisible to shoppers?
- **Q170.** A multi-tenant HR SaaS adds a new tenant hostname to Application Gateway, and that tenant's traffic lands on another customer's backend pool. The new multi-site listener shares a port with an older basic listener. What went wrong in listener and rule ordering, and what guardrail stops it reaching production?

### Azure Load Balancer: layer-4 traffic and zone resilience

- **Q171.** A brokerage's order gateway on a VM scale set behind Standard Load Balancer drops about 2% of new TCP connections in bursts every few minutes. The health probe calls an HTTP endpoint that also checks the database. What is the root cause, and how should health be expressed to a layer-4 balancer?
- **Q172.** A factory's manufacturing execution system runs on VMs behind an internal load balancer. Calls between services hang intermittently, but only when the caller is itself a member of the same backend pool. What is happening, and what are your design options?
- **Q173.** A multiplayer game's matchmaking service holds long-lived TCP connections behind Azure Load Balancer. Players idling in lobbies are silently disconnected after a few minutes, and the server only notices when its next write fails. What is the root cause, and which settings and protocol changes fix it?
- **Q174.** A public-sector agency finds three legacy VM workloads still on Basic Load Balancer and Basic public IPs, months after their September 2025 retirement. How do you move them to Standard without downtime, and why does traffic stop the moment you switch if the NSGs are not ready?
- **Q175.** A telecom signalling service needs one static IP for TCP and UDP clients worldwide, with regional failover in under a minute. Do you choose the cross-region Load Balancer, Front Door or Traffic Manager, and where does each fall short for non-HTTP traffic?
- **Q176.** During a single availability zone outage, a logistics tracking API behind Standard Load Balancer went fully dark, although VMs in the other two zones were healthy. What was wrong with the frontend and backend zone design, and how do you prove the fix with a fault drill?
- **Q177.** A security audit at an education group finds RDP and SSH exposed on a public Load Balancer through inbound NAT rules for 40 VMs, with brute-force attempts in the logs. How do you close this without blocking the operations team, and what stops it being recreated?

### Traffic Manager and DNS-based multi-region entry

- **Q178.** A retail bank's mobile app uses Traffic Manager priority routing with a 30-second TTL. During a regional failover, 35% of users keep hitting the dead region for 20 minutes. Why does the TTL not hold, and what do you change in the client, the resolver path and the architecture?
- **Q179.** An insurer changes the Traffic Manager probe path, and both regional endpoints show Degraded for a week. Traffic keeps flowing to both, and nobody is paged. Why did traffic keep flowing, and how do you monitor so this state can never hide a real outage?
- **Q180.** An HR SaaS promises EU customers that their requests are processed only in EU regions, while US users go to US regions. Do you use Traffic Manager geographic routing, Front Door rules or tenant-aware routing in the app, and what happens to a traveller or a corporate VPN user?
- **Q181.** Traffic Manager performance routing sends a large share of an Indian edtech platform's users to West Europe instead of Central India, adding 150 ms. Their ISPs' DNS resolvers egress abroad. What is the root cause, and which routing method or edge design fixes it?
- **Q182.** After a high-profile global edge outage, an online retailer's board asks for a plan B if Azure Front Door itself fails. Do you put Traffic Manager in front of Front Door and an Application Gateway path, and what does it cost in certificates, caching, WAF parity and drills?
- **Q183.** A manufacturer uses Traffic Manager to fail over its supplier portal from on-premises to Azure. When the on-premises site recovered, Traffic Manager failed back automatically, and two hours of orders written in Azure were missing on-premises. What design flaw caused this, and how do you control failback?

### API Management topology: tiers, workspaces and the self-hosted gateway

- **Q184.** A fintech is building a new multi-region API platform for 6,000 RPS with private backends. Do you choose API Management Premium (classic) or Premium v2, and how do networking, scaling, multi-region and feature gaps shape the decision? What would make you revisit it in a year?
- **Q185.** A fashion retailer's API platform on API Management Standard v2 hits its maximum scale units on Black Friday, and gateway latency climbs from 20 ms to 900 ms. What are your options in the next hour, and what do you change before next year?
- **Q186.** A bank's 30 product teams share one API Management instance, and one team's global policy edit took every API down for 25 minutes. Do you split into multiple instances, adopt workspaces or federate with APIOps, and how do you govern the result?
- **Q187.** A multi-region API Management Premium deployment loses its primary region. Secondary gateways keep serving traffic, but for three hours nobody can publish a policy fix, rotate a subscription key or onboard a partner. What is the control-plane dependency, and how do you design around it?
- **Q188.** An insurer runs API Management in internal VNet mode behind Application Gateway. A penetration test reaches the developer portal and management endpoint from the internet through the gateway. How do you expose only the gateway hostname, and what do you check in listeners, paths and DNS?
- **Q189.** A six-person SaaS team asks whether it needs API Management at all, since Front Door and in-app middleware already handle auth, throttling and versioning for 40 endpoints. What do you recommend, and at what point does a dedicated gateway earn its cost and latency?
- **Q190.** A manufacturer runs the API Management self-hosted gateway on Kubernetes at each plant. After a three-day WAN outage, pods that restarted came back with no configuration and refused all traffic, halting the production line. Why, and how do you design for disconnected operation?
- **Q191.** Six weeks after rollout, every self-hosted gateway across a retailer's 400 stores stops picking up new API versions on the same day, while traffic keeps flowing. What expired, why did nobody notice, and how do you move to Entra ID authentication with automated rotation?
- **Q192.** A hybrid bank keeps its core-banking APIs on-premises, and routing partner calls through cloud API Management and back over ExpressRoute adds 70 ms. Do you deploy the self-hosted gateway in the data centre, and what do you give up in SLA, patching, observability and security ownership?

### API Management policies: caching, rate limiting and token buckets

- **Q193.** An insurer turns on API Management response caching for a quote-lookup API, and a broker sees another broker's quotes for an hour. What did the cache policy vary by, and how do you design cache keys and cacheability rules for authorised, per-caller responses?
- **Q194.** A travel API's API Management cache hit ratio drops every time the gateway scales out or redeploys, and each cold cache sends a burst of 12,000 RPS to a fragile fare engine. Do you move to an external Azure Managed Redis cache, and what do you gain and risk?
- **Q195.** A weather-data API sells 100 calls per minute per key, yet customers fire all 100 in the first second and the backend falls over at the top of every minute. How do you redesign throttling with token-bucket-style smoothing, and how do you explain the change to paying customers?
- **Q196.** A logistics partner is contracted for 1,000 requests per minute, but after API Management expands to three regions they can send nearly 3,000 before seeing a 429. Why, and how do you enforce a contract-accurate limit without adding a cross-region hop to every call?
- **Q197.** A ticketing marketplace rate-limits by client IP in API Management. On sale day a mobile carrier's CGNAT puts 50,000 fans behind a handful of IPs, while scalper bots rotating residential proxies go untouched. What should the counter key be, and how do you layer limits across edge and gateway?
- **Q198.** A shipping API's p99 rises from 80 ms to 1.4 s after a team adds a send-request policy that calls a token-introspection endpoint on every request. The endpoint itself reports 40 ms. What is really happening, and how do you redesign the policy?
- **Q199.** A public open-data API behind API Management is hit by 50 MB, deeply nested JSON bodies that pin backend CPU at 100% while staying under the request rate limit. Which gateway policies and limits stop this unrestricted resource consumption, and what do they cost in latency?
- **Q200.** A telecom team makes a new API Management revision current to ship a bug fix, and 200,000 mobile clients on an older app version start failing with schema errors. What is the difference between revisions and versions that bit them, and what release process do you enforce?

## Module 5 · Microservices & Distributed System Patterns (Q201–Q250)

This module tests whether you can keep data correct when one business action spans many services, networks fail halfway and clocks disagree. A bar-raiser listens for who owns each piece of state, what happens on the second attempt, and whether the candidate names the failure the pattern itself introduces, not just the one it solves.


> 🔗 **Study first:** [Design Patterns: selection matrix](#dp-selection-matrix), [Pattern boundaries cheat sheet](#dp-cheatsheet), [Architecture Patterns on Azure](#arch-story), [Messaging: failures and sagas](#messaging-failures).

### Sagas, compensation and distributed transactions

- **Q201.** A global travel-booking platform's choreographed saga across flight, hotel and car-hire services leaves about 0.4% of trips with a confirmed hotel but a refunded flight after a 20-minute payment outage, and no service can say who owns the trip's state. What went wrong, and would you move to orchestration?
- **Q202.** An insurer's claims-payout orchestrator crashes mid-step during a deployment and, on restart, re-issues 1,300 bank transfers it had already sent, because it saved its state only after each step completed. How do you redesign step persistence and the transfer call so a restart is always safe?
- **Q203.** A food-delivery marketplace's "refund the card" compensation fails permanently for 2% of cancelled orders because the card is closed or the refund window has passed, and those sagas sit in "compensating" forever. How should a saga handle a compensation that can never succeed?
- **Q204.** A UK retail bank's architecture board wants two-phase commit across a new ledger service on Azure SQL Database and a card-authorisation service on Azure Cosmos DB, because "money must be atomic". Settle the debate: two-phase commit, a saga with a pivot step, or one ledger boundary. Which do you choose and why?
- **Q205.** A ticketing marketplace's seat-reservation saga holds seats for 10 minutes, but during a 50,000-user on-sale spike 30% of seats are held by sagas whose buyers abandoned checkout, and real buyers see "sold out". How do you redesign reservations, timeouts and semantic locks?
- **Q206.** A logistics firm's choreographed shipment saga now spans 14 services; adding a customs-check step took three teams six weeks, and a cyclic event loop once produced 2 million messages in an hour. Do you move to orchestration, and how do you migrate while shipments are in flight?
- **Q207.** A pharmacy chain's prescription-fulfilment sagas run concurrently; two sagas both read one unit of a controlled medicine as in stock and both dispense, and nightly reconciliation finds 0.1% negative stock. Sagas give you no isolation, so which countermeasures do you apply, and at which step?
- **Q208.** A SaaS billing platform's central saga orchestrator has grown to 40 step types that every team edits; its releases block three teams, and its 25-minute outage last month halted all customer onboarding. How do you stop the orchestrator becoming a distributed monolith without sliding back into choreography chaos?
- **Q209.** A payments company's saga compensations reverse card captures by updating the original records in place, and the PCI DSS assessor and the financial regulator both flag that no evidence of the failed attempt or its reversal survives. How do you redesign the saga log to be auditable and tamper-evident?
- **Q210.** A greenfield car-rental platform with eight engineers and 400 bookings a minute must choose between sagas across fleet, pricing and reservation services, or one transactional booking service on a single Azure SQL database. Which do you pick, and what evidence would make you change your mind?

### Transactional outbox, inbox and idempotency

- **Q211.** An e-commerce order service commits the order to Azure SQL Database and then publishes "OrderPlaced"; after a pod restart storm, 1,800 orders have no fulfilment and 300 events describe orders that rolled back. What is the root cause, and how does a transactional outbox fix both halves of the problem?
- **Q212.** A media-streaming firm's outbox relay polls a 90-million-row outbox table every 200 ms; polling alone holds database CPU at 70%, and publish lag reaches 4 minutes at evening peak. How do you redesign the relay, the table's indexing and its clean-up lifecycle?
- **Q213.** A retail team moves its outbox to Azure Cosmos DB and publishes from the change feed, but "OrderCancelled" never fires for deleted documents and warehouses keep picking cancelled orders. What is the hidden gap in the default change feed mode, and which designs close it?
- **Q214.** A telecom's SIM-provisioning service runs three outbox relay replicas for availability; subscribers receive activation texts three times, and events for the same subscriber are published out of order. How do you make the relay highly available while keeping a single writer per subscriber stream?
- **Q215.** A bank's mobile payments API times out after the debit has committed; the app retries and 600 customers are charged twice in one Friday evening. Design the idempotency-key contract: who generates the key, what it is stored with, how long it lives, and what the second call returns.
- **Q216.** A multi-tenant SaaS platform keeps idempotency keys and cached responses in a shared Azure Managed Redis instance; a penetration tester replays a captured key with another tenant's token and receives the first tenant's invoice. What did the design miss, and how do you fix key scoping, request fingerprinting and durability?
- **Q217.** A supermarket loyalty programme's points consumer de-duplicates events with an in-memory set of processed IDs; after each scale-out from 4 to 20 instances, members are credited two or three times, costing about £40,000 a month. How do you design an inbox table that commits with the points change, and how long do you keep it?
- **Q218.** A public-sector benefits platform's payment events carry each citizen's national identifier and bank details through the outbox to four subscribers, and a data protection audit finds full personal data in the outbox table, the broker and three subscriber logs. How do you redesign the event contract without breaking consumers?

### CQRS and event sourcing

- **Q219.** An online marketplace splits reads from writes with CQRS; sellers edit a price, refresh and see the old price for up to 8 seconds, and support tickets triple. Product insists on "instant". How do you give read-your-own-writes without collapsing the read model back into the write store?
- **Q220.** A hotel group's event-sourced booking system must rebuild its projections after a schema change; replaying 1.2 billion events takes 31 hours while guests see stale availability. How do you redesign rebuilds, with side-by-side read models, snapshots and parallel replay, to fit a 2-hour window?
- **Q221.** A clinic-scheduling SaaS projects appointments into a denormalised search read model for fast slot search, but the projection drops per-clinic access rules, and a receptionist at one clinic can find appointment titles from another. Where must authorisation live in a CQRS design, and how do you fix this one?
- **Q222.** A fintech's event-sourced account aggregate replays 400,000 events for its busiest corporate accounts; command latency climbs from 15 ms to 9 s, Azure Cosmos DB costs spike, and writes to one stream start failing as its logical partition fills. What is wrong with the stream design, and how do you fix it?
- **Q223.** An event-sourced insurance-policy platform must honour GDPR erasure requests within 30 days, but its events are immutable and copied into six projections and a data lake. How do you design crypto-shredding, personal-data separation and projection clean-up so the history stays valid after erasure?
- **Q224.** A gaming studio changed the shape of its "ItemGranted" event three times in a year; a replay to fix an inventory bug crashes on 2023 events and silently miscounts 2024 ones. How do you version events, choosing between upcasters, tolerant readers and copy-and-transform, and how do you test replays before production?
- **Q225.** A greenfield B2B procurement platform with 15 engineers needs a 7-year audit trail and "show me this order as it was on 3 March" queries. Do you choose event sourcing, CRUD with an audit table, or CRUD with change data capture, and what does each cost to build and run?
- **Q226.** A ride-hailing firm's "my trips" screen shows trips vanishing and reappearing during surge, because successive requests land on two read replicas with different lag. The team blames CQRS. Is it a CQRS problem at all, and how do you guarantee monotonic reads for one rider?

### Service decomposition, data ownership, BFF and strangler fig migration

- **Q227.** A retail group split its monolith into 22 microservices that still share one Azure SQL database; a column rename in the customer table broke seven services in production, and releases are coordinated monthly again. How do you untangle data ownership step by step without a nine-month feature freeze?
- **Q228.** An edtech platform's course and enrolment services call each other synchronously 11 times to render one student dashboard; p99 is 2.4 s, and an outage of either takes down both. Were the boundaries wrong? How do you find the right seams, and what do you merge or split?
- **Q229.** A 12-engineer insurance-broker start-up plans 30 microservices on AKS from day one for a product with 2,000 daily users. As the reviewing architect, what do you recommend instead, and which measurable signals would justify splitting a module into its own service later?
- **Q230.** A streaming service runs one BFF for web, smart TV and mobile; a mobile-only release broke TV playback for 40 minutes, and the BFF team now gates six client teams. Do you split into per-client BFFs, adopt GraphQL federation, or something else, and how do you handle the duplicated logic?
- **Q231.** A bank's single-page app keeps OAuth access and refresh tokens in browser local storage; a compromised third-party marketing script exfiltrated tokens from 3,000 sessions. How does a BFF holding tokens server-side behind secure cookies change the threat model, and which new risks, such as CSRF, does it bring?
- **Q232.** A travel app's mobile BFF fans out to nine services per home-screen load; when recommendations slows to 3 s, home-screen p95 hits 3.2 s and BFF instances run out of outbound connections. How do you redesign aggregation with deadlines, parallel calls and partial responses so one slow dependency degrades gracefully?
- **Q233.** A manufacturer is strangling a 15-year-old .NET Framework ERP; after eight months 40% of traffic reaches new services, but old and new code both write the inventory tables, and nightly stock counts disagree by 2%. How should data ownership move during a strangler fig migration?
- **Q234.** A public-sector licensing agency's strangler facade on APIM Standard v2 routes renewals to the new service, but a penetration test finds the legacy renewals endpoint still answers directly on its old hostname, without the new authorisation checks. What went wrong, and how do you close it for every migrated route?
- **Q235.** An airline's strangler migration has stalled at 70% for a year: the last 30% of the legacy reservations system hides deep coupling, the facade carries 60 routing rules, and running both estates costs £180,000 a month. How do you decide whether to finish, freeze or re-plan, and what does finishing look like?

### Resilience: circuit breaker, bulkhead and retry with jitter

- **Q236.** A sportsbook's bet-placement API calls a third-party odds validator; when it slows to 10 s responses for five minutes, bet p99 rises from 250 ms to 30 s and stays there 20 minutes after it heals. Where does the circuit breaker go, what are its thresholds, and what happens to bets while it is open?
- **Q237.** A logistics company's 200 instances each run their own circuit breaker against a carrier-rates API; when the API recovers, every breaker goes half-open at once and the synchronised probe burst knocks it over again, three times in an hour. How do you fix half-open behaviour across a fleet?
- **Q238.** A hospital-style appointment portal falls back to "allow" when the circuit breaker on its authorisation service opens, so during a 12-minute outage any signed-in user could view any booking. How should fallbacks differ for security-critical dependencies, and what should the portal have done instead?
- **Q239.** A payments gateway's 40-second Azure SQL Database failover turned into a 14-minute outage because the mobile app, APIM, the BFF, the service and the data client each retried three times, multiplying 2,000 RPS into hundreds of thousands of attempts. Where should retries live, and how do retry budgets fix this?
- **Q240.** After a 2-minute regional network blip, 50,000 manufacturing IoT gateways reconnect with a fixed 5-second retry, and ingestion sees a perfectly synchronised spike every 5 seconds for 25 minutes. Why does exponential backoff alone not cure this, and which jitter strategy do you choose and why?
- **Q241.** A SaaS reporting service shares one HTTP client pool and one worker pool between a slow PDF-export dependency and its fast dashboard API; at month-end, exports pile up and dashboards time out for every tenant. How do you apply bulkheads, using pools, queues or separate deployments, and how do you size them?
- **Q242.** On a multi-tenant analytics platform, one tenant's 400-RPS import job starves 2,000 small tenants of shared worker capacity, and the largest customer threatens to leave over missed latency SLAs. Do you bulkhead per tenant, per pricing tier or move to cells, and what does each option cost?
- **Q243.** A bank's .NET services use the standard HTTP resilience handler with default settings, and a non-idempotent core-banking "transfer" endpoint receives duplicate POSTs whenever the per-attempt timeout fires before the response arrives. What is the hidden interaction between timeouts and retries, and how do you configure resilience per operation?
- **Q244.** A telecom's customer-care platform has retries, timeouts, breakers and bulkheads in every service, yet a 2-minute identity-provider blip caused a 45-minute outage; review finds callers timing out before their callees and breakers keyed per host, not per operation. Walk me through auditing and fixing the resilience estate.

### Consensus, leader election, clocks and ordering

- **Q245.** An energy-trading firm's settlement scheduler elects its leader with a blob lease; after a 45-second garbage-collection pause, the old leader wakes and submits a batch of settlement instructions the new leader has already sent. What is missing from the design, and how do fencing tokens fix it?
- **Q246.** A clearing house runs a three-member consensus cluster for its lock service with two members in the primary Azure region and one in the secondary; when the primary region fails, quorum is lost and every service needing a lock stops. How do you place members across zones and regions, and what latency do you accept?
- **Q247.** A gaming company built its own matchmaking leader election from HTTP heartbeats; a network partition produced two leaders for nine minutes and double-assigned 14,000 players to game servers. Do you repair the home-grown protocol or adopt a Raft-based store or managed lock, and why?
- **Q248.** A digital-wallet ledger orders entries by server wall-clock time across six instances in three zones; auditors find 0.02% of statements where a withdrawal appears up to 180 ms before the deposit that funded it. Why can you not trust wall clocks here, and do you use sequence numbers, hybrid logical clocks or a single sequencer?
- **Q249.** A collaborative document-editing SaaS resolves conflicts with last-writer-wins on client timestamps across regions; users with skewed laptop clocks silently overwrite colleagues, losing about 1,500 edits a week. Do you move to vector clocks, CRDTs or a single home region per document, and what are the trade-offs?
- **Q250.** A global e-commerce platform wants every inventory decrement strongly consistent across three regions for a 5,000-unit flash sale, and product also wants 50 ms writes worldwide. Explain why consensus makes that impossible as stated, then design the alternative: regional allocation, escrow or a single home region.

## What comes next

- **Index Part 2** lists Modules 6–10 (Q251–Q500): messaging, GenAI and RAG, AI agents, .NET runtime internals and high-throughput .NET services.
- **Index Parts 3 and 4** complete the remaining 500 titles.
- **Full answers** then follow in batches of 15, starting with Q1–Q15, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
