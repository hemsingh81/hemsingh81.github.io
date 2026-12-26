---
title: AKS and kubectl cheat sheet
track: Kubernetes and AKS
date: 2026-12-02
summary: One page to keep open on call and in design reviews, with kubectl by task, az aks commands, a pod status decoder, probe and resource rules, the termination sequence, CNI, ingress and autoscaler choosers, Pod Security levels, an AKS vs Container Apps matrix and rules of thumb.
---

You type `kubectl`, and the cursor blinks. You know exactly what you want to find out. Only the next word is missing. After one look at this page, you have the command, the meaning of a pod status, or the choice that fits. The reasons behind each line are in the chapters.

## Learning objectives

After reading this page, you'll be able to:

- Find the right `kubectl` or `az aks` command for a job.
- Read a pod status and find the likely cause.
- Choose probe, resource, network and scaling settings.
- Decide whether a workload belongs on AKS.

## In short

This is the page CloudCart's on-call engineers keep open in a second browser tab. It doesn't teach. The chapters do the teaching. This page helps you **decide and find the fault**:

- which command answers your question;
- what a pod status really means;
- which probe (health check) checks what;
- which CNI (network plug-in), which ingress (way in for traffic) and which autoscaler to use;
- whether the workload belongs on AKS at all.

Every section links to the chapter that explains why.

Four things on this page solve most incidents and arguments:

1. **The five-command debug routine.** `get`, `describe`, `logs --previous`, `events`, then `debug`. For most pod problems, you find the cause by the third command.
2. **The pod status decoder.** `CrashLoopBackOff`, `OOMKilled` with exit code 137, `ImagePullBackOff`, `Pending` and `Evicted` each have a short list of usual causes.
3. **The termination sequence.** A rollout (new release) can drop connections even when every readiness probe passes. This shows why, and the few lines of YAML that fix it.
4. **The rules of thumb.** Thirty-five sentences that CloudCart's platform reviews now repeat to each other.

Versions and products change fast. At the time of writing:

- Kubernetes 1.38 is the latest release (16 December 2026), and 1.37 is the latest on AKS;
- AKS supports 1.35 to 1.37 (1.34 on LTS, long-term support, only);
- the managed NGINX in the AKS app routing add-on stopped getting patches on 2026-11-30;
- kubenet retires on 2028-03-31.

The options of `az aks` also change between CLI versions. Treat every command here as a starting point. Check the current docs before you run it in production.

## How to use this page

Start with your question in the first column. Then follow the link to that section.

| You're asking | Go to |
|---|---|
| "Which version, tier and date do I need to know?" | [Versions, tiers and dates](#k8s-cheatsheet/h-versions-tiers-and-dates) |
| "What's the command for…?" | [kubectl by task](#k8s-cheatsheet/h-kubectl-by-task) |
| "My pod is broken. Where do I start?" | [Debug a pod: the five-command routine](#k8s-cheatsheet/h-debug-a-pod-the-five-command-routine) |
| "How do I create, upgrade or extend the cluster?" | [az aks commands](#k8s-cheatsheet/h-az-aks-commands) |
| "What does this status or exit code mean?" | [Pod status decoder](#k8s-cheatsheet/h-pod-status-decoder) |
| "What should my probes check?" | [Probe rules](#k8s-cheatsheet/h-probe-rules) |
| "Requests, limits, QoS?" | [Resource rules](#k8s-cheatsheet/h-resource-rules) |
| "Why do we get `502`s during rollouts?" | [The termination sequence](#k8s-cheatsheet/h-the-termination-sequence) |
| "Overlay, Cilium or flat?" | [CNI chooser](#k8s-cheatsheet/h-cni-chooser) |
| "NGINX, Gateway API or AGC?" | [Ingress and Gateway chooser](#k8s-cheatsheet/h-ingress-and-gateway-chooser) |
| "HPA, KEDA, VPA, cluster autoscaler or NAP?" | [Autoscaler comparison](#k8s-cheatsheet/h-autoscaler-comparison) |
| "Where do secrets, identities and disks go?" | [Secrets, identity and storage quick picks](#k8s-cheatsheet/h-secrets-identity-and-storage-quick-picks) |
| "Which Pod Security level?" | [Pod Security Admission levels](#k8s-cheatsheet/h-pod-security-admission-levels) |
| "Should this team use AKS or Container Apps?" | [AKS vs ACA quick matrix](#k8s-cheatsheet/h-aks-vs-aca-quick-matrix) |

## Versions, tiers and dates

Look for the two bold dates in the second column. One is a deadline, and the other has already passed.

> [!IMPORTANT]
> These values were true at the time of writing. Check the current docs before you act on them.

| Item | Value at the time of writing | Notes | Chapter |
|---|---|---|---|
| Latest Kubernetes | **1.38** (released 2026-12-16) | On AKS 1.37 is the latest; 1.38 is planned for February 2027 | [Ch 2](#k8s-control-plane) |
| AKS supported versions | **1.35 to 1.37** | Portal and CLI pick N-1 (one behind the latest) by default. 1.34 left standard support in November 2026 (LTS on Premium only) | [Ch 2](#k8s-control-plane) |
| AKS tiers | **Free**, **Standard**, **Premium** | Free has no SLA (promised uptime) and suits about 10 nodes or fewer. Standard adds the uptime SLA. Premium adds long-term support | [Ch 2](#k8s-control-plane) |
| Long-term support (LTS) | Any supported version, you choose to join | Needs the Premium tier. One year of community support plus one year of LTS | [Ch 2](#k8s-control-plane) |
| AKS Automatic | GA (fully released) 2025-09-16 | Standard tier; Azure Linux, CNI Overlay with Cilium, NAP. Gateway API by default from 1.36 | [Ch 2](#k8s-control-plane), [Ch 11](#k8s-aks-vs-aca) |
| Node OS | **Azure Linux 3.0** for Azure Linux pools; Ubuntu 24.04 is the Linux default listed on 1.37 | Azure Linux 2.0 images are removed from 2026-10-31, so 2.0 pools can't add nodes | [Ch 1](#k8s-containers) |
| containerd | 2.x on 1.36 and later | Ubuntu 22.04 on 1.34 and 1.35 still uses 1.7 | [Ch 1](#k8s-containers) |
| Native sidecars | Stable since 1.33 | Init container with `restartPolicy: Always` | [Ch 3](#k8s-pod-lifecycle) |
| In-place pod resize | GA since 1.35 | Change CPU and memory without a restart, within the rules of `resizePolicy` | [Ch 3](#k8s-pod-lifecycle), [Ch 9](#k8s-autoscaling) |
| kubenet | **Retires 2028-03-31** | Move to Azure CNI Overlay | [Ch 4](#k8s-networking) |
| Azure NPM on Linux | Retires 2028-09-30 | Move network policy to Cilium | [Ch 4](#k8s-networking) |
| Managed NGINX (app routing) | **Patches ended 2026-11-30** | The open-source ingress-nginx had no releases or CVE (security) fixes after March 2026 | [Ch 5](#k8s-ingress-gateway) |
| App routing Gateway API on Istio | GA in AKS release v20260428 | With managed Gateway API CRDs (extra resource types) | [Ch 5](#k8s-ingress-gateway) |
| Gateway API | v1.5 (latest patch v1.5.1) | ListenerSet, TLSRoute, CORS filter and client certificate validation are now Standard | [Ch 5](#k8s-ingress-gateway) |
| AGC WAF | GA November 2025 | DRS 2.1 only | [Ch 5](#k8s-ingress-gateway) |
| KEDA add-on | 2.20.2 on 1.37 | Pod identity support was removed in KEDA 2.15 | [Ch 9](#k8s-autoscaling) |
| VPA add-on | 1.7.1 on 1.37 | | [Ch 9](#k8s-autoscaling) |
| NAP | GA 2025-07-17 | Karpenter-based; no Windows pools or IPv6 | [Ch 9](#k8s-autoscaling) |
| Workload Identity | GA since April 2023 | Pod-managed identity is deprecated | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| Flux v2 extension | GA (`microsoft.flux`) | Argo CD extension: GA date not confirmed, check the current docs | [Ch 10](#k8s-gitops) |

AKS releases new minor versions often, so upgrades feel like they never stop. Each version gets about one year of community support on AKS. Upgrade your cluster at least two or three times a year, or it falls out of support. For example, a cluster on 1.35 must move on before the end of March 2027:

```mermaid
timeline
  title AKS version lifecycle, from the supported versions table
  Nov 2025 : 1.34 GA on AKS
  Mar 2026 : 1.35 GA on AKS
  Jun 2026 : 1.36 GA on AKS
  Oct 2026 : 1.37 GA on AKS
  Nov 2026 : 1.34 end of life : 1.38 preview
  Feb 2027 : 1.38 GA planned
  Mar 2027 : 1.35 end of life
  Jun 2027 : 1.36 end of life
```

## kubectl by task

Every command here uses CloudCart's names. Replace them with your own.

- Cluster: `aks-cloudcart-prod-uks`.
- Namespaces: `basket`, `catalog`, `checkout`, `loyalty` and `platform`.
- Deployments: `basket-api`, `catalog-api`, `checkout-api` and `order-worker`.

The commands, grouped by the question you're asking:

```mermaid
mindmap
  root((kubectl by task))
    Where am I
      config get-contexts
      auth whoami
      get nodes
    What is wrong
      describe
      logs previous
      events
      top
    Look inside
      exec
      debug
      port-forward
    Change safely
      rollout status
      rollout undo
      cordon and drain
    Who may do what
      auth can-i
      get rolebindings
```

### Orientation and context

```bash
# Which cluster and namespace am I pointed at? Check before every risky command.
kubectl config get-contexts
kubectl config use-context aks-cloudcart-prod-uks
kubectl config set-context --current --namespace=basket

# Who does the API server think I am? (Entra user or group, via kubelogin)
kubectl auth whoami

# Nodes with their pool and zone, the two labels that explain most scheduling surprises
kubectl get nodes -o wide -L kubernetes.azure.com/agentpool,topology.kubernetes.io/zone

# Everything that isn't Running, across the cluster
kubectl get pods -A --field-selector=status.phase!=Running

# What does this field mean? Built-in docs for any API field
kubectl explain deployment.spec.strategy.rollingUpdate
kubectl api-resources --namespaced=true
```

> **Watch out!** Most "I deleted the wrong thing" stories start with the wrong context (the cluster your commands go to). CloudCart's terminal prompt shows the current context and namespace in red for production. A plugin or a shell prompt that does this costs nothing.

### Debug a pod: the five-command routine

When a pod behaves badly, run these five in order. Stop as soon as you know the answer.

```bash
# 1. Status, restarts, node and IP
kubectl get pod -n basket -l app=basket-api -o wide

# 2. The pod's own story: conditions, last state, exit code, events at the bottom
kubectl describe pod -n basket basket-api-7d9f8c6b5-x2kqp

# 3. What the container said before it died (not the new one that just started)
kubectl logs -n basket basket-api-7d9f8c6b5-x2kqp --previous

# 4. What the cluster said about it: scheduling, pulls, probes, kills
kubectl events -n basket --for pod/basket-api-7d9f8c6b5-x2kqp --types=Warning

# 5. Look inside with an ephemeral debug container (works with chiselled images)
kubectl debug -it -n basket basket-api-7d9f8c6b5-x2kqp \
  --image=crcloudcart.azurecr.io/tools/netshoot:stable \
  --target=basket-api --profile=restricted
```

The same routine as a decision tree:

```mermaid
flowchart TD
  a{"Pod status?"}
  b["Pending<br/>describe, read FailedScheduling"]
  c["ContainerCreating or ImagePullBackOff<br/>events, check image, pull secret, CNI"]
  d["CrashLoopBackOff<br/>logs --previous and exit code"]
  e{"Exit code 137?"}
  f["Reason OOMKilled<br/>raise memory or fix the leak"]
  g["Killed after grace period<br/>or by a failing liveness probe"]
  h["Running but 0/1 Ready<br/>readiness probe target"]
  i["App error<br/>logs, config, dependencies"]
  a -->|"Pending"| b
  a -->|"Waiting"| c
  a -->|"Restarting"| d
  d --> e
  e -->|"yes"| f
  e -->|"yes, not OOM"| g
  e -->|"no"| i
  a -->|"Running"| h
```

### Logs

```bash
kubectl logs -n basket deploy/basket-api --since=15m            # one pod of the deployment
kubectl logs -n basket -l app=basket-api --prefix --max-log-requests=10 --since=5m   # all pods, labelled
kubectl logs -n basket basket-api-7d9f8c6b5-x2kqp -c basket-api --previous --timestamps
kubectl logs -n basket basket-api-7d9f8c6b5-x2kqp --all-containers -f
```

`kubectl logs` reads only what the kubelet (the node's agent) still keeps: the current container and the one before it. Older logs are in your log system, not in the cluster. The [Observability and SRE track](#sre-story) covers sending and searching logs.

### Events

```bash
kubectl events -n basket --types=Warning                         # recent warnings in a namespace
kubectl events -A --types=Warning --watch                        # live, cluster-wide
kubectl get events -n basket --sort-by=.lastTimestamp            # the older form, still useful
kubectl events -n basket --for deployment/basket-api             # one object's story
```

> **Watch out!** By default, events are kept for about an hour. If you're looking into last night's incident, `kubectl events` will be empty. Send events to Log Analytics or your log store before you need them.

### exec, debug and port-forward

```bash
# Run a command in the container (needs a shell or the binary in the image)
kubectl exec -it -n catalog deploy/catalog-api -- /bin/sh

# Chiselled images have no shell: attach a debug container that shares the target's process namespace
kubectl debug -it -n catalog catalog-api-5c7b9d8f4-q8wzn \
  --image=crcloudcart.azurecr.io/tools/netshoot:stable --target=catalog-api --profile=restricted

# Debug a node: a privileged pod with the host file system at /host (platform team only)
kubectl debug node/aks-apps-12345678-vmss000003 -it \
  --image=crcloudcart.azurecr.io/tools/netshoot:stable --profile=sysadmin

# Reach a service from your laptop without exposing it
kubectl port-forward -n basket svc/basket-api 8080:80
```

`--profile=restricted` makes the debug container follow the `restricted` Pod Security level. So strict namespaces accept it. Debugging a node needs `sysadmin`. Use RBAC (permission rules) to allow it only for the platform team.

### Rollouts

```bash
kubectl rollout status  -n basket deploy/basket-api --timeout=5m   # wait, and fail CI if it stalls
kubectl rollout history -n basket deploy/basket-api
kubectl rollout undo    -n basket deploy/basket-api --to-revision=12
kubectl rollout restart -n basket deploy/basket-api               # new pods, same spec
kubectl rollout pause   -n basket deploy/basket-api
kubectl rollout resume  -n basket deploy/basket-api
kubectl diff -k overlays/prod/basket                               # what would change, before you apply
```

> **Watch out!** On a GitOps cluster, `rollout undo` and `set image` make the cluster differ from Git. Flux puts the Git version back at its next sync. This can undo your emergency fix minutes later. Instead, do one of these, and write down that you did:
> - revert the commit in Git;
> - pause (suspend) the Flux Kustomization while you work.
>
> See [Chapter 10](#k8s-gitops).

### top: what is it using?

```bash
kubectl top node                                                   # node CPU and memory
kubectl top pod -n basket --containers --sort-by=memory            # per container
kubectl get pod -n basket basket-api-7d9f8c6b5-x2kqp \
  -o jsonpath='{.spec.containers[*].resources}'                     # compare with what was requested
```

`kubectl top` shows the memory **working set** (memory in active use). Compare this number with the memory limit. The kubelet uses the same number when it removes pods from a full node. The command needs the metrics server, which AKS installs. It shows only the present. For history, use Managed Prometheus or Container Insights.

### auth can-i: who may do what?

```bash
kubectl auth can-i delete pods -n basket                              # me
kubectl auth can-i --list -n basket                                   # everything I may do here
kubectl auth can-i get secrets -n checkout \
  --as=system:serviceaccount:basket:basket-api                        # a workload's service account
kubectl auth can-i '*' '*' -A --as=someone@example.com                # is this person effectively cluster-admin?
kubectl get clusterrolebindings -o wide | grep cluster-admin          # who holds it by binding
```

`can-i` still works with Azure RBAC for Kubernetes authorisation turned on. The API server asks Azure through its authorisation webhook (a call to another service). Roles given in Azure don't appear as Kubernetes RoleBindings.

So when you audit, check both `kubectl` and `az role assignment list`. In month 7, Sanjay found that every developer had cluster-admin (full access). One `can-i --list` proved it ([Chapter 8](#k8s-security)).

### Nodes: cordon, drain and taints

```bash
kubectl cordon aks-apps-12345678-vmss000003                         # no new pods here
kubectl drain  aks-apps-12345678-vmss000003 \
  --ignore-daemonsets --delete-emptydir-data --timeout=10m          # evict, respecting PDBs
kubectl uncordon aks-apps-12345678-vmss000003
kubectl get pdb -A                                                   # what will block a drain
kubectl describe node aks-apps-12345678-vmss000003 | grep -A5 Taints
```

A drain (emptying a node) that hangs is almost always caused by a PodDisruptionBudget with `ALLOWED DISRUPTIONS` at 0. For example:

- a deployment with one copy and `minAvailable: 1`;
- a StatefulSet whose other copies aren't ready.

The PDB is doing its job. Fix the number of copies, not the PDB.

### Output tricks

```bash
kubectl get pods -n basket -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,RESTARTS:.status.containerStatuses[0].restartCount
kubectl get pod -n basket basket-api-7d9f8c6b5-x2kqp \
  -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}{" "}{.status.containerStatuses[0].lastState.terminated.exitCode}{"\n"}'
kubectl get pods -n basket -w                                        # watch changes live
kubectl get deploy -n basket basket-api -o yaml | kubectl neat       # plugin: strip managed fields
```

## az aks commands

Option names change between Azure CLI versions, and some below are new. Treat each block as the outline of the command. Check `az aks <command> --help` on your CLI before you run it.

### Create CloudCart's baseline cluster

This is `aks-cloudcart-prod-uks` as it looks in month 10:

- Standard tier, Overlay with Cilium;
- Entra ID with Azure RBAC and no local accounts;
- Workload Identity, and Key Vault CSI with rotation (regular key change);
- KEDA and Azure Linux;
- a tainted `system` pool (closed to normal pods) across three zones;
- outgoing traffic through the hub firewall.

```bash
az aks create \
  --resource-group rg-cloudcart-prod-uks \
  --name aks-cloudcart-prod-uks \
  --location uksouth \
  --tier standard \
  --kubernetes-version "$TARGET_VERSION" \
  --network-plugin azure \
  --network-plugin-mode overlay \
  --network-dataplane cilium \
  --pod-cidr 10.244.0.0/16 \
  --vnet-subnet-id "$NODE_SUBNET_ID" \
  --outbound-type userDefinedRouting \
  --enable-aad --enable-azure-rbac --disable-local-accounts \
  --aad-admin-group-object-ids "$PLATFORM_ADMINS_GROUP_ID" \
  --enable-oidc-issuer --enable-workload-identity \
  --enable-addons azure-keyvault-secrets-provider \
  --enable-secret-rotation \
  --enable-keda \
  --os-sku AzureLinux \
  --nodepool-name system \
  --node-vm-size Standard_D4ds_v5 \
  --node-count 3 \
  --zones 1 2 3 \
  --nodepool-taints CriticalAddonsOnly=true:NoSchedule \
  --auto-upgrade-channel patch \
  --node-os-upgrade-channel NodeImage \
  --attach-acr crcloudcart \
  --assign-identity "$CONTROL_PLANE_IDENTITY_ID"
```

> 🔗 **Deep dive:** The route table and firewall rules behind `--outbound-type userDefinedRouting` are in [Azure Infrastructure Ch 3 · Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop). You can build the same cluster in Bicep and Terraform, with a pipeline that deploys it. It follows the patterns in [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

### Node pools

```bash
# User pool for the money path, spread across zones, autoscaled
az aks nodepool add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name apps --mode User --os-sku AzureLinux --node-vm-size Standard_D8ds_v5 \
  --zones 1 2 3 --enable-cluster-autoscaler --min-count 3 --max-count 30 \
  --max-surge 33% --labels workload=apps

# Tainted spot pool so batch jobs can never land next to system pods again (month 1)
az aks nodepool add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name batch --mode User --os-sku AzureLinux --node-vm-size Standard_E8s_v5 \
  --priority Spot --eviction-policy Delete --spot-max-price -1 \
  --node-taints workload=batch:NoSchedule --labels workload=batch \
  --enable-cluster-autoscaler --min-count 0 --max-count 20

# Change autoscaler bounds (a higher floor before a sale), list pools
az aks nodepool update -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name apps --update-cluster-autoscaler --min-count 6 --max-count 30
az aks nodepool list -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks -o table
```

### Upgrades

```bash
# What can I upgrade to?
az aks get-upgrades -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks -o table

# Control plane first, then one pool at a time
az aks upgrade -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --kubernetes-version "$TARGET_VERSION" --control-plane-only
az aks nodepool upgrade -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name apps --kubernetes-version "$TARGET_VERSION" --max-surge 33%

# Node image only (OS patches, no Kubernetes version change)
az aks nodepool upgrade -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name apps --node-image-only

# Planned maintenance windows, 02:00 to 06:00 UK time: Kubernetes on Tuesdays, node OS on Saturdays
az aks maintenanceconfiguration add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name aksManagedAutoUpgradeSchedule --schedule-type Weekly --day-of-week Tuesday \
  --interval-weeks 1 --start-time 02:00 --duration 4 --utc-offset +00:00
az aks maintenanceconfiguration add -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --name aksManagedNodeOSUpgradeSchedule --schedule-type Weekly --day-of-week Saturday \
  --interval-weeks 1 --start-time 02:00 --duration 4 --utc-offset +00:00

# Long-term support: Premium tier plus the LTS support plan
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --tier premium --k8s-support-plan AKSLongTermSupport
```

Ritu's upgrade order, every time:

```mermaid
flowchart LR
  a["Read release notes<br/>and deprecated APIs"]
  b["Upgrade staging<br/>run smoke tests"]
  c["Control plane only<br/>in production"]
  d["system pool<br/>max surge 33 percent"]
  e["apps pool<br/>PDBs respected"]
  f["batch and NAP pools"]
  g["Watch errors<br/>for one business day"]
  a --> b --> c --> d --> e --> f --> g
```

### Add-ons and features

```bash
# Gateway API on app routing (Istio) plus managed Gateway API CRDs; GA in AKS release v20260428
# Shape only: check the exact command and flags in the current app routing docs
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --enable-app-routing-istio --enable-gateway-api

# Node Auto Provisioning (Karpenter-based); shape only, check the current docs
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --node-provisioning-mode Auto

# KEDA and VPA add-ons
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --enable-keda
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --enable-vpa

# Key Vault CSI rotation (default poll is 2 minutes)
az aks update -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --enable-secret-rotation --rotation-poll-interval 5m

# Flux v2 as a cluster extension
az k8s-extension create -g rg-cloudcart-prod-uks --cluster-name aks-cloudcart-prod-uks \
  --cluster-type managedClusters --name flux --extension-type microsoft.flux
```

### Access and day-2

```bash
# Credentials: Entra ID sign-in through kubelogin
az aks get-credentials -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks
kubelogin convert-kubeconfig -l azurecli

# Private cluster with no line of sight? Run kubectl through the Azure control plane
az aks command invoke -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --command "kubectl get pods -n basket"

# Can the nodes pull from the registry?
az aks check-acr -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks --acr crcloudcart.azurecr.io

# What is this cluster, really?
az aks show -g rg-cloudcart-prod-uks -n aks-cloudcart-prod-uks \
  --query "{tier:sku.tier, version:currentKubernetesVersion, plugin:networkProfile.networkPlugin, mode:networkProfile.networkPluginMode, dataplane:networkProfile.networkDataplane}" -o table
```

## Pod status decoder

"It says `Running`," says Amit. "So why does nobody get an answer?"

"Look one column to the left," says Kiran. "`0/1`. It's running, but it isn't ready for guests."

A pod has a **phase** (Pending, Running, Succeeded, Failed, Unknown). Each container in it has a **state** (Waiting, Running, Terminated) with a **reason**. The STATUS column in `kubectl get pods` shows whichever tells you the most. So it mixes phases (`Pending`) with reasons (`CrashLoopBackOff`).

The pod's phases:

```mermaid
stateDiagram-v2
  [*] --> Pending: accepted by the API server
  Pending --> Running: scheduled, images pulled, a container started
  Pending --> Failed: cannot start, for example an image that never pulls
  Running --> Succeeded: all containers exited 0, restart policy Never or OnFailure
  Running --> Failed: a container exited non-zero and will not restart
  Running --> Unknown: node stopped reporting
  Unknown --> Running: node returns
  Succeeded --> [*]
  Failed --> [*]
```

A container's state inside a running pod. `CrashLoopBackOff` happens here:

```mermaid
stateDiagram-v2
  [*] --> Waiting: ContainerCreating or PullingImage
  Waiting --> Running: process started
  Running --> Terminated: process exited or was killed
  Terminated --> Waiting: restart policy says try again
  Waiting --> Waiting: CrashLoopBackOff, delay doubles up to five minutes
  Terminated --> [*]: restart policy Never
```

| Status | What it means | First command | Usual causes | Fix | Chapter |
|---|---|---|---|---|---|
| **Pending** | Accepted, but not yet running on a node | `describe pod`, read the `FailedScheduling` event | Not enough free CPU or memory for the request; taints; affinity; zonal volume; no IPs left; pool at max size | See [Pending reasons](#k8s-cheatsheet/h-pending-reasons) | [Ch 2](#k8s-control-plane), [Ch 4](#k8s-networking) |
| **ContainerCreating** (stuck) | A node was chosen. The kubelet is setting up the sandbox, volumes or network | `events --for pod/…` | CNI can't give an IP; volume attach or mount failing; Key Vault CSI mount failing; slow image download | Read the event. For CSI, check the identity and the `SecretProviderClass` | [Ch 4](#k8s-networking), [Ch 6](#k8s-secrets-config) |
| **ErrImagePull**, then **ImagePullBackOff** | The image can't be downloaded. The kubelet waits longer between tries | `describe pod` | Wrong tag or digest; registry not attached; private endpoint DNS; public registry limits your requests | `az aks check-acr`; pin by digest (exact image ID); copy public images into `crcloudcart` | [Ch 1](#k8s-containers) |
| **CreateContainerConfigError** | The container settings point to something missing | `describe pod` | Missing ConfigMap, Secret or key | Create the object, or mark the reference `optional` | [Ch 6](#k8s-secrets-config) |
| **CrashLoopBackOff** | The container keeps stopping. The wait before restart doubles, up to five minutes | `logs --previous`, exit code | App fails at start; bad config; a needed service is down; liveness probe kills an app that is healthy but slow | Read the previous logs; add a startup probe; never check other services in liveness | [Ch 3](#k8s-pod-lifecycle) |
| **OOMKilled** | The container reached its memory limit and the kernel killed it; exit code **137** | `describe pod` → Last State | Limit too low for the real peak; memory leak; runtime heap not sized for the limit | Raise the limit to the measured peak plus spare room; fix the leak; check runtime heap settings | [Ch 3](#k8s-pod-lifecycle) |
| **Error** | The container exited with a non-zero code | `logs --previous` | An error the code did not handle; missing environment variable; image for the wrong processor type | Fix the app or config | [Ch 3](#k8s-pod-lifecycle) |
| **Completed** | Exited 0 (no error) | — | Normal for Jobs; wrong for a Deployment, where the process shouldn't stop | Make the main process keep running, or use a Job | [Ch 3](#k8s-pod-lifecycle) |
| **Running, 0/1 Ready** | Running, but the readiness probe fails, so it gets no traffic | `describe pod` → probe events | Readiness checks something that is down; wrong port or path; start-up takes longer than the probe allows | Fix the probe target; add a startup probe | [Ch 3](#k8s-pod-lifecycle) |
| **Terminating** (stuck) | Delete was requested. It is waiting for the grace period or finalisers (clean-up steps) | `get pod -o yaml`, look at `finalizers` | Process ignores SIGTERM (stop signal) until killed; a finaliser whose controller is gone; node can't be reached | Handle SIGTERM; fix or remove the finaliser on purpose; don't force-delete StatefulSet pods without care | [Ch 3](#k8s-pod-lifecycle), [Ch 7](#k8s-stateful-storage) |
| **Evicted** | The kubelet removed the pod because the node was running short, or a more important pod took its place (preemption) | `describe pod` → message | Node short of memory, disk or process IDs; BestEffort or over-request pods go first; preemption by a higher priority | Set requests; size temporary storage; separate pools; priority classes for system-critical work | [Ch 2](#k8s-control-plane), [Ch 3](#k8s-pod-lifecycle) |
| **Init:CrashLoopBackOff** or **Init:0/1** | An init container (set-up step) fails or hasn't finished | `logs -c <init-container> --previous` | Migration or wait-for script failing | Fix the init step; use readiness checks instead of wait loops | [Ch 3](#k8s-pod-lifecycle) |
| **Unknown** or **NodeLost** | The node stopped reporting | `get nodes`, `describe node` | Node failure, network split, kubelet down | Pods are replaced after the eviction timeout; check node health and zone | [Ch 2](#k8s-control-plane) |

### Exit codes

Codes above 128 mean "killed by a signal". Subtract 128 to get the signal number. For example, 137 - 128 = 9, and signal 9 is SIGKILL.

| Exit code | Meaning | What to check |
|---|---|---|
| **0** | Clean exit | Expected for Jobs. A bug for services that should keep running |
| **1** | General application error | Logs from the previous container |
| **126** | Command found but can't be run | Permissions on the entrypoint (start command); non-root user can't run it |
| **127** | Command not found | Wrong entrypoint, or a shell-style command in a chiselled image that has no shell |
| **134** | 128 + 6, SIGABRT | The runtime stopped itself; native crash |
| **137** | 128 + 9, SIGKILL | `reason: OOMKilled` means the memory limit. Otherwise it was killed after the grace period ended, or after liveness failures |
| **139** | 128 + 11, SIGSEGV | Native crash, often from a library built for a different base image |
| **143** | 128 + 15, SIGTERM | The process stopped on the stop signal. Normal during shutdown |

> **Aha!** Exit code 137 can mean two very different things.
> - `lastState.terminated.reason` is `OOMKilled`: the kernel killed the process for using too much memory.
> - The reason is `Error` with 137: the kubelet killed it with SIGKILL. Usually it ignored SIGTERM for the whole grace period.
>
> Amit's midnight incident in [Chapter 3](#k8s-pod-lifecycle) was the first kind. The 15 seconds of dropped connections during rollouts were linked to the second.

### Pending reasons

Read the `FailedScheduling` event in `kubectl describe pod`. It tells you, for each node, why the scheduler said no. For example, a node has 4 cores, and 3.9 of them are requested. It says no to a pod that asks for half a core, even if all its other pods are asleep.

| Event message contains | Meaning | Fix |
|---|---|---|
| `Insufficient cpu` or `Insufficient memory` | No node has enough capacity that is **not already requested**. Actual use doesn't matter | Lower requests that are too high; let the cluster autoscaler or NAP add nodes; check the pool's `max-count` |
| `untolerated taint` | The node has a taint (a "keep out" mark) that the pod does not accept, such as `CriticalAddonsOnly` on the `system` pool | Usual fix: send the pod to a user pool. If it belongs on that node, add the toleration |
| `didn't match Pod's node affinity/selector` | No node has matching labels | Check `nodeSelector` and affinity against `kubectl get nodes --show-labels` |
| `Too many pods` | The node has reached its maximum number of pods | Use more nodes, or a pool with a higher max-pods value; check your CNI's defaults |
| `volume node affinity conflict` | The pod's disk (PersistentVolume) is in one zone, and no available node is in that zone | Zone-redundant storage, or a node in that zone; see [Chapter 7](#k8s-stateful-storage) |
| `unbound immediate PersistentVolumeClaims` | The disk request (PVC) has no volume | Check the StorageClass name and the CSI driver; use `WaitForFirstConsumer` binding |
| `didn't match pod topology spread constraints` | The spreading rules can't be met with the current nodes | Add nodes in the missing zone, or relax `whenUnsatisfiable` |
| No event, and the autoscaler logs a failed scale-up | Adding nodes failed: quota, VM size capacity, or a subnet with no IPs left | Check vCPU quota and whether the VM size is available. With flat Azure CNI, check the subnet ([Chapter 4](#k8s-networking)) |

A pod that never appears at all is a different problem. Check the ReplicaSet's events for `FailedCreate`. This usually means a ResourceQuota, a LimitRange or an admission policy rejected it.

### Evictions and preemption

`Evicted` and "my pod disappeared" come from two different causes. Find out which one before you change anything.

| | Node-pressure eviction | Preemption |
|---|---|---|
| **Who does it** | The kubelet on that node | The scheduler |
| **Why** | The node is running short of memory, disk (node or image file system) or process IDs | A more important pod has no place to run, so less important pods make room |
| **Who goes first** | Pods using the most above their requests: BestEffort first, then Burstable over their request; Guaranteed last | The lowest `PriorityClass` that frees enough room |
| **What you see** | `Evicted` with a message such as "The node was low on resource: memory" | The pod is deleted; an event names the pod that took its place |
| **The fix** | Correct requests; temporary storage requests and limits for pods that write logs or temp files; keep heavy work on its own pool | Use priority classes on purpose: system-critical, then money path, then batch. Batch never ranks above checkout |

CloudCart's month 1 incident was the first kind:

1. A batch job's 40 pods requested almost all of the nodes' memory.
2. The nodes ran short of memory.
3. The kubelet evicted both CoreDNS (cluster DNS) pods first. They were using more than their small request, and shared the only pool.

A tainted `system` pool and requests on every container made it impossible to happen again ([Chapter 2](#k8s-control-plane)).

## When a node shows NotReady

A node is NotReady when the control plane stops getting healthy reports from its kubelet (the agent on the node). It can mean a sick agent, a full resource, a broken network path or a failed VM. After a short wait the node is tainted (marked as unfit). Pods are then evicted, by default about 300 seconds later. StatefulSet pods can stay stuck until the old node is confirmed gone, to avoid two copies writing data.

Use this order in the first 15 minutes:

1. Count the affected nodes. One suggests the node itself. Many suggest the network, the API server path or your latest change.
2. Read the conditions and events, before anything is deleted.
3. Cordon the node, so nothing new lands there.
4. Check that other nodes have room for the pods.
5. Drain it, or let AKS repair or reimage it.

These commands cover the first look:

```bash
kubectl get nodes -o wide
kubectl describe node <node>
kubectl get events -A --field-selector involvedObject.kind=Node
kubectl get pods -A -o wide --field-selector spec.nodeName=<node>
kubectl cordon <node>
```

In the description, look for memory, disk or process ID pressure, and for the time of the last heartbeat. A common cause is a pod with no memory limit that uses up the node. Then even the container runtime can be killed.

Don't delete stuck stateful pods by force until you're sure the node has stopped. Afterwards, set memory requests and limits, keep spare room for one lost node, and alert on NotReady.

## Probe rules

A **probe** is a health check. There are three probes, and each asks a different question. Mixing them up caused CloudCart's month 2 storm of `CrashLoopBackOff` restarts.

| Probe | The question it answers | On failure | Check | Never check |
|---|---|---|---|---|
| **Startup** | "Have I finished starting?" | The other probes wait until it passes. If it never passes, the container restarts | The process is up and has finished warming up | Anything slow that you don't need for start-up |
| **Liveness** | "Am I stuck with no way out?" | **Restarts the container** | The process can answer at all: a light endpoint inside the process | Databases, queues, other services, anything outside the pod |
| **Readiness** | "Should I get traffic right now?" | **Removes the pod from the Service's list**; no restart | What this pod needs to serve requests, plus a "shutting down" flag | Services whose outage would remove every pod at once, unless you want that |

What happens when each probe fails:

```mermaid
flowchart LR
  s["Startup probe fails<br/>past its threshold"]
  l["Liveness probe fails<br/>3 times in a row"]
  r["Readiness probe fails"]
  k["kubelet kills and<br/>restarts the container"]
  e["Pod removed from<br/>EndpointSlices, no restart"]
  c["Repeated restarts<br/>become CrashLoopBackOff"]
  s --> k
  l --> k
  k --> c
  r --> e
```

Know these defaults. Most outages happen because nobody changes them:

| Field | Default | CloudCart standard for .NET APIs |
|---|---|---|
| `initialDelaySeconds` | 0 | Keep 0; use a startup probe instead |
| `periodSeconds` | 10 | 10 for liveness, 5 for readiness |
| `timeoutSeconds` | 1 | 2; one second is too short on a busy node |
| `failureThreshold` | 3 | 3 for liveness and readiness. For startup, `failureThreshold × periodSeconds` = the longest start you'll accept |
| `successThreshold` | 1 | 1 (must be 1 for liveness and startup) |

```yaml
# Probes for basket-api, CloudCart standard
startupProbe:
  httpGet: { path: /healthz/startup, port: 8080 }
  periodSeconds: 5
  failureThreshold: 24          # up to 2 minutes to start, then restart
livenessProbe:
  httpGet: { path: /healthz/live, port: 8080 }   # in-process only: no database, no Redis
  periodSeconds: 10
  timeoutSeconds: 2
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /healthz/ready, port: 8080 }  # can serve now; flips to failing on SIGTERM
  periodSeconds: 5
  timeoutSeconds: 2
  failureThreshold: 3
```

> 🔗 **Deep dive:** Liveness and readiness in ASP.NET Core health checks are in [Services Ch 4 · Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness). A readiness pattern that doesn't take every copy down at once is in [System Design Ch 2 · Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

## Resource rules

**Requests** are what the scheduler sets aside for a container. **Limits** are the maximum that the kernel allows. They do completely different jobs.

| | CPU | Memory |
|---|---|---|
| **Request** | Used to choose a node. Also sets the container's share of CPU when the node is busy | Used to choose a node. Also decides who is removed first when the node runs short of memory |
| **Limit** | A time budget (CFS quota). When the container uses it all, it is **slowed** (throttled) until the next period | A hard maximum. Go over it and the kernel **kills** the process (`OOMKilled`, 137) |
| **Too low** | Slow under load; the slowing shows up in p99 latency | Restarts, often at the worst moment |
| **Too high** | Wasted nodes; pods stay `Pending` while CPU sits idle | Wasted nodes; fewer pods per node |

"So over the CPU limit I'm slow, and over the memory limit I'm out?" asks Amit.

"That's the whole table," says Kiran.

The QoS class (quality of service) comes from requests and limits. It decides which pods are removed first when a node runs short:

```mermaid
flowchart TD
  a{"Every container has CPU and<br/>memory requests and limits?"}
  b{"Requests equal limits<br/>for both, in every container?"}
  c{"Any container has<br/>any request or limit?"}
  g["Guaranteed<br/>evicted last"]
  bu["Burstable<br/>evicted by usage above request"]
  be["BestEffort<br/>evicted first"]
  a -->|"yes"| b
  a -->|"no"| c
  b -->|"yes"| g
  b -->|"no"| bu
  c -->|"yes"| bu
  c -->|"no"| be
```

CloudCart's resource rules:

1. **Every container sets CPU and memory requests.** A LimitRange in each namespace gives default values. So no pod becomes BestEffort by accident.
2. **Memory limit equals memory request** for the money path (`basket-api`, `checkout-api`). It is better to be predictable than to depend on luck.
3. **No CPU limits on APIs that must answer fast.** The exception is a namespace shared with untrusted or heavy workloads. Requests already give a fair share when the node is busy. Limits slow the app even when the node is idle. Batch and multi-tenant (shared by many users) namespaces keep CPU limits.
4. **Set sizes from measurements, not guesses.** Run the VPA in recommendation mode (suggest only) for a week. Then set requests near the measured p95, and memory limits above the measured peak.
5. **Tell the runtime about the limit.** .NET reads the cgroup memory limit and sizes its GC heap (managed memory) from it by default. For Node.js, set `--max-old-space-size` below the container's memory limit. Check what your Node.js version detects by itself.
6. **Use in-place resize (GA since 1.35)** to change CPU or memory on running pods, where the workload supports it. This avoids a restart.
7. **Set a ResourceQuota per namespace.** It caps the total a team can request. Then one team's flash-sale test can't take resources from another team.

```yaml
# Resources for basket-api, CloudCart standard (values illustrative)
resources:
  requests:
    cpu: 500m
    memory: 1Gi
  limits:
    memory: 1Gi          # equals the request: no surprise OOM from overcommit
    # no CPU limit on the money path: avoids CFS throttling at p99
```

## The termination sequence

A pod is deleted during a rollout, a scale-in or a drain. Then two things start **at the same time**:

- the kubelet starts shutting the container down;
- the rest of the cluster starts removing the pod from load balancing.

Nothing makes the second finish before the first. This timing problem (a race) is why CloudCart's rollouts dropped connections for 15 seconds. It happened even though every readiness probe passed.

```mermaid
sequenceDiagram
  autonumber
  participant D as Deployment controller
  participant API as kube-apiserver
  participant K as kubelet
  participant C as basket-api container
  participant ES as EndpointSlice controller
  participant GW as kube-proxy and gateway
  D->>API: Delete old pod, set deletionTimestamp
  par Shutdown on the node
    API->>K: Pod is terminating
    K->>C: Run preStop hook, sleep 10 seconds
    K->>C: Send SIGTERM after preStop
    C->>C: Stop accepting, finish in-flight requests
  and Removal from load balancing
    API->>ES: Pod is terminating
    ES->>API: Mark endpoint not ready
    API->>GW: Watch event, endpoint removed
    GW->>GW: Reprogram rules and upstreams
  end
  Note over C,GW: Without preStop, SIGTERM can arrive before the gateway stops sending, so new requests hit a closed socket
  K->>C: SIGKILL if still running when the grace period ends
```

The fix has three parts, and you need all three:

```yaml
spec:
  terminationGracePeriodSeconds: 45     # must exceed preStop + the app's own drain time
  containers:
    - name: basket-api
      lifecycle:
        preStop:
          sleep:
            seconds: 10                 # built-in sleep action: works in chiselled images with no shell
      # The app must also handle SIGTERM: stop accepting, drain in-flight requests, then exit.
```

| Part | What it does | Rule |
|---|---|---|
| **`preStop` pause** | Keeps the container serving while kube-proxy, the gateway and any external load balancer catch up | 5 to 15 seconds for gateways inside the cluster; longer if an external load balancer checks health on a timer |
| **SIGTERM handling in the app** | Stops taking new work and finishes the work already started | The ASP.NET Core host does this; set its shutdown timeout below the grace period |
| **`terminationGracePeriodSeconds`** | The total time allowed for preStop plus app shutdown | Default 30 seconds; the preStop time counts as part of it |

For example, with a pause of 10 seconds and a grace period of 45, the app has 35 seconds to finish its work.

> **Watch out!** The older fix, `exec: { command: ["sleep", "10"] }`, needs a `sleep` program and usually a shell. Chiselled images have neither. So the hook fails and the timing problem returns. Use the built-in `sleep` action if your cluster version supports it. Check the current docs for its status on your version.

> **Interview tip:** This race is the subject of the hardest question in [Tier 3](#k8s-interview-tier3). The question is about a burst of `502` errors during every rolling deployment, even though readiness probes pass. A strong answer:
> - names both paths that run at the same time;
> - explains why readiness doesn't help (the pod is already stopping);
> - gives all three parts of the fix.

## CNI chooser

The **CNI** (the network plugin) decides where pod IP addresses come from. This one choice decides:

- how many pods you can run;
- whether anything outside the cluster can reach a pod directly;
- how much of your VNet (virtual network) the cluster uses.

"Can't we change it later?" asks Amit.

"We did, in month 3," says Manoj. "It took six weeks. Choose slowly."

```mermaid
flowchart TD
  a{"New cluster or<br/>migrating one?"}
  b{"Must things outside the cluster<br/>reach pod IPs directly?"}
  c{"Windows node pools<br/>needed?"}
  ov["Azure CNI Overlay<br/>with Cilium dataplane"]
  ps["Azure CNI with pod subnet<br/>dynamic IP allocation"]
  ovw["Azure CNI Overlay<br/>check Cilium support for Windows"]
  k["Still on kubenet<br/>retires 2028-03-31"]
  fl["Flat Azure CNI on node subnet<br/>legacy, IP hungry"]
  mig["Plan migration<br/>to Azure CNI Overlay"]
  a -->|"new"| b
  b -->|"no, the usual case"| c
  b -->|"yes"| ps
  c -->|"no"| ov
  c -->|"yes"| ovw
  a -->|"migrating"| k
  a -->|"migrating"| fl
  k --> mig
  fl --> mig
```

| Option | Where pod IPs come from | Good for | Watch out for | Status |
|---|---|---|---|---|
| **kubenet** | A private range per node, with route tables | Nothing new | Route table limits; no future for Azure network policy | **Retires 2028-03-31**; move to Overlay |
| **Azure CNI, flat (node subnet)** | The node's VNet subnet; pod IPs are set aside for each node in advance | Pods that can be reached by VNet IP | Uses up subnet addresses fast: CloudCart's /24 ran out in month 3 | Old choice; don't use for new builds |
| **Azure CNI with pod subnet** (dynamic IP allocation) | A separate VNet subnet for pods, given out as needed | Pods that must be reachable directly from the VNet or your own data centre | Still uses VNet space; plan the pod subnet size | Supported |
| **Azure CNI Overlay** | A separate private range (for example `10.244.0.0/16`), not the VNet | Most clusters: many pods without using up the VNet | Outside systems can't reach pods directly; outgoing traffic shows the node's IP | Recommended default; where kubenet users should move |
| **Azure CNI powered by Cilium** | Overlay or pod subnet, with eBPF (kernel programs) handling packets | Speed, network policy, visibility; replaces kube-proxy | Linux nodes; check the current docs for Windows and feature limits | GA; AKS Automatic's default |
| **Bring your own CNI** | Whatever you install | Teams with deep CNI knowledge and a clear need | You own every upgrade and every incident | Supported, rarely worth it |

Two related choices:

| Choice | CloudCart picked | Why |
|---|---|---|
| **Network policy engine** | Cilium | Comes with the packet layer (dataplane); Azure NPM on Linux retires 2028-09-30 |
| **ACNS** (paid add-on) | Turned on in month 7 | Rules for outgoing traffic by domain name (FQDN, Cilium only), L7 (HTTP level) policy and network monitoring, to fix the pen-test findings |

> 🔗 **Deep dive:** You need to size the VNet and subnets that hold a cluster. See [Azure Infrastructure Ch 3 · CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). The default max-pods value for each CNI changes between releases. Check the current docs before you decide how many nodes you need.

## Ingress and Gateway chooser

Use this to pick the way traffic gets into your cluster.

CloudCart's month 4 problem had two parts:

- the managed NGINX in the AKS app routing add-on stopped getting patches on 2026-11-30;
- the open-source ingress-nginx stopped new releases and CVE fixes after March 2026.

NGINX Ingress is now the old system you move away from. Gateway API is where you move to.

```mermaid
flowchart TD
  a{"Still on NGINX Ingress?"}
  m["Migrate now<br/>no patches since 2026-11-30"]
  b{"Need a managed L7 load balancer<br/>outside the cluster, with WAF?"}
  agc["Application Gateway for Containers<br/>Gateway API, WAF on DRS 2.1"]
  c{"Need mesh features<br/>such as mTLS between services?"}
  ist["Gateway API on app routing<br/>Istio based, managed CRDs"]
  ist2["Gateway API on app routing<br/>start without the mesh"]
  fd["Azure Front Door in front<br/>for global entry and edge WAF"]
  a -->|"yes"| m
  m --> b
  a -->|"no, new build"| b
  b -->|"yes"| agc
  b -->|"no"| c
  c -->|"yes"| ist
  c -->|"not yet"| ist2
  agc -.-> fd
  ist -.-> fd
  ist2 -.-> fd
```

| Option | Where it runs | API | Strengths | Limits | Use it when |
|---|---|---|---|---|---|
| **Managed NGINX (app routing)** | In the cluster | Ingress | Well known; was easy | **Not supported since 2026-11-30** | Only while moving away from it |
| **Self-managed ingress-nginx** | In the cluster | Ingress | — | The open-source project has ended; no releases or CVE fixes after March 2026 | Never for new work |
| **App routing Gateway API on Istio** | In the cluster, managed by AKS | Gateway API, with managed CRDs | Supported replacement; no extra Azure resource; mesh (service-to-service layer) features when you want them; Automatic's default from 1.36 | Runs on your nodes, so it uses your capacity and your upgrade time | Most clusters, including CloudCart's |
| **Application Gateway for Containers (AGC)** | Outside the cluster, managed by Azure | Gateway API or Ingress | Scales separately from your nodes; WAF (web firewall) is GA with DRS 2.1; updates pod lists fast | An extra Azure resource and bill; WAF supports DRS 2.1 only | You need a regional WAF and L7 routing outside the cluster |
| **Azure Front Door** | Global edge | Not a cluster ingress | One entry point worldwide, edge WAF, caching | Still needs an entry point behind it, in the cluster or AGC | Several regions, or public sites with heavy traffic |

Each Gateway API resource in one sentence:

| Resource | Owned by | What it says |
|---|---|---|
| `GatewayClass` | The platform (AKS or the AGC controller) | "This kind of gateway exists" |
| `Gateway` | Ritu's platform team, in `platform` | "Listen on these hostnames and ports, with these certificates" |
| `HTTPRoute` | Each product team, in its own namespace | "Send `/basket` to `basket-api`" |
| `ReferenceGrant` | The namespace being referenced | "Routes from that namespace may point at my Service or Secret" |

> **Watch out!** CloudCart's month 4 outage came from certificates, not from the controller. Whichever option you choose:
> - issue and renew certificates automatically;
> - alert 30 and 7 days before they expire;
> - test the alert.
>
> See [Chapter 5](#k8s-ingress-gateway).

> 🔗 **Deep dive:** [Azure Infrastructure Ch 5 · TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) teaches this for all of Azure. It covers Application Gateway v2, health probes and TLS from end to end.

## Autoscaler comparison

There are six tools here, and each answers a different question. CloudCart's flash sale in month 9 went well because several of them worked together. Compare the reaction times first: some need seconds, others minutes or even days.

| Autoscaler | Scales | On what signal | Typical reaction time | Scale to zero? | On AKS |
|---|---|---|---|---|---|
| **HPA** | Number of pod copies | CPU, memory, your own or outside measurements | Checks every 15 seconds by default; waits 5 minutes by default before scaling down | No (minimum 1) | Built in |
| **KEDA** | Number of pod copies, by controlling an HPA | Events: Service Bus queue length, Kafka lag, cron (time), Prometheus and more | Checks every 30 seconds by default; you can change it | **Yes** | Add-on: 2.20.2 on 1.37 |
| **VPA** | Requests and limits | Use measured over time | Needs hours to days of history | — | Add-on: 1.7.1 on 1.37 |
| **Cluster autoscaler** | Nodes in existing pools | Pods `Pending` because there is no room; idle nodes | Checks about every 10 seconds; a new node takes minutes | Pools can go to 0 (not `system`) | Per pool, `--enable-cluster-autoscaler` |
| **NAP** (Karpenter-based) | Nodes, and it chooses VM sizes itself | What waiting pods request and need | Minutes, but picks a suitable size the first time | Yes | GA 2025-07-17; no Windows or IPv6 |
| **In-place resize** | A running pod's CPU and memory | You or a controller | Seconds, without a restart where allowed | — | GA since Kubernetes 1.35 |

These times are the open-source and AKS defaults at the time of writing. Check the current docs before you tune them.

How they work one after another during a burst:

```mermaid
flowchart LR
  q["Service Bus<br/>orders queue grows"]
  k["KEDA<br/>reads queue depth"]
  h["HPA<br/>raises replicas"]
  p["New pods<br/>Pending"]
  n["NAP or cluster autoscaler<br/>adds nodes"]
  v["Nodes join,<br/>images pull"]
  r["order-worker<br/>drains the queue"]
  q --> k --> h --> p --> n --> v --> r
  r -.->|"queue empties, scale to zero"| k
```

Where the minutes go in a flash sale, illustrative:

```mermaid
gantt
  title order-worker from 0 to 500 pods, illustrative timings
  dateFormat HH:mm:ss
  axisFormat %M:%S
  section Pods
  KEDA polls and sees queue depth :a1, 00:00:00, 30s
  HPA raises replicas :a2, after a1, 15s
  Pods fit on existing nodes start :a3, after a2, 20s
  section Nodes
  NAP provisions new nodes :b1, after a2, 120s
  Small image pulls and pods start :b2, after b1, 30s
  section Queue
  Queue drains :c1, after a3, 240s
```

> **Aha!** KEDA creates pods fast. It can't create nodes fast. Three things together won the month 9 flash sale:
> - KEDA watching queue length;
> - NAP choosing node sizes;
> - small images from [Chapter 1](#k8s-containers) that start in seconds instead of minutes.
>
> Some teams also keep low-priority "placeholder" pods running. Real pods can push them out and take their room at once. See [Chapter 9](#k8s-autoscaling).

> 🔗 **Deep dive:** The general theory of autoscaling is in [System Design Ch 3 · Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers). KEDA's model and its real limits are in [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue).

## Secrets, identity and storage quick picks

Find your need in the first column, then see what to use and what to avoid.

| You need | Use | Not this | Chapter |
|---|---|---|---|
| Settings that are not secret | ConfigMap, created for each environment by Kustomize | Values built into the image | [Ch 6](#k8s-secrets-config) |
| A secret value in a pod | Key Vault through the Secrets Store CSI driver, with `--enable-secret-rotation` (checks every 2 minutes by default) | A Kubernetes Secret saved in Git: base64 only changes the format, it does not hide the value | [Ch 6](#k8s-secrets-config) |
| A pod calling Azure services | Workload Identity: the pod's service account is linked to a user-assigned managed identity | Connection strings; pod-managed identity (deprecated, being removed); the node's identity through IMDS | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| A person using the cluster | Entra ID with Azure RBAC, local accounts turned off, PIM (temporary admin rights) | Shared kubeconfig; permanent cluster-admin | [Ch 8](#k8s-security) |
| A database with one writer, on the cluster | Usually: don't. Use a managed database | Azure Files for database files: too slow | [Ch 7](#k8s-stateful-storage) |
| Disk storage for a StatefulSet | Azure Disk via CSI, zone-redundant where supported, `WaitForFirstConsumer` | A disk in one zone while pods can move to other zones | [Ch 7](#k8s-stateful-storage) |
| Shared files across pods | Azure Files via CSI | Azure Disk, which connects to only one node at a time | [Ch 7](#k8s-stateful-storage) |
| A message broker | Service Bus | RabbitMQ on the cluster "just for now" | [Ch 7](#k8s-stateful-storage) |

> 🔗 **Deep dive:** The federation (trust link) itself, with issuer, subject and audience, is taught in [Security Ch 4 · 7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

## Pod Security Admission levels

These levels control what a pod is allowed to do in a namespace.

Pod Security Admission is built into Kubernetes (GA since 1.25). You put a level and a mode as labels on a namespace. The API server then checks every pod against them.

| Level | What it allows | Use it for |
|---|---|---|
| **privileged** | Anything, including host namespaces, host paths and privileged containers | `kube-system` and a few agents that run on each node, nothing else |
| **baseline** | Blocks the known ways to gain more power: privileged containers, `hostNetwork`, `hostPID`, `hostIPC`, `hostPath` volumes, host ports and added dangerous capabilities | Software from other companies that can't yet meet `restricted` |
| **restricted** | Baseline plus these rules. Must run as non-root. `allowPrivilegeEscalation: false`. Drop `ALL` capabilities (only `NET_BIND_SERVICE` may be added). A `RuntimeDefault` or `Localhost` seccomp profile. Limited volume types | Every CloudCart application namespace |

| Mode | Effect |
|---|---|
| **enforce** | Pods that break the level are rejected |
| **audit** | Breaks are written to the audit log |
| **warn** | The user sees a warning; the pod is accepted |

```yaml
# CloudCart application namespace: enforce restricted, pinned to a version, warn on the latest rules
apiVersion: v1
kind: Namespace
metadata:
  name: basket
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/enforce-version: v1.36
    pod-security.kubernetes.io/warn: restricted
    pod-security.kubernetes.io/warn-version: latest
    pod-security.kubernetes.io/audit: restricted
```

A container `securityContext` that passes `restricted`:

```yaml
securityContext:
  runAsNonRoot: true
  runAsUser: 1654                    # the non-root "app" user in .NET 8 and later images
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop: ["ALL"]
  seccompProfile:
    type: RuntimeDefault
```

> **Watch out!** PSA checks pod settings, not images. Suppose the image's `USER` is root and the pod has no `runAsNonRoot`. Under `restricted`, the pod is rejected. That is what you want. But first turn it on in `warn` and `audit` modes, as CloudCart did in month 7. PSA can't express some rules, such as "images only from `crcloudcart`". For those, add Azure Policy for AKS; see [Chapter 8](#k8s-security).

## AKS vs ACA quick matrix

"Which column is the better one?" asks a new team lead.

"Neither," says Vikram. "Which row do you need?"

Vikram's month 10 debate compared the two platforms on 12 points. The short version:

| Dimension | AKS | Azure Container Apps |
|---|---|---|
| **Kubernetes API access** | Full: any CRD, operator or controller | None; you work with apps, revisions and jobs |
| **Operations work** | Upgrades, node pools, CNI and add-ons are your job | Azure manages them |
| **Scale to zero** | With KEDA, for pods; nodes need NAP or the autoscaler | Built in, for each app |
| **Scaling on events** | KEDA add-on | KEDA built in |
| **Network control** | You choose the CNI, network policy, outgoing path and IP plan | VNet integration and workload profiles; less detailed control |
| **Ingress** | Gateway API, AGC or your own | Built-in ingress with revisions and traffic splitting |
| **Identity** | Workload Identity for each service account | Managed identity for each app |
| **Workloads that keep data** | StatefulSets with CSI disks | Not the place for databases; use managed services |
| **Special hardware and OS** | GPU pools, Windows pools, your own VM sizes | GPU workload profiles; Linux containers; check the current docs |
| **Service mesh and sidecars** | Istio through app routing, or your choice; native sidecars | Dapr built in; limited support for your own sidecars |
| **How you pay** | You pay for nodes whether busy or not | Pay for what you use (consumption), or dedicated workload profiles |
| **Team skills needed** | A platform team that knows Kubernetes | Developers who know containers |

Where CloudCart's workloads ended up:

```mermaid
quadrantChart
  title Where CloudCart workloads belong, illustrative
  x-axis Little platform control needed --> Deep platform control needed
  y-axis Low operational maturity --> High operational maturity
  quadrant-1 AKS core platform
  quadrant-2 ACA with room to grow
  quadrant-3 ACA
  quadrant-4 AKS with platform team support
  basket and checkout: [0.8, 0.8]
  order-worker bursts: [0.7, 0.75]
  search index: [0.85, 0.6]
  catalog-api: [0.6, 0.7]
  loyalty squad apps: [0.2, 0.35]
  internal admin tools: [0.15, 0.6]
  scheduled reports: [0.25, 0.2]
  partner webhooks: [0.35, 0.45]
```

CloudCart's rule in one line: **use ACA by default for new workloads. Use AKS only when a hard requirement is written down.** That is why core commerce stays on AKS and loyalty runs on ACA. The full debate is in [Chapter 11](#k8s-aks-vs-aca).

> 🔗 **Deep dive:** The wider choice between App Service, Functions, ACA and AKS is in [Services Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table). The interview version is [Services interview · Q36 Azure Container Apps vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

## Rules of thumb

Don't learn them by heart. Before a design or a release, take the group that fits, and ask at every line: is this true for us?

**Images and containers**

1. A container is a process. Namespaces limit what it sees, and cgroups limit what it uses. It shares the node's kernel.
2. Build in stages and ship only the runtime. A chiselled .NET image such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` has no shell, no package manager and far fewer CVEs.
3. Smaller images scale out faster. Image size affects autoscaling, not only security.
4. In production, pin images by digest, and download only from your own registry.
5. Root in a container isn't a breakout, but one bad setting can turn it into one. Always run as non-root.

**Cluster and nodes**

6. Never run production on the Free tier. It has no SLA at all.
7. Keep the `system` pool separate and taint it. Your batch job shouldn't be able to evict CoreDNS.
8. Spread pools across zones, and spread pods with topology spread constraints. Zones don't help if every copy is in one zone.
9. Upgrade in small steps and often. Two minor versions behind is a big project. One patch behind is a normal day's work.
10. Upgrade the control plane first, then pools one at a time, with PodDisruptionBudgets in place.
11. No CI script should list every pod every second. Everything shares the API server.

**Pods and rollouts**

12. Liveness checks the process. Readiness checks if this pod can serve. Neither should check your database in a way that takes every pod down at once.
13. Slow to start? Use a startup probe, not a long `initialDelaySeconds`.
14. Every container gets CPU and memory requests. No exceptions. A LimitRange covers the ones people forget.
15. Make the memory limit equal the request on the money path. CPU limits on fast-response services cost more than they save.
16. `CrashLoopBackOff` is a sign of a problem, not the cause. Read `logs --previous` and the exit code before you change anything.
17. Exit code 137 with `OOMKilled` means memory. Exit code 137 without it means the process took too long to stop.
18. If rollouts drop connections, add a `preStop` pause, SIGTERM handling and a grace period long enough for both.
19. Every service with several copies gets a PodDisruptionBudget. A service with one copy first gets a second copy.

**Networking and ingress**

20. New clusters use Azure CNI Overlay with Cilium, unless pods must be reachable directly from the VNet.
21. kubenet retires on 2028-03-31. Plan the move now; you can't do it in a weekend.
22. Set `ndots` with care, or end external names with a dot (fully qualified names).
23. NGINX Ingress is old. Put new routes on Gateway API.
24. Renew certificates automatically, and still alert before they expire.

**Secrets and security**

25. A Kubernetes Secret in Git is a password in Git. base64 is not encryption.
26. Pods get Azure access through Workload Identity, never through the node's identity or IMDS.
27. People sign in with Entra ID. Turn off local accounts. Give admin rights through PIM, not by default.
28. Every application namespace enforces Pod Security `restricted`.
29. Start network policy by blocking everything (default-deny). Then allow what each service needs, for outgoing traffic too.
30. Images must be signed, and the cluster should reject unsigned ones.

**Scaling and delivery**

31. Scale on the signal that shows the coming work: queue length for workers, not CPU.
32. KEDA adds pods in seconds. Nodes still take minutes. For known busy times, keep spare room or placeholder pods.
33. Limit the number of copies to what your database's connection limit can handle. For example, 500 workers with 5 connections each need 2,500.
34. If it isn't in Git, it isn't real. Flux keeps the cluster matching Git, and people review pull requests.
35. Choose ACA when the team needs containers, not Kubernetes. Choose AKS when you need what only the Kubernetes API gives you, and you have people to run it.

## Next steps

- [The CloudCart story and cross-link map](#k8s-story)
- [Chapter 1 · What a container really is](#k8s-containers)

## Sources

- Kubernetes documentation: pod lifecycle, container probes, resource management, QoS classes, pod disruption budgets, scheduling and eviction, and the kubectl reference (kubernetes.io/docs).
- Kubernetes: Pod Security Admission and Pod Security Standards (kubernetes.io/docs/concepts/security/pod-security-admission, kubernetes.io/docs/concepts/security/pod-security-standards).
- Kubernetes releases, v1.33 (native sidecars), v1.35 (in-place pod resize) and v1.37 release announcements (kubernetes.io/releases, kubernetes.io/blog).
- Kubernetes blog: "Ingress NGINX retirement", November 2025 (kubernetes.io/blog/2025/11/11/ingress-nginx-retirement).
- Gateway API documentation and the v1.5 release (gateway-api.sigs.k8s.io; kubernetes.io/blog/2026/04/21/gateway-api-v1-5).
- Microsoft Learn: AKS supported Kubernetes versions, long-term support and pricing tiers (learn.microsoft.com/azure/aks/supported-kubernetes-versions, learn.microsoft.com/azure/aks/long-term-support, learn.microsoft.com/azure/aks/free-standard-pricing-tiers).
- Microsoft Learn: Azure CLI `az aks` reference (learn.microsoft.com/cli/azure/aks).
- Microsoft Learn: Azure CNI Overlay, Azure CNI powered by Cilium, legacy CNI retirement and Advanced Container Networking Services (learn.microsoft.com/azure/aks).
- Microsoft Learn: app routing with Gateway API and Application Gateway for Containers, including its WAF (learn.microsoft.com/azure/aks/app-routing-gateway-api, learn.microsoft.com/azure/application-gateway/for-containers).
- AKS engineering blog: Ingress-NGINX update (blog.aks.azure.com/2025/11/13/ingress-nginx-update).
- Microsoft Learn: Node Auto Provisioning, KEDA add-on, VPA, Workload Identity and the Secrets Store CSI driver (learn.microsoft.com/azure/aks).
- Microsoft Learn: Azure Container Apps documentation (learn.microsoft.com/azure/container-apps).
- KEDA documentation (keda.sh), Karpenter documentation (karpenter.sh), Cilium documentation (docs.cilium.io), Flux documentation (fluxcd.io) and Argo documentation (argoproj.github.io).
- .NET container images and chiselled Ubuntu images (learn.microsoft.com/dotnet/core/docker/container-images).
