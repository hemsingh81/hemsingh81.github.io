---
title: AKS and kubectl cheat sheet
track: Kubernetes and AKS
date: 2026-12-02
summary: One page to keep open on call and in design reviews, with kubectl by task, az aks commands, a pod status decoder, probe and resource rules, the termination sequence, CNI, ingress and autoscaler choosers, Pod Security levels, an AKS vs Container Apps matrix and rules of thumb.
---

## In short

This is the page CloudCart's on-call engineers keep open in a second tab. It doesn't teach. The chapters do that. It **decides and diagnoses**: which command answers the question in front of you, what a pod status really means, which probe checks what, which CNI, which ingress, which autoscaler, and whether the workload belongs on AKS at all. Every section links to the chapter that explains why.

Four things on this page settle most incidents and arguments:

1. **The five-command debug routine.** `get`, `describe`, `logs --previous`, `events`, then `debug`. Most pod problems are diagnosed by the third command.
2. **The pod status decoder.** `CrashLoopBackOff`, `OOMKilled` with exit code 137, `ImagePullBackOff`, `Pending` and `Evicted` each have a short list of usual causes.
3. **The termination sequence.** Why a rollout drops connections even when every readiness probe passes, and the few lines of YAML that fix it.
4. **The rules of thumb.** Thirty-five sentences CloudCart's platform reviews now quote back at each other.

Versions and products move fast. At the time of writing, Kubernetes 1.37 is the latest release, AKS supports 1.35 to 1.37 (1.34 on LTS only), the managed NGINX in the AKS app routing add-on stopped receiving patches on 2026-11-30, and kubenet retires on 2028-03-31. Flags on `az aks` change between CLI versions too. Treat every command here as a starting point and check the current docs before you run it in production.

## How to use this page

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

| Item | Value at the time of writing | Notes | Chapter |
|---|---|---|---|
| Latest Kubernetes | **1.37** (released 2026-08-26) | 1.38 is in planning | [Ch 2](#k8s-control-plane) |
| AKS supported versions | **1.35 to 1.37** | Portal and CLI default to N-1; 1.34 left standard support in November 2026 (LTS on Premium only) | [Ch 2](#k8s-control-plane) |
| AKS tiers | **Free**, **Standard**, **Premium** | Free has no SLA and suits about 10 nodes or fewer; Standard adds the uptime SLA; Premium adds long-term support | [Ch 2](#k8s-control-plane) |
| Long-term support (LTS) | Any supported version, opt-in | Needs the Premium tier; one year of community support plus one year of LTS | [Ch 2](#k8s-control-plane) |
| AKS Automatic | GA 2025-09-16 | Standard tier; Azure Linux, CNI Overlay with Cilium, NAP; Gateway API by default from 1.36 | [Ch 2](#k8s-control-plane), [Ch 11](#k8s-aks-vs-aca) |
| Node OS | **Azure Linux 3.0** for Azure Linux pools; Ubuntu 24.04 is the Linux default listed on 1.37 | Azure Linux 2.0 images were removed on 2026-03-31, so 2.0 pools can't scale | [Ch 1](#k8s-containers) |
| containerd | 2.x on 1.36 and later | Ubuntu 22.04 on 1.34 and 1.35 still uses 1.7 | [Ch 1](#k8s-containers) |
| Native sidecars | Stable since 1.33 | Init container with `restartPolicy: Always` | [Ch 3](#k8s-pod-lifecycle) |
| In-place pod resize | GA since 1.35 | Change CPU and memory without a restart, within the rules of `resizePolicy` | [Ch 3](#k8s-pod-lifecycle), [Ch 9](#k8s-autoscaling) |
| kubenet | **Retires 2028-03-31** | Migrate to Azure CNI Overlay | [Ch 4](#k8s-networking) |
| Azure NPM on Linux | Retires 2028-09-30 | Move network policy to Cilium | [Ch 4](#k8s-networking) |
| Managed NGINX (app routing) | **Patches ended 2026-11-30** | Upstream ingress-nginx had no releases or CVE fixes after March 2026 | [Ch 5](#k8s-ingress-gateway) |
| App routing Gateway API on Istio | GA in AKS release v20260428 | With managed Gateway API CRDs | [Ch 5](#k8s-ingress-gateway) |
| Gateway API | v1.5 (latest patch v1.5.1) | ListenerSet, TLSRoute, CORS filter and client certificate validation now Standard | [Ch 5](#k8s-ingress-gateway) |
| AGC WAF | GA November 2025 | DRS 2.1 only | [Ch 5](#k8s-ingress-gateway) |
| KEDA add-on | 2.20.2 on 1.37 | Pod identity support was removed in KEDA 2.15 | [Ch 9](#k8s-autoscaling) |
| VPA add-on | 1.7.1 on 1.37 | | [Ch 9](#k8s-autoscaling) |
| NAP | GA 2025-07-17 | Karpenter-based; no Windows pools or IPv6 | [Ch 9](#k8s-autoscaling) |
| Workload Identity | GA since April 2023 | Pod-managed identity is deprecated | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| Flux v2 extension | GA (`microsoft.flux`) | Argo CD extension: GA date unconfirmed, check the current docs | [Ch 10](#k8s-gitops) |

AKS's minor-version cadence is what makes upgrades feel relentless. Each version gets roughly a year of community support on AKS, so a cluster that isn't upgraded at least two or three times a year falls out of support:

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

Every command here assumes CloudCart's names: cluster `aks-cloudcart-prod-uks`, namespaces `basket`, `catalog`, `checkout`, `loyalty` and `platform`, and deployments `basket-api`, `catalog-api`, `checkout-api` and `order-worker`. Swap in your own.

The verbs, grouped by the question you're asking:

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

> **Watch out!** Most "I deleted the wrong thing" stories start with the wrong context. CloudCart's prompt shows the current context and namespace in red when it's production. A plugin or a shell prompt that does this costs nothing.

### Debug a pod: the five-command routine

When a pod misbehaves, run these five in order. Stop as soon as you know the answer.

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

`kubectl logs` reads what the kubelet still holds on the node: the current container and the one before it. Anything older lives in your log pipeline, not in the cluster. Shipping and querying logs belongs to the [Observability and SRE track](#sre-story).

### Events

```bash
kubectl events -n basket --types=Warning                         # recent warnings in a namespace
kubectl events -A --types=Warning --watch                        # live, cluster-wide
kubectl get events -n basket --sort-by=.lastTimestamp            # the older form, still useful
kubectl events -n basket --for deployment/basket-api             # one object's story
```

> **Watch out!** Events are kept for about an hour by default. If you're investigating last night's incident, `kubectl events` will be empty. Export events to Log Analytics or your log store before you need them.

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

`--profile=restricted` makes the debug container comply with the `restricted` Pod Security level, so it's admitted in locked-down namespaces. Node debugging needs `sysadmin` and should be limited to the platform team through RBAC.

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

> **Watch out!** On a GitOps cluster, `rollout undo` and `set image` create drift. Flux will put the Git version back at its next reconcile, which can undo your emergency fix minutes later. Revert the commit in Git, or suspend the Flux Kustomization while you work, and record that you did. See [Chapter 10](#k8s-gitops).

### top: what is it using?

```bash
kubectl top node                                                   # node CPU and memory
kubectl top pod -n basket --containers --sort-by=memory            # per container
kubectl get pod -n basket basket-api-7d9f8c6b5-x2kqp \
  -o jsonpath='{.spec.containers[*].resources}'                     # compare with what was requested
```

`kubectl top` shows the memory **working set**, which is the number to compare with the memory limit and the one node-pressure eviction uses. It needs the metrics server, which AKS installs. It shows the present only; for trends, use Managed Prometheus or Container Insights.

### auth can-i: who may do what?

```bash
kubectl auth can-i delete pods -n basket                              # me
kubectl auth can-i --list -n basket                                   # everything I may do here
kubectl auth can-i get secrets -n checkout \
  --as=system:serviceaccount:basket:basket-api                        # a workload's service account
kubectl auth can-i '*' '*' -A --as=someone@example.com                # is this person effectively cluster-admin?
kubectl get clusterrolebindings -o wide | grep cluster-admin          # who holds it by binding
```

With Azure RBAC for Kubernetes authorisation turned on, `can-i` still works: the API server asks Azure through its authorisation webhook. Role assignments made in Azure don't appear as Kubernetes RoleBindings, so check both `kubectl` and `az role assignment list` when auditing. Shekhar's month 7 finding that every developer had cluster-admin took one `can-i --list` to prove ([Chapter 8](#k8s-security)).

### Nodes: cordon, drain and taints

```bash
kubectl cordon aks-apps-12345678-vmss000003                         # no new pods here
kubectl drain  aks-apps-12345678-vmss000003 \
  --ignore-daemonsets --delete-emptydir-data --timeout=10m          # evict, respecting PDBs
kubectl uncordon aks-apps-12345678-vmss000003
kubectl get pdb -A                                                   # what will block a drain
kubectl describe node aks-apps-12345678-vmss000003 | grep -A5 Taints
```

A drain that hangs is almost always a PodDisruptionBudget with `ALLOWED DISRUPTIONS` at 0: a single-replica deployment with `minAvailable: 1`, or a StatefulSet whose other replicas aren't ready. That's the PDB doing its job. Fix the replica count, not the PDB.

### Output tricks

```bash
kubectl get pods -n basket -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,RESTARTS:.status.containerStatuses[0].restartCount
kubectl get pod -n basket basket-api-7d9f8c6b5-x2kqp \
  -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}{" "}{.status.containerStatuses[0].lastState.terminated.exitCode}{"\n"}'
kubectl get pods -n basket -w                                        # watch changes live
kubectl get deploy -n basket basket-api -o yaml | kubectl neat       # plugin: strip managed fields
```

## az aks commands

Flag names change between Azure CLI versions, and some below are recent. Treat each block as the shape of the command and check `az aks <command> --help` on your CLI before running it.

### Create CloudCart's baseline cluster

This is the month 10 shape of `aks-cloudcart-prod-uks`: Standard tier, Overlay with Cilium, Entra ID with Azure RBAC and no local accounts, Workload Identity, Key Vault CSI with rotation, KEDA, Azure Linux, a tainted `system` pool across three zones, and egress through the hub firewall.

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

> 🔗 **Deep dive:** The route table and firewall rules behind `--outbound-type userDefinedRouting` are in [Azure Infrastructure Ch 3 · Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop). The same cluster in Bicep and Terraform, with the pipeline that deploys it, follows the patterns in [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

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

Sarita's upgrade order, every time:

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

A pod has a **phase** (Pending, Running, Succeeded, Failed, Unknown), and each container in it has a **state** (Waiting, Running, Terminated) with a **reason**. The STATUS column in `kubectl get pods` shows whichever is most informative, which is why it mixes phases (`Pending`) with reasons (`CrashLoopBackOff`).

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

A container's state inside a running pod, which is where `CrashLoopBackOff` lives:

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
| **Pending** | Accepted but not running on a node yet | `describe pod`, read the `FailedScheduling` event | Not enough CPU or memory requested capacity; taints; affinity; zonal volume; no IPs left; pool at max size | See [Pending reasons](#k8s-cheatsheet/h-pending-reasons) | [Ch 2](#k8s-control-plane), [Ch 4](#k8s-networking) |
| **ContainerCreating** (stuck) | Scheduled; the kubelet is setting up the sandbox, volumes or network | `events --for pod/…` | CNI can't assign an IP; volume attach or mount failing; Key Vault CSI mount failing; slow image pull | Read the event; for CSI, check the identity and the `SecretProviderClass` | [Ch 4](#k8s-networking), [Ch 6](#k8s-secrets-config) |
| **ErrImagePull**, then **ImagePullBackOff** | The image can't be pulled; the kubelet backs off between retries | `describe pod` | Wrong tag or digest; registry not attached; private endpoint DNS; rate-limited public registry | `az aks check-acr`; pin by digest; mirror public images into `crcloudcart` | [Ch 1](#k8s-containers) |
| **CreateContainerConfigError** | The container spec refers to something missing | `describe pod` | Missing ConfigMap, Secret or key | Create the object, or mark the reference `optional` | [Ch 6](#k8s-secrets-config) |
| **CrashLoopBackOff** | The container keeps exiting; restarts are delayed, doubling up to five minutes | `logs --previous`, exit code | App fails on start; bad config; dependency down; liveness probe killing a healthy-but-slow app | Read the previous logs; add a startup probe; never check dependencies in liveness | [Ch 3](#k8s-pod-lifecycle) |
| **OOMKilled** | The container hit its memory limit; the kernel killed it; exit code **137** | `describe pod` → Last State | Limit too low for real peak; leak; runtime heap not sized for the limit | Raise the limit to measured peak plus headroom; fix the leak; check runtime heap settings | [Ch 3](#k8s-pod-lifecycle) |
| **Error** | The container exited non-zero | `logs --previous` | Unhandled exception; missing environment variable; wrong architecture image | Fix the app or config | [Ch 3](#k8s-pod-lifecycle) |
| **Completed** | Exited 0 | — | Normal for Jobs; wrong for a Deployment, where the process shouldn't exit | Make the main process long-running, or use a Job | [Ch 3](#k8s-pod-lifecycle) |
| **Running, 0/1 Ready** | Running, but the readiness probe is failing, so no traffic | `describe pod` → probe events | Readiness checks something unavailable; wrong port or path; warm-up longer than the probe allows | Fix the probe target; add a startup probe | [Ch 3](#k8s-pod-lifecycle) |
| **Terminating** (stuck) | Deletion requested; waiting on the grace period or finalisers | `get pod -o yaml`, look at `finalizers` | Process ignores SIGTERM until killed; a finaliser whose controller is gone; node unreachable | Handle SIGTERM; fix or remove the finaliser deliberately; never force-delete StatefulSet pods casually | [Ch 3](#k8s-pod-lifecycle), [Ch 7](#k8s-stateful-storage) |
| **Evicted** | The kubelet removed the pod to relieve node pressure, or it was preempted | `describe pod` → message | Memory, disk or PID pressure on the node; BestEffort or over-request pods go first; preemption by a higher priority | Set requests; size ephemeral storage; separate pools; priority classes for system-critical work | [Ch 2](#k8s-control-plane), [Ch 3](#k8s-pod-lifecycle) |
| **Init:CrashLoopBackOff** or **Init:0/1** | An init container fails or hasn't finished | `logs -c <init-container> --previous` | Migration or wait-for script failing | Fix the init step; prefer readiness gating over wait loops | [Ch 3](#k8s-pod-lifecycle) |
| **Unknown** or **NodeLost** | The node stopped reporting | `get nodes`, `describe node` | Node failure, network partition, kubelet down | Pods are replaced after the eviction timeout; check node health and zone | [Ch 2](#k8s-control-plane) |

### Exit codes

Codes above 128 mean "killed by a signal": subtract 128 to get the signal number.

| Exit code | Meaning | What to check |
|---|---|---|
| **0** | Clean exit | Expected for Jobs; a bug for long-running services |
| **1** | Generic application error | Logs from the previous container |
| **126** | Command found but not executable | Permissions on the entrypoint; non-root user can't execute it |
| **127** | Command not found | Wrong entrypoint, or a shell-form command in a chiselled image that has no shell |
| **134** | 128 + 6, SIGABRT | Runtime abort; native crash |
| **137** | 128 + 9, SIGKILL | `reason: OOMKilled` means the memory limit. Otherwise: killed after the grace period ran out, or after liveness failures |
| **139** | 128 + 11, SIGSEGV | Native crash, often a library built for a different base image |
| **143** | 128 + 15, SIGTERM | The process exited on the termination signal; normal during shutdown |

> **Aha!** Exit code 137 has two very different stories. If `lastState.terminated.reason` is `OOMKilled`, the kernel killed the process for exceeding memory. If the reason is `Error` with 137, the kubelet killed it with SIGKILL, usually because it ignored SIGTERM for the whole grace period. Bhaskar's midnight incident in [Chapter 3](#k8s-pod-lifecycle) was the first kind; the 15-second rollout drops were related to the second.

### Pending reasons

Read the `FailedScheduling` event in `kubectl describe pod`. It tells you, per node, why the scheduler said no.

| Event message contains | Meaning | Fix |
|---|---|---|
| `Insufficient cpu` or `Insufficient memory` | No node has enough **unrequested** capacity; actual usage doesn't matter | Lower inflated requests; let the cluster autoscaler or NAP add nodes; check the pool's `max-count` |
| `untolerated taint` | The pod lacks a toleration for the node's taint, such as `CriticalAddonsOnly` on the `system` pool | Correct: target a user pool. If it belongs there, add the toleration |
| `didn't match Pod's node affinity/selector` | Labels don't match any node | Check `nodeSelector` and affinity against `kubectl get nodes --show-labels` |
| `Too many pods` | The node has hit its maximum pods setting | Use more nodes, or a pool with a higher max-pods value; check your CNI's defaults |
| `volume node affinity conflict` | The pod's PersistentVolume is a zonal disk in a different zone from every available node | Zone-redundant storage, or a node in that zone; see [Chapter 7](#k8s-stateful-storage) |
| `unbound immediate PersistentVolumeClaims` | The PVC has no volume | Check the StorageClass name and the CSI driver; use `WaitForFirstConsumer` binding |
| `didn't match pod topology spread constraints` | Spreading rules can't be met with current nodes | Add nodes in the missing zone, or relax `whenUnsatisfiable` |
| No event, and the autoscaler logs a failed scale-up | The scale-up itself failed: quota, VM SKU capacity, or a subnet with no IPs left | Check vCPU quota and SKU availability; with flat Azure CNI, the subnet ([Chapter 4](#k8s-networking)) |

A pod that never appears at all is a different problem: check the ReplicaSet's events for `FailedCreate`, which usually means a ResourceQuota, a LimitRange or an admission policy rejected it.

### Evictions and preemption

`Evicted` and "my pod vanished" come from two different mechanisms. Tell them apart before you change anything.

| | Node-pressure eviction | Preemption |
|---|---|---|
| **Who does it** | The kubelet on that node | The scheduler |
| **Why** | The node is running short of memory, disk (node or image file system) or process IDs | A higher-priority pod can't be scheduled anywhere, so lower-priority pods make room |
| **Who goes first** | Pods using the most above their requests: BestEffort first, then Burstable over their request; Guaranteed last | The lowest `PriorityClass` that frees enough room |
| **What you see** | `Evicted` with a message such as "The node was low on resource: memory" | The pod is deleted; an event names the preemptor |
| **The fix** | Honest requests; ephemeral storage requests and limits for pods that write logs or temp files; keep noisy work on its own pool | Priority classes used deliberately: system-critical, money path, batch. Batch never outranks checkout |

CloudCart's month 1 incident was the first kind: a batch job's 40 pods requested almost all of the nodes' memory, node memory pressure followed, and the kubelet evicted both CoreDNS pods first because they were using more than their small request and shared the only pool. The tainted `system` pool and requests on every container made it impossible to repeat ([Chapter 2](#k8s-control-plane)).

## Probe rules

Three probes, three different questions. Mixing them up caused CloudCart's month 2 `CrashLoopBackOff` storm.

| Probe | The question it answers | On failure | Check | Never check |
|---|---|---|---|---|
| **Startup** | "Have I finished starting?" | Keeps the other probes off until it passes; restarts the container if it never does | The process is up and has finished warm-up | Anything slow you don't need for start-up |
| **Liveness** | "Am I stuck beyond repair?" | **Restarts the container** | The process can respond at all: a cheap in-process endpoint | Databases, queues, other services, anything outside the pod |
| **Readiness** | "Should I get traffic right now?" | **Removes the pod from Service endpoints**; no restart | What this pod needs to serve requests, plus a draining flag during shutdown | Dependencies whose outage would empty every pod at once, unless that's what you want |

What each probe's failure does:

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

Defaults you should know, because most outages come from not overriding them:

| Field | Default | CloudCart standard for .NET APIs |
|---|---|---|
| `initialDelaySeconds` | 0 | Leave at 0; use a startup probe instead |
| `periodSeconds` | 10 | 10 for liveness, 5 for readiness |
| `timeoutSeconds` | 1 | 2; one second is tight on a busy node |
| `failureThreshold` | 3 | 3 for liveness and readiness; for startup, `failureThreshold × periodSeconds` = the longest start you'll tolerate |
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

> 🔗 **Deep dive:** Liveness versus readiness in ASP.NET Core health checks is in [Services Ch 4 · Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness), and the readiness pattern that doesn't take every instance down at once is in [System Design Ch 2 · Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

## Resource rules

**Requests** are what the scheduler reserves. **Limits** are what the kernel enforces. They do completely different jobs.

| | CPU | Memory |
|---|---|---|
| **Request** | Scheduling, and the container's share of CPU under contention | Scheduling, and eviction order under node memory pressure |
| **Limit** | A CFS quota: when the container uses its quota for the period, it's **throttled** until the next period | A hard cap: exceed it and the kernel **kills** the process (`OOMKilled`, 137) |
| **Too low** | Slow under load; throttling shows up as p99 latency | Restarts, often at the worst moment |
| **Too high** | Wasted nodes; pods `Pending` with plenty of idle CPU | Wasted nodes; fewer pods per node |

The QoS class is derived from requests and limits, and it decides who is evicted first when a node runs short:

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

1. **Every container sets CPU and memory requests.** A LimitRange in each namespace supplies defaults so nothing lands as BestEffort by accident.
2. **Memory limit equals memory request** for the money path (`basket-api`, `checkout-api`). Predictable is better than lucky.
3. **No CPU limits on latency-sensitive APIs** unless the namespace is shared with untrusted or noisy workloads. Requests already give a fair share under contention; limits add throttling even when the node is idle. Batch and multi-tenant namespaces keep CPU limits.
4. **Size from measurements, not guesses.** Run the VPA in recommendation mode for a week, then set requests near the observed p95 and memory limits above the observed peak.
5. **Tell the runtime about the limit.** .NET reads the cgroup memory limit and sizes its GC heap from it by default. Node.js needs `--max-old-space-size` set below the container's memory limit; check what your Node.js version detects on its own.
6. **Use in-place resize (GA since 1.35) for vertical changes** to running pods where the workload supports it, rather than a restart.
7. **ResourceQuota per namespace** caps the total a team can request, so one team's flash-sale experiment can't starve another's.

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

When a pod is deleted, during a rollout, a scale-in or a drain, two things start **at the same time**: the kubelet begins shutting the container down, and the rest of the cluster begins removing the pod from load balancing. Nothing makes the second finish before the first. That race is why CloudCart's rollouts dropped connections for 15 seconds even though every readiness probe passed.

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
| **`preStop` pause** | Keeps the container serving while kube-proxy, the gateway and any external load balancer catch up | 5 to 15 seconds for in-cluster gateways; longer if an external load balancer polls health |
| **SIGTERM handling in the app** | Stops accepting new work and finishes what's in flight | ASP.NET Core's host does this; set its shutdown timeout below the grace period |
| **`terminationGracePeriodSeconds`** | The total budget for preStop plus app shutdown | Default 30 seconds; the preStop time counts against it |

> **Watch out!** The older fix, `exec: { command: ["sleep", "10"] }`, needs a `sleep` binary and usually a shell. Chiselled images have neither, so the hook fails and the race returns. Use the built-in `sleep` action if your cluster version supports it, and check the current docs for its status on your version.

> **Interview tip:** This race is the subject of the hardest question in [Tier 3](#k8s-interview-tier3): a `502` spike during every rolling deployment even though readiness probes pass. The strong answer names both parallel paths, explains why readiness doesn't help (the pod is already terminating), and gives all three parts of the fix.

## CNI chooser

The CNI decides where pod IP addresses come from. That one decision sets how many pods you can run, whether anything outside the cluster can reach a pod directly, and how much of your VNet the cluster eats. It's very hard to change later, which is why Govind's month 3 migration took six weeks.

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
| **kubenet** | A private range per node, with route tables | Nothing new | Route table limits; no Azure network policy future | **Retires 2028-03-31**; migrate to Overlay |
| **Azure CNI, flat (node subnet)** | The node's VNet subnet; pod IPs are pre-allocated per node | Pods reachable by VNet IP | Eats subnet addresses fast: CloudCart's /24 ran out in month 3 | Legacy for new builds |
| **Azure CNI with pod subnet** (dynamic IP allocation) | A separate VNet subnet for pods, allocated as needed | Pods that must be directly routable from the VNet or on-premises | Still consumes VNet space; plan the pod subnet size | Supported |
| **Azure CNI Overlay** | A private overlay range (for example `10.244.0.0/16`), not the VNet | Most clusters: large pod counts without VNet sprawl | Pods aren't directly reachable from outside; egress is translated to node IPs | Recommended default; kubenet's migration target |
| **Azure CNI powered by Cilium** | Overlay or pod subnet, with an eBPF dataplane | Performance, network policy, observability; replaces kube-proxy | Linux nodes; check the current docs for Windows and feature limits | GA; AKS Automatic's default |
| **Bring your own CNI** | Whatever you install | Teams with deep CNI expertise and a specific need | You own every upgrade and every incident | Supported, rarely worth it |

Two related choices:

| Choice | CloudCart picked | Why |
|---|---|---|
| **Network policy engine** | Cilium | Comes with the dataplane; Azure NPM on Linux retires 2028-09-30 |
| **ACNS** (paid add-on) | Turned on in month 7 | FQDN-based egress policy (Cilium only), L7 policy and network observability for the pen-test fixes |

> 🔗 **Deep dive:** Sizing the VNet and subnets that a cluster lives in is taught in [Azure Infrastructure Ch 3 · CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). Default max-pods values per CNI change between releases, so check the current docs before you size node counts.

## Ingress and Gateway chooser

CloudCart's month 4 problem: the managed NGINX in the AKS app routing add-on stopped receiving patches on 2026-11-30, and upstream ingress-nginx stopped shipping releases and CVE fixes after March 2026. NGINX Ingress is now the legacy you migrate away from. Gateway API is the target.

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
| **Managed NGINX (app routing)** | In the cluster | Ingress | Familiar; was easy | **Out of support since 2026-11-30** | Only while migrating off it |
| **Self-managed ingress-nginx** | In the cluster | Ingress | — | Upstream retired; no releases or CVE fixes after March 2026 | Never for new work |
| **App routing Gateway API on Istio** | In the cluster, managed by AKS | Gateway API, with managed CRDs | Supported successor; no extra Azure resource; mesh features when you want them; Automatic's default from 1.36 | Runs on your nodes, so it uses your capacity and your upgrade window | Most clusters, including CloudCart's |
| **Application Gateway for Containers (AGC)** | Outside the cluster, Azure-managed | Gateway API or Ingress | Scales independently of your nodes; WAF GA with DRS 2.1; fast endpoint updates | An extra Azure resource and bill; WAF supports DRS 2.1 only | You need a regional WAF and L7 outside the cluster |
| **Azure Front Door** | Global edge | Not a cluster ingress | Global anycast entry, edge WAF, caching | Still needs an in-cluster or AGC entry point behind it | Multi-region, or public sites with heavy edge traffic |

Gateway API in one sentence each:

| Resource | Owned by | What it says |
|---|---|---|
| `GatewayClass` | The platform (AKS or the AGC controller) | "This kind of gateway exists" |
| `Gateway` | Sarita's platform team, in `platform` | "Listen on these hostnames and ports, with these certificates" |
| `HTTPRoute` | Each product team, in its own namespace | "Send `/basket` to `basket-api`" |
| `ReferenceGrant` | The namespace being referenced | "Routes from that namespace may point at my Service or Secret" |

> **Watch out!** Certificates are where CloudCart's month 4 outage came from, not the controller. Whichever option you choose, automate certificate issuance and renewal, alert on expiry at 30 and 7 days, and test the alert. See [Chapter 5](#k8s-ingress-gateway).

> 🔗 **Deep dive:** Application Gateway v2, health probes and end-to-end TLS are taught for the wider Azure estate in [Azure Infrastructure Ch 5 · TLS from end to end](#az-load-balancing/h-tls-from-end-to-end).

## Autoscaler comparison

Five autoscalers, each answering a different question. CloudCart's flash sale in month 8 needed four of them working together.

| Autoscaler | Scales | On what signal | Typical reaction time | Scale to zero? | On AKS |
|---|---|---|---|---|---|
| **HPA** | Pod replicas | CPU, memory, custom or external metrics | Checks every 15 seconds by default; scale-down waits 5 minutes by default | No (minimum 1) | Built in |
| **KEDA** | Pod replicas, by driving an HPA | Events: Service Bus queue depth, Kafka lag, cron, Prometheus and more | Polls every 30 seconds by default; configurable | **Yes** | Add-on: 2.20.2 on 1.37 |
| **VPA** | Requests and limits | Observed usage over time | Hours to days of history | — | Add-on: 1.7.1 on 1.37 |
| **Cluster autoscaler** | Nodes in existing pools | Pods `Pending` for lack of capacity; idle nodes | Checks about every 10 seconds; a new node takes minutes | Pools can go to 0 (not `system`) | Per pool, `--enable-cluster-autoscaler` |
| **NAP** (Karpenter-based) | Nodes, choosing VM sizes itself | Pending pods' requests and constraints | Minutes, but picks a fitting size first time | Yes | GA 2025-07-17; no Windows or IPv6 |
| **In-place resize** | A running pod's CPU and memory | You or a controller | Seconds, without a restart where allowed | — | GA since Kubernetes 1.35 |

These timings are upstream and AKS defaults at the time of writing. Check the current docs before tuning.

How they chain together during a burst:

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

> **Aha!** KEDA makes pods appear fast; it can't make nodes appear fast. The flash sale was won by three things together: KEDA on queue depth, NAP choosing node sizes, and the small images from [Chapter 1](#k8s-containers) that start in seconds instead of minutes. Some teams also keep low-priority placeholder pods running so real pods can preempt them instantly. See [Chapter 9](#k8s-autoscaling).

> 🔗 **Deep dive:** The general theory of autoscaling is in [System Design Ch 3 · Autoscaling: a thermostat for servers](#sd-scaling/h-autoscaling-a-thermostat-for-servers), and KEDA's model and its real ceilings are in [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue).

## Secrets, identity and storage quick picks

| You need | Use | Not this | Chapter |
|---|---|---|---|
| Non-secret configuration | ConfigMap, generated per environment by Kustomize | Values baked into the image | [Ch 6](#k8s-secrets-config) |
| A secret value in a pod | Key Vault through the Secrets Store CSI driver, with `--enable-secret-rotation` (default poll 2 minutes) | A Kubernetes Secret committed to Git: base64 is encoding, not encryption | [Ch 6](#k8s-secrets-config) |
| A pod calling Azure services | Workload Identity: service account federated to a user-assigned managed identity | Connection strings; pod-managed identity (deprecated); the node's identity through IMDS | [Ch 6](#k8s-secrets-config), [Ch 8](#k8s-security) |
| A human using the cluster | Entra ID with Azure RBAC, local accounts disabled, PIM for admin | Shared kubeconfig; standing cluster-admin | [Ch 8](#k8s-security) |
| A single-writer database on the cluster | Usually: don't. Use a managed database | Azure Files for database files: too slow | [Ch 7](#k8s-stateful-storage) |
| Block storage for a StatefulSet | Azure Disk via CSI, zone-redundant where supported, `WaitForFirstConsumer` | A zonal disk with pods free to move across zones | [Ch 7](#k8s-stateful-storage) |
| Shared files across pods | Azure Files via CSI | Azure Disk, which attaches to one node at a time | [Ch 7](#k8s-stateful-storage) |
| A message broker | Service Bus | RabbitMQ on the cluster "just for now" | [Ch 7](#k8s-stateful-storage) |

> 🔗 **Deep dive:** The federation itself (issuer, subject, audience) is taught in [Security Ch 4 · 7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod).

## Pod Security Admission levels

Pod Security Admission is built into Kubernetes (GA since 1.25). You label a namespace with a level and a mode, and the API server checks every pod against it.

| Level | What it allows | Use it for |
|---|---|---|
| **privileged** | Anything, including host namespaces, host paths and privileged containers | `kube-system` and a few node-level agents, nothing else |
| **baseline** | Blocks the known privilege escalations: privileged containers, `hostNetwork`, `hostPID`, `hostIPC`, `hostPath` volumes, host ports and added dangerous capabilities | Third-party software that can't yet meet `restricted` |
| **restricted** | Baseline plus: must run as non-root, `allowPrivilegeEscalation: false`, drop `ALL` capabilities (only `NET_BIND_SERVICE` may be added), a `RuntimeDefault` or `Localhost` seccomp profile, limited volume types | Every CloudCart application namespace |

| Mode | Effect |
|---|---|
| **enforce** | Pods that violate the level are rejected |
| **audit** | Violations are recorded in the audit log |
| **warn** | The user sees a warning; the pod is admitted |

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

> **Watch out!** PSA checks pod specs, not images. A pod that runs as root because the image's `USER` is root, with no `runAsNonRoot`, is rejected at admission under `restricted`. That's the point, but roll it out in `warn` and `audit` first, as CloudCart did in month 7. For rules PSA can't express, such as "images only from `crcloudcart`", add Azure Policy for AKS; see [Chapter 8](#k8s-security).

## AKS vs ACA quick matrix

Mahesh's month 10 debate compared the platforms across 12 dimensions. The short version:

| Dimension | AKS | Azure Container Apps |
|---|---|---|
| **Kubernetes API access** | Full: any CRD, operator or controller | None; you work with apps, revisions and jobs |
| **Operational burden** | Upgrades, node pools, CNI, add-ons are yours | Platform-managed |
| **Scale to zero** | With KEDA, for pods; nodes need NAP or the autoscaler | Built in, per app |
| **Event-driven scaling** | KEDA add-on | KEDA built in |
| **Networking control** | Choose the CNI, network policy, egress path and IP plan | VNet integration and workload profiles; less fine-grained control |
| **Ingress** | Gateway API, AGC or your own | Built-in ingress with revisions and traffic splitting |
| **Identity** | Workload Identity per service account | Managed identity per app |
| **Stateful workloads** | StatefulSets with CSI disks | Not the place for databases; use managed services |
| **Special hardware and OS** | GPU pools, Windows pools, custom VM sizes | GPU workload profiles; Linux containers; check the current docs |
| **Service mesh and sidecars** | Istio through app routing, or your choice; native sidecars | Dapr built in; limited custom sidecars |
| **Cost model** | You pay for nodes whether busy or not | Pay per use on consumption, or dedicated workload profiles |
| **Team skills needed** | A platform team that knows Kubernetes | Developers who know containers |

Where CloudCart's workloads landed:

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

CloudCart's rule, in one line: **default to ACA for new workloads, and use AKS only on a written hard requirement, which is why core commerce stays on AKS and loyalty runs on ACA.** The full debate is [Chapter 11](#k8s-aks-vs-aca).

> 🔗 **Deep dive:** The wider compute choice across App Service, Functions, ACA and AKS is in [Services Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table), and the interview version is [Services interview · Q36 Azure Container Apps vs AKS](#services-interview-senior/h-q36-azure-container-apps-vs-aks-how-do-you-choose).

## Rules of thumb

**Images and containers**

1. A container is a process with namespaces for blinkers and cgroups for a budget. It shares the node's kernel.
2. Build in stages; ship only the runtime. A chiselled .NET image such as `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled` has no shell, no package manager and far fewer CVEs.
3. Smaller images scale out faster. Image size is an autoscaling setting, not only a security one.
4. Pin images by digest in production, and pull only from your own registry.
5. Root in a container isn't a breakout, but it's one bad setting away from one. Run as non-root, always.

**Cluster and nodes**

6. Never run production on the Free tier. No SLA means no SLA.
7. Separate the `system` pool and taint it. Your batch job shouldn't be able to evict CoreDNS.
8. Spread pools across zones, and spread pods with topology spread constraints. Zones don't help if every replica sits in one.
9. Upgrade little and often. A cluster two minor versions behind is a project; one patch behind is a Tuesday.
10. Upgrade the control plane first, then pools one at a time, with PodDisruptionBudgets in place.
11. Nobody's CI script should list every pod every second. The API server is shared by everything.

**Pods and rollouts**

12. Liveness checks the process. Readiness checks whether this pod can serve. Neither checks your database in a way that takes every pod down at once.
13. Slow starter? Use a startup probe, not a long `initialDelaySeconds`.
14. Every container gets CPU and memory requests. No exceptions; a LimitRange catches the forgetful.
15. Memory limit equals request on the money path. CPU limits on latency-sensitive services cost more than they save.
16. `CrashLoopBackOff` is a symptom. Read `logs --previous` and the exit code before touching anything.
17. Exit code 137 plus `OOMKilled` means memory. Exit code 137 without it means something waited too long to die.
18. Rollouts that drop connections need a `preStop` pause, SIGTERM handling and a grace period that covers both.
19. Every multi-replica service gets a PodDisruptionBudget. Every single-replica service gets a second replica first.

**Networking and ingress**

20. New clusters use Azure CNI Overlay with Cilium unless pods must be directly routable from the VNet.
21. kubenet retires on 2028-03-31. Plan the move now; you can't do it in a weekend.
22. Set `ndots` thoughtfully, or use fully qualified names with a trailing dot for external calls.
23. NGINX Ingress is legacy. New routes go on Gateway API.
24. Automate certificates, then alert on their expiry anyway.

**Secrets and security**

25. A Kubernetes Secret in Git is a password in Git. base64 is not encryption.
26. Pods get Azure access through Workload Identity, never through the node's identity or IMDS.
27. Humans authenticate with Entra ID. Disable local accounts. Admin rights through PIM, not by default.
28. Every application namespace enforces Pod Security `restricted`.
29. Start network policy with default-deny, then allow what each service needs. Egress too.
30. Images must be signed, and the cluster should refuse unsigned ones.

**Scaling and delivery**

31. Scale on the signal that predicts the work: queue depth for workers, not CPU.
32. KEDA scales pods in seconds; nodes still take minutes. Plan headroom or placeholders for known peaks.
33. Cap replicas at what your database's connection limit can survive.
34. If it isn't in Git, it isn't real. Flux reconciles; humans review pull requests.
35. Choose ACA when the team needs containers, not Kubernetes. Choose AKS when you need what only the Kubernetes API gives you, and have people to run it.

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
