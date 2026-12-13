---
title: Chapter 8 · Zero Trust AKS security and identity
track: Kubernetes and AKS
date: 2026-12-02
summary: How a month 7 pen test went from a shell in one pod to the node's identity, every other pod and cluster-admin, and how to close each door on AKS with Entra ID and local accounts off, Azure RBAC and Kubernetes RBAC at least privilege, Microsoft Entra Workload ID, blocked IMDS, default-deny network policies with Cilium and ACNS, Pod Security Admission restricted, Azure Policy, signed images, Defender for Containers and a private API server.
---

## In short

A Kubernetes cluster has two front doors and a lot of internal corridors.

- **Door one is the API server.** Anyone who can talk to it with enough rights can run any code on any node. Who gets in, and what they may do, is **authentication** (Microsoft Entra ID) and **authorisation** (Azure RBAC for Kubernetes or Kubernetes RBAC).
- **Door two is your own code.** Every pod runs software with bugs. Assume one of them will be exploited, and ask what that pod can reach: the node's identity through **IMDS**, every other pod across a flat network, the node itself through a privileged container, and Azure resources through whatever identity it holds.

Zero Trust on AKS means closing both doors and every corridor, layer by layer, so that one mistake isn't a breach:

1. **Identity for humans.** Entra ID integration, **local accounts disabled**, Azure RBAC role assignments at namespace scope, and nobody with standing cluster-admin. Check every claim with `kubectl auth can-i`.
2. **Identity for workloads.** **Microsoft Entra Workload ID**: each pod's service account gets a short-lived projected token, which Entra exchanges for an Azure token through a federated credential. No secrets, no node identity.
3. **Block IMDS from pods**, so the node's managed identity isn't everyone's identity.
4. **Default-deny network policies**, enforced by Cilium, then explicit allows. ACNS adds FQDN egress rules and L7 policy.
5. **Pod Security Admission `restricted`** on every app namespace, with a `securityContext` that runs as non-root, drops all capabilities, uses the runtime's seccomp profile and has a read-only root filesystem.
6. **Admission guardrails** with Azure Policy for AKS (Gatekeeper), including allowed registries and **signed images only**.
7. **Detection** with Defender for Containers, because prevention will miss something.
8. **A private API server**, through a private cluster or API server VNet integration, or at least authorised IP ranges.

Key facts to anchor on: Workload ID has been GA since 2023, and pod-managed identity is deprecated. Pod Security Admission has three levels (privileged, baseline, restricted) and three modes (enforce, audit, warn). Azure Network Policy Manager on Linux retires on **2028-09-30**, so new clusters should use Cilium. ACNS is a paid add-on.

> 🔗 **Deep dive:** this chapter applies the Security and Identity track to Kubernetes and doesn't re-teach it. Zero Trust principles, segmentation and mTLS are in [Chapter 5 · Zero Trust](#sec-zero-trust). Workload identity federation in full, including GitHub Actions, is in [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). Signing, SBOMs and the supply chain are in [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). Secrets themselves are in [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config).

## The cluster crisis

### Month 7, Monday 09:00: "assume I already have a shell"

**Shekhar Phadke**, CloudCart's security engineer, has been asking for a cluster pen test since month 3. In month 7, with the migration nearly done and the first external audit booked, **Mahesh Ranganathan** agrees. Shekhar scopes the test and runs it alongside an external pen-test firm, so that one tester knows the cluster and the others don't. The rules of engagement are simple and deliberately harsh: the testers start with an **interactive shell in one low-value pod**, as if an attacker had exploited a library bug. Shekhar picks `image-resizer`, a worker in the `catalog` namespace that turns supplier photos into thumbnails. It parses untrusted images all day, which makes it the most likely pod in the cluster to be exploited for real.

At 08:55 the third-floor meeting room smells of coffee and whiteboard marker. The big screen shows one terminal, its cursor blinking after `image-resizer-5c8f9b7d6-q2xlm:/app$`. "Health checks ask whether it works," Shekhar says. "Today we ask what it lets a stranger do." Mahesh asks one question: will the auditor arriving in six weeks read this report? Yes. The backups behind this cluster hold the order history of about 1.5 million customers.

They have four hours. They need one.

### What happened, minute by minute

```mermaid
timeline
  title Month 7, the pen test from one pod to the whole cluster
  section Monday morning
    09.00 : Shell in image-resizer in the catalog namespace
    09.06 : curl to IMDS returns a token for the kubelet identity
    09.11 : The token pulls every image in crcloudcart
    09.19 : The same identity reads a backup storage account
    09.34 : A port scan of the pod network finds checkout-api admin and Redis
    09.48 : Redis in the platform namespace answers with no password
  section Monday late morning
    10.05 : A log shipper DaemonSet runs privileged with the host root mounted
    10.20 : A developer laptop image holds an admin kubeconfig
    10.24 : cluster-admin, no Entra sign-in, no MFA
    10.40 : A privileged pod on a system node reads every mounted token there
```

*Nothing in this list needed a zero-day. Every step used something the cluster allowed by default or by a migration-week shortcut.*

Here's what each step exploited.

**09:06, IMDS.** From inside the pod, one of the testers ran:

```bash
curl -s -H "Metadata: true" \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/"
```

The Azure **Instance Metadata Service** answers any process on the VM, and with CloudCart's networking a pod's traffic to `169.254.169.254` left through the node. IMDS returned a token for the node pool's **kubelet identity**, the user-assigned managed identity the kubelet uses to pull images.

**09:11 and 09:19, the kubelet identity's rights.** The kubelet identity needs `AcrPull` on `crcloudcart`, and it had it, so the testers could pull every image in the registry, including internal tools with configuration baked in. Worse, in week 3 of the migration, a nightly backup job had failed with a 403. Someone had fixed it by granting the kubelet identity **Storage Blob Data Reader** on the backup storage account, "just until we sort out identities". That backup account held nightly exports of the catalog and order history.

**09:34 and 09:48, the flat network.** There were **no network policies**. Every pod could reach every other pod on every port. The testers found `checkout-api`'s internal admin port (meant only for the platform's own tools) and a Redis instance in the `platform` namespace that had no password because "it's only reachable inside the cluster".

**10:05, privileged containers.** A log shipper DaemonSet, installed from a vendor chart, ran with `privileged: true` and the node's root filesystem mounted at `/host`. They couldn't exec into it from their pod (its service account had no rights), so they logged it for the next step.

**10:20 and 10:24, cluster-admin for everyone.** In month 1, to unblock the migration, the platform team had bound the Entra group `sg-cloudcart-engineers` (all 40 engineers) to `cluster-admin`. Local accounts were also still enabled, so `az aks get-credentials --admin` returned a client-certificate kubeconfig that bypasses Entra entirely: no sign-in, no MFA, no Conditional Access, and no expiry worth mentioning. The testers found one in a laptop image the IT team keeps for re-imaging. Eleven engineers had one in `~/.kube/config`.

**10:40, game over.** With cluster-admin they created a pod with `privileged: true`, `hostPID: true` and a `hostPath` mount of `/`, pinned it to a system node, and read every projected service account token and Secret mounted on that node. At that point they owned the cluster.

```mermaid
flowchart LR
  A["Exploited pod<br/>image-resizer"] --> B["IMDS<br/>169.254.169.254"]
  B --> C["Kubelet managed identity<br/>token"]
  C --> D["Azure Container Registry<br/>pull every image"]
  C --> E["Azure Storage<br/>backup exports"]
  A --> F["Flat pod network"]
  F --> G["checkout-api<br/>admin port"]
  F --> H["Cache pod in platform<br/>no password"]
  I["Admin kubeconfig<br/>local account"] --> J["cluster-admin"]
  J --> K["Privileged pod<br/>host root mounted"]
  K --> L["Every token<br/>on the node"]
```

*Two independent paths: one from a compromised pod, one from a leaked admin credential. Either was enough.*

### The report

Shekhar's report on Tuesday, written with the firm, has five findings, each rated critical or high:

| # | Finding | What an attacker gets | Root cause |
|---|---|---|---|
| 1 | Any pod can call IMDS | the node pool's managed identity and all its Azure rights | default networking, identity over-granted in week 3 |
| 2 | No network policies | every pod, every port, including unauthenticated Redis | flat network by default |
| 3 | Every engineer is cluster-admin; local accounts enabled | full control, and a credential that bypasses Entra | a month 1 shortcut that became permanent |
| 4 | 23 of about 140 workloads run as root; 4 are privileged | node takeover from any of them | no Pod Security Admission, vendor chart defaults |
| 5 | Public API server, any image from any registry | attack surface from the internet, unverified code in the cluster | defaults, no admission policy |

He adds two observations: Defender for Containers isn't enabled, so the test produced no alerts at all, and the API server's audit logs aren't sent anywhere.

```mermaid
pie title Month 7, the 140 workloads by pod security posture
  "Restricted-compatible already" : 61
  "Baseline, needs small securityContext fixes" : 52
  "Runs as root" : 23
  "Privileged" : 4
```

*More than half were one securityContext block away from passing `restricted`. The other half needed real work.*

### The review

Mahesh chairs the review, and Shekhar opens it: "Nobody here did anything reckless. Every shortcut we used was taken to hit a migration date, and the cluster accepted all of them silently. That's what we're fixing."

**Sarita Paranjape**, who owns the clusters, takes the action list. **Govind Thakkar** owns the network policies, because he already owns the CNI and egress. **You** write the target design: a cluster where the same four-hour test ends at 09:06 with a refused connection.

## Under the hood

### Two doors and the request pipeline

Every action in Kubernetes, whether it's `kubectl apply` from a laptop, a controller creating pods, or a kubelet reporting status, is an HTTPS request to **kube-apiserver**. Each request passes through the same gates, in order:

1. **Authentication.** Who is this? A client certificate, a bearer token (an Entra token for humans, a service account token for pods) or another configured method.
2. **Authorisation.** May this identity do this verb on this resource in this namespace? Kubernetes RBAC, Azure RBAC for Kubernetes (through an authorisation webhook), or both.
3. **Mutating admission.** Webhooks and built-in plugins may *change* the object: inject a sidecar, add the Workload ID environment variables, set defaults.
4. **Schema validation**, then **validating admission.** Pod Security Admission, Gatekeeper (Azure Policy), image signature verification and other validating webhooks may *reject* the object.
5. **etcd.** Only then is the object stored, and controllers and the kubelet act on it.

```mermaid
flowchart LR
  REQ["kubectl or<br/>a controller"] --> AUTHN{"Authenticated?<br/>Entra token or<br/>SA token"}
  AUTHN -->|"no"| R401["401"]
  AUTHN -->|"yes"| AUTHZ{"Authorised?<br/>Azure RBAC or<br/>K8s RBAC"}
  AUTHZ -->|"no"| R403["403"]
  AUTHZ -->|"yes"| MUT["Mutating admission<br/>Workload ID webhook"]
  MUT --> VAL{"Validating admission<br/>PSA, Gatekeeper,<br/>signature check"}
  VAL -->|"reject"| RDENY["Denied with reason"]
  VAL -->|"allow"| ETCD["etcd<br/>object stored"]
```

*The API server's gates. Most of this chapter is about making the middle three stricter.*

The analogy is a hospital. Authentication is the badge at the front desk. Authorisation is which wards your badge opens. Admission is the pharmacist who checks every prescription before it's dispensed, even from a senior doctor, and refuses ones that break the rules. The network is the corridors, and IMDS is a cupboard in every ward with the ward's master key inside, unlocked.

**In plain English:** every change to a cluster is a request to the API server, which asks in a fixed order: who are you, may you do this, should the request be adjusted, and does it break any rules? Only what passes is stored, and only what's stored runs. Where the hospital analogy breaks: a badge is checked once at the door, but the API server checks **every request**.

#### Worked example: one bad pod, in month 7 and in month 8

The testers' final move at 10:40 was one `kubectl apply` of a pod with `privileged: true`, `hostPID: true` and a `hostPath` of `/`:

| Gate | Month 7 | Month 8 |
|---|---|---|
| Authentication | leaked admin client certificate: accepted | no admin credential exists; an Entra token with MFA is required |
| Authorisation | `cluster-admin`: allowed | Reader in `basket`: `403` |
| Validating admission | nothing installed: allowed | even a PIM-elevated admin hits PSA `restricted`: rejected, each violation listed |

Month 8 refuses the same request twice, independently: each gate assumes the one before it was fooled.

> **Boundary check:** this pipeline guards the API server and nothing else. Pod-to-pod traffic, a pod calling IMDS and a pod calling Azure never pass through it, which is exactly how the 09:06 path walked round it.

**Edge cases and exceptions:**

- **Reads skip admission.** `get`, `list` and `watch` meet authentication and authorisation only, so no admission policy can stop someone with `list secrets` reading them. Only RBAC can.
- **Webhooks can be down.** An unreachable webhook either blocks every matching write or lets everything through, depending on its `failurePolicy`. PSA is built into the API server, so it has no such gap.

### Authentication: Entra ID in, local accounts out

With **AKS-managed Microsoft Entra integration**, humans authenticate to the cluster with Entra. Their kubeconfig doesn't contain a secret. Instead it calls **kubelogin**, an exec credential plugin, which gets an Entra access token for the AKS server application (interactively, with the Azure CLI's login, with a managed identity or with workload identity in a pipeline). `kubectl` sends that token, and the API server validates it. Because the token comes from Entra, everything Entra enforces applies: MFA, Conditional Access (compliant device, location), sign-in risk, account disablement and sign-in logs.

**Local accounts** are the escape hatch. Every AKS cluster can issue a **cluster admin credential** based on a client certificate. It isn't an Entra identity, so none of the above applies, and anyone holding the file is cluster-admin. With `--disable-local-accounts`, AKS stops issuing it, and `az aks get-credentials --admin` fails. Disabling local accounts is the single most important line in this chapter, because it makes Entra the only way in.

```mermaid
sequenceDiagram
  participant Dev as Engineer laptop
  participant KL as kubelogin exec plugin
  participant E as Microsoft Entra ID
  participant API as AKS kube-apiserver
  participant AZ as Azure RBAC authorisation webhook
  Dev->>KL: kubectl get pods -n basket needs a token
  KL->>E: token request, MFA and Conditional Access apply
  E-->>KL: access token for the AKS server app, short-lived
  KL-->>Dev: token returned to kubectl, cached until expiry
  Dev->>API: GET pods in basket with Bearer token
  API->>API: validate token signature, issuer, audience
  API->>AZ: may this user list pods in namespace basket
  AZ-->>API: allowed by role assignment at namespace scope
  API-->>Dev: 200 pod list
```

*An Entra-authenticated request with Azure RBAC. Nothing on the laptop is a long-lived secret.*

For pipelines, the same flow works with a federated identity: the pipeline signs in to Azure with workload identity federation and kubelogin converts that into a cluster token. The pipeline side is covered in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

**In plain English:** with Entra integration, the cluster's "who are you?" is answered by the company's identity system, with all its rules. A local account is a second answer that skips them.

**The everyday analogy:** a hotel where reception issues key cards it can cancel at any moment. A local account is the brass master key the builders left under the doormat, which nobody signs for and nobody can cancel. `--disable-local-accounts` doesn't hide the brass key better; it changes the locks so no brass key fits. Where the analogy breaks: a cancelled card fails at the next door, but an Entra token stays valid until it expires, typically within the hour.

#### Worked example: an engineer leaves on a Friday

Illustrative. An engineer leaves at 17:00 and their Entra account is disabled at 17:05. **In month 7**, an admin kubeconfig they once downloaded still works on Saturday, from anywhere, and no sign-in log records it. **In month 8**, kubelogin can't get a new token; the last one expires within about 60 to 90 minutes of issue, and authorised IP ranges mean it doesn't work from home anyway.

> **Boundary check:** Entra integration covers humans and pipelines, not service accounts or the kubelet, and it can't recall a token already issued. Disabling local accounts closes the bypass; it doesn't shorten a stolen token's life, which is why the API server's network exposure still matters.

**Edge cases and exceptions:**

- **Cached tokens outlive group changes.** Removing someone from `sg-basket-squad` doesn't touch the token in their kubelogin cache. See [Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes).
- **Admin files downloaded earlier.** Check the current AKS docs on whether disabling local accounts invalidates certificates already issued. If in doubt, rotate the cluster certificates (`az aks rotate-certs`, disruptive, so plan a window) and prove it with one of the eleven old files.

### Authorisation: Kubernetes RBAC and Azure RBAC for Kubernetes

**Kubernetes RBAC** has four objects:

- A **Role** grants verbs (`get`, `list`, `watch`, `create`, `update`, `patch`, `delete`) on resources (`pods`, `deployments`, `secrets`) in **one namespace**.
- A **ClusterRole** grants the same kinds of rights cluster-wide, or on cluster-scoped resources such as nodes and namespaces. It can also be used as a reusable template in many namespaces.
- A **RoleBinding** grants a Role or ClusterRole to subjects **in one namespace**.
- A **ClusterRoleBinding** grants a ClusterRole to subjects **in every namespace**.

Subjects are users, groups (with Entra integration, the group's **object ID**) and service accounts. RBAC is **allow-only and additive**: there are no deny rules, and a subject's rights are the union of every binding that names it.

**Azure RBAC for Kubernetes authorisation** moves the same decisions into Azure. You assign Azure roles to Entra users and groups at the scope of the cluster or of a single namespace (`<cluster resource ID>/namespaces/basket`), and an authorisation webhook checks those assignments on every request. Four built-in roles cover most needs:

| Built-in role | Roughly equivalent to | Typical holder at CloudCart |
|---|---|---|
| Azure Kubernetes Service RBAC Reader | view in a namespace, no Secrets | developers in other squads' namespaces |
| Azure Kubernetes Service RBAC Writer | edit most objects in a namespace, no Roles or bindings; but it can read Secrets and run pods as any service account there, so it can reach that account's rights | a squad's own namespace, in non-production |
| Azure Kubernetes Service RBAC Admin | admin in a namespace, including Roles | the squad lead, through PIM |
| Azure Kubernetes Service RBAC Cluster Admin | cluster-admin | break-glass only, through PIM |

Separately, an identity needs **Azure Kubernetes Service Cluster User Role** to download the (secret-free) kubeconfig at all. The old **Cluster Admin Role**, which downloads the local admin credential, becomes irrelevant once local accounts are disabled.

When both are enabled, a request is allowed if **either** Kubernetes RBAC or Azure RBAC allows it, so in practice the effective rights are the union. Check the current AKS docs for the exact evaluation behaviour on your version, but design as if it were a union: a forgotten ClusterRoleBinding to `cluster-admin` defeats every careful Azure role assignment.

| | Kubernetes RBAC | Azure RBAC for Kubernetes |
|---|---|---|
| Where grants live | in the cluster, as YAML | in Azure, as role assignments |
| Managed with | GitOps, `kubectl` | Bicep, Terraform, the portal, PIM |
| Just-in-time access | not built in | PIM eligible assignments with approval and expiry |
| Audit | Kubernetes audit log | Azure Activity log plus Kubernetes audit log |
| Custom rights | any Role you can write | custom Azure roles with data actions |
| Service accounts | yes | no, pods still use Kubernetes RBAC |
| Works across a fleet | per cluster | management group or subscription scope |

CloudCart's rule: **humans through Azure RBAC, workloads through Kubernetes RBAC.** Humans then sit in the same access reviews and PIM workflows as the rest of Azure. Workloads need service accounts, which only Kubernetes RBAC understands.

> 🔗 **Deep dive:** Azure RBAC itself, PIM and custom roles are covered in [RBAC in one page](#az-governance-policy/h-rbac-in-one-page) and [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll). Just-in-time access in Zero Trust terms is in [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).

**In plain English:** once the cluster knows who you are, authorisation decides what you may touch. Kubernetes and Azure each keep a list of grants, and your rights are everything either list gives you, added together.

**The everyday analogy:** a keyring filled from two cabinets. There are no "anti-keys", so the only way to know what someone can open is to count every key from both cabinets. Where the analogy breaks: a real key opens one door, but some Kubernetes keys can be used to cut more keys, as the next section shows.

#### Worked example: Bhaskar's keyring, the morning before the clean-up

Bhaskar Joglekar holds, illustratively: Cluster User Role, Reader on `namespaces/basket`, PIM-eligible Writer on `basket`, and, through the engineers group, the month 1 `engineers-cluster-admin` binding. While that last key exists, the union is `cluster-admin`, and `kubectl auth can-i '*' '*' --all-namespaces --as=probe --as-group=<engineers-group-object-id>` says `yes`. Once Sarita deletes the binding (section 2 of the production YAML), it says `no`.

> **Boundary check:** RBAC decides which API verbs you may use, not what the objects you create may do. What a pod may ask for is admission's job, and RBAC knows nothing about time, approval or reason. That's what PIM adds on the Azure side.

**Edge cases and exceptions:**

- **Groups are object IDs, not names.** A Kubernetes RoleBinding naming `sg-basket-squad` by display name binds nobody, silently. Azure role assignments resolve names for you.
- **Aggregated ClusterRoles grow on their own.** `admin`, `edit` and `view` absorb rules from any ClusterRole carrying the matching aggregation label, so an operator install can quietly widen `edit`. Re-read it after each one.

> **Mini-challenge:** to neutralise the month 1 binding quickly, someone proposes leaving the ClusterRoleBinding in place but removing every Azure role assignment the engineers group holds on the cluster. Does that close finding 3?

<details><summary>Answer</summary>

No. A request is allowed if **either** authoriser says yes, and the ClusterRoleBinding still says yes to everything; Kubernetes RBAC has no deny rule to cancel it. Delete the binding, then prove it with `kubectl auth can-i`.

</details>

### The permissions that are secretly admin

Least privilege in Kubernetes is harder than it looks, because several ordinary-sounding rights are equivalent to much bigger ones:

- **`create` on `pods`** (or on anything that creates pods: Deployments, Jobs, CronJobs, DaemonSets) in a namespace lets you run as **any service account in that namespace** and mount any Secret there. If that namespace allows privileged pods, it's node root.
- **`get` or `list` on `secrets`** reads every secret in scope. `list` returns the values too, not just the names.
- **`pods/exec`** and **`pods/attach`** give a shell in someone else's container, with its identity.
- **`escalate`, `bind` and `impersonate`** let you grant yourself rights or act as someone else.
- **`nodes/proxy`** reaches the kubelet API directly, around most admission controls.
- **`update` on `validatingwebhookconfigurations`** can switch off your guardrails.

That's why "developers have Writer on their own namespace" is reasonable in development and too much in production. In production, CloudCart's squads get **Reader** on their own namespaces, deploy only through GitOps ([Chapter 10 · GitOps continuous delivery with Flux and Argo CD](#k8s-gitops)), and request **Writer** through PIM for an hour when they need to debug.

**In plain English:** some small-sounding rights let you obtain bigger ones, so ask what someone could build with a right, not what it lets them read.

**The everyday analogy:** in a hotel, "may enter the housekeeping store" sounds harmless until you notice the spare master cards are kept there. `create pods` is the housekeeping store: it reveals nothing itself, but it's where every service account's identity in the namespace can be picked up.

#### Worked example: Writer on checkout, three steps to the orders queue

Illustrative. With standing Writer on `checkout` and a compromised laptop, an attacker creates a Deployment with `serviceAccountName: order-worker` and the Workload ID label. The pod needs no special powers, so PSA admits it. The webhook injects `order-worker`'s token, and Entra exchanges it for `id-order-worker-prod`:

```mermaid
flowchart LR
  W["Standing Writer<br/>on checkout"] --> D["New Deployment<br/>serviceAccountName order-worker"]
  D --> WH["Workload ID webhook<br/>injects the token"]
  WH --> E["Microsoft Entra ID"]
  E --> Q["Service Bus<br/>receive from orders"]
```

*No exploit and no bug: one ordinary right, used exactly as designed. Only image rules (approved registry, signed images) make it harder.*

> **Boundary check:** "secretly admin" stops at the namespace. `create pods` in `checkout` reaches `checkout`'s service accounts, not `basket`'s, which is why one service account and one identity per service caps the spread. PSA then caps what the new pods may ask for, so namespace-admin doesn't become node root.

**Edge cases and exceptions:**

- **The Writer role admits it.** The AKS docs for Azure Kubernetes Service RBAC Writer warn that it allows reading Secrets and running pods as any service account in the namespace (check the current description). Read the earlier table's "edit" row with that in mind.
- **`patch` on a Deployment is `create pods` in disguise,** because a new pod template can name any service account. If a team only scales, grant `deployments/scale`.

### Checking rights with kubectl auth can-i

`kubectl auth can-i` asks the API server's real authoriser, so a specific question ("can I delete pods in checkout?") reflects every binding and, with Azure RBAC, every role assignment. `--list` is weaker: with a webhook authoriser such as Azure RBAC it can show only what Kubernetes RBAC grants, so treat its output as incomplete and ask specific questions for anything that matters. Use it for yourself, and with impersonation (which itself needs the `impersonate` right, so it's a platform-admin tool) to check others:

```bash
# Can I delete deployments in basket?
kubectl auth can-i delete deployments -n basket

# Everything I can do in checkout.
kubectl auth can-i --list -n checkout

# Can the image-resizer service account read secrets? It should say no.
kubectl auth can-i get secrets -n catalog --as=system:serviceaccount:catalog:image-resizer

# Can members of the engineers group do anything, anywhere? This is the month 7 finding.
kubectl auth can-i '*' '*' --all-namespaces --as=probe --as-group=<engineers-group-object-id>

# Who is bound to cluster-admin today?
kubectl get clusterrolebindings -o json | jq -r '.items[] | select(.roleRef.name=="cluster-admin") | "\(.metadata.name): \([.subjects[]? | .kind + "/" + .name] | join(", "))"'
```

Put the last two in a scheduled job. The month 1 `cluster-admin` binding survived six months because nothing asked.

**In plain English:** instead of reading YAML and guessing, ask the cluster's own decision-maker whether an identity may do something. It's trying the key card in the lock rather than reading the key ledger, without the door ever opening.

> **Boundary check:** `can-i` answers authorisation only. A `yes` to `create pods` doesn't mean a given pod will be admitted; `kubectl apply --dry-run=server` runs admission without storing anything.

**Edge cases and exceptions:**

- **`--list` can be incomplete with Azure RBAC.** It relies on a rules review that only the built-in RBAC authoriser answers fully, so rights from Azure role assignments may be missing. Specific questions are checked against both authorisers; for humans, ask specific questions or list role assignments on the cluster scope.
- **A `no` to `'*' '*'` isn't a clean bill of health.** It's `yes` only for wildcard grants, so check the secretly-admin verbs one by one.

### Workload identity: how a pod proves who it is

Humans now prove who they are with Entra. Pods need the same, without a password. The Security track explains workload identity federation in general: Entra trusts a short-lived token signed by another issuer, matched by a **federated identity credential** on a user-assigned managed identity or an app registration. Here's what Kubernetes contributes, piece by piece.

**1. The cluster becomes an OIDC issuer.** With `--enable-oidc-issuer`, AKS publishes a public OpenID Connect discovery document and the public keys (JWKS) that the API server uses to sign service account tokens. Anyone, including Entra, can fetch those keys and verify a token's signature. The private signing key never leaves the control plane.

**2. The kubelet asks for a projected service account token.** A pod that opts in gets a **projected volume** of type `serviceAccountToken`. The kubelet calls the API server's **TokenRequest** API to get a JWT for that pod's service account, with:

- `iss`: the cluster's OIDC issuer URL;
- `sub`: `system:serviceaccount:<namespace>:<service account>`, for example `system:serviceaccount:basket:basket-api`;
- `aud`: `api://AzureADTokenExchange`;
- `exp`: a short lifetime, typically an hour;
- a binding to the pod object, so the token stops being valid when the pod is deleted.

The kubelet writes it to a file in the pod and **refreshes it before it expires** (it rotates once most of the lifetime has passed). This is very different from the old long-lived service account token Secrets, which never expired and lived in etcd.

**3. A mutating webhook wires it up.** The Workload ID add-on (`--enable-workload-identity`) runs a mutating admission webhook. For pods labelled `azure.workload.identity/use: "true"` whose service account is annotated with a client ID, it injects the projected token volume and four environment variables: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_FEDERATED_TOKEN_FILE` and `AZURE_AUTHORITY_HOST`.

**4. Entra exchanges the token.** The Azure SDK's `WorkloadIdentityCredential` reads the file and sends it to Entra's token endpoint as a **client assertion** in a client credentials grant. Entra fetches the cluster's public keys, checks the signature, and looks for a federated credential on the managed identity whose **issuer, subject and audience match exactly**. If one does, Entra returns an access token for the requested resource, such as Key Vault, Service Bus or Azure Database for PostgreSQL.

```mermaid
sequenceDiagram
  participant KL as kubelet on apps-3
  participant API as kube-apiserver, OIDC issuer
  participant P as Pod basket-api
  participant E as Microsoft Entra ID
  participant MI as id-basket-api-prod, user-assigned
  participant SB as Service Bus namespace
  KL->>API: TokenRequest for SA basket-api, audience api AzureADTokenExchange, bound to the pod
  API-->>KL: signed JWT, sub system serviceaccount basket basket-api, expires in about an hour
  KL->>P: write token to the projected volume, refresh before expiry
  P->>E: client credentials grant, client_id of MI, client_assertion the projected JWT
  E->>API: fetch OIDC discovery document and JWKS, cached
  E->>MI: find a federated credential with matching issuer, subject and audience
  MI-->>E: match found
  E-->>P: access token for Service Bus, short-lived
  P->>SB: send to queue orders with Bearer token
  SB-->>P: accepted, RBAC Azure Service Bus Data Sender
```

*Kubernetes signs who the pod is. Entra decides what that identity may do. No secret is stored anywhere.*

Three design consequences follow.

- **The namespace and service account are now part of your Azure security boundary.** Anyone who can create a pod with service account `basket-api` in `basket` can act as `id-basket-api-prod`. That's another reason `create pods` is a powerful right, and why each service gets its own service account and its own managed identity.
- **One identity per service per environment**, with data-plane roles at the narrowest scope. Not one identity for the namespace, and never the kubelet identity.
- **Pod-managed identity is gone.** The old AAD Pod Identity add-on intercepted IMDS calls from pods. It was deprecated, and Workload ID replaces it. Migrate anything still using it, and check the current docs for the final removal date.

> 🔗 **Deep dive:** the federated credential fields, the C# credential choice and the Bicep for the identity are in [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential). Chapter 6 uses the same identity for Key Vault CSI in [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config).

**In plain English:** a pod proves who it is to Azure without a password. Kubernetes gives it a short-lived signed note saying "service account X in namespace Y"; Entra checks the signature against the cluster's published keys, finds the matching entry you set up, and swaps the note for an Azure token.

**The everyday analogy:** a hospital wristband. The ward prints one for each patient under the ward's stamp, and the pharmacy, which has never met the patient, trusts the stamp and its list of who may collect what. Where the analogy breaks: a wristband is fastened to a person, but the token is a file, and a file can be copied.

#### Worked example: what order-worker does at 07:00

Illustrative timings. At 07:00:01 the kubelet writes a token for `system:serviceaccount:checkout:order-worker`, valid for about an hour. At 07:00:03 `WorkloadIdentityCredential` sends it to Entra, which matches `aks-checkout-order-worker` on `id-order-worker-prod` and returns a Service Bus token. The kubelet refreshes the file at around 80% of the lifetime. At 09:30 a rollout deletes the pod; the API server rejects its old token, but Entra doesn't know.

> **Boundary check:** Workload ID removes stored secrets, not **bearer tokens**. Entra checks issuer, subject, audience, signature and expiry; it can't ask whether the pod still exists. A token copied from a compromised pod can be exchanged from anywhere until it expires. Short lifetimes, narrow roles and PSA limit the damage.

**Edge cases and exceptions:**

- **One typo, silence until runtime.** A federated credential for `...:checkout:orders-worker` deploys cleanly and fails at the first Azure call with `AADSTS70021` (no matching federated identity record). Generate the subject from one variable shared by the identity's IaC and the ServiceAccount.

> **Mini-challenge:** in a DR rehearsal, Sarita builds `aks-cloudcart-prod-weu` from the same GitOps repo. Every pod passes readiness, then `order-worker` logs `AADSTS70021` on its first Service Bus call. The YAML is identical. What's missing?

<details><summary>Answer</summary>

A federated credential for the DR cluster's issuer. Subject and audience match, but the new cluster publishes a different OIDC issuer URL. Add a second credential per identity, in the same IaC as the identity (each identity has a small limit on them; check the docs), and add "can every identity get a token?" to the DR smoke test, because readiness probes don't exercise the Azure token path.

</details>

### IMDS: the unlocked cupboard in every ward

The **Azure Instance Metadata Service** lives at `169.254.169.254`, a link-local address reachable only from inside the VM. It requires a `Metadata: true` header and rejects requests carrying `X-Forwarded-For`, which stops naive server-side request forgery. It hands out tokens for **every managed identity assigned to the VM**. On an AKS node that includes the kubelet identity, and possibly others that someone attached to the scale set.

The trouble is that "inside the VM" includes every pod on it. Pod traffic to `169.254.169.254` is routed through the node, so IMDS can't tell a pod from the kubelet. The anti-SSRF header checks don't help either, because an attacker with a shell sets whatever headers they like.

Close it in three layers:

1. **Block the route.** A network policy that denies egress to `169.254.169.254/32` for every pod that isn't on the host network. With Cilium this is a normal egress rule (shown later). AKS has also offered a cluster-level option to restrict IMDS access from non-host-network pods; check the current docs for its status and flag names before relying on it. Pods that run on the host network, such as some system add-ons, are unaffected, which is why they need extra scrutiny.
2. **Shrink the prize.** The kubelet identity gets `AcrPull` on `crcloudcart` and nothing else. The week 3 storage role is removed. No other identities are attached to node scale sets. Add-ons that need Azure rights get their own identities.
3. **Remove the need.** Workloads use Workload ID, which never touches IMDS. After the fix, a pod has no legitimate reason to call `169.254.169.254` at all, so blocking it breaks nothing you care about.

> **Watch out!** Before you block IMDS cluster-wide, list what calls it. Old SDK versions, pod-managed identity leftovers and some third-party agents expect it. Run the policy in audit or observe-only mode first (Cilium's Hubble flow logs, part of ACNS observability, show who talks to `169.254.169.254`), fix the callers, then enforce.

**In plain English:** IMDS hands the VM's identity tokens to anything inside the VM, and on AKS that includes every pod. The heading's cupboard, carried on: the `Metadata: true` header is a "staff only" sign on the door. The fix is a lock (the network block), a cupboard with one small key left in it (`AcrPull` only), and staff who no longer need it (Workload ID).

#### Worked example: the 09:06 curl, before and after

| | Month 7 | Month 8 |
|---|---|---|
| The `curl` from a pod | a token for the kubelet identity | no answer; the flow logs record the drop |
| If the block slips, as it did on one pod | the same token | a token that can only pull images |
| Who notices | nobody | Defender alerts on a pod requesting an IMDS token |

The middle row is what Shekhar's month 8 retest actually hit: the prize was small and the alarm rang.

> **Boundary check:** the block protects the node's identity from ordinary pods. It does nothing about host-network pods or code on the node itself, and it doesn't affect Workload ID tokens, which come from a file. As for the header, it stops naive SSRF, where an attacker can only make the app fetch a URL; with a shell, the attacker sets any header they like.

**Edge cases and exceptions:**

- **Don't confuse it with `168.63.129.16`,** the Azure platform address for DNS and health probes. CoreDNS forwards to it; block it by mistake and name resolution fails cluster-wide.
- **The cluster-wide rule covers `kube-system` too,** because `endpointSelector: {}` selects every non-host-network pod. Exclude a genuine add-on by label rather than weakening the rule.

### Network policy: from open-plan office to keycard doors

Kubernetes networking is flat by design: every pod can reach every other pod's IP, across namespaces and nodes. That's the open-plan office. [Chapter 4 · Kubernetes networking and Azure CNI deep dive](#k8s-networking) explained how Azure CNI Overlay and Cilium route those packets. Network policy is how you add doors.

A **NetworkPolicy** is namespaced YAML that selects pods by label and lists who may talk to them (ingress) and whom they may talk to (egress). The rules work like this:

- **A pod with no policy selecting it is open** in both directions. That's the default, and it's what Shekhar found.
- **Once any policy selects a pod for a direction, that direction becomes deny-by-default** for the pod, and only traffic matching some policy's allow rules gets through.
- **Policies are additive allow lists.** There's no "deny" in a standard NetworkPolicy, and the order of policies doesn't matter.
- Peers are selected by **pod labels**, **namespace labels** (every namespace has `kubernetes.io/metadata.name`) or **IP blocks** (with `except` for carve-outs).
- **DNS is egress too.** A default-deny egress policy blocks DNS until you allow UDP and TCP port 53 to CoreDNS in `kube-system`. That's the most common first-day breakage.

The pattern is always the same: **default-deny in every app namespace, then one small policy per real flow.**

```mermaid
flowchart LR
  subgraph gw["Gateway namespace"]
    GWP["Gateway API<br/>data plane"]
  end
  subgraph basket["basket"]
    BA["basket-api"]
  end
  subgraph checkout["checkout"]
    CA["checkout-api"]
  end
  subgraph ks["kube-system"]
    DNS["CoreDNS"]
  end
  IMDS["IMDS<br/>169.254.169.254"]
  FW["Azure Firewall<br/>egress"]
  GWP -->|"allow 8080"| BA
  GWP -->|"allow 8080"| CA
  CA -->|"allow 8080"| BA
  BA -->|"allow 53"| DNS
  CA -->|"allow 53"| DNS
  BA -.->|"denied"| IMDS
  BA -->|"allow 443 to Azure services"| FW
```

*Default-deny, then explicit doors. Solid arrows are allowed; everything else, including IMDS, is refused.*

**Who enforces it.** A NetworkPolicy is only a wish until a **network policy engine** enforces it. AKS offers three, and you choose when you create the cluster:

| Engine | How it enforces | Status on AKS | Notes |
|---|---|---|---|
| **Cilium** (Azure CNI Powered by Cilium) | eBPF programs attached to each pod's network interface, identity-based | GA, the AKS Automatic default | scales well, adds CiliumNetworkPolicy, required for ACNS FQDN filtering |
| **Calico** | iptables or eBPF, depending on mode | supported | mature, its own policy CRDs, open-source or commercial tiers |
| **Azure Network Policy Manager (NPM)** | iptables and ipsets | **Linux NPM retires 2028-09-30** | don't choose it for new clusters, plan a migration |

**Why eBPF matters.** iptables-based enforcement turns policies into long chains of rules that every packet walks. With thousands of pods and policies, rule updates get slow and the chains get long. Cilium compiles policy into small eBPF programs in the kernel, keyed on a numeric **security identity** derived from pod labels rather than IP addresses. A packet's identity is looked up once in a hash map, and the allow or deny decision is a constant-time lookup instead of a chain walk. When a pod is rescheduled with a new IP, its identity doesn't change, so the policy doesn't need rewriting. Chapter 4 covers the eBPF datapath; the point here is that policy enforcement stays fast and predictable as CloudCart grows.

```mermaid
flowchart TB
  PKT["Packet from basket-api<br/>to checkout-api"] --> HOOK["eBPF program on<br/>the pod interface"]
  HOOK --> ID["Look up source<br/>security identity"]
  ID --> MAP{"Policy map:<br/>identity, port,<br/>direction allowed?"}
  MAP -->|"yes"| FWD["Forward to<br/>destination pod"]
  MAP -->|"no"| DROP["Drop and record<br/>a flow log entry"]
```

*Cilium enforcement in one lookup. Compare a walk through hundreds of iptables rules per packet.*

**ACNS: FQDN egress, L7 policy and flow logs.** Standard NetworkPolicy works on IPs and ports. That's awkward for egress to things like `api.payments-provider.example` whose IPs change daily. **Advanced Container Networking Services (ACNS)**, a paid add-on for Cilium clusters, adds:

- **FQDN filtering**: a CiliumNetworkPolicy with `toFQDNs` allows egress to named domains. Cilium's DNS proxy watches the pod's DNS answers and opens the right IPs for their TTL. FQDN filtering requires Cilium.
- **L7 policy**: rules on HTTP method and path (and other protocols, check the docs), such as "`order-worker` may `POST /internal/reserve` on `checkout-api`, and nothing else".
- **Observability**: flow logs and metrics through Hubble, which is how you see what a policy will block before you enforce it.

Check the current docs for which ACNS features are GA and their pricing. FQDN rules in the cluster don't replace **Azure Firewall** at the VNet edge. CloudCart uses both: the cluster says which *pod* may reach which domain, and the firewall says what may leave the VNet at all, and logs it.

> 🔗 **Deep dive:** egress through a hub firewall with user-defined routes is in [Hub-spoke topology](#az-hub-spoke), and segmentation as a Zero Trust control in [NSGs, ASGs and segmentation](#sec-zero-trust/h-nsgs-asgs-and-segmentation). Whether you need mTLS on top of network policy is discussed in [mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill).

**In plain English:** a network policy is a guest list for a group of pods: who may call them, and whom they may call.

The heading's analogy, finished: the morning after the keycard doors go in, someone always finds the kitchen locked, and in Kubernetes the kitchen is DNS. Where it breaks: a keycard checks who you are, while a NetworkPolicy checks where a packet came from, so it can't tell a compromised sidecar from the app in the same pod.

#### Worked example: the Redis in platform, before and after

Govind's month 8 rollout for `platform` (illustrative detail): two weeks of Hubble flow logs showed only `basket-api` and `checkout-api` connecting to Redis on 6379. He applied `default-deny` and `allow-dns`, then one ingress rule for those two callers. The retest from `image-resizer` hung, with a policy drop in the flow logs. Redis got authentication anyway: network policy is a layer, not an authentication scheme.

> **Boundary check:** NetworkPolicy works at L3/L4 on pod addresses and ports. It doesn't authenticate, encrypt or see HTTP paths (that's ACNS L7), and it doesn't cover host-network pods. The VNet edge is the firewall's and the NSGs' job.

**Edge cases and exceptions:**

- **Traffic from the pod's own node is allowed** by the Kubernetes spec, whatever the policies say. That's why kubelet probes survive default-deny.
- **Labels are now a security boundary.** Anyone who can create a pod labelled `app: basket-api` in `basket` passes Redis's rule, which is the secretly-admin list again.

Govind's first draft of the `checkout-api` half of that rule, meant as "only `checkout-api` pods in `checkout`":

```yaml
ingress:
  - from:
      - namespaceSelector:
          matchLabels: { kubernetes.io/metadata.name: checkout }
      - podSelector:
          matchLabels: { app: checkout-api }
    ports:
      - { protocol: TCP, port: 6379 }
```

> **Mini-challenge:** spot the bug. Who can reach Redis on 6379?

<details><summary>Answer</summary>

The dash before `podSelector` makes two separate peers joined by OR: **every** pod in `checkout`, **or** any pod labelled `app: checkout-api` in `platform`, the policy's own namespace. Remove that dash so both selectors sit in one element, meaning "pods with this label in that namespace". The `allow-dns` policy in section 6 uses that AND form on purpose.

</details>

### Pod Security Admission: the building regulations

A container is a Linux process with namespaces and cgroups around it, as [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers) showed. Those walls are thin if the process runs as root with every capability, can call any system call, and can mount the host's filesystem. **Pod Security Admission (PSA)** is a built-in validating admission controller that refuses pods which ask for those powers.

PSA has three **levels**, each a fixed set of checks maintained upstream:

| Level | What it allows | Use for |
|---|---|---|
| **privileged** | anything | system namespaces with trusted infrastructure only |
| **baseline** | blocks the known escalations: privileged containers, host namespaces, `hostPath`, host ports, added dangerous capabilities | a stepping stone, or third-party software that can't yet meet restricted |
| **restricted** | baseline plus: must run as non-root, must set `allowPrivilegeEscalation: false`, must drop ALL capabilities (only `NET_BIND_SERVICE` may be added back), seccomp must be `RuntimeDefault` or `Localhost`, limited volume types | every application namespace |

And three **modes**, set per namespace with labels:

- `enforce`: reject violating pods;
- `audit`: allow but record in the API server audit log;
- `warn`: allow but show the user a warning.

You can set different levels per mode. CloudCart's rollout was `enforce: baseline` plus `warn: restricted` and `audit: restricted` everywhere for two weeks, which listed every workload that would fail, then `enforce: restricted` namespace by namespace. Pinning `enforce-version` to a Kubernetes minor (for example `v1.37`) stops an upgrade from silently tightening the rules.

One important detail: PSA checks **pods**, and a Deployment's pods are created by a controller. If a Deployment's template violates `enforce`, the Deployment is accepted but its ReplicaSet can't create pods, and you find out from events rather than from `kubectl apply`. The `warn` mode is what gives you the message at apply time.

**What each securityContext field defends against.** `restricted` requires most of these. `readOnlyRootFilesystem` it doesn't, but CloudCart's standard does.

| Field | What it stops | Linux mechanism |
|---|---|---|
| `runAsNonRoot: true`, `runAsUser: 10001` | a process running as UID 0, which owns files and is root on the host if it escapes | user IDs |
| `allowPrivilegeEscalation: false` | setuid binaries and similar tricks gaining more rights than the parent | the `no_new_privs` flag |
| `capabilities: drop: ["ALL"]` | the slices of root a container gets by default, such as `NET_RAW` (spoofed packets) and `CHOWN` | Linux capabilities |
| `seccompProfile: RuntimeDefault` | rarely needed system calls that kernel exploits rely on | seccomp syscall filtering |
| `readOnlyRootFilesystem: true` | attackers dropping tools or changing binaries in the image | a read-only mount of the container root |
| `privileged: false` (the default) | full device access and every capability, effectively host root | all of the above, switched off |
| no `hostPath`, `hostPID`, `hostNetwork` | seeing and touching the node's files, processes and network | sharing the host's namespaces |
| `automountServiceAccountToken: false` | a stolen pod also yielding a Kubernetes API token | not mounting the legacy token |

```mermaid
mindmap
  root((Pod hardening))
    Identity
      runAsNonRoot
      runAsUser 10001
      own service account
      no automounted API token
    Privilege
      allowPrivilegeEscalation false
      drop ALL capabilities
      never privileged
    Kernel surface
      seccomp RuntimeDefault
      AppArmor default
      user namespaces where supported
    Filesystem
      readOnlyRootFilesystem
      emptyDir for tmp
      no hostPath
    Host isolation
      no hostNetwork
      no hostPID or hostIPC
      no host ports
```

*Each branch removes a different kind of escape route. Together they turn "root in the container" back into "a process in a box".*

Two newer mechanisms are worth knowing about. **User namespaces** (`hostUsers: false`) map root inside the container to an unprivileged UID on the host, which blunts many escapes; support has been maturing over recent Kubernetes releases, so check the current status for your AKS version and node OS. **AppArmor** profiles on Ubuntu nodes and SELinux on Azure Linux add mandatory access control under the container runtime's defaults.

> **Aha!** `readOnlyRootFilesystem` breaks more apps than any other field, and the fix is nearly always one `emptyDir` mounted at `/tmp`. .NET writes to `/tmp` for some diagnostics and data protection keys, and Node.js tools often cache there. Chiseled .NET images (`mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`) already run as non-root with no shell, which makes `restricted` an easy pass.

**In plain English:** PSA refuses any new pod that asks for dangerous powers, using one of three fixed rulebooks chosen per namespace.

The heading's building regulations fit well: `privileged` is a field with no rules, `baseline` is "no obvious death traps", `restricted` is a modern code. Where the analogy breaks: a house is inspected once, but PSA inspects each **new** pod and never re-inspects a running one.

#### Worked example: the vendor log shipper

Illustrative month 8 path for the 10:05 DaemonSet in its `logging` namespace. Its chart could mount `/var/log` read-only instead of `/` and drop `privileged`, but any `hostPath` still fails `baseline`. So `logging` became a written exception with an owner (Sarita) and a review date, `warn` and `audit` at `baseline` so the exception stays visible on every apply, and an Azure Policy rule allowing only that read-only path, a rule PSA's three levels can't express.

> **Boundary check:** PSA checks pod specs at admission and nothing more. It doesn't evict running pods, check images or limits, or stop a kernel exploit from a fully compliant pod. It makes the cheap escapes impossible; see [Root in a container vs a real breakout](#k8s-containers/h-root-in-a-container-vs-a-real-breakout) for the rest.

**Edge cases and exceptions:**

- **`kubectl debug` is checked too.** A debugging profile that asks for extra capabilities is refused in a `restricted` namespace. Agree a debugging path before you need it at night.

> **Mini-challenge:** suppose `image-resizer` still runs as root. Sarita labels `catalog` with `enforce: restricted` on Tuesday and nothing complains. On Thursday night a node image upgrade drains `apps-2`, and `image-resizer` never comes back. Why, and what should Tuesday have looked like?

<details><summary>Answer</summary>

`enforce` never touches running pods. Thursday's drain made the ReplicaSet create replacements, and PSA refused them; the Deployment still looks fine and only the events explain it. Tuesday should have been the server-side dry run, then a fortnight of `warn` and `audit`, a `securityContext` fix, and only then `enforce`.

</details>

### Azure Policy for AKS: the inspector for the whole estate

PSA is per namespace and fixed to three levels. CloudCart also needs rules PSA doesn't know about: images only from `crcloudcart`, no `latest` tags, no Services of type LoadBalancer with public IPs, required resource limits, and the same rules across every cluster.

The **Azure Policy add-on for AKS** installs **Gatekeeper** (the Open Policy Agent admission controller) plus a small Azure Policy component in the cluster. You assign policies in Azure, at a management group, subscription or cluster scope, and the add-on turns them into Gatekeeper constraint templates and constraints. Gatekeeper then validates every admission request against them, and reports compliance back to Azure Policy so it shows up beside every other policy in the estate. Policy changes reach the cluster on a sync interval rather than instantly; check the docs for the current timing.

Effects for Kubernetes policies include **audit**, **deny** and, for some built-ins, **mutate** (to add defaults such as a seccomp profile). Built-in **initiatives** bundle the pod security standards for Linux workloads at baseline and restricted levels, so you can enforce PSA-equivalent rules from Azure with central exemptions. AKS Automatic turns on a set of these guardrails by default as deployment safeguards; check the current docs for what it enforces.

PSA and Azure Policy overlap, and that's fine. CloudCart uses **PSA as the in-cluster seatbelt** (it works even if the add-on is down, and developers see the same rules in kind or a local cluster) and **Azure Policy for estate-wide rules and evidence** (one compliance report for the auditor across clusters).

> 🔗 **Deep dive:** policy effects, evaluation order, exemptions and policy as code are in [All eleven effects](#az-governance-policy/h-all-eleven-effects), [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) and [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline).

**In plain English:** write a rule once in Azure, and every cluster enforces it and reports on it.

**The everyday analogy:** if PSA is the building regulations every builder knows, Azure Policy is the council inspector visiting every site with the same checklist, adding local rules and filing one report for the auditor. Where the analogy breaks: the inspector isn't on site every second. Policy arrives on a sync cycle, and if Gatekeeper is unhealthy, the outcome depends on how its webhook fails.

#### Worked example: a quick debug proxy at 16:30

Illustrative. A squad member with Writer through PIM deploys a Docker Hub image tagged `latest` into `catalog`, behind a public LoadBalancer Service. Say PSA passes. Gatekeeper denies the pod, because the image doesn't match `^crcloudcart\.azurecr\.io/.+$`, and names the constraint. If the internal-load-balancers-only built-in is assigned, the Service fails too.

> **Boundary check:** `deny` stops new writes; it doesn't remove what already exists, which is only reported. It doesn't see reads, and new assignments take a sync cycle to arrive. Because Gatekeeper is a webhook, check whether it fails open on your version and alert on `gatekeeper-system` health; that gap is why PSA stays on as the seatbelt.

**Edge cases and exceptions:**

- **Excluded namespaces are doors.** The assignment excludes `kube-system`, so the right to create pods there belongs to no human.
- **Mutation fights GitOps.** A `mutate` effect makes Flux see drift on every sync. Put those defaults in Git, or tell Flux to ignore the fields.

### Signed images only: admission as the last supply-chain gate

Shekhar's fifth finding was that the cluster ran anything from anywhere. Restricting registries to `crcloudcart` is the first step. The second is proving that an image in `crcloudcart` was **built by CloudCart's pipeline** and not pushed by someone with a stolen token.

The pipeline signs each image after it's built and scanned, using **Notation** (the Notary Project) with a signing key held in Key Vault. The signature is stored in ACR next to the image as an OCI artefact. At deploy time, an admission webhook verifies it:

```mermaid
sequenceDiagram
  participant CD as Flux in the cluster
  participant API as kube-apiserver
  participant GK as Gatekeeper with Azure Policy
  participant RT as Ratify verifier
  participant ACR as crcloudcart registry
  CD->>API: apply Deployment basket-api, image by digest
  API->>GK: validating admission review
  GK->>RT: verify crcloudcart basket-api at sha256 digest
  RT->>ACR: fetch referrers, find the Notation signature
  ACR-->>RT: signature envelope
  RT->>RT: check certificate chain against the trust policy, check expiry
  RT-->>GK: verified, signed by the CloudCart release identity
  GK-->>API: allow
  API-->>CD: Deployment accepted
```

*Admission verifies the signature on every pod. An unsigned image, or one signed by anyone else, is rejected.*

**Ratify** is the open-source verifier that plugs into Gatekeeper; Azure Policy has had a built-in definition for signed images built on it, and AKS has offered this as a feature (Image Integrity). Its status has changed over time, so **check the current docs** before choosing between the managed option and running Ratify and Gatekeeper yourself. Two rules hold either way: deploy **by digest**, not tag, so the thing verified is the thing that runs; and verify in **audit** mode first, because third-party images (CoreDNS, add-ons, vendor charts) are signed by other keys or not at all, and need their own trust policies or exemptions.

> 🔗 **Deep dive:** signing in the pipeline, SBOMs and SLSA provenance are in [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images), [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) and [SLSA: how much can you trust the build?](#sec-devsecops/h-slsa-how-much-can-you-trust-the-build).

**In plain English:** signing is the pipeline putting a tamper-evident seal on an image, and admission refuses anything without CloudCart's seal. **The everyday analogy:** a pharmacist who checks the hospital pharmacy's own seal on each bottle before dispensing. Where the analogy breaks: a perfect seal on the wrong medicine is still the wrong medicine. A signed image with a vulnerable library is a verified, vulnerable image.

#### Worked example: a leaked push token

Illustrative. A push token for `crcloudcart`, made for a one-off migration and never deleted, turns up in an old build log. Someone pushes a modified `checkout/order-worker` with a crypto-miner, under the last released tag.

| Control in place | Does the modified image run? |
|---|---|
| Allowed registry only | yes: it **is** in `crcloudcart` |
| Plus deploy by digest | not via the tag: Flux deploys the digest recorded in Git |
| Plus signature verification | no: even if Git is changed, there's no CloudCart release signature, so admission denies it |

> **Boundary check:** verification proves who built an image, at admission, for pods. It doesn't find vulnerabilities (Defender does), catch a signed image built from poisoned source (SLSA provenance helps), or re-check running pods after a key is revoked.

**Edge cases and exceptions:**

- **Certificates expire.** If the trust policy can't prove a signature was made while the certificate was valid, every image fails at its next rollout. Plan timestamping or re-signing; check the Notation and Ratify docs.
- **Every container counts.** Init and ephemeral containers are images too; check the policy covers them.

### Defender for Containers: the alarm system

Everything so far is prevention. **Microsoft Defender for Containers** is detection, and it covers what prevention misses:

- **Posture**: recommendations against the cluster's configuration (local accounts on, no network policy, privileged pods), mapped to benchmarks.
- **Vulnerability assessment**: of images in ACR and of images actually running in the cluster, so you can tell which CVE matters today.
- **Runtime threat detection**: a **sensor** (a DaemonSet using eBPF) watches process, file and network behaviour on nodes and raises alerts such as "a shell started in a container", "a pod queried IMDS for a token", "a known crypto-miner ran", or "a privileged container was created".
- **Kubernetes audit log analysis**, for control-plane activity such as a new `cluster-admin` binding.
- **An admission-time component**, which can gate deployments on vulnerability findings; check the current docs for what's GA.
- **Agentless discovery**, which inventories clusters and workloads without the sensor.

It's billed per vCore of worker nodes. **Check the current pricing page**; don't plan with remembered numbers. Alerts go to Defender for Cloud and, for CloudCart, into Microsoft Sentinel, where Indira's on-call rota picks them up. When Shekhar re-ran his test in month 8 with Defender on, his first `curl` to IMDS (from a pod where the block was still in audit mode) raised an alert within minutes.

**In plain English:** Defender watches for whatever got past every other control, and tells a human.

**The everyday analogy:** smoke alarms in a building with fire doors. The doors limit the spread; the alarm says there's a fire. Where the analogy breaks: smoke alarms need no tuning, but alerts without an owner, a queue and narrow suppressions become noise.

#### Worked example: month 8, the same curl, a different ending

Illustrative. At 09:06 Shekhar's `curl` gets a token from the pod where the block is still in audit mode. The sensor sees it, and minutes later an incident naming the namespace, pod, node and image lands in Indira's Sentinel queue. Her runbook isolates the pod for evidence. The win is that the alert had an owner.

> **Boundary check:** Defender detects; apart from its admission-time component, it doesn't prevent. It can't see nodes without the sensor or control-plane activity whose audit logs go nowhere.

**Edge cases and exceptions:**

- **An approved `kubectl exec` looks exactly like an attacker's shell.** Suppress narrowly (this identity, this namespace, this window), never "all shells in `checkout`".
- **Audit logs are a separate switch:** a diagnostic setting sends them to Log Analytics. `kube-audit` is high volume; `kube-audit-admin` leaves out reads and costs much less.
- **Isolating a pod for forensics needs care.** A new "deny all" NetworkPolicy can't remove another policy's allows. Relabel the pod so no allow rule selects it (`default-deny` still does, and its ReplicaSet starts a clean replacement), or use a Cilium deny rule, which takes precedence.

### The API server's own door: public, restricted or private

Finally, the API server itself. By default, an AKS API server has a **public endpoint**: an internet-facing address protected by authentication. That isn't insecure on its own, but it means any credential leak, such as the admin kubeconfig, is usable from anywhere. Three options, from lightest to strongest:

- **Authorised IP ranges.** The API server only accepts connections from listed public IP ranges (the office egress, the CI runners' NAT gateway, the hub firewall's public IPs). Simple, and a big reduction in exposure. It doesn't help if the attacker is inside one of those ranges.
- **Private cluster.** The API server gets a **private endpoint** in the cluster's VNet and a private DNS zone (`privatelink.<region>.azmk8s.io`), and has no public address (a public FQDN that resolves to the private IP can optionally remain). Engineers and pipelines reach it from inside the network: from the hub over VPN or ExpressRoute, from a jump box through Bastion, or from self-hosted runners in a peered VNet. `az aks command invoke` runs a command through the AKS control plane without network line of sight, which is handy for break-glass.
- **API server VNet integration.** Instead of a private endpoint, the API server is projected into a **delegated subnet** in your VNet behind an internal load balancer, so nodes talk to it directly without a tunnel. Public access can be turned on or off without rebuilding the cluster. Check the current docs for its GA status, regions and subnet sizing.

```mermaid
flowchart LR
  subgraph hub["Hub Virtual Network"]
    VPN["VPN or ExpressRoute<br/>gateway"]
    RUN["Self-hosted CI runners"]
  end
  subgraph spoke["AKS spoke Virtual Network"]
    PE["Private Endpoint<br/>API server"]
    NODES["Node pools<br/>system, apps, batch"]
  end
  AKS["Azure Kubernetes Service<br/>control plane"]
  DNSZ["Private DNS zone<br/>privatelink.uksouth.azmk8s.io"]
  ENG["Engineers"]
  ENG --> VPN
  VPN --> PE
  RUN --> PE
  NODES --> PE
  PE --> AKS
  DNSZ -.->|"resolves API FQDN"| PE
```

*A private cluster: the API server is only reachable from networks you control, and DNS has to resolve its name to the private endpoint.*

Private clusters move the problem to DNS and network reachability, which is where most private-cluster pain comes from: a runner that can't resolve the private FQDN, or a peered VNet without a link to the zone. The patterns are the same as for any private endpoint.

> 🔗 **Deep dive:** private endpoint DNS, zone links and resolver design are in [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub).

**In plain English:** the exposure setting decides who can even attempt to sign in.

**The everyday analogy:** a staff entrance on the high street with a good lock, the same door with a guard who admits only company vans, or a door that opens onto the staff car park inside the compound. Where the analogy breaks: "inside the compound" includes every peered VNet and VPN user.

#### Worked example: a stolen token, three ways

Illustrative. Malware copies an engineer's valid cluster token with 40 minutes of life left. With a public endpoint, it works from anywhere for 40 minutes. With CloudCart's interim authorised ranges or a private cluster, it's useless without a foothold behind the hub firewall or inside the network. Exposure doesn't replace authentication; it shrinks where anyone can even try.

> **Boundary check:** a private API server authenticates nobody and does nothing about an attacker already inside, and the 09:00 pod was inside. Pods reach the API server whatever the exposure, so for a compromised pod, RBAC and `automountServiceAccountToken: false` are what matter.

**Edge cases and exceptions:**

- **Firewall egress changes the allow list.** With outbound through Azure Firewall, the firewall's public IP must be on the list, which is why CloudCart's includes it. Check the docs for your outbound type.
- **`az aks command invoke` goes round the network, not round identity.** It needs an Azure RBAC right and runs a pod in the cluster, so keep that right behind PIM.

### Defence in depth, end to end

```mermaid
flowchart TB
  subgraph l1["Who can reach the API"]
    A1["Private API server<br/>or authorised IPs"]
  end
  subgraph l2["Who is the caller"]
    A2["Microsoft Entra ID<br/>local accounts off"]
  end
  subgraph l3["What may they do"]
    A3["Azure RBAC per namespace<br/>PIM for admin"]
  end
  subgraph l4["What may run"]
    A4["PSA restricted<br/>Azure Policy, signed images"]
  end
  subgraph l5["What may a pod reach"]
    A5["Default-deny policies<br/>IMDS blocked, FQDN egress"]
  end
  subgraph l6["What may a pod access in Azure"]
    A6["Workload ID<br/>one identity per service"]
  end
  subgraph l7["Who notices"]
    A7["Defender for Containers<br/>audit logs to Sentinel"]
  end
  A1 --> A2 --> A3 --> A4 --> A5 --> A6 --> A7
```

*Seven layers. Shekhar's month 7 test walked through all of them because none existed. His month 8 retest stopped at layers five and four.*

**In plain English:** each control assumes the one before it has already failed.

**The everyday analogy:** a castle's moat, wall, gatehouse and keep each assume the attacker got past the one before. Where it breaks: stone doesn't drift, but configuration does, which is why the weekly sweep and the quarterly retest are part of the design.

#### Worked example: the month 7 timeline, replayed in month 8

| Month 7 step | Month 8 result | Layer |
|---|---|---|
| 09:06 IMDS token | dropped, or alerted where still in audit | 5 and 7 |
| 09:11 and 09:19 images and backups | no token; the kubelet identity is down to `AcrPull` | 5 and 6 |
| 09:34 and 09:48 port scan and Redis | only DNS answers | 5 |
| 10:20 and 10:24 admin kubeconfig and `cluster-admin` | no admin credential; the binding is gone | 2 and 3 |
| 10:40 privileged pod | refused by PSA `restricted` | 4 |

> **Boundary check:** depth helps only if layers fail **independently**. Seven layers that all hang on one Entra group, one GitOps repo or one approver are one layer with seven names.

> **Mini-challenge:** the report lands on Tuesday and you can ship only three changes in the first fortnight. Which three?

<details><summary>Answer</summary>

A defensible order: delete the `cluster-admin` binding and disable local accounts (after testing break-glass); block IMDS and shrink the kubelet identity; set PSA `enforce: baseline` with `warn` and `audit` at `restricted`. All three are cheap and decisive. Default-deny needs flow logs and a careful rollout, so it rarely fits a fortnight. Compare the quadrant chart below.

</details>

## Boundaries, trade-offs and anti-patterns

### When to use it

Almost all of this chapter is the baseline for any production AKS cluster, not an optional extra:

- **Entra integration, local accounts disabled and Azure RBAC for humans**: always. There's no good reason for a production cluster to accept a credential that bypasses Entra.
- **Workload ID**: for every pod that calls an Azure service. It's free, and it removes a class of secrets.
- **Default-deny network policies with Cilium**: for every application namespace, from day one if you can, because retrofitting them means discovering every undocumented flow at once.
- **PSA `restricted`**: for every application namespace. Use `baseline` only with a written exception and an end date.
- **IMDS blocked from pods**: always, once Workload ID is in place.
- **Azure Policy for AKS**: when you have more than one cluster, or an auditor.
- **Signed images**: when you have a pipeline that signs, which should be soon after the first audit.
- **Defender for Containers**: for production clusters, priced against the cost of not knowing.
- **A private API server, or at least authorised IP ranges**: for production. Choose private when you already have the network and DNS foundations of a hub-spoke estate.

### When NOT to use it

Some controls are easy to overdo:

- **Don't apply `restricted` to system namespaces.** `kube-system` and some add-on namespaces run trusted privileged components such as CSI node plugins and the network dataplane. AKS manages those. Keep app workloads out of them.
- **Don't go private before the network is ready.** A private cluster without working hub DNS, VPN access and private CI runners blocks your own team more than any attacker. Authorised IP ranges are a good interim step.
- **Don't add a service mesh just for mTLS** if Workload ID, network policy and TLS at the gateway already meet your threat model. A mesh is a large operational commitment. The Security track's [Template 1: VaultPay's Zero Trust rulebook](#sec-zero-trust/h-template-1-vaultpay-s-zero-trust-rulebook) is a good way to decide.
- **Don't write L7 policy for every flow.** It's powerful and costly to maintain. Use it where the API surface is sensitive (admin endpoints, payment calls) and L3/L4 policy elsewhere.
- **Don't rely on Kubernetes RBAC for human access in a large estate.** You lose PIM, access reviews and central audit.
- **Don't make PSA or Policy exceptions permanent.** Every exemption needs an owner and an expiry, or the exceptions become the policy.

### Hard boundaries and costs

| Boundary | What it means in practice |
|---|---|
| RBAC is allow-only and additive | One forgotten binding grants rights you thought you'd removed. Audit bindings, not intentions. |
| Azure RBAC plus Kubernetes RBAC is effectively a union | A ClusterRoleBinding to `cluster-admin` overrides careful Azure role assignments. |
| `create pods` implies every service account and Secret in the namespace | Treat it as namespace-admin for security purposes. |
| Workload ID subjects match exactly | One federated credential per namespace and service account pair; check the per-identity limit in the docs. |
| Token and role changes take time | Entra tokens are cached until expiry, so a removed role can keep working briefly. |
| NetworkPolicy is L3/L4 and IP-based | No FQDNs or HTTP paths without Cilium extensions and ACNS, which is paid. |
| Host-network pods bypass pod network policy | And can reach IMDS. Keep them few and trusted. |
| PSA levels are fixed | For custom rules, use Azure Policy or another admission controller. |
| PSA checks pods, not their controllers | A bad Deployment is accepted and fails later. Use `warn` to see it at apply time. |
| Admission webhooks can fail closed or open | A failing webhook can block all deployments, or let everything through. Know which, and monitor it. |
| Linux NPM retires 2028-09-30 | Clusters on Azure NPM need a dataplane migration plan. |
| Private clusters need private DNS everywhere | Every client must resolve the private FQDN, including CI runners and other VNets. |
| Defender for Containers is billed per worker vCore | Cost scales with cluster size; check current pricing. |

## AKS vs Azure Container Apps lens

Azure Container Apps removes most of this chapter by removing the things it secures. There's no Kubernetes API for you to reach, so there's no kubeconfig, no local account, no RBAC to design and no `cluster-admin` to leak. You can't run privileged containers or mount the host, so PSA has nothing to enforce. Access to the app is ordinary Azure RBAC on Azure resources.

| Control | AKS | Azure Container Apps |
|---|---|---|
| Human access to the platform | Entra plus Azure RBAC or K8s RBAC, local accounts to disable | Azure RBAC on the resources only, no cluster API |
| Workload identity | Workload ID with federated credentials per service account | managed identity on the app, through the platform's identity endpoint |
| Node identity exposed to apps | yes, IMDS, unless you block it | no node identity for you to manage |
| Pod-to-pod segmentation | NetworkPolicy, Cilium, ACNS FQDN and L7 | environment-level isolation, internal ingress, NSGs and UDRs on the environment subnet; no per-app network policy |
| Privileged containers | possible, to be prevented | not supported |
| Admission control | PSA, Azure Policy for AKS, signed-image verification | Azure Policy on the resource definitions; image verification done in the pipeline |
| Runtime threat detection | Defender for Containers sensor | check the current Defender docs for ACA coverage |
| Private control plane | private cluster or API server VNet integration | not applicable; the environment itself can be internal-only |

What you **lose** on ACA is fine-grained control: you can't say "only `order-worker` may call `checkout-api` on `POST /internal/reserve`" with platform policy, so you rely on authentication between services (each app validating an Entra token from the caller's managed identity) and environment boundaries. What you **gain** is that most of Shekhar's findings can't exist. For Malini's loyalty squad, a team of six with no platform engineers, that's a strong argument, and it's one of Mahesh's twelve dimensions in [Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca).

**The everyday analogy:** owning a house versus renting a serviced flat. The owner picks the locks and the alarm and is to blame if either is missing; the serviced flat's building runs the front door and the walls. Where the analogy breaks: you still lock your own flat. On ACA, authentication between apps, the roles on each managed identity, and the code in your images are still yours.

> **Boundary check:** ACA removes the **cluster** attack surface, not the **application** one. A vulnerable library is just as exploitable, and an internal environment where every app may call every other is a flat network by another name.

```mermaid
quadrantChart
  title Security controls, effort to run vs control gained
  x-axis Low effort to run --> High effort to run
  y-axis Little control --> Fine-grained control
  quadrant-1 Worth it for regulated or large estates
  quadrant-2 Do these first
  quadrant-3 Platform defaults
  quadrant-4 Rarely worth it
  Local accounts off: [0.08, 0.7]
  Workload ID: [0.25, 0.8]
  PSA restricted: [0.3, 0.72]
  Default-deny policies: [0.45, 0.85]
  IMDS block: [0.15, 0.6]
  Signed images: [0.6, 0.75]
  Private API server: [0.68, 0.62]
  L7 policy everywhere: [0.88, 0.9]
  Service mesh for mTLS only: [0.9, 0.45]
  ACA platform isolation: [0.1, 0.3]
```

*Illustrative. The top-left quadrant is cheap and decisive, and it closed four of Shekhar's five findings.*

## Production YAML and commands

The fixes from month 7, in the order CloudCart applied them. Names match the track: cluster `aks-cloudcart-prod-uks` in resource group `rg-cloudcart-prod-uks`, registry `crcloudcart`.

### 1. The cluster: Entra only, Azure RBAC, Workload ID, Cilium, Policy and Defender

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks
ADMIN_GROUP=<object-id-of-sg-aks-breakglass>

# Entra integration, local accounts off, Azure RBAC for Kubernetes authorisation.
az aks update -g $RG -n $AKS \
  --enable-aad \
  --aad-admin-group-object-ids $ADMIN_GROUP \
  --disable-local-accounts \
  --enable-azure-rbac

# OIDC issuer and Workload ID webhook.
az aks update -g $RG -n $AKS --enable-oidc-issuer --enable-workload-identity

# Azure Policy add-on (Gatekeeper) and Defender for Containers.
az aks enable-addons -g $RG -n $AKS --addons azure-policy
az aks update -g $RG -n $AKS --enable-defender

# ACNS on a Cilium cluster, for FQDN filtering, L7 policy and flow logs (paid add-on).
az aks update -g $RG -n $AKS --enable-acns

# Interim API server exposure: only the hub firewall and CI NAT gateway.
az aks update -g $RG -n $AKS --api-server-authorized-ip-ranges 203.0.113.10/32,203.0.113.20/32

# Kubelet identity: AcrPull on the registry and nothing else.
KUBELET_ID=$(az aks show -g $RG -n $AKS --query identityProfile.kubeletidentity.objectId -o tsv)
az role assignment list --assignee $KUBELET_ID --all -o table
az role assignment delete --assignee $KUBELET_ID --role "Storage Blob Data Reader" \
  --scope <backup-storage-account-resource-id>
```

CloudCart's cluster already ran Azure CNI Overlay with Cilium after Chapter 4's migration. A new cluster gets everything at create time. Shape only for the private and VNet-integration flags: check the current docs for their status and the subnet they need.

```bash
az aks create -g $RG -n $AKS --location uksouth \
  --tier standard \
  --network-plugin azure --network-plugin-mode overlay --network-dataplane cilium \
  --enable-acns \
  --enable-aad --aad-admin-group-object-ids $ADMIN_GROUP --enable-azure-rbac --disable-local-accounts \
  --enable-oidc-issuer --enable-workload-identity \
  --enable-addons azure-policy --enable-defender \
  --enable-private-cluster \
  --zones 1 2 3
# Alternative to --enable-private-cluster, check the current docs:
#   --enable-apiserver-vnet-integration --apiserver-subnet-id <delegated-subnet-id>
```

> **Boundary check:** the first `az aks update` above switches to Entra-only access and Azure RBAC in one step. A missing role assignment then locks people out, so run it in staging first, prove the break-glass group passes `kubectl auth can-i`, and have `az aks command invoke` in the runbook before touching `aks-cloudcart-prod-uks`.

### 2. Human access: Azure RBAC at namespace scope

```bash
AKS_ID=$(az aks show -g $RG -n $AKS --query id -o tsv)

# Everyone may fetch the (secret-free) kubeconfig.
az role assignment create --assignee <sg-cloudcart-engineers> \
  --role "Azure Kubernetes Service Cluster User Role" --scope $AKS_ID

# The basket squad can read its own namespace in production.
az role assignment create --assignee <sg-basket-squad> \
  --role "Azure Kubernetes Service RBAC Reader" --scope "$AKS_ID/namespaces/basket"

# Writer on basket is PIM-eligible, not standing: create the eligible assignment in PIM
# with approval and a one-hour maximum. Cluster Admin is PIM-eligible for the break-glass group only.

# Remove the month 1 shortcut.
kubectl delete clusterrolebinding engineers-cluster-admin
```

### 3. Workload RBAC: a narrow Role for a service account

```yaml
# order-worker may read the ConfigMap it uses, and nothing else in the API.
apiVersion: v1
kind: ServiceAccount
metadata:
  name: order-worker
  namespace: checkout
  annotations:
    azure.workload.identity/client-id: "00000000-0000-4000-8000-0000000000b1"   # id-order-worker-prod, example
automountServiceAccountToken: false     # no Kubernetes API token unless a pod opts in
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: order-worker-config-reader
  namespace: checkout
rules:
  - apiGroups: [""]
    resources: ["configmaps"]
    resourceNames: ["order-worker-settings"]   # one named object, not all ConfigMaps
    verbs: ["get", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: order-worker-config-reader
  namespace: checkout
subjects:
  - kind: ServiceAccount
    name: order-worker
    namespace: checkout
roleRef:
  kind: Role
  name: order-worker-config-reader
  apiGroup: rbac.authorization.k8s.io
```

```bash
# Prove it: yes for its ConfigMap, no for everything else.
kubectl auth can-i get configmap/order-worker-settings -n checkout --as=system:serviceaccount:checkout:order-worker
kubectl auth can-i list secrets -n checkout --as=system:serviceaccount:checkout:order-worker
kubectl auth can-i create pods -n checkout --as=system:serviceaccount:checkout:order-worker
```

### 4. Workload ID: the federated credential

```bash
ISSUER=$(az aks show -g $RG -n $AKS --query oidcIssuerProfile.issuerUrl -o tsv)

az identity create -g rg-cloudcart-identities -n id-order-worker-prod
az identity federated-credential create \
  --resource-group rg-cloudcart-identities \
  --identity-name id-order-worker-prod \
  --name aks-checkout-order-worker \
  --issuer "$ISSUER" \
  --subject system:serviceaccount:checkout:order-worker \
  --audiences api://AzureADTokenExchange

# Data-plane role at the narrowest scope: receive from the orders queue only.
az role assignment create \
  --assignee $(az identity show -g rg-cloudcart-identities -n id-order-worker-prod --query principalId -o tsv) \
  --role "Azure Service Bus Data Receiver" \
  --scope <service-bus-namespace-id>/queues/orders
```

### 5. Namespaces with Pod Security Admission

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: checkout
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/enforce-version: v1.37   # pin, so upgrades don't change the rules silently
    pod-security.kubernetes.io/warn: restricted
    pod-security.kubernetes.io/warn-version: latest     # see tomorrow's rules today
    pod-security.kubernetes.io/audit: restricted
    pod-security.kubernetes.io/audit-version: latest
```

```bash
# Dry run: which existing pods would fail restricted in every namespace?
kubectl label --dry-run=server --overwrite ns --all pod-security.kubernetes.io/enforce=restricted
```

### 6. Network policies: default-deny, DNS, the real flows and IMDS

```yaml
# 1. Default-deny all ingress and egress for every pod in the namespace.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny
  namespace: checkout
spec:
  podSelector: {}
  policyTypes: ["Ingress", "Egress"]
---
# 2. Allow DNS to CoreDNS only.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-dns
  namespace: checkout
spec:
  podSelector: {}
  policyTypes: ["Egress"]
  egress:
    - to:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: kube-system }
          podSelector:
            matchLabels: { k8s-app: kube-dns }
      ports:
        - { protocol: UDP, port: 53 }
        - { protocol: TCP, port: 53 }
---
# 3. checkout-api accepts traffic from the gateway only.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: checkout-api-from-gateway
  namespace: checkout
spec:
  podSelector:
    matchLabels: { app: checkout-api }
  policyTypes: ["Ingress"]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: gateway }
      ports:
        - { protocol: TCP, port: 8080 }
---
# 4. Egress to Azure services through the firewall, never to IMDS.
#    Azure service traffic goes to private endpoints in the spoke; the CIDR is illustrative.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: egress-private-endpoints
  namespace: checkout
spec:
  podSelector: {}
  policyTypes: ["Egress"]
  egress:
    - to:
        - ipBlock:
            cidr: 10.40.8.0/24          # private endpoint subnet, example
      ports:
        - { protocol: TCP, port: 443 }
        - { protocol: TCP, port: 5671 } # AMQP over TLS for Service Bus
---
# 5. Cluster-wide IMDS block for pods, with Cilium. Host-network pods are not affected.
#    Shape only: check the Cilium version AKS runs for deny-rule and enableDefaultDeny support.
apiVersion: cilium.io/v2
kind: CiliumClusterwideNetworkPolicy
metadata:
  name: deny-imds-from-pods
spec:
  endpointSelector: {}                  # every pod endpoint
  enableDefaultDeny:                    # a deny-only policy must not switch pods to default-deny
    egress: false
    ingress: false
  egressDeny:
    - toCIDR:
        - 169.254.169.254/32
```

```yaml
# ACNS on Cilium: FQDN egress and an L7 rule. Shape only, check the current docs for
# ACNS feature status and the exact fields.
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: checkout-api-payments-egress
  namespace: checkout
spec:
  endpointSelector:
    matchLabels: { app: checkout-api }
  egress:
    - toEndpoints:                      # Cilium's DNS proxy must see the lookups
        - matchLabels:
            k8s:io.kubernetes.pod.namespace: kube-system
            k8s:k8s-app: kube-dns
      toPorts:
        - ports: [{ port: "53", protocol: ANY }]
          rules:
            dns:
              - matchPattern: "*"
    - toFQDNs:
        - matchName: api.payments-provider.example
      toPorts:
        - ports: [{ port: "443", protocol: TCP }]
---
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: checkout-api-l7-from-order-worker
  namespace: checkout
spec:
  endpointSelector:
    matchLabels: { app: checkout-api }
  ingress:
    - fromEndpoints:
        - matchLabels: { app: order-worker }
      toPorts:
        - ports: [{ port: "8080", protocol: TCP }]
          rules:
            http:
              - method: POST
                path: "/internal/reserve"   # the only call order-worker may make
```

### 7. A restricted-compliant Deployment with Workload ID

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-worker
  namespace: checkout
spec:
  replicas: 3
  selector:
    matchLabels: { app: order-worker }
  template:
    metadata:
      labels:
        app: order-worker
        azure.workload.identity/use: "true"    # webhook injects the projected token and env vars
    spec:
      serviceAccountName: order-worker
      automountServiceAccountToken: false      # no Kubernetes API token, the Azure token is separate
      securityContext:
        runAsNonRoot: true
        runAsUser: 10001
        runAsGroup: 10001
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: worker
          # Chiseled .NET base, signed by the pipeline, deployed by digest.
          image: crcloudcart.azurecr.io/checkout/order-worker@sha256:<digest-from-the-pipeline>
          env:
            - name: ServiceBus__Namespace
              value: sb-cloudcart-prod-uks.servicebus.windows.net
            - name: ServiceBus__Queue
              value: orders
          resources:
            requests: { cpu: 250m, memory: 256Mi }
            limits: { memory: 256Mi }
          startupProbe:
            httpGet: { path: /healthz/startup, port: 8080 }
            periodSeconds: 5
            failureThreshold: 24
          livenessProbe:
            httpGet: { path: /healthz/live, port: 8080 }
            periodSeconds: 10
          readinessProbe:
            httpGet: { path: /healthz/ready, port: 8080 }
            periodSeconds: 5
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
      volumes:
        - name: tmp
          emptyDir: { sizeLimit: 128Mi }
```

In the C# code, the worker uses `new WorkloadIdentityCredential()` with the Service Bus client, so the only Azure identity it can ever use is `id-order-worker-prod`.

### 8. Azure Policy: restricted pods, approved registry, signed images

Assign the built-in initiative and definitions at the management group that holds CloudCart's AKS subscriptions. Display names below are approximate and change; look up the current built-in names and IDs with `az policy set-definition list` and `az policy definition list`.

```bash
MG=/providers/Microsoft.Management/managementGroups/mg-cloudcart-landing-zones

# Pod security restricted standards for Linux workloads, in deny mode, excluding system namespaces.
az policy assignment create --name aks-pss-restricted --scope $MG \
  --policy-set-definition <id-of-restricted-pod-security-initiative> \
  --params '{"effect":{"value":"Deny"},"excludedNamespaces":{"value":["kube-system","gatekeeper-system","azure-arc"]}}'

# Only images from crcloudcart.
az policy assignment create --name aks-allowed-registry --scope $MG \
  --policy <id-of-allowed-container-images-definition> \
  --params '{"effect":{"value":"Deny"},"allowedContainerImagesRegex":{"value":"^crcloudcart\\.azurecr\\.io/.+$"}}'

# Check what Gatekeeper has received in the cluster.
kubectl get constrainttemplates
kubectl get constraints -o wide
```

Signed-image verification is configured separately with Ratify's trust policy and the signing certificate from Key Vault. Shape only: follow the current docs for the AKS-managed option or for installing Ratify with Gatekeeper, and start in audit mode.

### 9. The weekly security sweep

```bash
# Anyone bound to cluster-admin besides the break-glass group?
kubectl get clusterrolebindings -o json | jq -r '.items[] | select(.roleRef.name=="cluster-admin") | .metadata.name'

# Privileged or host-namespace pods anywhere outside kube-system.
kubectl get pods -A -o json | jq -r '.items[] | select(.metadata.namespace!="kube-system") |
  select(any(.spec.containers[]; .securityContext.privileged==true) or .spec.hostNetwork==true or .spec.hostPID==true) |
  "\(.metadata.namespace)/\(.metadata.name)"'

# Namespaces without enforce=restricted.
kubectl get ns -L pod-security.kubernetes.io/enforce

# Namespaces without a default-deny policy.
for ns in $(kubectl get ns -o name | cut -d/ -f2); do
  kubectl get networkpolicy default-deny -n "$ns" >/dev/null 2>&1 || echo "no default-deny: $ns"
done

# Local accounts really off?
az aks show -g $RG -n $AKS --query disableLocalAccounts
```

### Production checklist

- [ ] Entra integration on, **local accounts disabled**, and no admin kubeconfig exists on any laptop or image.
- [ ] Humans use Azure RBAC at namespace scope; Writer and Admin are PIM-eligible, not standing.
- [ ] Cluster Admin is PIM-eligible for a break-glass group only, and break-glass is tested quarterly.
- [ ] No ClusterRoleBinding to `cluster-admin` except platform components; checked weekly.
- [ ] Every workload has its own service account; `automountServiceAccountToken: false` by default.
- [ ] Workload ID for every Azure call; one user-assigned identity per service per environment; no pod-managed identity left.
- [ ] Kubelet identity holds `AcrPull` only; no extra identities on node scale sets.
- [ ] IMDS blocked for non-host-network pods, verified from a test pod.
- [ ] Default-deny ingress and egress in every application namespace, plus DNS and per-flow allows.
- [ ] Cilium as the policy engine; no new clusters on Azure NPM; NPM clusters have a migration plan before 2028-09-30.
- [ ] FQDN egress rules (ACNS) or firewall rules for every external dependency.
- [ ] PSA `enforce: restricted` on every application namespace; exceptions documented with an owner and an expiry.
- [ ] Every container: non-root, no privilege escalation, drop ALL, seccomp RuntimeDefault, read-only root filesystem.
- [ ] Azure Policy for AKS assigned at management group scope: restricted pods, approved registry, no public load balancers.
- [ ] Images deployed by digest and verified as signed at admission.
- [ ] Defender for Containers on, alerts routed to an owned queue, API server audit logs sent to Log Analytics.
- [ ] API server private, VNet-integrated or restricted to authorised IP ranges.
- [ ] Shekhar's month 7 test is re-run every quarter as a regression test.

## War stories

> **War story:** *Default-deny, default-down.* A platform team applied a default-deny policy to every namespace on a Friday afternoon, with allow rules for every documented flow. Within minutes every service failed health checks. The documented flows were all correct. DNS wasn't documented, because nobody thinks of DNS as a flow. **Lesson:** the first allow rule is always DNS to CoreDNS, on UDP *and* TCP. Then roll out default-deny one namespace at a time, after watching the flow logs to see what would be dropped.

> **War story:** *The break-glass that wasn't.* A company disabled local accounts and gave cluster-admin only to an Entra group through PIM. Months later, during a Conditional Access misconfiguration that blocked all sign-ins from outside the office, nobody could reach the cluster to fix an urgent production issue. The break-glass accounts were in the same Conditional Access scope as everyone else. **Lesson:** break-glass accounts need their own documented exclusions (and their own monitoring, because they're excluded), the runbook needs `az aks command invoke` as a path that doesn't require network line of sight, and the whole thing needs a rehearsal, not a wiki page.

> **War story:** *Read-only, read nothing.* A team switched on `readOnlyRootFilesystem` across 30 .NET services in one release. Twelve of them crashed on start-up, some only on the first request that hit a code path writing a temporary file. Nothing in the YAML looked wrong. **Lesson:** mount an `emptyDir` at `/tmp` as part of the same change, run the services through a full test suite with the setting on, and roll out with `warn` and `audit` modes before `enforce`. Chiseled images make this easier, because they're designed to run without writing to the image.

## Interview corner

**Q1. An attacker has a shell in one pod on AKS. What can they reach, and how do you limit it?**

By default, a lot: IMDS at `169.254.169.254`, which returns tokens for the node's managed identities including the kubelet identity; every other pod on every port, because the network is flat; the pod's own service account token if it's automounted; and the node, if the pod is privileged or mounts `hostPath`. I'd limit it in layers: Workload ID so pods have their own narrow Azure identities, IMDS blocked for pods and the kubelet identity reduced to `AcrPull`, default-deny network policies with explicit allows, PSA `restricted` so no pod can be privileged or run as root, no automounted API tokens, and Defender for Containers to detect what gets through. Tier 2 goes deeper in [Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps](#k8s-interview-tier2).

**Q2. Explain Microsoft Entra Workload ID end to end.**

The AKS cluster publishes an OIDC issuer with public signing keys. The kubelet requests a projected service account token for the pod, with subject `system:serviceaccount:namespace:name`, audience `api://AzureADTokenExchange` and a short lifetime, and refreshes it before expiry. A mutating webhook injects the token path, client ID and tenant ID into pods that opt in. The SDK sends the token to Entra as a client assertion. Entra verifies the signature against the issuer's keys and matches issuer, subject and audience exactly against a federated credential on a user-assigned managed identity, then returns an access token for the target resource. No secret is stored, and the namespace and service account become part of the Azure trust boundary.

**Q3. Azure RBAC for Kubernetes or Kubernetes RBAC?**

Both, for different subjects. Humans through Azure RBAC, so access is managed in IaC, can be PIM-eligible with approval and expiry, and shows up in access reviews and the Activity log. Workloads through Kubernetes RBAC, because service accounts only exist there. I design as though the two are a union, so I audit ClusterRoleBindings regularly and disable local accounts so nobody can bypass Entra. I check effective rights with specific `kubectl auth can-i` questions rather than `--list`, which can miss Azure RBAC grants.

**Q4. What does Pod Security Admission `restricted` require, and what doesn't it cover?**

Non-root, `allowPrivilegeEscalation: false`, all capabilities dropped (only `NET_BIND_SERVICE` may be added), a `RuntimeDefault` or `Localhost` seccomp profile, no privileged containers, no host namespaces or `hostPath`, and limited volume types. It doesn't require a read-only root filesystem, doesn't check image sources or signatures, doesn't validate resource limits and only has three fixed levels. For those I add Azure Policy for AKS (Gatekeeper) and signature verification at admission. The full tier 3 discussion, including forensics after a container escape, is in [Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA](#k8s-interview-tier3).

**Q5. Why disable local accounts if everyone already uses Entra?**

Because the admin credential still exists and bypasses everything Entra enforces: MFA, Conditional Access, account disablement, PIM and sign-in logs. Anyone with the file is cluster-admin from anywhere the API server is reachable. Disabling local accounts makes Entra the only door, and a private API server or authorised IP ranges makes that door smaller. The basics are summarised in [Interview bank · Tier 1, containers, pods, services, probes and resources](#k8s-interview-tier1) and the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Check your understanding

**1. A namespace has `enforce: baseline`, `warn: restricted` and `audit: restricted`. A pod runs as root but asks for no privileges. What happens on apply?**

<details><summary>Answer</summary>

It's admitted, because root doesn't break `baseline`. The user sees a warning and the audit log records the `restricted` violation: everything keeps working while the fix list builds up.

</details>

**2. Govind applies `default-deny` to `basket` with every documented flow allowed, but forgets DNS. What happens?**

<details><summary>Answer</summary>

Every name lookup is dropped, so every call by service name fails. DNS to CoreDNS on UDP and TCP 53 is always the first allow rule; see [CoreDNS: the cluster's phone book](#k8s-networking/h-coredns-the-cluster-s-phone-book).

</details>

**3. A squad must debug a production pod in `basket` tonight. Standing Writer, PIM-eligible Writer for an hour, or break-glass Cluster Admin?**

<details><summary>Answer</summary>

PIM-eligible Writer for an hour: approval, expiry and an audit trail. Standing Writer is secretly admin over every identity in `basket` all the time, and break-glass is for when Entra or the network is broken, not for convenience.

</details>

**4. An attacker copies the projected token out of an `order-worker` pod, which is deleted a minute later. Can they still use the token?**

<details><summary>Answer</summary>

At Entra, yes, until its `exp`, because Entra can't check that the pod still exists. The narrow role on `id-order-worker-prod` and the short lifetime are what limit the damage.

</details>

**5. You need "images only from `crcloudcart`" across every production cluster, with evidence for the auditor. PSA, Azure Policy or a network policy?**

<details><summary>Answer</summary>

Azure Policy at the management group. PSA ignores image sources and network policy controls traffic, not what runs. Add signature verification, because the registry rule alone admits an image pushed with a leaked token.

</details>

## Key takeaways

1. **Assume one pod is compromised** and design for what it can reach. That single assumption drives every other control.
2. **Entra is the only door.** Disable local accounts, use Azure RBAC for humans at namespace scope, and make admin rights PIM-eligible, not standing.
3. **Every pod gets its own identity through Workload ID**, and nothing gets the node's identity. Block IMDS from pods and shrink the kubelet identity to `AcrPull`.
4. **Default-deny, then allow.** Cilium for enforcement, DNS first, one policy per flow, ACNS for FQDN and L7 where it's worth paying for. Leave Azure NPM before 2028-09-30.
5. **`restricted` everywhere apps run**, plus a read-only root filesystem with an `emptyDir` for `/tmp`.
6. **Admission is the last gate.** Azure Policy for estate-wide rules, approved registries and signed images by digest.
7. **Detect what you miss** with Defender for Containers and audit logs, and **shrink the API server's exposure** with a private endpoint, VNet integration or authorised IPs.

## Sources

- Kubernetes: Controlling access to the Kubernetes API. https://kubernetes.io/docs/concepts/security/controlling-access/
- Kubernetes: Using RBAC authorisation. https://kubernetes.io/docs/reference/access-authn-authz/rbac/
- Kubernetes: Service account token volume projection. https://kubernetes.io/docs/concepts/storage/projected-volumes/
- Kubernetes: Network policies. https://kubernetes.io/docs/concepts/services-networking/network-policies/
- Kubernetes: Pod Security Standards and Pod Security Admission. https://kubernetes.io/docs/concepts/security/pod-security-admission/
- Kubernetes: Configure a security context for a pod or container. https://kubernetes.io/docs/tasks/configure-pod-container/security-context/
- AKS: Microsoft Entra integration and disabling local accounts. https://learn.microsoft.com/azure/aks/enable-authentication-microsoft-entra-id
- AKS: Azure RBAC for Kubernetes authorisation. https://learn.microsoft.com/azure/aks/manage-azure-rbac
- AKS: Microsoft Entra Workload ID. https://learn.microsoft.com/azure/aks/workload-identity-overview
- AKS: migrate from pod-managed identity to Workload ID. https://learn.microsoft.com/azure/aks/workload-identity-migrate-from-pod-identity
- AKS: Azure CNI Powered by Cilium. https://learn.microsoft.com/azure/aks/azure-cni-powered-by-cilium
- AKS: Advanced Container Networking Services. https://learn.microsoft.com/azure/aks/advanced-container-networking-services-overview
- AKS: network policy options and NPM retirement. https://learn.microsoft.com/azure/aks/use-network-policies
- AKS: Azure Policy for AKS. https://learn.microsoft.com/azure/governance/policy/concepts/policy-for-kubernetes
- AKS: private clusters. https://learn.microsoft.com/azure/aks/private-clusters
- AKS: API server VNet integration. https://learn.microsoft.com/azure/aks/api-server-vnet-integration
- AKS: authorised IP ranges. https://learn.microsoft.com/azure/aks/api-server-authorized-ip-ranges
- Azure Instance Metadata Service. https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- Microsoft Defender for Containers. https://learn.microsoft.com/azure/defender-for-cloud/defender-for-containers-introduction
- Defender for Cloud pricing. https://azure.microsoft.com/pricing/details/defender-for-cloud/
- Notary Project (Notation). https://notaryproject.dev/
- Ratify. https://ratify.dev/
- Cilium documentation. https://docs.cilium.io/
- Gatekeeper. https://open-policy-agent.github.io/gatekeeper/
- AKS engineering blog. https://blog.aks.azure.com/
