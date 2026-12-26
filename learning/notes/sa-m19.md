---
title: Module 19 answers · Zero Trust and DevSecOps (Q901–Q950)
track: Solution Architect Interview Encyclopedia
date: 2026-12-12
summary: Full answers to the Module 19 scenarios. They cover how to make security controls and release tools work reliably in production. Topics are Key Vault, Managed HSM and secret rotation, customer-managed keys and confidential computing, WAF tuning and DDoS Protection, infrastructure as code, drift and policy guardrails, supply chain, pipeline secrets and GitOps, and progressive delivery with zero-downtime database change. Each answer gives the root cause, the production fix, the trade-offs and a follow-up from a strict senior interviewer.
---

This page answers 50 interview cases about Zero Trust and DevSecOps. You'll see how keys, firewalls, infrastructure code and release pipelines can protect a system or break it.

## Learning objectives

After reading this page, you'll be able to:

- Manage secrets and keys with safe rotation and recovery
- Choose encryption and confidential computing to match a real threat
- Tune web application firewalls and DDoS protection without blocking real users
- Control infrastructure changes with code, policy and proof
- Secure the build chain and release changes you can roll back

## In short

This page holds the full answers to Module 19 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The main idea is simple. Every security control and release tool can fail too, so you must plan for that. The topics are:

- Key Vault, Managed HSM (hardware security module, a device that protects keys) and secret rotation (changing passwords regularly).
- Customer-managed keys (encryption keys you control) and confidential computing (data stays protected while it is processed).
- WAF (web application firewall) tuning and DDoS Protection (defence against traffic floods).
- Infrastructure as code (servers and settings described in files), drift (the live system differs from the files) and policy guardrails (rules that block bad changes).
- Supply chain (everything your software is built from), pipeline secrets and GitOps (Git holds the desired state).
- Progressive delivery (release to a few users first) with zero-downtime database change.

**All 50 answers are here: Q901–Q950.** The next module continues in [Module 20 answers](#sa-m20). The titles are also listed in [Index Part 4](#sa-index-4/h-module-19-zero-trust-security-compliance-devsecops-q901-q950).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

[Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

[Module 16 answers](#sa-m16) (vector databases and hybrid search), [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines) and [Module 18 answers](#sa-m18) (identity protocols).

Product behaviour, defaults, limits, versions and dates were checked in December 2026. The checks used Microsoft Learn and the documents of HashiCorp, Flux, Argo and other projects. The pages used are listed under Sources.

- Sometimes a scenario assumes something the documents do not confirm. The answer says so.
- Anything that could not be confirmed is marked "check the current docs".
- Bicep, Terraform, KQL, YAML, JSON or shell snippets marked "shape only" show the idea. They are not tested scripts.
- The security answers describe attacks only as much as you need to defend against them.
- Timings and volumes not in a scenario are illustrative. No prices are given.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail. It gives the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer (bar-raiser), with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you ask for a bigger SKU (size or tier) before you name the real limit.

## Key Vault, Managed HSM and secret rotation (Q901–Q909)

**Key Vault** stores secrets and keys. These cases show how reading, rotating, deleting and recovering them can go wrong.

### Q901. Key Vault 429s during a checkout on-sale

> **Scenario.** A global ticket site's 300 checkout pods read 12 secrets from Key Vault on every request, not at start-up. In a big ticket sale, the vault returns 429 errors, token signing fails and checkout errors reach 18%. What is the fix in the read path? How do you balance caching with fresh secrets?

> **The idea:** Key Vault limits how many reads it allows each second. Cache secrets in the app instead of reading them on every request.

#### Architectural answer

**1. Root cause / core challenge**

The team uses Key Vault as a database. Learn says clearly that its limits are not designed for that. For secret reads, the limit is **4,000 transactions per 10 seconds, per vault, per region**.

That is about 400 a second. There is also a cap for the whole subscription: five times the per-vault limit, across all transaction types.

Do the maths:

- Each checkout reads 12 secrets.
- The vault allows 400 reads a second.
- So the **whole fleet** can do only about **33 checkouts a second**, however many pods you add.

Signing failed because the signing key is in the same throttled (limited) vault. Each `sign` call also has its own smaller limit: 2,000 per 10 seconds for an RSA 2,048-bit HSM key. Rejected calls (429) do not count towards the limit. But 300 pods retrying at once keep the vault stuck at the limit.

**How to prove it:**

- Vault metrics: split `ServiceApiResult` by status code. It shows 429s going up with traffic.
- `AuditEvent` logs show the number of `SecretGet` calls is about checkout RPS (requests per second) × 12.

**2. Production architectural fix**

1. **Stop the damage.** Set the SDK retry to exponential back-off with jitter (wait longer each time, plus a random amount). Learn's sample uses a 2-second delay, 16-second maximum and 5 retries. Release a hotfix that reads the 12 secrets once at start-up and keeps them in memory.
2. **Cache in memory, refresh in the background.** Learn's advice is to cache secrets in memory and reuse them. Read again only when the cached copy stops working. Build a small secret cache:
   - Refresh each secret on a timer, for example every 5 minutes. Add random jitter so 300 pods do not refresh together.
   - Force a refresh when a service rejects the password (401, login failed). Do this at most once per interval.
   - If a refresh fails, keep using the last good value and raise an alert. Never fail a checkout because a refresh failed.
3. **On AKS, let the CSI driver check for changes.** The Secrets Store CSI driver puts secrets into pods as files.
   - With `--enable-secret-rotation`, it checks every 2 minutes by default. `--rotation-poll-interval` changes this.
   - It rewrites the mounted files. The app must watch those files.
   - Environment variables from a synced Kubernetes Secret do not change until the pod restarts.
   - Load grows with pods × secrets ÷ interval. At 300 × 12 ÷ 120 s, that is about 30 reads a second. This is far below the limit.
4. **Remove signing from the busy path.**
   - Checking a signature never needs the vault. Cache the public key, as Learn recommends.
   - A remote `sign` call for each checkout will not scale. You can give each pod a short-lived signing key, approved once by the Key Vault key. Or you can move signing to Managed HSM. Its dedicated pools have higher limits. Size it using its scaling advice.
5. **Remove secrets you do not need.** Learn suggests Microsoft Entra sign-in where the target supports it. Then database, storage and messaging passwords become managed-identity tokens (Azure gives the app its own identity). Learn also recommends one vault per app per region.
6. **Guardrail.** Alert on any 429 from the vault. Add a load test that fails if Key Vault calls grow with RPS.

```csharp
// shape only - check the current docs
builder.Configuration.AddAzureKeyVault(
    new Uri(vaultUri), new DefaultAzureCredential(),
    new AzureKeyVaultConfigurationOptions {
        ReloadInterval = TimeSpan.FromMinutes(5) });
// Consumers read IOptionsMonitor<T>, so a reload
// swaps values without a restart.
```

**Caching versus fresh values.** The cache TTL (time to live) is the longest time a pod can use an old value. That is safe only if the old value still works. So do not solve freshness with a short TTL.

Solve it with rotation where old and new passwords both work for a while (see [Q902](#sa-m19/h-q902-two-alternating-credentials-for-zero-downtime-rotation)). Then a 5-minute or even 1-hour cache does no harm.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Read only at start-up | Simplest. No calls while running. | A rotation needs a restart. |
| Timed refresh, plus refresh on login failure | New values within minutes. Low load. | You must own and test the cache code. |
| CSI driver mount | No SDK code. Load is predictable. | App must watch files. AKS only. |

#### Follow-up question and quick answer

> **Follow-up:** A secret leaks in the middle of the sale. Your caches keep it for 5 minutes. Is that acceptable?
>
> **Quick answer:** The cache is not the danger. The password at its source is. Disable or rotate it there first, so the leaked value stops working everywhere. Pods then get a login failure and fetch the new version within seconds. To go faster, use the `SecretNewVersionCreated` Event Grid event to tell caches to clear.

> 🔗 **Go deeper:** [Rotation: the two-minute poll](#k8s-secrets-config/h-rotation-the-two-minute-poll) · [Reloading apps when a secret rotates](#k8s-secrets-config/h-reloading-apps-when-a-secret-rotates) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod)

### Q902. Two alternating credentials for zero-downtime rotation

> **Scenario.** An insurer's Event Grid function changes a partner database password in place and writes it to Key Vault. Services cache the old value for an hour, so each change causes 40 minutes of login failures in 25 services. How do you redesign with two passwords used in turn, and what do you change first?

> **The idea:** Changing a password in place leaves apps holding the old one. With two credentials, one keeps working while you change the other.

#### Architectural answer

**1. Root cause / core challenge**

Changing the password in place leaves a gap. When the function changes the password, the old one stops working at the database at once. But each of the 25 services keeps using it until its one-hour cache expires.

Each cache was loaded at a different time. So each service fails for between zero and 60 minutes. A one-hour TTL predicts about 40 minutes of failures across the fleet. Connections that are already open keep working. Then every new connection fails.

A shorter TTL only makes the gap smaller. It never removes it. Learn's secrets advice gives the real fix. For rotation with no downtime, give the resource **two sets of credentials** (user name and password).

**How to prove it:**

- Compare the time the `SecretNewVersionCreated` event fired with the database's failed-login log. Split it by service.
- Each service's failures should stop at that service's next cache refresh.

**2. Production architectural fix**

Follow the pattern in Learn's two-credential tutorial. It switches between the two storage keys in each new version of one secret. It creates a new value for the spare key while the current key still works. So every client has "a full rotation cycle" to pick up the new value.

```mermaid
flowchart LR
  EG["Event Grid<br/>SecretNearExpiry"] --> FN["Rotation function"]
  FN -->|"1. read latest version<br/>CredentialId = userA"| KV["Key Vault"]
  FN -->|"2. reset password of userB only"| DB["Partner database"]
  FN -->|"3. new version<br/>CredentialId = userB"| KV
  APPS["25 services<br/>cache up to 1 hour"] -->|"still log in as userA"| DB
```

**What to change first, in order:**

1. **Fix the services that read the secret before you fix the rotator.** Every service must:
   - read the secret without a version number;
   - refresh on a timer;
   - force a refresh when a login fails (see [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale)).

   Store the user name and password together, as JSON or a connection string. Learn advises this, so each version always holds a matching pair.
2. **Create the second login with the partner.** `app_svc_a` and `app_svc_b` get the same rights through one database role. Never give rights to the login itself. Test each service with both logins before you go on.
3. **Seed the secret** with the credential that is live today. Add the tutorial's tags:
   - `CredentialId=app_svc_a`;
   - `ProviderAddress=<server>`;
   - `ValidityPeriodDays=60`;
   - an expiry 60 days from now.
4. **Change the unused login first.** The first automatic run resets `app_svc_b`, which nothing uses yet. It publishes it as the new version. Services move to B over the next hour, while A still works.
5. **Check before the next turn.** Before you ever reset A, look at the database login audit. It must show no sign-ins as A for longer than the longest cache TTL. Rotation is safe when the overlap (30 days) is much longer than the TTL (1 hour).

```csharp
// shape only - check the current docs
var cur = await kv.GetSecretAsync(name);           // latest version
var next = cur.Value.Properties.Tags["CredentialId"] == "app_svc_a"
         ? "app_svc_b" : "app_svc_a";
var pwd = Password.Generate(32);
await partnerDb.ResetPasswordAsync(next, pwd);       // inactive login only
var s = new KeyVaultSecret(name,
    JsonSerializer.Serialize(new { user = next, password = pwd }));
s.Properties.Tags["CredentialId"] = next;
s.Properties.Tags["ValidityPeriodDays"] = "60";
s.Properties.ExpiresOn = DateTimeOffset.UtcNow.AddDays(60);
await kv.SetSecretAsync(s);
```

**Timing.** Key Vault sends the near-expiry event **30 days before** a secret version expires. With 60 days of validity, the tutorial's function therefore runs every 30 days. Each login lives about 60 days and overlaps the other for 30.

Make the function idempotent (running it twice does no harm). Filter on the event's topic and subject. Learn advises you not to assume an event came from the vault you expect.

**Guardrails:**

- Alert on failures of the rotation function.
- Alert on logins using the login that should be unused.
- Check with the built-in policy "Secrets should have more than the specified number of days before expiration".

**3. Key trade-offs**

- **Two working credentials mean double the risk** during the overlap. Only one of them is given to services.
- **It depends on the partner.** If they cannot create a second login, plan a time window for rotation. Use the Event Grid event to tell caches to reload within seconds instead of an hour.
- **Emergency rotation is different.** If a credential leaks, reset it at once and accept a short time of failures. Switching between two logins protects normal rotation, not a security incident.
- **The best fix is no password.** If the partner database accepts Microsoft Entra or federated sign-in (trusting another system's login), you no longer need rotation.

#### Follow-up question and quick answer

> **Follow-up:** A service is fixed to one secret version in its config. What happens after two rotations?
>
> **Quick answer:** It keeps sending the password from that version. After the second rotation, that login has been reset, so its logins fail. Do not allow fixed secret versions for rotating credentials, and check this in code review and in CI. Alert on any sign-in using the login that should be unused.

> 🔗 **Go deeper:** [5. Near-expiry events to a rotation Function](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function) · [Q47. Design key and secret rotation across VaultPay](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes)

### Q903. Contributor self-grants vault access, then RBAC migration

> **Scenario.** In an access review at a retail bank, a security tester has only Contributor on a resource group. They grant themselves rights to read secrets in a vault still using access policies. Why is this possible? How do you move 400 vaults to Azure RBAC without breaking the apps that read them?

> **The idea:** In the access policy model, anyone who can edit the vault can give themselves access. **Azure RBAC** separates managing from reading.

#### Architectural answer

**1. Root cause / core challenge**

Azure has two ways to control vault access. In the access-policy model, the list of who can read data is a setting on the vault itself. Anyone who can change the vault can change that list.

Learn says it directly. Users with Contributor, Key Vault Contributor, or any role that includes `Microsoft.KeyVault/vaults/write` "can grant themselves data plane access by configuring a Key Vault access policy". (Data plane means the secrets and keys themselves.) The tester did nothing clever. The model allows it.

Azure RBAC (role-based access control) is the other model. Here, giving data access needs `Microsoft.Authorization/roleAssignments/write`. Owner and User Access Administrator have it. Contributor does not.

There is a second trap. Changing `enableRbacAuthorization` needs only `vaults/write`. So a Contributor could switch an RBAC vault **back** to access policies, then give themselves access. The portal also asks for role-assignment rights, but the API does not. Without a guardrail, the same people can undo your migration.

**How to prove it:**

- The Activity Log shows a `vaults/write` (access-policy change) by the tester's identity.
- Key Vault `AuditEvent` logs then show `SecretGet` and `SecretList` from the same object ID.
- Azure Resource Graph (a query tool over all resources) lists the vaults where `enableRbacAuthorization` is false or empty. All of these have the same weakness.

**2. Production architectural fix**

1. **Limit the risk now.**
   - Remove permanent Contributor rights from people on vault resource groups. Use PIM (Privileged Identity Management, temporary admin rights) instead.
   - Add an Activity Log alert on `Microsoft.KeyVault/vaults/write` and access-policy changes.
   - Assign the built-in policy **"Azure Key Vault should use RBAC permission model"** in Audit mode (report only) to see how big the problem is.
2. **List what is used, not just what is granted.** Get each vault's `accessPolicies` from Resource Graph. Then compare with 30 to 90 days of `AuditEvent` logs to see which identities really read what. Do not copy unused policies. So you get least privilege (only the rights needed) for free.
3. **Match each policy to a role.** Use Learn's mapping:
   - Secret Management → Key Vault Secrets Officer;
   - Key Management → Key Vault Crypto Officer;
   - SQL Server Connector → Key Vault Crypto Service Encryption User.

   The Azure Storage, Azure Backup and Azure Information BYOK templates need custom roles. Applications get **Key Vault Secrets User** on the vault. Where secrets are shared, give it on a single secret. People get group-based roles through PIM.
4. **Fix the IaC (infrastructure as code) before you touch any vault.** Every template must set `enableRbacAuthorization: true`, create the role assignments, and remove the `accessPolicies` resources. If not, the next `terraform apply` or Bicep deployment switches the vault back, because it sees drift.
5. **Migrate in groups of about 20 to 40 vaults, lowest risk first.**
   - Create the role assignments a day early. Learn warns that they take minutes to take effect.
   - Change the property and watch `AuditEvent` for `Forbidden` results for an hour.
   - To roll back, change the property back. Practise this on a test vault. Check the current docs for what happens to the stored policies.
   - Learn also links a community comparison tool, provided as-is. It checks that the new roles cover the old policies.
6. **Lock it.** After the last group, set the policy to **Deny** (block). Then nobody can create an access-policy vault or switch one back. Give app teams a custom role without `vaults/write` on vaults. Or protect vaults with deployment-stack deny settings.

```kusto
// shape only - check the current docs
resources
| where type == "microsoft.keyvault/vaults"
| where properties.enableRbacAuthorization != true
| mv-expand ap = properties.accessPolicies
| project vault = name, subscriptionId,
    objectId = tostring(ap.objectId),
    secrets = ap.permissions.secrets,
    keys = ap.permissions.keys
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Roles based on real use | Removes access nobody uses | Needs logs first. Rare jobs may be missed. |
| Roles on single secrets | Share a secret without sharing the vault | More role assignments to manage |
| Deny policy after migration | Stops going back and stops self-granting | Old tools that create access-policy vaults fail |
| Groups with rollback | Little is affected if something goes wrong | Weeks with both models in use |

#### Follow-up question and quick answer

> **Follow-up:** After migration, can an Owner still read any secret?
>
> **Quick answer:** Yes, by giving themselves a data role. RBAC reduces who can grant access, but it does not remove that power. Make Owner and User Access Administrator available only on request through PIM with approval, and alert on new role assignments on vaults. For the most important keys, consider a deny assignment or Managed HSM's own local RBAC.

> 🔗 **Go deeper:** [Q32. Key Vault: Azure RBAC or access policies?](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently) · [Template 2: role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment) · [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents)

### Q904. Key Vault API retirement and the RBAC default

> **Scenario.** A government body has 1,100 vaults in 300 subscriptions, created by portal, ARM templates, Terraform and old PowerShell scripts. Its plan says that Key Vault management API versions before 2026-02-01 retire on 27 February 2027, and that new vaults default to Azure RBAC. How do you find what will break, and in what order do you fix it?

> **The idea:** A retiring management API breaks the tools that manage vaults, not the vaults themselves. Find every tool that still calls old versions.

#### Architectural answer

**1. Root cause / core challenge**

One point in the plan is out of date. Learn first gave 27 February 2027 for all control-plane API versions before `2026-02-01`. (The control plane is where you manage the vault itself.) Microsoft then put the date for the **stable** versions off until further notice. Only the **preview** versions retire, in steps from **28 February 2027**.

So the pressure is lower, but the work is the same. When a version retires, vaults keep working, and only calls with that version fail. Learn now marks `2026-05-15` as the recommended stable version.

Two separate changes are hidden here:

1. **Retirement.** It breaks tools that **manage** vaults. These include templates, Terraform, runbooks, SDK-based tools and pipelines that create or update vaults, access policies, network rules or ARM child resources (`vaults/secrets`, `vaults/accessPolicies`). The **data plane is not affected**, so applications that read secrets keep working.
2. **The new RBAC default.** With `2026-02-01` or later, a **create** that does not set `enableRbacAuthorization` makes an RBAC vault. A template that still lists `accessPolicies` then creates a vault where those policies give no access. Its applications get 403 (forbidden). Updates do not change an existing vault's model. Vaults where the property is empty keep using access policies.

So changing the version in a hurry can itself cause an outage. Use the time you have now.

**How to find the callers.** The Activity Log does not record API versions. Key Vault `AuditEvent` logs do. But they only include requests made while a diagnostic setting (log export) was switched on.

There is no backfill, and they can be up to 90 minutes late. A quarterly disaster recovery script that has not run since you turned logging on is invisible. So the logs are evidence, not proof. You must also search the code.

**2. Production architectural fix**

Preview versions first, because they have a date. Then work in this order:

1. **This week, turn on logging everywhere.** Send logs from all 1,100 vaults to one workspace. Use the built-in Azure Policy that sets up diagnostic settings at scale. Run Learn's query every week:

```kusto
AzureDiagnostics
| where ResourceProvider =~ "MICROSOFT.KEYVAULT"
| where Category == "AuditEvent"
| where requestUri_s startswith "https://management.azure.com/"
| where strcmp(OperationVersion, "2026-02-01") < 0
| summarize Requests = count(), LastSeen = max(TimeGenerated),
    Operations = make_set(OperationName) by _ResourceId, OperationVersion
```

2. **Search the code.**
   - Search the repositories for `Microsoft.KeyVault/vaults@` and `apiVersion`. Each child resource has its own version. Changing the parent does not change the children.
   - For AzAPI, the version is inside the type string. For AzureRM, the provider version decides. Check its changelog to see which release calls a supported version.
   - Upgrade SDKs to `Azure.ResourceManager.KeyVault` 1.4.0 or later.
   - Upgrade every build agent and Automation account to Azure CLI 2.90.0 or later and Az PowerShell 16.3.0 or later. Runbooks still on the retired AzureRM PowerShell module must be rewritten.
3. **Fix the code that creates vaults before you change any version.** Set `enableRbacAuthorization` explicitly in every module that creates vaults. Use `true` for new vaults. Use `false` only for an access-policy vault you have not migrated yet, and record it as an exception. Then changing the version does not change behaviour.
4. **Next, change the version in shared modules and pipelines.** They touch the most vaults. Then handle the many smaller runbooks. Order them by `LastSeen` and by how important they are.
5. **Run the rare jobs on purpose.** Run disaster recovery, certificate renewal and break-glass (emergency access) scripts as dry runs against a test vault. Portal operations already use `2026-02-01`.
6. **Guardrails:**
   - A CI check fails any Key Vault API version below `2026-02-01`.
   - The policy **"Azure Key Vault should use RBAC permission model"** blocks new access-policy vaults.
   - Moving the remaining vaults is a separate project. See [Q903](#sa-m19/h-q903-contributor-self-grants-vault-access-then-rbac-migration).

```mermaid
flowchart TD
  C["Caller found in logs or code"] --> Q{"Creates vaults?"}
  Q -->|"yes"| E["Set enableRbacAuthorization<br/>explicitly, then bump"]
  Q -->|"no"| U{"Tool or SDK?"}
  U -->|"CLI or Az PowerShell"| T["Upgrade agent images"]
  U -->|"SDK or template"| B["Bump version<br/>incl. child resources"]
  U -->|"AzureRM runbook"| R["Rewrite on Az"]
  E --> V["What-if or dry run<br/>against a test vault"]
  T --> V
  B --> V
  R --> V
```

**3. Key trade-offs**

- **Setting the flag everywhere** makes the code longer. But you no longer depend on API defaults. Keep it even after every vault uses RBAC.
- **Logs versus code search.** Logs find what ran. A search finds what exists. You need both, and neither finds a script on a laptop. Announce the date and enforce it with the CI check.
- **Changing versions while moving to RBAC** is tempting. Keep them separate, so an access failure has only one possible cause.

#### Follow-up question and quick answer

> **Follow-up:** A vault managed by Terraform is replaced during the upgrade. What breaks?
>
> **Quick answer:** A replacement is a create. Unless the config sets the access model, the new vault may use RBAC, and the soft-deleted (deleted but recoverable) old vault still holds the name. Role assignments and Event Grid subscriptions also do not come back after a recover. Block any plan that replaces a vault, and require approval for every replacement.

> 🔗 **Go deeper:** [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide) · [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild)

### Q905. Per-PR vaults collide with purge protection

> **Scenario.** A software company's preview pipeline creates and deletes a Key Vault for every pull request. A new rule makes purge protection required, so every re-create fails with a name conflict and 600 deleted-but-kept vaults pile up. What is happening, and how do you redesign names, keeping time and environment life?

> **The idea:** A deleted vault keeps its name until its keeping time ends. Purge protection stops you freeing it early.

#### Architectural answer

**1. Root cause / core challenge**

Three documented behaviours work together:

1. **Names are global and stay reserved after delete.** A deleted vault is soft-deleted (kept so you can recover it). Learn says "you can't reuse the name of a key vault that was soft-deleted, until the retention period expires". Retention (how long it is kept) is 7 to 90 days, 90 by default. You set it at creation and cannot change it later.
2. **Purge protection removes the way out.** (Purge means delete for good.) Before the new rule, the pipeline could purge and reuse `kv-pr-1234`. With purge protection, Learn says it "cannot be disabled or overridden by anyone including Microsoft". The name stays locked until retention ends.
3. **The pipeline uses the same name each time and recreates the vault on every push.** So the second run of any pull request fails.

At the default 90 days, 600 soft-deleted vaults is about seven delete cycles a day. They purge themselves when retention ends. While deleted, they cost almost nothing (except HSM key versions used in the last 30 days). The real cost is name clashes, clutter and noisy audit logs.

**How to prove it:**

- `az keyvault list-deleted --resource-type vault` shows the pile and the planned purge dates.
- The name that the failing deployment reports is in that list.

**2. Production architectural fix**

1. **Unblock today.**
   - Make the name unique for each creation, for example `kvpr1234` plus a short hash of the run ID. It must follow the naming rule: 3 to 24 characters, letters, numbers and hyphens, starting with a letter, with no two hyphens in a row.
   - Or recover the soft-deleted vault when a pull request is reopened. Recovery does not bring back role assignments or Event Grid subscriptions, so the pipeline must create them again.
   - Terraform's `recover_soft_deleted_key_vaults` is true by default. Decide if you want that, because a recovered vault brings back old secrets.
2. **Fix the lifecycle.** Create the vault once when the pull request opens. Keep it until the pull request closes. Delete only on close, not on every push.
3. **Apply the policy only where it protects something.** Purge protection exists so that nobody can destroy keys that cannot be replaced, such as customer-managed keys or signing keys. Preview vaults only hold copies.
   - Assign the "Key vaults should have deletion protection enabled" policy with Deny at the production management groups.
   - Give the preview subscription a policy exemption. Set `exemptionCategory` to **Mitigated** (the goal is met, because nothing in it is irreplaceable). Add `expiresOn` and an approver in its metadata, and review it each quarter.
   - If a preview uses a customer-managed key, keep that key in one long-lived preview vault that does have purge protection.
4. **Better still, share one vault for the preview environment.**
   - One vault with purge protection holds the secrets for all PRs.
   - Each pull request's managed identity gets Key Vault Secrets User on **its own secrets only** (secret scope).
   - Secret names are also reserved while soft-deleted. So include the run suffix in them, or let secrets expire instead of deleting them.
   - One vault per region is well within the 4,000 operations per 10 seconds for preview traffic.
5. **Best of all, use no secrets in previews.** Use managed identities with Microsoft Entra sign-in to shared development databases and storage.
6. **If per-PR vaults stay and are exempt:**
   - create them with `softDeleteRetentionInDays: 7` and without purge protection;
   - have the cleanup job delete and then purge. Its identity needs `Microsoft.KeyVault/locations/deletedVaults/purge/action`, for example the Key Vault Purge Operator role.

```bicep
// shape only - check the current docs
param prNumber string
param runId string
var kvName = take('kvpr${prNumber}${uniqueString(runId)}', 24)

resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: kvName
  location: resourceGroup().location
  properties: {
    tenantId: tenant().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    softDeleteRetentionInDays: 7   // fixed at creation
    // omit enablePurgeProtection: preview is exempt
  }
}
```

7. **Guardrails:**
   - Unit-test the name generator against the naming rule.
   - Report soft-deleted vaults every night.
   - Raise a ticket before the exemption expires.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Unique name per creation | Unblocks at once | Names pile up for the retention period |
| Exempt previews, 7-day retention and purge | Clean lifecycle | An exception to a security policy, which you must review |
| One shared preview vault | One protected vault. Names stop changing. | RBAC on each secret. All PRs share one throttling limit. |
| No secrets in previews | Nothing to rotate or purge | Every dependency must support Entra sign-in |

#### Follow-up question and quick answer

> **Follow-up:** An attacker with pipeline rights deletes the production vault. What does purge protection give you, and what does it not give?
>
> **Quick answer:** It promises you can recover the vault and its keys for the whole retention period. So data encrypted with customer-managed keys stays readable. It does not restore role assignments or Event Grid subscriptions, and it does not prevent downtime. Add a CanNotDelete lock or deployment-stack deny settings, and alert on any vault delete.

> 🔗 **Go deeper:** [Template 3: Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard) · [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions)

### Q906. Recovered vault still breaks 30 apps

> **Scenario.** A clean-up script with an automation identity (Key Vault Contributor) deletes a media company's production vault. The team recovers it from soft delete in 10 minutes, but 30 apps keep failing for two hours. Explain what you check after recovery, and which controls stop a repeat.

> **The idea:** Recovering a vault doesn't restore everything connected to it. Role assignments and event subscriptions may need creating again.

#### Architectural answer

**1. Root cause / core challenge**

Soft delete brings back the vault and its contents. It does not bring back everything connected to it. Learn says clearly: when a vault is soft-deleted, connected services such as **Azure RBAC role assignments and Event Grid subscriptions are deleted**. Recovering the vault "does not restore these services. They must be recreated."

So the vault was back at minute 10 with every secret safe, but almost nobody could read it. The two hours went on three things:

- **Lost role assignments.** If the vault uses the RBAC model, every app's `Key Vault Secrets User` assignment on the vault was gone. Assignments on the resource group or subscription stayed. That is why some apps recovered and others did not. Access policies are part of the vault itself, so a vault on the old model behaves differently. Check which model it used.
- **Cached failures.** App Service caches Key Vault references and reads them again every 24 hours. If a reference cannot be resolved, the app gets the text `@Microsoft.KeyVault(...)` instead of the secret. An app restarted during the outage keeps that bad value until another restart or a refresh call. Pods whose CSI mounts failed stayed in `ContainerCreating` or crash-loop back-off.
- **Lost connections between services.** The Event Grid subscriptions for near-expiry rotation were gone. The private endpoint connection also needs a check. Learn's private-link guide says that for a Rejected, Failed or Disconnected connection, you create a new private endpoint.

The automation identity could delete the vault because Key Vault Contributor grants `Microsoft.KeyVault/*`. Its exclusions (NotActions) cover only purge and Managed HSM. So delete is allowed.

**How to prove it:**

- The Activity Log shows the `vaults/delete` call and who made it.
- The vault's diagnostic logs show 403s after recovery, by caller object ID.
- Compare those IDs with last week's export of role assignments.

```kusto
// shape only - check the current docs
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.KEYVAULT" and TimeGenerated > ago(4h)
| where httpStatusCode_d == 403
| summarize fails = count(), first = min(TimeGenerated)
    by identity_claim_oid_g, OperationName
| order by fails desc
```

**2. Production architectural fix**

**After recovery, in this order:**

1. **Create access again.** Run the IaC that owns the vault's role assignments again. If no IaC owns them, rebuild from the 403 list above and from role-assignment deletes in the Activity Log. Allow several minutes for RBAC to take effect.
2. **Restore the network path.** Check the state of the private endpoint connection. Confirm DNS gives the private IP. Check the firewall rules.
3. **Clear caches.** Call App Service's `config/configreferences/appsettings/refresh` endpoint, or restart each app. Do a rolling restart of pods stuck on CSI mounts. Check the portal's Key Vault reference status for each app.
4. **Reconnect the other services:** Event Grid subscriptions, diagnostic settings and alerts. Then check that rotation still runs.
5. **Run a quick test** of every consumer before you close the incident.

**Controls that stop it happening again:**

6. **A `CanNotDelete` lock** on every production vault. Key Vault Contributor has only `Microsoft.Authorization/*/read`, so it cannot remove locks. Removing a lock needs Owner or User Access Administrator, best through PIM.
7. **An Azure Policy `denyAction` on delete** for vaults tagged `environment=prod`. Set `cascadeBehaviors` to deny, so deleting the resource group is also blocked. It does not block deleting a subscription. Learn says denyAction does not apply to locks themselves, so the two layers support each other. Run it as `auditAction` (report only) first.
8. **Least privilege for cleanup.** The cleanup identity works only in non-production subscriptions. It deletes only resources with an `expires` tag, using a custom role with no production access.
9. **Purge protection on.** It does not stop a delete. But it means you can always undo a delete during the retention period.
10. **Vault configuration as code,** including role assignments, private endpoints and Event Grid subscriptions. Then the recovery steps become "recover, then deploy again". Export role assignments every night as a record.
11. **Alert** on any `Microsoft.KeyVault/vaults/delete` in the Activity Log.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Lock plus denyAction | Two separate barriers | Planned removal needs an emergency-access step |
| Role assignments on the vault | Least privilege | They are lost with the vault. IaC must own them. |
| Purge protection | A delete can always be undone | The name stays reserved for the retention period |

#### Follow-up question and quick answer

> **Follow-up:** Would role assignments on the resource group have avoided the outage?
>
> **Quick answer:** Yes for access, because they are stored outside the vault. But then every app could read every vault in that group. That breaks the advice of one vault per app per environment. Keep assignments on the vault and make IaC the main record, so restoring them is one pipeline run.

> 🔗 **Go deeper:** [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps) · [Template 3: Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard) · [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild)

### Q907. Key Vault Premium, Managed HSM or Cloud HSM

> **Scenario.** A payments company must keep card encryption keys in its own single-tenant FIPS 140-3 Level 3 hardware, and sign 8,000 operations a second at peak. Do you choose Key Vault Premium, Managed HSM (hardware key store) or Azure Cloud HSM? What does each cost in work, key control and disaster recovery?

> **The idea:** Separate the needs: who controls the keys, which security level, and how much speed. Each one can rule out an option.

#### Architectural answer

**1. Root cause / core challenge**

There are three separate needs here:

- tenancy and custody (who shares the hardware, and who controls the keys);
- FIPS level (a government security standard);
- throughput (operations per second).

Each one rules out a different option.

**Check the facts first.** Learn's comparison table (updated December 2026) gives these levels:

- **Key Vault Premium:** FIPS 140-3 Level 3, but only for keys created on HSM Platform 2. Keys on the older Platform 1 are FIPS 140-2 Level 2. It is also **multi-tenant** (shared with other customers), and Microsoft has admin control of the HSM. So it fails "single-tenant hardware it controls".
- **Managed HSM:** FIPS 140-3 Level 3, single-tenant, with a security domain that the customer controls.
- **Azure Cloud HSM:** FIPS 140-3 Level 3, single-tenant, with full admin control by the customer. It is GA (generally available) and replaces Dedicated HSM.

**Now the throughput maths, using RSA-2048 sign:**

- **Premium.** The limit is 2,000 HSM-key operations per 10 seconds per vault, which is 200 a second. The subscription limit is five times the per-vault limit, so about 1,000 a second per subscription. To reach 8,000 a second you would need about 40 vaults across 8 subscriptions. That is not a real design.
- **Managed HSM.** Learn's test result is about 900 signs a second per instance with one partition (a slice of the HSM). With all three, it is up to three times that.
  - With two partitions, plan for roughly 1,800 a second. So 8,000 needs **5 instances**.
  - With only one partition guaranteed, you need **9**.
  - The limit is 5 instances per subscription per region.
  - EC P-256 signs only about 330 a second, so the choice of curve matters.
- **Cloud HSM.** It is a cluster of three HSMs, and the client spreads the load. Learn publishes no throughput figure. So you must load-test before you commit.

**Card-data scope.** Ask this first: do the "card-encryption keys" include PIN processing or payment key management? If yes, only Azure Payment HSM (or the Payment HSM v2 preview) has PCI PIN certification.

**2. Production architectural fix**

1. **Reduce HSM calls before you buy hardware.** If the app encrypts card data, use envelope encryption. The HSM encrypts (wraps) data keys. The app does the AES encryption with a short-lived, cached data key. Learn's scaling advice recommends this two-level design. Call the HSM only when something really must be signed with a hardware key.
2. **For the 8,000 signs a second, choose Azure Cloud HSM** when the signers run on VMs or AKS. They must be able to use PKCS#11, JCE, OpenSSL or CNG (standard crypto interfaces). The keys never leave hardware the customer controls. The cluster spreads load across three HSMs. Size it by load test: start one cluster, measure, and add clusters per region if needed.
3. **Use Managed HSM for customer-managed keys in Azure platform services** (Storage, SQL TDE, disks). Cloud HSM does not work with Azure platform services. So most processors end up running both.
4. **Disaster recovery for each:**
   - **Cloud HSM:** back up to your own storage account through a managed identity. Then restore into a cluster that is not yet activated, in any region. Recovery across regions is **manual**, and the endpoint changes.
   - **Managed HSM:** replicate to one extended (second) region. Both regions are active. Traffic Manager handles DNS, and writes are copied within about 6 minutes. The cost is a second pool (Learn says billing doubles). You still need the security domain after a purge or total loss.
5. **Who holds control.** For Cloud HSM, you own the crypto-officer (CO) and crypto-user logins. The account locks after failed attempts. Your own process must require several people (quorum and dual control) for CO actions. For Managed HSM, you own the security-domain quorum (see Q908).

```text
Need            Premium      Managed HSM   Cloud HSM
Single tenant   no           yes           yes
HSM admin       Microsoft    customer      customer
FIPS 140-3 L3   Platform 2   yes           yes
PaaS CMK        yes          yes           no
PKCS#11 full    no           limited       yes
Cross-region DR automatic    replication   manual
RSA-2048 sign/s ~200/vault   ~900-2,700    load test
```

**3. Key trade-offs**

- **Premium:** the cheapest and easiest to run. But it fails both custody and throughput here.
- **Managed HSM:** a managed service with Entra RBAC. Sign throughput forces several instances, with keys copied across them.
- **Cloud HSM:** the best fit for custody and PKCS#11 signing. You run users, client SDKs, the client daemon (background program), backups and region failover yourself.
- **Payment HSM:** needed only for PIN-type work. It is the hardest to run.

#### Follow-up question and quick answer

> **Follow-up:** Why not run nine Managed HSM instances and share the signing key across them?
>
> **Quick answer:** Key material cannot move between HSMs with different security domains. You would have to copy one security domain and restore backups into every instance. That multiplies custody work, cost and the delay before new keys arrive. Envelope encryption plus one Cloud HSM cluster, sized by load test, is easier to prove to a PCI auditor.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm)

### Q908. Managed HSM security domain quorum lost

> **Scenario.** In a recovery drill, a bank restores its Managed HSM into a new region but cannot activate it. Two of three security domain key holders have left, and the key shares were on a retired laptop. How should this custody look, and how do you practise it without showing the keys?

> **The idea:** A Managed HSM can't be restored without its **security domain** and enough key holders. Practise custody before you need it.

#### Architectural answer

**1. Root cause / core challenge**

To restore a Managed HSM into a new instance, you need three things:

- the **security domain** file (the encrypted master data of the HSM);
- **at least a quorum** (the minimum number) of the RSA private keys that encrypt it;
- the latest **full backup**.

Learn is very direct. Without the security domain, "all keys are permanently and irrecoverably lost". Microsoft cannot recover it. The bank had the file and the backup, but only one of the private keys it needed.

The failure is in how the keys were looked after, not in the technology:

- Three keys is the minimum Learn allows.
- The key shares sat on one ordinary laptop. Learn does not allow them on a computer connected to the internet. Each share must be on a separate device, in a separate place.
- Nobody reviewed holders who left. Learn asks for a quorum review when a holder leaves, and at least every quarter.

**Two facts change what you do:**

1. **This is a drill, so the original HSM still runs.** A Managed HSM Administrator can download the security domain again with **new wrapping keys and a new quorum**. Learn says this "does not impact any existing keys in the HSM". Only the protecting keys change. So the bank can fix the problem today.
2. **The laptop is also a secrecy risk.** If you cannot prove it was wiped, treat those shares as exposed. Someone with a quorum of keys, a copy of the security domain and a backup could rebuild the HSM. Learn's fix for a compromised security domain is a new HSM.

**2. Production architectural fix**

**Immediately:**

1. **Download the security domain again from the live HSM** with five new wrapping keys and a quorum of 3. Create the keys on an air-gapped machine (never on a network) or an offline HSM, as Learn ranks them. Test the new set on a temporary HSM before you destroy the old copy.
2. **Assess the exposure.** If there is a certificate that the laptop was wiped, record it. If not, plan a move to a new Managed HSM with a new security domain. Re-wrap customer-managed keys and re-encrypt application data with new keys.

**How to look after the keys:**

3. **Use m-of-n with spare holders,** for example 3-of-5 (any 3 of 5 holders are enough). Learn recommends m ≥ 3, and the largest quorum is 10. No single person ever has physical access to a quorum.
4. **One share per device and per site.** Use encrypted USB tokens or smart cards. Keep them in safes in different cities, held by people who report to different managers: security, platform and risk.
5. **Keep a custody register** that records every hand-over. When HR reports a leaver, review it. The rule is "fewer than m + 1 holders available → create new keys now".
6. **Protect the admin path.** Use PIM for Managed HSM Administrator. Alert on `SecurityDomainBackup` and `SecurityDomainBackupStatusGet`, as Learn advises.
7. **Reduce how often you need it.** Multi-region replication covers a region outage without the security domain. A purge or total loss still needs it.

**Practise without exposing keys:**

8. Run a **quarterly ceremony** (a planned practice with the holders present):
   - Create an HSM in a separate drill subscription.
   - Run `init-recovery` to get its exchange key.
   - Holders then run `restore-blob` **offline**. Their private keys decrypt the domain on their own machine. The result is encrypted again for the exchange key. Learn says the private keys "never" leave that machine.
   - Upload with `--restore-blob`, restore the latest backup, and check a known key ID.
   - Leave purge protection off on the drill HSM. Learn says purge protection bills the whole retention period.

```shell
# shape only - check the current docs
az keyvault security-domain init-recovery --hsm-name drill-hsm \
  --sd-exchange-key drill-SDE.cer
# offline workstation, each holder inserts their token:
az keyvault security-domain restore-blob --sd-exchange-key drill-SDE.cer \
  --sd-file prod-SD.json --sd-wrapping-keys k1.key k3.key k5.key \
  --sd-file-restore-blob restore_blob.json
az keyvault security-domain upload --hsm-name drill-hsm \
  --sd-file restore_blob.json --restore-blob
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| 3-of-5 instead of 2-of-3 | Still works after two people leave | More holders to check and track |
| Offline HSM for the wrapping keys | Strongest protection | Hardware and ceremony effort |
| Live ceremony every quarter | Proves recovery works, not just the plan | Needs three senior people each quarter |
| Multi-region replication | Region failover without the security domain | You pay for a second pool. It does not protect against purge. |

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks for proof that the drill worked, without seeing any key. What do you give them?
>
> **Quick answer:** Give them the drill HSM's activation and restore records. Add a signed test where the restored key ID verifies a signature made by production. Add the custody register showing which three holders attended, and the purge record of the drill HSM. Nothing in that pack contains key material.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q909. CSI rotation reaches files but not processes

> **Scenario.** A telecom's AKS apps use the Secrets Store CSI driver with Key Vault rotation on. After a database password change, half the pods fail for six hours, though mounted files changed within minutes. Why did the apps keep the old value, and how do you make changes reach running code?

> **The idea:** Updating a mounted file doesn't update a value the app already read. The app must watch the file or restart.

#### Architectural answer

**1. Root cause / core challenge**

The CSI driver did its job. With `enableSecretRotation` on, it checks Key Vault (every 2 minutes by default). It updates the files in the pod and any synced Kubernetes Secret.

Learn says the rest is your job:

- An app that reads files "needs to watch for the file change".
- An app that uses an environment variable must be restarted. Learn suggests a tool such as Reloader.

**Why half the pods failed:**

- **Read once at start-up.** The app read the password into a connection string at start-up and never read it again. Pods that happened to restart after the rotation got the new value. The others kept the old one.
- **The connection pool hid the problem, then showed it.** A pool keeps open database connections for reuse. Connections already signed in keep working until they are replaced. Failures appeared only when pools opened new connections. So the outage was slow and partial.
- **Environment variables from a synced Secret.** These never change in a running process.
- **File watchers that miss the change.** Kubelet updates volumes by swapping a symlink (a file link) in one step. Some file watchers miss this, including .NET's default one. A `subPath` mount never sees an update at all. Check how your driver version writes files.
- **Password changed in place.** The database cancelled the old password at once, so there was no overlap time.

Six hours was just the time it took for enough pods to restart on their own.

**How to prove it:**

- `SecretProviderClassPodStatus` shows the new version mounted in each pod.
- Group the database's failed-login log by pod IP. It matches pods that started before the rotation.
- `kubectl exec` shows the file is new, but the app still uses the old value (check through a debug endpoint).

```mermaid
sequenceDiagram
  participant R as Rotation job
  participant KV as Key Vault
  participant CSI as CSI driver
  participant P as Pod process
  participant DB as Database
  R->>DB: set new password, old one invalid
  R->>KV: write new secret version
  CSI->>KV: poll every 2 minutes
  CSI->>P: rewrite mounted file
  Note over P: connection string built at start-up, file never re-read
  P->>DB: pool opens new connection with old password
  DB-->>P: login failed
```

**2. Production architectural fix**

1. **Reduce the harm:** run `kubectl rollout restart` on every deployment that uses the secret. Watch the failed-login rate drop to zero.
2. **Remove the password if you can.** Azure SQL and Azure Database for PostgreSQL accept Entra tokens. With workload identity and token sign-in, there is nothing to rotate. This is the lasting fix for databases hosted in Azure.
3. **If a password must stay, rotate with two logins.** Use two database logins and take turns. Create or reset the unused one, publish it, wait, and only then disable the old one. The overlap covers the delay while the new value spreads.
4. **Make the app reload.**
   - Read the mounted folder as configuration with reload turned on.
   - Set `DOTNET_USE_POLLING_FILE_WATCHER=true` because of the symlink swap.
   - On a change, build the connection string again and clear the pool.
   - Also, when a login fails, read the file again once before you fail.

```csharp
// shape only - check the current docs
builder.Configuration.AddKeyPerFile("/mnt/secrets", optional: false, reloadOnChange: true);
builder.Services.AddSingleton<DbConnectionFactory>();
// in DbConnectionFactory
monitor.OnChange(cfg => {
    _connString = Build(cfg["db-password"]);
    SqlConnection.ClearAllPools();   // new physical connections use the new password
});
```

5. **For apps you cannot change,** sync to a Kubernetes Secret and add the Reloader annotation to the deployment. Then each rotation becomes a rolling restart.
6. **Guardrails:**
   - The rotation pipeline disables the old password only after every `SecretProviderClassPodStatus` reports the new version. It also waits at least two check intervals and any Reloader rollout.
   - An admission policy (a cluster rule checked at deploy time) rejects `subPath` mounts of CSI volumes. It also rejects environment variables taken from database-password Secrets.
   - A monthly rotation runs in staging while test failures are injected (chaos traffic).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Entra token sign-in | Nothing to rotate | Work in the database and the app. Not every engine or tool supports it. |
| Two logins used in turn | Rotation with no outage | Two logins to set up and audit |
| Reload inside the app | No restarts | Code in every service. Clearing the pool causes short bursts of reconnects. |
| Reloader restarts | No code change | A rollout for each rotation. Less capacity for a short time. |

#### Follow-up question and quick answer

> **Follow-up:** Why not make the CSI check interval shorter, at 30 seconds?
>
> **Quick answer:** That gets files to the pod faster, but that was never the slow part. The processes ignored the file. A shorter interval also means many more Key Vault reads from every pod and node, which leads toward throttling. Fix reload and overlap, and keep the default.

> 🔗 **Go deeper:** [Reloading apps when a secret rotates](#k8s-secrets-config/h-reloading-apps-when-a-secret-rotates) · [Under the kubelet: the atomic symlink swap](#k8s-secrets-config/h-under-the-kubelet-the-atomic-symlink-swap) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

## Customer-managed keys and confidential computing (Q910–Q917)

A **customer-managed key** is an encryption key you control. These cases cover what depends on it and how to protect data while it's in use.

### Q910. One CMK takes down four services

> **Scenario.** A clinic scheduling software encrypts storage, Azure SQL TDE, Cosmos DB and Service Bus for all customers with one customer-managed key (CMK) in one vault. A key disabled by mistake in a drill takes all four down in turn within an hour. How do you redesign key levels and limit the damage?

> **The idea:** One key for everything means one mistake stops everything. Use separate keys so the damage stays small.

#### Architectural answer

**1. Root cause / core challenge**

A CMK is a customer-managed key, an encryption key that you control. Here one key was a single point of failure for every service and every tenant (customer). The services failed "one after another" because each one checks the key on its own schedule:

- **Service Bus Premium** checks its keys every 5 minutes. If it cannot reach any of its listed keys, every queue and topic stops working.
- **Storage** returns 403 on reads and writes of blobs and files once the key is disabled.
- **Azure SQL** refuses connections within up to 10 minutes. For a Key Vault 4XX error, such as a disabled key, the database moves to **Inaccessible after 30 minutes**. If access does not come back within those 30 minutes, it can no longer recover by itself. You must then check the original key again by hand. Learn warns you may lose settings such as failover groups, read scale and long-term retention policies.
- **Cosmos DB:** once the key is revoked (access removed), the only thing you can do is delete the account.

**The drill itself was wrong.** Rotation means creating a new key version. Disabling a version is revoking it. Learn's advice is:

1. Rotate.
2. Wait about 24 hours.
3. Check the vault's audit logs to confirm no service still uses the old version.
4. Only then disable it.

**How to prove it:**

- Key Vault audit logs show the `KeyUpdate` that disabled the key, and who made it.
- Then the failing `unwrapKey` calls from each service identity, with times, match the start of each service's outage.
- Resource Health shows the SQL database as Unavailable.

**2. Production architectural fix**

**Recover now:**

1. **Turn the key version back on.** It was disabled, not deleted. For SQL, act within 30 minutes so it recovers by itself within an hour. After that, use **Validate key** on the server. Then check failover groups, elastic pool membership and retention policies again.

**Redesign the key layout:**

```mermaid
flowchart TB
  subgraph prod["Production, per stamp"]
    KVS["Key Vault<br/>data stamp 1"]
    KVM["Key Vault<br/>messaging stamp 1"]
  end
  KVS --> K1["kek-sql-stamp1"]
  KVS --> K2["kek-storage-stamp1"]
  KVS --> K3["kek-cosmos-stamp1"]
  KVM --> K4["kek-sb-a and kek-sb-b"]
  K1 --> SQL["Azure SQL Database"]
  K2 --> ST["Storage Account"]
  K3 --> CDB["Azure Cosmos DB"]
  K4 --> SB["Service Bus"]
  T["Key-holding tenant"] --> DBK["database-level TDE key"]
  DBK --> SQL
```

2. **One key per service per stamp** (a stamp is one full copy of the platform). Put them in vaults split by stamp and service type. Disabling one key now affects only one service in one stamp. The data keys underneath are still managed by the service, and your key-encryption keys (KEKs, keys that encrypt other keys) protect them.
3. **Use the backup options each service gives.**
   - Service Bus accepts up to three keys and keeps working while at least one can be reached. List two keys, best in two vaults. Learn says all of them must use the same encryption identity.
   - SQL supports customer-managed keys per database. This allows a key per tenant for the tenants that pay for it.
   - Cosmos DB keys are per account (keys per container are not available). So a tenant that needs its own key needs its own account. That is a decision about stamps.
4. **Use key URIs without a version number, and rotate automatically:**
   - Storage checks for a new version every day.
   - SQL rotates the TDE (transparent data encryption) protector key within 24 hours when auto-rotation is on.
   - Cosmos DB supports auto-rotation as long as the previous version stays enabled.
5. **Separation of duties.** Disabling a key is a key-update action on the data plane. Only a crypto officer role can do it, given through PIM. Never give it to the drill pipeline in production.
6. **Guardrails:**
   - Alert on any key `KeyUpdate` that changes `enabled`, and on near-expiry events.
   - Run a "revoke game day" (a planned failure test) in a stamp that looks like production. Measure the timing for each service.
   - Keep a runbook (written steps) that includes the SQL 30-minute limit.

**3. Key trade-offs**

| Design | How much fails | Cost |
|---|---|---|
| One key everywhere | Every service, every tenant | Cheapest. One outage takes everything. |
| Key per service per stamp | One service, one stamp | More keys, role assignments and rotation records |
| Key per tenant | One tenant | SQL per database. Cosmos and Storage per account or scope. A lot of operations work. |
| Managed HSM for KEKs | Same. Stronger protection of keys. | Higher cost. You must look after the security domain. |

#### Follow-up question and quick answer

> **Follow-up:** A bank tenant wants to crypto-shred (destroy data by destroying its key) by revoking its key. How does that fit this design?
>
> **Quick answer:** Give that tenant its own stamp, or at least its own database and Cosmos DB account. Protect each with a key that the tenant controls. Then revoking affects only its data. Shared Service Bus and Storage need per-tenant encryption scopes, or envelope encryption in the app, before you can promise that.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm)

### Q911. Purged CMK vault without purge protection

> **Scenario.** An insurer's CMK vault was in a subscription that started as a test area, and an expiry clean-up purged it while purge protection was off. Three storage accounts and an Azure SQL database using that key are now unreadable. What, if anything, can be recovered, and what safety rules prevent it next time?

> **The idea:** If a key is purged, data locked with it can't be read. Deletion protection is what stands between a mistake and permanent loss.

#### Architectural answer

**1. Root cause / core challenge**

The data is safe. What is gone is the key that unlocks each service's data encryption key. Storage's account encryption key and SQL's database encryption key are both protected by it. Microsoft cannot help. Learn calls a purge "immediate and irrecoverable".

There is a contradiction to notice first. Both services **require** soft delete and purge protection on the vault. Azure SQL refuses to set the TDE protector without them.

Once purge protection is on, nobody can turn it off, not even Microsoft. But the purge worked. That proves protection was off at that moment.

So the key was connected through a path, or at a time, that skipped the check. Nothing checked it again later. That is an audit finding by itself.

The cleanup identity needed only `Microsoft.KeyVault/locations/deletedVaults/purge/action`. Broad roles such as Contributor include it.

**How to prove the state:**

- `az keyvault list-deleted` shows whether the vault is only soft-deleted. If it is, recover it and stop here.
- The Activity Log shows the purge and who made it. Storage returns 403 on reads and writes.
- Within about 10 minutes, the SQL database refuses connections and becomes *Inaccessible*. The only action allowed is deleting it. After 30 minutes without the key, it can no longer recover by itself.

**2. Production architectural fix**

**Recovery: look for any copy of the key that still exists.**

1. **Key backup files** from `az keyvault key backup`. They can be restored only into a vault in the **same subscription and Azure geography**. A purged name is free again. So create the vault again with the same name, with purge protection on. Restore the key, and give the Storage and SQL identities their crypto role again.
2. **The original HSM**, if the key was imported (BYOK, bring your own key).
3. **A copy restored into another vault.** Such a copy is fully separate from the original.

```shell
# shape only - check the current docs
az keyvault list-deleted --resource-type vault -o table
az keyvault create -n kv-claims-cmk -g rg-keys -l uksouth \
  --sku premium --enable-purge-protection true --retention-days 90
az keyvault key restore --vault-name kv-claims-cmk \
  --file cmk-claims.keybackup
```

4. **Bring the services back.**
   - **Storage:** it works again once the key can be reached.
   - **SQL:** run *Retry existing key*, then *Validate key*. This check needs the **original** key. A new version will not work. Then check failover groups, pool membership and retention policies again. Learn warns these can be lost.
5. **If no copy exists, the data protected by that key is gone.** So are the SQL point-in-time, geo and long-term retention backups. This is because each backup needs the key it was made with. What survives is anything kept outside that key:
   - long-term retention backups made **before** the switch to CMK;
   - vaulted blob backups, which Azure Backup copies into its own Backup vault storage (check how that vault is encrypted);
   - BACPAC (database export) files, and copies in a downstream lake or warehouse.

**Guardrails:**

6. **Policy at the top management group.** Assign *Key vaults should have deletion protection enabled* and *Azure Key Vault Managed HSM should have purge protection enabled* with **Deny**. Add a custom deny rule so CMK key URIs can point only at approved production vaults.
7. **Keep delete and purge separate.** No permanent identity gets the purge action. Use a custom role with it in `NotActions`. Give *Key Vault Purge Operator* only when needed, through PIM. Add a `CanNotDelete` lock, or deployment-stack deny settings, to CMK vaults.
8. **Make cleanup check what depends on the vault.** Before you delete a vault, ask Resource Graph for any resource whose encryption settings point to that vault's URI. Cleanup can delete but never purge.
9. **Keep a safe copy and set alerts.** Keep scheduled key backups, or Managed HSM full backups, in a separate subscription in the same geography. Alert on any `deletedVaults/purge` operation, and on a SQL database becoming *Inaccessible*.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Purge protection enforced by Deny | A deleted key cannot be destroyed | A vault name stays blocked for 7–90 days. Pipelines that recreate quickly must change. |
| Stored copy of key backups | Survives a purge | A key copy that cannot be revoked. It needs its own protection and logging. |
| No permanent purge rights | Protects against bad or buggy automation | A real purge needs a PIM request |

#### Follow-up question and quick answer

> **Follow-up:** Purge protection keeps keys safe for up to 90 days. So how do you crypto-shred on purpose?
>
> **Quick answer:** Disable the key first. This removes access at once, and you can undo it. Then delete it and let the retention period end, which gives a documented destruction date. Destroy stored backup copies under the same change record, because restored copies still work.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps)

### Q912. Tenant-held keys for 1,500 SaaS tenants

> **Scenario.** A B2B software company winning its first bank customers must offer keys each customer holds and can cancel to make their data unreadable. It has 1,500 customers in shared Cosmos DB and Azure SQL. Do you use per-customer CMK, encryption in the app (envelope), or separate copies for those customers? What does each cost?

> **The idea:** A customer-managed key protects whatever unit it's attached to. Per-customer keys may mean separate units or encryption inside the app.

#### Architectural answer

**1. Root cause / core challenge**

A CMK protects the **unit** it is attached to. The two data stores attach it at different levels:

- **Cosmos DB** keys work only for a whole account. Learn says keys per container are "being considered", nothing more. So a CMK per tenant means one account per tenant. But the default limit is 250 accounts per subscription, and it can be raised only to 1,000.
- **Azure SQL** supports a **CMK per database**. The key can even live in another tenant (organisation), using a federated client ID (trusting another system's identity). Those databases can share one elastic pool. But a tenant needs its own database, not just rows in a shared one.

"Crypto-shred" is also a bigger promise than CMK alone can keep:

- Cosmos DB does not encrypt partition key values with the CMK. It also does not encrypt account, database and container names. A `tenantId` partition key stays readable.
- Learn says continuous-backup and Synapse Link copies do not get the CMK layer.
- Every copy you make elsewhere (search indexes, logs, the data lake) is completely outside the key.

So prove revocation copy by copy. Keep a list, per tenant, of where data flows: each store, its encryption unit and its key.

**2. Production architectural fix**

**The three options and their costs:**

| | CMK per tenant for all 1,500 | Envelope encryption in the app | Separate stamps for tenants who hold keys |
|---|---|---|---|
| Cosmos DB | 1,500 accounts. This is over the quota. | A data key per tenant, protected by the tenant's key. Cosmos DB Always Encrypted supports only equality queries. | One account per bank, with a CMK for the account |
| Azure SQL | 1,500 databases, each with its own CMK | Columns in the style of Always Encrypted. You lose range queries, sorting and LIKE. | One database per bank in a pool, each with its own CMK |
| What revocation covers | Only the main store | Every copy that holds the encrypted text, including logs and indexes, if you enforce that | All of the stamp's services |
| Running cost | Thousands of resources and identities | Engineering work plus traffic to unlock keys | A fixed base cost per stamp |

**Recommend levels of service:**

1. **Standard tenants stay shared** on keys managed by the provider. Crypto-shredding is a paid level, not the default.
2. **Banks that hold their own keys get a stamp.**
   - Each stamp has its own Cosmos account, its own SQL database with its own CMK, and its own storage and Service Bus namespace.
   - The CMK sits in the **bank's** Key Vault or Managed HSM.
   - You reach it across organisations through a multi-tenant app and a federated credential.
   - The bank grants *Key Vault Crypto Service Encryption User*. Only the bank can disable the key.
   - Deploy every stamp from one template.
3. **Use envelope encryption only for data that leaves the stamp.** Encrypt the fields that go into shared search, analytics or support tools with a data key per bank. Protect that key with the bank's key. Cache unlocked keys for a short, stated TTL. Revoking the key then also blocks the shared copies within that TTL.
4. **Write what revocation means into the contract:**
   - disabling the key takes effect at once but can be undone;
   - destruction is complete only after the vault's 7–90-day purge-protection period;
   - backups expire after their own retention time (up to 35 days for Cosmos DB continuous backup).
5. **Practise with each bank.** Disable the key in staging and record what fails and when. SQL becomes inaccessible within 30 minutes. Cosmos DB allows only deleting the account once the key is revoked.

**Guardrails:** a policy that every stamp resource uses a CMK from its registered tenant vault. Also an alert on any `UnwrapKey` failure.

```mermaid
flowchart LR
  subgraph STAMP["Bank stamp"]
    C["Azure Cosmos DB<br/>account-level CMK"]
    S["Azure SQL Database<br/>database-level CMK"]
  end
  BANK["Bank tenant<br/>Key Vault, bank-owned key"] -->|"wrap and unwrap via<br/>federated identity"| STAMP
  STAMP -->|"envelope-encrypted fields only"| SHARED["Shared search and analytics"]
  POOL["1,500 pooled tenants<br/>provider-managed keys"] --> SHARED
```

**3. Key trade-offs**

- **Stamps** have a fixed minimum cost. Cosmos DB has a minimum RU/s (request units per second) per container. CMK adds about 5% RU to point reads, 6% to writes and 15% to queries. Set the price of this level to cover it.
- **Envelope encryption everywhere** covers the most. But the server can no longer query the encrypted fields, and a key cache sits in your most important path.
- **A CMK per tenant for everyone** fails on quota and operations work long before it fails on cost.

#### Follow-up question and quick answer

> **Follow-up:** A bank revokes its key in the middle of the month by mistake. What does your platform do?
>
> **Quick answer:** That bank's stamp stops serving (it fails closed). SQL becomes inaccessible within 30 minutes, and Cosmos DB refuses everything except deletion. The other tenants are not affected, because nothing is shared. A runbook tells the bank to turn the key back on within 30 minutes, so SQL recovers by itself. After that, you must check the key again by hand.

> 🔗 **Go deeper:** [Geode, deployment stamps and active-active](#dp-geode-stamps) · [Q223. Crypto-shredding erasure across projections and a lake](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake) · [Q782. Tiered Qdrant isolation for clinics and hospital groups](#sa-m16/h-q782-tiered-qdrant-isolation-for-clinics-and-hospital-groups)

### Q913. Key rotation that never reached the data services

> **Scenario.** A retail bank turns on automatic 90-day key rotation for its CMKs. Storage accounts and disk encryption sets fixed to one key version keep using the old one, and an audit flags over-age keys. Why did rotation never reach the data services, and how do you design version-free links and proof?

> **The idea:** Rotating a key only creates a new version. Each service must be set to pick it up, and you must check that it did.

#### Architectural answer

**1. Root cause / core challenge**

Key Vault rotation only **creates a new version**. Whether a service ever uses it depends on that service's own setting. Each service behaves differently:

| Service that uses the key | Stays on an old version when | Picks up new versions when | Delay |
|---|---|---|---|
| Storage | `keyversion` is set | `keyversion` is empty | Checked daily |
| Disk encryption set | `rotationToLatestKeyVersionEnabled` is false | The flag is true (`keyUrl` always has a version) | Within one hour |
| Azure SQL TDE | Auto-rotation is off. Off is the default. | Auto-rotation is on | Within 24 hours |
| Cosmos DB | The key URI includes a version | The key URI has no version | Old version unused after about 24 hours |
| Azure Disk Encryption | Always, because KEK URLs include a version | Never. It does not work with auto-rotation. | n/a |
| Confidential VM OS disk | Always | Offline rotation only | n/a |

The auditor is right too. Rotation encrypts the data encryption keys again (re-wraps them). It does not encrypt the data again. So what matters is the age of **the version each service really uses**, not the newest version in the vault.

**How to prove it:**

- Resource Graph lists storage accounts where `keyversion` is not empty, and disk encryption sets with the flag off.
- Key Vault audit logs for `UnwrapKey`, grouped by caller and key version, show which version each identity really uses.

**2. Production architectural fix**

1. **Remove fixed versions, one type of service at a time.**
   - **Storage:** set `keyversion` to an empty string.
   - **Disk encryption sets:** turn on `rotationToLatestKeyVersionEnabled`. VMs are not restarted.
   - **SQL:** turn on automatic rotation on the server, or for each database.
   - **Cosmos DB:** move to a key URI without a version.

```bicep
// shape only - check the current docs
resource sa 'Microsoft.Storage/storageAccounts@2026-09-01' = {
  // ...
  properties: { encryption: {
    keySource: 'Microsoft.Keyvault'
    identity: { userAssignedIdentity: uamiId }
    keyvaultproperties: { keyvaulturi: kvUri, keyname: 'cmk-data' }
  } }
}
resource des 'Microsoft.Compute/diskEncryptionSets@2026-03-02' = {
  // ...
  properties: {
    activeKey: { keyUrl: keyUriWithVersion, sourceVault: { id: kvId } }
    encryptionType: 'EncryptionAtRestWithCustomerKey'
    rotationToLatestKeyVersionEnabled: true
  }
}
```

2. **Never disable old versions on a timer.**
   - Storage and Cosmos DB need at least 24 hours of overlap.
   - SQL needs **every** key version that any kept backup was made with, including long-term retention backups.
   - A Cosmos DB periodic restore needs the version that was current at backup time.

   Retire a version only when the logs show no unwraps for it **and** no kept backup needs it.
3. **Make the rotation policy safe for slow services.**
   - Set `lifetimeActions` to rotate at `P90D` (every 90 days), plus a `Notify` trigger before expiry.
   - Set `expiryTime` well beyond 90 days plus the slowest service's delay. A service stuck on a version that **expires** stops working. SQL becomes inaccessible, and VMs using that disk key shut down.
   - Rotation cannot be more often than every 7 days.
4. **Keep a list of exceptions:**
   - VMs still on Azure Disk Encryption (ADE): move them to encryption at host before ADE retires on 15 September 2028;
   - confidential VM OS disks, which need offline rotation;
   - imported BYOK keys, which you rotate by hand when Event Grid sends `KeyNearExpiry`.
5. **Show proof, not plans.** Each month, export for each service its key URI, the version in use, that version's creation date and its age. Calculate these from Resource Graph and the audit logs.
6. **Guardrails:**
   - Assign *Keys should have a rotation policy ensuring that their rotation is scheduled within the specified number of days after creation*. It only supports Audit. So add custom Deny policies for a storage `keyversion` that is not empty, and for disk encryption sets with the flag off.
   - Alert when any service's real key age goes over 100 days.

**3. Key trade-offs**

- **No fixed versions anywhere** needs no manual work. But a bad new version reaches every service within a day. So practise rotation in staging.
- **Expiry dates** please the auditor, but turn a slow service into an outage. Set them generously and alert early.
- **Keeping old versions** for backup restores means "rotated" never means "destroyed". Explain that to the auditor at the start.

#### Follow-up question and quick answer

> **Follow-up:** The auditor says a 90-day rotation should mean no data is protected by a key older than 90 days. Is that true?
>
> **Quick answer:** No. Rotation encrypts the data encryption keys again, not the data, and backups keep their original key. If the rule really is about the data, you need a new data encryption key. That means encrypting the data again through a migration or copy. Show the auditor the report of real key age, and agree whether the rule applies to the key-encryption key or to the data.

> 🔗 **Go deeper:** [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild) · [Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take)

### Q914. Private CMK vault strands VM disks at reboot

> **Scenario.** A security team turns off public network access on the vault with CMKs for a manufacturer's 400 VM disks. After weekend patch restarts, dozens of VMs fail to start. Which service-to-vault access path broke, and how do you lock a CMK vault without stranding what it encrypts?

> **The idea:** The platform service, not your VM, reads the disk key. Closing the vault's network must still leave that path open.

#### Architectural answer

**1. Root cause / core challenge**

A VM never talks to the CMK vault. **Azure Disk Storage** does. It uses the disk encryption set's managed identity to lock and unlock (wrap and unwrap) each disk's data encryption key.

That call comes from the Azure platform. It never uses your private endpoint. It uses the **trusted-services bypass** (a firewall exception for some Microsoft services).

Azure Disk Storage is on that list when it is set up with a disk encryption set.

One detail matters. Current Learn says `publicNetworkAccess: Disabled` **does not** turn off the bypass. So the change did more than the ticket said. The likely causes are:

- the hardening template also set `networkAcls.bypass` to `None`;
- the vault was added to a Network Security Perimeter (a shared network boundary) in enforced mode ("Secure by perimeter"), which overrides the bypass;
- some VMs use **Azure Disk Encryption**, whose vault needs both `enabledForDiskEncryption` and the trusted-services exception.

Why only "dozens" after the restarts? Starting a VM needs a new unwrap. Learn documents that a disabled key stops disk reads and writes about an hour later. It does not document the timing for a network block. Here the failures appeared when the patch restarts forced new unwraps.

**How to prove it:**

- From the moment of the change, Key Vault audit logs show `UnwrapKey` returning 403 for the disk encryption set's identity.
- The Activity Log shows the `vaults/write` that changed `networkAcls`, or the perimeter link. It also shows a key-access error on each failed VM start.

```mermaid
flowchart LR
  VM["VM start"] --> DISK["Azure Disk Storage"]
  DISK -->|"DES managed identity<br/>trusted-services bypass"| KV["Key Vault<br/>CMK"]
  OPS["Admins and pipelines"] -->|"Private Endpoint"| KV
  NSP["Perimeter enforced or<br/>bypass set to None"] -.->|"blocks"| KV
```

**2. Production architectural fix**

1. **Reduce the harm.** Set the bypass back to `AzureServices`, or put the perimeter link into Transition mode. Leave public access disabled. Then start the failed VMs and check the rest of the 400 for any that stopped.
2. **Control access by identity, not only by network.** A trusted service still needs Entra sign-in and RBAC. Give only *Key Vault Crypto Service Encryption User*, on the **key** only, to each disk encryption set's identity. Nothing else gets access to the keys.

```bicep
// shape only - check the current docs
properties: {
  enableRbacAuthorization: true
  enablePurgeProtection: true
  publicNetworkAccess: 'Disabled'
  networkAcls: { defaultAction: 'Deny', bypass: 'AzureServices' }
}
```

3. **Use separate vaults.** Keep CMK vaults apart from vaults for application secrets. Then a network change for app teams cannot affect encryption. Remember other users of keys. Cosmos DB cannot use a vault that is reachable **only** through private endpoints. SQL TDE also needs the bypass unless it uses private endpoints.
4. **If you use a Network Security Perimeter,** run it in Transition mode first. Read its access logs for blocked trusted-service calls. Enforce only when every service has a tested rule or an exception.
5. **Test every network change on the vault.** After any change, the pipeline stops and starts one canary (test) VM for each disk encryption set. It checks that its disks attach before the change moves to the next ring (group). Roll out ring by ring, never to all 400 disks at once.
6. **Guardrails:**
   - Assign *Azure Key Vault should disable public network access* (Deny). Pair it with a custom Deny for a vault tagged `purpose=cmk` whose bypass is not `AzureServices`.
   - Raise a severity 1 (most urgent) alert on any 403 for an encryption identity.
7. **Retire Azure Disk Encryption.** It retires on 15 September 2028. After that, ADE disks fail to unlock on restart. Move to encryption at host with disk encryption sets. That needs new disks, because Learn supports no in-place conversion.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public access disabled, plus trusted bypass | No internet path. The platform still works. | Any listed trusted service can reach the vault, so RBAC must be strict |
| Perimeter enforced | One boundary across services, with logs | Overrides the bypass. Needs clear rules and a careful migration. |
| Separate CMK vaults | A change affects less | More vaults to manage |
| Canary stop and start | Finds failures before the weekend | Network changes are slower |

#### Follow-up question and quick answer

> **Follow-up:** The security team says a trusted-services exception is a hole. How do you answer?
>
> **Quick answer:** It is a narrow path that requires sign-in. Only listed Microsoft services can use it, and only with an identity that you gave a crypto role on one key. Every call is logged. Removing it breaks encryption of stored data. Show the audit-log query that proves only the disk encryption set identities ever unwrap.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q121. P2S contractors cannot resolve a private Key Vault](#sa-m03/h-q121-p2s-contractors-cannot-resolve-a-private-key-vault)

### Q915. Five-insurer fraud model with attested key release

> **Scenario.** Five insurers want to combine claims data to train a shared fraud model, with no member or cloud operator seeing another's rows. Do you use confidential VMs, confidential containers on AKS, or a clean room with keys released only after attestation? How do you prove it to each regulator?

> **The idea:** Decide who you're protecting against first. The strongest guarantee comes from which code may receive the keys.

#### Architectural answer

**1. Root cause / core challenge**

There are three possible attackers, not one:

- the cloud operator;
- whoever **runs** the servers, which may be one of the members;
- the other members.

Memory encryption only stops the first. The real guarantee comes from **which code is allowed to receive the keys**. Check each option, and its release status, against that:

- **Confidential VMs** (using AMD SEV-SNP or Intel TDX) keep the guest VM hidden from the host and hypervisor. But anyone with admin rights **inside** the guest still sees everything. The standard secure key release check (claim), `x-ms-compliance-status: azure-compliant-cvm`, proves the platform, not your training code.
- **Confidential containers on AKS** are in practice not available, and the status is unclear. Learn pages still describe a preview. But Microsoft's retirement notice (AZ502044, October 2025) closed the preview. Existing `KataCcIsolation` node pools were supported only until 2 March 2026.
- **Azure Confidential Clean Rooms**, the managed service for analysis by several parties, is in **limited preview**. Learn says not to use it for personal or regulated data. It covers Spark SQL. For ML training you must send a request form.

So the production choice in December 2026 is a clean room **that you build yourself**:

- **Confidential containers on Azure Container Instances** (Linux; Windows is in preview). Their confidential computing enforcement (CCE) policy fixes the exact container images and settings. The hash (fingerprint) of the policy appears in the attestation (a signed proof of what is running) as `x-ms-sevsnpvm-hostdata`.
- **Secure key release** from each member's own Key Vault Premium or Managed HSM, given only to that hash.

**2. Production architectural fix**

1. **Each member encrypts its own data.** It holds an exportable, HSM-backed key in its **own** tenant. It uses that key to encrypt its claims data into storage. The key's release policy requires all three of:
   - `x-ms-attestation-type` = `sevsnpvm`;
   - `x-ms-compliance-status` = `azure-compliant-uvm`;
   - `x-ms-sevsnpvm-hostdata` = the hash of the agreed CCE policy.
2. **The training job runs as a confidential container group.** It has helper containers (sidecars) for secure key release and the encrypted file system. It asks Azure Attestation for a token. Each member's vault releases a key only for a matching token.
   - Turn off `exec` (running commands inside) and log streaming in the policy. Any debug path changes the hash.
   - Allow outgoing traffic only to the output store.
3. **Every member must agree, with no extra work.** A code change gives a new hash. So the job cannot read a member's data until that member updates its own release policy. Each insurer has a veto that it controls itself.
4. **Protect the output, not only the input.**
   - The model is saved encrypted, under a key whose release policy needs the same attestation.
   - Only summary numbers leave the secure area (enclave).
   - Before release, test for membership inference (finding whether a person was in the training data), because a model can memorise rows.
5. **Know the limits.**
   - Key Vault allows 10 HSM-key `CREATE` and `RELEASE` calls combined per 10 seconds. So release one data key per member per job, not per batch. Use Managed HSM if you need more.
   - If training needs GPUs, use confidential H100 VMs instead. Use a measured image with no admin access, and fix the release policy to its measurements. The proof of which code runs is weaker.

```mermaid
flowchart LR
  M1["Insurer A<br/>Managed HSM"] -->|"key if policy hash matches"| ACI
  M2["Insurers B to E<br/>own key vaults"] -->|"key if policy hash matches"| ACI
  ATT["Azure Attestation"] -->|"token with hostdata"| ACI
  ACI["Azure Container Instances<br/>confidential group"] --> OUT["Encrypted model<br/>and aggregate metrics"]
```

**Proving it to each regulator:**

- the open-source training code, the image digests (fingerprints) and proof of how they were built (artifact attestations);
- the CCE policy. Each member creates it again on its own with the `confcom` CLI extension, and gets the same hash.
- each member's release policy, exported as JSON;
- the member's own vault logs of every key release, with the attestation tokens kept;
- a data protection impact assessment (privacy risk review) and a contract that say no party holds keys outside this path.

The evidence sits in each member's own tenant. So no regulator has to trust the other four.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| ACI confidential containers with key release | The exact code is fixed. Each member has a veto. | Every code change needs five policy updates. Mainly for CPU work. |
| Confidential VMs with key release | GPUs, and easy to move existing work | Guest admins and a platform-only check weaken the promise that no member sees the data |
| Managed Confidential Clean Rooms | Governance and audit built in | Limited preview. Not for regulated data yet. |

#### Follow-up question and quick answer

> **Follow-up:** A member's data scientist wants to debug a failed training run. What do you allow?
>
> **Quick answer:** Debug with made-up data in a copy of the pipeline that is not confidential. Turning on `exec` or logs in production changes the policy hash, so no member's key would be released anyway. Error output from production stays in summary form, and all five members review it before it leaves.

> 🔗 **Go deeper:** [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q916. Secure key release breaks after a guest image patch

> **Scenario.** A bank's confidential VM batch releases its data key from Managed HSM only after Microsoft Azure Attestation checks the VM. After a normal OS patch, key release fails and the batch misses its deadline. How do you write a rule that is strict but not fragile, and test before patching?

> **The idea:** Releasing a key only to an exact system state breaks on every patch. Check the stable facts, and test new images first.

#### Architectural answer

**1. Root cause / core challenge**

The release policy demands an exact match between the key and one specific boot. The batch job proves what it is (attests) and gets a Microsoft Azure Attestation (MAA) token. Then it calls `release` on an **exportable** key.

Managed HSM checks the token against the key's release policy. It returns the key only if every claim (fact in the token) matches.

There are two kinds of claim:

- **Platform claims almost never change.** These include `x-ms-isolation-tee.x-ms-attestation-type` = `sevsnpvm`, `x-ms-isolation-tee.x-ms-compliance-status` = `azure-compliant-cvm`, and `secureboot`.
- **Image claims change whenever the boot chain changes.** The vTPM (virtual security chip) records the boot chain into PCRs (measurement registers). Learn's examples fix `x-ms-azurevm-attested-pcr-values.pcr4` (boot loader and kernel) and `pcr7` (Secure Boot state). A guest patch that updates the kernel or shim changes `pcr4`. A policy that fixes `x-ms-azurevm-vmid` also breaks when the patch rebuilds the VM.

The check worked as designed. It cannot tell an approved change from a harmful one.

**How to prove it:**

- Decode the MAA token from the failing VM.
- Compare its claims with the decoded release policy on the key.
- Check the HSM's diagnostic log for the failed release. Usually one PCR does not match.

**2. Production architectural fix**

**Tonight:**

1. **Roll back, do not loosen.** Deploy the batch again from the previous Azure Compute Gallery image version, which still matches the policy. If you drop the PCR conditions under deadline pressure, a missed deadline becomes a security finding.

**The lasting fix: a policy with two layers and two images.**

2. **Platform layer, always required:** your own MAA authority, attestation type, compliance status and Secure Boot.
3. **Image layer, current (N) and next (N+1) side by side.** A release policy is an `anyOf` list of authority blocks (any one can match). Keep one `allOf` block (all must match) for the current image's PCRs. Add one for the approved next image. Remove the old one after a test period (soak). Learn documents the same "before, during, after" pattern for changing SGX `mrsigner` values.

```json
{ "version": "1.0.0",
  "anyOf": [
    { "authority": "https://bankmaa.uks.attest.azure.net",
      "allOf": [
        { "claim": "x-ms-isolation-tee.x-ms-compliance-status", "equals": "azure-compliant-cvm" },
        { "claim": "secureboot", "equals": true },
        { "claim": "x-ms-azurevm-attested-pcr-values.pcr4", "equals": "IMAGE_N_PCR4" } ] },
    { "authority": "https://bankmaa.uks.attest.azure.net",
      "allOf": [
        { "claim": "x-ms-isolation-tee.x-ms-compliance-status", "equals": "azure-compliant-cvm" },
        { "claim": "secureboot", "equals": true },
        { "claim": "x-ms-azurevm-attested-pcr-values.pcr4", "equals": "IMAGE_N1_PCR4" } ] } ] }
```

*Shape only. Check the current docs and test it. One Learn page says `anyOf` and `allOf` cannot yet be nested or combined, but the grammar page shows nesting. The grammar also lists range operators, but its text says only `equals` is supported.*

4. **Do not set `immutable` on this key's policy.** The REST API says an immutable policy "cannot be changed under any circumstances". If the law demands it, plan a new key for each image series and encrypt the data keys again with it.
5. **Make the policy part of the image pipeline** (below). A test confidential VM (CVM) in staging boots image N+1 and attests. Its claims then open a pull request against the policy file.
6. **Test before patching, in three gates:**
   - An offline checker in CI tests the policy against the N and N+1 tokens. It also tests a token that must fail, such as one with Secure Boot off.
   - A staging HSM key with the same policy must release to the N+1 VM and refuse a changed image. Learn's guide calls this "verify the negative case".
   - In production, before every batch window, a canary (test) job attests, releases the key into memory, then throws it away.
7. **Separation of duties.** In Managed HSM local RBAC, the batch identity has **Managed HSM Crypto Service Release User**. Only the policy pipeline, with two approvers, can update keys. Be careful: **Managed HSM Crypto User** includes both `keys/write` and `keys/release`.
8. **Change calendar.** No patching during the settlement window. Keep image N ready to deploy until N+1 passes a full batch.

```mermaid
flowchart LR
  IMG["Image pipeline builds<br/>patched image N+1"] --> STG["Staging CVM boots<br/>and attests"]
  STG --> MAA["Microsoft Azure Attestation"]
  MAA --> CLM["Claims captured<br/>PCR set for N+1"]
  CLM --> PR["Pull request adds N+1<br/>and keeps N"]
  PR --> GATE["Offline evaluator plus<br/>staging release test"]
  GATE --> HSM["Managed HSM key<br/>release policy updated"]
  HSM --> ROLL["Canary release check,<br/>then production patch"]
  ROLL --> PRUNE["Remove N after soak"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Platform claims only | Patching never breaks it | Any compliant CVM covered by the authority gets the key, even with a changed image |
| Exact PCR match, one image | Strongest link to the image | Every patch is an outage unless the pipeline is perfect |
| Allow list with N and N+1 | Strict, and you can still patch | A policy change for every image. Needs a disciplined pipeline and two approvers. |
| Immutable policy | Auditors like it | Every image change needs a new key and re-encryption of data keys |

#### Follow-up question and quick answer

> **Follow-up:** Azure updates the confidential VM's paravisor (HCL) firmware (the low layer below your guest), not your image. Does that also break release?
>
> **Quick answer:** It can, if you fix HCL or launch-measurement claims such as `x-ms-sevsnpvm-launchmeasurement`, which Microsoft controls. Require `azure-compliant-cvm` for the platform, and fix only the measurements of what you build yourself. The daily canary release check finds platform changes before the batch does.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods)

### Q917. Confidential Spark against the real threat model

> **Scenario.** A tax authority's analytics team wants confidential computing for a 600 virtual CPU Spark job on citizen records. The trial runs 15% slower, and the GPU step has no confidential option in its region. Is this the right control, or do CMK, Private Link and just-in-time access meet the real threats?

> **The idea:** Name the attacker before choosing a control. Encrypting memory doesn't stop someone who's allowed to read the data.

#### Architectural answer

**1. Root cause / core challenge**

The team chose a security control before they named the attacker. Each control answers a different question:

| Threat | Control that stops it |
|---|---|
| Attacker on the internet reaching data endpoints | Private Link, no public network access, control of outgoing traffic |
| The tax authority's own admins and analysts | PIM and just-in-time access, detailed data permissions, logging |
| Stolen disks, backups or storage keys | Encryption at rest (stored data). CMK adds revocation and crypto-shredding. |
| Microsoft support engineers | Customer Lockbox, which needs your approval for data access on supported services |
| Host or hypervisor reading memory during processing | **Only** confidential computing |

Learn says confidential computing protects data **in use**, including from the cloud operator. It does this with a hardware root of trust (the chip itself proves what runs). It does nothing against an analyst with proper access, a leaky notebook or a public endpoint.

Customer Lockbox has documented exceptions, such as emergency "break glass" events and data seen by accident during troubleshooting. That gap is the real reason for confidential computing.

Also test the 15% before it decides anything. `DCasv5` sizes have **no local temporary disk**. They list **Accelerated Networking as not supported**.

Spark shuffle (moving data between nodes) spills to remote disks and sends a lot of data over the network. So part of the slowdown may come from the VM size, not from memory encryption.

**How to prove it:**

- Run the pilot again on matching non-confidential sizes with the same disk layout.
- Compare Spark stage metrics: shuffle read and write time, spill, and GC (memory clean-up) time.

**2. Production architectural fix**

1. **Write the threat model first** (a list of who can attack what). Use STRIDE (a standard list of six threat types) for each data flow. Write down what the regulator or law really requires. "The cloud operator must not be able to read data while it is processed" requires confidential computing. "Citizen data must be protected" does not.
2. **Build the base that every option needs:**
   - Private Link for Storage, the Spark workspace and Key Vault, with public access disabled;
   - CMK in Managed HSM for storage and disks;
   - PIM with approval for every admin role, and no permanent access to production data;
   - column and row permissions in the data catalogue;
   - diagnostic logs to a workspace where logs cannot be changed;
   - Customer Lockbox turned on, checked against its list of supported services.
3. **If you must protect data in use from the operator, do it where people can be identified.**
   - In November 2023, Microsoft announced that AMD confidential VMs (`DCasv5`, `ECasv5`) are generally available (GA) for Azure Databricks cluster nodes. This is only in some regions. Check yours.
   - Put the steps that join and change **direct identifiers** (names, tax numbers) on confidential nodes.
   - Use confidential OS disk encryption with Secure Key Release, so data keys go only to proven (attested) nodes (Q916).
4. **Solve the GPU stage in the design, not as an exception.** The only confidential GPU family is `NCCadsH100v5`. The GPU options page does not list its regions, so check availability yourself. The options are:
   - **Pseudonymise before the GPU** (replace identities with codes). A confidential stage swaps identifiers for keyed tokens. So the GPU stage only sees coded data. The token key never leaves the HSM.
   - **Move the stage** to a region with `NCCadsH100v5`, if data residency rules (where data may be kept) allow it. For a tax authority, they usually do not.
   - **Run it on CPU** on confidential nodes, if the model allows.
   - **Accept a written remaining risk**, signed by the data owner.
5. **Be honest about the extra size needed.** Example only:
   - The job takes 4 hours on 600 vCPU.
   - A 15% slowdown makes it about 4.6 hours.
   - To stay at 4 hours, you need about 690 vCPU, if scaling is almost linear.

   Then check your quota for the confidential VM families.
6. **Proof for the auditor:** attestation tokens logged at each cluster start, the Secure Key Release policy in source control, PIM approval history and Lockbox request logs.

**3. Key trade-offs**

- **Confidential computing everywhere:** the strongest case for the regulator. But it costs more, limits size and region choice, and does not solve the GPU stage.
- **Base controls only (CMK, Private Link, just-in-time access):** cheaper and faster. It covers insiders and outsiders, but not operator access to memory. This is acceptable only if the threat model says so in writing.
- **Mix with pseudonymisation:** confidential computing where identities are, normal servers elsewhere. It adds a token service and key care, but it is usually the right answer.
- **Moving region:** solves the GPU problem, but residency rules often block it.

#### Follow-up question and quick answer

> **Follow-up:** Pseudonymised data is still personal data. So is the GPU stage still in scope?
>
> **Quick answer:** Yes. Under data-protection law it is still personal data, so the base controls still apply. What changes is the attack. Someone who reads memory on the GPU host gets tokens, not identities, unless they also break the token key in the HSM. Write this reasoning into the threat model and have the data protection officer sign it.

> 🔗 **Go deeper:** [Step 3: STRIDE per element](#sec-threat-modeling/h-step-3-stride-per-element) · [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods)

## WAF tuning and DDoS Protection (Q918–Q925)

A **web application firewall** checks requests for attacks, and **DDoS protection** handles floods. These cases cover tuning both.

### Q918. DRS 2.2 blocks apostrophes in bet JSON

> **Scenario.** A betting company moves its Front Door WAF to DRS 2.2. SQL injection rules now block 6% of bet requests, matching team names with apostrophes in a JSON field. Explain your choice between exclusions, per-rule overrides and custom rules, and how you avoid opening a real attack path.

> **The idea:** A firewall rule can't tell an attack from a similar-looking real value. Exclude as narrowly as you can.

#### Architectural answer

**1. Root cause / core challenge**

A WAF (web application firewall) checks web requests for attacks. From DRS 2.0 (Default Rule Set) onwards, the Front Door WAF reads and checks **JSON request bodies**. So the SQL injection (SQLi) rules now see a free-text field such as `selection.teamName`.

DRS 2.x uses anomaly scoring (points added up) with a limit of 5. A **Critical** rule adds 5. So one critical match blocks the request by itself.

At PL1 (paranoia level 1, the least strict), DRS 2.2's SQLi group includes critical rules such as 942100, which uses libinjection. To these rules, a quote mark in a name can look like the start of an injection.

There is also a design problem underneath. A bet API should send selection IDs, not display names. The 6% are bets on matches whose team names include an apostrophe.

**How to prove it.** Group the blocked bet requests by rule and by the field that matched:

```kusto
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog"
| where TimeGenerated > ago(1d) and requestUri_s has "/api/bets"
| where ruleName_s has "SQLI"
| summarize hits = count() by ruleName_s, details_matches_s
| top 20 by hits
```

*Shape only. Expect `matchVariableName` values such as `JsonValue:selection.teamName`. Use the `trackingReference` value to see every rule that fired on one request.*

**2. Production architectural fix**

Compare the three tools by how much they leave unchecked:

| Tool | What it does | How much it affects |
|---|---|---|
| **Per-rule exclusion** | Skips one field's value for the named rules only | The least. Other SQLi, XSS and RCE rules still check the field. |
| **Rule override** (disable, or action Log) | The rule stops blocking on **every** field and route under the policy | A lot |
| **Custom rule, Allow** | Custom rules run first. A match stops all further checks. | The most. The request skips every managed rule. |

The steps, in order:

1. **Fix quickly and stay in Prevention mode** (blocking mode). Add a per-rule exclusion, `Request body JSON args name` `Equals` `selection.teamName`, only for the rule IDs that the logs show. JSON argument names are case sensitive, and nested names use dot notation. Do not switch the policy to Detection mode (log only).
2. **Make the scope smaller with a route-level policy.** Exclusions apply to everything the policy covers. On 27 October 2026, Microsoft announced GA of WAF policies at profile, domain and route level on Front Door Premium. The most specific one wins. Give `/api/bets/*` its own policy, so the exclusion cannot affect login or account routes.
3. **Close the real injection path in the app, not at the WAF.** Prove that the bet service uses only parameterised queries (input is never pasted into SQL). Static code scan (SAST) rules and code-owner review of data-access code give that proof. Check `teamName` against the list of matches. Better still, ignore it and look up the name from `selectionId` on the server.
4. **Then remove the need.** Change the client so it sends only IDs. Delete the exclusion when the old client version is gone.
5. **Use custom rules to allow only expected requests, not to skip checks.** For example, block requests to the bets route that are not `application/json`. Also block those whose body is larger than expected. Never add an Allow rule for the route.
6. **Regression test.** Replay cleaned copies of blocked requests against a staging policy. Also run the security team's DAST suite (live attack tests) there, to show that the other fields on the route are still checked.

```bicep
// Shape only - check property names in the current docs
managedRuleSets: [ {
  ruleSetType: 'Microsoft_DefaultRuleSet'
  ruleSetVersion: '2.2'
  ruleSetAction: 'Block'
  ruleGroupOverrides: [ {
    ruleGroupName: 'SQLI'
    rules: [ {
      ruleId: '942100'   // use the IDs from your logs
      enabledState: 'Enabled'
      action: 'AnomalyScoring'
      exclusions: [ {
        matchVariable: 'RequestBodyJsonArgNames'
        selectorMatchOperator: 'Equals'
        selector: 'selection.teamName'
      } ]
    } ]
  } ]
} ]
```

Upgrade the rule set through the template, not the portal. Learn says assigning a new rule set in the portal resets rule states, actions and rule-level exclusions.

**3. Key trade-offs**

- **Per-rule exclusion:** precise. But the logs only show which rules fired now. A new rule in a later DRS may fire again and need its own exclusion.
- **Route-level policy:** affects little, but it is one more policy to keep in line with the base one. Create both from one template.
- **IDs only in the request:** the cleanest result. But it needs a client release and a time when both versions are supported.
- **Detection mode, "just for the weekend":** it fixes the 6% and protects nothing. Such temporary changes often stay.

#### Follow-up question and quick answer

> **Follow-up:** Why not add the exclusion to the whole SQLI rule group? It is simpler, and the problem will not come back in the next release.
>
> **Quick answer:** A group exclusion hides the field from every SQLi rule. That includes rules that would catch a real attack that looks nothing like an apostrophe. Per-rule exclusions need a bit more care, but each one has a log entry as its reason. If the field is free text, the real fix is to stop trusting it, not to make the exclusion wider.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [The WAF that blocked the payouts it was meant to protect](#sec-zero-trust/h-the-waf-that-blocked-the-payouts-it-was-meant-to-protect) · [Q161. WAF geo-filter and rate limit block monitors and partner](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner)

### Q919. Multipart CV uploads cross the anomaly threshold

> **Scenario.** A hiring platform runs its Application Gateway WAF in Prevention mode with anomaly scoring (points per rule). CV uploads as multipart forms trigger several low rules that together pass the limit, and 12% of applications fail. Why do small matches add up, and how do you tune without returning to Detection mode?

> **The idea:** With **anomaly scoring**, small matches add up. A request can be blocked without any single serious match.

#### Architectural answer

**1. Root cause / core challenge**

Anomaly scoring adds up the points of **every** rule that matches in one request:

| Severity | Points |
|---|---|
| Critical | 5 |
| Error | 4 |
| Warning | 3 |
| Notice | 2 |

The request is blocked when the total reaches 5. So a Warning plus a Notice blocks (3 + 2 = 5), and two Warnings block (6). Learn does not document a way to change this limit (threshold) on Application Gateway. So plan to tune the rules, not the threshold.

A multipart job application (a form sent in several parts, with files) gives the rules many chances to match:

- free-text fields such as the cover letter and skills, full of quotes, symbols and words that look like code;
- file names;
- the multipart structure itself.

Each match alone is harmless. Together they cross the limit. A form with more fields fails more often. That is why detailed applications fail most.

On Application Gateway, only `multipart/form-data` parts with a `filename` header count as file uploads. The file-upload size limit applies to them. Everything else counts towards the request body limit.

**How to prove it.** The block appears as the required anomaly rule ("Inbound Anomaly Score Exceeded", rule 949110 or 0, depending on the version). The rules that added points show `Matched` with the same `transactionId`. Group the failing requests by their combination of rules:

```kusto
AzureDiagnostics
| where Category == "ApplicationGatewayFirewallLog" and TimeGenerated > ago(7d)
| where requestUri_s startswith "/apply"
| summarize rules = make_set(ruleId_s),
            blocked = countif(action_s == "Blocked") by transactionId_g
| where blocked > 0
| summarize requests = count() by tostring(rules)
| top 10 by requests
```

*Shape only. These logs hold applicants' personal data in `details_data_s`, so limit who can query the workspace.*

**2. Production architectural fix**

1. **Give `/apply` its own per-URI WAF policy.** Application Gateway can attach a WAF policy to a path rule, and the most specific policy wins. Then tuning cannot weaken the login or admin paths.
2. **Add per-rule exclusions only for the rules that add points.** Take each repeating combination. Exclude the exact multipart field from the rule IDs that fire on it, for example `RequestArgValues` `Equals` `coverLetter`. Per-rule exclusions need CRS (Core Rule Set) 3.2 or later, and DRS 2.2 meets this. Learn is clear: do not exclude the anomaly-scoring rule instead of the rules that add points.
3. **Stay in Prevention mode the whole time.** Measure each change by the drop in blocked requests on `/apply`. Check that the same rules still fire on other fields.
4. **Keep files away from the WAF. This is the lasting fix.**
   - The application form sends a small JSON.
   - The CV goes straight to Blob Storage with a short-lived, write-only user delegation SAS (a temporary upload link) for one blob name.
   - Defender for Storage malware scanning checks each blob on upload. Learn lists CV upload sites as a use case. The app reads only blobs whose scan result is clean.
   - A sandboxed (isolated) worker reads the documents.

   Now the WAF fully checks a small, well-formed request. Malware scanning, the right control for documents, checks the files.
5. **Set the size settings on purpose.** Set `FileUploadLimitInMB` just above your real largest CV. Keep `RequestBodyCheck` on. Do not lower `RequestBodyInspectLimitInKB` for speed. Learn warns this can let harmful content through unchecked.
6. **Guardrails:**
   - The per-URI policy and its exclusions are in Bicep.
   - CI sends a set of made-up CVs (Unicode names, code samples, quotes) to a staging gateway and fails if any are blocked.
   - An alert fires on the rate of anomaly blocks for each path.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Per-URI policy plus per-rule exclusions | Fast, stays in Prevention | You must maintain exclusions after each rule-set upgrade |
| Direct upload to Blob with SAS and malware scan | Removes the root cause. Works for large files. | App changes, issuing SAS links, a scan delay before processing, scan cost per GB |
| Turning off body checking on `/apply` | Instant | The whole form goes unchecked, so avoid it |
| Detection mode | No failed applications | No protection, and such temporary changes often stay |

#### Follow-up question and quick answer

> **Follow-up:** With direct uploads to Blob, have you just moved the attack surface to Storage?
>
> **Quick answer:** Partly. That is why the SAS is write-only, for one blob, short-lived, and given only after the applicant signs in. Uploads go to a quarantine (holding) container. Nothing reads a blob until its scan result is clean. The parser runs isolated, with no outgoing network, so a harmful document can reach nothing useful.

> 🔗 **Go deeper:** [Q37. How do you design large file uploads? Why upload directly to blob storage with SAS?](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q920. 140 exclusions and a tuning lifecycle

> **Scenario.** A software supplier's WAF has 140 exclusions built over three years, half unexplained. An attack test team gets cross-site scripting through one broad global exclusion. How do you build a tuning process, from a detect-only baseline to exclusion review and rules as code, that keeps false blocks and gaps low?

> **The idea:** Every exclusion is a gap you chose to open. Give it an owner, a reason and a review date.

#### Architectural answer

**1. Root cause / core challenge**

People treated exclusions as fixes, not as debts. They added them under pressure in the portal, with no owner, evidence or end date.

The dangerous kind is **global**. A global exclusion hides a field from **every** managed rule, including the XSS (cross-site scripting) rules, wherever the policy is attached. Broad operators make it worse. `StartsWith`, `Contains` or `EqualsAny` on a field name can match fields that did not exist when the exclusion was written.

The platform also makes them pile up. On Application Gateway, assigning a new rule set in the portal resets rule-level exclusions but **keeps global exclusions**. After each upgrade, the narrow ones disappear and the broad ones stay. Then the fastest fix for new false positives (good requests blocked) is another global exclusion.

There were two failures:

- the WAF stopped checking the field;
- the application showed that field on a page without output encoding (making text safe to display).

The WAF was only ever the second line of defence.

**How to prove it:**

- List every WAF policy and its exclusions with Azure Resource Graph.
- Sort each one by scope (global or rule set, group, rule), operator and selector.
- Match with git history and the Activity Log to find who added it, where the history still exists.
- The red-team (test attacker) request shows no WAF match, because the field was never checked.

**2. Production architectural fix**

1. **Contain it today:**
   - remove the global exclusion that was attacked. Add a per-rule exclusion again only if a real false positive returns;
   - fix output encoding on the weak page;
   - add a Content Security Policy (browser rules for which scripts may run) in report-only mode, then enforce it.
2. **List and sort the other 139.** Keep the exclusions that have an owner and evidence, and write them in the catalogue format. Put unexplained ones on a removal list, ordered by risk: global first, then broad operators, then group level.
3. **Test removal safely.** Copy the production policy without the unexplained exclusions. Attach it in Detection mode to staging. Send it cleaned copies of production traffic and the regression tests for two weeks. Bring back only the exclusions whose removal causes real matches, as per-rule `Equals` exclusions with an owner.
4. **Policy as code.** The catalogue is the only source. Bicep or Terraform is created from it:

```yaml
# Shape only - one entry in the exclusion catalogue
- id: EXC-0412
  policy: waf-app-prod
  scope: rule              # CI rejects ruleset and global
  ruleSet: DRS-2.2
  ruleIds: ["942100"]
  matchVariable: RequestArgValues
  operator: Equals         # others need security sign-off
  selector: displayName
  route: /api/profile      # route or per-URI policy
  owner: team-profile
  evidence: fp-2026-11-03  # saved KQL and sample IDs
  expires: 2027-06-30
```

5. **CI rules.**
   - Fail on global or rule-set scope, on `EqualsAny`, and on a missing owner or evidence.
   - Fail on an end date beyond a set maximum (example: 180 days).
   - A nightly job opens a pull request to remove every expired entry.
6. **Platform guardrails.**
   - Only the pipeline identity can write WAF policies.
   - Assign the built-in Azure Policy definitions that require Prevention mode (with Deny) and request body checking, and the resource-log policies.
   - Change rule-set versions through templates, which keep your changes. Never use the portal.
7. **Measure both kinds of error.**
   - **False positives:** anomaly blocks per route, and support tickets marked "blocked".
   - **Gaps:** how many attacks the DAST suite catches in staging, and the number of fields excluded from XSS or SQLi rules. That number should go down.

   Review both every month. Each new exclusion states which gap it opens.

```mermaid
flowchart TD
  FP["False positive reported"] --> EV["Evidence: log entries,<br/>rule IDs, field, route"]
  EV --> NAR["Narrowest fix: per-rule<br/>Equals exclusion"]
  NAR --> PRR["Pull request with owner<br/>and expiry"]
  PRR --> CI["CI lint and staging<br/>replay plus DAST"]
  CI --> PROD["Prevention mode<br/>in production"]
  PROD --> EXP{"Expired or<br/>quarterly review"}
  EXP -->|"Still needed"| PRR
  EXP -->|"Not needed"| DEL["Removal pull request"]
```

**3. Key trade-offs**

- **A lifecycle, not "set and forget":** each false positive takes a day, not a click. But you know what each exclusion costs.
- **Removing unexplained exclusions:** some false positives will return for a while. The staging test catches most of them before customers do.
- **A policy per route:** each change affects little, but there are more policies to keep the same. Create them all from one base module.
- **Strict CI:** it slows emergency changes. Allow a fast path with a seven-day end date and an automatic review.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the WAF is the security team's problem, so they will not fix encoding. How do you answer?
>
> **Quick answer:** Show them the red-team path: one exclusion, one field without encoding, one stolen session. The WAF cannot know which fields the app displays unsafely. So output encoding and CSP belong to the product team. Make them a release requirement, and require the product owner's approval for WAF exclusions on fields shown on pages.

> 🔗 **Go deeper:** [5. Cross-site scripting: when a note becomes a program](#sec-owasp-web-api/h-5-cross-site-scripting-when-a-note-becomes-a-program) · [Q38. What does a good Content Security Policy look like for VaultPay's web apps, and how do you roll it out without breaking production?](#sec-interview-tier2/h-q38-what-does-a-good-content-security-policy-look-like-for-vaultpay-s-web-apps-and-how-do-you-roll-it-out-without-breaking-production) · [Q918. DRS 2.2 blocks apostrophes in bet JSON](#sa-m19/h-q918-drs-2-2-blocks-apostrophes-in-bet-json)

### Q921. Moving 60 Front Door WAF policies to DRS 2.2

> **Scenario.** Front Door DRS 1.x support ends in March 2027. A travel group runs 60 WAF policies on DRS 1.1, each with its own overrides. How do you move them to DRS 2.2 safely, measure new false blocks before enforcing, and stop 60 policies drifting apart again?

> **The idea:** Moving rule sets changes what gets blocked. Watch the new rules in log mode before enforcing them.

#### Architectural answer

**1. Root cause / core challenge**

Start with the exact date. Learn's rule set support policy (updated 2026-11-24) says:

- Front Door DRS 1.x stopped accepting **new** policies on 1 June 2026.
- Existing policies are supported until **26 March 2027**.

The 26 February 2027 date in the same table is for Application Gateway CRS 3.0 and 3.1. Do not plan from the wrong row. In this last year, DRS 1.x gets **only critical security updates**.

So the policies already run on a rule set that no longer changes. Plan to finish by the end of February, which leaves a month spare.

The hard part is not the version number. Three things change at the same time:

- **How it blocks.** DRS 1.x blocks on any rule match. DRS 2.x uses anomaly scoring: Critical adds 5, Error 4, Warning 3 and Notice 2. The request is acted on at a score of 5. Some old false positives disappear, and new ones appear.
- **Overrides do not move cleanly.** Learn warns that assigning a new rule set **in the portal** resets rule states, actions and rule-level exclusions to the new defaults. Changing `ruleSetVersion` through a template, the CLI or REST keeps them. But an override for a rule ID that 2.2 replaced now points to nothing.
- **Sixty hand-tuned policies have drifted apart.** Nobody can say which overrides are still needed.

**How to prove the size of the job:** export all 60 policies with Azure Resource Graph. Group their `ruleGroupOverrides` and `exclusions` by rule ID.

**2. Production architectural fix**

1. **List and sort the overrides.** Put each override into one of three groups:
   - **No longer needed:** a DRS 1.1 false positive that 2.2 has rewritten.
   - **Specific to one app:** for example, a narrow exclusion on one JSON field.
   - **Security debt:** a whole rule group turned off to make an incident stop.

   Match every rule ID to the DRS 2.2 list (paranoia level 1 by default).
2. **One module, 60 small overrides.** Write one Bicep module for the base (`Microsoft_DefaultRuleSet` 2.2, the bot rule set and the shared custom rules). Each app gets a parameter file that holds **only** its approved differences. Each difference has a ticket ID and a review date. The pipeline builds the 60 policies from these.
3. **Measure before you enforce.**
   - Deploy a twin of each new policy, for example `waf-hotels-drs22`.
   - Set the anomaly score action to **Log** (record only). Custom rules still block.
   - Run each app's full test suite through a staging endpoint.
   - Then move production over in groups of 5, 15 and 40 policies (illustrative).

   Learn's tuning page describes profile, domain and route levels, and route wins. So a twin can start on a low-risk route.
4. **Count what would be blocked.** Rule `949110` ("Inbound Anomaly Score Exceeded") marks a request that would have been blocked:

```kusto
// shape only - check field names in your workspace
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog"
| where TimeGenerated > ago(7d) and policy_s endswith "-drs22"
| extend wouldBlock = ruleName_s has "949110"
| summarize Requests = dcount(trackingReference_s)
    by policy_s, ruleName_s, wouldBlock
| order by Requests desc
```

   For every such request, join on `trackingReference_s` to find the rules that added points. Then tune as narrowly as possible: rule-level exclusion first. Change a rule group only with a written reason.

5. **Enforce.** For each group, switch the anomaly action to Block when real user journeys have zero would-be blocks. Keep the DRS 1.1 definitions so you can roll back.
6. **Stop drift:**
   - Only the pipeline identity can write WAF policies. Teams change their settings by pull request, not in the portal.
   - Put the policies in a deployment stack with deny settings, so portal edits fail.
   - Run a nightly Resource Graph check. It fails if any policy is not on 2.2, or has an override that is not in its parameter file.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Log-only test period for each group | Real data on false positives | DRS 2.2 does not block during the test. Keep it short, and do high-risk apps last. |
| One base plus small overrides | Drift shows up in a file comparison | App teams lose the portal as a quick fix |
| Fewer policies at profile level | Less to maintain | Each exclusion affects more |

If any policies are on Front Door (classic), do its migration at the same time. Classic retires on 2027-03-31.

#### Follow-up question and quick answer

> **Follow-up:** Why not switch all 60 to DRS 2.2 in Prevention mode in one night? 2.2 has fewer false positives.
>
> **Quick answer:** "Fewer" is an average. Your 60 apps have their own field names and request contents. Anomaly scoring also changes which matches add up to a block. One untested switch can stop bookings across every brand at once. A log-only test per group costs some days and turns the risk into facts.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [Q161. WAF geo-filter and rate limit block monitors and partner](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner) · [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide)

### Q922. WAF inspection limit and the 3 MB JSON body

> **Scenario.** A security test of an insurer's quote API shows SQL injection passing the Application Gateway WAF. This happens when it is placed after a large filler field in a 3 MB JSON body. What hidden inspection limit is involved, and how do you close it without breaking real large submissions?

> **The idea:** A firewall may inspect only part of a large body. Anything past that limit can slip through, so size and inspection need matching.

#### Architectural answer

**1. Root cause / core challenge**

On Application Gateway WAF v2 with CRS 3.2 or later, or any DRS version, **body size** and **body checking** (inspection) are two separate settings:

| Setting (CLI name) | Range on CRS 3.2+ and DRS | Default |
|---|---|---|
| `max_request_body_size_in_kb` with `request_body_enforcement` | 8 KB to 2 MB when enforced. Up to 2 GB when enforcement is off. | 128 KB |
| `request_body_inspect_limit_in_kb` | 8 KB to 2 MB | 128 KB |

On CRS 3.1 and older, both are capped at 128 KB.

A 3 MB body cannot pass while size enforcement is on, because the largest allowed is 2 MB. So someone turned enforcement **off** to let large quotes through. The inspection limit stayed at 128 KB, or at most 2 MB.

Learn says clearly that the inspection limit "tells the Web Application Firewall how deep into a request it should inspect". A lower value "might allow for uninspected malicious content to pass through". Everything after that point reaches the API without being checked.

The padding (filler) field simply pushes the dangerous part past the limit.

Two more points:

- In Detection mode, the WAF checks up to the limit and ignores the rest.
- The real fault is in the API. The pen test (penetration test, a paid attack test) shows the WAF was the **only** control. If the attack text reached a database, the code has a SQL injection hole.

**How to prove it:**

- Read the policy settings: `az network application-gateway waf-policy show --query policySettings`.
- Repeat the tester's request with the field before and after the padding. Use the request in their report, not a public list of attacks. Compare the `ApplicationGatewayFirewallLog` entries for each request.
- Check the Activity Log for who turned off `request_body_enforcement`, and when.

**2. Production architectural fix**

1. **Reduce the harm today.** Raise `request_body_inspect_limit_in_kb` to the 2 MB maximum. This makes the unchecked area smaller, but does not remove it for 3 MB bodies.
2. **Split the routes.** Give the quote API's general listener a policy with size enforcement **on**, and the size equal to the inspection limit. Then nothing longer than the WAF can read is accepted. Learn documents global, per-site (listener) and per-URI (path rule) WAF policies, and the most specific one wins. Only the path for large submissions gets a different policy, and step 3 changes how that path works.
3. **Move the large data out of the JSON.** Large quotes are almost always attachments or schedules encoded inside the JSON. Use the valet-key pattern instead (give the client a temporary key to upload directly):
   - The client gets a short-lived, write-only user-delegation SAS.
   - It uploads the file to Blob Storage, with Defender for Storage malware scanning if you use it.
   - Then it sends a small JSON body with a reference to the blob.

   The JSON stays under the inspection limit and is checked fully. A worker reads the blob and treats it as untrusted data.
4. **Fix the injection hole.** Use parameterised queries or EF Core everywhere. Never build SQL from strings. Give the API's database login least privilege. Check the request format (schema) at the gateway (API Management `validate-content` with `max-size`). Then the WAF is an extra layer of defence, not the only one.

```shell
# shape only - check the current docs
az network application-gateway waf-policy update \
  --name waf-quote-api --resource-group rg-edge \
  --set policySettings.request_body_check=true \
        policySettings.request_body_enforcement=true \
        policySettings.max_request_body_size_in_kb=2000 \
        policySettings.request_body_inspect_limit_in_kb=2000
```

5. **Guardrails:**
   - A custom Azure Policy (audit or deny) flags any WAF policy where enforcement is off, or the inspection limit is lower than the maximum size.
   - A DAST step in CI sends large-body tests based on the pen test findings.
   - An alert fires on changes to `policySettings` in the Activity Log.

**3. Key trade-offs**

- **Size equal to the inspection limit** rejects some real 2–3 MB quotes until the upload path is ready. Give brokers notice with a date.
- **The upload path** adds a two-step flow for the client and a scanner. But it also fixes timeouts and retries on large requests.
- **Checking 2 MB** costs WAF CPU and time. Learn notes that lower limits are faster. Load-test at peak.
- **Moving to Front Door WAF** does not help here. Its body inspection limit is 128 KB.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep enforcement off and add a custom rule that blocks any body with SQL keywords anywhere?
>
> **Quick answer:** Custom rules read the same checked bytes, so they are just as blind past the limit. Keyword rules also block real insurance text by mistake. Close the gap in the design, with size limits, the upload path and parameterised SQL.

> 🔗 **Go deeper:** [Q199. Oversized nested JSON bodies under the rate limit](#sa-m04/h-q199-oversized-nested-json-bodies-under-the-rate-limit) · [Application Gateway v2 with a WAF policy (Bicep)](#az-load-balancing/h-application-gateway-v2-with-a-waf-policy-bicep)

### Q923. UDP game servers timed out after DDoS mitigation

> **Scenario.** A game company's UDP game servers on public IPs with DDoS IP Protection survive a huge traffic attack, and the tool reports success. Yet players time out for 40 minutes, because their real traffic looks like the attack. How do you tune DDoS rules and redesign for speed-sensitive UDP?

> **The idea:** Stopping an attack on an address doesn't mean every real packet arrives. UDP gives the service little to tell them apart.

#### Architectural answer

**1. Root cause / core challenge**

"Mitigation succeeded" means the public IP stayed reachable. It does not mean every good packet arrived.

During mitigation, Learn says DDoS Protection checks that packets are well-formed. It tries to tell real clients from fake (spoofed) ones, for example with SYN authentication (a TCP connection check). It rate-limits packets "if no other enforcement method can be performed".

UDP has no handshake (connection set-up) to check. When attack packets use the game's port and packet size, the service cannot separate them. So it limits all UDP to that IP.

Players share the limit with the botnet (attacking machines), lose packets and time out.

Three design choices made it worse:

- **Few IPs, so one big shared limit.** Every player behind an attacked IP suffers together.
- **The auto-tuned UDP threshold** is learned from that IP's own traffic, not from what the game needs.
- **IP Protection has no DDoS Rapid Response** (expert help team). No expert could help adjust mitigation during the 40 minutes. The service also has no allow list or block list.

**How to prove it:** compare the public IP's metrics during the incident:

- `UDPPacketsInDDoS` (in);
- `UDPPacketsForwardedDDoS` (forwarded);
- `UDPPacketsDroppedDDoS` (dropped);
- `DDoSTriggerUDPPackets` (the trigger threshold).

If the forwarded rate stays flat near the threshold, traffic is being cut off. Join `DDoSMitigationFlowLogs` to the matchmaker's session records. If real players' addresses appear among the dropped packets, the cause is proven. Note that `DDoSMitigationReports` is being retired from about mid-August 2026. Its fields are moving into the flow logs.

```mermaid
flowchart LR
  P["Players"] -->|"1. auth, get token and relay list"| M["Matchmaker API"]
  P -->|"2. UDP with session HMAC"| R1["Relay pool A<br/>protected public IPs"]
  P -.->|"failover with same token"| R2["Relay pool B<br/>other public IPs"]
  R1 --> G["Game servers<br/>private IPs only"]
  R2 --> G
  X["Attack traffic"] --> R1
```

**2. Production architectural fix**

1. **Set a fixed UDP threshold where it helps.** DDoS Protection has **custom policies**. They let you set detection thresholds for inbound UDP, TCP and TCP SYN, in packets per second (pps). UDP accepts 20,000 to 200,000 pps. Setting one turns off auto-tuning for that protocol only.
   - Choose the size from data taken in normal times (telemetry, in preview). Use the highest value per IP on match nights plus spare room.
   - Remember the cost of raising it. More attack traffic reaches the VM before mitigation starts, so its network card (NIC) and CPU must handle it.
   - The link does not follow a replaced IP, so automate linking it again.

```shell
# Learn CLI shape; threshold illustrative
az network ddos-custom-policy create -g rg-game -n ddos-udp \
  --detection-rule-name udp --detection-mode TrafficThreshold \
  --traffic-type Udp --packets-per-second 150000
az network public-ip update -g rg-game -n pip-relay-a01 \
  --ddos-custom-policy "id=$(az network ddos-custom-policy show \
  -g rg-game -n ddos-udp --query id -o tsv)"
```

2. **Make real traffic recognisable.** The matchmaker gives a short-lived connect token. Every packet carries a session ID and a shortened HMAC (a signature made with a secret key). The first server drops packets without a valid one, before game logic. This is cheap for each packet.
3. **Put a layer of relays in front.** Use stateless UDP relays (they keep no memory of players) on many protected public IPs. Game servers have only private IPs. If one relay group is attacked, the client switches to another group during the match, with the same token. An attack on one IP now costs one group, not the region.
4. **Make targets smaller and hidden.** Give out relay addresses when a match starts, not in a public server list. Spread across regions, and retire IPs that have been attacked.
5. **Change tier.** With 15 or more protected IPs, Learn's FAQ says Network Protection is the cheaper tier. It also adds Rapid Response (a Severity A "Under attack" support case) and cost protection for adding more relays.
6. **Guardrails:**
   - Alert on `IfUnderDDoSAttack`, and when forwarded traffic falls below the incoming rate.
   - Set a game-level SLO (service level objective, a target) for packet loss per session.
   - Practise with test partners that Microsoft has approved.

**3. Key trade-offs**

- **Fixed threshold:** predictable, but it stops adapting. Review it after every launch.
- **Relays:** one more network step in the region and more IPs to run. In return, game servers are never exposed.
- **HMAC on every packet:** CPU cost, and a protocol change released in a client update.
- **Network Protection:** a fixed monthly fee. It pays off at this number of IPs and gives human help during an attack.

#### Follow-up question and quick answer

> **Follow-up:** Why not just allow only your players' IP addresses?
>
> **Quick answer:** Azure DDoS Protection does not support allow lists or block lists. Player addresses change all the time on mobile and CGNAT (shared address) networks, and UDP source addresses can be faked. Prove that a packet is real with a session HMAC inside it instead.

> 🔗 **Go deeper:** [Non-HTTP workloads](#az-load-balancing/h-non-http-workloads) · [The edge: Front Door, WAF DRS 2.2 and DDoS Protection](#sec-zero-trust/h-the-edge-front-door-waf-drs-2-2-and-ddos-protection)

### Q924. DDoS Network Protection vs IP Protection vs Front Door

> **Scenario.** A delivery software company has 40 VNets and 300 public IPs. It compares DDoS Network Protection per VNet, IP Protection per public IP, or putting everything web-facing behind Front Door and protecting little else. Which do you choose per workload, and what do you give up in response help, cost cover and coverage?

> **The idea:** Each option protects a different layer. Check what's really covered, including your own servers behind the edge.

#### Architectural answer

**1. Root cause / core challenge**

The options are described wrongly in two ways.

- **You do not buy Network Protection per VNet** (virtual network). One plan can serve every subscription in the tenant. Its fixed monthly charge covers 100 public IP resources, and extra IPs are charged one by one. IP Protection is a fixed charge for each protected IP.
- **"Behind Front Door" protects the edge, not the origins** (your servers behind it). Front Door has built-in infrastructure DDoS protection by default, and you have no public IP of your own at the edge to attack. But Learn's application DDoS advice is direct. Origin public IPs that you still expose need Network Protection **and** lock-down. "A protected front end in front of an unprotected, publicly reachable origin isn't protected."

The two tiers use the same main engine: always-on detection, L3/L4 (network layer) mitigation, metrics, reports, flow logs, tuned policies and custom policies. Learn's comparison table says only Network Protection has:

- **DDoS Rapid Response**;
- **cost protection**, a service credit for extra scale-out during a documented attack;
- **WAF discount**: Application Gateway WAF in a protected VNet is charged at the rate without WAF;
- protection for **Basic** public IPs.

Learn's FAQ says the two tiers cost about the same at **15 protected IPs**. Neither tier protects shared PaaS (platform services), Standard NAT Gateway IPs, Virtual WAN, or API Management without VNet integration.

**How to prove it:** list everything before you choose. Run a Resource Graph query over all 300 IPs. Record for each one its attached resource, VNet, `ddosSettings.protectionMode` and protocol. This query is shape only:

```kusto
resources
| where type =~ "microsoft.network/publicipaddresses"
| extend attached = tostring(properties.ipConfiguration.id),
         ddos = tostring(properties.ddosSettings.protectionMode)
| extend kind = extract(@"providers/microsoft\.network/([^/]+)/", 1, tolower(attached))
| summarize ips = count() by subscriptionId, kind, ddos
```

**2. Production architectural fix**

Decide for each workload, in this order:

1. **First, reduce what can be attacked.**
   - Move web and API front ends to Front Door Premium with WAF and **Private Link origins**. Then those origins have no public IP left to protect.
   - Delete unused IPs.
   - Each IP you remove is one less to attack and one less to pay for. Say the 300 fall to about 120 (illustrative).
2. **Choose Network Protection, with one plan for the tenant, for VNets that hold:**
   - central (hub) resources such as Azure Firewall, VPN Gateway, Bastion and Application Gateway WAF, where the WAF discount applies;
   - non-HTTP customer endpoints that Front Door cannot carry, such as SFTP for shippers, MQTT data from vehicles, or AS2/EDI (business document exchange);
   - origins that must stay public while you migrate.

   At this size it is cheaper than IP Protection. And for a logistics platform, Rapid Response matters more than the fee.
3. **Use IP Protection only for exceptions.** For example, a separate VNet or a bought company with a few IPs and no need for Rapid Response.
4. **Leave out IPs that are really low risk and only send traffic out.** Accept that basic infrastructure protection covers them, and record that as a written risk.
5. **Guardrails:**
   - Azure Policy that requires DDoS protection on VNets in landing-zone subscriptions (there is a built-in one. Check its name and effect.).
   - Block public IP creation outside approved subscriptions.
   - Metric alerts on `IfUnderDDoSAttack` for every protected IP.
   - A Rapid Response runbook that names the plan resource, because a support case must select the plan.

**3. Key trade-offs**

| Option | You gain | You give up |
|---|---|---|
| Network Protection plan | Rapid Response, cost protection, WAF discount, coverage for the whole tenant | A fixed fee even with few IPs. Extra charge above 100. |
| IP Protection | Cheap for fewer than about 15 IPs | No Rapid Response, cost protection or WAF discount. No Basic IPs. |
| Front Door only | No public IP of yours at the edge. Controls at layer 7 (web requests). | Non-HTTP and any still-public origin get only basic infrastructure protection. It has no metrics or alerts and a much higher threshold. |

#### Follow-up question and quick answer

> **Follow-up:** Will cost protection pay back the App Service scale-out during an HTTP flood through Front Door?
>
> **Quick answer:** Do not count on it. The pricing page lists App Service among the examples. But the credit depends on a documented attack on a resource protected by Network Protection. Shared (multitenant) App Service behind Front Door is not a protected resource type, and an HTTP flood is a layer-7 problem. Limit scale-out instead, as in [Q925](#sa-m19/h-q925-http-flood-turns-autoscale-into-an-outage-and-a-bill).

> 🔗 **Go deeper:** [The edge: Front Door, WAF DRS 2.2 and DDoS Protection](#sec-zero-trust/h-the-edge-front-door-waf-drs-2-2-and-ddos-protection) · [Q155. Locking an App Service origin to one Front Door profile](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)

### Q925. HTTP flood turns autoscale into an outage and a bill

> **Scenario.** In a 25-minute HTTP flood, a ticket reseller's WAF blocks most requests. But App Service autoscale grows from 10 to 60 instances on the rest, the bill jumps and the database fails. How do you combine rate rules, caching, scale limits and reduced service so an attack causes neither outage nor bill?

> **The idea:** Autoscaling treats attack traffic as load. Limit requests and instance counts to what the database can bear.

#### Architectural answer

**1. Root cause / core challenge**

Autoscale did exactly what it was told. It added instances when load rose, and the attack traffic that got through was load. Nothing linked the web tier's maximum size to what the database could handle. So "most requests blocked" still became a database outage:

- **Connections multiply with instances.** By default, SqlClient's `Max Pool Size` is 100 connections per pool, per process. 10 instances can open about 1,000 connections, and 60 can open about 6,000. Learn says to check that the database limit can handle the maximum pool size "multiplied by every pool in every application instance". New instances also start with empty pools, so scale-out causes a flood of logins.
- **The maximum was a quota, not a design choice.** Premium v2–v4 plans allow at most 30 instances. So 60 means Isolated v2 (100 per plan) or two plans.
- **The edge let through expensive requests that were not cached.** These were event pages, seat maps and availability calls, each costing a database query.

**How to prove it:**

- Put these side by side over time: Front Door `Request count` and WAF logs by rule, and App Service instance count. Add SQL `sessions_count` and `workers_percent`, and app 5xx errors.
- Check `cacheStatus` in `FrontDoorAccessLog`. It shows what share of traffic to your servers could have been cached.

```mermaid
flowchart LR
  U["Clients and botnet"] --> FD["Azure Front Door"]
  FD --> W1["HTTP DDoS ruleset<br/>and rate rules"]
  W1 --> C1["Edge cache<br/>short TTL"]
  C1 --> APP["App Service<br/>capped scale-out"]
  APP --> SH["Concurrency limiter<br/>sheds with 503"]
  SH --> RC["Azure Managed Redis"]
  SH --> DB["Azure SQL Database"]
```

**2. Production architectural fix**

1. **Automate the layer-7 (web request) edge.** Assign the HTTP DDoS rule set on Front Door Premium.
   - It learns a normal level for the whole profile, and limits per IP.
   - Offenders are put in a penalty box (blocked for a while). Rules 500100 and 500110 are GA. The geography rules are in preview.
   - It starts in Log mode. Switch to Block after review.
   - It needs 24–36 hours of learning. So assign it well before the ticket sale.
2. **Add rate limit rules.**
   - A general rule per socket IP (the connecting address) over a **5-minute** window. Learn recommends this for floods.
   - Stricter rules on search and availability paths.
   - A JavaScript challenge on HTML routes and CAPTCHA on checkout. Challenges do not work for API or AJAX (background browser) calls.
   - On Premium, grouping by `Ja4` (TLS fingerprint) or `Asn` (network owner), in preview, catches botnets that keep changing IP. Keep the per-IP rule too.

```json
{ "name": "FloodPerIp5m", "priority": 90, "ruleType": "RateLimitRule",
  "rateLimitDurationInMinutes": 5, "rateLimitThreshold": 1500,
  "matchConditions": [{ "matchVariable": "RequestUri",
    "operator": "Contains", "matchValue": ["/api/"] }],
  "action": "Block" }
```

   Set the limit (illustrative here) above the level that 99% of real clients stay under (p99). Measure it from a week of access logs, per edge location.

3. **Cache what you can.** Event pages, seat-map tiles and "availability band" responses, with a TTL of 5–30 seconds (illustrative).
4. **Set the maximum size from what the database can handle.** Work backwards:
   - safe number of database connections ÷ `Max Pool Size` per instance = maximum instance count;
   - for example, 1,500 connections with `Max Pool Size=50` allows 30 instances (illustrative).

   Then:
   - set the autoscale profile's maximum to that number;
   - use a slower scale-out wait time (cooldown) for floods;
   - if you use automatic scaling, set its per-app **Maximum scale limit**. Learn describes it for exactly this purpose.
5. **Reduce service on purpose.**
   - An ASP.NET Core concurrency limiter or rate limiter in front of endpoints that use the database. It returns 503 with `Retry-After` instead of queuing.
   - Serve slightly old availability from Redis when the database is under pressure.
   - A virtual waiting room for the ticket sale.
   - A circuit breaker (stops calls to a failing service for a while) on the database client.
6. **Guardrails:**
   - Alert when the instance count passes 80% of the maximum.
   - Budget alerts, and an alert on unusual scale-out without a matching rise in business numbers such as orders.
   - Allow your servers to accept traffic only from your Front Door profile, so attackers cannot go around it.

**3. Key trade-offs**

- **A hard scale limit** means real fans get 503 errors when demand is truly huge. That is better than a database outage for everyone. Practise the ticket sale and raise the limit on purpose.
- **Caching availability** shows data that is a few seconds old. Keep the final, correct check at checkout.
- **Challenges, and grouping by geography or JA4,** make things harder for some real users. Start in Log mode.
- **Cost protection** under DDoS Network Protection is not a plan here. See [Q924](#sa-m19/h-q924-ddos-network-protection-vs-ip-protection-vs-front-door).

#### Follow-up question and quick answer

> **Follow-up:** Would moving the web tier to serverless or Container Apps solve the bill problem?
>
> **Quick answer:** It moves the bill but does not limit it. Scale-out without a limit still multiplies database connections. Any compute platform needs a maximum based on the database's capacity, and an edge that drops excess load before it reaches your servers.

> 🔗 **Go deeper:** [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies) · [Q2. Autoscale flapping during a ticket on-sale](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule)

## Infrastructure as code, drift and policy guardrails (Q926–Q934)

**Infrastructure as code** means describing your cloud setup in files. These cases cover drift, safe upgrades, policy rules and audit proof.

### Q926. Broken state lease deletes a route table

> **Scenario.** Two pipelines at a telecom run `terraform apply` on the same state file in Azure Storage minutes apart. One breaks the blob lease after a timeout, and the second run deletes a route table it does not know about. Why did state locking fail, and how do you organise state, locks and pipeline runs?

> **The idea:** A state lock only works if nobody forces it open. Separate state and run one pipeline at a time for each.

#### Architectural answer

**1. Root cause / core challenge**

Terraform keeps a state file (its record of what it manages). Two failures happened together, and only one is about locking.

- **The lock was forced open.** The azurerm backend locks state with a lease (a temporary lock) on the state blob. It takes it before any operation that writes state. A lease works only while everyone respects it. Pipeline B's wrapper script waited until its `-lock-timeout`. It assumed the holder was dead and broke the lease (`force-unlock -force` or `az storage blob lease break`). HashiCorp warns this "could cause multiple writers".
- **Two sets of code shared one state file.** This is what deleted the route table. Pipeline A, from a branch that adds a spoke route, created the route table and saved it in state. Pipeline B's code never declared it. Terraform destroys anything that is in state but not in the code. So B's plan said "destroy 1", and `-auto-approve` carried it out. With a perfect lock, B would still have deleted it, just a few minutes later. A lock makes writers take turns. It never decides which code is right.
- **Plan and apply were one automatic step.** Nobody read "destroy 1". There was no saved plan that Terraform could reject as out of date.

**How to prove it:**

- Compare versions of the state blob. The route table appears in A's write and disappears in B's.
- `StorageBlobLogs` show the call that broke the lease, and who made it.
- The Activity Log shows the delete, made by B's service principal (its app identity).

```mermaid
sequenceDiagram
  participant A as Pipeline A branch with route table
  participant S as State blob and lease
  participant B as Pipeline B code without it
  participant AZ as Azure Resource Manager
  A->>S: acquire lease
  A->>AZ: create route table
  B->>S: acquire lease, refused
  Note over B: lock timeout, wrapper breaks the lease
  A->>S: write state with route table
  B->>S: read state, route table present
  B->>AZ: plan says destroy 1, auto-approve deletes it
  B->>S: write state without route table
```

**2. Production architectural fix**

1. **Stop and restore.**
   - Turn off both schedules.
   - Apply A's commit again to recreate the route table.
   - Check its subnet links. A subnet without its UDR (user-defined route) sends traffic around the firewall.
   - If state is wrong, restore the last good blob version. Then fix it with `import` blocks until plan shows no changes.
2. **One writer for each state.** Split state by layer, environment and owning team, such as `connectivity/prod`. Exactly one pipeline, from one protected branch, writes each state key. Other layers read its outputs through `terraform_remote_state` or data sources. A route table belongs to the layer that owns its subnets.
3. **Make pipelines take turns, not only Terraform.** The blob lease then becomes the last line of defence.
   - **Azure Pipelines:** an exclusive lock check on the environment for that state key, with `lockBehavior: sequential`. The default, `runLatest`, gives the lock only to the newest run and skips older ones.
   - **GitHub Actions:** a `concurrency` group named after the state key, with `cancel-in-progress: false`. By default, a new queued run cancels the waiting one. `queue: max` keeps up to 100 waiting runs.
4. **Apply the saved plan that was reviewed.** Run `terraform plan -out`, review it, then apply that file. If state changes in between, Terraform refuses with "Saved plan is stale". Read `terraform show -json` and fail any plan that destroys network resources without an approval label.
5. **Only a person may force-unlock.** Remove it from every wrapper script. Only the owner of the layer runs `terraform force-unlock <lock-id>`, after checking that the run holding the lock is dead.
6. **Protect the state storage.**
   - Turn on blob versioning and soft delete.
   - Use Entra sign-in (`use_azuread_auth`) through OIDC (sign-in without stored secrets).
   - Give Storage Blob Data Contributor only to the pipeline that writes each container.
   - Put a `CanNotDelete` lock on the storage account.
   - Set `prevent_destroy` on shared network resources.

```yaml
# shape only - check the current Azure Pipelines docs
stages:
- stage: plan
  jobs:
  - job: plan
    steps:
    - script: terraform init && terraform plan -lock-timeout=20m -out=tfplan
    - publish: tfplan
      artifact: tfplan
- stage: apply
  dependsOn: plan
  lockBehavior: sequential
  jobs:
  - deployment: apply
    environment: state-connectivity-prod   # approval plus exclusive lock check
    strategy:
      runOnce:
        deploy:
          steps:
          - checkout: self
          - download: current
            artifact: tfplan
          - script: terraform init && terraform apply $(Pipeline.Workspace)/tfplan/tfplan
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Small states, one writer each | Little is affected, and no fight over ownership | More states to version and connect |
| Locking in the pipeline | Runs wait in a queue instead of failing | Slower merges at busy times |
| Saved plan plus review | What you approved is what runs | Out-of-date plans need a new plan |
| No automatic force-unlock | No surprise second writer | A dead run blocks the layer until a person acts |

#### Follow-up question and quick answer

> **Follow-up:** Will splitting state create a tangle of dependencies between states?
>
> **Quick answer:** Only if dependencies go both ways. Keep them one-way: connectivity feeds the spokes, and spokes feed workloads. Each layer publishes a few stable outputs, which the next layer reads but never writes. Aim for a few layers per environment, not one state per resource.

> 🔗 **Go deeper:** [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock) · [Layers, state and environments](#az-iac/h-layers-state-and-environments) · [Q101. Deleted spoke peering breaks 30 services](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services)

### Q927. Portal hot-fix reverted by scheduled apply

> **Scenario.** During an incident, an engineer at a payments company fixes an NSG rule by hand in the portal. Next week's scheduled `terraform apply` silently undoes it, and the outage returns at 02:00. How do you design drift detection, emergency changes and matching up, so fixes stay and reach the code?

> **The idea:** A fix made by hand disappears when code is applied again. Emergency changes need a quick way back into the code.

#### Architectural answer

**1. Root cause / core challenge**

A scheduled `apply` with no human watching puts the real system back to match the code, without any judgement. It treats every difference as an error and "fixes" it. The hot-fix was right, but it existed only in Azure, not in Git.

So at 02:00 Terraform restored the code's version of the rule, and the outage came back. The engineer did what the incident needed. The system gave that change no way to reach the code.

Three gaps:

- **No detection.** The drift (difference between code and real system) existed for a week, and nobody saw it.
- **No link.** Nothing connected the portal change to the incident record.
- **No deadline.** No rule said an emergency change must be added to code or undone within a set time.

How the NSG (network security group, a set of firewall rules) is written in code decides what gets undone:

- With **inline `security_rule` blocks**, Terraform treats the whole rule list as the only truth. It undoes edits and removes rules added in the portal.
- With **separate `azurerm_network_security_rule` resources**, a rule added in the portal is not in state, so Terraform ignores it. An existing rule that was *changed* is still undone.
- **Never mix the two.** The provider documents warn that this "will overwrite rules".

**How to prove it:** query the Resource Graph change history for the NSG. It records who made each change, from which tool (for example "Azure Portal") and which properties changed. Then match the 02:00 write in the Activity Log to the pipeline's identity.

Match the `~ security_rule` changes in the apply log to the same properties.

```kusto
// shape only - check the current Resource Graph docs
resourcechanges
| extend t = todatetime(properties.changeAttributes.timestamp),
         who = tostring(properties.changeAttributes.changedBy),
         client = tostring(properties.changeAttributes.clientType),
         rid = tostring(properties.targetResourceId)
| where t > ago(7d) and rid has "networkSecurityGroups"
| project t, rid, who, client, changes = properties.changes
| order by t desc
```

**2. Production architectural fix**

1. **Now.** Apply the fix again, pause the schedule, and open an urgent pull request that puts the rule in code. Apply it through the pipeline and check that the plan shows no changes.
2. **Scheduled runs should detect, never silently apply.**
   - A nightly job runs `terraform plan -detailed-exitcode` for every state. Exit code 0 means no changes, 1 means an error, and 2 means there are changes waiting.
   - Exit code 2 opens a drift ticket for the layer owner, with the difference attached.
   - Applies run only from merged commits.
   - Be careful: `terraform apply -refresh-only` updates state, not the code. The next normal plan would still undo the fix. So it does not "accept" drift.
3. **Prefer an emergency pipeline path to the portal.**
   - A `hotfix/*` branch needs one approver from the on-call team, and is reviewed after the event. The fix is in code from the first minute.
   - The portal is the backup for when the pipeline itself is down.
4. **Make emergency access leave a record.**
   - In production, people have only Reader by default.
   - Higher access goes through PIM: Network Contributor on the resource group, for a limited time, with the incident number as the reason.
   - An Activity Log alert on network changes by people automatically opens a drift ticket linked to the incident.
5. **Settle it within one working day.** Every drift ticket ends in one of three ways, each decided by a person in a pull request:
   - add the change to code;
   - undo it;
   - accept it with a written, narrow `ignore_changes`, for example for tags added by Azure Policy `modify`.
6. **Protect the apply.**
   - The apply step refuses to run while the state has open drift tickets.
   - It also refuses if its plan touches resources outside the pull request's scope. That is exactly the warning sign that last week's apply ignored.
7. **Choose one way of writing rules.** For each NSG, choose inline rules or separate rule resources, and enforce it with a module.

**3. Key trade-offs**

- **Detect-only nightly runs** leave drift in place until a person decides. That is right for production networks. But tickets need a time limit, or drift piles up.
- **A pipeline hotfix path** is a few minutes slower than a portal click. On-call engineers need some practice. But it removes later clean-up for most incidents.
- **Reader by default with PIM** adds a few minutes to get access at 02:00. Practise it in drills. See Q884.
- **Blocking applies while drift is open** can delay unrelated changes in the same state. That is one more reason to keep states small.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `ignore_changes` on the NSG's rules, so hot-fixes always survive?
>
> **Quick answer:** Because Terraform would then also ignore real rule changes in code. The NSG would quietly stop being controlled by code. Use `ignore_changes` only for values that another system owns, such as tags added by policy. Keep hot-fixes safe with process and detection, not by making the tool blind.

> 🔗 **Go deeper:** [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide) · [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents) · [Approvals and the pipeline shape](#az-iac/h-approvals-and-the-pipeline-shape)

### Q928. What-if noise hides a private endpoint deletion

> **Scenario.** A bank's Bicep what-if output lists 400 changes for a one-line edit, mostly noise from fields the platform fills in, so reviewers approve without reading. One real deletion of a private endpoint slips through and breaks a payment path. How do you make change review trustworthy again?

> **The idea:** A preview full of false changes trains people not to read it. Reduce the noise and flag deletions separately.

#### Architectural answer

**1. Root cause / core challenge**

What-if is a preview of what a Bicep or ARM deployment would change. Review failed because there was so much noise that people stopped reading. Learn documents where the noise comes from:

- **Defaults.** Properties that Azure sets after deployment are shown as deleted when the template leaves them out.
- **Values it cannot work out.** `reference()`, `utcNow()`, `newGuid()`, `listKeys()` and secure parameters cannot be calculated outside a deployment. So what-if shows them as changes. One `lastDeployed: utcNow()` tag in a shared module makes every resource show as Modify on every run.
- **Hidden parts.** Nested deployments through `templateLink`, including template specs, are not opened at all. Opening stops after 500 nested templates, 800 resource groups or 5 minutes. The rest is marked Ignore.

The deletion itself tells you something. In what-if for a standard deployment, **Delete appears only in complete mode**. An incremental deployment never deletes a resource just because the template leaves it out.

So this pipeline was deploying in complete mode (or as a stack whose `actionOnUnmanage` deletes). The one-line edit set a module condition to false for production, and the endpoint left the template. In the readable output, the `-` line for the whole resource looked just like the hundreds of `-` property lines around it.

**How to prove it:**

- The saved what-if output for that run contains `changeType: Delete` for the private endpoint.
- The deployment operations list, and the Activity Log entry for `Microsoft.Network/privateEndpoints/delete`, carry the deployment's correlation ID (a shared tracking number).

**2. Production architectural fix**

1. **Restore.** Deploy the endpoint again from the previous commit. Approve the connection again if the target needs manual approval. Check that the DNS zone group created the A record again. Run the payments test from start to end.
2. **Stop using complete mode.** Deploy incrementally, or use deployment stacks with `detachAll` for production networking. Then deleting anything needs a separate, deliberate change.
3. **Reduce noise at the source.**
   - Remove tags whose value changes every run.
   - For important resource types, write explicit values for properties that are usually left as default.
   - Move workloads to **deployment stacks** (Azure tracks a group of resources as one unit). Stack what-if hides differences already present in a baseline saved at deploy time. This works for stacks created or updated on or after 13 August 2026, so deploy each stack once again to create its baseline. Learn says the filter does not remove every difference.
4. **Let a machine sort and people decide.** Export what-if as JSON and add checks on it:
   - any Delete of a whole resource fails the run until someone gives a separate approval for destructive changes;
   - any change to protected types (private endpoints, route tables, NSGs, DNS) goes to a second reviewer;
   - Unsupported results and diagnostic messages mean part of the deployment was not analysed, so they fail the run;
   - Ignore results are listed for review. They cover resources outside the template, and also anything beyond the opening limits.

   The pull request comment lists deletions first, then protected types, then counts. Microsoft's own advice: "Don't exclude change types merely to simplify review."
5. **Catch logic changes without Azure.** Use `bicep snapshot --mode validate` in CI. A flipped condition shows as a difference from a reviewed baseline, with no noise from the live system.
6. **Separate the identities.**
   - The CI identity has Reader plus the what-if action, at the `ProviderNoRbac` validation level.
   - The CD (deployment) identity deploys only after approval.
   - What-if is not a saved plan. So run it again just before you deploy.
7. **Add more layers of defence.**
   - Stack deny settings `denyDelete`, or a `CanNotDelete` lock, on payments endpoints.
   - An Activity Log alert when an endpoint is deleted.
   - A test payment (synthetic probe) after every deployment.

```shell
# shape only - check the what-if JSON schema in the current docs
az deployment group what-if -g rg-payments-prod \
  --template-file main.bicep --parameters main.bicepparam \
  --validation-level ProviderNoRbac --no-pretty-print > whatif.json

jq -r '.changes[] | select(.changeType=="Delete") | .resourceId' whatif.json > deletes.txt
jq -r '.changes[] | select(.changeType!="NoChange")
  | select(.resourceId | test("privateEndpoints|routeTables|networkSecurityGroups"))
  | .resourceId' whatif.json > protected.txt
jq -e '[.changes[] | select(.changeType=="Unsupported")] | length == 0' whatif.json \
  || { echo "what-if could not analyse everything"; exit 1; }
[ ! -s deletes.txt ] || { echo "deletes need destructive-change approval"; exit 1; }
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hard stop on deletes | No silent deletions | Real clean-ups need a second approval |
| Fail on Unsupported and diagnostics | No hidden part passes as "no change" | Some templates need changes before they pass |
| Deployment stacks | Less noise, deny settings, managed lifecycle | Work to migrate, and stack what-if needs extra permissions |
| Snapshots | Catch logic changes without Azure | Baselines to keep and review |

#### Follow-up question and quick answer

> **Follow-up:** Terraform's plan is exact. Would it have caught this?
>
> **Quick answer:** Terraform's saved plan is more predictable, because it compares with state. It still has noise from how the provider rewrites values, and people still skim long plans. The fix is the same for both tools. A machine marks destructive and protected changes and sends them for a deliberate approval.

> 🔗 **Go deeper:** [Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack) · [Testing: a pyramid for infrastructure](#az-iac/h-testing-a-pyramid-for-infrastructure) · [Q113. Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)

### Q929. Blueprints to deployment stacks before switch-off

> **Scenario.** A government agency still controls 120 subscriptions with Azure Blueprints and its locks. Assignments cannot be edited after December 2026, and the API stops on 31 January 2027. How do you move to template specs and deployment stacks with deny settings, and what happens to old locks on that day?

> **The idea:** A retiring service takes its locks with it. Move protections to the new tool before the switch-off.

#### Architectural answer

**1. Root cause / core challenge**

The dates in the scenario match Learn. The service is retired (switched off) in stages:

- **31 October 2026:** no new assignments and no edits to definitions.
- **31 December 2026:** PUT (create or update) is fully disabled. Only read and delete remain.
- **31 January 2027:** the API stops responding. Microsoft removes all remaining blueprint locks. Any definitions, versions and assignments that you did not export are deleted for good.

On 12 December, the agency has 19 days left to edit and seven weeks left to delete.

The hidden risk is the locks. Blueprint locks are not management locks. They are **deny assignments** (rules that block actions). The assignment's managed identity creates them, and only that identity can remove them:

- **Read Only** blocks everything except reads. So even subscription Owners cannot change the resources.
- **Do Not Delete** blocks deletes.

On switch-off day, the resources stay. But every lock disappears, and people get whatever plain RBAC allows. Nothing visibly breaks. The protection just stops. Also, blueprint assignment identities usually have Owner rights, and user-assigned ones stay after Blueprints is gone.

**How to prove the risk:**

- The "View Impacted Blueprints Resources" view and Azure Advisor list the affected subscriptions. The Blueprints portal also shows management-group definitions.
- Listing deny assignments for each subscription shows which resources lose protection.

```mermaid
timeline
  title Blueprints switch-off and the migration plan
  2026-10-31 : No new assignments or definition edits
  2026-12-12 : Export all definitions and 120 assignments
  2026-12-31 : Assignment edits stop, read and delete only
  January 2027 : Per subscription, delete assignment then create stack with deny settings
  2027-01-31 : API off, remaining locks removed, unexported data deleted
```

**2. Production architectural fix**

1. **Export now.** Export every definition, version and assignment into Git, including lock mode, `excludedPrincipals`, `excludedActions` and parameters. After retirement, anything not exported cannot be recovered.
2. **Convert the artifacts** (templates, resource groups, policy and role assignments) into Bicep. Publish them as versioned **template specs** (templates stored in Azure), which replace definition versions. Git is the source.
3. **Design one stack per subscription.** (A deployment stack manages a group of resources as one unit and can protect them.)
   - Put a management-group stack at the parent management group, deploying to its child subscription. Then subscription Owners cannot remove it.
   - Deny assignments are not supported at management-group scope itself. They are supported when a management-group stack deploys to a subscription.
   - With 120 stacks, you stay well within the limit of 800 stacks per scope.

   Match the lock modes:
   - **Read Only** becomes `denyWriteAndDelete`, with `applyToChildScopes`.
   - **Do Not Delete** becomes `denyDelete`.
   - Excluded identities: only up to five, so use groups, such as the platform pipeline group and the emergency-access (break-glass) group.
   - Copy the blueprint's excluded actions into the stack's excluded actions (up to 200).
4. **Take over resources without destroying them.** Run stack what-if against the existing resources. Accept only NoChange or Modify results. Use `actionOnUnmanage detachAll`, so nothing is deleted while you take over.
5. **Switch each subscription in one run.**
   - **Order matters for Read Only.** Its deny assignment would block the stack's writes. So delete the blueprint assignment first. That removes the locks and keeps the resources. Then create the stack at once.
   - **The gap is short but real.** ARM caches role assignment details for up to 30 minutes. For critical subscriptions, add `CanNotDelete` management locks first. Remove them once the stack's deny assignments appear.
   - **Do Not Delete allows writes,** so you can create the stack before you delete the assignment.
6. **Close the known gaps.** Deny settings protect only resources the stack manages directly. Moving a resource out of its resource group removes stack protection. The platform identity needs `Azure Deployment Stack Owner` to manage deny settings.
7. **Clean up.** Remove leftover blueprint identities and their Owner assignments. Finish all 120 subscriptions with a week to spare before 31 January.

```shell
# shape only - check the current az stack docs
az stack mg create \
  --name "lz-sub-0421" \
  --management-group-id "mg-agency-landingzones" \
  --deployment-subscription "<subscription-id>" \
  --location uksouth \
  --template-spec "<template-spec-version-id>" \
  --parameters @sub-0421.parameters.json \
  --action-on-unmanage detachAll \
  --deny-settings-mode denyWriteAndDelete \
  --deny-settings-apply-to-child-scopes \
  --deny-settings-excluded-principals "<pipeline-group-id> <break-glass-group-id>"
```

**3. Key trade-offs**

- **Delete first, then create the stack** leaves a gap of minutes per subscription with no protection. Stack first works only for Do Not Delete. Temporary management locks close the gap, but they also block real changes.
- **`denyWriteAndDelete`** matches Read Only, but it forces every change through the pipeline. Without a working break-glass group, you can lock yourself out, just as with Blueprints.
- **Template specs** add versioned artifacts with RBAC. With good Git versioning, stacks can deploy straight from Bicep.
- **"Export plus standard locks"** is acceptable, says Learn, only for tenants that will be shut down soon.

#### Follow-up question and quick answer

> **Follow-up:** Can we just let the switch-off happen and rely on Azure Policy instead of locks?
>
> **Quick answer:** Policy and locks protect different things. Policy decides what a resource may look like, and `denyAction` can block delete calls. Neither stops an Owner from changing a compliant value to another compliant value. Deny settings do. Use policy for rules across all resources, and stacks to protect specific resources.

> 🔗 **Go deeper:** [Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when) · [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings) · [A deployment stack with deny settings for the hub](#az-governance-policy/h-a-deployment-stack-with-deny-settings-for-the-hub)

### Q930. AzureRM 5.0 upgrade across 200 workspaces

> **Scenario.** A manufacturer upgrades to AzureRM 5.0. First runs in new subscriptions fail with unregistered resource provider errors, and a removed old resource type stops `terraform plan` in 30 modules. In what order do you make a big provider upgrade across 200 workspaces without stopping delivery?

> **The idea:** A major upgrade changes defaults and removes old types. Fix and test a small group first, then move in waves.

#### Architectural answer

**1. Root cause / core challenge**

The scenario's facts are correct. AzureRM 5.0 became GA on 28 July 2026, and 5.16.0 was released on 3 December 2026. Two of its breaking changes explain both problems.

- **Provider registration** (turning on an Azure service type in a subscription).
  - `resource_provider_registrations` now defaults to `none` instead of `legacy`. `skip_provider_registration` has been removed.
  - 4.x tried to register about 60 resource providers each time it started. This hid how few a new subscription really has.
  - Old subscriptions still work because 4.x registered them long ago. New ones fail at apply with `MissingSubscriptionRegistration` or `NoRegisteredProviderFound`.
  - A provider block that still sets `skip_provider_registration` fails because that argument is gone.
- **Removed resource types.**
  - Examples are `azurerm_app_service`, `azurerm_app_service_plan`, `azurerm_function_app`, the `azurerm_postgresql_server` family and `azurerm_redis_enterprise_cluster`. The new form of the last one is `azurerm_managed_redis`.
  - Code that declares one, or a state that still holds one, cannot run a plan on 5.x.

There are also quieter changes:

- Stronger checking of locations and resource providers is now off by default. So a wrong region fails at apply instead of at plan.
- The `enhanced_validation` block moved inside `features`, and `ARM_PROVIDER_ENHANCED_VALIDATION` was removed.
- Preflight checking during `plan` must be turned on, and covers only a few resource types.

**How to prove it:**

- On a new subscription, run `az provider list` filtered to `NotRegistered`.
- Scan all 200 workspaces' lock files, `terraform state list` output and module sources for removed types and removed arguments.

**2. Production architectural fix**

1. **Unblock today without stopping releases.**
   - The 30 broken workspaces go back to their last 4.x lock file. Work continues on 4.x.
   - New subscriptions get their resource providers registered by **subscription vending** (the automated process that creates subscriptions). The platform team owns it. Each workspace's identity does not do this.
   - Where vending cannot do it yet, `resource_providers_to_register` lists exactly what that workspace needs. Each resource's documents name the providers it uses.
   - Use `legacy` only for a short time. It needs register rights on the subscription.
2. **List and rank.** Use a script, not a spreadsheet. For each workspace, record:
   - its provider version;
   - any removed types in code or state;
   - removed arguments and environment variables;
   - which of its resources the upgrade guide lists under "Breaking Changes in Resources", for example `azurerm_application_gateway` and `azurerm_api_management`.

   Rank workspaces by how much damage a mistake could do.
3. **Move off removed types while still on 4.x.** In the last 4.x release, the old type still exists, so you can move without destroying anything:
   - add the new resource with an `import` block;
   - make Terraform forget the old address with a `removed` block (`destroy = false`);
   - accept only a plan that shows imports and forgets, with nothing destroyed or created.

   On 5.x the old type is gone, so do this first.
4. **Make shared modules work on both major versions.** During this time, limit modules to `>= 4.x, < 6.0`, and release them as a new major module version. Each root module's lock file decides when it moves. So no module release forces everyone to upgrade at once.
5. **Upgrade in rings (groups) with automated pull requests.**
   - **Order:** test (canary) non-production workspaces, then other non-production, then low-risk production. Shared platform states (connectivity, identity) go last.
   - **Each pull request:** updates the lock file and runs `init -upgrade`. It passes only if `plan -detailed-exitcode` returns 0.
   - **Any difference** goes to the owner for review.
   - A dashboard tracks every workspace against a deadline.
6. **Protect the future.**
   - Pin provider versions with `~>`.
   - Make CI fail on deprecation warnings, so you see the next major version's removals months early.
   - Keep explicit provider registration as the normal way.

```hcl
# shape only - check the AzureRM 5.x docs
provider "azurerm" {
  features {
    enhanced_validation {
      locations          = true # restore 4.x plan-time checks
      resource_providers = true
    }
  }
  resource_provider_registrations = "none"
  resource_providers_to_register  = ["Microsoft.Network", "Microsoft.Web"]
}

# step 3, on the last 4.x release, before the 5.x bump
removed {
  from = azurerm_app_service.api
  lifecycle { destroy = false }
}
import {
  to = azurerm_linux_web_app.api
  id = "/subscriptions/.../resourceGroups/rg-api/providers/Microsoft.Web/sites/app-api"
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Registration in vending | Workspaces need few rights. One owner. | Vending must track which providers teams need |
| Temporary `legacy` registration | Fast unblock | Wide registration rights, and provider lists that are no longer updated |
| Change types while on 4.x | Nothing destroyed and recreated | Two pull requests per workspace instead of one |
| Upgrade in rings, one workspace at a time | No freeze | Two major versions run side by side for weeks, and modules must support both |

#### Follow-up question and quick answer

> **Follow-up:** How long can workspaces safely stay on 4.x?
>
> **Quick answer:** Check HashiCorp's current support statement for 4.x. Do not assume fixes will continue. The practical limit usually comes first: new Azure features and API versions arrive only in 5.x. Set a deadline about three months away, and treat staying on 4.x as an exception with a named owner.

> 🔗 **Go deeper:** [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock) · [Azure Verified Modules](#az-iac/h-azure-verified-modules) · [Repository structure](#az-iac/h-repository-structure)

### Q931. Root management group deny breaks deployments

> **Scenario.** A platform team sets a deny policy requiring private endpoints on every storage account at the root management group. Within an hour, three teams' releases fail, including a function app whose host storage cannot comply, and a major incident opens. How should guardrails be rolled out so nobody is surprised?

> **The idea:** A deny rule applies to every create and update. Report first, then block, and widen the scope in steps.

#### Architectural answer

**1. Root cause / core challenge**

The rule was sensible. But it went from nothing to "block everywhere" in one step. Three features of `deny` turned that into an incident:

- **It runs on every create or update, not only on new accounts.** Existing storage accounts just become non-compliant (not following the rule). But any template that writes one, even to change a tag, now fails with `RequestDisallowedByPolicy`. So the failures follow deployments, not workloads.
- **It can only check the request it sees.** A private endpoint is a separate resource, usually created after the account. So a deny cannot check that one "exists". In practice the rule checks something like `publicNetworkAccess`.
- **Some workloads cannot follow the rule at all.** Learn says clearly that a function app on the Consumption plan cannot use a storage account with network rules. That team's only way out was to change plan ([Q21](#sa-m01/h-q21-private-only-function-app-build-order)).

Assigning at the root (top level) meant no first group, no pilot and no audit (report-only) phase. The assignment also had no `nonComplianceMessages`. So the errors did not say what to do or whom to ask.

**How to prove it:**

- Activity Log `Policy` deny events carry the assignment ID.
- Deployment errors show `RequestDisallowedByPolicy`.
- The compliance view lists every non-compliant account before anyone deploys it again.

```mermaid
flowchart LR
  A["Audit in sandbox<br/>resource selector"] --> B["Audit everywhere<br/>compliance report"]
  B --> C["Fix or exempt<br/>with expiry"]
  C --> D["Deny in sandbox"]
  D --> E["Deny in non-prod"]
  E --> F["Deny in prod"]
  G["Health and compliance<br/>gate per ring"] --> D
  G --> E
  G --> F
```

**2. Production architectural fix**

1. **Reduce the harm, but do not delete the rule.** Set the assignment's `enforcementMode` to `DoNotEnforce`, or override its effect to `Audit`. Learn says `DoNotEnforce` stops blocking and stops the deny entries in the Activity Log. Compliance is still checked. So you keep the data you need for the rollout. Make the change through the policy pipeline, then run the three failed deployments again.
2. **Measure before you block.** Export the non-compliant accounts by subscription and owner. Each one gets a plan:
   - move to the recommended pattern (paved road);
   - change the design (the function app moves to Flex Consumption or Premium);
   - or take a **waiver** (approved exception) with `expiresOn`.
3. **Roll out in rings (groups).** Learn's safe-deployment advice does this with one assignment at the top:
   - Narrow it with `resourceSelectors`, and set the effect to `Audit` through `overrides`.
   - Widen the selector ring by ring. Check compliance and app health at each step.
   - Then switch to `Deny`, starting again with the least important ring.

   Learn's example rings are regions. If your rings are teams, use management-group rings (sandbox, non-prod, prod). A newer option is the `Enroll` enforcement mode: subscriptions choose to join through enrollment resources. Its documented API version is a preview, so check its status first.
4. **Make it possible to comply before you require it.** Release a storage module with the private endpoint, the DNS zone group and `publicNetworkAccess` disabled. Add a working example of a private function app, and a clear way to ask for an exemption.
5. **Tell people the change is coming.** Add `nonComplianceMessages` that link to the module and the exemption form. Publish a policy change log with dates. Announce the audit period, for example 30 days (illustrative).
6. **Protect the policy pipeline itself.** Every policy change gets a pull request, an owner and a ring plan. CI fails any new `deny` at root level with no audit phase. A canary (test) subscription deploys the standard templates every night against the enforced policies.

```json
{
  "properties": {
    "policyDefinitionId": "<definition-id>",
    "enforcementMode": "Default",
    "resourceSelectors": [{
      "name": "Ring0",
      "selectors": [{ "kind": "resourceLocation", "in": ["uksouth"] }]
    }],
    "overrides": [{ "kind": "policyEffect", "value": "Audit" }],
    "nonComplianceMessages": [{ "message": "Use the storage-private module. Exemptions: see the platform wiki." }]
  }
}
```

The property names come from the Learn assignment structure. Treat the values as shape only.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Audit first, then deny in rings | No surprise outages. Real data before you block. | The gap stays open for weeks |
| Deny at root on day one | Closes the gap fastest | Breaks teams, and leads to broad exemptions |
| `DoNotEnforce` as the rollback | Keeps compliance data | Easy to forget. Give it an owner and an end date. |
| Ready-made modules (paved road) | Following the rule becomes the default | The platform team must build and support them |

#### Follow-up question and quick answer

> **Follow-up:** Why not use `deployIfNotExists` to create the private endpoints automatically?
>
> **Quick answer:** A private endpoint needs a subnet, a DNS zone group and network rights in every spoke. The identity that does the fixing would hold those rights everywhere. It also hides a design decision that belongs to the team. Keep DINE (deployIfNotExists) for diagnostics and tags. Handle network design with modules and audit, then deny.

> 🔗 **Go deeper:** [Rolling out and replacing](#az-governance-policy/h-rolling-out-and-replacing) · [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline)

### Q932. Exemption governance behind 98 percent compliance

> **Scenario.** A retail bank's Azure Policy dashboard shows 98% compliance. An auditor finds 1,700 exemptions, 400 of them with no expiry, including one freeing a whole subscription from the block on public storage. How do you control exemptions so the score means something?

> **The idea:** Exempt resources count as passing. A high score means little unless exemptions have owners, reasons and end dates.

#### Architectural answer

**1. Root cause / core challenge**

The score counts exemptions (approved exceptions) as passes. Learn's formula is:

`(compliant + exempt + unknown + protected) / (compliant + exempt + unknown + non-compliant + conflicting + error + protected)`

So every exemption raises the percentage. Summing up adds more confusion. A resource that is exempt from one policy and compliant with the other nine shows as **compliant** for the initiative (the group of policies).

There are three governance failures underneath:

- **No end date.** `expiresOn` is optional. Without it, a "temporary" waiver lasts forever. When an end date passes, Learn says the exemption object stays "for record-keeping" but is no longer applied. So old ones also pile up.
- **Too broad.** The subscription-level exemption turns off the public-storage deny for every current and future account in that subscription. That is a switched-off control, not an exception.
- **Too easy to create.** Creating an exemption needs `Microsoft.Authorization/policyExemptions/write` on the scope, plus `exempt/action` on the assignment. Owner, Resource Policy Contributor and Security Admin all have these. So teams can approve their own exceptions.

**How to prove it:** for exempt resources, Learn shows `complianceSubState`. This is the state the resource *would* have without the exemption. Query it in Resource Graph and calculate the honest score.

```kusto
// shape only - check the current docs
policyresources
| where type == "microsoft.authorization/policyexemptions"
| extend category = tostring(properties.exemptionCategory),
         expires = todatetime(properties.expiresOn),
         level = iff(id contains "/resourcegroups/", "rg or resource",
                 iff(id contains "/subscriptions/", "subscription", "mg"))
| summarize n = count() by category, level, noExpiry = isnull(expires)
```

**2. Production architectural fix**

1. **Close the open door first.** List the storage accounts under the subscription waiver that would be non-compliant. Replace the waiver with exemptions on named resources, or narrow it with `resourceSelectors`. Give each one an `expiresOn`, for example 30 days (illustrative), and an owner.
2. **Report two numbers.** Show the dashboard figure and the figure without exemptions, using the substate, split into waiver and mitigated. Treat waivers as **accepted risks** that go into the risk register (the official list of risks). Do not count them as compliance.
3. **Write rules for each category:**
   - A **waiver** must have an `expiresOn`, with a maximum length, for example 90 days for deny policies on critical controls (illustrative). Its `metadata` holds `requestedBy`, `approvedBy`, `riskOwner` and `ticketRef`.
   - A **mitigated** exemption names the other control that covers the risk. A scheduled check confirms that this control still exists.
   - **Scope:** a subscription or management group needs approval from security architecture. Never on a critical deny.
   - **Exemptions for certain people** (`userPrincipalId` or `groupPrincipalId` selectors) are for emergency (break-glass) use only.
4. **Manage exemptions as code.** Remove `exempt/action` from teams. Only the governance pipeline's identity creates exemptions, from a Git folder. Security reviews them, never the person who asked. CI rejects any file without an end date, metadata or an allowed scope.
5. **Find bypasses.** Alert on any Activity Log `policyExemptions/write` not made by the pipeline identity. Check `notScopes` exclusions too. They hide resources completely, so these do not even show as exempt.
6. **Run the lifecycle:**
   - A weekly job warns owners 14 days before an end date (illustrative).
   - Deleting expired objects is optional, as Learn suggests. Keep the Git history as evidence.
   - A quarterly review ranks the policies with the most exemptions. A policy with 300 exemptions is usually the wrong policy, or one with no ready-made way to comply ([Q931](#sa-m19/h-q931-root-management-group-deny-breaks-deployments)).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Required end date | Waivers come back for review | Renewal work. With short terms, owners approve renewals without thinking. |
| Exemptions only through the pipeline | Separate duties and a record for audit | Slower during an incident. Keep an emergency route. |
| Honest score shown | Leaders see the real risk | The headline number drops, maybe a lot |
| Narrow scopes | Little is affected | More exemption objects to manage |

#### Follow-up question and quick answer

> **Follow-up:** A team says its mitigated exemption is fine because a firewall blocks public access. How do you make sure that stays true?
>
> **Quick answer:** Record the control as a resource ID and rule name in the exemption metadata. A scheduled check confirms that the rule still exists and still applies, and alerts if it changes. If the check fails, the exemption becomes a waiver with a short end date.

> 🔗 **Go deeper:** [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) · [Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take)

### Q933. PCI change evidence chain from Git to Azure

> **Scenario.** A card payment start-up's security assessor (QSA) asks for proof about every change to the card data environment over 12 months. Each must be reviewed, tested and approved. It must also show no changes outside the pipeline. What does your proof look like across Git, pipelines, Activity Log, Azure Policy and deployment stacks?

> **The idea:** An auditor wants proof of what changed and that nothing else did. Link records with shared IDs and compare them.

#### Architectural answer

**1. Root cause / core challenge**

The QSA (Qualified Security Assessor, the PCI auditor) asks two different things:

1. **Proof of what happened.** Each change meets PCI DSS 6.5.1: a reason, a security impact, written approval, testing, and a way back to a secure state.
2. **Proof of what did not happen.** Nothing changed in any other way.

The first needs **shared IDs** that link records across systems. The second needs **completeness**. You compare every management change (control-plane write) in the CDE (cardholder data environment) with the identities that are allowed to make it. Most teams fail on the second, for four reasons:

- **Short default keeping times.** Activity Log: 90 days. Azure DevOps auditing: 90 days, off by default, still marked public preview. Resource Graph changes: 14 days. PCI 10.5.1 needs 12 months of logs, with the latest three months available at once. So export from day one.
- **A diagnostic setting on the management group is not enough.** Learn notes that subscription events without the `hierarchy` property do not reach it. Keep a setting on each CDE subscription.
- **The Activity Log does not cover everything.** It is not a sign-in log. It does not show data-plane changes such as Key Vault secrets or SQL database structure. Those need resource logs.
- **Permanent write access** turns "nobody changed it" into a hope.

```mermaid
flowchart LR
  WI["Work item<br/>reason, impact"] --> PR["Pull request<br/>reviewer not author"]
  PR --> RUN["Pipeline run<br/>tests, what-if"]
  RUN --> APP["Environment approval"]
  APP --> STK["Deployment stack<br/>deny write and delete"]
  STK --> ARM["Azure Resource Manager"]
  ARM --> LOG["Log Analytics<br/>12 months"]
  ARM --> IMM["Storage Account<br/>immutable copy"]
  LOG --> DET["Daily out-of-band query"]
  DET --> REG["Exceptions register"]
```

**2. Production architectural fix**

1. **Git (reason and review):**
   - A protected `main` branch. A pull request template that asks for the work item, security impact and undo plan.
   - A reviewer who is not the author, with CODEOWNERS for CDE folders.
   - The merge commit SHA (its ID) becomes the change ID.
2. **Pipeline (testing and approval):**
   - One service connection with workload identity federation (sign-in without stored secrets) per CDE environment.
   - Approvals and checks on the environment.
   - Saved files for each run: unit and policy test results, the what-if or plan output, and the approver's identity and time.
   - The deployment or stack name includes the run ID and SHA, so the Azure record points back to the run.
3. **Deployment stacks (prevention):** Deploy the CDE as stacks with `denyWriteAndDelete`, and `applyToChildScopes` where it fits.
   - You can exclude at most **five** identities. So exclude two groups: the pipeline identities, and an emergency-access (break-glass) group turned on through PIM.
   - Learn warns that deny settings cover only management (control-plane) actions on resources that the stack creates directly.
4. **Azure Policy (current state):** Enforce CDE base rules with deny and `deployIfNotExists`. Keep compliance snapshots. Show Defender for Cloud's PCI DSS view (check which version your tenant offers).
5. **Keeping the records:**
   - Every CDE subscription sends its Activity Log to Log Analytics, kept at least 12 months. Sending it in is free. You pay for keeping it beyond 90 days.
   - A copy goes to storage with a time-based immutability policy (nobody can change or delete it).
   - Turn on Azure DevOps auditing and stream it out. Key Vault and SQL audit logs go to the same workspace.
6. **Proof that nothing else changed:** a daily query (10.4.1 asks for daily review of security logs) lists CDE writes by anyone except the pipeline identities. Every row must match an emergency-access ticket and a follow-up pull request within days. If not, it is an incident.

```kusto
// shape only - check the current docs
let allowed = dynamic(["<pipeline-identity-object-id>"]);
AzureActivity
| where SubscriptionId in ("<cde-subscription-id>")
| where CategoryValue == "Administrative" and ActivityStatusValue == "Success"
| extend oid = tostring(parse_json(Claims)["http://schemas.microsoft.com/identity/claims/objectidentifier"])
| where oid !in (allowed)
| project TimeGenerated, Caller, oid, OperationNameValue, _ResourceId, CorrelationId
```

7. **The monthly evidence pack:**
   - A random sample of changes, each traced from the work item to the Activity Log correlation ID.
   - The list of exceptions, with every row closed.
   - Proof that log keeping and audit streaming ran without gaps. PCI 10.7 expects you to detect failures of logging controls.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stacks with deny settings | Prevents changes, not just detects them | Five-identity limit. Stops fixes made by hand in the portal. |
| 12 months in Log Analytics | Fast queries for the QSA | Charges for keeping data beyond 90 days |
| A copy in unchangeable storage | Shows any tampering | A second store to run and watch |
| Emergency access, checked afterwards | Incidents can still be fixed | Needs discipline to close every row |

#### Follow-up question and quick answer

> **Follow-up:** How do you show that nobody changed the pipeline itself to skip the tests?
>
> **Quick answer:** The pipeline YAML is in the same protected repository, so changes to it go through the same reviewed pull requests. Add a required-template check on the CDE environment, so only runs that use the approved template can deploy. The template version recorded on each run is your proof.

> 🔗 **Go deeper:** [Approvals and the pipeline shape](#az-iac/h-approvals-and-the-pipeline-shape) · [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings) · [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide)

### Q934. EU residency claim beyond allowed locations

> **Scenario.** An EU government client must prove its data stays in the EU. The allowed-locations policy passes, but the auditor asks about Front Door, Entra ID, Defender for Cloud, Log Analytics, backups and support diagnostics. How do you state the data location claim honestly, and what proof will a regulator accept?

> **The idea:** Where resources are and where data flows aren't the same. State the claim only for what you can show.

#### Architectural answer

**1. Root cause / core challenge**

The **Allowed locations** policy checks only the `location` property. The built-in definition also skips resource groups, B2C directories and `global` resources. It says nothing about services with no region, the Entra tenant (not an ARM resource), or data that Microsoft processes to run the service.

Residency (where data stays) depends on **where data flows**, not where resources are. Microsoft's promise is the **EU Data Boundary (EUDB)**. It covers EU **and EFTA** countries. So datacentres in Norway and Switzerland count. If the regulator means the EU only, choose regions to match.

Here is what the EUDB pages say about each item the auditor raised:

| Item | What the documents say |
|---|---|
| Front Door and CDN | **Excluded.** Worldwide edge caching and routing mean "not all traffic will stay" inside. |
| Entra ID | Included if the tenant was created with an EU location. Some data still leaves (sign-in logs for incident checks, fraud IPs published worldwide). |
| Defender for Cloud | Excluded, with limited transfers to the US. EU resource data is stored in the EU if the tenant is set up there. |
| Log Analytics | Regional: data stays in the workspace's geography. Application Change Analysis is stored globally for now. |
| Backups | In the vault's region. Geo-redundant vaults copy to the paired region, so check the pair. |
| Support diagnostics | Professional Services Data (support data) is stored in the EUDB only if ARM's data boundary is set to EU. Case titles and escalated cases may still be stored outside, and engineers may access data remotely. |

Every service also sends some data out for security operations, network transit and limited directory data. Previews and free trials are not in the EUDB at all.

**2. Production architectural fix**

1. **List data flows, not resources.** For each service, record the type of data and where it is stored and processed. Also record which EUDB exception applies, and the legal basis for any transfer. This becomes an appendix to the DPIA (privacy risk assessment).
2. **Change the design where a flow is excluded:**
   - Replace Front Door with a regional Application Gateway WAF and DDoS Network Protection in EU regions. Or keep Front Door only for public content with no personal data, with caching off for personal data.
   - Use ZRS or LRS backup vaults (copies stay in one region), or GRS only where the paired region is inside the boundary.
   - Put Sentinel and Log Analytics in EU workspaces.
   - Block preview services in subscriptions that hold personal data.
3. **If you can start fresh, use the data boundary for the whole tenant.** An ARM data boundary of `EU` stores Professional Services Data in the EUDB and limits deployments to EUDB regions. It can only be set on a **new, empty** tenant. It can never be removed, and subscriptions cannot move in or out. For a programme that is still being built, a new tenant is worth it.
4. **Control support access.** Turn on Customer Lockbox, so Microsoft engineers need your approval before they access customer data. Keep personal data out of support case titles and attachments.
5. **Policy as a second line of defence:**
   - allowed locations for resources and resource groups;
   - a deny on resource types with no EU option (such as `Microsoft.Cdn/profiles`) in personal-data subscriptions;
   - a nightly export of every `global` resource.

```shell
# shape only - check the current docs
az data-boundary show-tenant --default default
az graph query -q "resources | where location =~ 'global' | summarize count() by type"
```

**What a regulator accepts:** a limited, exact statement, not "everything stays in the EU". For example: customer data for these listed services, both stored and processed, stays in these EU regions, under Microsoft's EUDB promise, with these named exceptions and other protections. Support it with:

- the contracts (Product Terms and the DPA);
- a dated copy of the EUDB pages (they change);
- exports of your settings, and Lockbox logs.

Review it whenever Microsoft updates its transfer lists.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Regional edge instead of Front Door | Data stays inside the boundary | Slower for users far away. You build your own failover across regions. |
| A new tenant with an EU data boundary | The strongest technical proof | Migration work. Cannot be undone. |
| LRS or ZRS backups | No copy across borders | No restore in another region |
| Limited claim with named exceptions | Survives an audit | A harder talk with leaders |

#### Follow-up question and quick answer

> **Follow-up:** Microsoft engineers outside the EU may access data remotely. Does that break the claim?
>
> **Quick answer:** Only if the claim hides it. Remote access counts as a transfer, even though the data stays where it is. The EUDB pages describe it, with secure admin workstations and no storage that keeps data. Name it in the claim, require Customer Lockbox approval, and include the Lockbox logs in the evidence.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q180. Routing EU tenants to EU regions only](#sa-m04/h-q180-routing-eu-tenants-to-eu-regions-only)

## Supply chain, pipeline secrets and GitOps (Q935–Q942)

The **supply chain** is everything that goes into building your software. These cases cover build agents, secrets, images and GitOps.

### Q935. Shared build agents with Contributor everywhere

> **Scenario.** A platform team runs one pool of its own build agents whose VM identity is Contributor on every subscription. A hacked package in one team's build script uses the agent's token to create crypto mining VMs in another team's subscription. How do you separate agents by trust area, limit their rights and spot token misuse?

> **The idea:** Any code on a build machine can use that machine's identity. Separate agents by trust and give each few rights.

#### Architectural answer

**1. Root cause / core challenge**

A VM's managed identity belongs to the **machine**, not to a pipeline. Any process on the build agent (the machine that runs pipeline jobs) can ask the local identity endpoint for a token. That includes the job, its build script, or a library's install script.

Learn says it directly: anyone who can run code on a resource has every permission of the identities assigned to it.

So the Azure DevOps controls were never used. Approvals, pipeline permissions and checks protect **service connections**, and the harmful package did not need one.

Three design choices made the damage much bigger:

- **One pool (group of agents) for everyone.** So every team's libraries ran on the same machines.
- **Contributor on every subscription.** So one identity could create anything anywhere.
- **Agents reused between jobs.** A long-lived agent lets malware stay for the next team's job. Microsoft's own Managed DevOps Pools advice recommends **Fresh agent every time** "as a defense against supply chain attacks".

It also looked normal, because this identity created resources every day.

**How to prove it:**

- In the affected subscription's Activity Log, find `Microsoft.Compute/virtualMachines/write` with the agent identity as caller.
- Note the caller IP.
- Match the time to that agent's job history.
- Compare the lockfile (the exact list of library versions).

**2. Production architectural fix**

**Contain:**

1. **Remove the role assignments themselves**, not group memberships. Learn says group information travels inside managed identity tokens, which the platform caches for about 24 hours. So a membership change can take hours. Removing the assignment takes effect much sooner (allow a few minutes).
2. **Clean up.** Take snapshots of the mining VMs for investigation, then delete them. Check 90 days of writes by the identity for anything left behind to get back in (persistence): role assignments, identities, federated credentials, VM extensions, automation accounts.
3. **Rebuild every agent from a clean image.** Rotate anything the identity could read. Block the package version in your Azure Artifacts upstream feed.

**Separate by trust zone (groups that trust each other):**

4. **Separate pools.** Use Managed DevOps Pools, one per team or trust zone, and keep build apart from deploy:
   - **stateless** agents (fresh each job, the default);
   - limited to named projects, because by default a pool serves every project in the organisation;
   - pipelines approved one by one, with open access off;
   - pull-request builds on a pool with **no identity** and no path to private networks.
5. **Limit the identities:**
   - Build pools have no managed identity.
   - Deployments use one workload identity federation service connection per environment, with approvals ([Q900](#sa-m18/h-q900-build-agents-running-as-a-departed-engineer), [Q896](#sa-m18/h-q896-pull-request-subject-reached-production)).
   - If a deploy pool needs a machine identity, for example to reach private endpoints, give it a user-assigned identity. Limit it to that team's resource groups, with no `Microsoft.Authorization/*/write`.
6. **Limit the network.** Agents send traffic out through Azure Firewall, with an allow list of package feeds and Azure DevOps addresses. This blocks mining pools and gives agents known outgoing IPs. Add lockfiles, an internal feed, and a minimum age for new package versions.

**Find misuse:**

7. **Defender for Cloud:** Defender for Resource Manager flags suspicious management actions and calls from harmful IPs. Defender for Servers can alert on mining behaviour on protected VMs (check your plan).
8. **Policy and budgets as a backup:** allow only certain VM sizes and locations in subscriptions that do not run servers, plus budget and quota alerts.
9. **Write your own alert rules.** Alert when an agent identity:
   - writes to a subscription outside its zone;
   - creates VMs or role assignments;
   - or calls Azure (ARM) from an IP that is not one of the agents' outgoing IPs. This last sign suggests a stolen token used somewhere else.

```kusto
// shape only - check the current docs
let agentIds = dynamic(["<agent-identity-object-id>"]);
let agentEgress = dynamic(["<agent-nat-public-ip>"]);
AzureActivity
| where TimeGenerated > ago(1h)
| extend oid = tostring(parse_json(Claims)["http://schemas.microsoft.com/identity/claims/objectidentifier"])
| where oid in (agentIds)
| where OperationNameValue has_any ("virtualMachines/write", "roleAssignments/write")
     or CallerIpAddress !in (agentEgress)
| project TimeGenerated, SubscriptionId, OperationNameValue, CallerIpAddress, _ResourceId
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| A pool per trust zone | An attack stays in one zone | More pools, images and machines to run |
| Stateless agents | Nothing stays between jobs | Slower builds, with no saved caches |
| Federation connections instead of an agent identity | Limited, approved tokens per pipeline | Every deploy pipeline must be moved |
| Outgoing allow list | Blocks mining and data theft | A new feed breaks builds until the list is updated |

#### Follow-up question and quick answer

> **Follow-up:** A federation service connection still gives the build script a token during the deploy job. What stops the same attack?
>
> **Quick answer:** The token is limited to that environment, and is given only after the environment's approval and checks. Run deploy jobs from a reviewed template that does not install packages. Build in a job with no identity, and deploy the result in a separate job.

> 🔗 **Go deeper:** [Build isolation: the control that would have made Monday boring](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring) · [Dependencies: lockfiles, pinning, install scripts and age gates](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates) · [The first hour of a supply-chain incident](#sec-devsecops/h-the-first-hour-of-a-supply-chain-incident)

### Q936. Base64 connection string in 18 months of logs

> **Scenario.** An insurer finds a production SQL connection string in 18 months of Azure DevOps build logs. This happened because a script printed a base64 version of a secret that masking did not recognise. How do you contain it, decide to delete or keep logs for audit, and redesign so pipelines never hold long-lived secrets?

> **The idea:** Masking only replaces exact text. An encoded secret slips through, so avoid long-lived secrets in pipelines.

#### Architectural answer

**1. Root cause / core challenge**

Masking (hiding secrets in logs) only replaces text. It does not understand the text. The agent replaces the exact values registered as secrets with `***`. Learn says Azure Pipelines "never" masks parts of a value. A changed form of a value is masked only if a script registers it with `task.setsecret`, and only "from this point forward".

Base64 (a way to write data as other characters) of the password is a different string. So every run of that script wrote a working password into a log. Anyone who could read the pipeline could open it.

The deeper fault is that a pipeline had a long-lived production password at all. Masking is only a best effort: the documents say it "isn't foolproof". You cannot rely on it.

**How to prove how far it went:**

- Get the logs of every run that uses the variable group through the REST API. Search for the plain, base64 and URL-encoded forms.
- List who could read those pipelines during the 18 months, and assume all of them saw it. Check if your audit stream records log reads at all.
- Query SQL auditing for that login from unexpected client IPs or application names.

**2. Production architectural fix**

**Contain it (hours):**

1. **Stop the password without an outage.** Create a second login with the same roles. Put it in Key Vault. Move the applications to it. Then disable the leaked login. Keep it disabled, not deleted, so it stays available for investigation.
2. **Treat it as a security incident.** Check whether network rules let an outsider reach the server. The data protection officer decides about notifying people, based on that evidence.
3. **Find every copy:** agent work folders, copies sent to the SIEM (security log system), downloaded logs, text pasted into tickets.

**Delete or keep the logs:**

4. Azure DevOps cannot edit out text inside a log. Deleting a run removes its logs, build outputs, test results and details. Runs that are kept forever, or held by leases (locks), must be released before you can delete them. If you delete first, you destroy change evidence that an insurer must keep. Once the login is disabled and a test login fails, the logged string is no longer a working password. It still shows the server and login name. So:
   - export the affected runs, with hashes, to a Blob container that cannot be changed, under legal hold, which only security and audit can read;
   - record the decision, with compliance approval;
   - then delete the runs from Azure DevOps, so the wide project audience no longer sees them.

**Redesign so there is nothing to leak:**

5. **Applications use managed identities.** Turn on Microsoft Entra-only authentication, which blocks all SQL username and password logins. Check its limits first. For example, it does not support elastic jobs or SQL Data Sync.
6. **Pipelines use workload identity federation service connections** (GA February 2024). Any connection still on the Azure DevOps issuer must move to the Entra issuer before **1 July 2027**. Database migration jobs get a short-lived Entra token, not a password.
7. **For secrets that must stay,** such as a third-party API key:
   - use a variable group linked to Key Vault;
   - pass secrets as environment variables, never on the command line;
   - call `task.setsecret` before any script encodes or changes a value;
   - do not store structured data as a secret.
8. **Guardrail:** a scheduled job scans new run logs for known secret formats and random-looking (high-entropy) strings. It pages security when it finds one.

```yaml
# shape only - check the current AzureCLI@2 docs
- task: AzureCLI@2
  inputs:
    azureSubscription: sc-claims-prod-wif   # federated, no secret
    scriptType: bash
    scriptLocation: inlineScript
    inlineScript: |
      T=$(az account get-access-token \
        --resource https://database.windows.net/ \
        --query accessToken -o tsv)
      echo "##vso[task.setvariable variable=SQL_TOKEN;issecret=true]$T"
- script: ./run-migrations.sh        # reads the token from env
  env:
    SQL_TOKEN: $(SQL_TOKEN)
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Two logins, then disable one | No outage during rotation | A short time with two working passwords |
| Export, then delete runs | Evidence kept, exposure removed | Evidence is now outside Azure DevOps and needs its own access control |
| Entra-only SQL | No password left to leak | You lose some features. Every client must support Entra tokens. |
| Log scanning | Catches the next encoding trick | False alarms to tune |

#### Follow-up question and quick answer

> **Follow-up:** A harmful pipeline author can still print the federated token. Have you just moved the problem?
>
> **Quick answer:** Partly. But the token expires quickly, has only that identity's rights, and leaves Entra sign-in logs you can watch. Put production deployments behind environment approvals and branch checks. Then the time window and the possible damage are far smaller than with an 18-month-old password.

> 🔗 **Go deeper:** [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q937. Typosquatted base image and signed-only AKS

> **Scenario.** A bank's AKS clusters must run only images its own pipeline built. A team pulled a fake look-alike public base image that sends data out. How do you design signing with Notation, build origin proof, controlled import into Azure Container Registry and admission checks, so unsigned images never run?

> **The idea:** A signature shows who built an image, not what went into it. Control which base images may enter the build.

#### Architectural answer

**1. Root cause / core challenge**

The rule "only images our pipeline built" was followed. The pipeline built this image. But its `FROM` line named a public repository that differs from the real one by one character. This trick is called typosquatting (a fake name that looks like the real one).

Signing would not have caught it. A signature proves **who built** an image, not **what went into it**. Three controls were missing:

- **intake:** builds could download any public image;
- **provenance** (where something came from): nothing recorded or checked the base image's digest (fingerprint);
- **egress** (outgoing traffic): the pod could call the internet.

**How to prove it:**

- `git blame` on the Dockerfile.
- The image's layer history, or its SBOM (software bill of materials, a list of parts), shows the base digest.
- Azure Firewall or DNS logs show the outgoing calls.
- Registry logs list every image built on that base.

```mermaid
flowchart LR
  UP["Allow-listed upstreams<br/>MCR, verified publishers"] -->|"az acr import by digest"| BASE["Azure Container Registry<br/>base-images, scanned, signed"]
  PUB["Public registries"] -.->|"no egress from agents"| BUILD
  BASE --> BUILD["Release pipeline<br/>build, SBOM, provenance"]
  BUILD -->|"Notation sign"| PROD["Azure Container Registry<br/>prod repos and referrers"]
  KV["Key Vault<br/>signing certificate"] --> BUILD
  PROD --> GATE["Ratify and Azure Policy<br/>effect Deny"]
  GATE --> AKS["Azure Kubernetes Service"]
```

**2. Production architectural fix**

**Contain:**

1. Find every image whose layers include the fake base image's digest, and scale down the workloads that run them.
2. Block the destination at the firewall.
3. Rotate anything those pods could read: mounted secrets, and the identities behind any workload identity tokens.

**Controlled intake:**

4. A platform-owned intake pipeline brings outside images into a `base-images` repository. It uses `az acr import` **by digest**, only from approved sources. Import copies on the server, so no Docker program is needed. It needs the `Container Registry Data Importer and Data Reader` role.
5. Defender scans newly imported images, usually within a few hours. Then the platform signs the approved digests.
6. Build agents get **no access to public registries**, so a typing mistake fails the build instead of going live. A pipeline check also rejects any `FROM` that is not the internal registry.

**Sign and attest (add signed facts):**

7. The release pipeline signs with **Notation** (a signing tool). The key can be a Key Vault certificate (HSM-backed if policy demands it) or **Artifact Signing**, the new name of Trusted Signing. Artifact Signing manages the certificates and issues short-lived ones, so checkers need timestamping set up.
8. Attach the SBOM and a provenance statement (source commit, pipeline run, base digest) to the image as OCI referrers (linked files) with ORAS, and sign them too. Shape only: Azure Pipelines has no built-in SLSA (supply chain security standard) provenance, so you create the statement yourself. GitHub's artifact attestations became GA in June 2024. They give SLSA Build Level 2 provenance and need Enterprise Cloud for private repositories.

**Check when pods are admitted (admission):**

9. The **AKS Image Integrity** add-on is still in preview. Its page, updated May 2026, says it only audits (reports), supports only Notation, and should not be used with production registries. So for a bank, use the documented open-source way:
   - Ratify (an image checker), at least Helm chart 1.15.0 (Ratify 1.4.0);
   - workload identity so Ratify can access the registry and Key Vault;
   - a custom Azure Policy definition with effect **Deny**.

   Images outside a trust policy's `registryScopes` fail the check. Trust only the release certificate's `x509.subject`.
10. **Add the other controls on top:**
    - the built-in policy "Kubernetes cluster containers should only use allowed images", limited to your registry;
    - Defender gated deployment for vulnerabilities (known security holes);
    - outgoing traffic limited to named domains (FQDNs).

    Run everything in audit first, then deny one namespace at a time. Ratify's checks on the **content** of attestations are still changing. Check what the current checkers support before you rely on them.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Intake by digest | Typing mistakes and swapped tags cannot reach builds | New base images wait in a platform queue |
| Key Vault certificate | Full control of the key | You issue, rotate and expire certificates yourself |
| Artifact Signing | No certificate work | Timestamping, and you depend on the service |
| Ratify with Deny | Enforced today | You run and upgrade an open-source admission tool |

#### Follow-up question and quick answer

> **Follow-up:** The signing certificate is stolen. What happens to the 600 images already running?
>
> **Quick answer:** Remove that certificate from Ratify's trust store and add a new one. Then sign the known-good digests again, using the provenance in the registry. Running pods keep running, but new pods with only the old signatures are blocked. That is why the re-signing job must be practised and fast.

> 🔗 **Go deeper:** [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images) · [5. Azure Container Registry, locked down (Bicep)](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep) · [Q79. FQDN egress control for payment pods](#sa-m02/h-q79-fqdn-egress-control-for-payment-pods)

### Q938. Friday CVE across 900 images without SBOMs

> **Scenario.** A serious security flaw (CVE) in a logging library is announced on a Friday. A shop cannot say which of its 900 container images include it, because SBOMs (ingredient lists) were made but not stored or indexed. How do you make, store and search SBOMs in delivery, and how fast should you answer next time?

> **The idea:** An **SBOM** lists what's inside an image. It helps only if you can search it and link it to running systems.

#### Architectural answer

**1. Root cause / core challenge**

A CVE is a public ID for a security hole. An SBOM (software bill of materials, a list of parts) is useful only if three links work:

- **library to image digest:** which images contain the library;
- **digest to running workload:** where those images run;
- **workload to exposure:** which of those face the internet.

The retailer created the documents and then lost them. They stayed in build folders, or as pipeline files (artefacts). Azure DevOps deletes pipeline artefacts with the run when the keeping time ends, so many are gone.

Even the ones that remain are filed by build number, not by image digest. So nothing answers "where does this library run?".

The scanner does not fill the gap either:

- Defender's daily registry rescan covers only images pushed or pulled in the last 30 days, or running now in a monitored cluster.
- A new CVE appears only when it reaches the scanner's data feed.
- Libraries copied and renamed inside archives (shaded) can be missed by SBOMs built from package lists.

**How to prove it:** time the question. Take a known library and see how long it takes to answer "which digests, in which namespaces, facing the internet or not". If the answer is "days", the links do not exist.

**2. Production architectural fix**

**Friday (hours):**

1. **First use what you have.** Query Defender for Cloud's container findings for the CVE (Cloud Security Explorer or Azure Resource Graph). Rank them by attack path (the route an attacker would take), starting with internet-facing pods running vulnerable images.
2. **At the same time, check the rest by force.** List the digests running in each cluster and the newest digest of each ACR (Azure Container Registry) repository. Create SBOMs for them in many parallel jobs. 900 images is a few hours of compute, not a weekend.
3. **Protect the exposed services first** with the vendor's documented fix, limits on outgoing traffic and WAF rules for this type of attack. Then rebuild with the fixed version.

**Lasting design:**

4. **Create the SBOM at build time, from the built image** as well as the lockfiles, so shaded and operating system parts appear. Use SPDX or CycloneDX (standard formats). Microsoft's `sbom-tool` produces SPDX 2.2 or 3.0.
5. **Store it with the image.** Use `oras attach` to link it to the digest as an OCI referrer, and sign it with Notation. ACR supports the OCI Referrers API, except on registries encrypted with CMK, where ORAS uses a tag naming scheme instead. `oras copy -r` moves the image and its SBOM together.
6. **Make it searchable.** When an image is pushed to ACR, an event starts a function. It reads the SBOM and writes one row per library (`ImageDigest`, `Repo`, `Purl`, `Version`) to Azure Data Explorer or a custom Log Analytics table.
7. **Link it to what is running.** A deployment list records which digest runs where, from the GitOps repository and the clusters. Then the Friday question becomes one query:

```kusto
// shape only - illustrative tables and versions
SbomComponents
| where Purl startswith "pkg:maven/org.example/log-core@"
| extend V = parse_version(tostring(split(Purl, "@")[1]))
| where V >= parse_version("2.0.0") and V < parse_version("2.17.1")
| join kind=inner (Deployments | where IsActive) on ImageDigest
| summarize Workloads = make_set(Workload), Exposed = max(IsInternetFacing)
    by Repo, ImageDigest
| order by Exposed desc
```

8. **Guardrails:**
   - the release fails if the attached SBOM is missing or unsigned;
   - delete images that are not running and will not be released, so there is less to search;
   - publish VEX statements (notes saying whether a hole can be exploited) for libraries that are present but cannot be attacked.

**Speed next time:** set target times and practise them every quarter. Illustrative targets:

| Question | Target |
|---|---|
| Which digests contain it? | 15 minutes |
| Where do they run, and which face the internet? | 1 hour |
| Exposed services rebuilt and deployed again | 24–72 hours, by level |

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| SBOM from the image as well as lockfiles | Finds operating system and shaded parts | Slower builds, bigger documents |
| Referrers in ACR | SBOM travels with the digest | No built-in search, so you still need your own index |
| Your own index plus Defender | Covers images outside the scan window | One more pipeline to run and keep complete |
| Strict SBOM gate | The list is always complete | Releases stop when the SBOM tool breaks |

#### Follow-up question and quick answer

> **Follow-up:** The library is copied inside a large JAR file, so your lockfile SBOM says it is not there. How do you trust the answer?
>
> **Quick answer:** Create a second SBOM from the image with a scanner that opens archives. Alert when the build SBOM and image SBOM disagree. Also compare with Defender's language library findings for running Linux images. Any mismatch marks the image "unknown". Treat unknown as affected until you prove it is not.

> 🔗 **Go deeper:** [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) · [The first hour of a supply-chain incident](#sec-devsecops/h-the-first-hour-of-a-supply-chain-incident)

### Q939. Zero-criticals gate freezes releases for three weeks

> **Scenario.** Defender for Cloud shows a software platform 14,000 recommendations and 2,300 container findings. Security demands zero critical issues before any release, which stops releases for three weeks. How do you rank by real risk, exposure and attack path, set a gate teams can meet, and restart releases?

> **The idea:** Counting every finding blocks releases, including fixes. Gate on real risk and on what this release changes.

#### Architectural answer

**1. Root cause / core challenge**

The gate measures the **total backlog**, not **what each release changes**. "Zero criticals" counts every critical CVSS (severity score) finding anywhere. That includes images that no longer run, operating system packages with no fix yet, and libraries the code never loads.

Teams cannot bring that to zero with any change they control. So the gate blocks everything, **including the releases that would deliver the fixes**. A freeze adds risk.

Severity is also not the same as risk. Defender CSPM (cloud security posture management) calculates a separate **risk level** from:

- exposure to the internet;
- how sensitive the data is;
- whether an attacker can move from there to other systems (lateral movement);
- the attack paths the finding is on.

The 14,000 recommendations are mostly settings (posture) items. One change to a base image or policy usually clears hundreds of them.

**How to prove it:** export the 2,300 findings through Azure Resource Graph and split them by:

- running, or only in the registry;
- fix available or not;
- listed in CISA's Known Exploited Vulnerabilities catalogue (holes that attackers already use);
- on an internet-facing workload or attack path;
- the base image they come from.

The group that can be exploited, is exposed and can be fixed is usually a small part (illustrative). Show that number to security.

**2. Production architectural fix**

**This week, end the freeze:**

1. **Replace the fixed gate with a ratchet** (it can only get better). A release passes if it adds **no new** critical or high findings that have a fix, compared with the image it replaces. A release that reduces findings always passes. Emergency override (break-glass) needs the CISO's (security chief's) approval and is logged.

**Sort the backlog into levels:**

| Level (tier) | Meaning | Action |
|---|---|---|
| 0 | Already used by attackers, or on an internet-facing attack path such as "Internet exposed Kubernetes pod is running a container with high severity vulnerabilities" | Fix in days. Blocks release now. |
| 1 | Critical or high with a fix, in running images | Due in 14–30 days |
| 2 | No fix available | Another protection, plus an exemption with an end date |
| 3 | Only in the registry, not running | Delete the image. Defender usually removes findings for a deleted image within an hour. |

2. **Fix at the root.** Rebuild on a current, very small base image, such as chiseled or distroless images, and refresh it every week. One base update closes findings in many services.

**Enforce what teams can meet:**

3. **Defender for Containers gated deployment** (GA, AKS 1.31 or later).
   - Start in **Audit** (report only), then switch production namespaces to **Deny**.
   - For exemptions, allow named CVEs for a limited time.
   - Decide on purpose about "block all deployments with missing artifacts". Without it, unscanned images get through.
   - Deny adds about one to two seconds to each deployment check.
   - Keep the rule definitions as code, next to the pipeline's own comparison check.
4. **Governance rules (Defender CSPM).**
   - Set owners from a resource tag, with due dates of 7, 14, 30 or 90 days by risk level.
   - Owners get weekly emails, and overdue items go to their managers.
   - The governance report becomes the security review.
5. **Change what you measure.** Track:
   - number of open level-0 items;
   - median (middle) time to fix for each level;
   - share of running images on a base less than 30 days old.

   Remove the raw total from dashboards.

```text
Gate (illustrative)
  block: new crit/high with fix vs current digest
  block: any tier-0 finding in the image
  block: missing scan, prod namespaces only
  allow: exemption with expiry, owner, control
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Ratchet instead of zero | Releases move, and fixes get out | The old backlog needs its own deadline |
| Levels based on risk | Work goes where attackers would go | Depends on Defender CSPM and correct exposure data |
| Deny at admission | Skipping the pipeline does not get around it | Slower deployment checks, and a scanner outage can block deploys |
| Exemptions with an end date | Honest about items that cannot be fixed | Someone must review them before they end |

#### Follow-up question and quick answer

> **Follow-up:** Security says the ratchet lets teams keep known critical holes forever. How do you answer?
>
> **Quick answer:** The ratchet stops the backlog growing, and governance due dates force it down. Level 0 blocks at once, whatever the ratchet says. Overdue level-1 items go to the service owner's manager, and then block releases for that service only. Exemptions end automatically.

> 🔗 **Go deeper:** [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud) · [Template 1: Secure SDLC gate policy](#sec-devsecops/h-template-1-secure-sdlc-gate-policy)

### Q940. Flux prune deletes claims during a repo restructure

> **Scenario.** A code tidy-up moves an insurer's GitOps files into new folders. Flux, with pruning on, deletes the claims namespace's deployments and services before a new Kustomization re-creates them. This causes 14 minutes of downtime. Why, and how do you restructure a GitOps repository safely?

> **The idea:** With pruning on, anything removed from a group is deleted. Moving files between groups can delete live resources.

#### Architectural answer

**1. Root cause / core challenge**

Flux is a GitOps tool. It makes the cluster match Git. A Kustomization is a Flux object that applies one folder. Flux prunes (deletes what is no longer in Git) **per Kustomization**, using its list of applied objects.

After each apply, kustomize-controller records the objects in `.status.inventory`. On the next run, anything in the old list but missing from the new build is deleted when `prune: true`. Deleting a Kustomization does the same, through its finalizer (clean-up step), under the default `deletionPolicy: MirrorPrune`.

The restructure moved the claims files **between** Kustomizations in one commit:

- The old `apps` Kustomization built its folder again, found no claims objects, and deleted them.
- The new `claims` Kustomization was defined in a file that a parent Kustomization applies, so it was created only later.
- Then it applied, downloaded images and passed readiness checks. That is the 14-minute gap.

One detail in the controller's source code matters here. Clean-up includes only objects that still carry **its own** ownership labels. It also skips objects labelled `kustomize.toolkit.fluxcd.io/prune: disabled`. So if the new Kustomization had applied first and changed the labels, the old one would have left the objects alone. **The order is the bug.**

**How to prove it:**

- kustomize-controller events and logs show clean-up deletions by `apps`.
- `claims` shows `Ready` 14 minutes later.
- The commit difference shows the folder move and the new Kustomization in one change.

```mermaid
sequenceDiagram
  participant G as Git commit
  participant A as Kustomization apps
  participant C as Kustomization claims
  participant K as AKS API
  G->>A: new revision, claims files moved out
  A->>K: prune claims deployments and services
  Note over K: claims down
  G->>C: parent applies new Kustomization later
  C->>K: apply, pull images, wait for readiness
  Note over K: 14 minutes later, claims ready
```

**2. Production architectural fix**

1. **Recover:** undo the commit, or force `claims` to run now. Check that no PersistentVolumeClaims (storage requests) or Secrets were deleted. A deleted storage claim comes back **empty**.
2. **Know the safe case.** Moving folders **within the same Kustomization**, by changing its `path` in the same commit, leaves the list unchanged. So nothing is deleted. The danger appears only when objects change owner.
3. **When the owner changes, create the new one before removing the old one (make before break), in separate pull requests:**
   - **PR 1:** set the old Kustomization to `suspend: true` and `deletionPolicy: Orphan` (leave objects in place). The controller source skips deletion when a Kustomization is suspended.
   - **PR 2:** add the new Kustomization. Wait for `Ready`, and check that the objects' labels name the new owner.
   - **PR 3:** remove the old files and the old Kustomization. Nothing is deleted.
4. **On the AKS Flux extension,** you define Kustomizations through `fluxConfigurations`. Learn says the Azure version does not support every Flux setting. Check whether `deletionPolicy` is available. If not, suspend the configuration while you move.

```yaml
# shape only - check your Flux and extension API versions
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata: { name: apps, namespace: flux-system }
spec:
  suspend: true            # PR 1: old owner stops reconciling
  deletionPolicy: Orphan   # deleting it later leaves objects
  # ...existing fields unchanged
---
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata: { name: claims, namespace: flux-system }
spec:                      # PR 2: new owner takes over
  interval: 5m
  path: ./tenants/claims/production
  prune: true
  wait: true
  sourceRef: { kind: GitRepository, name: platform }
```

5. **Guardrails:**
   - **Delete preview in CI:** run `flux diff kustomization` for each changed Kustomization against a staging cluster. Fail the pull request if it would delete objects in a protected namespace, and require platform approval.
   - **Protect stored data:** mark Namespaces, PVCs and CRDs with `prune: disabled`, in their own infrastructure Kustomization.
   - **Stable names:** one Kustomization per tenant and environment. Repository restructures go to staging first, and never in the same commit as application changes.
   - **Optional:** an admission policy that blocks DELETE on workloads labelled business-critical, unless a change annotation (note) is present. Recent Azure Policy extension releases let constraint templates choose to check DELETE. Check support on your AKS add-on version first.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keep prune on | No leftover objects | Moves need careful steps |
| Make before break | No downtime | Three pull requests, and a short freeze on the moved objects |
| `prune: disabled` on stored data | Data survives mistakes | Removed files leave objects you must clean up by hand |
| Delete preview in CI | Deletions are visible in review | CI needs read access to the cluster |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn pruning off for the whole repository?
>
> **Quick answer:** Then removing a file no longer deletes anything. Retired services keep running, and Git stops describing the cluster. Keep pruning on, protect storage and namespace objects, and always create before removing when the owner changes, with a delete preview in review.

> 🔗 **Go deeper:** [The reconciliation loop](#k8s-gitops/h-the-reconciliation-loop) · [Repository structure: apps, infra and environments](#k8s-gitops/h-repository-structure-apps-infra-and-environments) · [8. Break-glass and rollback commands](#k8s-gitops/h-8-break-glass-and-rollback-commands)

### Q941. Argo CD self-heal fights the HPA

> **Scenario.** A streaming company's Argo CD app has self-heal on. At peak, its copy count drops from 40 to 3 every few minutes, as Argo CD and the HPA autoscaler fight, causing video pauses. What is the root cause, and how do you decide which settings Git owns and which the cluster owns?

> **The idea:** If two controllers write the same setting, they fight. Each setting needs one owner.

#### Architectural answer

**1. Root cause / core challenge**

Two controllers write the same field. The Deployment file in Git still says `spec.replicas: 3`. The HPA (Horizontal Pod Autoscaler, which adds pods under load) writes 40 through the scale subresource. Argo CD, a GitOps tool, compares the live system with Git. It sees 40 and 3, and marks the app OutOfSync.

With `selfHeal: true`, it fixes live drift by itself after the self-heal timeout. That is `--self-heal-timeout-seconds` on the application controller, 5 seconds by default. The sync writes 3. The Deployment controller then stops 37 pods at once.

The HPA's scale-down wait period (stabilisation window) cannot help, because it only controls the HPA's own decisions. Then the HPA scales up again. Pods need time to start and pass readiness checks, and viewers see buffering during the gap. This repeats every time the HPA moves.

The Kubernetes HPA documents predict exactly this. If `spec.replicas` stays in the file, every apply sets the workload back to that value, "resulting in thrashing or flapping behavior".

**How to prove it:**

- The app's sync history shows automatic syncs with no new commit.
- The Deployment's `metadata.managedFields` shows `replicas` being written in turn by the Argo CD manager and `kube-controller-manager`.
- `kubectl describe hpa` shows repeated scale-ups just after each sync.

```mermaid
sequenceDiagram
  participant G as Git manifest
  participant A as Argo CD
  participant D as Deployment
  participant H as HPA
  H->>D: scale to 40 at peak
  A->>D: diff shows 40 vs 3, OutOfSync
  A->>D: self-heal sync writes replicas 3
  D->>D: 37 pods terminated
  H->>D: scale to 40 again, pods warming
  G-->>A: still says 3, loop repeats
```

**2. Production architectural fix**

1. **Stop the fight now.** Add `ignoreDifferences` for `/spec/replicas` on that Deployment, plus the sync option `RespectIgnoreDifferences=true`. Without the option, Argo CD uses the rule only when comparing, and the next sync for any reason, such as a new image tag, still applies 3. With it, Argo CD copies the live value into the desired state before applying. It works only on resources that already exist.
2. **Remove `replicas` from Git, carefully.** The HPA documents warn that removing the field can drop the Deployment to its default of 1. This is because the last-applied record still owns it. For client-side apply, edit the last-applied configuration first. For server-side apply, follow the Kubernetes guide on moving field ownership. Practise the change in staging under load.
3. **Set the HPA for peaks.** Put `minReplicas` and a scale-up `behavior` policy in Git, so a cold start or restart never begins from 3 at 20:00.
4. **Write down who owns what.** Each field has one writer:

| Git owns | The cluster owns |
|---|---|
| Image, resources, probes, env, PDB | `replicas` under an HPA or KEDA |
| HPA min, max, metrics, behaviour | Sidecar containers added by admission webhooks |
| Ingress, NetworkPolicy, RBAC | Webhook `caBundle`, Service `clusterIP`, `status` |

Anything a controller writes is either left out of Git, or ignored with `RespectIgnoreDifferences`. Never ignore fields that a person might hot-fix. Undoing those is the whole point of self-heal.

```yaml
# shape only - check the current Argo CD docs
spec:
  ignoreDifferences:
  - group: apps
    kind: Deployment
    name: player-edge
    jsonPointers:
    - /spec/replicas
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions:
    - RespectIgnoreDifferences=true
```

5. **Guardrails:**
   - a CI check that fails any Deployment that sets `spec.replicas` when an HPA or ScaledObject targets it;
   - an alert on automatic syncs with no new revision. A flapping app is a design fault, not noise.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Ignore by field path (JSON pointer) per resource | Exact | One more rule for each autoscaled workload |
| `managedFieldsManagers: [kube-controller-manager]` | Covers every field a controller writes | Too wide. It also hides real drift that the controller writes. |
| Remove the field from Git | Clear ownership | A one-time handover that can drop pods if done wrong |
| Turn self-heal off | Ends the fight | You lose drift repair for everything else |

#### Follow-up question and quick answer

> **Follow-up:** A VPA (Vertical Pod Autoscaler, which changes pod size) in Auto mode is added later. Does the same problem come back?
>
> **Quick answer:** Yes, in a different field. VPA rewrites pod CPU and memory requests when pods are created, so the Pod template in Git and the running pods differ. Keep VPA in recommendation mode when Git owns requests. Never let VPA and the HPA both act on CPU for the same workload.

> 🔗 **Go deeper:** [Q66. HPA and KEDA fight over one Deployment](#sa-m02/h-q66-hpa-and-keda-fight-over-one-deployment) · [The reconciliation loop](#k8s-gitops/h-the-reconciliation-loop) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula)

### Q942. GitOps engine and hub credentials for 80 clusters

> **Scenario.** A telecom with 80 AKS clusters in three regions must choose a tool. Options are Flux through the AKS extension, an Argo CD hub with ApplicationSets, or Fleet Manager resource placement. Which do you choose? How does one hub holding access to all 80 clusters change your security risks?

> **The idea:** A central hub holds access to every cluster. Compare that risk with clusters that pull changes themselves.

#### Architectural answer

**1. Root cause / core challenge**

The real choice is between a **central hub that pushes** and **each cluster pulling** for itself. That choice also decides where the most valuable password or credential lives.

**Status checked against the documents (December 2026):**

- **Flux** (`microsoft.flux`) is the long-standing GA extension. Learn describes it as pure pull. Each cluster's controllers fetch from Git, and "no access to clusters is needed by the source repo or by any other cluster". `fluxConfigurations` are ARM resources, so Azure Policy can add them across subscriptions. There is no charge for Flux on AKS.
- **The Argo CD extension** is GA for AKS and in preview for Arc-enabled clusters (clusters outside Azure connected to it). It supports workload identity.
- **Fleet Manager resource placement** (Fleet Manager manages many clusters) became GA in July 2026, with `ClusterResourcePlacement` and namespace-level `ResourcePlacement`:
  - placement types are `PickAll`, `PickFixed` and `PickN`;
  - the default strategy is a rolling update;
  - Fleet's open-source core documents "agent-based pull mode", so the hub does not need to reach into member clusters.

An Argo CD hub works the other way. It keeps one cluster Secret for each target cluster, labelled `argocd.argoproj.io/secret-type: cluster`, and pushes. Workload identity removes the stored token, through `argocd-k8s-auth azure` with `AAD_LOGIN_METHOD=workloadidentity`. But the hub's identity still has admin-level rights on all 80 API servers.

So the hub becomes a single point of attack. The ways in are:

- the Argo CD UI and API, and its SSO (single sign-on) groups;
- the repo-server, which builds Helm charts or plugins;
- any project whose destinations are `*` (anywhere).

Learn notes that an Argo CD admin is in effect a cluster admin. On a hub, that means admin on 80 clusters at once.

**2. Production architectural fix**

**My choice:** Flux through the extension on every cluster, plus Fleet Manager for upgrade runs and the basic platform setup. There is no Argo CD hub holding push credentials.

1. **Keep the rings (rollout groups) in Git, not in a hub.** Lay out `clusters/<region>/<ring>/`, with Kustomize overlays fixed to a release tag or OCI digest. Promotion is one pull request per ring: canary (test) clusters, then one region, then all three.
2. **Add Flux with Azure Policy.** Use a DeployIfNotExists assignment per management group, so a new cluster gets its basic `fluxConfiguration` without manual steps. Keep Flux multi-tenancy on (the extension's default) and give each team its own namespace-level configuration.
3. **Move the trust to Git and the registry.** In a pull model, write access to `main` is the new hub password. Use:
   - protected branches, CODEOWNERS and required reviews;
   - files signed in the pipeline and checked by Flux before applying. See which checking options the extension offers today.
4. **Use Fleet Manager for what it does well.** Update runs upgrade Kubernetes and node images in stages. `ClusterResourcePlacement` with `PickAll` handles objects every cluster needs, such as namespaces and RBAC. Allow only the platform pipeline to write to the hub, because whoever writes a placement on the hub writes to every member cluster.
5. **If teams insist on Argo CD's screen:** run the extension **per cluster** or per region, never one global hub. Then:
   - limit every `AppProject` by source repository, target namespace and resource types;
   - give SSO groups read-only access by default;
   - keep API servers private.

   The open-source argocd-agent project, where workload clusters connect out to the hub, is still being developed. Check its status before you rely on it.

```yaml
# Argo CD hub: what one of 80 cluster entries holds
# shape only - check the current Argo CD docs
apiVersion: v1
kind: Secret
metadata:
  name: aks-uks-ring2-07
  labels: { argocd.argoproj.io/secret-type: cluster }
stringData:
  name: aks-uks-ring2-07
  server: https://aks-uks-ring2-07.privatelink.uksouth.azmk8s.io:443
  config: |
    { "execProviderConfig": { "command": "argocd-k8s-auth",
      "args": ["azure"], "apiVersion": "client.authentication.k8s.io/v1beta1",
      "env": { "AAD_LOGIN_METHOD": "workloadidentity" } } }
```

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| Flux per cluster | A breach affects one cluster. No incoming access. | No single screen. Ring order lives in Git and pipelines. |
| Argo CD hub with ApplicationSets | One screen, app generators, view of the whole fleet | One set of credentials for 80 clusters. The hub needs a network path to every API server. |
| Fleet placement | Azure's own rollout strategies and overrides | Still needs GitOps to feed the hub. The hub can write everywhere. |

#### Follow-up question and quick answer

> **Follow-up:** Git becomes the hub. What stops one bad merge reaching all 80 clusters within minutes?
>
> **Quick answer:** Ring folders fixed to different tags, so a merge reaches only ring 0, plus health checks that block promotion. Then a second reviewer and signed files, so one stolen maintainer account alone cannot publish.

> 🔗 **Go deeper:** [Multi-cluster delivery with Fleet Manager](#k8s-gitops/h-multi-cluster-delivery-with-fleet-manager) · [Removing cluster-admin from CI](#k8s-gitops/h-removing-cluster-admin-from-ci) · [Q897. DR cluster has a new OIDC issuer](#sa-m18/h-q897-dr-cluster-has-a-new-oidc-issuer)

## Progressive delivery and zero-downtime database change (Q943–Q950)

These cases are about releasing a new version with little risk. That includes the harder part, changing databases and messages.

### Q943. Canary blind to a 0.4% card scheme

> **Scenario.** A payments API's automatic canary (small trial release) runs at 5% for 30 minutes, passes and goes live. But the new version mishandles one card type that is 0.4% of traffic, and refunds fail for six hours. Why did the check miss it? How do you design measures per customer group and waiting times?

> **The idea:** An average can hide a small group that fails completely. Watch important groups separately, with enough samples.

#### Architectural answer

**1. Root cause / core challenge**

A canary release sends a small share of traffic to the new version first. Here the check averaged the failure away. The maths below uses illustrative rates:

- Refunds run at 20 a second.
- So the canary at 5% sees 1 a second, or **1,800 refunds in 30 minutes**.
- The affected card scheme is 0.4% of those, about **7 refunds**.
- Even if all 7 failed, the canary's refund error rate rose by only 0.4 points. That is below a typical 1% limit (gate).

The same 7 failures out of 7, measured for that scheme alone, is a 100% failure rate.

Two more gaps made it worse:

- **The check looked at HTTP, not the result.** The API may accept a refund that the acquirer (card-processing bank) rejects later through a callback. Then the canary sees a 202 (accepted) and a fast response. The real failure appears minutes later in another service.
- **Production had no alert per card scheme either.** That is why it took six hours, not 30 minutes.

**How to prove it:** replay the canary time window from the metrics store, split by `scheme` and by version. For each scheme, the jump in failures is clear. All together, it is not.

**2. Production architectural fix**

1. **Measure results by group (segment).** Record `refund_outcome_total{scheme, operation, outcome, version}` when the final result is known, including callbacks. Choose segments where the code behaves differently: scheme, currency, operation and merchant category. Keep the number of combinations (cardinality) limited.
2. **Compare the canary with the current version per segment.** Use a ratio, such as "canary failure rate for a scheme, divided by stable's rate", not a fixed limit. Fail on the worst segment, not on the average.
3. **Require enough samples.** A segment with too few events is **inconclusive** (unknown), not passed. In Argo Rollouts, a measurement that meets neither the pass nor fail condition is Inconclusive, and the rollout pauses for a person.
4. **Calculate the test time, do not just pick it.**
   - Time needed = minimum events ÷ (rate × canary share × segment share).
   - To see 300 refunds for this scheme at 5%: 300 ÷ (20 × 0.05 × 0.004) = 75,000 seconds, about 21 hours.

   That is too slow, so:
   - run made-up (synthetic) refunds with every scheme's test cards against the canary before any real traffic;
   - hold at 25% overnight for payment paths;
   - use routing by header to send internal test merchants to the canary.
5. **Keep watching after full release.** Run background checks on an SLO (service level objective, a target) per scheme for 24 hours. Roll back automatically while the old ReplicaSet (old pods) is still running.

```yaml
# shape only - check the current Argo Rollouts docs
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: refund-worst-scheme }
spec:
  metrics:
  - name: worst-scheme-failure-ratio
    interval: 10m
    count: 3
    failureLimit: 0
    successCondition: result[0] < 0.02
    failureCondition: result[0] >= 0.02
    provider:
      prometheus:
        address: http://prometheus.monitoring:9090
        query: |
          max(
            (sum by (scheme)(increase(refund_outcome_total{version="canary",outcome="rejected"}[30m]))
             / sum by (scheme)(increase(refund_outcome_total{version="canary"}[30m])))
            and on (scheme)
            sum by (scheme)(increase(refund_outcome_total{version="canary"}[30m])) >= 5
          )
```

**3. Key trade-offs**

- **Longer test times** catch rare groups but slow every release. Keep them for paths that move money.
- **Limits per group** give false alarms on very small samples. The minimum count and comparison with the current version prevent that.
- **Made-up transactions** cover rare paths cheaply. But test cards do not show every bank's special behaviour.
- **A bigger canary share** finds faults sooner but affects more customers. A feature flag per scheme can limit a fault better than traffic share.

#### Follow-up question and quick answer

> **Follow-up:** You have 60 schemes and currencies. Does checking each one not create many false alarms?
>
> **Quick answer:** Yes: with 60 tests, some will fail by chance. Require a minimum count, compare with the current version over the same time, and require a large difference for small segments. The business keeps a list of important segments that get stricter limits.

> 🔗 **Go deeper:** [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions) · [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting)

### Q944. Per-request canary splits viewer sessions

> **Scenario.** A streaming service's canary sends 10% of requests, not 10% of viewers, to v2. A viewer's session switches between versions, and the player fails whenever v2's resume position format reaches v1. Do you split by request, user or device, and how do you keep APIs compatible across both versions?

> **The idea:** Splitting by request sends one user to both versions. Keep each user on one version and keep data formats compatible.

#### Architectural answer

**1. Root cause / core challenge**

Weighted routing picks a server **for each request**, and does not remember the last choice. This is true for Gateway API weights, Istio weights and Container Apps traffic splitting.

One viewing session makes many calls. With 20 calls at 10%, the chance that a viewer never reaches v2 is 0.9^20, about 12%. So a "10% canary" exposed about **88% of viewers** to both versions. Most of the audience was affected, not a tenth.

The second fault is the data format. v2 wrote resume positions in a new format to shared storage, and v1 could not read it. Keeping each viewer on one version would not fix this alone. On rollback, every v2 viewer goes back to v1 and reads what v2 wrote.

**How to prove it:**

- Group requests by session ID and count the different versions in each session.
- Match the player's errors to cases where v1 read a record last written by v2.

**2. Production architectural fix**

1. **Choose what gets assigned to a version, based on where the data (state) lives:**

| Assign by | Use when | How |
|---|---|---|
| Request | Reads that keep no state and are safe to repeat. Calls do not depend on each other. | Plain weights |
| User or profile | Sessions, personal settings, anything written and read back | A hash of the user ID picks a group (cohort) |
| Device or app version | Behaviour differs by client, or playback without sign-in | Device ID or app-version header |

For playback, assign by **profile**. Use the device when the viewer is not signed in.

2. **Choose the group once, at the edge.** An authentication or edge service calculates the group from a stable hash and sets a header. The gateway routes on the header, not on a weight. With Argo Rollouts, `setHeaderRoute` does this, but its documents list Istio as the supported router. Container Apps session affinity (sticky sessions) works only in single revision mode, so it cannot hold a canary. In code, App Configuration variant allocation by percentile is stable for each user. A given user gets the same percentage result, seeded by the feature name by default.

```yaml
# shape only - check the current Gateway API docs
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: playback-api }
spec:
  parentRefs: [{ name: public-gw }]
  rules:
  - matches:
    - headers: [{ name: x-cohort, value: canary }]
    backendRefs: [{ name: playback-v2, port: 80 }]
  - backendRefs: [{ name: playback-v1, port: 80 }]
```

3. **Make both versions read both formats (expand-contract: add the new, remove the old later):**
   - v2 keeps writing the old `positionSeconds` and **adds** `positionMs` with a `schemaVersion`. It never changes the meaning of an existing field.
   - v1 must be a tolerant reader that ignores fields it does not know. If it is not, release a v1.1 that is, **before** v2.
   - Remove the old field only after v1 is gone and no rollback is possible any more.
4. **Test compatibility in both directions in CI.** Run contract tests (checks of the agreed request and response shape) of:
   - the v1 client against the v2 API;
   - the v2 client against the v1 API;
   - v1 reading records written by v2.

   Release rule: version N reads N-1 data, and N-1 reads N data.
5. **Measure by group.** Calculate canary health for each group (playback start failures, share of time buffering), not per request.

**3. Key trade-offs**

- **User groups** limit damage to real people. But the groups are uneven. One heavy user can distort a small canary.
- **Header routing** needs a part that sets the header, and support from the mesh or gateway.
- **Writing both formats** costs storage and code for a release or two.
- **Per-request canaries** are still right for reads that keep no state. They give reliable results fastest.

#### Follow-up question and quick answer

> **Follow-up:** The TV app caches API responses for 24 hours. Does assigning by user still keep the versions apart?
>
> **Quick answer:** No: cached v2 responses last longer than the group and the rollback. Put the version in the cache key, or send only responses the old version can read. Keep the compatibility period longer than the longest client cache.

> 🔗 **Go deeper:** [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary) · [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)

### Q945. Blue-green leaves blue consumers running

> **Scenario.** In an airline's blue-green switch (two full copies), green takes all web traffic. But blue's background workers keep reading the same Service Bus queue with old code, and 3,000 bookings are processed by both versions. What must blue-green mean for queue readers and timed jobs, not only web traffic?

> **The idea:** Switching web traffic doesn't stop background workers. Queue readers and timers need their own switch.

#### Architectural answer

**1. Root cause / core challenge**

Blue-green runs an old copy (blue) and a new copy (green), then switches traffic. The switch moved the **front door**, but a queue has no front door. Every active receiver competes for messages, whatever its colour. So both colours kept working on the same queue.

The usual tools do not switch queue receivers:

- Container Apps traffic weights, slot swaps and HTTPRoute weights control only HTTP. An active Container Apps revision at 0% still runs its replicas (copies) and their queue scale rule.
- In Functions slots, triggers that are not HTTP run in every slot unless you disable them. Learn says people often disable timer functions in slots "to prevent simultaneous executions".

Service Bus gives each message to one receiver, using peek-lock (the message is locked while it is processed). So "processed by both" means a booking was handled by both versions in one of these ways:

- **Redelivery.** Blue was scaled down without draining (finishing current work first). Its locks expired or were given up after actions such as holding a seat or issuing a ticket. Then green got the message again, with a `DeliveryCount` above 1.
- **Split workflows.** Messages for one booking went to different versions with different rules.
- **Duplicated jobs.** A scheduled "stuck booking" clean-up job ran in both colours. Blue's job did not understand a status value that green added.

Duplicate detection does not help. It drops repeat **sends** with the same `MessageId` within a time window. It does nothing about processing a message twice.

**How to prove it:** in Application Insights, group by booking ID. Show the different `application_Version` values and the `DeliveryCount` on each processing step (span).

**2. Production architectural fix**

```mermaid
flowchart LR
  G0["Deploy green<br/>consumers and jobs off"] --> G1["Switch HTTP to green"]
  G1 --> G2["Blue processors stop<br/>in-flight awaited"]
  G2 --> G3["Green processors start"]
  G3 --> G4["Scheduler lease moves<br/>to green"]
  G4 --> G5["Blue stays warm<br/>consumers off for rollback"]
  SB["Service Bus"] --> G3
```

1. **Use one switch for the active colour.** Store it in App Configuration. Message consumers and schedulers check it, not just the HTTP route.
2. **Switch the consumers in order.** Stop blue, then start green. `ServiceBusProcessor.StopProcessingAsync` stops receiving and waits for messages in progress to finish. Set the shutdown waiting time longer than the longest message handler. The cost is a few seconds of queue growth, not duplicates.
3. **The setting to use on each platform:**
   - **Functions:** `AzureWebJobs.<name>.Disabled=true` on the staging slot, set so it stays with the slot.
   - **Container Apps:** deactivate the old revision. 0% traffic is not enough.
   - **AKS:** scale blue's workers to zero and pause their KEDA ScaledObject. Set `suspend: true` on blue's CronJobs.
4. **One owner for scheduled jobs.** Use a blob lease or a database lock named after the job. Then even a mistake cannot run the clean-up job twice.
5. **Idempotent handlers** (handling a message twice does no harm). An inbox table keyed by booking ID and step makes a second delivery do nothing. This is the real safety net, because messages can always arrive more than once (at-least-once delivery).
6. **Compatible messages.** Use expand-contract on the message format. Then a rollback to blue can read whatever green wrote.
7. **Repair the 3,000.** Compare them with the inventory and ticketing systems, and fix any double seat holds or tickets.

```csharp
// shape only - check the current Azure SDK docs
public sealed class BookingWorker(ServiceBusProcessor proc, IColour colour) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            var active = await colour.IsActiveAsync(ct);   // App Configuration flag
            if (active && !proc.IsProcessing) await proc.StartProcessingAsync(ct);
            if (!active && proc.IsProcessing) await proc.StopProcessingAsync(ct); // awaits in-flight
            await Task.Delay(TimeSpan.FromSeconds(10), ct);
        }
    }
}
```

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Switch consumers one after the other | No overlap | A short queue while switching |
| Both colours consume, with idempotent handlers | No pause | Needs messages that both versions can read |
| A separate queue for each colour | Fully separate | Senders must know the colour. Messages in progress get stuck. |
| Inbox table | Survives any redelivery | One extra write for each message |

#### Follow-up question and quick answer

> **Follow-up:** Green fails 20 minutes after the switch. How do you roll the consumers back?
>
> **Quick answer:** Change the colour flag. Green stops and drains, and blue starts. Blue must be able to read any message green created, which is why the format change only adds fields. Messages that green moved to the dead-letter queue (failed messages) go to blue only after someone checks them.

> 🔗 **Go deeper:** [Q260. Duplicate shipments despite duplicate detection](#sa-m06/h-q260-duplicate-shipments-despite-duplicate-detection) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit) · [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green)

### Q946. Tax deadline week release strategy

> **Scenario.** A national tax filing website faces its deadline week with 20,000 people filing at once. Choose blue-green with full double capacity, a mesh-based canary on AKS, or hidden launches behind feature flags. Which do you pick for that week, and what does each cost in capacity, rollback speed and data risk?

> **The idea:** In a critical week, the safest change is the smallest one. Compare capacity, rollback speed and data risk.

#### Architectural answer

**1. Root cause / core challenge**

The three methods answer different questions. So "which one" really means "what are we allowed to change this week". In deadline week, a bad release costs the most and a new feature is worth the least.

- **Blue-green** swaps the whole set of services. Rollback is one routing change, but you pay for a second full copy of the servers. The database is shared, so its structure must suit both colours. Filings in progress (with several steps), background consumers and caches all cross the switch.
- **Mesh canary** sends a small share of traffic to v2 through weighted routes. (A service mesh is a layer that controls traffic between services.) On AKS that is the Istio-based mesh add-on plus a controller such as Argo Rollouts. The controller changes weights on an Istio `VirtualService`.

Extra capacity is small and rollback is a weight change. But canary filers make **real submissions**. A per-request split breaks a filing that spans several pages. To avoid this, routing must keep each filer on one version (sticky).
- **Dark launch behind flags** releases the code switched off. It costs no extra capacity, and rollback is a flag change, not a deployment. In the App Configuration .NET provider, feature flags refresh every 30 seconds by default, and you can change this. The risk moves into the code itself. Both paths run in one program, and "hidden" code can still write data.

**How to decide with evidence:**

- last year's traffic curve around the deadline;
- the change failure rate and time to restore for each method in a practice run;
- whether the mesh is already proven in production.

A mesh installed *for* deadline week is a new thing that can fail, not a safety net.

**2. Production architectural fix**

My choice for the week: **freeze new features, use flags as the main tool, and use a canary only for urgent fixes.** Use blue-green for the release that ships this week's code, two weeks earlier.

1. **Two weeks before.** Release the final version by blue-green or a canary while traffic is normal. All database structure changes only add things, so the previous version still works with them. Every risky path sits behind a flag that is off by default, with a named owner and an off switch (kill switch).
2. **Add capacity early.** Illustrative maths:
   - At 200 filers at the same time per pod, 20,000 filers need 100 pods.
   - Spread them over three zones, with enough spare to lose one zone: 150 pods.
   - Blue-green would add 150 more, plus twice the database connections from the unused colour.
3. **During the week, change only flags.** Use the targeting filter: staff and made-up test filers first, then a percentage of filers. Decide every flag per filer ID, never per request, so one filing never changes path halfway.
4. **Urgent fixes.** If the mesh already runs in production, use a canary of 1–5% that keeps each filer on one version, by matching a header or cookie. Check errors **and** business numbers, such as submissions accepted per minute. To stop, set the weight to 0. With no mesh, do a rolling update with extra pods during the update and readiness checks.
5. **Data guardrails.** Canary and hidden code never change the format of submissions to the tax back end. If you copy live traffic (shadow traffic), send it to a target that cannot submit.

```json
{
  "id": "NewRefundEstimator",
  "enabled": true,
  "conditions": {
    "client_filters": [{
      "name": "Microsoft.Targeting",
      "parameters": { "Audience": {
        "Groups": [{ "Name": "staff", "RolloutPercentage": 100 }],
        "DefaultRolloutPercentage": 5 } }
    }]
  }
}
```

*Shape only: check the current feature flag format.*

**3. Key trade-offs**

| Option | Extra capacity | Rollback speed | Data risk |
|---|---|---|---|
| Blue-green | About 100% more servers, plus connections | Seconds, by routing | Shared database structure, and sessions in progress across the switch |
| Mesh canary | Small, for example 5% | Seconds, by weight | Real filings on v2. Sidecar (helper container) overhead and a new thing that can fail. |
| Flags | None | One refresh interval | Both paths in production. Old flags to clean up. |

Choose blue-green for platform changes, such as a node image or the ingress (entry point), and only outside the peak.

#### Follow-up question and quick answer

> **Follow-up:** What if App Configuration is slow or cannot be reached at peak? Will 20,000 filers flood it for flags?
>
> **Quick answer:** No. Flags are cached inside each app and refreshed once per interval per instance. So the load grows with pods, not filers. Learn says that if a refresh fails, the app keeps using its cached settings. Add a replica in a second region, and make every off switch safe when it fails.

> 🔗 **Go deeper:** [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) · [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions)

### Q947. Contract step in the same release breaks rollback

> **Scenario.** A shop renames a column with expand-contract (add new, move, then remove old), but removes the old one in the same release. The new version fails its canary, rollback crashes on the missing column, and the site is down for 50 minutes. How do you split the steps across releases, and keep each reversible?

> **The idea:** **Expand and contract** works only when the steps ship in separate releases. Keep the old column until rollback is no longer needed.

#### Architectural answer

**1. Root cause / core challenge**

Expand-contract means: first add the new structure (expand), and remove the old one later (contract). It works only because each phase goes out in its **own** release. Each release leaves a database structure (schema) that the previous app version can still use.

Here one migration (database change script) added `PostalCode`, copied `Postcode` into it, and dropped `Postcode`. All of this happened before the canary started. The pipeline's rollback deployed only the old app again.

Database changes only go forward. So the old code found a table with no `Postcode`, and every query failed with "Invalid column name" (error 207).

The deeper fault is a missing rule that must always be true: **the version you roll back to must work with the current database structure and data.** Nothing checked it. The 50 minutes went on adding the column again and copying data back under pressure.

**How to prove it:**

- The migration history table shows the drop in the same deployment as the app change.
- The failure rate rises at the moment the rollback finishes.
- Error 207 names `Postcode`.

**2. Production architectural fix**

**During the incident:** decide quickly whether to fix forward (fix the canary bug) or restore the column. To restore, add `Postcode` back as nullable (empty values allowed), which changes only metadata. Then copy it from `PostalCode` in keyset batches (small groups, ordered by key).

Never restore the database to an earlier time while it is taking live orders.

**Then spread the phases across releases:**

| Release | Database structure | App writes | App reads | Safe to roll back to |
|---|---|---|---|---|
| R1 expand | Add `PostalCode`, add a sync trigger, backfill (copy old data) | `Postcode` | `Postcode` | R0 |
| R2 | none | Both | `PostalCode`, behind a flag | R1 |
| R3 | none | `PostalCode`. The trigger keeps `Postcode` filled. | `PostalCode` | R2 with its flag on |
| R4 contract | Drop the trigger and `Postcode` | `PostalCode` | `PostalCode` | R3 |

Run R4 only when no release that could be deployed still reads `Postcode`. Also wait through a test period that includes a busy sales peak.

```sql
-- R1 expand (shape only - check the current docs)
SET LOCK_TIMEOUT 5000;
IF COL_LENGTH('dbo.Customer', 'PostalCode') IS NULL
    ALTER TABLE dbo.Customer ADD PostalCode nvarchar(16) NULL;
GO
CREATE OR ALTER TRIGGER dbo.trg_Customer_SyncPostcode
ON dbo.Customer AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF UPDATE(Postcode) AND NOT UPDATE(PostalCode)
        UPDATE c SET PostalCode = i.Postcode
        FROM dbo.Customer AS c
        JOIN inserted AS i ON i.CustomerId = c.CustomerId;
END;
```

A trigger is code the database runs on each write. It catches writes from the old version, from batch jobs and from one-off scripts. `RECURSIVE_TRIGGERS` is off by default, so the trigger's own update does not start it again.

**Guardrails that keep each step reversible:**

1. **Migrations run as their own pipeline stage**, before the app, never at app start-up. Contract migrations use a separate pipeline. Its approval must name the release that last read the column.
2. **A migration checker (linter) in CI.** It blocks `DROP COLUMN`, `sp_rename`, an `ALTER COLUMN` that makes the type smaller, and `NOT NULL` without a default. The only exception: the script is marked as a contract step and the last two released versions do not use the column. Check ORM (database library) output by hand too. A generated rename can become `sp_rename`, or a drop and an add.
3. **An N-1 compatibility test.** Apply release N's database structure in staging. Then run release N-1's integration tests against it. A failure blocks the release.
4. **The rollback instructions say** "roll back the app, never the database structure". Any destructive step is the only change in its release.

**3. Key trade-offs**

- **Four releases instead of one.** The rename takes weeks. Two columns and a trigger add write cost and clutter until R4.
- **Trigger or writing both from the app.** A trigger catches everything but is hidden. Writing both from the app is visible, but misses scripts and older versions.
- **The N-1 test** adds pipeline time, and you must keep the previous build.
- Skip all of this only for a column that really nobody uses, or when you can take planned downtime (a maintenance window).

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the old name working with a view or a synonym instead of a second column?
>
> **Quick answer:** In SQL Server, synonyms give another name to objects, not to columns. A view that shows both names can cover reads, and simple writes, but only if the old code already queries the view. Adding a view during an incident is more work than restoring the column.

> 🔗 **Go deeper:** [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Feature flags and deploy ordering](#db-schema-migrations/h-feature-flags-and-deploy-ordering) · [Q948. Backfill races live updates on 2 billion addresses](#sa-m19/h-q948-backfill-races-live-updates-on-2-billion-addresses)

### Q948. Backfill races live updates on 2 billion addresses

> **Scenario.** A bank moves customer addresses from a 2-billion-row table into a new separate table with expand-contract. While copying old rows, live updates race the copy job, and 0.3% of addresses are old in the new table. How do you design double writes, copying and checking so switching reads is provably safe?

> **The idea:** A copy job can overwrite a newer value with an older one. Writes need version checks, and you must compare before switching.

#### Architectural answer

**1. Root cause / core challenge**

0.3% of 2 billion is about **6 million** wrong addresses. A bank cannot switch its reads with that.

The out-of-date (stale) rows come from a lost update. This happens when two writers each think they are right:

- The **batch job** (the backfill, which copies old data) reads a range of rows and writes it later. It can do this, for example, under read committed snapshot isolation, which is on by default in Azure SQL Database. Its values can be seconds old by then.
- The **live dual-write** (the app writes to old and new tables) was coded as `UPDATE dbo.CustomerAddress ... WHERE CustomerId = @id`. For a customer the batch had not reached yet, this changed 0 rows and reported success. The batch then inserted the address it had read *before* the change.

Another common form: the batch used `MERGE` or upsert (insert or update) and overwrote a newer live value with its older read.

**How to prove it:** record each batch's key range and its start and end times. For the stale rows, `Customer.ModifiedAt` falls inside the running time of the batch for their range. Rows changed outside those times are correct.

```mermaid
sequenceDiagram
  participant BJ as Backfill batch
  participant OT as dbo.Customer
  participant APP as Live app
  participant NT as dbo.CustomerAddress
  BJ->>OT: read range, address A
  APP->>OT: update address to B
  APP->>NT: update where id matches, 0 rows
  BJ->>NT: insert address A
  Note over NT: stale A stays until verified
```

**2. Production architectural fix**

1. **Make the live path upsert in the same transaction.** Both tables are in one database. So an `AFTER INSERT, UPDATE` trigger on `dbo.Customer` upserts the new row. It also writes `SourceVersion` = the old row's `rowversion` (a number that changes on every update). The trigger runs inside the user's transaction. So the new table can never be behind a saved change, and it catches batch jobs and scripts too. If the tables were in different data stores, use an outbox (a table of messages to send) instead.
2. **Make the backfill insert-only.** It never overwrites, and it takes turns with the trigger on each key:

```sql
-- One keyset batch (shape only - check the current docs)
INSERT dbo.CustomerAddress
  (CustomerId, AddressType, Line1, Town, Postcode, SourceVersion)
SELECT c.CustomerId, 'Postal', c.AddrLine1, c.Town, c.Postcode, c.RowVer
FROM dbo.Customer AS c
WHERE c.CustomerId BETWEEN @from AND @to
  AND NOT EXISTS (SELECT 1 FROM dbo.CustomerAddress AS a
                  WITH (UPDLOCK, HOLDLOCK)
                  WHERE a.CustomerId = c.CustomerId
                    AND a.AddressType = 'Postal');
```

If the trigger wins, the batch skips the row. If the batch wins, the trigger's upsert overwrites it with the newer value.

3. **Limit the speed.** Illustrative: 10,000 rows per batch means 200,000 batches. Watch log write percentage and replica delay (lag), and slow down when they rise.
4. **Check every row with an exact rule, not a sample.** For every customer, `a.SourceVersion = c.RowVer` must be true.
   - `rowversion` changes on every update, so any mismatch is a stale copy.
   - Scan in key ranges, repair mismatches from the source, and record a zero count for each range.
   - Then compare values. First use a cheap total checksum for each range. Then compare row by row with `HASHBYTES`, only for ranges that differ, because two different values can give the same checksum.
5. **Keep proving it until the switch.** Change Tracking on `dbo.Customer` feeds a checking job (reconciler) that tests the rule again for every changed key.
6. **Switch reads in stages.** Shadow reads answer from the old table, read both tables, and count the mismatches. Increase to 1%, 10%, 100%. Make the new table the main source only after zero mismatches over a full statement cycle. Then reverse the trigger, so the old table stays up to date for rollback until the contract step.

**3. Key trade-offs**

- **The trigger** adds one upsert by key to every address write. Address writes are rare compared with reads, but measure the cost in Query Store.
- **`HOLDLOCK` range locks** can block live writes during one batch. Small batches keep that to milliseconds.
- **Full checking** costs a second scan of 2 billion rows. That is cheaper than the regulator's penalty for wrong addresses.
- **Writing both from the app** instead of a trigger is more visible, but misses jobs and older versions.

#### Follow-up question and quick answer

> **Follow-up:** The rule passes, but the conversion could still be wrong, for example an address line split in the wrong place. How do you catch that?
>
> **Quick answer:** `SourceVersion` proves the copy is current, not that it is correct. Shadow reads compare the address that customers see from both paths. A fixed set of difficult addresses (golden set) runs in CI against the conversion code.

> 🔗 **Go deeper:** [The backfill race you must design out](#db-schema-migrations/h-the-backfill-race-you-must-design-out) · [Splitting a 2-billion-row table](#db-schema-migrations/h-splitting-a-2-billion-row-table) · [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q949. Expand-contract for Cosmos DB documents and messages

> **Scenario.** A software company's green release writes a new document and event format to Cosmos DB and Service Bus. After rollback, blue cannot read 40,000 documents and messages written by green. How do you use expand-contract for messages and documents, not only SQL tables?

> **The idea:** Documents and messages have a shape even without a fixed database schema. Teach readers the new shape before anyone writes it.

#### Architectural answer

**1. Root cause / core challenge**

A schemaless database (no fixed structure) does not remove the schema. Every program that reads the data must know it. Green did in one release what SQL expand-contract would spread over three.

It changed data shapes in place, for example `total` from a number to `{ amount, currency }`. It also started publishing the new `OrderPlaced` message shape. Blue was never built to read either.

New unknown fields are not the problem. System.Text.Json ignores them by default. So does Newtonsoft (the default converter in the Cosmos DB v3 SDK). Things break because of:

- **type changes**;
- **renamed or removed fields** that blue needs;
- **new enum values** (new allowed values in a fixed list) that blue does not know.

Two more problems follow:

- **Messages.** Blue's handlers throw errors and abandon the message. Service Bus delivers each message again, up to the max delivery count (default 10). Then it moves it to the dead-letter queue (failed messages) with `MaxDeliveryCountExceeded`.
- **Documents.** When blue replaces a document, it writes back only its own model. This silently **removes** green's new fields.

**How to prove it:**

- In Cosmos DB, count documents with `IS_DEFINED(c.totalMoney)` or with `schemaVersion = 2`.
- In Service Bus, group the dead-letter queue by `DeadLetterReason`.
- In Application Insights, group the errors by type.

**2. Production architectural fix**

**Contain:**

1. Make blue dead-letter at once on a read (deserialisation) error instead of retrying 10 times. Keep the dead-letter queue as it is.
2. Release blue with a tolerant reader: blue's code plus a converter from the v2 shape to blue's model. Then send the dead-lettered messages again, with a small replay tool or Service Bus Explorer.

**Lasting rules for documents:**

1. **Give every document a version** (`schemaVersion`), and change shapes **only by adding**. A new type gets a new field (`totalMoney`), while `total` is still written.
2. **Release the reader first.**
   - Release N+1 reads v1 and v2 but still writes v1. It becomes the rollback target.
   - N+2 writes v2, with the v1 fields still filled. Convert old documents when they are written, plus a backfill through the change feed (a stream of changed documents).
   - N+3 stops writing v1 fields only when no reader needs them. That includes change feed processors, analytics and other services.
3. **Do not destroy what you do not understand.** Keep unknown fields with extension data (a catch-all store for extra fields). Or use partial document update (patch) for only the fields your code owns. Use ETags (version tags) so two writers cannot silently overwrite each other (optimistic concurrency).

```csharp
// Shape only. With the SDK's default Newtonsoft serializer,
// use Newtonsoft's [JsonExtensionData] with JToken values.
public sealed class OrderDoc
{
    public string id { get; set; } = default!;
    public int SchemaVersion { get; set; } = 1;
    public decimal Total { get; set; }          // v1, still written
    public Money? TotalMoney { get; set; }      // v2, additive
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

var msg = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
{ Subject = "OrderPlaced", ContentType = "application/json" };
msg.ApplicationProperties["schemaVersion"] = 2;
```

**Lasting rules for messages:**

4. **Put the version outside the body (in the envelope).** Carry `schemaVersion` and the type in application properties. Then topic subscription SQL filters can route on them without reading the body.
5. **Never change a message format in place.** A sender publishes v2 only after every reader, including the rollback target, can read v2. If one cannot, publish both versions during the change, filtered for each subscription.
6. **Remove the old format only after the queues are empty of it.** No v1 messages may remain in queues, dead-letter queues or scheduled messages. The TTL (message lifetime) is your longest wait.
7. **Test compatibility in CI.** Give sample documents and messages from release N to the readers of release N-1.

   If you use Avro with Azure Schema Registry, note that rollback needs **forward** compatibility: an old reader reads new data. Learn defines backward compatibility as new readers reading old data. The registry supports format changes (schema evolution) for Avro only.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Added fields plus a version | Rollback stays safe | Bigger documents and more RU (Cosmos request units) for a while |
| Release readers first | Every step can be undone | One more release for each change |
| Publishing both versions | Old and new readers both work | Duplicate traffic and filter rules |
| Patch or extension data | No silent loss of fields | More complex models and converters |

#### Follow-up question and quick answer

> **Follow-up:** After the rollback, the change feed keeps sending green's v2 documents to blue's processors. What now?
>
> **Quick answer:** Change feed processors are readers too. They get the latest version of every changed document. So they need the same tolerant reader and the same N-1 tests. Fix the processor and let it continue from its lease (its saved position). Do not move the leases back unless repeating the actions does no harm.

> 🔗 **Go deeper:** [Cosmos DB: schema evolution without ALTER](#db-schema-migrations/h-cosmos-db-schema-evolution-without-alter) · [Q224. Versioning ItemGranted across three event shapes](#sa-m05/h-q224-versioning-itemgranted-across-three-event-shapes)

### Q950. Fleet migration halted at 1,100 of 3,000 tenants

> **Scenario.** A B2B software company with 3,000 customer databases rolls out a table change through its pipeline. After 1,100 succeed, a lock timeout stops the run. Mixed versions remain for two days, while the app expects one. How do you design changes across all databases with version support, waves and resumable runs?

> **The idea:** With thousands of databases, some will fail. Make each change safe to retry and support both versions during the rollout.

#### Architectural answer

**1. Root cause / core challenge**

The lock timeout was the one part that worked. Database 1,101 had a long transaction. It is better to fail fast than to make every user wait behind the lock that the structure change (DDL) needs.

Three design gaps turned one busy tenant into a two-day incident:

1. **One failure stopped everything.** The pipeline ran tenants one by one in a loop and stopped at the first error. A short, temporary failure for one tenant was treated as a failure for all.
2. **No safe way to continue.** The scripts were not idempotent (safe to run twice), and there was no record per tenant. Running again would have repeated the change on the 1,100 finished databases. So the team checked them by hand.
3. **The app expected one version.** The release supported only the new database structure. So 1,900 tenants had errors for two days. The other choice, the old app on the new structure, was just as bad.

**How to prove it:**

- Check which version each database has, using the migration history table in each one.
- Find error 1222 (lock request time-out) for tenant 1,101, and the session blocking it, in `sys.dm_exec_requests`.
- Match each tenant's app errors with that tenant's database version.

**2. Production architectural fix**

1. **Stop the harm now.** Hotfix the app to read each tenant's database version from a registry (a central list) and act on it. Then run the remaining 1,900 tenants again, with retries.
2. **A compatibility rule.** Every fleet-wide migration only adds things. App release N works on schema S **and** S+1. Code that needs S+1 is behind a flag per tenant. The flag turns on only when the registry says that tenant is on S+1. Removal (contract) steps are a later, separate run.
3. **One registry as the only source of truth.** A catalog table holds `(TenantId, Database, Version, State, Attempts, LastError)`. Each database also keeps its own history table. The controller (orchestrator), the app and the dashboards all read the registry.
4. **A controller that expects failures.** Azure SQL elastic jobs fit changes made only with T-SQL:
   - target groups find servers and pools when the job runs;
   - steps retry automatically, by default 10 times, waiting longer each time (exponential back-off);
   - Learn requires scripts to be idempotent;
   - `@max_parallelism` limits how many databases run at once in each elastic pool;
   - the default JA100 agent tier connects to 100 targets at once, and higher tiers go up to JA800.

   Illustrative: at 30 seconds each, 3,000 databases take about 15 minutes with 100 at a time, or 25 hours one at a time. For changes that mix code and data, use Durable Functions fan-out (many parallel tasks) over the registry.

```sql
-- Run in the job database (shape only - check the current docs)
EXEC jobs.sp_add_jobstep
  @job_name = N'schema-v42',
  @step_name = N'expand',
  @target_group_name = N'wave-2-ten-percent',
  @command = N'SET LOCK_TIMEOUT 5000;
IF COL_LENGTH(''dbo.Invoice'', ''TaxCode'') IS NULL
    ALTER TABLE dbo.Invoice ADD TaxCode varchar(8) NULL;
EXEC dbo.usp_RecordSchemaVersion 42;',
  @retry_attempts = 5,
  @initial_retry_interval_seconds = 60,
  @max_parallelism = 10;
```

5. **Waves (groups) with checks between them.** Each check looks at the wave's failure rate, app error targets (SLOs) per tenant, and log-write load on the pool.

```mermaid
flowchart LR
  W0["Wave 0<br/>internal tenants"] --> G1{"Gate: errors,<br/>pool load"}
  G1 --> W1["Wave 1<br/>1 percent"]
  W1 --> G2{"Gate"}
  G2 --> W2["Wave 2<br/>10 percent"]
  W2 --> G3{"Gate"}
  G3 --> W3["Wave 3<br/>rest, by pool and region"]
  G1 -.->|"over threshold"| HOLD["Halt fleet,<br/>keep app compatible"]
  W2 -.->|"single failure"| Q["Quarantine tenant,<br/>retry later"]
```

   A single failure is set aside and retried. Only a failure rate above the limit (illustrative: 1% of a wave) stops the whole fleet.

6. **Be gentle with locks.** Use a short `LOCK_TIMEOUT`, then retry after a random wait (jitter). Use `WAIT_AT_LOW_PRIORITY` with `ABORT_AFTER_WAIT = SELF` for online index rebuilds and partition switches. Use resumable online index builds, and run each tenant in its own quiet hours.
7. **Continue based on state.** A new run handles only tenants whose state is not `Done`.
8. **Guardrail.** Alert when versions stay different for more than 24 hours (illustrative), and when any tenant fails N attempts. The app's readiness check confirms the lowest database version it needs.

**3. Key trade-offs**

- **Supporting two database versions** needs extra code paths and tests until the contract step.
- **Waves** are slower but limit the damage. A full rollout takes days, not minutes.
- **Elastic jobs** are simple for T-SQL. A controller you write yourself handles steps that mix code and data, but you must make it reliable.

#### Follow-up question and quick answer

> **Follow-up:** One very large (whale) tenant needs a six-hour data backfill as part of S+1. How does that fit the waves?
>
> **Quick answer:** Split it in two. The add step that changes only metadata runs for the whole fleet in the waves. The backfill is a separate job for that tenant, with limited speed, able to resume, and with its own registry state, such as `S+1 backfilling`. The tenant's feature flag waits for `Done`. So the large tenant never delays the other 2,999.

> 🔗 **Go deeper:** [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Q555. Pools, serverless or shared schema for 1,500 HR databases](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases) · [Q626. Nullable column migration stuck in the lock queue](#sa-m13/h-q626-nullable-column-migration-stuck-in-the-lock-queue)

> **Module 19 is complete.** The answers continue in [Module 20 answers · HA, Observability and Live Debugging](#sa-m20).

## Summary

- Plan for keys and secrets to rotate, be deleted and be recovered, and practise it.
- Tune firewalls with narrow, owned exceptions, and measure before you enforce.
- Code, policy and audit records only help if manual changes and exemptions are controlled.
- Build machines and images are part of your security boundary.
- Release in reversible steps, especially when data shapes change.

## Next steps

- [Module 20 answers](#sa-m20)
- [Module 18 answers](#sa-m18)

## Sources

- [Key Vault service limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits)
- [Key Vault throttling guidance](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-throttling)
- [Secure your Key Vault secrets (caching, rotation, dual credentials)](https://learn.microsoft.com/en-us/azure/key-vault/secrets/secure-secrets)
- [Dual-credential rotation tutorial](https://learn.microsoft.com/en-us/azure/key-vault/secrets/tutorial-rotation-dual)
- [Key Vault with Event Grid (near-expiry 30 days)](https://learn.microsoft.com/en-us/azure/key-vault/general/event-grid-overview)
- [Secrets Store CSI driver configuration options (rotation poll)](https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-configuration-options)
- [Azure RBAC vs access policies (Contributor self-grant warning)](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-access-policy)
- [Migrate to Azure RBAC from access policies](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-migration)
- [Plan for Azure RBAC as the default access control model](https://learn.microsoft.com/en-us/azure/key-vault/general/access-control-default)
- [Update the Key Vault API version you use (retirement, KQL)](https://learn.microsoft.com/en-us/azure/key-vault/general/migrate-api-version)
- [What's new for Key Vault (supported API versions, SDK releases)](https://learn.microsoft.com/en-us/azure/key-vault/general/whats-new)
- [Key Vault built-in policy definitions](https://learn.microsoft.com/en-us/azure/key-vault/policy-reference)
- [Key Vault soft-delete](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview)
- [Key Vault recovery and purge protection](https://learn.microsoft.com/en-us/azure/key-vault/general/key-vault-recovery)
- [Azure Policy exemption structure](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/exemption-structure)
- [Azure resource naming rules (Key Vault)](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/resource-name-rules)
- [AzureRM provider features block (key_vault)](https://github.com/hashicorp/terraform-provider-azurerm/blob/main/website/docs/guides/features-block.html.markdown)
- [Key Vault Azure RBAC guide](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide)
- [Azure built-in roles for Security (Key Vault Contributor)](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/security#key-vault-contributor)
- [Key Vault private link diagnostics](https://learn.microsoft.com/en-us/azure/key-vault/general/private-link-diagnostics)
- [App Service Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references)
- [Azure Policy denyAction effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-deny-action)
- [Choose an Azure key management solution](https://learn.microsoft.com/en-us/azure/security/fundamentals/key-management-choose)
- [Azure Cloud HSM overview](https://learn.microsoft.com/en-us/azure/cloud-hsm/overview)
- [Azure Cloud HSM backup and restore](https://learn.microsoft.com/en-us/azure/cloud-hsm/backup-restore)
- [Azure Cloud HSM is generally available (Tech Community)](https://techcommunity.microsoft.com/blog/azureinfrastructureblog/microsoft-azure-cloud-hsm-is-now-generally-available/4396081)
- [Managed HSM scaling guidance](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/scaling-guidance)
- [Managed HSM multi-region replication](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/multi-region-replication)
- [Managed HSM security domain](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/security-domain)
- [Managed HSM disaster recovery guide](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/disaster-recovery-guide)
- [Secrets Store CSI driver: secret auto rotation](https://secrets-store-csi-driver.sigs.k8s.io/topics/secret-auto-rotation)
- [Customer-managed keys for Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/customer-managed-keys-overview)
- [Azure SQL customer-managed TDE](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-byok-overview)
- [Cosmos DB customer-managed keys](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-setup-customer-managed-keys)
- [Service Bus customer-managed keys](https://learn.microsoft.com/en-us/azure/service-bus-messaging/configure-customer-managed-key)
- [Key Vault backup and restore](https://learn.microsoft.com/en-us/azure/key-vault/general/backup)
- [Key Vault key auto-rotation](https://learn.microsoft.com/en-us/azure/key-vault/keys/how-to-configure-key-rotation)
- [Key Vault network security](https://learn.microsoft.com/en-us/azure/key-vault/general/network-security)
- [Key Vault trusted services list](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-vnet-service-endpoints)
- [Storage account Bicep reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.storage/storageaccounts)
- [Azure SQL TDE with customer-managed keys](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-byok-overview?view=azuresql)
- [Azure SQL database-level TDE CMK](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-byok-database-level-overview?view=azuresql)
- [Cosmos DB cross-tenant customer-managed keys](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-setup-cross-tenant-customer-managed-keys)
- [Cosmos DB Always Encrypted](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-always-encrypted)
- [Cosmos DB service quotas](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Azure Blobs backup overview](https://learn.microsoft.com/en-us/azure/backup/blob-backup-overview)
- [Server-side encryption of managed disks](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-encryption)
- [Disk encryption set Bicep reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.compute/diskencryptionsets)
- [Key vault for Azure Disk Encryption](https://learn.microsoft.com/en-us/azure/virtual-machines/windows/disk-encryption-key-vault)
- [Migrate from Azure Disk Encryption to encryption at host](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-encryption-migrate)
- [Confidential VMs overview](https://learn.microsoft.com/en-us/azure/confidential-computing/confidential-vm-overview)
- [Confidential containers on AKS (preview)](https://learn.microsoft.com/en-us/azure/aks/confidential-containers-overview)
- [Confidential Containers on AKS concept page](https://learn.microsoft.com/en-us/azure/confidential-computing/confidential-containers-on-aks-preview)
- [Retirement notice AZ502044, Confidential Containers preview on AKS (mirror)](https://mc.merill.net/message/AZ502044)
- [Azure Confidential Clean Rooms](https://learn.microsoft.com/en-us/azure/confidential-computing/confidential-clean-rooms)
- [Confidential containers on Azure Container Instances](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-confidential-overview)
- [Secure key release with attestation](https://learn.microsoft.com/en-us/azure/confidential-computing/concept-skr-attestation)
- [Secure key release policy examples](https://learn.microsoft.com/en-us/azure/confidential-computing/skr-policy-examples)
- [Key Vault secure key release policy grammar](https://learn.microsoft.com/en-us/azure/key-vault/keys/policy-grammar)
- [Key Vault Create Key REST API (immutable release policy, exportable)](https://learn.microsoft.com/en-us/rest/api/keyvault/keys/create-key/create-key)
- [Attestation-gated Secure Key Release pattern with Trusted Launch](https://learn.microsoft.com/en-us/azure/virtual-machines/secure-key-release-pattern-trusted-launch)
- [Azure Attestation token examples (SEV-SNP claims)](https://learn.microsoft.com/en-us/azure/attestation/attestation-token-examples)
- [Azure Attestation claim sets (SGX mrsigner rotation, SEV-SNP claims)](https://learn.microsoft.com/en-us/azure/attestation/claim-sets)
- [Managed HSM local RBAC built-in roles](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/built-in-roles)
- [Azure confidential computing overview](https://learn.microsoft.com/en-us/azure/confidential-computing/overview)
- [Azure confidential GPU options (NCCadsH100v5)](https://learn.microsoft.com/en-us/azure/confidential-computing/gpu-options)
- [DCasv5 size series (no local disk, no accelerated networking)](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/general-purpose/dcasv5-series)
- [GA of AMD confidential VMs for Azure Databricks (Nov 2023)](https://techcommunity.microsoft.com/blog/azuredatablog/announcing-the-general-availability-of-amd-based-confidential/3980969)
- [Customer Lockbox for Microsoft Azure](https://learn.microsoft.com/en-us/azure/security/fundamentals/customer-lockbox-overview)
- [Front Door WAF DRS rule groups, anomaly scoring and DRS 2.2](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-drs)
- [Front Door WAF exclusion lists](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-exclusion)
- [Tune Azure Front Door WAF](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-tuning)
- [GA: Front Door profile and route level WAF policies (AZ578153)](https://mc.merill.net/message/AZ578153)
- [Application Gateway WAF exclusion lists](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-waf-configuration)
- [Application Gateway WAF request size limits and body inspection](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-waf-request-size-limits)
- [Application Gateway DRS and CRS rule groups and anomaly scoring](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-crs-rulegroups-rules)
- [Application Gateway per-site and per-URI WAF policies](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/per-site-policies)
- [Troubleshoot WAF for Application Gateway](https://learn.microsoft.com/en-us/troubleshoot/azure/web-application-firewall/web-application-firewall-troubleshoot)
- [Azure WAF and Azure Policy built-in definitions](https://learn.microsoft.com/en-us/azure/web-application-firewall/shared/waf-azure-policy)
- [Defender for Storage on-upload malware scanning](https://learn.microsoft.com/en-us/azure/defender-for-cloud/on-upload-malware-scanning)
- [Azure WAF managed ruleset support policy (N, N-1, N-2; DRS 1.x dates)](https://learn.microsoft.com/en-us/azure/web-application-firewall/ruleset-support-policy)
- [Azure subscription and service limits (Application Gateway WAF, Front Door WAF, App Service)](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Azure DDoS Protection tier comparison](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-sku-comparison)
- [Azure DDoS Protection features (mitigation, adaptive tuning)](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-features)
- [Azure DDoS Protection custom policy](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-custom-policy-overview)
- [Create a DDoS custom policy with Azure CLI](https://learn.microsoft.com/en-us/azure/ddos-protection/manage-ddos-custom-policy-cli)
- [Azure DDoS Rapid Response](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-rapid-response)
- [Azure DDoS Protection monitoring data reference (metrics, log categories)](https://learn.microsoft.com/en-us/azure/ddos-protection/monitor-ddos-protection-reference)
- [Azure DDoS Protection FAQ (pricing model, 15-IP guidance, no allowlist, PaaS)](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-faq)
- [Azure DDoS Protection pricing (cost protection, WAF discount, billing model)](https://azure.microsoft.com/en-us/pricing/details/ddos-protection/)
- [DDoS protection on Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-ddos)
- [Application (Layer 7) DDoS protection with Azure WAF](https://learn.microsoft.com/en-us/azure/web-application-firewall/application-ddos-protection)
- [HTTP DDoS ruleset on Front Door WAF](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/http-ddos-ruleset)
- [WAF rate limiting for Azure Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [App Service automatic scaling (maximum burst, maximum scale limit)](https://learn.microsoft.com/en-us/azure/app-service/manage-automatic-scaling)
- [SqlClient connection pooling (Max Pool Size, scale-out budgeting)](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling)
- [Terraform azurerm backend](https://developer.hashicorp.com/terraform/language/backend/azurerm)
- [Terraform state locking and force-unlock](https://developer.hashicorp.com/terraform/language/state/locking)
- [terraform plan command (-detailed-exitcode, -refresh-only, -lock-timeout)](https://developer.hashicorp.com/terraform/cli/commands/plan)
- [terraform apply command (saved plans, -auto-approve)](https://developer.hashicorp.com/terraform/cli/commands/apply)
- [Saved plan is stale error (HashiCorp Discuss)](https://discuss.hashicorp.com/t/question-on-error-saved-plan-is-stale/52912)
- [Terraform removed block](https://developer.hashicorp.com/terraform/language/block/removed)
- [Store Terraform state in Azure Storage](https://learn.microsoft.com/en-us/azure/developer/terraform/store-state-in-azure-storage)
- [Azure Pipelines approvals and checks, exclusive lock and lockBehavior](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals?view=azure-devops)
- [GitHub Actions workflow concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- [AzureRM network_security_group resource docs (inline rules note)](https://github.com/hashicorp/terraform-provider-azurerm/blob/main/website/docs/r/network_security_group.html.markdown)
- [Azure Resource Graph: get resource changes](https://learn.microsoft.com/en-us/azure/governance/resource-graph/changes/get-resource-changes)
- [Bicep what-if](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-what-if)
- [Validate Bicep changes and gate deployments](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/validation-deployment-gates)
- [Deployment stacks what-if and drift detection](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks-what-if)
- [Noise reduction in deployment stack what-if](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks-what-if-noise-reduction)
- [Deployment stacks (Bicep)](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks)
- [Deployment stacks known issues and limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks-known-issues)
- [Azure Blueprints retirement FAQ](https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement-faq)
- [Azure Blueprints lifecycle and unassignment](https://learn.microsoft.com/en-us/azure/governance/blueprints/concepts/lifecycle)
- [Azure Blueprints resource locking](https://learn.microsoft.com/en-us/azure/governance/blueprints/concepts/resource-locking)
- [AzureRM provider 5.0 GA announcement](https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available)
- [AzureRM 5.0 upgrade guide](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/guides/5.0-upgrade-guide)
- [AzureRM provider resource provider registrations](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs#resource-provider-registrations)
- [AzureRM provider releases](https://github.com/hashicorp/terraform-provider-azurerm/releases)
- [Resource provider registration errors](https://learn.microsoft.com/en-us/azure/azure-resource-manager/troubleshooting/error-register-resource-provider)
- [Azure Policy: safe deployment of policy assignments](https://learn.microsoft.com/en-us/azure/governance/policy/how-to/policy-safe-deployment-practices)
- [Azure Policy: assignment structure (enforcement mode, resource selectors, overrides)](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/assignment-structure)
- [Azure Policy: enrollment structure](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/enrollment-structure)
- [Azure Policy: compliance states and percentage](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/compliance-states)
- [Azure Policy pattern: field properties (allowed locations)](https://learn.microsoft.com/en-us/azure/governance/policy/samples/pattern-fields)
- [Azure Functions: storage considerations](https://learn.microsoft.com/en-us/azure/azure-functions/storage-considerations)
- [Azure Monitor Activity Log](https://learn.microsoft.com/en-us/azure/azure-monitor/platform/activity-log)
- [Resource Graph: get resource changes](https://learn.microsoft.com/en-us/azure/governance/resource-graph/how-to/get-resource-changes)
- [Resource Graph: changes overview (14-day retention)](https://learn.microsoft.com/en-us/azure/governance/resource-graph/changes/resource-graph-changes)
- [Azure DevOps auditing](https://learn.microsoft.com/en-us/azure/devops/organizations/audit/azure-devops-auditing)
- [Microsoft Entra ID and PCI DSS Requirement 6](https://learn.microsoft.com/en-us/entra/standards/pci-requirement-6)
- [Microsoft Entra ID and PCI DSS Requirement 10](https://learn.microsoft.com/en-us/entra/standards/pci-requirement-10)
- [What is the EU Data Boundary?](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-learn)
- [EU Data Boundary: configuring Azure non-regional services](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-configure-azure-nonregional-services)
- [EU Data Boundary: services excluded](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-excluded-services)
- [EU Data Boundary: temporary partial transfers](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-temporary-partial-transfers)
- [EU Data Boundary: ongoing partial transfers](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-ongoing-partial-transfers)
- [EU Data Boundary: continuing transfers for all services](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-transfers-for-all-services)
- [Azure Resource Manager: configure data boundary](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/manage-data-boundary)
- [Managed DevOps Pools: configure scaling (agent state)](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/configure-scaling)
- [Managed DevOps Pools: configure security](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/configure-security)
- [Managed DevOps Pools: configure identity](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/configure-identity)
- [Managed identity best practice recommendations](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations)
- [Microsoft Entra sign-in logs (managed identity sign-ins)](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-sign-ins)
- [Microsoft Defender for Resource Manager](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-resource-manager-introduction)
- [Azure Pipelines: protect secrets in pipelines](https://learn.microsoft.com/azure/devops/pipelines/security/secrets)
- [Azure Pipelines: set secret variables (masking limits)](https://learn.microsoft.com/azure/devops/pipelines/process/set-secret-variables)
- [Azure Pipelines: logging commands, task.setsecret](https://learn.microsoft.com/azure/devops/pipelines/scripts/logging-commands)
- [Azure Pipelines: retention policies and run deletion](https://learn.microsoft.com/azure/devops/pipelines/policies/retention)
- [Workload identity federation for Azure service connections GA (Feb 2024)](https://devblogs.microsoft.com/devops/workload-identity-federation-for-azure-deployments-is-now-generally-available/)
- [Convert service connections to the Microsoft Entra issuer (retirement 1 July 2027)](https://learn.microsoft.com/azure/devops/pipelines/release/convert-service-connections)
- [Azure SQL: Microsoft Entra-only authentication](https://learn.microsoft.com/azure/azure-sql/database/authentication-azure-ad-only-authentication)
- [AKS Image Integrity (preview)](https://learn.microsoft.com/azure/aks/image-integrity)
- [ACR: verify signatures with Ratify and Azure Policy on AKS](https://learn.microsoft.com/azure/container-registry/container-registry-tutorial-verify-with-ratify-aks)
- [ACR: sign images with Notation and Artifact Signing](https://learn.microsoft.com/azure/container-registry/container-registry-tutorial-sign-verify-notation-artifact-signing)
- [Artifact Signing (formerly Trusted Signing) GA announcement](https://techcommunity.microsoft.com/blog/microsoft-security-blog/-/4482789)
- [ACR: import container images](https://learn.microsoft.com/azure/container-registry/container-registry-import-images)
- [ACR: manage OCI and supply chain artifacts with ORAS](https://learn.microsoft.com/azure/container-registry/container-registry-manage-artifact)
- [AKS built-in policy definitions (allowed images, Image Integrity initiative)](https://learn.microsoft.com/azure/aks/policy-reference)
- [GitHub: Artifact Attestations GA (June 2024)](https://github.blog/changelog/2024-06-25-artifact-attestations-is-generally-available/)
- [GitHub: using artifact attestations for build provenance](https://docs.github.com/actions/security-guides/using-artifact-attestations-to-establish-provenance-for-builds)
- [Microsoft sbom-tool (SPDX 2.2 and 3.0)](https://github.com/microsoft/sbom-tool)
- [Defender for Cloud: vulnerability management for containers](https://learn.microsoft.com/azure/defender-for-cloud/agentless-vulnerability-assessment-azure)
- [Defender for Cloud: containers support matrix (gated deployment GA)](https://learn.microsoft.com/azure/defender-for-cloud/support-matrix-defender-for-containers)
- [Defender for Cloud: gated deployment overview](https://learn.microsoft.com/azure/defender-for-cloud/runtime-gated-overview)
- [Defender for Cloud: configure gated deployment rules](https://learn.microsoft.com/azure/defender-for-cloud/enablement-guide-runtime-gated)
- [Defender for Cloud: risk prioritisation](https://learn.microsoft.com/azure/defender-for-cloud/risk-prioritization)
- [Defender for Cloud: security recommendations and risk factors](https://learn.microsoft.com/azure/defender-for-cloud/security-recommendations)
- [Defender for Cloud: governance rules](https://learn.microsoft.com/azure/defender-for-cloud/governance-rules)
- [Defender for Cloud: attack path analysis for containers](https://learn.microsoft.com/azure/defender-for-cloud/how-to-test-attack-path-and-security-explorer-with-vulnerable-container-image)
- [Flux: Kustomization API (prune, deletionPolicy, inventory)](https://fluxcd.io/flux/components/kustomize/kustomization/)
- [Flux kustomize-controller source (garbage collection inclusions, suspend)](https://github.com/fluxcd/kustomize-controller/blob/main/internal/controller/kustomization_controller.go)
- [Azure Arc/AKS: GitOps with Flux v2](https://learn.microsoft.com/azure/azure-arc/kubernetes/conceptual-gitops-flux2)
- [Azure Arc: extensions release notes (Azure Policy extension DELETE operations)](https://learn.microsoft.com/azure/azure-arc/kubernetes/extensions-release)
- [Argo CD: diffing customisation (ignoreDifferences)](https://argo-cd.readthedocs.io/en/stable/user-guide/diffing/)
- [Argo CD: automated sync, self-heal and self-heal timeout](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
- [Argo CD: sync options (RespectIgnoreDifferences, ServerSideApply)](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/)
- [Kubernetes: Horizontal Pod Autoscaling, migrating Deployments to autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)
- [Argo CD: declarative setup, cluster secrets and AKS workload identity](https://argo-cd.readthedocs.io/en/stable/operator-manual/declarative-setup/)
- [Learn: GitOps with Argo CD extension (GA for AKS, preview for Arc)](https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-argocd)
- [Learn: Fleet Manager intelligent resource placement](https://learn.microsoft.com/azure/kubernetes-fleet/concepts-resource-placement)
- [Learn: Fleet Manager fleets and member clusters](https://learn.microsoft.com/azure/kubernetes-fleet/concepts-fleet)
- [Message Center: Fleet Manager resource placement GA](https://mc.merill.net/message/AZ567931)
- [KubeFleet: components and agent-based pull mode](https://kubefleet.dev/docs/concepts/components/)
- [argocd-agent documentation](https://argocd-agent.readthedocs.io/latest/)
- [Argo Rollouts: analysis and progressive delivery](https://argoproj.github.io/argo-rollouts/features/analysis/)
- [Argo Rollouts: traffic management, setHeaderRoute](https://argoproj.github.io/argo-rollouts/features/traffic-management/)
- [Learn: Container Apps session affinity](https://learn.microsoft.com/azure/container-apps/sticky-sessions)
- [Learn: Container Apps revisions](https://learn.microsoft.com/azure/container-apps/revisions)
- [Learn: App Configuration targeting filter](https://learn.microsoft.com/azure/azure-app-configuration/howto-targetingfilter)
- [Learn: .NET feature management reference, variant allocation seed](https://learn.microsoft.com/azure/azure-app-configuration/feature-management-dotnet-reference)
- [Learn: Azure Functions deployment slots](https://learn.microsoft.com/azure/azure-functions/functions-deployment-slots)
- [Learn: How to disable functions in Azure Functions](https://learn.microsoft.com/azure/azure-functions/disable-function)
- [Learn: Service Bus duplicate detection](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection)
- [Learn: ServiceBusProcessor.StopProcessingAsync](https://learn.microsoft.com/dotnet/api/azure.messaging.servicebus.servicebusprocessor.stopprocessingasync)
- [App Configuration .NET provider: refresh intervals and feature flags](https://learn.microsoft.com/en-us/azure/azure-app-configuration/reference-dotnet-provider)
- [Feature management overview](https://learn.microsoft.com/en-us/azure/azure-app-configuration/feature-management-overview)
- [Istio-based service mesh add-on for AKS](https://learn.microsoft.com/en-us/azure/aks/istio-about)
- [Argo Rollouts: Istio traffic management](https://argo-rollouts.readthedocs.io/en/stable/features/traffic-management/istio/)
- [ALTER TABLE (online add column, WAIT_AT_LOW_PRIORITY)](https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-table-transact-sql)
- [SET LOCK_TIMEOUT](https://learn.microsoft.com/en-us/sql/t-sql/statements/set-lock-timeout-transact-sql)
- [System.Text.Json: unmapped members](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/missing-members)
- [Cosmos DB .NET SDK v3 serializer options](https://learn.microsoft.com/en-us/dotnet/api/microsoft.azure.cosmos.cosmosclientoptions.serializer)
- [Service Bus dead-letter queues and max delivery count](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Schema Registry in Azure Event Hubs: compatibility modes](https://learn.microsoft.com/en-us/azure/event-hubs/schema-registry-concepts)
- [Elastic jobs overview](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-jobs-overview)
- [jobs.sp_add_jobstep (elastic jobs)](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-add-jobstep-elastic-jobs-transact-sql)
