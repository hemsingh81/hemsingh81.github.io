---
title: Chapter 6 · ConfigMaps, Secrets and Key Vault integration
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a base64 Secret in Git is a plaintext secret in Git, how ConfigMaps reach a pod as environment variables or files and when each one sees an update, what etcd encryption and KMS with Key Vault do and don't protect, how the Secrets Store CSI driver with Workload Identity mounts and rotates Key Vault secrets every two minutes, how to reload apps on rotation, where Azure App Configuration, Sealed Secrets and External Secrets Operator fit, and the hygiene checks that keep secrets out of manifests for good.
---

## In short

Every service needs two kinds of setting:

- **Configuration**: timeouts, feature switches, endpoint host names, log levels. Wrong values cause bugs, but leaking them hurts nobody.
- **Secrets**: API keys, passwords, signing keys, certificates' private keys. Leaking one hands power to whoever reads it.

Kubernetes gives you a **ConfigMap** for the first and a **Secret** for the second. The two objects look almost identical, and that's the trap. A Secret's values are **base64-encoded**, and base64 is a way to write bytes as text, not a way to hide them. Anyone who can read the YAML can decode it in one command. A Secret committed to Git is a plaintext secret committed to Git.

What actually protects a secret in Kubernetes is a stack of controls, and this chapter goes through them in order:

1. **Don't create the secret at all.** Use **Workload Identity** so pods get short-lived Entra tokens for Azure services. The Security track's [managed identity chapter](#sec-managed-identity) covers that in depth; here we deal with what's left.
2. **Keep the rest in Key Vault** and deliver it to pods with the **Secrets Store CSI driver** and its Key Vault provider (the AKS `azure-keyvault-secrets-provider` add-on). It authenticates with Workload Identity and, with `--enable-secret-rotation`, polls Key Vault every **2 minutes** by default.
3. **Encrypt what lands in etcd** with **KMS** using a key in Key Vault, so a stolen backup or disk is useless.
4. **Control who can read Secrets** with Kubernetes RBAC, because KMS doesn't stop anyone who has `get secrets`.
5. **Reload apps** when a value changes, because environment variables never update in a running process.
6. **Check hygiene continuously**: secret scanning that decodes base64, policies that block Secret manifests in Git, and audits of who reads what.

For configuration, the rules are simpler but just as important: **Git is the source of truth**, values are generated per environment, and nobody runs `kubectl edit configmap` in production. **Azure App Configuration** with its Kubernetes provider is an option when settings and feature flags must change without a deploy.

> 🔗 **Deep dive:** the External Configuration Store pattern, which this chapter applies to Kubernetes, is in [Pattern: External Configuration Store](#dp-ops-security/h-pattern-external-configuration-store) in the Design Patterns track. Key Vault itself (RBAC by default for new vaults, soft delete, purge protection, near-expiry events) is in [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist). This chapter doesn't repeat either.

## The cluster crisis

### Month 5, Tuesday 11:30: "it's fine, it's encrypted"

**Shekhar Phadke** is preparing for the penetration test he'll run in month 7. As a warm-up, he reads through CloudCart's deployment repository, the one teams `kubectl apply` from (GitOps arrives in [Chapter 10](#k8s-gitops)). In the `checkout` folder he finds `checkout-secrets.yaml`:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: checkout-secrets
  namespace: checkout
type: Opaque
data:
  PAYMENT_PROVIDER_API_KEY: c2tfbGl2ZV9FWEFNUExFX05PVF9BX1JFQUxfS0VZ
  SERVICEBUS_CONNECTION: RW5kcG9pbnQ9c2I6Ly9zYi1jbG91ZGNhcnQtcHJvZC5leGFtcGxl...
```

(The values above are invented for this story and truncated. The shape is real.)

He runs one command:

```bash
echo c2tfbGl2ZV9FWEFNUExFX05PVF9BX1JFQUxfS0VZ | base64 -d
```

It prints a live-format payment provider key. The file has been in the repository for seven months. Sixty engineers have read access, and so do eight contractors from the agency redesigning the storefront.

Shekhar doesn't type anything else. He looks at the string on his terminal, then at the commit date, then walks the twenty metres to Sarita's desk instead of messaging her, which is how she knows it's bad. "Don't panic," he says, which makes it worse. "How quickly can checkout take a new payment key?" Sarita checks the deployment guide. It doesn't say. Nobody has ever rotated that key.

When Shekhar asks the checkout squad about it, the developer who added the file is surprised, then worried. "I thought Secrets were encrypted. That's why they look like that." It's the most common misunderstanding in Kubernetes, and the platform did nothing to correct it. The deployment guide said "put secrets in a Secret", and the developer did exactly that. Sarita says so in the incident channel before anyone else can: the system allowed this, so the system gets fixed.

### Tuesday afternoon: how big is it?

Shekhar decodes every `data:` field in every Secret manifest across the repository's whole history, not just the current files:

```mermaid
pie title The 27 live secrets found in Git history, month 5
  "Service Bus SAS connection strings" : 6
  "Storage account keys" : 5
  "SQL passwords" : 4
  "Third-party API keys" : 4
  "ACR pull credentials" : 3
  "TLS private keys" : 3
  "Payment provider keys" : 2
```

*Twenty-seven secrets, every one readable by anyone who could clone the repository.*

Why didn't the scanner catch them? CloudCart's secret scanning looked for known token formats in plain text. A base64-encoded key is a different string, so the pattern didn't match. Scanners that decode base64 in Kubernetes manifests exist, and CloudCart's didn't do it.

```mermaid
timeline
  title Month 5, the base64 Secret
  section Tuesday
    11.30 : Shekhar decodes checkout-secrets.yaml
    12.10 : Payment provider key rotated at the provider
    14.00 : Full history scan finds 27 live secrets
    17.30 : Service Bus and Storage keys rotated, three services restart with new values
  section Wednesday
    09.00 : Contractor access to the repository reviewed
    11.00 : Provider logs show no unknown use of the payment key
  section Week 2
    Monday : Key Vault CSI pilot on checkout
    Friday : Workload Identity replaces 15 of the 27
```

*Revoke first, then investigate. The order is the same as in [the leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook).*

### Wednesday: the config drift nobody could explain

While the security work goes on, **Indira Bhagat** brings a second, quieter problem to the review. It's been bothering her since month 3.

During a month 3 incident, someone ran `kubectl edit configmap checkout-config -n checkout` in production and raised `PAYMENT_TIMEOUT_MS` from 3000 to 8000. Three things followed:

- **The edit didn't take effect.** `checkout-api` reads that value from an **environment variable**, and environment variables are fixed when the container starts. The pods kept using 3000. The team concluded the change "didn't help" and moved on.
- **Two days later, it took effect** silently, when an unrelated deploy restarted the pods.
- **It never reached Git.** Staging still had 3000. In month 5, a load test in staging passed, the release went to production, and checkout's p99 latency doubled under real traffic, because production waited 8 seconds for the slow provider where staging gave up after 3.

Indira's diff of staging against production found **14 ConfigMap keys that differed for no documented reason**, two feature switches that were on in production only, and one ConfigMap that existed only in production.

> **Aha!** Config drift and secret leaks have the same root cause: **the cluster was a place where people typed values by hand.** The fix for both is that values come from exactly one place, Git for configuration and Key Vault for secrets, and a controller puts them in the cluster.

### The goals for month 5

You write them on the whiteboard:

1. **No secret values in Git**, ever. Not base64, not "temporary". A CI check blocks `kind: Secret` with `data` or `stringData`.
2. **Eliminate what we can** with Workload Identity: Service Bus, Storage, SQL and ACR need no secret at all.
3. **Key Vault for the rest**, mounted with the Secrets Store CSI driver, authenticated with Workload Identity, rotated without a redeploy.
4. **etcd encrypted with a key we control** (KMS with Key Vault), and RBAC that stops humans reading Secrets in production.
5. **Configuration from Git only**, generated per environment, with a content hash in the name so every change rolls the pods.
6. **Every app reloads** when its mounted secret changes, or is restarted automatically.

## Under the hood

### Where settings come from: four doors into a pod

A container can get settings through four doors. The analogy is a new employee's first day:

- **Environment variables** are the **printed welcome letter** handed over at the door. Read once on arrival. If HR changes the policy tomorrow, the letter in your pocket doesn't change.
- **Mounted files** are the **staff noticeboard**. Somebody can pin a new notice, and you see it the next time you look, if you look.
- **Calls to a configuration service** (App Configuration, Key Vault directly) are **phoning HR**. Always current, but HR has to be reachable.
- **Baked into the image** is **tattooing the policy on your arm**. Don't.

```mermaid
flowchart LR
  subgraph git["Git, the source of truth for configuration"]
    Kust["Kustomize overlays<br/>per environment"]
  end
  subgraph azure["Azure"]
    KV["Key Vault"]
    AppConf["Azure App Configuration"]
  end
  Kust -->|"configMapGenerator,<br/>hash in name"| CM["ConfigMap"]
  KV -->|"CSI provider,<br/>polls every 2 minutes"| Vol["CSI volume files"]
  KV -.->|"optional sync"| Sec["Kubernetes Secret"]
  AppConf -->|"Kubernetes provider"| CM2["Generated ConfigMap"]
  CM -->|"env, fixed at start"| Pod["checkout-api pod"]
  CM -->|"volume, updated in place"| Pod
  Vol -->|"tmpfs files"| Pod
  Sec -->|"env, fixed at start"| Pod
  CM2 -->|"volume"| Pod
  Pod -->|"Workload Identity token"| Direct["Azure services<br/>no secret at all"]
```

*The best arrow on this diagram is the last one: a pod that needs no secret to reach Service Bus or Storage.*

**In plain English:** a setting reaches your app as an environment variable, a file, a live call to a service, or by being baked into the image. Each door decides when the app sees a change and who else can see the value.

Where the analogy breaks: a welcome letter is private. Environment variables aren't: they show up in `/proc/<pid>/environ` for anyone who can exec into the container, in crash dumps, and in diagnostic endpoints that print configuration. For secrets, files on a tmpfs mount are the quieter door.

> **Boundary check:** whichever door you choose, the value ends up in the process's memory. No delivery mechanism protects a secret from the app that uses it, or from whoever controls that app. Doors decide freshness and exposure in transit, not trust.

> **Mini-challenge:** on-call must be able to raise `PAYMENT_TIMEOUT_MS` within five minutes during an incident, with an audit trail. Which door fits, and which one burnt Indira?
>
> <details><summary>Answer</summary>
>
> "Phoning HR": Azure App Configuration with refresh, or a mounted file the app reloads, both changed through an audited path. The environment variable door burnt Indira: it's read once at start-up, so her edit changed nothing until an unrelated restart.
>
> </details>

### ConfigMaps: environment variables vs files

A **ConfigMap** is a namespaced object holding key-value pairs (or whole files as values). It's limited to **1 MiB** of data, and it's stored in etcd like every other object. A pod consumes it in three ways:

- **`env` with `valueFrom.configMapKeyRef`**: one key becomes one variable.
- **`envFrom` with `configMapRef`**: every key becomes a variable.
- **A `configMap` volume**: every key becomes a file in a directory.

The difference that matters is **what happens when the ConfigMap changes**:

| Consumption | Sees updates? | When | Notes |
|---|---|---|---|
| `env` or `envFrom` | **No** | Only on container restart | The value is copied into the process environment at start. |
| Volume mount | **Yes** | Eventually, typically within a minute or two | The kubelet refreshes the files; the delay depends on its sync period and cache. |
| Volume mount with `subPath` | **No** | Never, until restart | `subPath` copies a single file and breaks the update mechanism. |
| `immutable: true` ConfigMap | Can't change | Never | Create a new one with a new name instead. |

Indira's month 3 edit hit the first row.

**In plain English:** a ConfigMap is a small bag of settings stored in the cluster. Read it as environment variables and you get a snapshot at start-up; mount it as files and you get updates, a little later.

> **Boundary check:** volume updates are eventual **per pod**. For a minute or two after a change, some `checkout-api` pods use the new value and some the old. If a setting must flip everywhere at once (a protocol version, a signing algorithm), a rollout or a coordinated feature flag is the right tool, not a live file.

**Edge cases and exceptions:**

- **A missing ConfigMap or key** stops the container with `CreateContainerConfigError`, unless the reference is marked `optional: true`. A typo in a key name is an outage at the next restart, not at apply time.
- **`envFrom` skips keys that aren't valid variable names** (a key like `log.level` in some configurations) and records an event. The app silently runs with its default.
- **The 1 MiB cap** is per object. A rules file that grows with the business, like the promotion rules from [Chapter 3](#k8s-pod-lifecycle), belongs in Storage.

> **Mini-challenge:** a team mounts `appsettings.Production.json` from a ConfigMap with `subPath` so it lands next to the other files in `/app`. They change a value and wait ten minutes. What do they see, and what's the fix?
>
> <details><summary>Answer</summary>
>
> Nothing: `subPath` mounts are never updated. Mount the ConfigMap as a whole directory elsewhere (say `/config`) and add it as a configuration source, or accept that every change is a rollout.
>
> </details>

### Under the kubelet: the atomic symlink swap

How does the kubelet update mounted files without an app ever reading half an old file and half a new one? It never edits files in place.

Look inside a ConfigMap volume and you see this:

```bash
$ ls -la /etc/checkout/config
lrwxrwxrwx  ..data -> ..2026_05_12_09_14_03.418726533
drwxr-xr-x  ..2026_05_12_09_14_03.418726533
lrwxrwxrwx  PAYMENT_TIMEOUT_MS -> ..data/PAYMENT_TIMEOUT_MS
lrwxrwxrwx  LOG_LEVEL -> ..data/LOG_LEVEL
```

Each visible file is a **symlink** to `..data/<key>`, and `..data` is itself a symlink to a timestamped directory. On an update, the kubelet:

```mermaid
sequenceDiagram
  participant U as Engineer or GitOps controller
  participant API as kube-apiserver
  participant KL as kubelet on the node
  participant FS as Pod volume directory
  participant App as checkout-api process
  U->>API: update ConfigMap checkout-config
  API-->>KL: watch event, object changed
  KL->>KL: wait for its next sync of this pod
  KL->>FS: write all keys into a new timestamped directory
  KL->>FS: create ..data_tmp symlink to the new directory
  KL->>FS: rename ..data_tmp over ..data, one atomic step
  KL->>FS: delete the old timestamped directory
  App->>FS: next read of PAYMENT_TIMEOUT_MS sees the new value
  Note over App,FS: a file watcher on the visible symlink may not fire, because the symlink itself did not change
```

*The rename is atomic, so readers see all old values or all new ones, never a mix.*

Two consequences catch real teams:

- **File watchers can miss it.** The visible path `PAYMENT_TIMEOUT_MS` is a symlink that never changes; the directory it eventually points to does. Some watchers, including .NET's default file watcher on some setups, don't fire. In .NET, setting `DOTNET_USE_POLLING_FILE_WATCHER=true` makes configuration reload reliable on ConfigMap and Secret volumes. Check your framework's behaviour.
- **`subPath` opts out.** Mounting one file with `subPath` copies it into place once. Teams use `subPath` to drop a single file into a directory the image already uses, then wonder why updates never arrive.

**In plain English:** the kubelet never edits your config files. It writes a complete new copy alongside and flips one pointer, so the app sees the whole old set or the whole new set.

**The everyday analogy:** a station departure board that's replaced as a whole panel, never letter by letter. You'll never read a train time that's half the 09:14 and half the 09:41.

> **Boundary check:** the swap is atomic for **one volume in one pod**. Two ConfigMap volumes in the same pod update independently, and different pods update at different moments. Keep settings that must change together in one ConfigMap.

### Immutable ConfigMaps and the hash-suffix pattern

Setting `immutable: true` on a ConfigMap or Secret (stable since Kubernetes 1.21) tells the API server to reject changes, and lets the kubelet **stop watching** it, which reduces load on the API server in large clusters.

Combine that with **Kustomize's `configMapGenerator`**, which appends a **hash of the content** to the name (`checkout-config-7k2f9b8m4t`) and rewrites every reference to it. Change one value and you get a new name. The Deployment's pod template changes, so Kubernetes performs a **rolling update**, and the old ConfigMap stays in place for rollback. This turns "did the pods pick up the change?" into "did the rollout finish?", a question with a clear answer.

CloudCart's rule after month 5: **application configuration is consumed as environment variables from hash-named, immutable ConfigMaps**. Every change is a rollout, visible in history, reversible with `kubectl rollout undo` or a Git revert. Mounted, live-updated files are reserved for the few settings that truly need to change without a restart, and the app must reload them on purpose.

**In plain English:** instead of editing a ConfigMap, you make a new one with a new name and point the pods at it. The change becomes a normal rollout you can watch and reverse.

**The everyday analogy:** a staff handbook with the edition number on the cover. You never correct pages in the 7th edition; you print the 8th and hand it out. Anyone can tell which edition they're holding, and the 7th is still on the shelf if the 8th has a mistake.

#### Worked example: raising the payment timeout the month 6 way

Illustrative hashes. Indira's change, done properly:

| Step | What happens |
|---|---|
| PR changes `PAYMENT_TIMEOUT_MS=3000` to `4000` in `overlays/prod` | Reviewed and merged |
| Kustomize renders `checkout-config-h5m2c8d9tf` | A new object; `checkout-config-7k2f9b8m4t` is untouched |
| The Deployment now references the new name | The pod template changed, so a rolling update starts |
| p99 gets worse | `kubectl rollout undo`: the old pods come back with the old ConfigMap, which still exists |

> **Boundary check:** old ConfigMaps pile up. Each change leaves one behind, so you need pruning (Flux's prune or a periodic clean-up of unreferenced generated objects), or a few hundred stale copies sit in etcd.

**Edge cases and exceptions:**

- **Immutable is one-way.** You can't set `immutable: false` again; delete and recreate the object.
- **References Kustomize can't see.** A name inside a Helm chart's values or a custom resource isn't rewritten, so that consumer keeps the old ConfigMap. Check every reference after the first build.

### Secrets: base64 is a costume, not a lock

A **Secret** is a ConfigMap's sibling with a few differences:

- Values in `data` are **base64-encoded**. You can write plain text in `stringData` and the API server encodes it for you.
- It has a **`type`**: `Opaque`, `kubernetes.io/tls` (with `tls.crt` and `tls.key`), `kubernetes.io/dockerconfigjson` (image pull credentials), and a few others.
- Secret volumes are backed by **tmpfs**, so on the node the values live in memory, not on disk.
- The kubelet only fetches a Secret for a node when a pod on that node uses it.
- RBAC can treat `secrets` differently from `configmaps`.

Why base64? Because Secret values are bytes. A TLS private key in DER form or a keystore file contains bytes that aren't valid text, and JSON and YAML can't carry arbitrary bytes safely. Base64 turns any bytes into a safe alphabet. That's all it does. It's an encoding, like writing a message in capital letters. It has no key.

So who can read a Secret's value? Anyone who can:

- **`get`, `list` or `watch` secrets** in the namespace through the API. Note that `list` returns full values, so "can list but not get" isn't a protection.
- **Create a pod** in the namespace, because a pod can mount any Secret in its namespace and print it. Pod creation rights are secret read rights.
- **Exec into a pod** that has the Secret mounted or in its environment.
- **Read the YAML** wherever it was written: Git, a laptop, a CI log, a Helm release.
- **Read etcd or its backups**, if etcd isn't encrypted at rest with a key they can't use.

> **Watch out!** Two less obvious leaks. **Helm stores every release** (including rendered values) as a Secret in the release namespace, so a chart that templates secret values puts them there again. And `kubectl apply` on a Secret stores the whole manifest, values included, in the `kubectl.kubernetes.io/last-applied-configuration` annotation, which `kubectl describe` shows as plain base64. Server-side apply doesn't add that annotation.

**In plain English:** a Secret is a ConfigMap with a few extra handling rules. Its values are written in base64 so any bytes fit in YAML, and that encoding hides nothing.

**The everyday analogy:** writing your PIN on a sticky note in capital letters. It looks different from how you'd say it, and anyone who picks up the note can read it.

#### Worked example: the password with a newline

When the checkout squad recreated the SQL password Secret by hand during the clean-up, they ran `echo 'N3w-Pa55' | base64`. `echo` adds a newline, so the stored value was the password **plus** `\n`. The app sent it verbatim and every login failed, while the password itself was "definitely right". `printf '%s' 'N3w-Pa55' | base64` (or `stringData`) stores exactly what you meant. The value here is invented.

> **Boundary check:** treating Secrets specially (tmpfs volumes, separate RBAC, KMS) reduces where the value leaks. None of it changes who can read it through the API. A Secret is as secret as the list of identities with `get`, `list`, `watch` or `create pods` in its namespace.

**Edge cases and exceptions:**

- **`data` and `stringData` together:** if both set the same key, `stringData` wins. Mixed manifests produce confusing diffs.
- **Typed Secrets are validated.** A `kubernetes.io/tls` Secret must have `tls.crt` and `tls.key`; a typo in a key name is rejected at apply time.

### etcd encryption at rest and KMS

Every object, including every Secret, lives in **etcd**, the control plane's key-value store. By default, upstream Kubernetes writes Secrets into etcd **without application-level encryption**: anyone with a copy of the etcd data files or a backup can read them.

The API server can encrypt chosen resources before writing them, configured through an **EncryptionConfiguration** with providers such as `aescbc`, `aesgcm`, `secretbox` and **`kms`**. The KMS provider uses **envelope encryption**:

- Each Secret is encrypted with a **data encryption key (DEK)**.
- The DEK is encrypted (wrapped) by a **key encryption key (KEK)** that lives in an external key management service and never leaves it.
- etcd stores the encrypted Secret plus the wrapped DEK.

**KMS v2** (stable since Kubernetes 1.29) caches DEKs to avoid calling the KMS for every write, and records which key version wrapped each DEK, which makes rotation workable.

On AKS, you don't touch etcd or the API server's flags. AKS manages the control plane and its storage, and Azure encrypts that storage at rest. **KMS etcd encryption with Key Vault** adds a second layer: Secrets are envelope-encrypted with a key **you** own in **your** Key Vault, which you can rotate and, in an emergency, revoke. AKS supports a Key Vault with public access or a private Key Vault reached over the network. Check the current AKS docs for the supported key types, network options, the rotation procedure and any restrictions before you enable it.

```mermaid
sequenceDiagram
  participant C as Client with create secret permission
  participant API as kube-apiserver
  participant P as KMS v2 plugin on the control plane
  participant KV as Key Vault key kek-etcd
  participant DB as etcd
  C->>API: create Secret checkout-provider
  API->>API: encrypt value with a cached DEK
  API->>P: wrap DEK, only when a new DEK is generated
  P->>KV: wrapKey with kek-etcd current version
  KV-->>P: wrapped DEK
  P-->>API: wrapped DEK and key id
  API->>DB: store ciphertext, wrapped DEK, key id
  C->>API: get Secret checkout-provider
  API->>DB: read ciphertext
  API->>API: unwrap DEK via plugin if not cached, decrypt
  API-->>C: plaintext value, base64-encoded in the response
```

*Read the last line twice. KMS protects etcd's disks and backups. It does nothing to stop an authorised API client reading the value.*

That last point is where teams overestimate KMS. It defends against **someone with the storage but not the API**: a stolen backup, a mishandled disk, a control plane storage incident. It does **not** defend against:

- a developer with `get secrets` in production;
- a pod that mounts the Secret;
- a compromised CI identity with `cluster-admin`.

Those are RBAC, admission policy and identity problems, and [Chapter 8](#k8s-security) deals with them. KMS is worth enabling for regulated workloads and is a common audit expectation, but it's the last layer, not the first.

> **Interview tip:** if asked "are Kubernetes Secrets secure?", give the layered answer. "Base64 is encoding, not encryption. At rest, it depends on etcd encryption; on AKS you can add KMS with a Key Vault key. In flight, the API is TLS. In use, anyone with get or list, or who can create a pod in the namespace, can read it. So I keep real secrets in Key Vault, eliminate most of them with Workload Identity, and lock down RBAC." That's the answer of someone who has run a cluster.

**In plain English:** with KMS on, Secrets are scrambled before they're written to the cluster's database, using keys that are themselves locked by a key in your Key Vault. A copy of the database is useless without that vault key.

**The everyday analogy:** a bank's safe-deposit room. Each box has its own key (the DEK), and all the box keys are kept in a master safe that only opens with the manager's key (the KEK in Key Vault). Steal the boxes and you have locked boxes. Where the analogy breaks: the cashier (the API server) still opens any box for a customer with the right paperwork (RBAC), which is exactly the part KMS doesn't change.

> **Boundary check:** on AKS, KMS etcd encryption covers **Secrets**. ConfigMaps and other objects rely on the platform's storage encryption alone, which is one more reason never to put secret values in a ConfigMap.

**Edge cases and exceptions:**

- **The KEK becomes critical infrastructure.** If the key is disabled, deleted or unreachable over the network, the API server can't unwrap new DEKs and Secret reads and writes start failing. Purge protection, an owner and an alert on the key are non-negotiable.
- **Rotating the KEK** protects new writes; existing Secrets stay wrapped by the old version until rewritten. That's why the `kubectl replace` step below exists.

> **Mini-challenge:** an auditor asks what a stolen etcd backup from CloudCart's cluster would reveal, with KMS on. What do you say?
>
> <details><summary>Answer</summary>
>
> Secret values are ciphertext without the Key Vault key. Everything else (ConfigMaps, Deployments, names of Secrets, labels) is protected only by the platform's storage encryption, and readable to whoever can decrypt the backup. So: no secrets in ConfigMaps, and treat object names and labels as non-secret.
>
> </details>

### The Secrets Store CSI driver: Key Vault as a volume

The **Secrets Store CSI driver** is a Kubernetes SIG project. It treats an external secret store as a **volume**. When a pod starts, the driver fetches the named secrets and writes them as files into a tmpfs mount inside the pod. A **provider** plugin knows how to talk to a particular store; the **Azure Key Vault provider** talks to Key Vault.

On AKS you get both as a managed add-on, **`azure-keyvault-secrets-provider`**. On Kubernetes 1.37 the add-on ships **driver v1.5.6** and **provider v1.8.2**. AKS upgrades them with the cluster.

The pieces:

- **The driver** runs as a DaemonSet on every node. The kubelet calls it when a pod with a CSI volume of driver `secrets-store.csi.k8s.io` starts.
- **The provider** runs as a DaemonSet too, and the driver calls it over a local gRPC socket.
- **A SecretProviderClass** (namespaced custom resource) describes **what to fetch**: the vault name, tenant, which identity to use, and a list of objects (secrets, keys or certificates, with optional versions and aliases).
- **The pod** declares a CSI volume that names the SecretProviderClass and mounts it.

The analogy: the SecretProviderClass is a **shopping list**, the provider is the **courier** who goes to the vault, and the CSI volume is the **locker in the pod** where the courier leaves the goods. The courier has to show an ID at the vault, and that ID should be the pod's own.

**In plain English:** the CSI driver fetches named secrets from Key Vault when a pod starts and puts them in the pod as files that live only in memory. The values never need to exist as Kubernetes objects.

Where the analogy breaks: the courier delivers **copies**. Deleting or disabling a secret in the vault doesn't empty the lockers of pods that already have it; they keep the old copy until the next poll or restart. Revocation happens at the provider (the payment company, the partner), not in the locker.

> **Boundary check:** the driver delivers secrets; it doesn't manage them. Creating new versions, setting expiry, and revoking old credentials are jobs for Key Vault, a rotation process and the issuing provider.

**Edge cases and exceptions:**

- **Certificates have two shapes.** In the Key Vault provider, `objectType: cert` returns the public certificate only; `objectType: secret` on the same name returns the certificate with its private key. Gateways need the second.
- **File names follow `objectName`** unless you set `objectAlias`. Renaming a vault secret silently renames the file and breaks the app's path; aliases keep the contract stable.

### Workload Identity for the CSI driver

Who does the provider authenticate as? There are three options, and only one is right:

- **The add-on's own managed identity** (created in the node resource group, attached to the nodes). Any pod on any node whose SecretProviderClass names that identity can read whatever it can read. It's the node's identity, shared by every tenant on the node. Avoid it.
- **Service principal credentials in a Kubernetes Secret.** A secret to protect the secrets. Don't.
- **Workload Identity.** The SecretProviderClass names the **client ID** of a user-assigned identity, and the provider uses the **pod's own service account token** to get an Entra token for that identity. Only pods running as the federated service account can use it.

Workload Identity (GA since April 2023) works through **federation**: the cluster's OIDC issuer signs a projected service account token, and Entra trusts tokens with a specific **issuer** and **subject** (`system:serviceaccount:<namespace>:<name>`). The mechanics are in [the Security track](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and the AKS walkthrough is [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod). Pod-managed identity, its predecessor, is deprecated: use Workload Identity.

```mermaid
erDiagram
  NAMESPACE ||--o{ SERVICE_ACCOUNT : contains
  SERVICE_ACCOUNT ||--o{ POD : "runs"
  POD ||--o{ CSI_VOLUME : mounts
  CSI_VOLUME }o--|| SECRET_PROVIDER_CLASS : "names"
  SECRET_PROVIDER_CLASS }o--|| MANAGED_IDENTITY : "clientID"
  MANAGED_IDENTITY ||--o{ FEDERATED_CREDENTIAL : has
  FEDERATED_CREDENTIAL }o--|| SERVICE_ACCOUNT : "subject matches"
  MANAGED_IDENTITY ||--o{ ROLE_ASSIGNMENT : "granted"
  ROLE_ASSIGNMENT }o--|| KEY_VAULT : "Secrets User on"
  KEY_VAULT ||--o{ VAULT_SECRET : stores
  SECRET_PROVIDER_CLASS ||--o{ VAULT_SECRET : "lists"
```

*Follow the chain: a pod can read a vault secret only if its service account matches a federated credential on an identity that holds a role on that vault. Break any link and the mount fails.*

```mermaid
sequenceDiagram
  participant KL as kubelet
  participant D as CSI driver
  participant P as Azure Key Vault provider
  participant E as Microsoft Entra ID
  participant KV as Key Vault kv-checkout-prod
  KL->>KL: start pod checkout-api, service account checkout-api
  KL->>KL: request projected token, audience api AzureADTokenExchange
  KL->>D: NodePublishVolume with SecretProviderClass and the token
  D->>P: Mount request with parameters and service account token
  P->>E: client assertion is the token, client_id of id-checkout-prod
  E->>E: match issuer and subject system serviceaccount checkout checkout-api
  E-->>P: access token for vault.azure.net
  P->>KV: GET secret payment-provider-api-key, latest version
  KV-->>P: value and version id
  P-->>D: files to write
  D->>KL: tmpfs mounted at /mnt/secrets
  KL->>KL: start containers
  Note over KL,KV: if Key Vault or Entra is unreachable here, the pod stays in ContainerCreating
```

*The mount happens before the containers start. That's a strength (the app never runs without its secrets) and a dependency (no Key Vault, no new pods).*

**In plain English:** the pod proves which service account it runs as, Entra swaps that proof for a short-lived token for one managed identity, and that identity is allowed to read one vault. No password is stored anywhere along the way.

**The everyday analogy:** a passport and a visa. The cluster issues the passport (the service account token). The federated credential is the visa: "Entra accepts passports from this issuer, for this named person". The role assignment is the ticket to one specific venue, the vault. Lose any one and you don't get in.

#### Worked example: one wrong word in the subject

The first federated credential for checkout said `system:serviceaccount:checkout:checkout`, but the service account is `checkout-api`. The pod sat in `ContainerCreating`; `kubectl describe` showed a `FailedMount` event carrying an Entra error saying no matching federated identity record was found. One word fixed it. The lesson Shekhar wrote down: read the subject back from the service account, never from memory.

> **Boundary check:** Workload Identity proves **which service account** a pod runs as, nothing more. Anyone who can create a pod in `checkout` with `serviceAccountName: checkout-api` gets the identity and its vault access. `create` on pods is therefore a secret-read right, as the RBAC section below says.

**Edge cases and exceptions:**

- **New federated credentials take a short while to work.** A mount failure in the first minute after creating one can be propagation; retry before you debug.
- **Federated credentials per identity are limited**, so "one identity shared by every service" doesn't scale anyway. Check the current docs for the number.

> **Mini-challenge:** in the YAML below, `legacy-tax-adapter` runs as the `checkout-api` service account "so it can mount the CSI volume". What else does that quietly give it?
>
> <details><summary>Answer</summary>
>
> Every role `id-checkout-prod` holds: read access to all of checkout's vault secrets and **Azure Service Bus Data Sender** on the `orders` queue. A tidier design gives the adapter its own service account, identity and SecretProviderClass listing only the fraud-check key. CloudCart accepted the shortcut for a legacy component and recorded it.
>
> </details>

### Rotation: the two-minute poll

Without rotation, the CSI driver fetches secrets **once, at mount**. A new version in Key Vault reaches the pod only when the pod is recreated.

With **`--enable-secret-rotation`** on the add-on, the driver re-fetches every mounted secret on a schedule, **every 2 minutes by default** (change it with `--rotation-poll-interval`). When a value changes, it rewrites the file in the pod's mount.

Things to know about rotation:

- **The poll is per mounted volume, per pod.** 300 pods with three secrets each poll Key Vault every two minutes. Key Vault has service throttling limits, so very large fleets should check the limits and consider a longer interval.
- **Unversioned objects only.** If the SecretProviderClass pins `objectVersion`, the driver keeps fetching that version. Leave it empty to follow the latest.
- **Files change; the process doesn't know.** The app must re-read the file, or be restarted. That's the next section.

**In plain English:** with rotation on, the driver checks Key Vault every couple of minutes and rewrites a file when the value has changed. Without it, the file is fixed for the pod's whole life.

**The everyday analogy:** a milkman who checks every two minutes whether the dairy has a fresher bottle and swaps it on your doorstep. He doesn't knock. Whether you drink the fresh one depends on whether you look.

#### Worked example: what the poll costs

Illustrative. 300 pods, each mounting a SecretProviderClass with three objects, polling every 2 minutes, is roughly 300 × 3 ÷ 120 s = **7.5 Key Vault reads a second**, all day, before any app traffic. Drop the interval to 30 seconds and it's 30 a second. Compare that with the vault's service limits, and remember those limits are shared by everything that uses the vault.

> **Boundary check:** rotation moves a new **version** from the vault into pods. It doesn't create the version. Something else (a rotation Function, an event on near-expiry, a person) must write it, and the old credential must stay valid until every consumer has moved.

**Edge cases and exceptions:**

- **Poll failures are quiet.** If the vault becomes unreachable, running pods keep the old file and only the provider's logs complain. Alert on the provider's error metrics, or a rotation can silently not arrive.
- **A pinned `objectVersion`** freezes the value, however many new versions appear. Useful for a deliberate hold; a trap when copied from an example.

### Syncing to a Kubernetes Secret, and why to keep it rare

Some consumers can't read a file. An image pull secret, a Gateway listener's TLS certificate ([Chapter 5](#k8s-ingress-gateway)), or an app that only reads environment variables needs a real Kubernetes Secret. The SecretProviderClass's **`secretObjects`** section tells the driver to **create and maintain a Kubernetes Secret** from the fetched objects.

The rules:

- The synced Secret is created only **when a pod mounts the CSI volume**, and deleted when no pod mounts it any more. It isn't a standalone sync service. A Secret consumed by a Gateway still needs a pod that mounts the volume.
- With rotation on, the driver **updates the synced Secret** when the value changes.
- **Environment variables built from the synced Secret still don't change** until the container restarts.
- Syncing puts the secret back into etcd and back under Kubernetes RBAC. You've added a copy. That's sometimes necessary, but it's a step back from "the value only exists in Key Vault and in the pod's memory".

CloudCart's rule: mount as files by default; sync to a Secret only for TLS certificates for gateways and for the few third-party apps that can't read files.

**In plain English:** the driver can also copy what it fetched into a real Kubernetes Secret, for consumers that can only read Secrets. That copy exists only while some pod mounts the volume.

> **Boundary check:** the synced Secret is a side effect of a mount, not a service. Its lifetime follows pods, not your intentions, so anything that needs the Secret to exist independently (a Gateway, an operator) is better served by a tool designed for that, such as ESO or cert-manager.

> **Mini-challenge:** the partner Gateway's TLS Secret is synced by a tiny `cert-sync` Deployment that mounts the CSI volume. During a cost review someone scales it to zero because "it does nothing". What happens next?
>
> <details><summary>Answer</summary>
>
> With no pod mounting the volume, the driver deletes the synced Secret, and the Gateway listener loses its certificate. Partner TLS fails. Label such pods as load-bearing, give them a PDB, or move the certificate to a tool whose Secrets don't depend on a mount.
>
> </details>

### Reloading apps when a secret rotates

There are three ways to make a running app use a rotated value. In order of preference:

1. **The app re-reads the file.** Read the secret from the mounted file when you need it, or cache it with a short TTL, or use your framework's file-based configuration with reload. In .NET, `AddKeyPerFile("/mnt/secrets", optional: false, reloadOnChange: true)` loads each file as a configuration key; pair it with `DOTNET_USE_POLLING_FILE_WATCHER=true` because of the symlink swap. The app keeps serving and picks up the new value within one poll cycle.
2. **Something restarts the pods.** A controller such as **Reloader** watches ConfigMaps and Secrets and triggers a rolling restart of Deployments that reference them, based on an annotation. It works with synced Secrets (it watches Kubernetes objects, not CSI files). It costs a rollout per rotation.
3. **The app calls Key Vault directly** with Workload Identity and the Key Vault SDK, caching for minutes. No CSI, no files, no sync. The cleanest for apps you own, and the most code.

```mermaid
flowchart LR
  Rot["Rotation Function<br/>creates version 2"] --> KV["Key Vault"]
  KV -->|"poll every 2 minutes"| CSI["CSI driver<br/>rewrites file"]
  CSI --> File["/mnt/secrets/payment-provider-api-key"]
  CSI -->|"secretObjects"| KSec["Synced Kubernetes Secret"]
  File -->|"reloadOnChange"| App1["checkout-api<br/>uses version 2, no restart"]
  KSec -->|"watch"| Rel["Reloader"]
  Rel -->|"rolling restart"| App2["legacy-tax-adapter<br/>env var, restarted"]
  Rot -->|"after grace period"| Revoke["Revoke version 1<br/>at the provider"]
```

*Revoke the old credential only after every consumer has had time to move: at least two poll intervals, plus a rollout for anything restarted by Reloader.*

This is why rotation needs the **dual-credential pattern** from the Security track: create the new credential, let it propagate, then revoke the old one. A provider that allows only one active key turns every rotation into a brief outage.

```mermaid
stateDiagram-v2
  [*] --> V1Active: version 1 mounted in all pods
  V1Active --> BothValid: rotation creates version 2, provider accepts both
  BothValid --> Propagating: CSI poll writes version 2 to files
  Propagating --> V2InUse: apps reload or Reloader restarts pods
  V2InUse --> V1Revoked: grace period passes, version 1 revoked
  V1Revoked --> [*]
  Propagating --> Broken: version 1 revoked too early
  Broken --> V2InUse: pods restarted by hand
```

*The broken path is the one teams take when they revoke first and wait second.*

**In plain English:** a new value on disk does nothing until the process reads it. Either the app re-reads, something restarts the app, or the app asks Key Vault itself.

**The everyday analogy:** changing the locks on an office. You cut the new keys, hand them to everyone, check they all work, and **then** change the lock. Change the lock first and the morning shift is standing outside.

> **Boundary check:** a reload only helps code that reads the value **after** the reload. Anything that copied the secret into a long-lived object at start-up (a client's default headers, a connection string baked into a pool, a cached signing key) keeps the old value until it's rebuilt. That's the first war story below.

**Edge cases and exceptions:**

- **`IOptions<T>` versus `IOptionsMonitor<T>` in .NET.** `IOptions<T>` is computed once; only the monitor (or `IOptionsSnapshot<T>` per request) sees reloads, and only if a change token is wired to the options, as the `Program.cs` below shows.
- **Reloader costs a rollout per rotation.** For a Deployment with 40 pods and a 45-second grace period, that's minutes of churn each time. Fine monthly; painful hourly.

### Azure App Configuration and the Kubernetes provider

**Azure App Configuration** is a managed store for settings and **feature flags**, with labels for environments, snapshots and change history. Its **Kubernetes provider** runs as a controller in the cluster. You create an `AzureAppConfigurationProvider` custom resource that says which keys to select and which ConfigMap (and optionally Secret) to generate. The provider:

- generates a **ConfigMap** from selected key-values, so pods consume it like any other ConfigMap;
- resolves **Key Vault references** stored in App Configuration into a generated **Secret**;
- can **refresh** on an interval, updating the generated objects when values change;
- authenticates with **Workload Identity**.

It's available as a Helm chart and as an AKS extension. Treat the CRD fields in this chapter as shape only and check the current docs for the API version and refresh options.

When does it earn its place? When settings must change **at runtime, across many services, without a deploy**, and when the business wants **feature flags** with targeting. It's also the shared store when the same settings serve AKS, Container Apps and App Service.

When doesn't it? When Git and Kustomize already give you per-environment configuration with review and history. Adding a second source of truth for the same keys recreates the drift CloudCart just removed. CloudCart's split: **Git for configuration that changes with code; App Configuration only for feature flags and the handful of operational switches** (like the payment timeout) that on-call must change in minutes, with every change audited in App Configuration's history.

**In plain English:** App Configuration is a managed settings store with history and feature flags. Its Kubernetes provider turns selected settings into ConfigMaps (and Key Vault references into Secrets) and refreshes them.

**The everyday analogy:** a panel of dimmer switches by the door. You can turn the lights down without calling an electrician, every turn is logged, and the wiring (the code) stays the same.

> **Boundary check:** refresh means lag. With a 1-minute refresh plus the kubelet's volume sync, a flag change takes a minute or two to reach every pod, and longer for pods reading environment variables, which never see it. It's a fast switch, not an instant one.

**Edge cases and exceptions:**

- **An App Configuration outage** doesn't stop pods starting: the generated ConfigMap is still in the cluster with its last-known values. That's a resilience bonus over apps that call the store directly at start-up.
- **Feature flags targeted at users** need the app's feature-management library to evaluate them per request. A flag in a ConfigMap is only a value; the targeting logic lives in the app.

> 🔗 **Deep dive:** feature flags as a release technique are in [Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code), and governing configuration across forty services is [Q54 in the Design Patterns principal bank](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services).

### Alternatives: Sealed Secrets and External Secrets Operator

Two popular open-source tools solve "secrets with GitOps" differently.

**Sealed Secrets** encrypts a Secret **so it can be stored in Git**:

- A controller in the cluster holds a private key. You encrypt with its public key using `kubeseal`, producing a `SealedSecret` custom resource.
- Only that controller can decrypt it. It creates a normal Kubernetes Secret in the cluster.
- By default a sealed secret is bound to its name and namespace, so it can't be copied to another namespace and decrypted there.
- The controller renews its sealing key periodically (every 30 days by default) and keeps old keys to decrypt existing secrets.

It's simple and needs no cloud service. Its weaknesses: the **controller's private key is now your crown jewel** (lose it and you can't decrypt; leak it and every sealed secret in Git history is readable), **rotation means re-sealing and committing**, and the result is still a Kubernetes Secret in etcd. It also adds nothing for secrets you'd rather not have at all. Check where the project currently publishes its images before adopting it; packaging in that ecosystem changed in 2025.

**External Secrets Operator (ESO)** **syncs secrets from an external store** into Kubernetes Secrets:

- A `SecretStore` or `ClusterSecretStore` describes the backend (Azure Key Vault, with Workload Identity).
- An `ExternalSecret` says which remote secrets to fetch and which Kubernetes Secret to write, with a `refreshInterval`.
- The Secret exists whether or not a pod mounts it, which suits Gateways, image pull secrets and operators.

Compared with the CSI driver, ESO is **better at producing Kubernetes Secrets** and supports many backends. But **every value ends up in etcd** and under Kubernetes RBAC, and on AKS it's a self-managed component, where the CSI driver is an AKS add-on. Check the project's current maintenance status and API version before adopting; it had a maintainer shortage in 2025.

```mermaid
quadrantChart
  title Secret delivery options, exposure inside the cluster vs operational effort
  x-axis Low operational effort --> High operational effort
  y-axis Value exposed in etcd and RBAC --> Value only in the pod
  quadrant-1 Strong but heavy
  quadrant-2 Best default
  quadrant-3 Easy but exposed
  quadrant-4 Worst of both
  Workload Identity, no secret: [0.2, 0.95]
  CSI driver files: [0.3, 0.8]
  App calls Key Vault directly: [0.6, 0.85]
  CSI with sync to Secret: [0.35, 0.4]
  External Secrets Operator: [0.55, 0.3]
  Sealed Secrets: [0.5, 0.25]
  Plain Secret from CI: [0.25, 0.15]
  Secret YAML in Git: [0.1, 0.02]
```

*Up and to the left is where you want to live. Base64 YAML in Git sits at the bottom, where CloudCart started.*

**In plain English:** Sealed Secrets lets you store encrypted secrets in Git; External Secrets Operator copies secrets from a vault into Kubernetes Secrets. Both end with a normal Secret in the cluster, which is the part the CSI driver avoids.

> **Boundary check:** neither tool reduces the number of secrets. Workload Identity does. Choosing between delivery tools only matters for the secrets that survive elimination, which at CloudCart was four keys and the gateway certificates.

> **Mini-challenge:** a third-party operator CloudCart installs for search reads its licence key only from a Kubernetes Secret, and must keep running even when none of its pods mount anything. CSI sync, ESO or Sealed Secrets?
>
> <details><summary>Answer</summary>
>
> ESO, backed by Key Vault with Workload Identity. The Secret must exist independently of any mount, which rules out CSI sync, and the key should live in the vault with rotation and audit, which rules out sealing it into Git.
>
> </details>

### Secret hygiene: the checks that keep it fixed

Fixing 27 secrets once is easy. Keeping the number at zero needs checks at every stage:

```mermaid
mindmap
  root((Secret hygiene))
    Before commit
      Push protection on every repository
      Scanners that decode base64 in manifests
      Pre-commit hooks as a convenience
    In CI
      Block kind Secret with data or stringData
      Block literal env values that look like keys
      Scan images for embedded credentials
    At admission
      Azure Policy and Pod Security Admission
      Deny hostPath and privileged pods
      Require automountServiceAccountToken false
    In the cluster
      No get or list on secrets for humans in production
      Audit log alerts on secret reads
      KMS with a Key Vault key
      Helm values never carry secrets
    In Key Vault
      Expiry on every secret
      Near-expiry events
      Diagnostic logs
      Private Endpoint
```

*Each branch catches what the previous one missed. Push protection catches most; audit logs prove the rest.*

The checks CloudCart runs, and why:

- **"Who can read Secrets?"** `kubectl auth can-i get secrets -n checkout --as <user>` for each role, and a periodic report of every binding that grants `get`, `list` or `watch` on `secrets`, or `create` on `pods`, in production namespaces.
- **"Did anyone read one?"** AKS control plane **audit logs** (sent to Log Analytics through diagnostic settings) show every `get` and `list` on secrets with the user or service account. Alert on human identities reading Secrets in production.
- **"Is any secret in the wrong place?"** A weekly job lists every Secret in the cluster and compares it against an allow-list: CSI-synced Secrets, cert-manager TLS Secrets, Helm release Secrets and service account tokens. Anything else is investigated.
- **"Are environment variables leaking values?"** A policy rejects pod specs with literal `env` values whose names end in `KEY`, `PASSWORD`, `TOKEN` or `SECRET`.
- **"Are tokens mounted when they shouldn't be?"** `automountServiceAccountToken: false` by default; the pod's API token is another secret on disk.

**In plain English:** fixing leaked secrets once is a project; keeping the count at zero is a set of automatic checks at every stage from a developer's laptop to the audit log.

**The everyday analogy:** airport security. Check-in, the scanner, the gate check and the cabin crew each catch some of what the others missed. Nobody expects the scanner alone to stop everything.

> **Boundary check:** scanners find what they recognise. Custom tokens with no known format slip past pattern matching, which is why the CI gate blocks the **shape** (`kind: Secret` with values) rather than hunting for the **content**.

**Edge cases and exceptions:**

- **Rewriting Git history doesn't un-leak.** Forks, clones, CI caches and backups keep the old commits. Rotate first; clean history second, if at all.
- **CI logs are a leak path.** A pipeline step that prints its environment, or a failed `kubectl apply` that echoes a manifest, puts values in build logs. Mask secrets in the pipeline and keep them out of manifests altogether.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Workload Identity, no secret** for every Azure service that accepts Entra tokens: Service Bus, Storage, SQL, Cosmos DB, Key Vault, ACR. This should cover most of your list.
- **CSI driver with the Key Vault provider, Workload Identity and rotation** for third-party secrets (payment provider keys, partner webhooks, SaaS API keys) that must exist.
- **Sync to a Kubernetes Secret** only for consumers that need one: Gateway TLS listeners, image pull secrets, operators and apps that can't read files.
- **Hash-named, immutable ConfigMaps from Git** for application configuration that changes with code.
- **Azure App Configuration** for feature flags and the few operational switches on-call must flip without a deploy, especially when they're shared with Container Apps or App Service.
- **KMS with a Key Vault key** for regulated workloads and wherever an auditor expects customer-controlled keys for data at rest.

### When NOT to use it

- **Don't commit Secret manifests to Git**, base64 or not. Not even to a private repository.
- **Don't use Sealed Secrets to avoid a vault** if you already run on Azure. Key Vault plus Workload Identity gives rotation, audit and RBAC that a sealing key can't.
- **Don't put secrets into ConfigMaps** "because it's internal". ConfigMaps get less RBAC care and appear in more places.
- **Don't use `kubectl edit` on production ConfigMaps.** Change Git; let the rollout happen.
- **Don't use the add-on's node identity** for Key Vault access. One identity per service, through Workload Identity.
- **Don't build a second configuration source of truth.** If a key lives in App Configuration, it doesn't also live in Git.
- **Don't treat KMS as access control.** It protects storage, not the API.

### Hard boundaries and costs

| Boundary | Detail |
|---|---|
| ConfigMap and Secret size | **1 MiB** each. Large files belong in Storage or the image. |
| Env var updates | **Never** in a running container. Restart required. |
| `subPath` mounts | Never updated. |
| Volume update delay | Eventual, typically within a minute or two, by kubelet sync and cache. |
| CSI rotation poll | **2 minutes** by default, configurable. Each pod's volume polls Key Vault. |
| CSI versions on 1.37 | Driver **v1.5.6**, provider **v1.8.2** (managed by the add-on). |
| CSI mount dependency | Key Vault or Entra unreachable at pod start means the pod waits in `ContainerCreating`. |
| Synced Secret lifetime | Exists only while a pod mounts the volume. |
| Key Vault throttling | Per-vault request limits apply; check them for large fleets and short poll intervals. |
| KMS | Protects etcd storage only; check current AKS docs for key types, private vault support and rotation. |
| Key Vault access model | New vaults default to Azure RBAC from control-plane API 2026-02-01; older control-plane API versions retire 2027-02-27. |

## AKS vs Azure Container Apps lens

Container Apps gives you a much smaller surface for configuration and secrets:

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Plain configuration | ConfigMaps, Kustomize, App Configuration provider | Environment variables on the container app; App Configuration through the SDK |
| Secrets | Kubernetes Secrets, CSI driver, ESO, Sealed Secrets | **App-level secrets**, either stored values or **Key Vault references** resolved with the app's managed identity |
| Delivery to the app | Env vars, files, synced Secrets | Env vars that reference a secret, or secrets mounted as a volume |
| Rotation | CSI poll every 2 minutes, plus reload or restart | Key Vault references are re-fetched periodically; picking up a new value may need a new revision or restart (check the current docs) |
| Identity | Workload Identity per service account | Managed identity per app, no federation to set up |
| etcd and KMS | Your concern | Not visible to you |
| RBAC on secrets | Kubernetes RBAC, a second permission system | Azure RBAC on the container app |

What ACA abstracts is **the whole etcd, RBAC and CSI layer**. There's no Kubernetes Secret object for a developer to commit, no `list secrets` permission to forget about, no add-on identity to misuse. Key Vault references with a managed identity are the default path, and they're shorter to write than a SecretProviderClass.

What you lose is control: no file-based live reload through a CSI driver, no choice of rotation interval in the same way, and fewer options for odd consumers. For Malini's loyalty squad, three stateless APIs with four third-party secrets between them, ACA's model is simpler and safer by default, a point she raises in [Chapter 11](#k8s-aks-vs-aca). The service-level comparison is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment).

## Production YAML and commands

This is CloudCart's `checkout` setup after month 5. Field names for AKS add-ons and third-party CRDs that change between releases are marked "shape only"; check the current docs.

First, the decision every secret goes through:

```mermaid
flowchart TB
  Start["A setting the app needs"] --> Q1{"Would leaking it<br/>grant access?"}
  Q1 -->|"no"| Q2{"Must it change<br/>without a deploy?"}
  Q2 -->|"no"| Git["Git, hash-named ConfigMap,<br/>env vars"]
  Q2 -->|"yes"| AppConf["Azure App Configuration<br/>Kubernetes provider"]
  Q1 -->|"yes"| Q3{"Does the target accept<br/>Entra tokens?"}
  Q3 -->|"yes"| WI["Workload Identity<br/>no secret exists"]
  Q3 -->|"no"| Q4{"Can the consumer<br/>read a file?"}
  Q4 -->|"yes"| CSI["Key Vault via CSI files,<br/>rotation on, app reloads"]
  Q4 -->|"no"| Sync["CSI with sync to a Secret,<br/>Reloader restarts pods"]
```

*Most of CloudCart's 27 secrets left by the "Workload Identity" exit. Only four third-party keys and the gateway certificates took the Key Vault paths.*

### 1. The add-on with rotation, and KMS

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks

# Key Vault provider for the Secrets Store CSI driver, with rotation every 2 minutes (the default).
az aks enable-addons -g $RG -n $AKS --addons azure-keyvault-secrets-provider \
  --enable-secret-rotation --rotation-poll-interval 2m

# Already on from Chapter 5, required for Workload Identity.
az aks update -g $RG -n $AKS --enable-oidc-issuer --enable-workload-identity

# Check the add-on pods.
kubectl get pods -n kube-system -l 'app in (secrets-store-csi-driver,secrets-store-provider-azure)'

# KMS etcd encryption with a key in a private Key Vault.
# Shape only: check the current flags, key requirements and network options in the AKS KMS docs.
az aks update -g $RG -n $AKS \
  --enable-azure-keyvault-kms \
  --azure-keyvault-kms-key-id "https://kv-cloudcart-kms-uks.vault.azure.net/keys/kek-etcd/<version>" \
  --azure-keyvault-kms-key-vault-network-access Private \
  --azure-keyvault-kms-key-vault-resource-id "/subscriptions/<sub>/resourceGroups/rg-security-uks/providers/Microsoft.KeyVault/vaults/kv-cloudcart-kms-uks"

# Existing Secrets are encrypted only when rewritten. Rewrite them once after enabling KMS.
kubectl get secrets -A -o json | kubectl replace -f -
```

The last command rewrites every Secret so it's stored under the new key. Run it in a maintenance window and check the current AKS docs for their recommended procedure.

### 2. Identity for checkout, federated to its service account

```bash
az identity create -g $RG -n id-checkout-prod
CLIENT_ID=$(az identity show -g $RG -n id-checkout-prod --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -g $RG -n id-checkout-prod --query principalId -o tsv)
ISSUER=$(az aks show -g $RG -n $AKS --query oidcIssuerProfile.issuerUrl -o tsv)

az identity federated-credential create -g $RG --identity-name id-checkout-prod \
  --name aks-checkout-api --issuer "$ISSUER" \
  --subject system:serviceaccount:checkout:checkout-api \
  --audiences api://AzureADTokenExchange

# Read secret values in checkout's own vault, nothing else.
KV_ID=$(az keyvault show -n kv-checkout-prod --query id -o tsv)
az role assignment create --assignee-object-id $PRINCIPAL_ID --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" --scope $KV_ID

# The Service Bus key from the Git file is gone: the same identity sends to the queue directly.
SB_QUEUE_ID=$(az servicebus queue show -g $RG --namespace-name sb-cloudcart-prod-uks -n orders --query id -o tsv)
az role assignment create --assignee-object-id $PRINCIPAL_ID --assignee-principal-type ServicePrincipal \
  --role "Azure Service Bus Data Sender" --scope $SB_QUEUE_ID
```

`kv-checkout-prod` is one vault per service per environment, RBAC only, purge protection on, public network access off with a Private Endpoint that Govind placed in the spoke ([private endpoints and DNS](#az-private-endpoints-dns)). The Bicep for the vault is in [Bicep: the Key Vault itself](#sec-managed-identity/h-4-bicep-the-key-vault-itself).

### 3. The SecretProviderClass

```yaml
apiVersion: secrets-store.csi.x-k8s.io/v1
kind: SecretProviderClass
metadata:
  name: checkout-kv
  namespace: checkout
spec:
  provider: azure
  parameters:
    usePodIdentity: "false"
    clientID: "<client-id of id-checkout-prod>"   # Workload Identity: the pod's own service account token is used
    keyvaultName: kv-checkout-prod
    tenantId: "<tenant-id>"
    objects: |
      array:
        - |
          objectName: payment-provider-api-key
          objectType: secret
          objectAlias: payment-provider-api-key
        - |
          objectName: fraud-check-api-key
          objectType: secret
        - |
          objectName: partner-webhook-signing-secret
          objectType: secret
  # Only for a consumer that cannot read files. Kept rare on purpose.
  secretObjects:
    - secretName: checkout-tax-adapter
      type: Opaque
      data:
        - objectName: fraud-check-api-key
          key: FRAUD_CHECK_API_KEY
```

No `objectVersion` is set, so rotation follows the latest version.

### 4. Configuration with Kustomize: hash-named and immutable

```yaml
# overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: checkout
resources:
  - ../../base
generatorOptions:
  immutable: true            # the API server rejects edits; change Git instead
configMapGenerator:
  - name: checkout-config    # becomes checkout-config-<hash>, references rewritten
    literals:
      - PAYMENT_TIMEOUT_MS=3000
      - LOG_LEVEL=Information
      - CATALOG_BASE_URL=http://catalog-api.catalog.svc.cluster.local:8080
      - SERVICEBUS_NAMESPACE=sb-cloudcart-prod-uks.servicebus.windows.net
      - ORDERS_QUEUE=orders
      - KEYVAULT_URI=https://kv-checkout-prod.vault.azure.net/
```

`overlays/staging` has the same file with staging values. A CI job diffs the two overlays' keys and fails if a key exists in one and not the other, which is how the 14 drifted keys stay at zero. Notice what's no longer here: a Service Bus connection string. `SERVICEBUS_NAMESPACE` is a host name, safe to print.

### 5. The Deployment

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: checkout-api
  namespace: checkout
  annotations:
    azure.workload.identity/client-id: "<client-id of id-checkout-prod>"
automountServiceAccountToken: false
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout-api-stable
  namespace: checkout
spec:
  replicas: 4
  revisionHistoryLimit: 5
  selector:
    matchLabels: { app: checkout-api, track: stable }
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  template:
    metadata:
      labels:
        app: checkout-api
        track: stable
        azure.workload.identity/use: "true"   # webhook injects AZURE_CLIENT_ID, tenant and token file
    spec:
      serviceAccountName: checkout-api
      terminationGracePeriodSeconds: 45
      securityContext:
        runAsNonRoot: true
        runAsUser: 1654          # the non-root user in chiseled .NET images
        fsGroup: 1654
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: api
          image: crcloudcart.azurecr.io/checkout-api:2.13.4   # built on mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
          ports:
            - { name: http, containerPort: 8080 }
          envFrom:
            - configMapRef:
                name: checkout-config          # Kustomize rewrites this to the hashed name
          env:
            - name: DOTNET_USE_POLLING_FILE_WATCHER
              value: "true"                    # reliable reload across the symlink swap
            - name: SECRETS_PATH
              value: /mnt/secrets
          volumeMounts:
            - name: kv-secrets
              mountPath: /mnt/secrets
              readOnly: true                   # whole directory, never subPath
            - name: tmp
              mountPath: /tmp
          resources:
            requests: { cpu: 250m, memory: 384Mi }
            limits: { memory: 384Mi }
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
            failureThreshold: 2
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }
            periodSeconds: 10
            failureThreshold: 3
          lifecycle:
            preStop:
              sleep: { seconds: 10 }
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
      volumes:
        - name: kv-secrets
          csi:
            driver: secrets-store.csi.k8s.io
            readOnly: true
            volumeAttributes:
              secretProviderClass: checkout-kv
        - name: tmp
          emptyDir: { sizeLimit: 64Mi }
```

And the app side, in `Program.cs`:

```csharp
// Each file in /mnt/secrets becomes a configuration key, reloaded when the CSI driver rewrites it.
builder.Configuration.AddKeyPerFile(
    directoryPath: builder.Configuration["SECRETS_PATH"] ?? "/mnt/secrets",
    optional: false,
    reloadOnChange: true);

// Read through IOptionsMonitor so each request sees the current value, not the start-up value.
builder.Services.Configure<PaymentProviderOptions>(o =>
    o.ApiKey = builder.Configuration["payment-provider-api-key"]!);
// A delegate has no change token of its own: register one, so IOptionsMonitor re-runs it when the files reload.
builder.Services.AddSingleton<IOptionsChangeTokenSource<PaymentProviderOptions>>(
    new ConfigurationChangeTokenSource<PaymentProviderOptions>(builder.Configuration));

// Azure SDK clients use Workload Identity: no connection strings.
var credential = new WorkloadIdentityCredential();
builder.Services.AddSingleton(new ServiceBusClient(builder.Configuration["SERVICEBUS_NAMESPACE"], credential));
```

Use `IOptionsMonitor<PaymentProviderOptions>` (not `IOptions<>`) where you read the key, so the new value is used after rotation.

### 6. The legacy adapter that needs an env var, restarted by Reloader

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: legacy-tax-adapter
  namespace: checkout
  annotations:
    secret.reloader.stakater.com/reload: "checkout-tax-adapter"   # rolling restart when the synced Secret changes
spec:
  replicas: 2
  selector:
    matchLabels: { app: legacy-tax-adapter }
  template:
    metadata:
      labels:
        app: legacy-tax-adapter
        azure.workload.identity/use: "true"
    spec:
      serviceAccountName: checkout-api   # same identity; it mounts the CSI volume so the synced Secret exists
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: adapter
          image: crcloudcart.azurecr.io/legacy-tax-adapter:1.8.0
          env:
            - name: FRAUD_CHECK_API_KEY
              valueFrom:
                secretKeyRef: { name: checkout-tax-adapter, key: FRAUD_CHECK_API_KEY }
          volumeMounts:
            - { name: kv-secrets, mountPath: /mnt/secrets, readOnly: true }
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            tcpSocket: { port: 9090 }
            periodSeconds: 10
          livenessProbe:
            tcpSocket: { port: 9090 }
            periodSeconds: 20
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
      volumes:
        - name: kv-secrets
          csi:
            driver: secrets-store.csi.k8s.io
            readOnly: true
            volumeAttributes: { secretProviderClass: checkout-kv }
```

### 7. Feature flags from Azure App Configuration

```yaml
# Shape only: check the provider's current API version and field names.
apiVersion: azconfig.io/v1
kind: AzureAppConfigurationProvider
metadata:
  name: checkout-flags
  namespace: checkout
spec:
  endpoint: https://appcs-cloudcart-prod.azconfig.io
  auth:
    workloadIdentity:
      serviceAccountName: checkout-api
  target:
    configMapName: checkout-flags            # mounted as a volume, read with reload
  configuration:
    selectors:
      - keyFilter: "checkout:*"
        labelFilter: prod
    refresh:
      enabled: true
      interval: 1m
  featureFlag:
    selectors:
      - keyFilter: "checkout.*"
        labelFilter: prod
    refresh:
      enabled: true
      interval: 1m
```

Grant `id-checkout-prod` the **App Configuration Data Reader** role on the store, and disable access keys on the store so the identity is the only way in.

### 8. RBAC: nobody reads production Secrets by hand

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: checkout-developer
  namespace: checkout
rules:
  - apiGroups: ["", "apps"]
    resources: ["pods", "pods/log", "services", "configmaps", "deployments", "replicasets", "events"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["secrets-store.csi.x-k8s.io"]
    resources: ["secretproviderclasses"]
    verbs: ["get", "list", "watch"]
  # Deliberately absent: secrets of any verb, pods/exec, and create on pods.
```

Bind it to the checkout squad's Entra group with Entra-integrated Kubernetes RBAC. Changes go through Git and the deployment identity, covered in [Chapter 10](#k8s-gitops); break-glass access uses a time-bound elevation, covered in [Chapter 8](#k8s-security).

### 9. Hygiene commands and checks

```bash
# Who can read secrets in production namespaces?
for ns in basket catalog checkout loyalty platform; do
  kubectl auth can-i --list -n $ns --as-group=<entra-group-object-id> --as=probe | grep -E 'secrets|pods/exec' || true
done

# Every Secret that isn't on the allow-list (CSI-synced, cert-manager TLS, Helm releases, SA tokens).
kubectl get secrets -A -o json | jq -r '.items[]
  | select(.type != "helm.sh/release.v1" and .type != "kubernetes.io/service-account-token")
  | select((.metadata.labels // {})["secrets-store.csi.k8s.io/managed"] != "true")
  | select((.metadata.annotations // {})["cert-manager.io/certificate-name"] == null)
  | "\(.metadata.namespace)/\(.metadata.name) \(.type)"'

# Secrets carrying a last-applied annotation (values visible in kubectl describe).
kubectl get secrets -A -o json | jq -r '.items[]
  | select(.metadata.annotations["kubectl.kubernetes.io/last-applied-configuration"] != null)
  | "\(.metadata.namespace)/\(.metadata.name)"'

# Is rotation working? A changed value appears in the pod within one poll interval.
# Chiseled images have no shell or ls, so use an ephemeral debug container that shares the process namespace.
kubectl debug -n checkout -it pod/<checkout-api-pod> --image=busybox:1.36 --target=api -- ls -la /proc/1/root/mnt/secrets
kubectl get secretproviderclasspodstatus -n checkout
```

Ephemeral debug containers are the only way to look inside a chiseled pod; more recipes are in [the cheat sheet](#k8s-cheatsheet). Remember that whoever can run `kubectl debug` in production can read every mounted secret, so it belongs behind the same break-glass process as `pods/exec`.

A CI gate, written for any policy tool (shown here as a shell check for clarity):

```bash
# Fail the build if any manifest is a Secret with values.
if grep -rlE '^kind:\s*Secret\s*$' deploy/ | xargs -r grep -lE '^\s*(data|stringData):' ; then  # not SecretProviderClass
  echo "Secret values found in manifests. Use Key Vault and a SecretProviderClass." >&2
  exit 1
fi
```

And a Log Analytics query on the AKS audit log for humans reading Secrets (resource-specific diagnostic tables; check the table and column names your diagnostic settings produce):

```kusto
AKSAudit
| where ObjectRef.resource == "secrets" and Verb in ("get", "list", "watch")
| where User.username !startswith "system:"
| project TimeGenerated, User.username, Verb, ObjectRef.namespace, ObjectRef.name, SourceIps
| order by TimeGenerated desc
```

### Production checklist

- [ ] No `kind: Secret` with `data` or `stringData` in any repository; CI blocks it and the scanner decodes base64.
- [ ] Every Azure dependency that accepts Entra tokens uses Workload Identity; no connection strings with keys remain.
- [ ] One user-assigned identity per service per environment, federated to one service account, with data-plane roles at the narrowest scope.
- [ ] The CSI add-on is on with `--enable-secret-rotation`; SecretProviderClasses use Workload Identity, never the add-on's node identity.
- [ ] No `objectVersion` pins unless deliberately frozen; apps read mounted files with reload, or are restarted by Reloader.
- [ ] Sync to Kubernetes Secrets only where a consumer can't read files; each one is on the allow-list.
- [ ] Old credentials are revoked only after at least two poll intervals plus a rollout.
- [ ] Application configuration comes from hash-named, immutable ConfigMaps; staging and production overlays have the same keys.
- [ ] Nobody has `get`, `list` or `watch` on `secrets`, or `pods/exec`, in production by default; audit logs alert on human reads.
- [ ] KMS etcd encryption with a Key Vault key is enabled where compliance requires it, and existing Secrets were rewritten.
- [ ] Every Key Vault secret has an expiry date, near-expiry events and an owner.
- [ ] Helm charts never template secret values; `automountServiceAccountToken: false` by default.

## War stories

> **War story:** the secret that was rotated but not used. Two weeks after the CSI rollout, the payment provider key rotated on schedule. The CSI driver wrote the new file within two minutes. The rotation Function, following the old runbook, revoked the old key ten minutes later. Checkout errors spiked: the service read the key once at start-up into a singleton `HttpClient` header. The file had changed; the process hadn't noticed. The fix was in the code (read through `IOptionsMonitor` and rebuild the header per request), and in the runbook (revoke after a grace period measured in hours, and only after a check that every pod's requests carry the new key's ID). **A mounted file that updates is only half of rotation.**

> **War story:** the Key Vault firewall and the 3 a.m. scale-out. In month 6, Govind tightened the network rules on `kv-checkout-prod` and, by mistake, removed the route that the nodes' traffic to the Private Endpoint depended on. Running pods were fine: they already had their secrets and the poll failures were only logged. At 03:10 the HPA added pods for an overnight promotion, and every new pod sat in `ContainerCreating` with a mount error. Indira found it from the pod events in ten minutes. The lessons: **the CSI mount makes Key Vault a dependency of pod start**, so alert on mount failures (`FailedMount` events) and on the provider's error metrics, and test Key Vault network changes by starting a pod, not by checking an existing one.

> **War story:** the ConfigMap that was edited in three places. Before month 5, CloudCart's `catalog` team kept a search-tuning ConfigMap that was edited in Git, patched by a CronJob that "fixed" a value nightly, and hand-edited during incidents. Nobody knew which value was live. Hash-named immutable ConfigMaps made this impossible: the CronJob's patch was rejected by the API server the first night, which surfaced the third editor nobody remembered. The CronJob was deleted, its logic moved into the app, and the ConfigMap had one owner again.

## Interview corner

**Q: Are Kubernetes Secrets encrypted?**
Not by being Secrets. Base64 is encoding. At rest it depends on etcd encryption; on AKS you can add KMS with a Key Vault key. Anyone with `get`/`list` on secrets, or who can create a pod in the namespace, reads plaintext. Real secrets live in Key Vault; most are eliminated with Workload Identity. See [Tier 1](#k8s-interview-tier1).

**Q: You changed a ConfigMap and the app didn't pick it up. Why?**
It's consumed as an environment variable (fixed at container start), or mounted with `subPath` (never updated), or the app doesn't re-read the file, or its file watcher misses the kubelet's symlink swap. The robust pattern is hash-named immutable ConfigMaps so every change is a rollout.

**Q: How does the Key Vault CSI driver authenticate, and how does rotation work end to end?**
With Workload Identity: the kubelet passes the pod's projected service account token to the driver, the provider exchanges it with Entra for a token for the federated user-assigned identity, then reads Key Vault with RBAC. With `--enable-secret-rotation` it polls every 2 minutes, rewrites files and any synced Secret; apps must reload or be restarted; revoke the old credential after a grace period. See [Tier 2](#k8s-interview-tier2).

**Q: CSI driver, External Secrets Operator or Sealed Secrets?**
CSI driver as the AKS-managed default: values stay out of etcd unless you sync. ESO when many consumers need real Kubernetes Secrets or you use several backends. Sealed Secrets when you can't use a cloud vault; it makes the controller's key your crown jewel and rotation a commit. On Azure with Workload Identity, CSI or direct SDK calls win.

**Q: What does KMS etcd encryption protect against, and what not?**
It protects etcd storage and backups with a key you control and can revoke. It doesn't stop any authorised API client reading Secrets; that's RBAC, admission control and identity. The full security posture is in [Chapter 8](#k8s-security) and [Tier 3](#k8s-interview-tier3).

## Check your understanding

1. **Recall:** a ConfigMap is consumed through `envFrom`. Someone edits it. When does the app see the change?

<details><summary>Answer</summary>

Only when the container restarts. Environment variables are copied in at start-up.

</details>

2. **What happens if** a developer has no `get secrets` right in `checkout` but can create pods there?

<details><summary>Answer</summary>

They can read any Secret in the namespace by mounting it in a pod they create, and with Workload Identity they can borrow any service account's cloud identity too. Pod creation is secret access.

</details>

3. **Recall:** how often does the Key Vault CSI driver check for new versions with rotation on, and what does it change?

<details><summary>Answer</summary>

Every 2 minutes by default. It rewrites the mounted files and any synced Secret; the app must reload or be restarted to use the new value.

</details>

4. **What happens if** the vault's network rules break while pods are running, and the HPA scales out?

<details><summary>Answer</summary>

Running pods keep their files and carry on. New pods sit in `ContainerCreating` with `FailedMount`, because the mount happens before the containers start.

</details>

5. **Which would you choose** for the Service Bus connection: a Key Vault secret mounted by CSI, or Workload Identity with a data-plane role?

<details><summary>Answer</summary>

Workload Identity. Service Bus accepts Entra tokens, so the best secret is the one that doesn't exist.

</details>

6. **What happens if** you revoke the old payment key as soon as the new version is in Key Vault?

<details><summary>Answer</summary>

Pods that haven't polled yet, or apps that haven't reloaded, keep sending the old key and fail. Wait at least two poll intervals plus any restarts, and check that traffic uses the new key first.

</details>

## Key takeaways

- **Base64 isn't encryption.** A Secret in Git is a plaintext secret in Git. Block it in CI with a scanner that decodes base64.
- **Eliminate first.** Workload Identity removes most secrets: Service Bus, Storage, SQL, ACR and Key Vault itself need none.
- **ConfigMap env vars never update; volumes update eventually; `subPath` never.** Prefer hash-named immutable ConfigMaps so every change is a rollout.
- **Key Vault plus the Secrets Store CSI driver with Workload Identity** for the secrets that must exist. Rotation polls every 2 minutes; apps must reload or be restarted.
- **Sync to Kubernetes Secrets only when a consumer needs one**, because it puts the value back in etcd and under Kubernetes RBAC.
- **KMS with Key Vault protects etcd storage, not the API.** RBAC decides who reads Secrets.
- **App Configuration** for flags and runtime switches, not as a second home for everything in Git.
- **Hygiene is continuous**: push protection, CI gates, audit-log alerts, allow-listed Secrets, expiry on every vault secret.

## Sources

- Kubernetes docs: [ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/), [Secrets](https://kubernetes.io/docs/concepts/configuration/secret/) and [Good practices for Kubernetes Secrets](https://kubernetes.io/docs/concepts/security/secrets-good-practices/)
- Kubernetes docs: [Encrypting confidential data at rest](https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/) and [Using a KMS provider for data encryption](https://kubernetes.io/docs/tasks/administer-cluster/kms-provider/)
- Kubernetes docs: [Configure a pod to use a ConfigMap](https://kubernetes.io/docs/tasks/configure-pod-container/configure-pod-configmap/)
- Microsoft Learn: [Use the Azure Key Vault provider for Secrets Store CSI Driver in AKS](https://learn.microsoft.com/azure/aks/csi-secrets-store-driver) and [Provide an identity to access the Key Vault provider](https://learn.microsoft.com/azure/aks/csi-secrets-store-identity-access)
- Microsoft Learn: [Supported Kubernetes versions in AKS](https://learn.microsoft.com/azure/aks/supported-kubernetes-versions) (add-on component versions)
- Microsoft Learn: [Add KMS etcd encryption to an AKS cluster](https://learn.microsoft.com/azure/aks/use-kms-etcd-encryption)
- Microsoft Learn: [Microsoft Entra Workload ID with AKS](https://learn.microsoft.com/azure/aks/workload-identity-overview) and [Migrate from pod-managed identity](https://learn.microsoft.com/azure/aks/workload-identity-migrate-from-pod-identity)
- Microsoft Learn: [Azure App Configuration Kubernetes provider](https://learn.microsoft.com/azure/azure-app-configuration/quickstart-azure-kubernetes-service)
- Microsoft Learn: [Key Vault access control default change](https://learn.microsoft.com/azure/key-vault/general/access-control-default) and [Key Vault service limits](https://learn.microsoft.com/azure/key-vault/general/service-limits)
- Microsoft Learn: [Container Apps secrets](https://learn.microsoft.com/azure/container-apps/manage-secrets)
- Secrets Store CSI driver: [secrets-store-csi-driver.sigs.k8s.io](https://secrets-store-csi-driver.sigs.k8s.io/)
- External Secrets Operator: [external-secrets.io](https://external-secrets.io/)
- Sealed Secrets: [github.com/bitnami-labs/sealed-secrets](https://github.com/bitnami-labs/sealed-secrets)
- Reloader: [github.com/stakater/Reloader](https://github.com/stakater/Reloader)
- OWASP: [Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
