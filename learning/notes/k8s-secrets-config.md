---
title: Chapter 6 · ConfigMaps, Secrets and Key Vault integration
track: Kubernetes and AKS
date: 2026-12-02
summary: Why a base64 Secret in Git is a readable secret in Git, how ConfigMaps reach a pod as environment variables or files and when each one sees an update, what etcd encryption and KMS with Key Vault do and don't protect, how the Secrets Store CSI driver with Workload Identity mounts and rotates Key Vault secrets every two minutes, how to reload apps after rotation, where Azure App Configuration, Sealed Secrets and External Secrets Operator fit, and the regular checks that keep secrets out of manifests for good.
---

On a Tuesday morning, a security engineer reads one line on his screen and types nothing more. He stands up and walks twenty metres to a colleague's desk, instead of sending a message. After this page, you can say where every setting and every secret belongs on AKS. You can also explain how a new value reaches an app that is already running.

## Learning objectives

After reading this page, you'll be able to:

- Explain why base64 does not protect a secret.
- Choose between a ConfigMap, a Secret, Key Vault and App Configuration.
- Describe how a new value reaches a running app.
- Remove secrets with Workload Identity where you can.
- Keep secrets out of Git with regular checks.

## In short

Every service needs two kinds of setting:

- **Configuration**: timeouts, feature switches, host names of endpoints, log levels. Wrong values cause bugs, but if they leak, nobody is harmed.
- **Secrets**: API keys, passwords, signing keys, private keys of certificates. If one leaks, whoever reads it gets its power.

Kubernetes gives you a **ConfigMap** for the first and a **Secret** for the second. The two objects look almost the same, and that is the trap. A Secret's values are **base64-encoded**.

Base64 is a way to write bytes as text. It does not hide them. Anyone who can read the YAML can decode it with one command.

A Secret saved in Git is a plain text secret saved in Git.

Several layers of control protect a secret in Kubernetes. The first one is the best, because it leaves nothing to steal:

1. **Don't create the secret at all.** Use **Workload Identity**, so pods get short-life Entra tokens (sign-in passes from Microsoft) for Azure services. The Security track's [managed identity chapter](#sec-managed-identity) explains it in detail. Here we deal with what is left.
2. **Keep the rest in Key Vault** (Azure's store for secrets). Send them to pods with the **Secrets Store CSI driver** and its Key Vault provider (the AKS `azure-keyvault-secrets-provider` add-on). It signs in with Workload Identity. With `--enable-secret-rotation`, it checks Key Vault every **2 minutes** by default.
3. **Encrypt what is stored in etcd** (the cluster's database) with **KMS**, using a key in Key Vault. Then a stolen backup or disk is useless.
4. **Control who can read Secrets** with Kubernetes RBAC (role based access rules). KMS does not stop anyone who has `get secrets`.
5. **Reload apps** when a value changes, because environment variables never change in a running process.
6. **Check all the time**: secret scanning that decodes base64, policies that block Secret files in Git, and reviews of who reads what.

For configuration, the rules are simpler but just as important. **Git is the source of truth** (the one place that is correct). Values are generated for each environment. Nobody runs `kubectl edit configmap` in production. **Azure App Configuration** with its Kubernetes provider is an option when settings and feature flags must change without a deploy.

> 🔗 **Deep dive:** this chapter uses the External Configuration Store pattern in Kubernetes. The pattern is in [Pattern: External Configuration Store](#dp-ops-security/h-pattern-external-configuration-store) in the Design Patterns track. Key Vault itself (RBAC by default for new vaults, soft delete, purge protection, near-expiry events) is in [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist). This chapter doesn't repeat either.

## Words you need

| Word | Simple meaning |
|---|---|
| ConfigMap | A Kubernetes object that holds normal settings |
| Secret | A Kubernetes object that holds private values |
| Base64 | A way to write bytes as text. Anyone can decode it. |
| etcd | The database where the cluster stores its objects |
| KMS | An outside service that keeps encryption keys |
| Key Vault | Azure's store for secrets, keys and certificates |
| CSI driver | A plugin that shows outside data to a pod as files |
| Workload Identity | A pod signs in to Azure without a password |
| Rotation | Replacing an old secret value with a new one |
| Mount | To make files appear in a folder inside the pod |
| RBAC | Rules about who may do what |
| Kustomize | A tool that builds YAML for each environment |
| Rollout | Replacing old pods with new ones, step by step |
| Config drift | The cluster slowly differs from what Git says |

## The cluster crisis

It starts with a file that nobody hid, and with a developer who did exactly what the guide said.

### Month 5, Tuesday 11:30: "it's fine, it's encrypted"

**Sanjay** is preparing for the penetration test (a planned attack to find weak points) that he will run in month 7. As practice, he reads CloudCart's deployment repository. Teams run `kubectl apply` from it (GitOps comes in [Chapter 10](#k8s-gitops)). In the `checkout` folder he finds `checkout-secrets.yaml`:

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

(The values above are invented for this story and cut short. The format is real.)

He runs one command:

```bash
echo c2tfbGl2ZV9FWEFNUExFX05PVF9BX1JFQUxfS0VZ | base64 -d
```

It prints a payment provider key in the live (production) format. The file has been in the repository for seven months. All 40 engineers can read it. So can eight contractors from the agency that is redesigning the shop.

Sanjay types nothing else. He looks at the text on his screen, then at the commit date. Then he walks twenty metres to Ritu's desk instead of sending a message.

That is how she knows it is serious. "Don't panic," he says, which makes it worse. "How quickly can checkout take a new payment key?" Ritu checks the deployment guide. It doesn't say. Nobody has ever changed that key.

Sanjay asks the checkout team about it. The developer who added the file is surprised, then worried. "I thought Secrets were encrypted. That's why they look like that." This is the most common wrong idea in Kubernetes, and the platform did nothing to correct it.

The deployment guide said "put secrets in a Secret", and the developer did exactly that. Ritu says this first in the incident channel: the system allowed this, so the system must be fixed.

### Tuesday afternoon: how big is it?

Sanjay decodes every `data:` field in every Secret file in the repository's whole history, not only the current files:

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

*Twenty-seven secrets. Anyone who could copy the repository could read every one.*

Why did the scanner miss them? CloudCart's secret scanner looked for known key formats in plain text. A base64 key is a different string, so the pattern did not match. Some scanners decode base64 in Kubernetes files. CloudCart's did not.

```mermaid
timeline
  title Month 5, the base64 Secret
  section Tuesday
    11.30 : Sanjay decodes checkout-secrets.yaml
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

*Cancel the keys first, then investigate. The order is the same as in [the leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook).*

### Wednesday: the config drift nobody could explain

While the security work continues, **Kiran** brings a second, quieter problem to the review. It has worried her since month 3.

During a month 3 incident, Kiran ran `kubectl edit configmap checkout-config -n checkout` in production. She raised `PAYMENT_TIMEOUT_MS` from 3000 to 8000. Then three things happened:

- **The change did nothing.** `checkout-api` reads that value from an **environment variable**, and environment variables are fixed when the container starts. The pods kept using 3000. The team decided the change "didn't help" and moved on.
- **Two days later, it took effect** without anyone noticing, when a different deploy restarted the pods.
- **It never reached Git.** Staging still had 3000. In month 5, a load test in staging passed and the release went to production. Then checkout's p99 latency (the slowest 1 in 100 requests) doubled under real traffic. Production waited 8 seconds for the slow payment provider, but staging stopped waiting after 3.

Kiran compared staging and production. She found **14 ConfigMap keys that were different with no written reason**. She found two feature switches that were on only in production, and one ConfigMap that existed only in production.

"I can't explain a single one of the 14," she says in the review. "Somebody had a good reason at the time. Nobody wrote it down."

> **Aha!** Config drift and secret leaks have the same cause: **people typed values into the cluster by hand.** The fix for both is the same. Values come from exactly one place (Git for configuration, Key Vault for secrets), and a controller puts them in the cluster.

### The goals for month 5

You write them on the whiteboard:

1. **No secret values in Git**, ever. Not base64, not "temporary". A CI check (an automatic check on each change) blocks `kind: Secret` with `data` or `stringData`.
2. **Remove what we can** with Workload Identity: Service Bus, Storage, SQL and ACR need no secret at all.
3. **Key Vault for the rest.** Mount it with the Secrets Store CSI driver, sign in with Workload Identity, and change values without a redeploy.
4. **Encrypt etcd with a key we control** (KMS with Key Vault), and use RBAC to stop people reading Secrets in production.
5. **Configuration only from Git**, generated for each environment, with a content hash (a short code made from the content) in the name. So every change restarts the pods.
6. **Every app reloads** when its mounted secret changes, or is restarted automatically.

## Under the hood

Start with Kiran's question from month 3: "We changed the value. Why did nothing happen?" The answer depends on the way that the value takes into the pod.

The **CSI driver** is a plugin that shows Key Vault secrets to a pod as files.

### Where settings come from: four doors into a pod

A container can get settings in four ways (four "doors"). Think about a new employee's first day:

- **Environment variables** are the **printed welcome letter** you get at the door. You read it once when you arrive. If the policy changes tomorrow, the letter in your pocket does not change.
- **Mounted files** are the **staff noticeboard**. Someone can pin a new notice, and you see it next time you look, if you look.
- **Calls to a configuration service** (App Configuration, or Key Vault directly) are like **phoning HR**. The answer is always current, but HR must be reachable.
- **Built into the image** is like a **tattoo of the policy on your arm**. Don't do it.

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

**In plain English:** a setting reaches your app in one of these ways. It can be an environment variable, a file, a live call to a service, or built into the image. The way you choose decides when the app sees a change and who else can see the value.

"So a password is fine in the welcome letter," says the checkout developer. "A letter is private."

"A letter is. An environment variable isn't," says Sanjay. "Anyone who can run commands in the container can see it in `/proc/<pid>/environ`. It also appears in crash dumps, and in debug pages that print configuration."

For secrets, files on a tmpfs mount (a folder held in memory) are safer.

> **Boundary check:** whichever way you choose, the value ends up in the program's memory. No delivery method protects a secret from the app that uses it, or from whoever controls that app. The choice affects how fresh the value is and where it can be seen on the way. It does not affect trust.

> **Mini-challenge:** during an incident, the on-call person must be able to raise `PAYMENT_TIMEOUT_MS` within five minutes, with a record of who did it. Which way fits, and which one caused Kiran's problem?
>
> <details><summary>Answer</summary>
>
> "Phoning HR": Azure App Configuration with refresh, or a mounted file that the app reloads. Change both through a path that records who did it. The environment variable caused Kiran's problem. It is read once at start-up, so her change did nothing until a later restart.
>
> </details>

### ConfigMaps: environment variables vs files

A **ConfigMap** is an object in one namespace. It holds pairs of name and value (a value can be a whole file). It is limited to **1 MiB** of data, and it is stored in etcd like every other object. A pod can use it in three ways:

- **`env` with `valueFrom.configMapKeyRef`**: one key becomes one variable.
- **`envFrom` with `configMapRef`**: every key becomes a variable.
- **A `configMap` volume**: every key becomes a file in a directory.

The important difference is **what happens when the ConfigMap changes**:

| Consumption | Sees updates? | When | Notes |
|---|---|---|---|
| `env` or `envFrom` | **No** | Only on container restart | The value is copied into the process environment at start. |
| Volume mount | **Yes** | After a delay, usually within a minute or two | The kubelet (the agent on each node) refreshes the files. The delay depends on its sync period and cache. |
| Volume mount with `subPath` | **No** | Never, until restart | `subPath` copies a single file and breaks the update mechanism. |
| `immutable: true` ConfigMap | Can't change | Never | Create a new one with a new name instead. |

Kiran puts her finger on the first row. "That was month 3," she says. "We changed the value, and then we watched pods that couldn't see it."

**In plain English:** a ConfigMap is a small set of settings stored in the cluster. If you read it as environment variables, you get a copy from start-up time. If you mount it as files, you get updates a little later.

> **Boundary check:** file updates arrive **in each pod at a different time**. For a minute or two after a change, some `checkout-api` pods use the new value and some the old one. For example, two customers pay in the same second. One pod waits 3 seconds for the payment provider, and the other waits 8. If a setting must change everywhere at once (a protocol version, a signing method), use a rollout or a planned feature flag, not a live file.

**Edge cases and exceptions:**

- **A missing ConfigMap or key** stops the container with `CreateContainerConfigError`, unless the reference has `optional: true`. A typing mistake in a key name causes an outage at the next restart, not when you apply it.
- **`envFrom` skips keys that are not valid variable names** (a key like `log.level` in some setups) and records an event. The app then runs with its default value, without any error. For example, Kiran waits for debug lines that the app never writes.
- **The 1 MiB limit** is for each object. A rules file that grows with the business, like the promotion rules from [Chapter 3](#k8s-pod-lifecycle), belongs in Storage.

> **Mini-challenge:** a team mounts `appsettings.Production.json` from a ConfigMap with `subPath`, so it sits next to the other files in `/app`. They change a value and wait ten minutes. What do they see, and what is the fix?
>
> <details><summary>Answer</summary>
>
> They see no change: `subPath` mounts are never updated. Mount the whole ConfigMap as a folder somewhere else (for example `/config`) and add it as a configuration source. Or accept that every change needs a rollout.
>
> </details>

### Under the kubelet: the atomic symlink swap

How does the kubelet update mounted files so that an app never reads half an old file and half a new one? It never edits files in place.

Inside a ConfigMap volume you see this:

```bash
$ ls -la /etc/checkout/config
lrwxrwxrwx  ..data -> ..2026_05_12_09_14_03.418726533
drwxr-xr-x  ..2026_05_12_09_14_03.418726533
lrwxrwxrwx  PAYMENT_TIMEOUT_MS -> ..data/PAYMENT_TIMEOUT_MS
lrwxrwxrwx  LOG_LEVEL -> ..data/LOG_LEVEL
```

Each visible file is a **symlink** (a shortcut file) to `..data/<key>`. `..data` is also a symlink, to a folder with a date and time in its name. To update, the kubelet does this:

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

*The rename happens in one step (atomic), so a reader sees all old values or all new ones, never a mix.*

This causes two problems for real teams:

- **File watchers can miss the change.** The visible path `PAYMENT_TIMEOUT_MS` is a symlink that never changes. Only the folder it points to changes. Some watchers, including .NET's default file watcher in some setups, do not notice. In .NET, `DOTNET_USE_POLLING_FILE_WATCHER=true` makes reload reliable on ConfigMap and Secret volumes. Check how your framework behaves.
- **`subPath` turns updates off.** Mounting one file with `subPath` copies it into place once. Teams use `subPath` to add one file to a folder that the image already uses. Weeks later, somebody asks: "Why does our update never arrive?"

**In plain English:** the kubelet never edits your config files. It writes a complete new copy next to the old one and then moves one pointer. So the app sees the whole old set or the whole new set.

**The everyday analogy:** a station departure board where the whole panel is replaced, never letter by letter. You will never read a train time that is half 09:14 and half 09:41.

> **Boundary check:** the all-at-once change applies to **one volume in one pod**. Two ConfigMap volumes in one pod update separately, and different pods update at different times. Keep settings that must change together in one ConfigMap.

### Immutable ConfigMaps and the hash-suffix pattern

`immutable: true` on a ConfigMap or Secret (stable since Kubernetes 1.21) tells the API server to refuse changes. It also lets the kubelet **stop watching** the object, which reduces load on the API server in large clusters.

Now add **Kustomize's `configMapGenerator`**. It adds a **hash of the content** to the name (`checkout-config-7k2f9b8m4t`) and updates every reference to it.

1. You change one value, so you get a new name.
2. The Deployment's pod template changes, so Kubernetes does a **rolling update** (replaces pods one by one).
3. The old ConfigMap stays, so you can go back.

The question "did the pods get the change?" becomes "did the rollout finish?". That question has a clear answer.

CloudCart's rule after month 5: **the app reads its configuration as environment variables from immutable ConfigMaps with a hash in the name**. Every change is a rollout. You can see it in history and undo it with `kubectl rollout undo` or a Git revert.

Mounted files that update live are only for the few settings that must change without a restart, and the app must reload them on purpose.

**In plain English:** you don't edit a ConfigMap. You make a new one with a new name and point the pods at it. The change is then a normal rollout that you can watch and undo.

**The everyday analogy:** a staff handbook with the edition number on the cover. You never correct pages in edition 7. You print edition 8 and give it out. Anyone can see which edition they have. Edition 7 is still on the shelf if edition 8 has a mistake.

#### Worked example: raising the payment timeout the month 6 way

The hashes are illustrative. This is Kiran's change, done correctly:

| Step | What happens |
|---|---|
| A pull request changes `PAYMENT_TIMEOUT_MS=3000` to `4000` in `overlays/prod` | Someone reviews it and merges it |
| Kustomize builds `checkout-config-h5m2c8d9tf` | A new object. `checkout-config-7k2f9b8m4t` is not changed. |
| The Deployment now uses the new name | The pod template changed, so a rolling update starts |
| p99 gets worse | `kubectl rollout undo`: the old pods come back with the old ConfigMap, which still exists |

> **Boundary check:** old ConfigMaps collect over time. Each change leaves one behind. So you need pruning (Flux's prune, or a regular clean-up of generated objects that nothing uses). If not, hundreds of old copies stay in etcd.

**Edge cases and exceptions:**

- **Immutable is one-way.** You can't set `immutable: false` again. Delete the object and create it again.
- **References that Kustomize can't see.** It does not rewrite a name inside a Helm chart's values or a custom resource. That user keeps the old ConfigMap. Check every reference after the first build.

### Secrets: base64 is a costume, not a lock

A **Secret** is like a ConfigMap, with a few differences:

- Values in `data` are **base64-encoded**. You can write plain text in `stringData`, and the API server encodes it for you.
- It has a **`type`**: `Opaque`, `kubernetes.io/tls` (with `tls.crt` and `tls.key`), `kubernetes.io/dockerconfigjson` (passwords to pull images), and a few others.
- Secret volumes use **tmpfs**, so on the node the values are in memory, not on disk.
- The kubelet gets a Secret for a node only when a pod on that node uses it.
- RBAC can give different rights for `secrets` and `configmaps`.

Why base64? Secret values are raw bytes. A TLS private key in DER form, or a keystore file, has bytes that are not valid text.

JSON and YAML can't safely hold any byte. Base64 turns any bytes into safe letters and numbers. It does nothing else.

It is an encoding, like writing a message in capital letters. It has no key.

So who can read a Secret's value? Anyone who can:

- **`get`, `list` or `watch` secrets** in the namespace through the API. Note that `list` returns the full values, so "can list but not get" protects nothing.
- **Create a pod** in the namespace. A pod can mount any Secret in its namespace and print it. So the right to create pods is the right to read secrets.
- **Run commands in a pod** (exec) that has the Secret mounted or in its environment.
- **Read the YAML** where someone wrote it: Git, a laptop, a CI log, a Helm release.
- **Read etcd or its backups**, if etcd is not encrypted with a key they can't use.

> **Watch out!** There are two less obvious leaks. First, **Helm stores every release** (with its final values) as a Secret in the release namespace. So a chart that puts secret values into templates stores them there again. Second, `kubectl apply` on a Secret stores the whole file, with values, in the `kubectl.kubernetes.io/last-applied-configuration` annotation. `kubectl describe` shows it as plain base64. Server-side apply does not add that annotation.

**In plain English:** a Secret is a ConfigMap with a few extra handling rules. Its values are in base64 so that any bytes fit in YAML. That hides nothing.

**The everyday analogy:** writing your PIN on a sticky note in capital letters. It looks different from how you say it, but anyone who picks up the note can read it.

#### Worked example: the password with a newline

The checkout team made the SQL password Secret again by hand during the clean-up. They ran `echo 'N3w-Pa55' | base64`. `echo` adds a new line, so the stored value was the password **plus** `\n`.

The app sent it exactly like that, and every login failed, although the password itself was "definitely right". `printf '%s' 'N3w-Pa55' | base64` (or `stringData`) stores exactly what you meant. The value here is invented.

> **Boundary check:** special handling of Secrets (tmpfs volumes, separate RBAC, KMS) reduces the places where the value can leak. It does not change who can read it through the API. A Secret is only as private as the list of accounts with `get`, `list`, `watch` or `create pods` in its namespace.

**Edge cases and exceptions:**

- **`data` and `stringData` together:** if both set the same key, `stringData` wins. Mixing them makes confusing differences.
- **Typed Secrets are checked.** A `kubernetes.io/tls` Secret must have `tls.crt` and `tls.key`. A typing mistake in a key name is refused when you apply it.

### etcd encryption at rest and KMS

Every object, including every Secret, is stored in **etcd**, the database of the control plane (the part that manages the cluster). By default, standard Kubernetes writes Secrets into etcd **without its own encryption**. Anyone with a copy of the etcd files or a backup can read them.

The API server can encrypt chosen resources before it writes them. You set this with an **EncryptionConfiguration** with providers such as `aescbc`, `aesgcm`, `secretbox` and **`kms`**. The KMS provider uses **envelope encryption** (a key locked by another key):

- Each Secret is encrypted with a **data encryption key (DEK)**.
- A **key encryption key (KEK)** encrypts (wraps) the DEK. The KEK stays in an outside key service and never leaves it.
- etcd stores the encrypted Secret and the wrapped DEK.

**KMS v2** (stable since Kubernetes 1.29) keeps DEKs in a cache, so it does not call the KMS for every write. It also records which key version wrapped each DEK, which makes key rotation possible.

On AKS, you don't touch etcd or the API server's settings. AKS manages the control plane and its storage, and Azure encrypts that storage. **KMS etcd encryption with Key Vault** adds a second layer.

Secrets are envelope-encrypted with a key that **you** own in **your** Key Vault. You can change that key, and in an emergency you can cancel it. AKS supports a public Key Vault or a private one reached over the network.

Before you turn it on, check the current AKS docs for supported key types, network options, the rotation steps and any limits.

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

*Read the last line twice. KMS protects etcd's disks and backups. It does not stop an allowed API user from reading the value.*

"So with KMS on, nobody can read our Secrets any more?" asks the checkout developer.

"Nobody who steals the disk," says Sanjay. "You still can."

KMS protects against **someone who has the storage but not the API**: a stolen backup, a lost disk, a problem with control plane storage. It does **not** protect against:

- a developer with `get secrets` in production;
- a pod that mounts the Secret;
- a compromised CI identity with `cluster-admin`.

Those are problems of RBAC, admission policy (rules that check objects before they are saved) and identity. [Chapter 8](#k8s-security) deals with them. KMS is worth turning on for regulated workloads, and auditors often expect it. But it is the last layer, not the first.

> **Interview tip:** you may get the question "are Kubernetes Secrets secure?". Answer in layers. "Base64 is encoding, not encryption. In storage, it depends on etcd encryption. On AKS you can add KMS with a Key Vault key. In transit, the API uses TLS. In use, some people can read it. This means anyone with get or list, or who can create a pod in the namespace. So I keep real secrets in Key Vault. I remove most of them with Workload Identity, and limit RBAC strictly." That is the answer of someone who has run a cluster.

**In plain English:** with KMS on, Secrets are encrypted before they are written to the cluster's database. The keys used are themselves locked by a key in your Key Vault. A copy of the database is useless without that vault key.

**The everyday analogy:** a bank's room of safe boxes. Each box has its own key (the DEK). All the box keys are kept in a main safe that opens only with the manager's key (the KEK in Key Vault). If someone steals the boxes, they have locked boxes. But the cashier (the API server) still opens any box for a customer with the right papers (RBAC). KMS does not change that part.

> **Boundary check:** on AKS, KMS etcd encryption covers **Secrets**. ConfigMaps and other objects have only the platform's storage encryption. For example, a password that somebody puts into `checkout-config` "only for today" gets no second lock. So never put secret values in a ConfigMap.

**Edge cases and exceptions:**

- **The KEK becomes critical.** If someone disables or deletes the key, or the network can't reach it, the API server can't unwrap new DEKs. Then reading and writing Secrets starts to fail. You must have purge protection (the key can't be permanently deleted), an owner and an alert on the key.
- **Changing the KEK** protects new writes only. Old Secrets stay wrapped by the old version until they are written again. That is why the `kubectl replace` step below exists.

> **Mini-challenge:** an auditor asks what a stolen etcd backup from CloudCart's cluster would show, with KMS on. What do you say?
>
> <details><summary>Answer</summary>
>
> Secret values are unreadable without the Key Vault key. Everything else (ConfigMaps, Deployments, names of Secrets, labels) has only the platform's storage encryption. Anyone who can decrypt the backup can read it. So: put no secrets in ConfigMaps, and treat object names and labels as not secret.
>
> </details>

### The Secrets Store CSI driver: Key Vault as a volume

The **Secrets Store CSI driver** is a Kubernetes SIG (special interest group) project. It makes an outside secret store look like a **volume** (a folder for the pod). When a pod starts, the driver gets the named secrets and writes them as files into a tmpfs folder inside the pod.

A **provider** plugin knows how to talk to one kind of store. The **Azure Key Vault provider** talks to Key Vault.

On AKS you get both as a managed add-on, **`azure-keyvault-secrets-provider`**. On Kubernetes 1.37 the add-on ships **driver v1.5.6** and **provider v1.8.2**. AKS upgrades them together with the cluster.

The parts are:

- **The driver** runs as a DaemonSet (one copy on every node). The kubelet calls it when a pod starts with a CSI volume of driver `secrets-store.csi.k8s.io`.
- **The provider** also runs as a DaemonSet. The driver calls it through a local gRPC socket.
- **A SecretProviderClass** (a custom object in one namespace) says **what to get**. It holds the vault name, the tenant and which identity to use. It also holds a list of objects (secrets, keys or certificates, with optional versions and new names).
- **The pod** declares a CSI volume that names the SecretProviderClass and mounts it.

Think of it like this. The SecretProviderClass is a **shopping list**. The provider is the **delivery person** who goes to the vault.

The CSI volume is the **locker in the pod** where the delivery person leaves the goods. The delivery person must show an ID at the vault, and it should be the pod's own ID.

**In plain English:** when a pod starts, the CSI driver gets the named secrets from Key Vault. It puts them in the pod as files that live only in memory. The values never need to be Kubernetes objects.

"Then I can delete a leaked key in the vault, and it's dead," says the checkout developer.

"The delivery person brings **copies**," says Sanjay. "Pods that already have the key keep their copy until the next check or restart. And whoever stole it has a copy too."

To really cancel a key, you must do it at the provider (the payment company or partner), not in the locker.

> **Boundary check:** the driver delivers secrets. It does not manage them. Key Vault, a rotation process and the issuing provider must create new versions, set expiry dates and cancel old credentials.

**Edge cases and exceptions:**

- **Certificates have two forms.** In the Key Vault provider, `objectType: cert` returns only the public certificate. `objectType: secret` with the same name returns the certificate with its private key. Gateways need the second one.
- **File names follow `objectName`** unless you set `objectAlias`. If you rename a vault secret, the file name changes too, and the app can't find it. For example, the vault now says `payment-key`, and the app still opens `payment-provider-api-key`. An alias keeps the file name the same.

### Workload Identity for the CSI driver

Which identity does the provider use? There are three options, and only one is right:

- **The add-on's own managed identity** (created in the node resource group and attached to the nodes). Any pod on any node can read what it can read, if its SecretProviderClass names it. It is the node's identity, shared by every team on the node. Avoid it.
- **A service principal password in a Kubernetes Secret.** That is a secret to protect your secrets. Don't.
- **Workload Identity.** The SecretProviderClass names the **client ID** of a user-assigned identity. The provider uses the **pod's own service account token** to get an Entra token for that identity. Only pods that run as the linked service account can use it.

Workload Identity (GA since April 2023) works through **federation** (Entra agrees to trust tokens from the cluster). The cluster's OIDC issuer signs a service account token. Entra trusts tokens with one exact **issuer** and **subject** (`system:serviceaccount:<namespace>:<name>`).

The details are in [the Security track](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). The AKS steps are in [AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod). The older method, pod-managed identity, is deprecated (being retired). Use Workload Identity.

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

*Follow the chain. A pod can read a vault secret only if its service account matches a federated credential on an identity, and that identity has a role on the vault. If any link breaks, the mount fails.*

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

*The mount happens before the containers start. This is good, because the app never runs without its secrets. It is also a dependency: no Key Vault, no new pods.*

**In plain English:** the pod proves which service account it runs as. Entra exchanges that proof for a short-life token for one managed identity. That identity may read one vault. No password is stored anywhere.

**The everyday analogy:** a passport and a visa. The cluster gives the passport (the service account token). The federated credential is the visa: "Entra accepts passports from this issuer, for this named person". The role assignment is the ticket to one place, the vault. If any one is missing, you don't get in.

#### Worked example: one wrong word in the subject

The first federated credential for checkout said `system:serviceaccount:checkout:checkout`, but the service account is `checkout-api`. The pod stayed in `ContainerCreating`. `kubectl describe` showed a `FailedMount` event with an Entra error: no matching federated identity record. One word fixed it. Sanjay's lesson: copy the subject from the service account. Never write it from memory.

> **Boundary check:** Workload Identity proves only **which service account** a pod runs as. Anyone who can create a pod in `checkout` with `serviceAccountName: checkout-api` gets the identity and its access to the vault. So `create` on pods is a right to read secrets, as the RBAC section below says.

**Edge cases and exceptions:**

- **New federated credentials need a short time to work.** A mount failure in the first minute after you create one may only be delay. Try again before you debug.
- **Each identity has a limit on federated credentials**, so "one identity for every service" does not work at large size anyway. Check the current docs for the number.

> **Mini-challenge:** in the YAML below, `legacy-tax-adapter` runs as the `checkout-api` service account "so it can mount the CSI volume". What else does that give it, without anyone noticing?
>
> <details><summary>Answer</summary>
>
> Every role that `id-checkout-prod` has: it can read all of checkout's vault secrets, and it has **Azure Service Bus Data Sender** on the `orders` queue. A cleaner design gives the adapter its own service account, identity and SecretProviderClass with only the fraud-check key. CloudCart accepted the shortcut for this old component and wrote it down.
>
> </details>

### Rotation: the two-minute poll

Without rotation, the CSI driver gets secrets **only once, when it mounts them**. A new version in Key Vault reaches the pod only when the pod is created again.

With **`--enable-secret-rotation`** on the add-on, the driver gets every mounted secret again on a schedule, **every 2 minutes by default** (change it with `--rotation-poll-interval`). When a value changes, it rewrites the file in the pod.

Know these things about rotation:

- **The check happens for each mounted volume in each pod.** 300 pods with three secrets each call Key Vault every two minutes. Key Vault limits how many calls it accepts. Very large systems should check the limits and think about a longer interval.
- **Only objects without a version.** If the SecretProviderClass fixes `objectVersion`, the driver keeps getting that version. Leave it empty to get the newest.
- **The files change, but the program does not know.** The app must read the file again, or be restarted. That is the next section.

**In plain English:** with rotation on, the driver asks Key Vault every few minutes and rewrites a file when the value has changed. Without it, the file stays the same for the pod's whole life.

**The everyday analogy:** a milk delivery person who checks every two minutes for a fresher bottle and changes it at your door. They don't knock. You drink the fresh one only if you look.

#### Worked example: what the poll costs

Illustrative. 300 pods each mount a SecretProviderClass with three objects and check every 2 minutes.

- 300 pods × 3 objects = 900 reads in each round.
- 900 ÷ 120 s = **7.5 Key Vault reads a second**, all day, before any app traffic.
- With a 30 second interval, it is 30 a second.

Kiran likes the 30 seconds. "A new key would arrive sooner," she says.

"For four times the calls," says Ritu. "And everything that uses the vault shares its limits. How often does this key change?"

The interval stays at two minutes.

> **Boundary check:** rotation moves a new **version** from the vault into pods. It does not create the version. Something else must write it (a rotation Function, an event before expiry, or a person). The old credential must keep working until every user has moved to the new one.

**Edge cases and exceptions:**

- **Failed checks are quiet.** If the vault can't be reached, running pods keep the old file and only the provider's logs show errors. Alert on the provider's error metrics. If not, a new value may never arrive and nobody notices. For example, the vault can't be reached on Monday and the key changes on Tuesday. On Wednesday the pods still use the old key.
- **A fixed `objectVersion`** keeps the old value, however many new versions appear. This is useful when you want to hold a value on purpose. It is a trap when you copy it from an example.

### Syncing to a Kubernetes Secret, and why to keep it rare

Some users of a secret can't read a file. Examples are an image pull secret, the TLS certificate of a Gateway listener ([Chapter 5](#k8s-ingress-gateway)), or an app that reads only environment variables. These need a real Kubernetes Secret.

The **`secretObjects`** section of the SecretProviderClass tells the driver to **create and update a Kubernetes Secret** from what it got.

The rules are:

- The driver creates the copied Secret only **when a pod mounts the CSI volume**. It deletes it when no pod mounts it. It is not a separate copy service. A Secret used by a Gateway still needs a pod that mounts the volume.
- With rotation on, the driver **updates the copied Secret** when the value changes.
- **Environment variables made from the copied Secret still don't change** until the container restarts.
- Copying puts the secret back into etcd and under Kubernetes RBAC. You have added a copy. Sometimes this is needed, but it is less safe than "the value exists only in Key Vault and in the pod's memory".

CloudCart's rule: mount as files by default. Copy to a Secret only for TLS certificates for gateways and for the few third-party apps that can't read files.

**In plain English:** the driver can also copy what it got into a real Kubernetes Secret, for users that can only read Secrets. That copy exists only while some pod mounts the volume.

> **Boundary check:** the copied Secret is a side effect of a mount, not a service. It lives as long as the pods, not as long as you want. If something needs the Secret to exist on its own (a Gateway, an operator), use a tool made for that, such as ESO or cert-manager.

> **Mini-challenge:** a tiny `cert-sync` Deployment mounts the CSI volume, so that the partner Gateway's TLS Secret is copied. During a cost review, someone scales it to zero because "it does nothing". What happens next?
>
> <details><summary>Answer</summary>
>
> No pod mounts the volume now, so the driver deletes the copied Secret. The Gateway listener loses its certificate, and partner TLS fails. Label such pods as important and give them a PDB (a rule that keeps pods running). Or move the certificate to a tool whose Secrets don't depend on a mount.
>
> </details>

### Reloading apps when a secret rotates

There are three ways to make a running app use a new value. The best comes first:

1. **The app reads the file again.** Read the secret from the file when you need it, or keep it for a short time (short TTL). Or use your framework's file-based configuration with reload. In .NET, `AddKeyPerFile("/mnt/secrets", optional: false, reloadOnChange: true)` loads each file as a configuration key. Use it with `DOTNET_USE_POLLING_FILE_WATCHER=true` because of the symlink change. The app keeps running and gets the new value within one check period.
2. **Something restarts the pods.** A controller such as **Reloader** watches ConfigMaps and Secrets. Based on an annotation, it does a rolling restart of the Deployments that use them. It works with copied Secrets (it watches Kubernetes objects, not CSI files). Each rotation costs a rollout.
3. **The app calls Key Vault directly** with Workload Identity and the Key Vault SDK, and keeps the value for a few minutes. There is no CSI, no files and no copy. This is the cleanest for your own apps, but needs the most code.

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

*Cancel the old credential only after every user has had time to move: at least two check periods, plus a rollout for anything that Reloader restarts.*

This is why rotation needs the **dual-credential pattern** (two valid keys for a while) from the Security track. Create the new credential, wait for it to reach everyone, then cancel the old one. If a provider allows only one active key, every rotation causes a short outage.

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

*Teams end up on the broken path when they cancel first and wait second.*

**In plain English:** a new value on disk does nothing until the program reads it. Either the app reads it again, something restarts the app, or the app asks Key Vault itself.

**The everyday analogy:** changing the locks in an office. You make new keys, give them to everyone, check that they all work, and **then** change the lock. If you change the lock first, the morning team can't get in.

> **Boundary check:** a reload only helps code that reads the value **after** the reload. Some code copies the secret into a long-life object at start-up (a client's default headers, a connection string inside a connection pool, a stored signing key). That code keeps the old value until the object is built again. That is the first war story below.

**Edge cases and exceptions:**

- **`IOptions<T>` versus `IOptionsMonitor<T>` in .NET.** `IOptions<T>` is calculated once. Only the monitor (or `IOptionsSnapshot<T>` for each request) sees reloads. And it sees them only if a change token (a change signal) is connected to the options, as in the `Program.cs` below.
- **Reloader costs a rollout for every rotation.** For a Deployment with 40 pods and a 45 second shutdown wait, that is several minutes of restarts each time. Once a month is fine. Every hour is painful.

### Azure App Configuration and the Kubernetes provider

**Azure App Configuration** is a managed store for settings and **feature flags** (on and off switches for features). It has labels for environments, snapshots and a change history. Its **Kubernetes provider** runs as a controller in the cluster.

You create an `AzureAppConfigurationProvider` custom object. It says which keys to select and which ConfigMap (and optionally Secret) to create. The provider:

- creates a **ConfigMap** from the selected values, so pods use it like any other ConfigMap;
- turns **Key Vault references** stored in App Configuration into a created **Secret**;
- can **refresh** on a schedule and update the created objects when values change;
- signs in with **Workload Identity**.

You can install it as a Helm chart or as an AKS extension. The CRD fields in this chapter show the shape only. Check the current docs for the API version and refresh options.

When is it worth it? When settings must change **while running, across many services, without a deploy**. Also when the business wants **feature flags** aimed at chosen users. It can also be the shared store when the same settings serve AKS, Container Apps and App Service.

"Then let's put all our settings there," says the checkout developer. "It even has a history."

"Git has a history too, and a review," says Kiran. "If the same key is in both places, which one is right? I've just cleaned up 14 of those."

A second source of truth for the same keys brings the drift back. CloudCart's split is:

- **Git for configuration that changes with code.**
- **App Configuration only for feature flags and a few operation switches** (like the payment timeout) that on-call must change in minutes. Every change is recorded in App Configuration's history.

**In plain English:** App Configuration is a managed settings store with history and feature flags. Its Kubernetes provider turns chosen settings into ConfigMaps (and Key Vault references into Secrets) and keeps them fresh.

**The everyday analogy:** a set of light dimmers by the door. You can lower the lights without calling an electrician. Every turn is recorded, and the wiring (the code) stays the same.

> **Boundary check:** refresh means delay. With a 1 minute refresh plus the kubelet's file sync, a flag change takes a minute or two to reach every pod. Pods that read environment variables never see it. It is a fast switch, not an instant one.

**Edge cases and exceptions:**

- **If App Configuration is down,** pods can still start. The created ConfigMap is still in the cluster with the last known values. This is an extra safety that apps don't have if they call the store directly at start-up.
- **Feature flags aimed at users** need the app's feature management library to check them on each request. A flag in a ConfigMap is only a value. The rules for who sees it are in the app.

> 🔗 **Deep dive:** feature flags as a release method are in [Strategy 5: Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Managing configuration across forty services is [Q54 in the Design Patterns principal bank](#dp-interview-principal/h-q54-how-do-you-govern-external-configuration-and-feature-flags-across-forty-services).

### Alternatives: Sealed Secrets and External Secrets Operator

Two popular open-source tools solve "secrets with GitOps" in different ways.

**Sealed Secrets** encrypts a Secret **so that you can store it in Git**:

- A controller in the cluster holds a private key. You encrypt with its public key using `kubeseal`, which makes a `SealedSecret` custom object.
- Only that controller can decrypt it. It creates a normal Kubernetes Secret in the cluster.
- By default, a sealed secret is tied to its name and namespace. So nobody can copy it to another namespace and decrypt it there.
- The controller makes a new sealing key on a schedule (every 30 days by default). It keeps old keys to decrypt old secrets.

It is simple and needs no cloud service. It has weak points:

- The **controller's private key is now your most important secret.** If you lose it, you can't decrypt. If it leaks, every sealed secret in Git history can be read.
- **Rotation means sealing again and committing.**
- The result is still a Kubernetes Secret in etcd.
- It does not help with secrets that you should not have at all.

Before you use it, check where the project now publishes its images. Packaging in that ecosystem changed in 2025.

**External Secrets Operator (ESO)** **copies secrets from an outside store** into Kubernetes Secrets:

- A `SecretStore` or `ClusterSecretStore` describes the store (Azure Key Vault, with Workload Identity).
- An `ExternalSecret` says which outside secrets to get, which Kubernetes Secret to write, and a `refreshInterval`.
- The Secret exists even if no pod mounts it. This suits Gateways, image pull secrets and operators.

Compared with the CSI driver, ESO is **better at creating Kubernetes Secrets** and supports many stores. But **every value ends up in etcd** and under Kubernetes RBAC. On AKS you must run ESO yourself, while the CSI driver is an AKS add-on.

Before you use it, check the project's current maintenance state and API version. It did not have enough maintainers in 2025.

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

*Up and to the left is the best place. Base64 YAML in Git is at the bottom, where CloudCart started.*

**In plain English:** Sealed Secrets lets you store encrypted secrets in Git. External Secrets Operator copies secrets from a vault into Kubernetes Secrets. Both end with a normal Secret in the cluster. The CSI driver avoids that.

> **Boundary check:** neither tool reduces the number of secrets. Workload Identity does. Choosing a delivery tool matters only for the secrets that are left. At CloudCart, that was four keys and the gateway certificates.

> **Mini-challenge:** CloudCart installs a third-party operator for search. It reads its licence key only from a Kubernetes Secret, and must keep running even when none of its pods mount anything. CSI sync, ESO or Sealed Secrets?
>
> <details><summary>Answer</summary>
>
> ESO, with Key Vault and Workload Identity. The Secret must exist without any mount, so CSI sync is not possible. The key should stay in the vault with rotation and records, so sealing it into Git is not right.
>
> </details>

### Secret hygiene: the checks that keep it fixed

Fixing 27 secrets once is easy. Keeping the number at zero needs checks at every step:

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

*Each branch catches what the one before missed. Push protection (blocking a push that has secrets) catches most. Audit logs prove the rest.*

These are CloudCart's checks, and the reason for each:

- **"Who can read Secrets?"** Run `kubectl auth can-i get secrets -n checkout --as <user>` for each role. Also make a regular report of every binding in production namespaces that gives `get`, `list` or `watch` on `secrets`, or `create` on `pods`.
- **"Did anyone read one?"** AKS control plane **audit logs** show every `get` and `list` on secrets, with the user or service account. Send them to Log Analytics through diagnostic settings. Alert when a person reads Secrets in production.
- **"Is any secret in the wrong place?"** A weekly job lists every Secret in the cluster and compares it with an allowed list. The list has CSI-copied Secrets, cert-manager TLS Secrets, Helm release Secrets and service account tokens. Someone investigates anything else.
- **"Are environment variables leaking values?"** A policy refuses pod specs with plain `env` values whose names end in `KEY`, `PASSWORD`, `TOKEN` or `SECRET`.
- **"Are tokens mounted when they shouldn't be?"** Set `automountServiceAccountToken: false` by default. The pod's API token is also a secret on disk.

**In plain English:** fixing leaked secrets once is a project. Keeping the number at zero needs automatic checks at every step, from a developer's laptop to the audit log.

**The everyday analogy:** airport security. Check-in, the scanner, the gate check and the cabin crew each catch some things that others missed. Nobody expects the scanner alone to stop everything.

> **Boundary check:** scanners find only what they know. Your own tokens with no known format get past pattern matching. For example, a password made of three ordinary words looks like normal text. So the CI check blocks the **shape** (`kind: Secret` with values). It does not only search for the **content**.

**Edge cases and exceptions:**

- **Changing Git history does not undo a leak.** Forks, copies, CI caches and backups keep the old commits. Change the secret first. Clean the history second, if at all.
- **CI logs can leak.** A pipeline step that prints its environment, or a failed `kubectl apply` that prints a file, puts values into build logs. Hide secrets in the pipeline and keep them out of files completely.

## Boundaries, trade-offs and anti-patterns

Of the 27 secrets that Sanjay found, 15 needed no store at all. Ask that question first, before you choose a place.

**Think of it like this:** the best way to protect a spare key is not to have one. Removing a secret beats hiding it well.

> [!WARNING]
> Don't commit Secret files to Git, even to a private repository. Base64 is not encryption.

### When to use it

- **Workload Identity, no secret** for every Azure service that accepts Entra tokens: Service Bus, Storage, SQL, Cosmos DB, Key Vault, ACR. This should cover most of your list.
- **CSI driver with the Key Vault provider, Workload Identity and rotation** for third-party secrets that must exist (payment provider keys, partner webhooks, SaaS API keys).
- **Copy to a Kubernetes Secret** only for users that need one: Gateway TLS listeners, image pull secrets, operators and apps that can't read files.
- **Immutable ConfigMaps with a hash name, from Git** for app configuration that changes with code.
- **Azure App Configuration** for feature flags and the few operation switches that on-call must change without a deploy, especially when Container Apps or App Service share them.
- **KMS with a Key Vault key** for regulated workloads, and wherever an auditor expects keys that the customer controls for stored data.

### When NOT to use it

- **Don't commit Secret files to Git**, base64 or not. Not even to a private repository.
- **Don't use Sealed Secrets to avoid a vault** if you already run on Azure. Key Vault with Workload Identity gives rotation, records and RBAC that a sealing key can't.
- **Don't put secrets into ConfigMaps** "because it's internal". People take less care with ConfigMap access, and ConfigMaps appear in more places.
- **Don't use `kubectl edit` on production ConfigMaps.** Change Git and let the rollout happen.
- **Don't use the add-on's node identity** to reach Key Vault. Use one identity per service, through Workload Identity.
- **Don't create a second source of truth for configuration.** If a key is in App Configuration, don't also keep it in Git.
- **Don't treat KMS as access control.** It protects storage, not the API.

### Hard boundaries and costs

Kiran marks one row for the on-call guide, the CSI mount. "No vault, no new pods," she says. "I want to know that before the night, not during it."

| Boundary | Detail |
|---|---|
| ConfigMap and Secret size | **1 MiB** each. Large files belong in Storage or the image. |
| Env var updates | **Never** in a running container. You must restart. |
| `subPath` mounts | Never updated. |
| Volume update delay | Not instant. Usually within a minute or two, because of kubelet sync and cache. |
| CSI rotation poll | **2 minutes** by default, and you can change it. Each pod's volume calls Key Vault. |
| CSI versions on 1.37 | Driver **v1.5.6**, provider **v1.8.2** (the add-on manages them). |
| CSI mount dependency | If Key Vault or Entra can't be reached at pod start, the pod waits in `ContainerCreating`. |
| Synced Secret lifetime | Exists only while a pod mounts the volume. |
| Key Vault throttling | Each vault has limits on requests. Check them for large systems and short check periods. |
| KMS | Protects only etcd storage. Check the current AKS docs for key types, private vault support and rotation. |
| Key Vault access model | New vaults use Azure RBAC by default from control-plane API 2026-02-01. Old preview versions of that API retire from 2027-02-28. |

## AKS vs Azure Container Apps lens

"Not every team needs all these parts," says Ritu. She's right.

Container Apps gives you much less to manage for configuration and secrets:

| Concern | AKS | Azure Container Apps |
|---|---|---|
| Plain configuration | ConfigMaps, Kustomize, App Configuration provider | Environment variables on the container app. App Configuration through the SDK. |
| Secrets | Kubernetes Secrets, CSI driver, ESO, Sealed Secrets | **App-level secrets**: stored values, or **Key Vault references** that the app's managed identity reads |
| Delivery to the app | Env vars, files, synced Secrets | Env vars that point to a secret, or secrets mounted as a volume |
| Rotation | CSI poll every 2 minutes, then reload or restart | Key Vault references are read again on a schedule. A new value may need a new revision or restart (check the current docs). |
| Identity | Workload Identity per service account | Managed identity per app, with no federation to set up |
| etcd and KMS | Your job | You don't see them |
| RBAC on secrets | Kubernetes RBAC, a second permission system | Azure RBAC on the container app |

ACA hides **the whole layer of etcd, RBAC and CSI**. There is no Kubernetes Secret object for a developer to commit. There is no `list secrets` right to forget about, and no add-on identity to misuse.

Key Vault references with a managed identity are the normal way, and they are shorter to write than a SecretProviderClass.

What you lose is control:

- no live reload of files through a CSI driver;
- not the same choice of rotation interval;
- fewer options for unusual users.

Divya's loyalty team has three stateless APIs (they keep no data themselves) with four third-party secrets between them. For them, ACA is simpler and safer by default. She raises this in [Chapter 11](#k8s-aks-vs-aca). The comparison of the services is in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment).

## Production YAML and commands

This is CloudCart's checkout setup: identity, Key Vault, settings files, the Deployment, access rules and checks.

This is CloudCart's `checkout` setup after month 5. "Shape only" marks field names for AKS add-ons and third-party CRDs that change between releases. Check the current docs.

First, this is how you decide for every secret:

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

*Most of CloudCart's 27 secrets went out through the "Workload Identity" path. Only four third-party keys and the gateway certificates used Key Vault.*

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

The last command writes every Secret again, so it is stored with the new key. Run it in a planned maintenance time. Check the current AKS docs for their recommended steps.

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

`kv-checkout-prod` is one vault for one service in one environment. It uses RBAC only, has purge protection on, and has public network access off. It has a Private Endpoint (a private network address) that Manoj placed in the spoke network ([private endpoints and DNS](#az-private-endpoints-dns)).

The Bicep for the vault is in [Bicep: the Key Vault itself](#sec-managed-identity/h-4-bicep-the-key-vault-itself).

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

No `objectVersion` is set, so rotation gets the newest version.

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

`overlays/staging` has the same file with staging values. A CI job compares the keys of the two overlays. It fails if a key is in one and not the other.

This keeps the 14 drifted keys at zero. Notice what is no longer here: a Service Bus connection string. `SERVICEBUS_NAMESPACE` is just a host name, safe to show.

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

This is the app side, in `Program.cs`:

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

Where you read the key, use `IOptionsMonitor<PaymentProviderOptions>` (not `IOptions<>`). Then the app uses the new value after rotation.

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

Give `id-checkout-prod` the **App Configuration Data Reader** role on the store. Turn off access keys on the store, so the identity is the only way in.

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

Give this role to the checkout team's Entra group, using Entra-integrated Kubernetes RBAC. Changes go through Git and the deployment identity ([Chapter 10](#k8s-gitops)). Emergency access uses extra rights for a limited time ([Chapter 8](#k8s-security)).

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

Ephemeral debug containers (temporary helper containers) are the only way to look inside a chiseled pod (a very small image with no tools). There are more recipes in [the cheat sheet](#k8s-cheatsheet). Remember that anyone who can run `kubectl debug` in production can read every mounted secret.

So protect it with the same emergency process as `pods/exec`.

This is a CI check. You can write it for any policy tool; here it is a shell script to keep it clear:

```bash
# Fail the build if any manifest is a Secret with values.
if grep -rlE '^kind:\s*Secret\s*$' deploy/ | xargs -r grep -lE '^\s*(data|stringData):' ; then  # not SecretProviderClass
  echo "Secret values found in manifests. Use Key Vault and a SecretProviderClass." >&2
  exit 1
fi
```

Next is a Log Analytics query on the AKS audit log. It finds people who read Secrets (resource-specific diagnostic tables; check the table and column names that your diagnostic settings produce):

```kusto
AKSAudit
| where ObjectRef.resource == "secrets" and Verb in ("get", "list", "watch")
| where User.username !startswith "system:"
| project TimeGenerated, User.username, Verb, ObjectRef.namespace, ObjectRef.name, SourceIps
| order by TimeGenerated desc
```

### Production checklist

Watch the point about old credentials. People skip it when they're in a hurry, because "the new key is already there".

- [ ] No `kind: Secret` with `data` or `stringData` is in any repository. CI blocks it, and the scanner decodes base64.
- [ ] Every Azure service that accepts Entra tokens uses Workload Identity. No connection strings with keys are left.
- [ ] One user-assigned identity per service per environment, linked to one service account, with data access roles at the smallest scope.
- [ ] The CSI add-on is on with `--enable-secret-rotation`. SecretProviderClasses use Workload Identity, never the add-on's node identity.
- [ ] No fixed `objectVersion` unless you froze it on purpose. Apps reload mounted files, or Reloader restarts them.
- [ ] Copy to Kubernetes Secrets only where a user can't read files. Each copy is on the allowed list.
- [ ] Cancel old credentials only after at least two check periods plus a rollout.
- [ ] App configuration comes from immutable ConfigMaps with a hash name. Staging and production overlays have the same keys.
- [ ] By default, nobody has `get`, `list` or `watch` on `secrets`, or `pods/exec`, in production. Audit logs alert when a person reads.
- [ ] KMS etcd encryption with a Key Vault key is on where rules require it, and old Secrets were written again.
- [ ] Every Key Vault secret has an expiry date, near-expiry events and an owner.
- [ ] Helm charts never put secret values into templates. `automountServiceAccountToken: false` by default.

## War stories

Three times, everything looked fine: a new file, healthy pods, a tidy setting. Look for the moment when somebody finds out.

> [!IMPORTANT]
> A new secret value doesn't help until the app reads it. Reload or restart the app after rotation.

> **War story:** the secret that was changed but not used. Two weeks after the CSI setup, the payment provider key rotated on schedule. The CSI driver wrote the new file within two minutes. The rotation Function followed the old runbook and cancelled the old key ten minutes later. Checkout errors went up sharply. The service read the key once at start-up into the header of one shared `HttpClient`. The file had changed, but the program had not noticed. The code fix: read through `IOptionsMonitor` and build the header again for each request. The runbook fix: cancel only after a waiting time of hours, and only after checking that every pod's requests use the new key's ID. **A file that updates is only half of rotation.**

> **War story:** the Key Vault firewall and the 3 a.m. scale-out. In month 6, Manoj made the network rules on `kv-checkout-prod` stricter. By mistake, he removed the route that node traffic needed to reach the Private Endpoint. Running pods were fine: they already had their secrets, and the failed checks were only logged. At 03:10 the HPA (automatic scaling) added pods for a night promotion. Every new pod stayed in `ContainerCreating` with a mount error. Kiran found the cause from the pod events in ten minutes. The lessons: **because of the CSI mount, pods need Key Vault to start**. So alert on mount failures (`FailedMount` events) and on the provider's error metrics. Test Key Vault network changes by starting a new pod, not by checking an old one.

> **War story:** the ConfigMap that was edited in three places. Before month 5, CloudCart's `catalog` team had a ConfigMap for search tuning. It was edited in Git, changed every night by a CronJob (a scheduled job) that "fixed" one value, and edited by hand during incidents. Nobody knew which value was live. Immutable ConfigMaps with hash names made this impossible. The API server refused the CronJob's change on the first night. This showed the third editor that everyone had forgotten. The team deleted the CronJob, moved its logic into the app, and the ConfigMap had one owner again.

## Interview corner

These questions start with "are Secrets encrypted?". Give an exact answer, not a quick yes or no.

**Q: Are Kubernetes Secrets encrypted?**
Not because they are Secrets. Base64 is encoding. In storage, it depends on etcd encryption. On AKS you can add KMS with a Key Vault key. Anyone with `get`/`list` on secrets, or who can create a pod in the namespace, can read the plain text. Keep real secrets in Key Vault, and remove most of them with Workload Identity. See [Tier 1](#k8s-interview-tier1).

**Q: You changed a ConfigMap and the app didn't pick it up. Why?**
Possible reasons: it is used as an environment variable (fixed when the container starts). It is mounted with `subPath` (never updated). The app does not read the file again. Or its file watcher misses the kubelet's symlink change. The reliable method is immutable ConfigMaps with hash names, so every change is a rollout.

**Q: How does the Key Vault CSI driver authenticate, and how does rotation work end to end?**
It uses Workload Identity. The kubelet gives the pod's service account token to the driver. The provider exchanges it with Entra for a token for the linked user-assigned identity. Then it reads Key Vault with RBAC. With `--enable-secret-rotation`, it checks every 2 minutes and rewrites files and any copied Secret. Apps must reload or be restarted. Cancel the old credential after a waiting time. See [Tier 2](#k8s-interview-tier2).

**Q: CSI driver, External Secrets Operator or Sealed Secrets?**
Use the CSI driver as the default that AKS manages: values stay out of etcd unless you copy them. Use ESO when many users need real Kubernetes Secrets, or you use several stores. Use Sealed Secrets when you can't use a cloud vault. Then the controller's key is your most important secret, and every rotation is a commit. On Azure with Workload Identity, CSI or direct SDK calls are better.

**Q: What does KMS etcd encryption protect against, and what not?**
It protects etcd storage and backups with a key that you control and can cancel. It does not stop any allowed API user from reading Secrets. That needs RBAC, admission control and identity. The full security view is in [Chapter 8](#k8s-security) and [Tier 3](#k8s-interview-tier3).

## Check your understanding

1. **Recall:** a ConfigMap is consumed through `envFrom`. Someone edits it. When does the app see the change?

<details><summary>Answer</summary>

Only when the container restarts. Environment variables are copied in at start-up.

</details>

2. **What happens if** a developer has no `get secrets` right in `checkout` but can create pods there?

<details><summary>Answer</summary>

They can read any Secret in the namespace, by mounting it in a pod that they create. With Workload Identity, they can also use any service account's cloud identity. The right to create pods is access to secrets.

</details>

3. **Recall:** how often does the Key Vault CSI driver check for new versions with rotation on, and what does it change?

<details><summary>Answer</summary>

Every 2 minutes by default. It rewrites the mounted files and any copied Secret. The app must reload or be restarted to use the new value.

</details>

4. **What happens if** the vault's network rules break while pods are running, and the HPA scales out?

<details><summary>Answer</summary>

Running pods keep their files and continue working. New pods stay in `ContainerCreating` with `FailedMount`, because the mount happens before the containers start.

</details>

5. **Which would you choose** for the Service Bus connection: a Key Vault secret mounted by CSI, or Workload Identity with a data-plane role?

<details><summary>Answer</summary>

Workload Identity. Service Bus accepts Entra tokens, so the best secret is no secret.

</details>

6. **What happens if** you revoke the old payment key as soon as the new version is in Key Vault?

<details><summary>Answer</summary>

Pods that have not checked yet, or apps that have not reloaded, keep sending the old key and fail. Wait at least two check periods plus any restarts. First check that traffic uses the new key.

</details>

## Key takeaways

- **Base64 is not encryption.** A Secret in Git is a plain text secret in Git. Block it in CI with a scanner that decodes base64.
- **Remove first.** Workload Identity removes most secrets: Service Bus, Storage, SQL, ACR and Key Vault itself need none.
- **ConfigMap env vars never update. Volumes update after a delay. `subPath` never updates.** Prefer immutable ConfigMaps with hash names, so every change is a rollout.
- **Use Key Vault plus the Secrets Store CSI driver with Workload Identity** for the secrets that must exist. It checks every 2 minutes. Apps must reload or be restarted.
- **Copy to Kubernetes Secrets only when a user needs one**, because this puts the value back in etcd and under Kubernetes RBAC.
- **KMS with Key Vault protects etcd storage, not the API.** RBAC decides who reads Secrets.
- **App Configuration** is for flags and live switches, not a second home for everything in Git.
- **Keep checking all the time**: push protection, CI checks, audit log alerts, an allowed list of Secrets, and an expiry date on every vault secret.

## Next steps

- [Chapter 8 · Zero Trust AKS security and identity](#k8s-security)
- [Chapter 10 · GitOps with Flux and Argo CD](#k8s-gitops)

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
