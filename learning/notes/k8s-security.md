---
title: Chapter 8 · Zero Trust AKS security and identity
track: Kubernetes and AKS
date: 2026-12-02
summary: How a month 7 pen test went from a shell in one pod to the node's identity, every other pod and cluster-admin, and how to close each door on AKS with Entra ID and local accounts off, Azure RBAC and Kubernetes RBAC at least privilege, Microsoft Entra Workload ID, blocked IMDS, default-deny network policies with Cilium and ACNS, Pod Security Admission restricted, Azure Policy, signed images, Defender for Containers and a private API server.
---

"Assume I already have a shell," says a security engineer on a Monday morning. A shell is a place to type commands, here inside one small, unimportant pod. The question is not how somebody gets in. After this page, you can say what that one pod can reach on AKS, and close it door by door.

## Learning objectives

After reading this page, you'll be able to:

- Explain the two doors into a cluster and how to close them.
- Give people and pods only the access they need.
- Block pod traffic by default, then allow real flows.
- Choose safe pod settings and admission rules.
- Find attacks that get past your controls.

## In short

A Kubernetes cluster has two front doors and many inside corridors.

- **Door one is the API server.** The API server is the part of the cluster that receives every command. Anyone who can talk to it with enough rights can run any code on any node (server).
  - **Authentication** (Microsoft Entra ID) decides who gets in.
  - **Authorisation** (Azure RBAC for Kubernetes or Kubernetes RBAC) decides what they may do.
- **Door two is your own code.** Every pod (a running unit of your app) runs software with bugs. Assume an attacker will use one of them. Then ask what that pod can reach:
  - the node's identity through **IMDS** (an Azure service on the machine that hands out tokens);
  - every other pod, because the network is flat (open to all);
  - the node itself, through a privileged container (one with full power over the machine);
  - Azure resources, through whatever identity the pod holds.

Zero Trust means "trust nothing by default, check everything". On AKS (Azure Kubernetes Service), it means closing both doors and every corridor, layer by layer. Then one mistake is not a breach:

1. **Identity for humans.** Entra ID integration. **Local accounts disabled.** Azure RBAC role assignments at namespace scope (one section of the cluster). Nobody is cluster-admin (full control) all the time. Check every claim with `kubectl auth can-i`.
2. **Identity for workloads.** **Microsoft Entra Workload ID**. Each pod's service account (the pod's identity in the cluster) gets a short-lived projected token (a token file placed in the pod). Entra swaps it for an Azure token through a federated credential (a rule that says which token to trust). No secrets, no node identity.
3. **Block IMDS from pods.** Then the node's managed identity is not everyone's identity.
4. **Default-deny network policies** (block all traffic first), enforced by Cilium, then explicit allows. ACNS (a paid networking add-on) adds FQDN egress rules (outgoing rules by domain name) and L7 policy (rules on HTTP calls).
5. **Pod Security Admission `restricted`** on every app namespace. Add a `securityContext` (a pod's security settings) that:
   - runs as non-root (not the all-powerful user);
   - drops all capabilities (extra Linux powers);
   - uses the runtime's seccomp profile (a filter on system calls);
   - has a read-only root filesystem.
6. **Admission guardrails** (checks on every new object) with Azure Policy for AKS (Gatekeeper). Include allowed registries and **signed images only**.
7. **Detection** with Defender for Containers, because prevention will miss something.
8. **A private API server**, through a private cluster or API server VNet integration. At the least, use authorised IP ranges.

Key facts to remember:

- Workload ID has been GA (generally available) since 2023.
- Pod-managed identity is deprecated (being removed).
- Pod Security Admission has three levels (privileged, baseline, restricted) and three modes (enforce, audit, warn).
- Azure Network Policy Manager on Linux retires on **2028-09-30**, so new clusters should use Cilium.
- ACNS is a paid add-on.

> 🔗 **Deep dive:** this chapter uses the Security and Identity track on Kubernetes. It does not teach it again.
>
> - Zero Trust principles, segmentation and mTLS: [Chapter 5 · Zero Trust](#sec-zero-trust).
> - Workload identity federation in full, including GitHub Actions: [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else).
> - Signing, SBOMs and the supply chain: [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images).
> - Secrets themselves: [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config).

## Words you need

| Word | Simple meaning |
|---|---|
| Pen test | A planned attack on your own system to find weak points |
| Node | One machine in the cluster that runs pods |
| Namespace | A named section of a cluster, often for one team or app |
| Service account | The identity a pod uses inside the cluster |
| Token | A short proof of identity that is sent with a request |
| RBAC | Role-based access control: rights are given through roles |
| cluster-admin | The role that can do anything in the cluster |
| Managed identity | An identity that Azure creates and manages, with no password for you to keep |
| IMDS | A service on each Azure machine that hands out that machine's tokens |
| Admission | A check that runs before an object is saved in the cluster |
| Network policy | A rule that says which pods may talk to which |
| Egress / ingress | Traffic going out / traffic coming in |
| Break-glass | An emergency account, used only when normal access fails |
| PIM | Privileged Identity Management: extra rights for a short time, on request |

## The cluster crisis

The health checks are green and the migration is nearly done. Then somebody asks a different question.

### Month 7, Monday 09:00: "assume I already have a shell"

**Sanjay** is CloudCart's security engineer. He has asked for a cluster pen test since month 3. In month 7, the migration is nearly done and the first external audit is booked. Now **Vikram** agrees.

Sanjay plans the test. He runs it together with an outside pen-test firm. So one tester knows the cluster and the others do not.

The rules of the test are simple and hard on purpose. The testers start with an **interactive shell** (a command line) **in one low-value pod**. It is as if an attacker had used a bug in a library.

Sanjay picks `image-resizer`, a worker in the `catalog` namespace. It turns supplier photos into small images. It reads untrusted images all day. So it is the pod most likely to be attacked for real.

At 08:55 the third-floor meeting room smells of coffee and whiteboard marker. The big screen shows one terminal. The cursor blinks after `image-resizer-5c8f9b7d6-q2xlm:/app$`.

"Health checks ask whether it works," Sanjay says. "Today we ask what it lets a stranger do."

Vikram asks one question: will the auditor who arrives in six weeks read this report? Yes. The backups behind this cluster hold the order history of about 1.5 million customers.

They have four hours. They need less than one and a half.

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

*Nothing in this list needed a zero-day (a bug nobody knew about). Every step used something the cluster allowed by default, or a shortcut from migration week.*

Here is what each step used.

**09:06, IMDS.** From inside the pod, one of the testers ran this:

```bash
curl -s -H "Metadata: true" \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://management.azure.com/"
```

The Azure **Instance Metadata Service** (IMDS) answers any program on the VM (virtual machine). With CloudCart's network setup, a pod's traffic to `169.254.169.254` went out through the node. IMDS returned a token for the node pool's **kubelet identity**.

The kubelet is the agent on each node. Its identity is the user-assigned managed identity that the kubelet uses to download images.

**09:11 and 09:19, the kubelet identity's rights.** The kubelet identity needs `AcrPull` (the right to download images) on `crcloudcart`, and it had it. So the testers could download every image in the registry. That included internal tools with settings built into them.

It was worse than that. In week 3 of the migration, a nightly backup job failed with a 403 (access refused). Someone fixed it by giving the kubelet identity **Storage Blob Data Reader** on the backup storage account, "just until we sort out identities".

That backup account held nightly copies of the catalog and order history.

**09:34 and 09:48, the flat network.** There were **no network policies**. Every pod could reach every other pod on every port. The testers found two things:

- `checkout-api`'s internal admin port, meant only for the platform's own tools.
- A Redis instance (an in-memory data store) in the `platform` namespace. It had no password, because "it's only reachable inside the cluster".

**10:05, privileged containers.** A DaemonSet (one pod on every node) collected logs. It was installed from a vendor chart (a ready-made install package). It ran with `privileged: true`, and the node's main disk was mounted at `/host`.

The testers could not get inside it from their pod, because its service account had no rights. So they noted it for the next step.

**10:20 and 10:24, cluster-admin for everyone.** In month 1, the platform team wanted to unblock the migration. So they gave `cluster-admin` to the Entra group `sg-cloudcart-engineers` (all 40 engineers).

Local accounts were also still enabled. So `az aks get-credentials --admin` returned a kubeconfig (the file `kubectl` uses to connect) with a client certificate. It skips Entra completely: no sign-in, no MFA (second sign-in check), no Conditional Access (Entra's sign-in rules), and no real expiry date.

The testers found one in a laptop image that the IT team keeps to set up laptops again. Eleven engineers had one in `~/.kube/config`.

**10:40, game over.** With cluster-admin they created a pod with `privileged: true`, `hostPID: true` and a `hostPath` mount of `/` (the node's whole disk). They placed it on a system node. Then they read every service account token and Secret mounted on that node. At that point they controlled the cluster.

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

*Two separate paths: one from a hacked pod, one from a leaked admin credential. Either one was enough.*

### The report

Sanjay writes the report with the firm and sends it on Tuesday. It has five findings. Each one is rated critical or high:

| # | Finding | What an attacker gets | Root cause |
|---|---|---|---|
| 1 | Any pod can call IMDS | the node pool's managed identity and all its Azure rights | default networking, identity over-granted in week 3 |
| 2 | No network policies | every pod, every port, including unauthenticated Redis | flat network by default |
| 3 | Every engineer is cluster-admin; local accounts enabled | full control, and a credential that bypasses Entra | a month 1 shortcut that became permanent |
| 4 | 23 of about 140 workloads run as root; 4 are privileged | node takeover from any of them | no Pod Security Admission, vendor chart defaults |
| 5 | Public API server, any image from any registry | attack surface from the internet, unverified code in the cluster | defaults, no admission policy |

"Which alarm went off?" asks Kiran.

"None," says Sanjay. "Defender for Containers isn't enabled. And the API server's audit logs (records of who did what) aren't sent anywhere."

```mermaid
pie title Month 7, the 140 workloads by pod security posture
  "Restricted-compatible already" : 61
  "Baseline, needs small securityContext fixes" : 52
  "Runs as root" : 23
  "Privileged" : 4
```

*61 already pass `restricted`. Of the other 79, 52 need only one small securityContext block. The last 27 need real work.*

### The review

Vikram leads the review, and Sanjay starts it: "Nobody here did anything careless. We took every shortcut to meet a migration date. The cluster accepted all of them without any warning. That's what we're fixing."

- **Ritu** owns the clusters. She takes the action list.
- **Manoj** takes the network policies, because he already owns the CNI (the cluster's network plug-in) and egress.
- **You** write the target design: a cluster where the same four-hour test ends at 09:06 with a refused connection.

## Under the hood

"Five findings," says Ritu. "Which door do we close first?"

"Let's count the doors first," says Sanjay.

**Authentication** asks who you are. **Authorisation** asks what you may do.

### Two doors and the request pipeline

Every action in Kubernetes is an HTTPS request to **kube-apiserver**. This is true for `kubectl apply` from a laptop, a controller creating pods, or a kubelet reporting status. Each request passes through the same gates, in this order:

1. **Authentication.** Who is this? It may be a client certificate, a bearer token or another configured method. Humans use an Entra token. Pods use a service account token.
2. **Authorisation.** May this identity do this verb (action) on this resource in this namespace? Kubernetes RBAC answers, or Azure RBAC for Kubernetes (through a webhook, which is a call to another service), or both.
3. **Mutating admission.** Webhooks and built-in plugins may *change* the object. For example, they add a sidecar (a helper container), add the Workload ID environment variables, or set default values.
4. **Schema validation** (is the object's shape correct?), then **validating admission.** Pod Security Admission, Gatekeeper (Azure Policy), image signature checks and other validating webhooks may *reject* the object.
5. **etcd** (the cluster's database). Only now is the object saved. Then controllers and the kubelet act on it.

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

Think of a hospital:

- Authentication is showing your badge at the front desk.
- Authorisation is which wards your badge opens.
- Admission is the pharmacist. They check every prescription before giving the medicine, even from a senior doctor. They refuse the ones that break the rules.
- The network is the corridors.
- IMDS is an unlocked cupboard in every ward, with the ward's master key inside.

**In plain English:** every change to a cluster is a request to the API server. It asks in a fixed order: who are you, may you do this, should the request be changed, and does it break any rules? Only what passes is saved, and only what is saved runs. A hospital badge is checked once at the door, but the API server checks **every request**.

#### Worked example: one bad pod, in month 7 and in month 8

The testers' last move at 10:40 was one `kubectl apply` of a pod with `privileged: true`, `hostPID: true` and a `hostPath` of `/`:

| Gate | Month 7 | Month 8 |
|---|---|---|
| Authentication | leaked admin client certificate: accepted | no admin credential exists. An Entra token with MFA is needed |
| Authorisation | `cluster-admin`: allowed | Reader in `basket`: `403` |
| Validating admission | nothing installed: allowed | even an admin with extra rights from PIM hits PSA `restricted`: rejected, with each broken rule listed |

"Isn't one good gate enough?" asks Vikram.

"Until somebody gets past it," says Sanjay. "Month 8 refuses the same request twice, in two separate ways."

Each gate assumes that someone got past the gate before it.

> **Boundary check:** these gates protect the API server and nothing else. Some traffic never passes through them: pod to pod, a pod calling IMDS, and a pod calling Azure. That is exactly how the 09:06 path went around them.

**Special cases and exceptions:**

- **Reads skip admission.** `get`, `list` and `watch` meet only authentication and authorisation. So no admission policy can stop someone with `list secrets` from reading them. Only RBAC can.
- **Webhooks can be down.** If a webhook cannot be reached, its `failurePolicy` decides. It either blocks every matching write or lets everything through. For example, the webhook is down for ten minutes. With one setting, no new pod starts. With the other, every pod starts unchecked. PSA is built into the API server, so it does not have this gap.

### Authentication: Entra ID in, local accounts out

With **AKS-managed Microsoft Entra integration**, humans sign in to the cluster with Entra. Their kubeconfig holds no secret. The steps are:

- The kubeconfig calls **kubelogin**, a small helper program that fetches sign-in tokens.
- kubelogin gets an Entra access token for the AKS server application. It can sign in interactively, with the Azure CLI's login, with a managed identity, or with workload identity in a pipeline.
- `kubectl` sends that token, and the API server checks it.

The token comes from Entra, so every Entra rule applies: MFA, Conditional Access (compliant device, location), sign-in risk, disabled accounts and sign-in logs.

**Local accounts** are the back door. Every AKS cluster can issue a **cluster admin credential** based on a client certificate. It is not an Entra identity, so none of the rules above apply.

Anyone who holds the file is cluster-admin. With `--disable-local-accounts`, AKS stops issuing it, and `az aks get-credentials --admin` fails. This is the most important setting in this chapter, because it makes Entra the only way in.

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

*A request signed in with Entra, with Azure RBAC. Nothing on the laptop is a long-lived secret.*

Pipelines use the same steps with a federated identity. The pipeline signs in to Azure with workload identity federation, with no stored password. Then kubelogin turns that into a cluster token. The pipeline side is covered in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation).

**In plain English:** with Entra integration, the company's sign-in system answers the cluster's "who are you?", with all its rules. A local account is a second answer that skips those rules.

**An everyday example:** a hotel's front desk gives out key cards and can cancel them at any moment. A local account is a brass master key that the builders left under the doormat. Nobody signs for it and nobody can cancel it.

`--disable-local-accounts` does not hide the brass key better. It changes the locks, so no brass key fits. A cancelled hotel card fails at the next door. An Entra token is slower: it stays valid until it expires, usually within the hour.

#### Worked example: an engineer leaves on a Friday

Say an engineer leaves at 17:00, and their Entra account is disabled at 17:05.

- **In month 7**, an admin kubeconfig they downloaded before still works on Saturday, from anywhere. No sign-in log records it.
- **In month 8**, kubelogin cannot get a new token. The last token expires within about 60 to 90 minutes after it was issued. Authorised IP ranges mean it does not work from home anyway.

> **Boundary check:** Entra integration covers humans and pipelines, not service accounts or the kubelet. It cannot take back a token it has already issued. Disabling local accounts closes the back door. It does not make a stolen token expire sooner. That is why it still matters who can reach the API server over the network.

**Special cases and exceptions:**

- **Saved tokens last longer than group changes.** Removing someone from `sg-basket-squad` does not change the token already saved by kubelogin. For example, somebody changes teams at 10:00. For a short time, their old token still opens `basket`. See [Tokens are cached: what that means for role changes](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes).
- **Admin files downloaded earlier.** Check the current AKS docs: does disabling local accounts cancel certificates that were already issued? If you are not sure, replace the cluster certificates (`az aks rotate-certs`). This interrupts service, so plan a time for it. Then prove it with one of the eleven old files.

### Authorisation: Kubernetes RBAC and Azure RBAC for Kubernetes

**Kubernetes RBAC** has four objects:

- A **Role** grants verbs (`get`, `list`, `watch`, `create`, `update`, `patch`, `delete`) on resources (`pods`, `deployments`, `secrets`) in **one namespace**.
- A **ClusterRole** grants the same kinds of rights cluster-wide, or on cluster-scoped resources such as nodes and namespaces. It can also be used as a reusable template in many namespaces.
- A **RoleBinding** grants a Role or ClusterRole to subjects **in one namespace**.
- A **ClusterRoleBinding** grants a ClusterRole to subjects **in every namespace**.

Subjects are users, groups (with Entra integration, the group's **object ID**) and service accounts. RBAC is **allow-only and additive**: there are no deny rules, and a subject's rights are the union of every binding that names it.

**Azure RBAC for Kubernetes authorisation** moves the same decisions into Azure. You assign Azure roles to Entra users and groups. The scope is the cluster or a single namespace (`<cluster resource ID>/namespaces/basket`). An authorisation webhook checks those assignments on every request. Four built-in roles cover most needs:

| Built-in role | Roughly equivalent to | Typical holder at CloudCart |
|---|---|---|
| Azure Kubernetes Service RBAC Reader | view in a namespace, no Secrets | developers in other squads' namespaces |
| Azure Kubernetes Service RBAC Writer | edit most objects in a namespace, no Roles or bindings; but it can read Secrets and run pods as any service account there, so it can reach that account's rights | a squad's own namespace, in non-production |
| Azure Kubernetes Service RBAC Admin | admin in a namespace, including Roles | the squad lead, through PIM |
| Azure Kubernetes Service RBAC Cluster Admin | cluster-admin | break-glass only, through PIM |

Separately, an identity needs **Azure Kubernetes Service Cluster User Role** to download the (secret-free) kubeconfig at all. The old **Cluster Admin Role**, which downloads the local admin credential, becomes irrelevant once local accounts are disabled.

"My Azure role is Reader," says Amit. "So I can only read."

"In Azure, yes," says Ritu. "But the month 1 binding in the cluster still says `cluster-admin`."

When both are enabled, a request is allowed if **either** Kubernetes RBAC or Azure RBAC allows it. So in practice the effective rights are the union. Check the current AKS docs for the exact evaluation behaviour on your version, but design as if it were a union. A forgotten ClusterRoleBinding to `cluster-admin` defeats every careful Azure role assignment.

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

**The everyday analogy:** a keyring filled from two cabinets. There are no "anti-keys", so the only way to know what someone can open is to count every key from both cabinets. But a real key opens one door. Some Kubernetes keys can be used to cut more keys, as the next section shows.

#### Worked example: Amit's keyring, the morning before the clean-up

Amit holds, illustratively: Cluster User Role, Reader on `namespaces/basket`, PIM-eligible Writer on `basket`, and, through the engineers group, the month 1 `engineers-cluster-admin` binding. While that last key exists, the union is `cluster-admin`, and `kubectl auth can-i '*' '*' --all-namespaces --as=probe --as-group=<engineers-group-object-id>` says `yes`. Once Ritu deletes the binding (section 2 of the production YAML), it says `no`.

> **Boundary check:** RBAC decides which API verbs you may use, not what the objects you create may do. What a pod may ask for is admission's job, and RBAC knows nothing about time, approval or reason. That's what PIM adds on the Azure side.

**Edge cases and exceptions:**

- **Groups are object IDs, not names.** A Kubernetes RoleBinding naming `sg-basket-squad` by display name binds nobody, silently. For example, the squad gets a 403 all morning, and the YAML looks right to everybody. Azure role assignments resolve names for you.
- **Aggregated ClusterRoles grow on their own.** `admin`, `edit` and `view` absorb rules from any ClusterRole carrying the matching aggregation label. So an operator install can quietly widen `edit`. Re-read it after each one.

> **Mini-challenge:** someone wants to neutralise the month 1 binding quickly. They propose leaving the ClusterRoleBinding in place. But they would remove every Azure role assignment the engineers group holds on the cluster. Does that close finding 3?

<details><summary>Answer</summary>

No. A request is allowed if **either** authoriser says yes, and the ClusterRoleBinding still says yes to everything; Kubernetes RBAC has no deny rule to cancel it. Delete the binding, then prove it with `kubectl auth can-i`.

</details>

### The permissions that are secretly admin

Least privilege in Kubernetes is harder than it looks, because several ordinary-sounding rights are equivalent to much bigger ones:

- **`create` on `pods`** in a namespace lets you run as **any service account in that namespace** and mount any Secret there. The same is true for `create` on anything that creates pods: Deployments, Jobs, CronJobs, DaemonSets. If that namespace allows privileged pods, it's node root.
- **`get` or `list` on `secrets`** reads every secret in scope. `list` returns the values too, not just the names.
- **`pods/exec`** and **`pods/attach`** give a shell in someone else's container, with its identity.
- **`escalate`, `bind` and `impersonate`** let you grant yourself rights or act as someone else.
- **`nodes/proxy`** reaches the kubelet API directly, around most admission controls.
- **`update` on `validatingwebhookconfigurations`** can switch off your guardrails.

That's why "developers have Writer on their own namespace" is reasonable in development and too much in production. In production, CloudCart's squads get **Reader** on their own namespaces. They deploy only through GitOps ([Chapter 10 · GitOps continuous delivery with Flux and Argo CD](#k8s-gitops)). They request **Writer** through PIM for an hour when they need to debug.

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

- **The Writer role allows it.** The AKS docs for Azure Kubernetes Service RBAC Writer warn about this. The role allows reading Secrets and running pods as any service account in the namespace (check the current description). Keep this in mind when you read the "edit" row in the earlier table.
- **`patch` on a Deployment is really `create pods`.** A new pod template can name any service account. If a team only changes the number of pods, grant `deployments/scale`.

### Checking rights with kubectl auth can-i

`kubectl auth can-i` asks the API server's real authoriser (the part that decides yes or no).

- A specific question ("can I delete pods in checkout?") counts every binding. With Azure RBAC, it also counts every role assignment.
- `--list` is weaker. With a webhook authoriser such as Azure RBAC, it may show only what Kubernetes RBAC grants. So treat its output as incomplete. For anything important, ask specific questions.

Use it to check yourself. To check others, use impersonation (asking as another user). That needs the `impersonate` right, so it is a tool for platform admins.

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

Put the last two commands in a scheduled job. The month 1 `cluster-admin` binding stayed for six months because nothing checked for it.

**In plain English:** do not read YAML and guess. Ask the cluster's own decision-maker whether an identity may do something. It is like trying a key card in the lock, but the door never opens.

> **Boundary check:** `can-i` answers only the authorisation question. A `yes` to `create pods` does not mean a certain pod will pass admission. `kubectl apply --dry-run=server` runs admission and saves nothing.

**Special cases and exceptions:**

- **`--list` can be incomplete with Azure RBAC.** It uses a rules review that only the built-in RBAC authoriser answers fully. So rights from Azure role assignments may be missing. Specific questions are checked against both authorisers. For humans, ask specific questions, or list role assignments at the cluster scope.
- **A `no` to `'*' '*'` does not mean all is safe.** The answer is `yes` only for wildcard (everything) grants. So check the secretly-admin rights one by one.

### Workload identity: how a pod proves who it is

Humans now prove who they are with Entra. Pods need the same thing, without a password. The Security track explains workload identity federation in general.

Entra trusts a short-lived token signed by another issuer. The token must match a **federated identity credential** (the trust rule) on a user-assigned managed identity or an app registration. Here is what Kubernetes adds, step by step.

**1. The cluster becomes an OIDC issuer** (a system that signs identity tokens). With `--enable-oidc-issuer`, AKS publishes two public things: an OpenID Connect discovery document, and the public keys (JWKS).

The API server signs service account tokens with the matching private key. Anyone, including Entra, can fetch the public keys and check a token's signature. The private signing key never leaves the control plane (the managed part of the cluster).

**2. The kubelet asks for a projected service account token.** A pod that chooses this gets a **projected volume** of type `serviceAccountToken`. (A projected volume is a folder of files added to the pod.) The kubelet calls the API server's **TokenRequest** API to get a JWT (a signed token) for that pod's service account. It contains:

- `iss`: the cluster's OIDC issuer URL;
- `sub`: `system:serviceaccount:<namespace>:<service account>`, for example `system:serviceaccount:basket:basket-api`;
- `aud`: `api://AzureADTokenExchange`;
- `exp`: a short lifetime, usually an hour;
- a link to the pod object, so the token stops being valid when the pod is deleted.

The kubelet writes it to a file in the pod and **replaces it before it expires** (after most of the lifetime has passed). The old method was very different. It used long-lived service account token Secrets, which never expired and were stored in etcd.

**3. A mutating webhook connects everything.** The Workload ID add-on (`--enable-workload-identity`) runs a mutating admission webhook. It acts on a pod only if two things are true: the pod has the label `azure.workload.identity/use: "true"`, and its service account is annotated with a client ID.

It then adds the projected token volume and four environment variables: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_FEDERATED_TOKEN_FILE` and `AZURE_AUTHORITY_HOST`.

**4. Entra swaps the token.**

- The Azure SDK's `WorkloadIdentityCredential` reads the file.
- It sends it to Entra's token endpoint as a **client assertion** (proof of who the client is) in a client credentials grant (a sign-in with no user).
- Entra fetches the cluster's public keys and checks the signature.
- It looks for a federated credential on the managed identity whose **issuer, subject and audience match exactly**.
- If one matches, Entra returns an access token for the requested resource, such as Key Vault, Service Bus or Azure Database for PostgreSQL.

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

This leads to three design results.

- **The namespace and service account are now part of your Azure security boundary.** Suppose someone can create a pod with service account `basket-api` in `basket`. Then they can act as `id-basket-api-prod`. That is another reason why `create pods` is a powerful right. It is also why each service gets its own service account and its own managed identity.
- **One identity per service per environment**, with data-plane roles (rights to the data itself) at the smallest scope. Not one identity for the whole namespace, and never the kubelet identity.
- **Pod-managed identity is gone.** The old AAD Pod Identity add-on caught the IMDS calls from pods. It was deprecated, and Workload ID replaces it. Move anything that still uses it, and check the current docs for the final removal date.

> **Why a user-assigned identity, and not a system-assigned one?** A system-assigned identity is born with an Azure resource, and a pod isn't one. `id-basket-api-prod` exists before the first deployment, so its roles are ready when the pod starts. It also stays when Ritu builds the cluster again. **I'd change when** the program is one VM or one app, and its rights must disappear together with it. [Duel in detail](#why-identity/h-system-assigned-or-user-assigned)

> 🔗 **Deep dive:** the federated credential fields, the C# credential choice and the Bicep (Azure's infrastructure code) for the identity are in [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential). Chapter 6 uses the same identity for Key Vault CSI in [Chapter 6 · ConfigMaps, Secrets and Key Vault integration](#k8s-secrets-config).

**In plain English:** a pod proves who it is to Azure without a password.

- Kubernetes gives it a short-lived signed note that says "service account X in namespace Y".
- Entra checks the signature with the cluster's published keys.
- Entra finds the matching entry that you set up, and swaps the note for an Azure token.

**An everyday example:** a hospital wristband. The ward prints one for each patient, with the ward's stamp. The pharmacy has never met the patient.

But it trusts the stamp, and it has its own list of who may collect what. A wristband is fixed to a person, though. The token is a file, and a file can be copied.

#### Worked example: what order-worker does at 07:00

The times are illustrative.

- 07:00:01: the kubelet writes a token for `system:serviceaccount:checkout:order-worker`, valid for about an hour.
- 07:00:03: `WorkloadIdentityCredential` sends it to Entra. Entra matches `aks-checkout-order-worker` on `id-order-worker-prod` and returns a Service Bus token.
- The kubelet replaces the file at about 80% of its lifetime.
- 09:30: a rollout (release of a new version) deletes the pod. The API server rejects its old token, but Entra does not know.

> **Boundary check:** Workload ID removes stored secrets, not **bearer tokens** (tokens that work for whoever holds them). Entra checks issuer, subject, audience, signature and expiry. It cannot ask whether the pod still exists. A token copied from a hacked pod can be swapped from anywhere until it expires. Short lifetimes, narrow roles and PSA limit the damage.

**Special cases and exceptions:**

- **One typing mistake, and nothing shows until the app runs.** Say a federated credential is written for `...:checkout:orders-worker`. It deploys with no error and fails at the first Azure call with `AADSTS70021` (no matching federated identity record). Build the subject from one variable, shared by the identity's IaC (infrastructure as code) and the ServiceAccount.

> **Mini-challenge:** in a DR (disaster recovery) practice, Ritu builds `aks-cloudcart-prod-weu` from the same GitOps repo. Every pod passes readiness. Then `order-worker` logs `AADSTS70021` on its first Service Bus call. The YAML is the same. What is missing?

<details><summary>Answer</summary>

A federated credential for the DR cluster's issuer. The subject and audience match, but the new cluster publishes a different OIDC issuer URL.

- Add a second credential to each identity, in the same IaC as the identity. Each identity has a small limit on them, so check the docs.
- Add "can every identity get a token?" to the DR smoke test (a quick basic test). Readiness probes do not test the Azure token path.

</details>

### IMDS: the unlocked cupboard in every ward

The **Azure Instance Metadata Service** is at `169.254.169.254`. This is a link-local address, which can be reached only from inside the VM. It needs a `Metadata: true` header.

It rejects requests that carry `X-Forwarded-For`. This stops simple server-side request forgery, or SSRF (tricking a server into calling a URL for you). IMDS hands out tokens for **every managed identity assigned to the VM**.

On an AKS node that includes the kubelet identity. It may include others that someone attached to the scale set (the group of VMs).

The problem is that "inside the VM" includes every pod on it. Pod traffic to `169.254.169.254` goes through the node, so IMDS cannot tell a pod from the kubelet. The header checks against SSRF do not help either. An attacker with a shell can set any headers they like.

Close it in three layers:

1. **Block the route.** Use a network policy that denies egress to `169.254.169.254/32` for every pod that is not on the host network (the node's own network). With Cilium this is a normal egress rule (shown later). AKS has also offered a cluster-level option to limit IMDS access from non-host-network pods. Check the current docs for its status and flag names before you depend on it. Pods on the host network, such as some system add-ons, are not affected. That is why you must check them more carefully.
2. **Make the prize smaller.** The kubelet identity gets `AcrPull` on `crcloudcart` and nothing else. The week 3 storage role is removed. No other identities are attached to node scale sets. Add-ons that need Azure rights get their own identities.
3. **Remove the need.** Workloads use Workload ID, which never uses IMDS. After the fix, a pod has no good reason to call `169.254.169.254` at all. So blocking it breaks nothing you care about.

> **Watch out!** Before you block IMDS in the whole cluster, list what calls it. Old SDK versions, leftovers of pod-managed identity and some third-party agents expect it. First run the policy in audit or watch-only mode. Cilium's Hubble flow logs (records of network traffic), part of ACNS monitoring, show who talks to `169.254.169.254`. Fix those callers, then enforce.

**In plain English:** IMDS gives the VM's identity tokens to anything inside the VM. On AKS that includes every pod. Think of the cupboard in the heading:

- the `Metadata: true` header is only a "staff only" sign on the door;
- the network block is a real lock;
- `AcrPull` only means the cupboard has just one small key left in it;
- Workload ID means staff no longer need the cupboard.

#### Worked example: the 09:06 curl, before and after

| | Month 7 | Month 8 |
|---|---|---|
| The `curl` from a pod | a token for the kubelet identity | no answer. The flow logs record the drop |
| If the block fails, as it did on one pod | the same token | a token that can only download images |
| Who notices | nobody | Defender raises an alert when a pod asks for an IMDS token |

The middle row is what really happened in Sanjay's month 8 retest: the token was worth little, and the alarm went off.

> **Boundary check:** the block protects the node's identity from ordinary pods. It does nothing about host-network pods, or code on the node itself. It does not affect Workload ID tokens, which come from a file. The header stops only simple SSRF, where an attacker can only make the app fetch a URL. With a shell, the attacker sets any header they like.

**Special cases and exceptions:**

- **Do not mix it up with `168.63.129.16`.** This is the Azure platform address for DNS (name lookup) and health probes. CoreDNS (the cluster's DNS server) sends queries to it. If you block it by mistake, name lookup fails in the whole cluster.
- **The cluster-wide rule covers `kube-system` too,** because `endpointSelector: {}` selects every pod that is not on the host network. If an add-on really needs access, exclude it by label. Do not make the rule weaker.

### Network policy: from open-plan office to keycard doors

Kubernetes networking is flat by design: every pod can reach every other pod's IP, across namespaces and nodes. That is the open-plan office. [Chapter 4 · Kubernetes networking and Azure CNI deep dive](#k8s-networking) explained how Azure CNI Overlay and Cilium move those packets. Network policy is how you add doors.

A **NetworkPolicy** is YAML that belongs to one namespace. It selects pods by label. It lists who may talk to them (ingress) and whom they may talk to (egress). The rules work like this:

- **A pod that no policy selects is open** in both directions. That is the default, and it is what Sanjay found.
- **When any policy selects a pod for one direction, that direction becomes deny-by-default** for the pod. Only traffic that matches some policy's allow rules gets through.
- **Policies are allow lists that add together.** A standard NetworkPolicy has no "deny", and the order of policies does not matter.
- The other side of a connection is the peer. It is chosen by **pod labels**, **namespace labels** or **IP blocks**. Every namespace has `kubernetes.io/metadata.name`. IP blocks are ranges of addresses, with `except` to leave some out.
- **DNS is egress too.** A default-deny egress policy blocks DNS until you allow UDP and TCP port 53 to CoreDNS in `kube-system`. For example, `checkout-api` may call `basket-api`, but it can't look up the address. This is the most common thing that breaks on the first day.

The pattern is always the same: **default-deny in every app namespace, then one small policy for each real connection.**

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

*Block everything, then open doors one by one. Solid arrows are allowed. Everything else, including IMDS, is refused.*

**Who enforces it.** A NetworkPolicy does nothing until a **network policy engine** enforces it. AKS offers three, and you choose when you create the cluster:

| Engine | How it enforces | Status on AKS | Notes |
|---|---|---|---|
| **Cilium** (Azure CNI Powered by Cilium) | eBPF programs (small programs inside the Linux kernel) on each pod's network interface, based on identity | GA, the AKS Automatic default | scales well, adds CiliumNetworkPolicy, needed for ACNS FQDN filtering |
| **Calico** | iptables (Linux firewall rules) or eBPF, depending on the mode | supported | mature, its own policy types, open-source or paid tiers |
| **Azure Network Policy Manager (NPM)** | iptables and ipsets | **Linux NPM retires 2028-09-30** | do not choose it for new clusters. Plan a move away |

**Why eBPF matters.**

- With iptables, policies become long lists of rules, and every packet goes through the list. With thousands of pods and policies, rule updates get slow and the lists get long.
- Cilium turns policy into small eBPF programs in the kernel. They use a number for each pod, called its **security identity**. It comes from the pod's labels, not from its IP address.
- A packet's identity is looked up once in a hash map (a fast lookup table). The allow or deny decision takes the same short time, however many rules exist.
- When a pod moves and gets a new IP, its identity stays the same. So the policy does not need to change.

Chapter 4 explains how eBPF moves packets. The point here is that policy checks stay fast and steady as CloudCart grows.

```mermaid
flowchart TB
  PKT["Packet from basket-api<br/>to checkout-api"] --> HOOK["eBPF program on<br/>the pod interface"]
  HOOK --> ID["Look up source<br/>security identity"]
  ID --> MAP{"Policy map:<br/>identity, port,<br/>direction allowed?"}
  MAP -->|"yes"| FWD["Forward to<br/>destination pod"]
  MAP -->|"no"| DROP["Drop and record<br/>a flow log entry"]
```

*Cilium checks a packet with one lookup. iptables may walk through hundreds of rules for each packet.*

**ACNS: FQDN egress, L7 policy and flow logs.** A standard NetworkPolicy works on IPs and ports. That is hard for outgoing traffic to a name like `api.payments-provider.example`, whose IPs change every day. **Advanced Container Networking Services (ACNS)** is a paid add-on for Cilium clusters. It adds:

- **FQDN filtering** (FQDN means a full domain name). A CiliumNetworkPolicy with `toFQDNs` allows egress to named domains. Cilium's DNS proxy watches the DNS answers the pod gets. It opens the right IPs for as long as each answer is valid (its TTL). FQDN filtering needs Cilium.
- **L7 policy** (rules at the application level): rules on HTTP method and path (and other protocols, check the docs). For example: "`order-worker` may `POST /internal/reserve` on `checkout-api`, and nothing else".
- **Observability** (seeing what happens): flow logs and metrics through Hubble. This shows you what a policy will block before you enforce it.

Check the current docs for which ACNS features are GA, and for their price. FQDN rules in the cluster do not replace **Azure Firewall** at the edge of the VNet (Azure's private network). CloudCart uses both:

- the cluster says which *pod* may reach which domain;
- the firewall says what may leave the VNet at all, and logs it.

> 🔗 **Deep dive:** egress through a central hub firewall with your own routes is in [Hub-spoke topology](#az-hub-spoke). Segmentation (splitting the network) as a Zero Trust control is in [NSGs, ASGs and segmentation](#sec-zero-trust/h-nsgs-asgs-and-segmentation). Whether you need mTLS (both sides show certificates) on top of network policy is discussed in [mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill).

**In plain English:** a network policy is a guest list for a group of pods: who may call them, and whom they may call.

Think again of the keycard doors in the heading. The morning after they are fitted, someone always finds the kitchen locked. In Kubernetes the kitchen is DNS.

But a keycard checks who you are, and a NetworkPolicy checks where a packet came from. So it cannot tell a hacked sidecar from the app in the same pod.

#### Worked example: the Redis in platform, before and after

This is Manoj's month 8 change for `platform` (the detail is illustrative):

- Two weeks of Hubble flow logs showed that only `basket-api` and `checkout-api` connected to Redis on port 6379.
- He applied `default-deny` and `allow-dns`, then one ingress rule for those two callers.
- In the retest, the connection from `image-resizer` just waited, and the flow logs showed a policy drop.

Redis got a password check anyway: network policy is one layer, not a way to check identity.

> **Boundary check:** NetworkPolicy works at L3/L4, which means on pod IP addresses and ports. It does not check identity by sign-in, does not encrypt, and does not see HTTP paths (that is ACNS L7). It does not cover host-network pods. The edge of the VNet is the job of the firewall and the NSGs (network security groups).

**Special cases and exceptions:**

- **Traffic from the pod's own node is allowed** by the Kubernetes rules, whatever the policies say. That is why kubelet probes (health checks) still work with default-deny.
- **Labels are now a security boundary.** Anyone who can create a pod with the label `app: basket-api` in `basket` passes Redis's rule. This is the secretly-admin list again.

This is Manoj's first draft of the `checkout-api` half of that rule. He meant "only `checkout-api` pods in `checkout`":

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

> **Mini-challenge:** find the bug. Who can reach Redis on port 6379?

<details><summary>Answer</summary>

The dash before `podSelector` makes two separate peers, joined by OR. So it allows:

- **every** pod in `checkout`,
- **or** any pod with the label `app: checkout-api` in `platform`, the policy's own namespace.

Remove that dash, so that both selectors are in one item. Then it means "pods with this label in that namespace". The `allow-dns` policy in section 6 uses this AND form on purpose.

</details>

### Pod Security Admission: the building regulations

A container is a Linux process with namespaces and cgroups around it (walls that limit what it sees and uses). [Chapter 1 · What a container really is: Linux internals and OCI images](#k8s-containers) showed this. Those walls are thin if the process:

- runs as root with every capability,
- can call any system call (request to the kernel),
- and can mount the host's files.

**Pod Security Admission (PSA)** is a built-in validating admission check. It refuses pods that ask for those powers.

PSA has three **levels**. Each is a fixed set of checks that the Kubernetes project maintains:

| Level | What it allows | Use for |
|---|---|---|
| **privileged** | anything | system namespaces with trusted infrastructure only |
| **baseline** | blocks the known ways to gain more power: privileged containers, host namespaces, `hostPath`, host ports, added dangerous capabilities | a step on the way, or third-party software that cannot yet meet restricted |
| **restricted** | baseline plus: must run as non-root, must set `allowPrivilegeEscalation: false`, must drop ALL capabilities (only `NET_BIND_SERVICE` may be added back), seccomp must be `RuntimeDefault` or `Localhost`, only some volume types | every application namespace |

There are also three **modes**, set on each namespace with labels:

- `enforce`: reject pods that break the rules;
- `audit`: allow them, but record it in the API server audit log;
- `warn`: allow them, but show the user a warning.

Each mode can use a different level. CloudCart introduced it like this:

- For two weeks: `enforce: baseline`, plus `warn: restricted` and `audit: restricted` everywhere. This listed every workload that would fail.
- Then `enforce: restricted`, one namespace at a time.

Fix `enforce-version` to a Kubernetes minor version (for example `v1.37`). Then an upgrade cannot make the rules stricter without you knowing.

One important detail: PSA checks **pods**, and a controller creates a Deployment's pods. If a Deployment's template breaks `enforce`, the Deployment is still accepted. But its ReplicaSet cannot create pods. You learn this from events, not from `kubectl apply`. The `warn` mode is what shows you the message when you apply.

**What each securityContext field protects against.** `restricted` requires most of these. It does not require `readOnlyRootFilesystem`, but CloudCart's standard does.

| Field | What it stops | Linux mechanism |
|---|---|---|
| `runAsNonRoot: true`, `runAsUser: 10001` | a process running as user number 0 (UID 0, root). It owns files and is root on the host if it escapes | user IDs |
| `allowPrivilegeEscalation: false` | setuid programs and similar tricks that gain more rights than the parent process | the `no_new_privs` flag |
| `capabilities: drop: ["ALL"]` | the parts of root power a container gets by default, such as `NET_RAW` (fake network packets) and `CHOWN` | Linux capabilities |
| `seccompProfile: RuntimeDefault` | rare system calls that kernel attacks depend on | seccomp system call filtering |
| `readOnlyRootFilesystem: true` | attackers adding tools or changing programs in the image | the container's main disk is mounted read-only |
| `privileged: false` (the default) | full access to devices and every capability, which is in effect root on the host | all of the above, switched off |
| no `hostPath`, `hostPID`, `hostNetwork` | seeing and touching the node's files, processes and network | sharing the host's namespaces |
| `automountServiceAccountToken: false` | a stolen pod also giving away a Kubernetes API token | the old-style token is not mounted |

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

*Each branch closes a different escape route. Together they turn "root in the container" back into "a process in a box".*

Two newer tools are good to know:

- **User namespaces** (`hostUsers: false`) turn root inside the container into a normal user on the host. This stops many escapes. Support has been improving over recent Kubernetes releases, so check the current status for your AKS version and node OS.
- **AppArmor** profiles on Ubuntu nodes, and SELinux on Azure Linux, add fixed access rules on top of the runtime's defaults.

> **Aha!** `readOnlyRootFilesystem` breaks more apps than any other field. The fix is nearly always one `emptyDir` (a temporary folder) mounted at `/tmp`. .NET writes to `/tmp` for some diagnostics and data protection keys, and Node.js tools often keep cache files there. Chiseled .NET images (very small images) (`mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled`) already run as non-root with no shell. So they pass `restricted` easily.

**In plain English:** PSA refuses any new pod that asks for dangerous powers. It uses one of three fixed rule books, chosen for each namespace.

Think of the building rules in the heading:

- `privileged` is an empty field with no rules;
- `baseline` means "no clearly deadly traps";
- `restricted` is a modern building code.

PSA checks each **new** pod at the door. It never checks a running one again.

#### Worked example: the vendor log shipper

This is the illustrative month 8 plan for the 10:05 DaemonSet in its `logging` namespace.

- Its chart could mount `/var/log` read-only instead of `/`, and drop `privileged`.
- But any `hostPath` still fails `baseline`.
- So `logging` became a written exception, with an owner (Ritu) and a review date.
- It has `warn` and `audit` at `baseline`, so the exception stays visible every time someone applies it.
- An Azure Policy rule allows only that read-only path. PSA's three levels cannot express such a rule.

> **Boundary check:** PSA checks pod specs when pods are admitted, and nothing more. It does not remove running pods, check images or limits, or stop a kernel attack from a pod that follows every rule. It makes the easy escapes impossible. For the rest, see [Root in a container vs a real breakout](#k8s-containers/h-root-in-a-container-vs-a-real-breakout).

**Special cases and exceptions:**

- **`kubectl debug` is checked too.** A debugging profile that asks for extra capabilities is refused in a `restricted` namespace. Agree how you will debug before you need it at night.

> **Mini-challenge:** imagine `image-resizer` still runs as root. On Tuesday, Ritu labels `catalog` with `enforce: restricted`, and nothing complains. On Thursday night a node image upgrade empties `apps-2`, and `image-resizer` never comes back. Why? What should Tuesday have looked like?

<details><summary>Answer</summary>

`enforce` never touches running pods. On Thursday the node was emptied, so the ReplicaSet tried to create new pods, and PSA refused them. The Deployment still looks fine. Only the events explain it.

Tuesday should have gone like this:

1. Run the server-side dry run.
2. Use `warn` and `audit` for a fortnight (two weeks).
3. Fix the `securityContext`.
4. Only then use `enforce`.

</details>

### Azure Policy for AKS: the inspector for the whole estate

PSA works one namespace at a time, with three fixed levels. CloudCart also needs rules that PSA does not know, the same in every cluster:

- images only from `crcloudcart`;
- no `latest` tags;
- no Services of type LoadBalancer with public IPs;
- resource limits must be set.

The **Azure Policy add-on for AKS** installs two things in the cluster: **Gatekeeper** (the Open Policy Agent admission controller) and a small Azure Policy component.

- You assign policies in Azure, at a management group, subscription or cluster scope.
- The add-on turns them into Gatekeeper constraint templates and constraints (rule definitions and rules).
- Gatekeeper then checks every admission request against them.
- It reports the results back to Azure Policy, so they appear beside all your other Azure policies.

Policy changes reach the cluster at fixed sync times, not at once. Check the docs for the current timing.

Kubernetes policies can have these effects: **audit**, **deny** and, for some built-in policies, **mutate** (change the object to add defaults such as a seccomp profile). Built-in **initiatives** (groups of policies) contain the pod security standards for Linux workloads at baseline and restricted levels.

So you can enforce the same rules as PSA from Azure, with exceptions managed in one place. AKS Automatic turns on some of these rules by default, as deployment safeguards. Check the current docs for what it enforces.

PSA and Azure Policy overlap, and that is fine. CloudCart uses both:

- **PSA is the seatbelt inside the cluster.** It works even if the add-on is down. Developers see the same rules in kind (a small local Kubernetes) or a local cluster.
- **Azure Policy is for estate-wide rules and proof.** It gives the auditor one compliance report across clusters.

> 🔗 **Deep dive:** For policy effects, evaluation order, exemptions and policy as code (policy kept in files), see these. [All eleven effects](#az-governance-policy/h-all-eleven-effects), [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) and [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline).

**In plain English:** write a rule once in Azure. Every cluster enforces it and reports on it.

**An everyday example:** PSA is like the building rules that every builder knows. Azure Policy is like the city inspector. The inspector visits every site with the same checklist, adds local rules and writes one report for the auditor.

But the inspector is not on site every second. Policy arrives at sync times. If Gatekeeper is unhealthy, the result depends on how its webhook fails.

#### Worked example: a quick debug proxy at 16:30

An invented case: a squad member with Writer through PIM deploys a Docker Hub image tagged `latest` into `catalog`, behind a public LoadBalancer Service. Say PSA passes it.

Gatekeeper denies the pod, because the image does not match `^crcloudcart\.azurecr\.io/.+$`, and it names the constraint. If the built-in policy "internal load balancers only" is assigned, the Service fails too.

> **Boundary check:** `deny` stops new writes. It does not remove what already exists, which is only reported. It does not see reads. New assignments take one sync cycle to arrive. Gatekeeper is a webhook, so check whether it fails open (lets everything through) on your version. Raise an alert on the health of `gatekeeper-system`. Because of that gap, PSA stays on as the seatbelt.

**Special cases and exceptions:**

- **Excluded namespaces are open doors.** The assignment leaves out `kube-system`. So no human should have the right to create pods there.
- **Mutation clashes with GitOps.** A `mutate` effect makes Flux see drift (a difference from Git) on every sync. Put those defaults in Git, or tell Flux to ignore those fields.

### Validating admission policies: your own rules, without a webhook

Pod Security Admission gives you three fixed levels. Your own rules, such as "every Deployment needs a team label", need something else. A **ValidatingAdmissionPolicy** is built into Kubernetes, stable since 1.30. You write the rule in **CEL** (a small expression language), and the API server checks it itself.

**An everyday example:** a form at the post office has a box that must be filled in. The clerk checks it at the counter, and doesn't phone another office first.

It needs two objects:

1. The **policy** says which requests to check and what must be true.
2. The **binding** says where it applies and what to do on failure: `Deny`, `Warn` or `Audit`.

This pair rejects a Deployment without a `team` label in production namespaces.

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: { name: require-team-label }
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: ["apps"]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["deployments"]
  validations:
    - expression: "has(object.metadata.labels) && 'team' in object.metadata.labels"
      message: "Add a team label."
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata: { name: require-team-label-prod }
spec:
  policyName: require-team-label
  validationActions: [Deny]
  matchResources:
    namespaceSelector:
      matchLabels: { environment: production }
```

**Worked example:** CloudCart starts with `validationActions: [Warn, Audit]` for two weeks. Squads see warnings in `kubectl` and fix their files. Only then does the platform team switch to `Deny`.

Choose the tool with this table.

| Need | Use |
|---|---|
| Standard pod hardening | Pod Security Admission |
| The same rules and reports across many clusters | Azure Policy for AKS |
| A simple custom rule on one object | ValidatingAdmissionPolicy |
| A rule that must call another system | A webhook (a service of yours that the API server asks) |

**When not to use it:** it only says yes or no, so it can't add a missing value. It also can't look up an image signature in a registry.

**The mistake people make:** writing the policy and forgetting the binding. Without a binding, nothing is checked and no error appears. Test with a bad file, and expect to see it rejected.

### Signed images only: admission as the last supply-chain gate

Sanjay's fifth finding was that the cluster ran anything from anywhere. The first step is to allow only the `crcloudcart` registry.

"Then this one is closed," says Amit.

"Half of it," says Sanjay. "Who put the image into our registry?"

So the second step is to prove that an image in `crcloudcart` was **built by CloudCart's pipeline**, and not pushed by someone with a stolen token.

The pipeline signs each image after it is built and scanned. It uses **Notation** (the Notary Project), with a signing key kept in Key Vault. The signature is stored in ACR (Azure Container Registry) next to the image, as an OCI artefact (an extra file in the registry). At deploy time, an admission webhook checks it:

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

*Admission checks the signature on every pod. An image with no signature, or signed by anyone else, is rejected.*

**Ratify** is the open-source checking tool that connects to Gatekeeper. Azure Policy has had a built-in definition for signed images that uses it, and AKS has offered this as a feature (Image Integrity). Its status has changed over time.

So **check the current docs** before you choose between the managed option and running Ratify and Gatekeeper yourself.

Two rules are true either way:

- Deploy **by digest** (the image's exact fingerprint), not by tag. Then the image you checked is the image that runs.
- Check in **audit** mode first. Third-party images (CoreDNS, add-ons, vendor charts) are signed with other keys, or not signed at all. They need their own trust policies or exceptions.

> 🔗 **Deep dive:** This covers signing in the pipeline and SBOMs (lists of what is inside an image). It also covers SLSA provenance (a record of how it was built). See [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images), [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) and [SLSA: how much can you trust the build?](#sec-devsecops/h-slsa-how-much-can-you-trust-the-build).

**In plain English:** when the pipeline signs an image, it puts a seal on it that shows any change. Admission refuses anything without CloudCart's seal.

**An everyday example:** a pharmacist checks the hospital pharmacy's own seal on each bottle before giving it out. But a perfect seal on the wrong medicine is still the wrong medicine. A signed image with an unsafe library is a checked, unsafe image.

#### Worked example: a leaked push token

An invented case: a push token (a key that allows uploads) for `crcloudcart` was made for a one-time migration and never deleted. It appears in an old build log. Someone pushes a changed `checkout/order-worker` with a crypto-miner (a program that uses your machines to earn digital money). They use the last released tag.

| Control in place | Does the modified image run? |
|---|---|
| Allowed registry only | yes: it **is** in `crcloudcart` |
| Plus deploy by digest | not through the tag: Flux deploys the digest written in Git |
| Plus signature verification | no: even if Git is changed, there is no CloudCart release signature, so admission denies it |

> **Boundary check:** the check proves who built an image, at admission, for pods. It does not find vulnerabilities (Defender does that). It does not catch a signed image built from bad source code (SLSA provenance helps). It does not check running pods again after a key is cancelled.

**Special cases and exceptions:**

- **Certificates expire.** The trust policy may be unable to prove that a signature was made while the certificate was valid. Then every image fails at its next rollout. Plan for timestamping or signing again. Check the Notation and Ratify docs.
- **Every container counts.** Init containers (run before the app) and ephemeral containers (added for debugging) use images too. Check that the policy covers them.

### Defender for Containers: the alarm system

Everything so far is prevention (stopping bad things). **Microsoft Defender for Containers** is detection (noticing bad things). It covers what prevention misses:

- **Posture** (how safe the setup is): advice about the cluster's settings (local accounts on, no network policy, privileged pods), compared with standard benchmarks.
- **Vulnerability assessment**: it checks images in ACR, and images that are really running in the cluster. So you can tell which CVE (a published security bug) matters today.
- **Runtime threat detection**: a **sensor** (a DaemonSet using eBPF) watches what programs, files and the network do on nodes. It raises alerts such as "a shell started in a container", "a pod queried IMDS for a token", "a known crypto-miner ran", or "a privileged container was created".
- **Kubernetes audit log analysis**, for actions on the control plane, such as a new `cluster-admin` binding.
- **An admission-time component**, which can block deployments because of vulnerability results. Check the current docs for what is GA.
- **Agentless discovery**, which lists clusters and workloads without the sensor.

You pay per vCore (virtual processor core) of worker nodes. **Check the current pricing page**. Do not plan with numbers you remember.

Alerts go to Defender for Cloud. For CloudCart they also go into Microsoft Sentinel (Azure's security alert system), where Kiran's on-call team sees them. Sanjay ran his test again in month 8 with Defender on.

His first `curl` to IMDS came from a pod where the block was still in audit mode. It raised an alert within minutes.

**In plain English:** Defender watches for whatever got past every other control, and tells a person.

**An everyday example:** smoke alarms in a building with fire doors. The doors slow the spread. The alarm says there is a fire. But smoke alarms need no tuning. Alerts need an owner, a queue and narrow rules for hiding them, or they become noise.

#### Worked example: month 8, the same curl, a different ending

The times here are only an example. At 09:06 Sanjay's `curl` gets a token from the pod where the block is still in audit mode. The sensor sees it.

Minutes later, an incident that names the namespace, pod, node and image arrives in Kiran's Sentinel queue. Her runbook (written steps) cuts off the pod to keep the evidence. The success is that the alert had an owner.

> **Boundary check:** Defender detects. Except for its admission-time component, it does not prevent. It cannot see nodes that have no sensor. It cannot see control plane actions if their audit logs are not sent anywhere.

**Special cases and exceptions:**

- **An approved `kubectl exec` looks exactly like an attacker's shell.** Hide alerts only narrowly (this identity, this namespace, this time period). Never hide "all shells in `checkout`".
- **Audit logs must be turned on separately:** a diagnostic setting sends them to Log Analytics (Azure's log store). `kube-audit` is very large. `kube-audit-admin` leaves out reads and costs much less.
- **Cutting off a pod to study it needs care.** A new "deny all" NetworkPolicy cannot remove what another policy allows. Instead, change the pod's labels so that no allow rule selects it. `default-deny` still selects it, and its ReplicaSet starts a clean new pod. Or use a Cilium deny rule, which wins over allow rules.

### The API server's own door: public, restricted or private

Last, the API server itself. By default, an AKS API server has a **public endpoint**: an address on the internet, protected by sign-in. That is not unsafe by itself. But it means that any leaked credential, such as the admin kubeconfig, works from anywhere. There are three options, from lightest to strongest:

- **Authorised IP ranges.** The API server only accepts connections from a list of public IP ranges. Examples are the office's outgoing address, the CI runners' NAT gateway and the hub firewall's public IPs. It is simple and reduces the risk a lot. It does not help if the attacker is inside one of those ranges.
- **Private cluster.** The API server gets a **private endpoint** (a private IP address) in the cluster's VNet, and a private DNS zone (`privatelink.<region>.azmk8s.io`). It has no public address. (A public FQDN that points to the private IP can stay, if you want.) Engineers and pipelines must reach it from inside the network:
  - from the hub over VPN or ExpressRoute;
  - from a jump box (a small middle VM) through Bastion (Azure's safe remote access);
  - from your own CI runners in a peered (connected) VNet.

  `az aks command invoke` runs a command through the AKS control plane, with no network connection to the API server. It is useful for break-glass.
- **API server VNet integration.** There is no private endpoint. The API server is placed into a **delegated subnet** (a part of your VNet reserved for it), behind an internal load balancer. So nodes talk to it directly, with no tunnel. You can turn public access on or off without rebuilding the cluster. Check the current docs for its GA status, regions and subnet size.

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

*A private cluster: the API server can only be reached from networks you control. DNS must turn its name into the private endpoint's address.*

With a private cluster, the problem moves to DNS and network access. Most private cluster trouble comes from there: a runner that cannot resolve the private name, or a peered VNet with no link to the DNS zone. The same patterns apply as for any private endpoint.

> 🔗 **Deep dive:** private endpoint DNS, zone links and resolver design are in [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub).

**In plain English:** this setting decides who can even try to sign in.

**An everyday example:** think of a staff entrance. It can be:

- a door on the main street with a good lock;
- the same door with a guard who lets in only company vans;
- a door that opens only onto the staff car park inside the company's walls.

But "inside the walls" includes every peered VNet and every VPN user.

#### Worked example: a stolen token, three ways

Say malware (harmful software) copies an engineer's valid cluster token, which has 40 minutes left.

- With a public endpoint, it works from anywhere for 40 minutes.
- With CloudCart's temporary authorised ranges or a private cluster, it is useless unless the attacker is already behind the hub firewall or inside the network.

Limiting network access does not replace sign-in. It reduces where anyone can even try.

> **Boundary check:** a private API server checks nobody's identity, and does nothing about an attacker who is already inside. The 09:00 pod was inside. Pods reach the API server whatever this setting is. So for a hacked pod, RBAC and `automountServiceAccountToken: false` are what matter.

**Special cases and exceptions:**

- **Sending egress through a firewall changes the allow list.** If outgoing traffic goes through Azure Firewall, the firewall's public IP must be on the list. That is why CloudCart's list includes it. Check the docs for your outbound type.
- **`az aks command invoke` skips the network rules, not the identity rules.** It needs an Azure RBAC right and it runs a pod in the cluster. So give that right only through PIM.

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

*Seven layers. Sanjay's month 7 test went through all of them, because none existed. His month 8 retest stopped at layers five and four.*

**In plain English:** each control assumes that the one before it has already failed.

**An everyday example:** a castle has a water ditch, a wall, a gate and a strong inner tower. Each one assumes the attacker got past the one before. But stone does not change by itself, and settings do.

That is why the weekly check and the test every three months are part of the design.

#### Worked example: the month 7 timeline, replayed in month 8

| Month 7 step | Month 8 result | Layer |
|---|---|---|
| 09:06 IMDS token | dropped, or an alert where the block is still in audit | 5 and 7 |
| 09:11 and 09:19 images and backups | no token. The kubelet identity now has only `AcrPull` | 5 and 6 |
| 09:34 and 09:48 port scan and Redis | only DNS answers | 5 |
| 10:20 and 10:24 admin kubeconfig and `cluster-admin` | no admin credential; the binding is gone | 2 and 3 |
| 10:40 privileged pod | refused by PSA `restricted` | 4 |

"Seven layers," says Vikram. "So six of them may fail?"

"Only if they don't all fail for the same reason," says Sanjay.

> **Boundary check:** layers help only if they fail **independently** (one failure does not cause the others). Seven layers that all depend on one Entra group, one GitOps repo or one approver are really one layer with seven names.

> **Mini-challenge:** the report arrives on Tuesday, and you can deliver only three changes in the first two weeks. Which three?

<details><summary>Answer</summary>

Here is an order you can defend:

1. Delete the `cluster-admin` binding and disable local accounts (after you test break-glass).
2. Block IMDS and reduce the kubelet identity's rights.
3. Set PSA `enforce: baseline`, with `warn` and `audit` at `restricted`.

All three are cheap and make a big difference. Default-deny needs flow logs and a careful rollout, so it rarely fits into two weeks. Compare the quadrant chart below.

</details>

### Node agents and hardening scripts on AKS Automatic

AKS Automatic is a mode where Azure runs more of the cluster for you and applies safety rules by default. Some older habits no longer work there. It's better to learn that in design than during the move.

The first habit is a privileged agent on every node. A security or monitoring tool often runs as a DaemonSet (one pod on each node) with full access to the host. Automatic enforces the baseline Pod Security Standards. These refuse privileged pods, host networking, host process access and host paths. The pod is rejected when it is created.

The second habit is changing nodes by hand. Hardening scripts, VM extensions and SSH assume servers that you own and that live a long time. On Automatic, the node resource group is locked, and nodes are replaced with new images. A change made by hand would not last, even if it were allowed.

What you do:

- List every agent and script that touches a node, and say what each one protects against.
- Ask the vendor for a version that the platform supports, or use a built-in service such as Defender for Containers.
- Express hardening as policy and supported node settings, not as scripts.
- If a tool you must have needs host access, you can exclude its namespace from these rules. That removes their protection there. If that isn't acceptable or enough, choose AKS Standard, where you control the rules and carry the work.

A short trial settles it. Deploy each agent into a test Automatic cluster and read the admission errors. Then run a safe detection test and check that the alert arrives.

## Boundaries, trade-offs and anti-patterns

Most of these controls are the minimum for production. A few can cause trouble if you push them too far.

**Think of it like this:** lock the front door and the inside doors too. One lost key then doesn't open the whole building.

> [!IMPORTANT]
> When you block all traffic by default, allow DNS first. Without DNS, services can't find each other.

### When to use it

Almost everything in this chapter is the minimum for any production AKS cluster, not an optional extra:

- **Entra integration, local accounts disabled and Azure RBAC for humans**: always. A production cluster has no good reason to accept a credential that skips Entra.
- **Workload ID**: for every pod that calls an Azure service. It is free, and it removes a whole kind of secret.
- **Default-deny network policies with Cilium**: for every application namespace, from day one if you can. Adding them later means you must find every undocumented connection at once.
- **PSA `restricted`**: for every application namespace. Use `baseline` only with a written exception and an end date.
- **IMDS blocked from pods**: always, once Workload ID is in place.
- **Azure Policy for AKS**: when you have more than one cluster, or an auditor.
- **Signed images**: when you have a pipeline that signs, which should be soon after the first audit.
- **Defender for Containers**: for production clusters. Compare its price with the cost of not knowing about an attack.
- **A private API server, or at least authorised IP ranges**: for production. Choose private when you already have the network and DNS setup of a hub-spoke design (one central network with others connected to it).

### When NOT to use it

"Then close everything today," says Vikram.

"Then we can't work tomorrow," says Ritu. "Not even to repair it."

It is easy to overdo some controls:

- **Do not apply `restricted` to system namespaces.** `kube-system` and some add-on namespaces run trusted privileged parts. Examples are CSI node plugins (storage drivers) and the network dataplane (the part that moves packets). AKS manages those. Keep your apps out of them.
- **Do not go private before the network is ready.** A private cluster needs working hub DNS, VPN access and private CI runners. Without them, it blocks your own team more than any attacker. Authorised IP ranges are a good step in between.
- **Do not add a service mesh just for mTLS** if Workload ID, network policy and TLS at the gateway already handle the threats you care about. A mesh (helper proxies beside every pod) is a big amount of work to run. The Security track's [Template 1: VaultPay's Zero Trust rulebook](#sec-zero-trust/h-template-1-vaultpay-s-zero-trust-rulebook) is a good way to decide.
- **Do not write L7 policy for every connection.** It is powerful and expensive to maintain. Use it where the API is sensitive (admin endpoints, payment calls), and L3/L4 policy elsewhere.
- **Do not depend on Kubernetes RBAC for human access in a large estate.** You lose PIM, access reviews and central audit.
- **Do not make PSA or Policy exceptions permanent.** Every exception needs an owner and an end date, or the exceptions become the rule. For example, "until the vendor changes the chart" is not a date, so nobody looks at it again.

### Hard boundaries and costs

| Boundary | What it means in practice |
|---|---|
| RBAC is allow-only and additive | One forgotten binding gives rights you thought you had removed. Check the bindings, not what you meant to do. |
| Azure RBAC plus Kubernetes RBAC is effectively a union | A ClusterRoleBinding to `cluster-admin` beats careful Azure role assignments. |
| `create pods` implies every service account and Secret in the namespace | For security, treat it as namespace-admin. |
| Workload ID subjects match exactly | One federated credential for each namespace and service account pair. Check the limit per identity in the docs. |
| Token and role changes take time | Entra tokens are saved until they expire, so a removed role can keep working for a short time. |
| NetworkPolicy is L3/L4 and IP-based | No domain names or HTTP paths without Cilium extensions and ACNS, which is paid. |
| Host-network pods bypass pod network policy | And they can reach IMDS. Keep them few and trusted. |
| PSA levels are fixed | For your own rules, use Azure Policy or another admission controller. |
| PSA checks pods, not their controllers | A bad Deployment is accepted and fails later. Use `warn` to see it when you apply. |
| Admission webhooks can fail closed or open | A failing webhook can block all deployments, or let everything through. Know which one, and monitor it. |
| Linux NPM retires 2028-09-30 | Clusters on Azure NPM need a plan to move to another network engine. |
| Private clusters need private DNS everywhere | Every client must be able to resolve the private name, including CI runners and other VNets. |
| Defender for Containers is billed per worker vCore | Cost grows with cluster size. Check current pricing. |

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) removes most of this chapter, because it removes the things the chapter protects.

- There is no Kubernetes API for you to reach. So there is no kubeconfig, no local account, no RBAC to design and no `cluster-admin` to leak.
- You cannot run privileged containers or mount the host, so PSA has nothing to enforce.
- Access to the app is normal Azure RBAC on Azure resources.

| Control | AKS | Azure Container Apps |
|---|---|---|
| Human access to the platform | Entra plus Azure RBAC or K8s RBAC, local accounts to disable | Azure RBAC on the resources only, no cluster API |
| Workload identity | Workload ID with federated credentials per service account | managed identity on the app, through the platform's identity endpoint |
| Node identity exposed to apps | yes, IMDS, unless you block it | no node identity for you to manage |
| Pod-to-pod segmentation | NetworkPolicy, Cilium, ACNS FQDN and L7 | separation between environments, internal ingress, NSGs and UDRs (your own routes) on the environment subnet. No network policy for each app |
| Privileged containers | possible, you must prevent them | not supported |
| Admission control | PSA, Azure Policy for AKS, signed-image verification | Azure Policy on the resource definitions. Image checks are done in the pipeline |
| Runtime threat detection | Defender for Containers sensor | check the current Defender docs for ACA coverage |
| Private control plane | private cluster or API server VNet integration | not applicable. The environment itself can be internal-only |

What you **lose** on ACA is detailed control. Platform policy cannot say "only `order-worker` may call `checkout-api` on `POST /internal/reserve`". So you depend on sign-in between services (each app checks an Entra token from the caller's managed identity) and on environment boundaries.

What you **gain** is that most of Sanjay's findings cannot exist. Divya's loyalty squad is a team of six with no platform engineers. For them this is a strong argument. It is one of Vikram's twelve dimensions in [Chapter 11 · When AKS beats Azure Container Apps, and when it doesn't](#k8s-aks-vs-aca).

**An everyday example:** owning a house, or renting a flat with services. The owner chooses the locks and the alarm, and is to blame if either is missing. In the serviced flat, the building looks after the front door and the walls.

But you still lock your own flat. On ACA, you still own sign-in between apps, the roles on each managed identity, and the code in your images.

> **Boundary check:** ACA removes the ways to attack the **cluster**, not the ways to attack the **application**. An unsafe library can be attacked just as easily. An internal environment where every app may call every other app is a flat network with another name.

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

*Illustrative. The top-left box holds the cheap and powerful controls. It closed four of Sanjay's five findings.*

## Production YAML and commands

These are the month 7 fixes, in the order CloudCart applied them. The names match the track: cluster `aks-cloudcart-prod-uks` in resource group `rg-cloudcart-prod-uks`, registry `crcloudcart`.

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

CloudCart's cluster already ran Azure CNI Overlay with Cilium after the migration in Chapter 4. A new cluster gets everything when it is created. The private and VNet integration flags below show the shape only: check the current docs for their status and the subnet they need.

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

> **Boundary check:** the first `az aks update` above changes to Entra-only access and Azure RBAC in one step. A missing role assignment then locks people out. So before you touch `aks-cloudcart-prod-uks`:
>
> 1. Run it in staging first.
> 2. Prove that the break-glass group passes `kubectl auth can-i`.
> 3. Put `az aks command invoke` in the runbook.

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

In the C# code, the worker gives `new WorkloadIdentityCredential()` to the Service Bus client. So the only Azure identity it can ever use is `id-order-worker-prod`.

### 8. Azure Policy: restricted pods, approved registry, signed images

Assign the built-in initiative and definitions at the management group that holds CloudCart's AKS subscriptions. The display names below are approximate and they change. Look up the current built-in names and IDs with `az policy set-definition list` and `az policy definition list`.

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

Signed image checking is set up separately, with Ratify's trust policy and the signing certificate from Key Vault. This is the shape only. Follow the current docs for the AKS-managed option, or for installing Ratify with Gatekeeper. Start in audit mode.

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

Amit reads the last point aloud. "Why test again? We've fixed it."

"We fixed the cluster of that week," says Sanjay. "Settings change."

- [ ] Entra integration on, **local accounts disabled**, and no admin kubeconfig on any laptop or image.
- [ ] Humans use Azure RBAC at namespace scope. Writer and Admin are PIM-eligible (given on request), not permanent.
- [ ] Cluster Admin is PIM-eligible for a break-glass group only, and break-glass is tested every three months.
- [ ] No ClusterRoleBinding to `cluster-admin` except platform parts. Checked weekly.
- [ ] Every workload has its own service account; `automountServiceAccountToken: false` by default.
- [ ] Workload ID for every Azure call. One user-assigned identity for each service in each environment. No pod-managed identity left.
- [ ] The kubelet identity holds `AcrPull` only. No extra identities on node scale sets.
- [ ] IMDS blocked for non-host-network pods, verified from a test pod.
- [ ] Default-deny ingress and egress in every application namespace, plus DNS and an allow rule for each connection.
- [ ] Cilium as the policy engine. No new clusters on Azure NPM. Clusters on NPM have a migration plan before 2028-09-30.
- [ ] FQDN egress rules (ACNS) or firewall rules for every outside dependency.
- [ ] PSA `enforce: restricted` on every application namespace. Exceptions are written down with an owner and an end date.
- [ ] Every container: non-root, no privilege escalation, drop ALL, seccomp RuntimeDefault, read-only root filesystem.
- [ ] Azure Policy for AKS assigned at management group scope: restricted pods, approved registry, no public load balancers.
- [ ] Images deployed by digest and verified as signed at admission.
- [ ] Defender for Containers on, alerts sent to a queue with an owner, API server audit logs sent to Log Analytics.
- [ ] API server private, VNet-integrated or restricted to authorised IP ranges.
- [ ] Sanjay's month 7 test is run again every three months, to check nothing has broken.

## War stories

In these three stories, nobody attacks anything. The trouble comes from the protection itself.

> [!WARNING]
> Don't apply default-deny to every namespace at once. Roll it out one namespace at a time.

> **War story:** *Default-deny, default-down.* A platform team applied a default-deny policy to every namespace on a Friday afternoon. They added allow rules for every documented connection. Within minutes every service failed its health checks. The documented connections were all correct. DNS was not documented, because nobody thinks of DNS as a connection. **Lesson:** the first allow rule is always DNS to CoreDNS, on UDP *and* TCP. Then roll out default-deny one namespace at a time, after you watch the flow logs to see what would be dropped.

> **War story:** *The break-glass that did not work.* A company disabled local accounts and gave cluster-admin only to an Entra group through PIM. Months later, a wrong Conditional Access setting blocked all sign-ins from outside the office. There was an urgent production problem, and nobody could reach the cluster. The break-glass accounts were covered by the same Conditional Access rules as everyone else. **Lesson:**
>
> - break-glass accounts need their own written exclusions (and their own monitoring, because they are excluded);
> - the runbook needs `az aks command invoke` as a route that does not need a network connection;
> - you must practise the whole process. A wiki page is not enough.

> **War story:** *Read-only, read nothing.* A team turned on `readOnlyRootFilesystem` across 30 .NET services in one release. Twelve of them crashed. Some crashed at start-up, and some only on the first request that wrote a temporary file. Nothing in the YAML looked wrong. **Lesson:** mount an `emptyDir` at `/tmp` in the same change. Run the services through a full test suite with the setting on. Use `warn` and `audit` modes before `enforce`. Chiseled images make this easier, because they are designed to run without writing to the image.

## Interview corner

The first question starts with an attacker inside a pod. Answer it layer by layer.

**Q1. An attacker has a shell in one pod on AKS. What can they reach, and how do you limit it?**

By default, a lot:

- IMDS at `169.254.169.254`, which returns tokens for the node's managed identities, including the kubelet identity;
- every other pod on every port, because the network is flat;
- the pod's own service account token, if it is mounted automatically;
- the node, if the pod is privileged or mounts `hostPath`.

I would limit it in layers:

- Workload ID, so pods have their own narrow Azure identities;
- IMDS blocked for pods, and the kubelet identity reduced to `AcrPull`;
- default-deny network policies with explicit allows;
- PSA `restricted`, so no pod can be privileged or run as root;
- no automatically mounted API tokens;
- Defender for Containers to detect what gets through.

Tier 2 goes deeper in [Interview bank · Tier 2, CNI, Gateway API, Workload ID, KEDA and GitOps](#k8s-interview-tier2).

**Q2. Explain Microsoft Entra Workload ID end to end.**

The AKS cluster publishes an OIDC issuer with public signing keys. The steps are:

1. The kubelet asks for a projected service account token for the pod. Its subject is `system:serviceaccount:namespace:name`, its audience is `api://AzureADTokenExchange`, and it lives a short time. The kubelet replaces it before it expires.
2. A mutating webhook adds the token path, client ID and tenant ID to pods that opt in.
3. The SDK sends the token to Entra as a client assertion.
4. Entra checks the signature with the issuer's keys. It matches issuer, subject and audience exactly against a federated credential on a user-assigned managed identity.
5. Entra returns an access token for the target resource.

No secret is stored. The namespace and service account become part of the Azure trust boundary.

**Q3. Azure RBAC for Kubernetes or Kubernetes RBAC?**

I use both, for different users. Humans go through Azure RBAC. So access is managed in IaC, can be PIM-eligible with approval and an end time, and shows up in access reviews and the Activity log.

Workloads go through Kubernetes RBAC, because service accounts exist only there. I design as if the two add together. So I check ClusterRoleBindings regularly, and I disable local accounts so nobody can skip Entra.

I check real rights with specific `kubectl auth can-i` questions, not `--list`, which can miss Azure RBAC grants.

**Q4. What does Pod Security Admission `restricted` require, and what doesn't it cover?**

It requires:

- non-root;
- `allowPrivilegeEscalation: false`;
- all capabilities dropped (only `NET_BIND_SERVICE` may be added);
- a `RuntimeDefault` or `Localhost` seccomp profile;
- no privileged containers, no host namespaces and no `hostPath`;
- only some volume types.

It does not require a read-only root filesystem. It does not check where images come from or their signatures. It does not check resource limits.

And it has only three fixed levels. For those I add Azure Policy for AKS (Gatekeeper) and signature checking at admission. The full tier 3 discussion includes forensics (studying what happened) after a container escape. It is in [Interview bank · Tier 3, forensics, zero-downtime upgrades, multi-cluster DR and AKS vs ACA](#k8s-interview-tier3).

**Q5. Why disable local accounts if everyone already uses Entra?**

Because the admin credential still exists. It skips everything Entra enforces: MFA, Conditional Access, disabled accounts, PIM and sign-in logs. Anyone with the file is cluster-admin, from anywhere the API server can be reached.

Disabling local accounts makes Entra the only door. A private API server or authorised IP ranges makes that door smaller. The basics are summarised in [Interview bank · Tier 1, containers, pods, services, probes and resources](#k8s-interview-tier1) and the [AKS and kubectl cheat sheet](#k8s-cheatsheet).

## Check your understanding

**1. A namespace has `enforce: baseline`, `warn: restricted` and `audit: restricted`. A pod runs as root but asks for no privileges. What happens on apply?**

<details><summary>Answer</summary>

The pod is admitted, because running as root does not break `baseline`. The user sees a warning, and the audit log records the `restricted` violation. Everything keeps working while the list of fixes grows.

</details>

**2. Manoj applies `default-deny` to `basket` with every documented flow allowed, but forgets DNS. What happens?**

<details><summary>Answer</summary>

Every name lookup is dropped, so every call by service name fails. DNS to CoreDNS on UDP and TCP 53 is always the first allow rule. See [CoreDNS: the cluster's phone book](#k8s-networking/h-coredns-the-cluster-s-phone-book).

</details>

**3. A squad must debug a production pod in `basket` tonight. Standing Writer, PIM-eligible Writer for an hour, or break-glass Cluster Admin?**

<details><summary>Answer</summary>

PIM-eligible Writer for an hour: it needs approval, it ends by itself and it leaves a record. Standing (permanent) Writer is secretly admin over every identity in `basket` all the time. Break-glass is for when Entra or the network is broken, not to save effort.

</details>

**4. An attacker copies the projected token out of an `order-worker` pod, which is deleted a minute later. Can they still use the token?**

<details><summary>Answer</summary>

At Entra, yes, until its `exp` time, because Entra cannot check that the pod still exists. The narrow role on `id-order-worker-prod` and the short lifetime limit the damage.

</details>

**5. You need "images only from `crcloudcart`" across every production cluster, with evidence for the auditor. PSA, Azure Policy or a network policy?**

<details><summary>Answer</summary>

Azure Policy at the management group. PSA does not look at where images come from, and network policy controls traffic, not what runs. Add signature checking, because the registry rule alone lets in an image pushed with a leaked token.

</details>

## Key takeaways

1. **Assume one pod is hacked**, and design for what it can reach. This one idea drives every other control.
2. **Entra is the only door.** Disable local accounts, use Azure RBAC for humans at namespace scope, and make admin rights PIM-eligible, not permanent.
3. **Every pod gets its own identity through Workload ID**, and nothing gets the node's identity. Block IMDS from pods and reduce the kubelet identity to `AcrPull`.
4. **Default-deny, then allow.** Use Cilium to enforce, and allow DNS first. Write one policy for each connection. Use ACNS for FQDN and L7 where it is worth paying for. Leave Azure NPM before 2028-09-30.
5. **`restricted` everywhere apps run**, plus a read-only root filesystem with an `emptyDir` for `/tmp`.
6. **Admission is the last gate.** Azure Policy for estate-wide rules, approved registries and signed images by digest.
7. **Detect what you miss** with Defender for Containers and audit logs. **Reduce who can reach the API server** with a private endpoint, VNet integration or authorised IPs.

## Next steps

- [Chapter 10 · GitOps with Flux and Argo CD](#k8s-gitops)
- [Chapter 6 · ConfigMaps, Secrets and Key Vault](#k8s-secrets-config)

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
- Kubernetes: Validating admission policy. https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/
- AKS: Deployment Safeguards and namespace exclusions. https://learn.microsoft.com/azure/aks/deployment-safeguards
