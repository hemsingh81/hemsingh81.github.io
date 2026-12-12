---
title: Module 19 answers · Zero Trust and DevSecOps (Q901–Q950)
track: Solution Architect Interview Encyclopedia
date: 2026-12-12
summary: Full architectural answers to the Module 19 scenarios on making security controls and release machinery dependable in production: Key Vault, Managed HSM and secret rotation, customer-managed keys and confidential computing, WAF tuning and DDoS Protection, infrastructure as code, drift and policy guardrails, supply chain, pipeline secrets and GitOps, and progressive delivery with zero-downtime database change, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 19 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to treat every security control and release mechanism as something that can itself fail: Key Vault, Managed HSM and secret rotation; customer-managed keys and confidential computing; WAF tuning and DDoS Protection; infrastructure as code, drift and policy guardrails; supply chain, pipeline secrets and GitOps; and progressive delivery with zero-downtime database change.

**All 50 answers are here: Q901–Q950.** The next module continues in [Module 20 answers](#sa-m20). The titles are also listed in [Index Part 4](#sa-index-4/h-module-19-zero-trust-security-compliance-devsecops-q901-q950). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics), [Module 16 answers](#sa-m16) (vector databases and hybrid search), [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines) and [Module 18 answers](#sa-m18) (identity protocols).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn, the HashiCorp, Flux, Argo and other project documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and Bicep, Terraform, KQL, YAML, JSON or shell snippets marked "shape only" show the idea rather than a tested script. The security answers describe attacks only as far as needed to defend against them. Timings and volumes not in a scenario are illustrative. No prices are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Key Vault, Managed HSM and secret rotation (Q901–Q909)

### Q901. Key Vault 429s during a checkout on-sale

> **Scenario.** A global ticketing marketplace's 300 checkout pods read 12 secrets from Key Vault on every request rather than at start-up. During a big on-sale the vault starts returning 429s, token signing fails and checkout errors reach 18%. What is the fix in the read path, and how do you balance caching against rotation freshness?

#### Architectural answer

**1. Root cause / core challenge**

Key Vault is being used as a database, and Learn says plainly that its limits aren't designed for that. For secret reads, the limit is **4,000 transactions per 10 seconds, per vault, per region**: about 400 a second. A subscription-wide cap of five times the per-vault limit covers all transaction types.

Do the arithmetic. At 12 secret reads per checkout, 400 reads a second supports about **33 checkouts a second across the whole fleet**, however many pods you add.

Signing failed because the signing key sits in the same throttled vault, and each `sign` call has its own smaller budget: 2,000 per 10 seconds for an RSA 2,048-bit HSM key. Failed 429s don't count towards the limit, but 300 pods retrying at once keep the vault pinned at it.

**How to prove it:**

- Vault metrics: `ServiceApiResult` split by status code shows 429s rising with traffic.
- `AuditEvent` logs show `SecretGet` volume roughly equal to checkout RPS × 12.

**2. Production architectural fix**

1. **Stop the bleeding.** Set the SDK retry to exponential back-off with jitter (Learn's sample: 2-second delay, 16-second maximum, 5 retries). Ship a hotfix that reads the 12 secrets once at start-up and holds them in memory.
2. **Cache in memory, refresh in the background.** Learn's guidance is to cache retrieved secrets in memory, reuse them, and re-read only when the cached copy stops working. Build a small secret cache:
   - Refresh each secret on a timer, for example every 5 minutes, with random jitter so 300 pods don't refresh together.
   - Force a refresh when a dependency rejects the credential (401, login failed), at most once per interval.
   - If a refresh fails, keep serving the last good value and alert. Never fail a checkout because a refresh failed.
3. **On AKS, let the CSI driver do the polling.** The Secrets Store CSI driver with `--enable-secret-rotation` polls every 2 minutes by default (`--rotation-poll-interval` changes it) and rewrites the mounted files. The app must watch those files. Environment variables from a synced Kubernetes Secret don't change until the pod restarts. Load scales with pods × secrets ÷ interval. At 300 × 12 ÷ 120 s, that is about 30 reads a second, far below the limit.
4. **Take signing off the hot path.**
   - Verification never needs the vault. Cache the public key, as Learn recommends.
   - A remote `sign` call per checkout won't scale. Either give each pod a short-lived signing key, endorsed once by the Key Vault key, or move signing to Managed HSM, whose dedicated pools have higher limits; size it from its scaling guidance.
5. **Remove secrets you don't need.** Learn suggests Microsoft Entra authentication where the target supports it, so database, storage and messaging credentials become managed-identity tokens. Learn also recommends one vault per app per region.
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

**Caching versus freshness.** The cache TTL is the longest a pod can run on an old value. That is safe only if the old value still works. So freshness isn't something to fix with a short TTL. Fix it with rotation that overlaps old and new credentials (see [Q902](#sa-m19/h-q902-two-alternating-credentials-for-zero-downtime-rotation)). Then a 5-minute or even 1-hour cache is harmless.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Start-up read only | Simplest; zero runtime calls | A rotation needs a restart |
| Timed refresh plus refresh on auth failure | Fresh within minutes; low load | Cache code to own and test |
| CSI driver mount | No SDK code; predictable load | App must watch files; AKS only |

#### Follow-up question and quick answer

> **Follow-up:** A secret is leaked mid-on-sale. Your caches hold it for 5 minutes. Is that acceptable?
>
> **Quick answer:** The cache is not the exposure; the credential at the source is. Disable or rotate it there first, so the leaked value stops working everywhere. Pods then hit an auth failure and force-refresh to the new version within seconds. If you want more speed, push an invalidation from the `SecretNewVersionCreated` Event Grid event.

> 🔗 **Go deeper:** [Rotation: the two-minute poll](#k8s-secrets-config/h-rotation-the-two-minute-poll) · [Reloading apps when a secret rotates](#k8s-secrets-config/h-reloading-apps-when-a-secret-rotates) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod)

### Q902. Two alternating credentials for zero-downtime rotation

> **Scenario.** An insurer's Event Grid-triggered function rotates a partner database password in place and writes it to Key Vault, but services cache the old value for an hour, so every rotation brings 40 minutes of login failures across 25 services. How do you redesign rotation around two alternating credentials, and what do you rotate first?

#### Architectural answer

**1. Root cause / core challenge**

In-place rotation has a gap. The moment the function changes the password, the old one stops working at the database. But each of the 25 services keeps using it until its one-hour cache expires.

Each cache was loaded at a random time, so each service fails for between zero and 60 minutes; about 40 minutes of fleet-wide failure is what a one-hour TTL predicts. Open pooled connections survive the change, then every new connection fails.

Shortening the TTL only shrinks the gap. It never closes it. Learn's secrets guidance names the real fix: for zero-downtime rotation, give the resource **two sets of credentials**.

**How to prove it:**

- Line up the time the `SecretNewVersionCreated` event fired with the database's failed-login log, split by service.
- The failures for each service should stop at that service's next cache refresh.

**2. Production architectural fix**

Follow the pattern of Learn's dual-credential tutorial. It alternates the two storage keys in successive versions of one secret. The alternate key is regenerated while the current one stays live, which gives every client "a full rotation cycle" to pick up the new value.

```mermaid
flowchart LR
  EG["Event Grid<br/>SecretNearExpiry"] --> FN["Rotation function"]
  FN -->|"1. read latest version<br/>CredentialId = userA"| KV["Key Vault"]
  FN -->|"2. reset password of userB only"| DB["Partner database"]
  FN -->|"3. new version<br/>CredentialId = userB"| KV
  APPS["25 services<br/>cache up to 1 hour"] -->|"still log in as userA"| DB
```

**What to rotate first, in order:**

1. **Fix the readers before the rotator.** Every service must:
   - read the versionless secret;
   - refresh on a timer;
   - force a refresh when a login fails (see [Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale)).

   Store the user name and password together as JSON or a connection string, as Learn advises, so a version always carries a matching pair.
2. **Create the second login with the partner.** `app_svc_a` and `app_svc_b` get identical rights through one database role, never through grants on the login itself. Test each service with both logins before going on.
3. **Seed the secret** with the credential that is live today. Add the tutorial's tags:
   - `CredentialId=app_svc_a`;
   - `ProviderAddress=<server>`;
   - `ValidityPeriodDays=60`;
   - an expiry 60 days out.
4. **Rotate the inactive login first.** The first automated run resets `app_svc_b`, which nothing uses yet, and publishes it as the new version. Services drift to B over the next hour, while A still works.
5. **Gate the next turn.** Before A is ever reset, the database login audit must show no sign-ins as A for longer than the maximum cache TTL. Rotation is now safe whenever the overlap (30 days) is much longer than the TTL (1 hour).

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

**Timing.** Key Vault publishes the near-expiry event **30 days before** a secret version expires. With a 60-day validity, the tutorial's function therefore runs every 30 days. Each login lives about 60 days and overlaps the other for 30. Make the function idempotent and filter on the event's topic and subject. Learn advises not to assume an event came from the vault you expect.

**Guardrails:** alert on rotation-function failures and on logins as the idle credential, and audit with the built-in policy "Secrets should have more than the specified number of days before expiration".

**3. Key trade-offs**

- **Two live credentials double the exposure** during the overlap; only one is handed out.
- **It depends on the partner.** If they can't create a second login, fall back to a planned rotation window. Push a refresh signal from the Event Grid event so caches reload within seconds instead of an hour.
- **Emergency rotation is different.** If a credential leaks, reset the leaked one at once and accept a short failure window. The alternating scheme protects routine rotation, not incident response.
- **The best fix is no password.** If the partner database accepts Microsoft Entra or federated authentication, rotation disappears.

#### Follow-up question and quick answer

> **Follow-up:** A service pins a secret version in its config. What happens after two rotations?
>
> **Quick answer:** It keeps sending the credential from that version. After the second rotation, that login has been reset and its logins fail. Ban version-pinned secret URIs for rotating credentials in code review and in a CI check, and alert on any sign-in as the login that should be idle.

> 🔗 **Go deeper:** [5. Near-expiry events to a rotation Function](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function) · [Q47. Design key and secret rotation across VaultPay](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes)

### Q903. Contributor self-grants vault access, then RBAC migration

> **Scenario.** During an access review at a retail bank, a penetration tester holding only Contributor on a resource group grants themselves get and list on secrets in a vault still using access policies. Why is that possible, and how do you migrate 400 vaults to Azure RBAC without breaking the applications that read them?

#### Architectural answer

**1. Root cause / core challenge**

In the access-policy model, data-plane permissions are a property of the vault resource itself. Anyone who can write the vault can edit that list. Learn states it directly: users with Contributor, Key Vault Contributor, or any role that includes `Microsoft.KeyVault/vaults/write` "can grant themselves data plane access by configuring a Key Vault access policy". The tester did nothing clever. The model allows it.

Under Azure RBAC, granting data access needs `Microsoft.Authorization/roleAssignments/write`, which Owner and User Access Administrator hold and Contributor doesn't.

There is a second trap. Changing `enableRbacAuthorization` needs only `vaults/write`, so a Contributor could switch an RBAC vault **back** to access policies and then grant themselves access. The portal also asks for role-assignment rights; the API doesn't. Migration without a guardrail is reversible by the same people.

**How to prove it:**

- The Activity Log shows a `vaults/write` (access-policy change) by the tester's principal.
- Key Vault `AuditEvent` logs then show `SecretGet` and `SecretList` from the same object ID.
- Azure Resource Graph lists the vaults where `enableRbacAuthorization` is false or null. These are all exposed in the same way.

**2. Production architectural fix**

1. **Contain now.**
   - Remove standing Contributor from people on vault resource groups. Use PIM for elevation.
   - Add an Activity Log alert on `Microsoft.KeyVault/vaults/write` and access-policy writes.
   - Assign the built-in policy **"Azure Key Vault should use RBAC permission model"** in Audit mode to size the problem.
2. **Inventory what is used, not what is granted.** Expand each vault's `accessPolicies` from Resource Graph. Then join it with 30 to 90 days of `AuditEvent` logs to see which identities actually read what. Unused policies are not migrated, so least privilege comes free.
3. **Map to roles.** Use Learn's mapping:
   - Secret Management → Key Vault Secrets Officer;
   - Key Management → Key Vault Crypto Officer;
   - SQL Server Connector → Key Vault Crypto Service Encryption User.

   The Azure Storage, Azure Backup and Azure Information BYOK templates need custom roles. Applications get **Key Vault Secrets User** at vault scope, or at a single secret's scope where secrets are shared. People get group-based roles through PIM.
4. **Fix the IaC before any vault.** Every template must set `enableRbacAuthorization: true`, create the role assignments, and drop the `accessPolicies` resources. Otherwise the next `terraform apply` or Bicep deployment reverts the switch as drift.
5. **Migrate in waves of about 20 to 40 vaults, lowest risk first.**
   - Create the role assignments a day ahead; Learn warns that they take minutes to propagate.
   - Flip the property and watch `AuditEvent` for `Forbidden` results for an hour.
   - Rollback means flipping the property back. Rehearse it on a test vault, and check the current docs on how the stored policies behave.
   - Learn also links a community comparison tool, provided as-is, that checks the assigned roles cover the old policies.
6. **Lock it.** After the last wave, set the policy to **Deny**. Nobody can then create an access-policy vault or flip one back. Give app teams a custom role without `vaults/write` on vaults, or protect vaults with deployment-stack deny settings.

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
| Usage-based mapping | Removes dead access | Needs logs first; rare jobs may be missed |
| Secret-scope assignments | Shared secrets without shared vaults | More role assignments to manage |
| Deny policy after migration | Stops regression and self-grant | Legacy tools that create access-policy vaults fail |
| Waves with rollback | Small blast radius | Weeks of mixed estate |

#### Follow-up question and quick answer

> **Follow-up:** After migration, can an Owner still read any secret?
>
> **Quick answer:** Yes, by assigning themselves a data role. RBAC narrows who can grant access; it doesn't remove that power. Make Owner and User Access Administrator eligible-only through PIM with approval, and alert on role assignments at vault scope. For the keys that matter most, consider a deny assignment or Managed HSM's local RBAC.

> 🔗 **Go deeper:** [Q32. Key Vault: Azure RBAC or access policies?](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently) · [Template 2: role assignment matrix](#sec-managed-identity/h-template-2-role-assignment-matrix-data-plane-per-service-per-environment) · [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents)

### Q904. Key Vault API retirement and the RBAC default

> **Scenario.** A public-sector body has 1,100 vaults across 300 subscriptions, created through the portal, ARM templates, Terraform and old PowerShell runbooks. Key Vault control-plane API versions before 2026-02-01 retire on 27 February 2027, and new vaults now default to Azure RBAC. How do you find what will break, and in what order do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. Learn says all control-plane API versions before `2026-02-01` retire on **27 February 2027**, with "no exception or extension". After that date, vaults keep working, but you can manage them only through `2026-02-01` or later. Learn now marks `2026-05-15` as the recommended stable version.

Two separate changes are hiding here:

1. **Retirement.** It breaks **management callers**: templates, Terraform, runbooks, SDK-based tools and pipelines that create or update vaults, access policies, network rules or ARM child resources (`vaults/secrets`, `vaults/accessPolicies`). The **data plane is unaffected**, so applications reading secrets keep working.
2. **The RBAC default.** With `2026-02-01` or later, a **create** that omits `enableRbacAuthorization` produces an RBAC vault. A template that still declares `accessPolicies` then creates a vault where those policies grant nothing, and its applications get 403. Updates don't change an existing vault's model, and vaults where the property is null keep using access policies.

So the version bump itself can cause the outage the deadline was meant to prevent.

**How to find callers.** The Activity Log doesn't record API versions; Key Vault `AuditEvent` logs do. They cover only requests made while a diagnostic setting was active, with no backfill and up to 90 minutes of latency. A quarterly DR runbook that hasn't run since you turned logging on is invisible. So the logs are evidence, not proof, and you must also scan the code.

**2. Production architectural fix**

Eleven weeks remain, so in this order:

1. **This week, turn on logging everywhere.** Deploy diagnostic settings to one workspace for all 1,100 vaults with the built-in Azure Policy for diagnostic settings at scale. Run Learn's query every week:

```kusto
AzureDiagnostics
| where ResourceProvider =~ "MICROSOFT.KEYVAULT"
| where Category == "AuditEvent"
| where requestUri_s startswith "https://management.azure.com/"
| where strcmp(OperationVersion, "2026-02-01") < 0
| summarize Requests = count(), LastSeen = max(TimeGenerated),
    Operations = make_set(OperationName) by _ResourceId, OperationVersion
```

2. **Scan the code.**
   - Search the repositories for `Microsoft.KeyVault/vaults@` and `apiVersion`. Each child resource declares its own version, so bumping the parent doesn't bump the children.
   - For AzAPI, the version is in the type string. For AzureRM, the provider version decides; check its changelog for which release calls a supported version.
   - Upgrade SDKs to `Azure.ResourceManager.KeyVault` 1.4.0 or later.
   - Upgrade every build agent and Automation account to Azure CLI 2.90.0 or later and Az PowerShell 16.3.0 or later. Runbooks still on the retired AzureRM PowerShell module must be rewritten.
3. **Fix the vault creators before bumping any version.** Add an explicit `enableRbacAuthorization` to every module that creates vaults. Use `true` for new vaults; use `false` only for an access-policy vault you haven't migrated yet, and record it as an exemption. The bump is then a no-op for behaviour.
4. **Bump the shared modules and pipelines next.** They touch the most vaults. Then do the long tail of runbooks, ordered by `LastSeen` and how critical they are.
5. **Exercise the rare jobs on purpose.** Run DR, certificate-renewal and break-glass scripts as dry runs against a test vault before February. Portal operations already use `2026-02-01`.
6. **Guardrails:**
   - A CI lint rule fails any Key Vault API version below `2026-02-01`.
   - The policy **"Azure Key Vault should use RBAC permission model"** denies new access-policy vaults.
   - Migrating the remaining vaults is a separate programme; see [Q903](#sa-m19/h-q903-contributor-self-grants-vault-access-then-rbac-migration).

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

- **An explicit flag everywhere** adds verbosity, but it removes the dependency on API defaults. Keep it even after every vault uses RBAC.
- **Logs versus scanning.** Logs find what ran; scanning finds what exists. You need both, and neither finds a script on a laptop. Announce the date and enforce it through the CI lint.
- **Bumping versions while migrating to RBAC** is tempting. Keep them apart, so an access failure has one cause.

#### Follow-up question and quick answer

> **Follow-up:** A Terraform-managed vault is replaced during the upgrade. What breaks?
>
> **Quick answer:** A replacement is a create. Unless the configuration pins the access model, the new vault may come up with RBAC, and the soft-deleted old vault holds the name. Role assignments and Event Grid subscriptions don't survive a recover either. Gate plans on "no replace" for vaults, and treat any replacement as a change that needs approval.

> 🔗 **Go deeper:** [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide) · [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild)

### Q905. Per-PR vaults collide with purge protection

> **Scenario.** A SaaS company's preview-environment pipeline creates and destroys a Key Vault for every pull request. Once a new policy makes purge protection mandatory, every recreate fails with a name conflict and 600 soft-deleted vaults pile up. What is happening, and how do you redesign naming, retention and the environment lifecycle?

#### Architectural answer

**1. Root cause / core challenge**

Three documented behaviours combine:

1. **Names are global and reserved after delete.** A deleted vault is soft-deleted, and "you can't reuse the name of a key vault that was soft-deleted, until the retention period expires". Retention is 7 to 90 days, 90 by default. It is set at creation and can't be changed afterwards.
2. **Purge protection removes the escape hatch.** Before the policy, the pipeline could purge and reuse `kv-pr-1234`. With purge protection, Learn says it "cannot be disabled or overridden by anyone including Microsoft". The name stays locked until retention ends.
3. **A deterministic name plus destroy-and-recreate on every push** means the second run of any pull request fails.

At the default 90 days, 600 soft-deleted vaults is about seven destroy cycles a day. They purge themselves when retention ends and, in the deleted state, cost almost nothing (HSM key versions used in the last 30 days excepted). The cost is collisions, clutter and audit noise.

**How to prove it:**

- `az keyvault list-deleted --resource-type vault` shows the pile and scheduled purge dates.
- The failing deployment's conflicting name appears in that list.

**2. Production architectural fix**

1. **Unblock today.**
   - Make the name unique for each creation, for example `kvpr1234` plus a short hash of the run ID. It must stay within the 3 to 24 character rule: alphanumerics and hyphens, starting with a letter, with no consecutive hyphens.
   - Or recover the soft-deleted vault when a pull request is reopened. Recovery doesn't restore role assignments or Event Grid subscriptions, so the pipeline must recreate them.
   - Terraform's `recover_soft_deleted_key_vaults` defaults to true. Know whether you want that, because a recovered vault brings back stale secrets.
2. **Fix the lifecycle.** Create the vault once when the pull request opens and keep it until it closes. Destroy on close only, not on every push.
3. **Scope the policy to what it protects.** Purge protection exists so that nobody can destroy irreplaceable key material, such as customer-managed keys or signing keys. Preview vaults hold copies.
   - Assign the "Key vaults should have deletion protection enabled" policy with Deny at the production management groups.
   - Give the preview subscription a policy exemption, with `exemptionCategory` set to **Mitigated** (the intent is met because nothing in it is irreplaceable). Add `expiresOn` and an approver in its metadata, and review it each quarter.
   - If a preview uses a customer-managed key, keep that key in one long-lived preview vault that does have purge protection.
4. **Better still, share one vault per preview environment.** A single vault with purge protection holds the per-PR secrets. Each pull request's managed identity gets Key Vault Secrets User at **secret scope**. Secret names are also reserved while soft-deleted, so include the run suffix in them, or let secrets expire instead of deleting them. One vault per region is well within the 4,000 operations per 10 seconds for preview traffic.
5. **Best of all, remove secrets from previews.** Use managed identities with Microsoft Entra authentication to shared development databases and storage.
6. **If per-PR vaults stay and are exempt:**
   - create them with `softDeleteRetentionInDays: 7` and without purge protection;
   - have the teardown job delete and then purge, using an identity with `Microsoft.KeyVault/locations/deletedVaults/purge/action`, such as Key Vault Purge Operator.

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

7. **Guardrails:** unit-test name generation against the naming rule, report soft-deleted vaults nightly, and raise a ticket before the exemption expires.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Unique name per creation | Unblocks at once | Names pile up for the retention period |
| Exempt previews, 7-day retention and purge | Clean lifecycle | A reviewed exception to a security policy |
| One shared preview vault | One protected vault; no name churn | Per-secret RBAC; shared throttling budget |
| No secrets in previews | Nothing to rotate or purge | Every dependency must support Entra auth |

#### Follow-up question and quick answer

> **Follow-up:** An attacker with pipeline rights deletes the production vault. What does purge protection buy you, and what does it not?
>
> **Quick answer:** It guarantees you can recover the vault and its keys for the whole retention period, so customer-managed-key data stays readable. It doesn't restore role assignments, Event Grid subscriptions or downtime. Add a CanNotDelete lock or deployment-stack deny settings, and alert on any vault delete.

> 🔗 **Go deeper:** [Template 3: Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard) · [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions)

### Q906. Recovered vault still breaks 30 apps

> **Scenario.** A cleanup script running under an automation identity with Key Vault Contributor deletes a media company's production vault. The team recovers it from soft delete within 10 minutes, yet 30 applications keep failing for two hours. Walk me through what you check after recovery, and which controls stop a repeat.

#### Architectural answer

**1. Root cause / core challenge**

Soft delete brings back the vault and its objects, but not everything wired to it. Learn is explicit: when a vault is soft-deleted, integrated services such as **Azure RBAC role assignments and Event Grid subscriptions are deleted**, and recovering the vault "does not restore these services. They must be recreated."

So the vault came back at minute 10 with every secret intact and almost nobody allowed to read it. The two hours were spent on three things:

- **Lost role assignments.** If the vault uses the RBAC model, every app's `Key Vault Secrets User` assignment at vault scope was gone. Assignments at resource-group or subscription scope survived, which is why some apps recovered and others didn't. Access policies are a property of the vault itself, so a vault on the legacy model behaves differently. Check which model it used.
- **Cached failures.** App Service caches Key Vault references and refetches every 24 hours. A reference that fails to resolve gives the app the literal `@Microsoft.KeyVault(...)` string. An app restarted during the outage keeps that bad value until a restart or a refresh call. Pods whose CSI mounts failed sat in `ContainerCreating` or crash-loop back-off.
- **Lost wiring.** Event Grid subscriptions for near-expiry rotation were gone. The private endpoint connection also needs checking: Learn's private-link diagnostics say a Rejected, Failed or Disconnected connection means you create a new private endpoint.

The automation identity could delete the vault because Key Vault Contributor grants `Microsoft.KeyVault/*`. Its NotActions exclude only purge and Managed HSM, so delete is allowed.

**How to prove it:** the Activity Log shows the `vaults/delete` call and its caller. The vault's diagnostic logs show 403s by caller object ID after recovery. Compare those IDs with last week's role-assignment export.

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

1. **Recreate access.** Re-run the IaC that owns the vault's role assignments. If no IaC owns them, rebuild from the 403 list above and from Activity Log role-assignment deletes. Allow several minutes for RBAC to propagate.
2. **Restore the network path.** Check the private endpoint connection state, confirm DNS resolves to the private IP, and check the firewall rules.
3. **Flush caches.** Call App Service's `config/configreferences/appsettings/refresh` endpoint, or restart each app. Run a rolling restart of pods stuck on CSI mounts. Check the portal's Key Vault reference status for each app.
4. **Rewire the integrations:** Event Grid subscriptions, diagnostic settings and alerts. Then verify that rotation still fires.
5. **Smoke test** every consumer before closing.

**Controls that stop a repeat:**

6. **A `CanNotDelete` lock** on every production vault. Key Vault Contributor has only `Microsoft.Authorization/*/read`, so it can't remove locks. Removing one needs Owner or User Access Administrator, ideally through PIM.
7. **An Azure Policy `denyAction` on delete** for vaults tagged `environment=prod`, with `cascadeBehaviors` set to deny, so resource-group deletion is blocked too. It doesn't block subscription deletion. Learn exempts locks themselves from denyAction, so the two layers complement each other. Run it as `auditAction` first.
8. **Least privilege for cleanup.** The cleanup identity works only in non-production subscriptions. It deletes only resources carrying an `expires` tag, using a custom role without production scope.
9. **Purge protection on.** It doesn't stop a delete, but it makes sure a delete can always be undone during the retention period.
10. **Vault configuration as code,** including role assignments, private endpoints and Event Grid subscriptions. The recovery runbook then becomes "recover, then redeploy". Export role assignments nightly as evidence.
11. **Alert** on any `Microsoft.KeyVault/vaults/delete` in the Activity Log.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Lock plus denyAction | Two independent barriers | Legitimate decommissioning needs a break-glass step |
| Role assignments at vault scope | Least privilege | They die with the vault; IaC must own them |
| Purge protection | Delete is always reversible | The name stays reserved for the retention period |

#### Follow-up question and quick answer

> **Follow-up:** Would putting role assignments at resource-group scope have avoided the outage?
>
> **Quick answer:** Yes for access, because they live outside the vault. But every app could then read every vault in that group, which breaks the vault-per-app-per-environment guidance. Keep vault-scope assignments and make IaC the source of truth, so restoring them is one pipeline run.

> 🔗 **Go deeper:** [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps) · [Template 3: Key Vault standard](#sec-managed-identity/h-template-3-key-vault-standard) · [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild)

### Q907. Key Vault Premium, Managed HSM or Cloud HSM

> **Scenario.** A payments processor must keep card-encryption keys in single-tenant FIPS 140-3 Level 3 hardware it controls, and sign 8,000 operations a second at peak. Do you choose Key Vault Premium, Managed HSM or Azure Cloud HSM, and what does each cost in operations, key custody and disaster recovery?

#### Architectural answer

**1. Root cause / core challenge**

There are three separate requirements here: tenancy and custody, FIPS level, and throughput. Each one rules out a different option.

**Check the premise first.** Learn's comparison table (updated December 2026) gives these levels:

- **Key Vault Premium:** FIPS 140-3 Level 3, but only for keys created on HSM Platform 2. Keys on the older Platform 1 are FIPS 140-2 Level 2. It is also **multi-tenant**, and Microsoft holds HSM administrative control, so it fails "single-tenant hardware it controls".
- **Managed HSM:** FIPS 140-3 Level 3, single-tenant, with a customer-controlled security domain.
- **Azure Cloud HSM:** FIPS 140-3 Level 3, single-tenant, with full customer administrative control. It is GA and the successor to Dedicated HSM.

**Now the throughput arithmetic, using RSA-2048 sign:**

- **Premium.** The limit is 2,000 HSM-key operations per 10 seconds per vault, which is 200 a second. The subscription-wide limit is five times the per-vault limit, so about 1,000 a second per subscription. 8,000 a second would need about 40 vaults across 8 subscriptions. That is not a design.
- **Managed HSM.** Learn's benchmark is about 900 signs a second per instance with one partition, and up to three times that with all three. Planning on two partitions gives roughly 1,800 a second, so 8,000 needs **5 instances**. A one-partition guarantee needs **9**. The limit is 5 instances per subscription per region. EC P-256 signs only about 330 a second, so the curve choice matters.
- **Cloud HSM.** It is a three-HSM cluster with client-side load balancing. Learn publishes no throughput figure, so you must load-test before you commit.

**Card-data scope.** If the "card-encryption keys" include PIN processing or payment key management, only Azure Payment HSM (or the Payment HSM v2 preview) carries PCI PIN. Ask this question first.

**2. Production architectural fix**

1. **Cut the HSM call rate before you buy hardware.** If the workload encrypts card data, use envelope encryption. The HSM wraps data keys, and AES runs in the app with a short-lived, cached data key. Learn's scaling guidance recommends this hierarchy. Keep HSM calls for operations that truly must be signed with a hardware key.
2. **For the 8,000 signs a second, choose Azure Cloud HSM** when the signers run on VMs or AKS and can use PKCS#11, JCE, OpenSSL or CNG. The keys never leave customer-administered hardware. The cluster spreads load across three HSMs. Size by load test: start one cluster, measure, and add clusters per region if needed.
3. **Use Managed HSM for Azure PaaS customer-managed keys** (Storage, SQL TDE, disks). Cloud HSM does not integrate with Azure PaaS, so most processors end up running both.
4. **Disaster recovery for each:**
   - **Cloud HSM:** back up to your own storage account through a managed identity, then restore into a non-activated cluster in any region. Cross-region recovery is **manual**, and the endpoint changes.
   - **Managed HSM:** multi-region replication into one extended region, with both regions active, Traffic Manager DNS and writes replicated within about 6 minutes. The cost is a second pool (Learn says billing doubles). You still need the security domain for a purge or full-loss scenario.
5. **Custody.** For Cloud HSM, you own crypto-officer and crypto-user credentials. Lockout after failed attempts is enforced. Run quorum and dual control for CO actions in your own process. For Managed HSM, you own the security-domain quorum (see Q908).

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

- **Premium:** the cheapest and least operational effort, but it fails both custody and throughput here.
- **Managed HSM:** a PaaS experience and Entra RBAC. Sign throughput forces several instances and key replication across them.
- **Cloud HSM:** the best fit for custody and PKCS#11 signing. You run users, client SDKs, the client daemon, backups and cross-region failover yourself.
- **Payment HSM:** required only for PIN-class work, and it carries the heaviest operational load.

#### Follow-up question and quick answer

> **Follow-up:** Why not run nine Managed HSM instances and share the signing key across them?
>
> **Quick answer:** Key material can't move between HSMs with different security domains. You would have to clone one security domain and restore backups into every instance, and that multiplies custody, cost and the replication lag for new keys. Envelope encryption plus one Cloud HSM cluster, sized by load test, is simpler to prove to a PCI assessor.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm)

### Q908. Managed HSM security domain quorum lost

> **Scenario.** During a disaster-recovery drill, a bank restores its Managed HSM into a new region but cannot activate it: two of the three security-domain key holders have left, and the quorum key shares sat on a decommissioned laptop. What should security-domain custody look like, and how do you rehearse it without exposing the keys?

#### Architectural answer

**1. Root cause / core challenge**

A Managed HSM restored into a new instance needs three things:

- the **security domain** file;
- **at least a quorum** of the RSA private keys that encrypt it;
- the latest **full backup**.

Learn is blunt: without the security domain, "all keys are permanently and irrecoverably lost". Microsoft cannot recover it. The bank had the file and the backup, but only one of the private keys it needed.

The failure is custody, not technology:

- Three keys is the minimum Learn allows.
- Shares sat on one general-purpose laptop. Learn forbids storing them on an internet-connected computer and requires each share on a separate device, in separate locations.
- No leaver review: Learn asks for a quorum review when a holder leaves, and at least quarterly.

**Two facts change the response:**

1. **This is a drill, so the source HSM still runs.** A Managed HSM Administrator can download the security domain again with a **new set of wrapping keys and a new quorum**. Learn says this "does not impact any existing keys in the HSM"; only the protecting keys change. The bank can heal its custody today.
2. **The laptop is a confidentiality question too.** If its disposal can't be proven, treat those shares as exposed. Whoever holds a quorum of keys plus a security-domain copy plus a backup could rebuild the HSM. Learn's fix for a compromised security domain is a new HSM.

**2. Production architectural fix**

**Immediately:**

1. **Re-download the security domain from the live HSM** with five new wrapping keys and a quorum of 3. Generate the keys on an air-gapped machine or an offline HSM, as Learn ranks them. Test the new set on a throwaway HSM before you destroy the old copy.
2. **Assess exposure.** If the laptop's wipe certificate exists, record it. If not, plan a migration to a new Managed HSM with a new security domain: re-wrap customer-managed keys and re-encrypt application data under new keys.

**Custody design:**

3. **Use m-of-n with slack,** for example 3-of-5. Learn recommends m ≥ 3, and the maximum quorum is 10. One holder never has physical access to a quorum.
4. **One share per device and per site.** Use encrypted USB tokens or smart cards in safes in different cities, held by people in different reporting lines: security, platform and risk.
5. **Keep a custody register** that records every hand-off. HR leaver events trigger a review, and the bar is "below m + 1 available holders → rekey now".
6. **Guard the admin path.** Put PIM on Managed HSM Administrator, and alert on `SecurityDomainBackup` and `SecurityDomainBackupStatusGet`, as Learn advises.
7. **Reduce how often you need it.** Multi-region replication covers a regional outage without the security domain. A purge or total loss still needs it.

**Rehearse without exposing keys:**

8. Run a **quarterly ceremony.** Create an HSM in an isolated drill subscription and run `init-recovery` to get its exchange key. Holders then run `restore-blob` **offline**: their private keys are used locally to decrypt the domain, and the result is re-encrypted to the exchange key. Learn says the private keys "never" leave that machine. Upload with `--restore-blob`, restore the latest backup, and verify a known key ID. Leave purge protection off on the drill HSM, because Learn says purge protection bills the whole retention period.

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
| 3-of-5 over 2-of-3 | Survives two leavers | More holders to vet and track |
| Offline HSM for the wrapping keys | Strongest custody | Hardware and ceremony overhead |
| Quarterly live ceremony | Proves recovery, not intent | Gathers three senior people each quarter |
| Multi-region replication | Regional failover without the security domain | Second pool billed; not a purge defence |

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks for proof the drill worked without seeing any key. What do you give them?
>
> **Quick answer:** Give them the drill HSM's activation and restore operation records, and a signed test showing the restored key ID verifying a signature made by production. Add the custody register showing which three holders attended, and the purge record of the drill HSM. Nothing in that pack contains key material.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q909. CSI rotation reaches files but not processes

> **Scenario.** A telecom's AKS workloads use the Secrets Store CSI driver with Key Vault rotation enabled, yet after a database password rotation half the pods fail for six hours, even though the mounted files changed within minutes. Why did the processes keep the old value, and how do you make rotation reach running code?

#### Architectural answer

**1. Root cause / core challenge**

The CSI driver did its job. With `enableSecretRotation` on, it polls Key Vault (every 2 minutes by default) and updates the pod mount and any synced Kubernetes Secret.

Learn then puts the rest on you:

- An app reading files "needs to watch for the file change".
- An app using an environment variable must be restarted. Learn suggests a tool such as Reloader.

**Why half the pods failed:**

- **Read once at start-up.** The password was read into a connection string at start-up and never read again. Pods that happened to restart after the rotation picked up the new value. The rest kept the old one.
- **The pool hid it, then exposed it.** Physical connections already authenticated keep working until they are recycled. Failures appeared only as pools opened new connections, so the outage was gradual and partial.
- **Environment variables from a synced Secret.** These never change in a running process.
- **Watchers that miss the update.** Kubelet volumes update by an atomic symlink swap, and some file watchers, .NET's default among them, miss it. A `subPath` mount never sees an update at all. Check your driver version's write behaviour.
- **In-place rotation.** The database invalidated the old password at once, so there was no overlap window.

Six hours was simply how long it took for enough pods to restart naturally.

**How to prove it:**

- `SecretProviderClassPodStatus` shows the new version mounted in each pod.
- The database's failed-login log, grouped by pod IP, matches pods whose start time predates the rotation.
- `kubectl exec` shows the file is new while the app's view (through a debug endpoint) is old.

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

1. **Mitigate:** run `kubectl rollout restart` on every deployment that uses the secret. Watch the failed-login rate fall to zero.
2. **Remove the password if you can.** Azure SQL and Azure Database for PostgreSQL accept Entra tokens. Workload identity plus token authentication means there is nothing to rotate. This is the durable fix for Azure-hosted databases.
3. **If a password must stay, rotate with two credentials.** Use two database logins and alternate between them: create or reset the inactive one, publish it, wait, and only then disable the old one. The overlap absorbs propagation delay.
4. **Make the app reload.** Read the mounted directory as configuration with reload enabled. Set `DOTNET_USE_POLLING_FILE_WATCHER=true` because of the symlink swap. On change, rebuild the connection string and clear the pool. Also, on an authentication failure, re-read the file once before failing.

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

5. **For apps you can't change,** sync to a Kubernetes Secret and annotate the deployment for Reloader. Each rotation then becomes a rolling restart.
6. **Guardrails:**
   - The rotation pipeline disables the old credential only after every `SecretProviderClassPodStatus` reports the new version, plus at least two poll intervals and any Reloader rollout.
   - An admission policy rejects `subPath` mounts of CSI volumes, and rejects environment variables sourced from database-credential Secrets.
   - A monthly rotation runs in staging with chaos traffic.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Entra token auth | Nothing to rotate | Work in the database and the app; not every engine or tool supports it |
| Two alternating logins | Rotation with no outage | Two logins to grant and audit |
| In-process reload | No restarts | Code in every service; pool clearing causes brief reconnect spikes |
| Reloader restarts | No code change | A rollout per rotation; capacity dips |

#### Follow-up question and quick answer

> **Follow-up:** Why not shorten the CSI poll interval to 30 seconds?
>
> **Quick answer:** That speeds up file delivery, which was never the bottleneck. The processes ignored the file. A shorter interval also multiplies Key Vault reads across every pod and node, which pushes you toward throttling. Fix reload and overlap, and keep the default.

> 🔗 **Go deeper:** [Reloading apps when a secret rotates](#k8s-secrets-config/h-reloading-apps-when-a-secret-rotates) · [Under the kubelet: the atomic symlink swap](#k8s-secrets-config/h-under-the-kubelet-the-atomic-symlink-swap) · [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings)

## Customer-managed keys and confidential computing (Q910–Q917)

### Q910. One CMK takes down four services

> **Scenario.** A clinic-scheduling SaaS encrypts storage, Azure SQL TDE, Cosmos DB and Service Bus for every tenant with one customer-managed key in one vault. A key disabled by mistake during a rotation drill takes all four services down, one after another, over the next hour. How do you redesign the key hierarchy and its blast radius?

#### Architectural answer

**1. Root cause / core challenge**

One key was a single failure domain for every service and every tenant. The services fell "one after another" because each one checks the key on its own schedule:

- **Service Bus Premium** polls its keys every 5 minutes. If none of its listed keys is accessible, every queue and topic becomes unavailable.
- **Storage** returns 403 on reads and writes of blobs and files once the key is disabled.
- **Azure SQL** denies connections within up to 10 minutes. For a Key Vault 4XX error such as a disabled key, the database moves to **Inaccessible after 30 minutes**. If access isn't restored within those 30 minutes, automatic recovery is no longer possible: you must revalidate the original key. Learn warns you may then lose settings such as failover groups, read scale and long-term retention policies.
- **Cosmos DB:** once the key is revoked, deleting the account is the only operation allowed.

**The drill itself was wrong.** Rotation means creating a new key version. Disabling a version is a revocation. Learn's guidance is to rotate, wait about 24 hours, confirm in the vault's audit logs that no service still uses the old version, and only then disable it.

**How to prove it:**

- Key Vault audit logs show the `KeyUpdate` that disabled the key, and its caller.
- Then the failing `unwrapKey` calls from each service identity, timestamped, line up with each service's outage start.
- Resource Health shows the SQL database as Unavailable.

**2. Production architectural fix**

**Recover now:**

1. **Re-enable the key version.** It was disabled, not deleted. For SQL, act inside 30 minutes so it heals on its own within an hour. After that, use **Validate key** on the server, then re-check failover groups, elastic pool membership and retention policies.

**Redesign the hierarchy:**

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

2. **One key per service per stamp,** in vaults split by stamp and service family. Disabling one key now takes out one service in one stamp. The data keys underneath stay service-managed and are wrapped by your key-encryption keys (KEKs).
3. **Use the redundancy each service offers.** Service Bus accepts up to three keys and keeps working while at least one is reachable. List two keys, ideally in two vaults; Learn says all of them must use the same encryption identity. SQL supports database-level customer-managed keys, which allows per-tenant keys for the tenants that pay for them. Cosmos DB keys are per account (container-level keys are not available), so a tenant that needs its own key needs its own account. That is a stamp decision.
4. **Versionless key URIs and automatic rotation:**
   - Storage checks daily for a new version.
   - SQL rotates the TDE protector within 24 hours when auto-rotation is on.
   - Cosmos DB supports autorotation as long as the previous version stays enabled.
5. **Separation of duties.** Disabling a key is a key-update data action. Only a crypto officer role can do it, granted through PIM, and never to the drill pipeline in production.
6. **Guardrails:**
   - Alert on any key `KeyUpdate` that changes `enabled`, and on near-expiry events.
   - Run a "revoke game day" in a production-shaped stamp, with timings measured for each service.
   - Keep a runbook that encodes the SQL 30-minute window.

**3. Key trade-offs**

| Design | Blast radius | Cost |
|---|---|---|
| One key everywhere | Every service, every tenant | Cheapest; one outage takes everything |
| Key per service per stamp | One service, one stamp | More keys, role assignments and rotation evidence |
| Per-tenant keys | One tenant | SQL per database; Cosmos and Storage per account or scope; large operational overhead |
| Managed HSM for KEKs | Same; stronger custody | Higher cost; security-domain duties |

#### Follow-up question and quick answer

> **Follow-up:** A bank tenant wants to crypto-shred by revoking its key. How does that fit this hierarchy?
>
> **Quick answer:** Give that tenant a dedicated stamp, or at least a dedicated database and Cosmos DB account, each wrapped by its own key that the tenant controls. Revocation then affects only its data. Shared Service Bus and Storage need per-tenant encryption scopes, or application-level envelope encryption, before that promise is true.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm)

### Q911. Purged CMK vault without purge protection

> **Scenario.** An insurer's CMK vault lived in a subscription that began as a sandbox, and an expiry cleanup purged it while purge protection was off. Three storage accounts and an Azure SQL database encrypted with that key are now unreadable. What, if anything, can be recovered, and which guardrails make this impossible next time?

#### Architectural answer

**1. Root cause / core challenge**

The data is intact. What has gone is the key that unwraps each service's data encryption key: Storage's account encryption key and SQL's database encryption key are both wrapped by it. Microsoft can't help: Learn calls a purge "immediate and irrecoverable".

Start with a contradiction. Both services **require** soft delete and purge protection on the vault, and Azure SQL refuses to set the TDE protector without them. Once purge protection is on, nobody can turn it off, Microsoft included. Yet the purge succeeded, which proves protection was off at that moment. So the key was wired up through a path or an era that skipped the check, and nothing re-verified it afterwards: a finding in its own right.

The cleanup identity needed only `Microsoft.KeyVault/locations/deletedVaults/purge/action`. Wildcard roles such as Contributor carry it.

**How to prove the state:**

- `az keyvault list-deleted` shows whether the vault is only soft-deleted. If it is, recover it and stop here.
- The Activity Log shows the purge and its caller; Storage returns 403 on reads and writes.
- Within about 10 minutes the SQL database denies connections and turns *Inaccessible*; the only action allowed is deleting it. After 30 minutes without the key, automatic recovery is no longer possible.

**2. Production architectural fix**

**Recovery: look for any surviving copy of the key material.**

1. **Key backup blobs** from `az keyvault key backup`. They restore only into a vault in the **same subscription and Azure geography**. A purged name is free again, so recreate the vault under the same name with purge protection on, restore the key, and re-grant the Storage and SQL identities their crypto role.
2. **The source HSM**, if the key was imported (BYOK).
3. **A copy restored into another vault**, which stays fully independent of the original.

```shell
# shape only - check the current docs
az keyvault list-deleted --resource-type vault -o table
az keyvault create -n kv-claims-cmk -g rg-keys -l uksouth \
  --sku premium --enable-purge-protection true --retention-days 90
az keyvault key restore --vault-name kv-claims-cmk \
  --file cmk-claims.keybackup
```

4. **Bring the services back.**
   - **Storage:** it resumes once the key is reachable.
   - **SQL:** run *Retry existing key*, then *Validate key*. Revalidation needs the **original** key; a new version won't do. Then re-check failover groups, pool membership and retention policies, which Learn warns can be lost.
5. **If no copy exists, the data under that key is gone**, and so are the SQL point-in-time, geo and long-term retention backups, because each backup needs the protector it was taken under. What survives is anything held outside that key's reach:
   - long-term retention backups taken **before** the switch to CMK;
   - vaulted blob backups, which Azure Backup copies into its own Backup vault storage (check how that vault is encrypted);
   - BACPAC exports, and downstream lake or warehouse copies.

**Guardrails:**

6. **Policy at the management-group root.** Assign *Key vaults should have deletion protection enabled* and *Azure Key Vault Managed HSM should have purge protection enabled* with **Deny**. Add a custom deny so CMK key URIs point only at approved production vaults.
7. **Separate deletion from purging.** No standing identity gets the purge action: use a custom role with it in `NotActions`, and grant *Key Vault Purge Operator* only just in time through PIM. Add a `CanNotDelete` lock, or deployment-stack deny settings, to CMK vaults.
8. **Make cleanup dependency-aware.** Before deleting a vault, query Resource Graph for any resource whose encryption settings reference that vault's URI. Cleanup deletes but never purges.
9. **Escrow and alert.** Keep scheduled key backups, or Managed HSM full backups, in a separate subscription in the same geography. Alert on any `deletedVaults/purge` operation, and on a SQL database going *Inaccessible*.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Purge protection enforced by Deny | A deleted key can't be destroyed | A vault name stays blocked for 7–90 days; fast-recreate pipelines must change |
| Key backup escrow | Survives a purge | A key copy that can't be revoked, so it needs its own custody and logging |
| No standing purge rights | Protects against rogue or buggy automation | Genuine purges need a PIM request |

#### Follow-up question and quick answer

> **Follow-up:** If purge protection makes keys indestructible for up to 90 days, how do you crypto-shred on purpose?
>
> **Quick answer:** Disable the key first, which revokes access at once and is reversible. Then delete it and let the retention period expire, giving a documented destruction date. Destroy escrowed backups under the same change record, because restored copies survive.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps)

### Q912. Tenant-held keys for 1,500 SaaS tenants

> **Scenario.** A B2B SaaS winning its first bank customers is asked for tenant-held keys that each customer can revoke to crypto-shred its data. With 1,500 tenants in shared Cosmos DB and Azure SQL, do you adopt per-tenant CMK, application-level envelope encryption, or dedicated stamps for key-holding tenants? What does each cost?

#### Architectural answer

**1. Root cause / core challenge**

A CMK protects the **unit** it is attached to, and the two stores attach it at different levels:

- **Cosmos DB** keys are account-level only. Learn says container-level keys are "being considered", nothing more. Per-tenant CMK therefore means one account per tenant, but the default limit is 250 accounts per subscription, raisable only to 1,000.
- **Azure SQL** supports **database-level CMK**, including keys held in another tenant through a federated client ID, and those databases can share one elastic pool. A tenant needs its own database, though, not just rows in a shared one.

"Crypto-shred" is also a stronger promise than CMK alone keeps:

- Cosmos DB doesn't encrypt partition key values with the CMK, nor account, database and container names. A `tenantId` partition key stays readable.
- Learn says continuous-backup and Synapse Link copies don't get the CMK layer.
- Every copy you make downstream (search indexes, logs, the lake) is outside the key entirely.

So prove revocation copy by copy, with a per-tenant data-flow inventory of each store, its encryption unit and its key.

**2. Production architectural fix**

**The three options, costed:**

| | Per-tenant CMK for all 1,500 | App-level envelope encryption | Dedicated stamps for key-holders |
|---|---|---|---|
| Cosmos DB | 1,500 accounts: past the quota | Per-tenant data key wrapped by the tenant's key; Cosmos DB Always Encrypted supports equality queries only | One account per bank, with account-level CMK |
| Azure SQL | 1,500 databases with database-level CMK | Always Encrypted-style columns; you lose range queries, sorting and LIKE | One database per bank in a pool, with database-level CMK |
| Revocation reach | Primary store only | Every copy carrying the ciphertext, including logs and indexes, if you enforce that | All of the stamp's services |
| Run cost | Thousands of resources and identities | Engineering effort plus key-unwrap traffic | A fixed baseline per stamp |

**Recommend tiering:**

1. **Standard tenants stay pooled** on provider-managed keys. Crypto-shredding is a paid tier, not the default.
2. **Key-holding banks get a stamp.** Each stamp has its own Cosmos account, its own SQL database with database-level CMK, and its own storage and Service Bus namespace. The CMK sits in the **bank's** Key Vault or Managed HSM, reached cross-tenant through a multi-tenant app and a federated credential. The bank grants *Key Vault Crypto Service Encryption User*, and the bank alone can disable the key. Deploy every stamp from one template.
3. **Envelope-encrypt only what leaves the stamp.** Encrypt the fields that flow into shared search, analytics or support tooling under a per-bank data key, wrapped by the bank's key, and cache unwrapped keys for a short, stated TTL. Revoking the key then also blinds the shared copies within that TTL.
4. **Write revocation semantics into the contract:**
   - disabling the key is immediate but reversible;
   - destruction completes only after the vault's 7–90-day purge-protection window;
   - backups age out on their own retention (up to 30 days for Cosmos DB continuous backup).
5. **Run a drill per bank.** Disable the key in staging and record what fails and when: SQL becomes inaccessible within 30 minutes, and Cosmos DB allows only account deletion once the key is revoked.

**Guardrails:** a policy that every stamp resource uses a CMK from its registered tenant vault, and an alert on any `UnwrapKey` failure.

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

- **Stamps** have a fixed floor: Cosmos DB has a minimum RU/s per container, and CMK adds about 5% RU to point reads, 6% to writes and 15% to queries. Price the tier to cover it.
- **Envelope encryption everywhere** gives the widest reach, but it removes server-side querying on the encrypted fields and puts a key cache in your critical path.
- **Per-tenant CMK for everyone** fails on quota and operations long before it fails on cost.

#### Follow-up question and quick answer

> **Follow-up:** A bank revokes its key mid-month by mistake. What does your platform do?
>
> **Quick answer:** That bank's stamp fails closed: SQL becomes inaccessible within 30 minutes, and Cosmos DB refuses everything except deletion. The other tenants are untouched because nothing is shared. A runbook tells the bank to re-enable the key within 30 minutes so SQL heals itself; after that, you revalidate by hand.

> 🔗 **Go deeper:** [Geode, deployment stamps and active-active](#dp-geode-stamps) · [Q223. Crypto-shredding erasure across projections and a lake](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake) · [Q782. Tiered Qdrant isolation for clinics and hospital groups](#sa-m16/h-q782-tiered-qdrant-isolation-for-clinics-and-hospital-groups)

### Q913. Key rotation that never reached the data services

> **Scenario.** A retail bank enables automatic 90-day rotation for its CMKs, but storage accounts and disk encryption sets pinned to a specific key version keep using the old one, and an audit flags keys past their permitted age. Why did rotation never reach the data services, and how do you design versionless references and rotation evidence?

#### Architectural answer

**1. Root cause / core challenge**

Key Vault rotation only **creates a new version**. Whether a consumer ever uses it is that consumer's setting, and each service behaves differently:

| Consumer | Pinned when | Follows new versions when | Delay |
|---|---|---|---|
| Storage | `keyversion` is set | `keyversion` is empty | Checked daily |
| Disk encryption set | `rotationToLatestKeyVersionEnabled` is false | The flag is true (`keyUrl` is always versioned) | Within one hour |
| Azure SQL TDE | Auto-rotation is off, which is the default | Auto-rotation is on | Within 24 hours |
| Cosmos DB | The key URI includes a version | The key URI has no version | Old version idle after about 24 hours |
| Azure Disk Encryption | Always: KEK URLs are versioned | Never: not compatible with auto-rotation | n/a |
| Confidential VM OS disk | Always | Offline rotation only | n/a |

The auditor is right, too. Rotation re-wraps data encryption keys rather than re-encrypting data, so the age that matters is the age of **the version each service is actually using**, not the newest version in the vault.

**How to prove it:** Resource Graph lists storage accounts with a non-empty `keyversion` and disk encryption sets with the flag off. Key Vault audit logs, grouped by caller and key version for `UnwrapKey`, show which version each identity really uses.

**2. Production architectural fix**

1. **Unpin, one consumer class at a time.**
   - **Storage:** set `keyversion` to an empty string.
   - **Disk encryption sets:** enable `rotationToLatestKeyVersionEnabled`. VMs aren't rebooted.
   - **SQL:** enable automatic rotation on the server, or per database.
   - **Cosmos DB:** move to a versionless key URI.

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
   - SQL needs **every** protector version that any retained backup was taken under, long-term retention included.
   - A Cosmos DB periodic restore needs the version that was current at backup time.

   Retire a version only when the logs show no unwraps for it **and** no retained backup references it.
3. **Make the rotation policy safe for lagging consumers.**
   - Set `lifetimeActions` to rotate at `P90D`, plus a `Notify` trigger before expiry.
   - Set `expiryTime` well beyond 90 days plus the slowest consumer's delay. A pinned consumer whose version **expires** goes down: SQL becomes inaccessible, and VMs using that disk key shut down.
   - Rotation can't be shorter than 7 days.
4. **Keep an exceptions register:**
   - VMs still on Azure Disk Encryption: migrate them to encryption at host before ADE retires on 15 September 2028;
   - confidential VM OS disks, which need offline rotation;
   - imported BYOK keys, which are rotated by hand when Event Grid raises `KeyNearExpiry`.
5. **Produce evidence, not intentions.** Each month, export for each consumer its key URI, the version in use, that version's creation date and its age, calculated from Resource Graph and the audit logs.
6. **Guardrails:**
   - Assign *Keys should have a rotation policy ensuring that their rotation is scheduled within the specified number of days after creation*. It supports Audit only, so add custom Deny policies for a non-empty storage `keyversion` and for disk encryption sets with the flag off.
   - Alert when any consumer's effective key age goes past 100 days.

**3. Key trade-offs**

- **Versionless everywhere** is zero-touch, but a bad new version reaches every consumer within a day; drill rotation in staging.
- **Expiry dates** satisfy the auditor but turn a lagging consumer into an outage. Set them generously and alert early.
- **Keeping old versions** for backup restores means "rotated" never means "destroyed". Explain that to the auditor up front.

#### Follow-up question and quick answer

> **Follow-up:** The auditor says a 90-day rotation should mean no data is protected by a key older than 90 days. Is that true?
>
> **Quick answer:** No. Rotation re-wraps the data encryption keys, not the data, and backups keep their original protector. If the requirement really is about the data itself, you need a new data encryption key, which means re-encryption through a migration or copy. Show the auditor the effective-key-age report, and agree whether the control applies to the key-encryption key or to the data.

> 🔗 **Go deeper:** [Q167. Key Vault rotation stalls after a vault rebuild](#sa-m04/h-q167-key-vault-rotation-stalls-after-a-vault-rebuild) · [Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take)

### Q914. Private CMK vault strands VM disks at reboot

> **Scenario.** A security team disables public network access on the vault holding CMKs for a manufacturer's 400 VM disks. After the weekend's patch reboots, dozens of VMs fail to start. Which service-to-vault access path broke, and how do you lock down a CMK vault without stranding the resources it encrypts?

#### Architectural answer

**1. Root cause / core challenge**

A VM never talks to the CMK vault. **Azure Disk Storage** does, using the disk encryption set's managed identity to wrap and unwrap each disk's data encryption key. That call comes from the platform. It never uses your private endpoint; it uses the **trusted-services bypass**. Azure Disk Storage is on that list when configured with a disk encryption set.

The detail that matters: current Learn says `publicNetworkAccess: Disabled` **does not** suppress the bypass. So the change did more than the ticket said. The likely culprits:

- the hardening template also set `networkAcls.bypass` to `None`;
- the vault was associated with a Network Security Perimeter in enforced mode ("Secure by perimeter"), which overrides the bypass;
- some VMs use **Azure Disk Encryption**, whose vault needs both `enabledForDiskEncryption` and the trusted-services exception.

Why only "dozens" after the reboots? Starting a VM needs a fresh unwrap. Learn documents that a disabled key stops disk I/O about an hour later. It doesn't document the timing for a network block, and here the failures appeared when the patch reboots forced fresh unwraps.

**How to prove it:**

- Key Vault audit logs show `UnwrapKey` returning 403 for the disk encryption set's identity from the moment of the change.
- The Activity Log shows the `vaults/write` that changed `networkAcls`, or the perimeter association, and a key-access error on each failed VM start.

```mermaid
flowchart LR
  VM["VM start"] --> DISK["Azure Disk Storage"]
  DISK -->|"DES managed identity<br/>trusted-services bypass"| KV["Key Vault<br/>CMK"]
  OPS["Admins and pipelines"] -->|"Private Endpoint"| KV
  NSP["Perimeter enforced or<br/>bypass set to None"] -.->|"blocks"| KV
```

**2. Production architectural fix**

1. **Mitigate.** Set the bypass back to `AzureServices`, or put the perimeter association into Transition mode, and leave public access disabled. Then start the failed VMs and sweep the rest of the 400 for any that stopped.
2. **Lock down by identity, not only by network.** A trusted service still needs Entra authentication and RBAC. Grant only *Key Vault Crypto Service Encryption User*, scoped to the **key**, to each disk encryption set's identity. Nothing else gets data-plane rights.

```bicep
// shape only - check the current docs
properties: {
  enableRbacAuthorization: true
  enablePurgeProtection: true
  publicNetworkAccess: 'Disabled'
  networkAcls: { defaultAction: 'Deny', bypass: 'AzureServices' }
}
```

3. **Separate the vaults.** Keep CMK vaults apart from application-secret vaults, so a network change for app teams can't touch encryption paths. Remember other consumers: Cosmos DB can't use a vault reachable **only** through private endpoints, and SQL TDE also needs the bypass unless it uses private endpoints.
4. **If you adopt a Network Security Perimeter,** run it in Transition mode first and read its access logs for denied trusted-service calls. Enforce only once there is a tested rule, or an exemption, for every consumer.
5. **Gate every network change on the vault.** After any change, the pipeline stops and starts one canary VM per disk encryption set and checks that its disks attach, before the change reaches the next ring. Roll out by ring, never to all 400 disks at once.
6. **Guardrails:**
   - Assign *Azure Key Vault should disable public network access* (Deny), paired with a custom Deny when a vault tagged `purpose=cmk` has a bypass other than `AzureServices`.
   - Alert at severity 1 on any 403 for an encryption identity.
7. **Retire Azure Disk Encryption.** It retires on 15 September 2028, after which ADE disks fail to unlock on reboot. Migrate to encryption at host with disk encryption sets; that needs new disks, because Learn supports no in-place conversion.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Public access disabled plus trusted bypass | No internet path; the platform still works | Any listed trusted service can reach the vault, so RBAC must be tight |
| Perimeter enforced | One boundary, with logs, across services | Overrides the bypass; needs explicit rules and a careful migration |
| Separate CMK vaults | Smaller blast radius for changes | More vaults to govern |
| Canary stop and start | Catches breaks before the weekend | Slower network changes |

#### Follow-up question and quick answer

> **Follow-up:** The security team says a trusted-services exception is a hole. How do you answer?
>
> **Quick answer:** It is a narrow, authenticated path. Only listed Microsoft services can use it, and only with an identity you have granted a crypto role on one key. Every call is logged. Removing it breaks encryption at rest. Show the audit-log query proving only the disk encryption set identities ever unwrap.

> 🔗 **Go deeper:** [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q121. P2S contractors cannot resolve a private Key Vault](#sa-m03/h-q121-p2s-contractors-cannot-resolve-a-private-key-vault)

### Q915. Five-insurer fraud model with attested key release

> **Scenario.** Five insurers want to pool claims data to train a shared fraud model without any member, or the cloud operator, seeing another member's rows. Do you use confidential VMs, confidential containers on AKS, or a clean room with attestation-gated key release, and how do you prove the guarantee to each member's regulator?

#### Architectural answer

**1. Root cause / core challenge**

There are three adversaries, not one:

- the cloud operator;
- whoever **runs** the compute, which may be one of the members;
- the other members.

Memory encryption only deals with the first. The guarantee comes from **what code may receive the keys**. Check each option, and its status, against that:

- **Confidential VMs** (AMD SEV-SNP, Intel TDX) isolate the guest from the host and hypervisor. Anyone with admin rights **inside** the guest still sees everything, though. The standard secure key release claim, `x-ms-compliance-status: azure-compliant-cvm`, proves the platform, not your training code.
- **Confidential containers on AKS** are effectively unavailable, and this is where the status is mixed. Learn pages still describe a preview, but Microsoft's retirement notice (AZ502044, October 2025) closed the preview. Existing `KataCcIsolation` node pools were supported only until 2 March 2026.
- **Azure Confidential Clean Rooms**, the managed multiparty analytics service, is in **limited preview**. Learn says not to use it for personal or regulated data, and it covers Spark SQL; ML training goes through a request form.

The production choice in December 2026 is therefore a **self-built clean room**:

- **Confidential containers on Azure Container Instances** (Linux; Windows is in preview). Their confidential computing enforcement (CCE) policy pins the exact container images and configuration, and the policy's hash appears in the attestation as `x-ms-sevsnpvm-hostdata`.
- **Secure key release** from each member's own Key Vault Premium or Managed HSM, granted only to that hash.

**2. Production architectural fix**

1. **Each member encrypts its own data.** It holds an exportable, HSM-backed key in its **own** tenant, and uses it to encrypt its claims extract into storage. The key's release policy requires all three of:
   - `x-ms-attestation-type` = `sevsnpvm`;
   - `x-ms-compliance-status` = `azure-compliant-uvm`;
   - `x-ms-sevsnpvm-hostdata` = the agreed CCE policy hash.
2. **The training job runs as a confidential container group** with the secure-key-release and encrypted-filesystem sidecars. It requests an Azure Attestation token, and each member's vault releases a key only on a matching token.
   - Disable `exec` and log streaming in the policy. Any debug path changes the hash.
   - Allow egress only to the output store.
3. **Unanimous consent comes for free.** A code change produces a new hash, so the job can't read a member's data until that member updates its own release policy. Each insurer has a veto that it enforces itself.
4. **Protect the output, not just the input.**
   - The model is written encrypted under a key whose release policy needs the same attestation.
   - Only aggregate metrics leave the enclave.
   - Test for membership inference before release, because a model can memorise rows.
5. **Mind the limits.**
   - Key Vault allows 10 HSM-key `CREATE` and `RELEASE` calls combined per 10 seconds, so release one data key per member per job, not per batch. Use Managed HSM if you need more.
   - If training needs GPUs, fall back to confidential H100 VMs with a measured, admin-less image and a release policy pinned to its measurements; the code-identity story is weaker.

```mermaid
flowchart LR
  M1["Insurer A<br/>Managed HSM"] -->|"key if policy hash matches"| ACI
  M2["Insurers B to E<br/>own key vaults"] -->|"key if policy hash matches"| ACI
  ATT["Azure Attestation"] -->|"token with hostdata"| ACI
  ACI["Azure Container Instances<br/>confidential group"] --> OUT["Encrypted model<br/>and aggregate metrics"]
```

**Proving it to each regulator:**

- the open-source training code, the image digests and their build provenance (artifact attestations);
- the CCE policy, which each member regenerates independently with the `confcom` CLI extension to show the same hash;
- each member's release policy as exported JSON;
- the member's own vault logs of every key release, with the attestation tokens kept;
- a data protection impact assessment and contract stating that no party holds keys outside this path.

The evidence sits in each member's own tenant, so no regulator has to trust the other four.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| ACI confidential containers with key release | Code identity is pinned; each member has a veto | Every code change needs five policy updates; CPU-centric |
| Confidential VMs with key release | GPUs, lift and shift | Guest admins and a platform-level claim weaken the "no member sees" promise |
| Managed Confidential Clean Rooms | Governance and audit built in | Limited preview; not for regulated data yet |

#### Follow-up question and quick answer

> **Follow-up:** A member's data scientist wants to debug a failed training run. What do you allow?
>
> **Quick answer:** Debug on synthetic data in a non-confidential copy of the pipeline. Enabling `exec` or logs in production changes the policy hash, so no member's key would release anyway. Error output from production stays aggregate and is reviewed by all five members before it leaves.

> 🔗 **Go deeper:** [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods) · [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)

### Q916. Secure key release breaks after a guest image patch

> **Scenario.** A bank's confidential VM batch releases its data key from Managed HSM only after Microsoft Azure Attestation verifies the VM. After a routine guest image patch, key release fails and the batch misses its settlement deadline. How do you write a release policy that is strict but not brittle, and test it before patching?

#### Architectural answer

**1. Root cause / core challenge**

The release policy is an exact-match contract between the key and one specific boot. The batch attests, gets a Microsoft Azure Attestation (MAA) token, and calls `release` on an **exportable** key. Managed HSM checks the token against the key's release policy and returns the key only if every claim matches.

Claims fall into two families:

- **Platform claims barely move.** These include `x-ms-isolation-tee.x-ms-attestation-type` = `sevsnpvm`, `x-ms-isolation-tee.x-ms-compliance-status` = `azure-compliant-cvm`, and `secureboot`.
- **Image claims change on every boot-chain change.** The vTPM measures the boot chain into PCRs. Learn's examples pin `x-ms-azurevm-attested-pcr-values.pcr4` (boot loader and kernel) and `pcr7` (Secure Boot state). A guest patch that updates the kernel or shim changes `pcr4`. A policy that pins `x-ms-azurevm-vmid` also breaks when the patch rebuilds the VM.

The check worked as designed: it can't tell an approved change from a malicious one.

**How to prove it:**

- Decode the MAA token from the failing VM.
- Diff its claims against the decoded release policy on the key.
- Check the HSM's diagnostic log for the failed release. The mismatch is usually one PCR.

**2. Production architectural fix**

**Tonight:**

1. **Roll back, don't loosen.** Redeploy the batch from the previous Azure Compute Gallery image version, which the policy still matches. Dropping the PCR conditions under deadline pressure turns a missed deadline into a security finding.

**The durable fix: a policy with two layers and two images.**

2. **Platform layer, always required:** your own MAA authority, attestation type, compliance status, and Secure Boot.
3. **Image layer, N and N+1 side by side.** A release policy is an `anyOf` list of authority blocks. Keep one `allOf` block for the current image's PCRs, add one for the approved next image, and remove the old one after the soak. Learn documents the same "before, during, after" pattern for rotating SGX `mrsigner` values.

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

*Shape only. Check the current docs and test it: one Learn page says `anyOf` and `allOf` can't yet be nested or combined, while the grammar page shows nesting. The grammar also lists range operators, but its text says only `equals` is supported.*

4. **Don't set `immutable` on this key's policy.** The REST API says an immutable policy "cannot be changed under any circumstances". If regulation demands it, plan a new key per image train and rewrap the data keys.
5. **Make the policy part of the image pipeline** (below). A staging CVM boots image N+1 and attests, and its claims open a pull request against the policy file.
6. **Test before patching, in three gates:**
   - An offline evaluator in CI checks the policy against the N and N+1 tokens and a negative token, such as one with Secure Boot off.
   - A staging HSM key carrying the same policy must release to the N+1 VM and refuse a modified image. Learn's walkthrough calls this "verify the negative case".
   - In production, a canary job attests and releases the key into memory, then discards it, before every batch window.
7. **Separation of duties.** In Managed HSM local RBAC, the batch identity holds **Managed HSM Crypto Service Release User**. Only the policy pipeline, with two approvers, may update keys. Watch out: **Managed HSM Crypto User** includes both `keys/write` and `keys/release`.
8. **Change calendar.** No patching inside the settlement window; keep image N deployable until N+1 passes a full batch.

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
| Platform claims only | Never breaks on patching | Any compliant CVM in the authority's scope gets the key, including a modified image |
| Exact PCR pinning, one image | Strongest image binding | Every patch is an outage unless the pipeline is perfect |
| N and N+1 allow-list | Strict and patchable | A policy change for every image; needs pipeline discipline and dual approval |
| Immutable policy | Auditors like it | Every image change means a new key and a rewrap |

#### Follow-up question and quick answer

> **Follow-up:** Azure updates the confidential VM's paravisor (HCL) firmware, not your image. Does that break release too?
>
> **Quick answer:** It can if you pin HCL or launch-measurement claims such as `x-ms-sevsnpvm-launchmeasurement`, which Microsoft controls. Gate on `azure-compliant-cvm` for the platform, and pin only measurements of what you build. The daily canary release check catches platform drift before the batch does.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods)

### Q917. Confidential Spark against the real threat model

> **Scenario.** A tax authority's analytics team wants confidential computing for a 600-vCPU Spark workload over citizen records, but the pilot runs 15% slower and the GPU stage has no confidential option in its chosen region. Is confidential computing the right control here, or do CMK, Private Link and just-in-time access meet the actual threat model?

#### Architectural answer

**1. Root cause / core challenge**

The team chose a control before naming the attacker. Each control answers a different question:

| Threat | Control that answers it |
|---|---|
| Internet attacker reaching data endpoints | Private Link, no public network access, egress control |
| The authority's own admins and analysts | PIM and just-in-time access, fine-grained data permissions, logging |
| Stolen disks, backups or storage keys | Encryption at rest; CMK adds revocation and crypto-shredding |
| Microsoft support engineers | Customer Lockbox, which requires approval for data access on supported services |
| Host or hypervisor reading memory during processing | **Only** confidential computing |

Learn describes confidential computing as protecting data **in use**, including from the cloud operator, using a hardware root of trust. It does nothing against an analyst with legitimate access, a leaky notebook or a public endpoint. Customer Lockbox has documented exclusions, such as emergency "break glass" events and incidental exposure during troubleshooting. That gap is the real argument for confidential computing.

The 15% also needs testing before it decides anything. `DCasv5` sizes have **no local temp disk** and list **Accelerated Networking as not supported**. Spark shuffle spills to remote disks and moves a lot of data across the network, so part of the slowdown may come from the size choice, not from memory encryption.

**How to prove it:**

- Rerun the pilot on matched non-confidential sizes with the same disk layout.
- Compare Spark stage metrics: shuffle read and write time, spill, and GC time.

**2. Production architectural fix**

1. **Write the threat model first.** Use STRIDE per data flow, and write down what the regulator or statute actually requires. "Data must be unreadable to the cloud operator while processed" is a requirement for confidential computing. "Citizen data must be protected" isn't.
2. **Build the baseline every option needs:**
   - Private Link for Storage, the Spark workspace and Key Vault, with public access disabled;
   - CMK in Managed HSM for storage and disks;
   - PIM with approval for every admin role, and no standing access to production data;
   - column and row-level permissions in the catalogue;
   - diagnostic logs to an immutable workspace;
   - Customer Lockbox enabled, checked against its supported-services list.
3. **If operator-in-use protection is required, apply it where identifiable data is processed.**
   - Microsoft announced GA of AMD confidential VMs (`DCasv5`, `ECasv5`) for Azure Databricks cluster nodes in November 2023, in a limited set of regions. Check yours.
   - Put the stages that join and transform **direct identifiers** on confidential nodes.
   - Use confidential OS disk encryption with Secure Key Release, so data keys go only to attested nodes (Q916).
4. **Fix the GPU stage by design, not by exception.** The only confidential GPU family is `NCCadsH100v5`, and the GPU options page doesn't list its regions; check region availability yourself. The options are:
   - **Pseudonymise before the GPU.** A confidential stage swaps identifiers for keyed tokens, so the GPU stage only ever sees pseudonymised features. The token key never leaves the HSM path.
   - **Move the stage** to a region with `NCCadsH100v5`, if data residency allows it. For a tax authority it usually doesn't.
   - **Run it on CPU** on confidential nodes, if the model allows.
   - **Accept a documented residual risk**, signed by the data owner.
5. **Size for the overhead honestly.** Illustrative: if the job takes 4 hours on 600 vCPU, a 15% slowdown makes it about 4.6 hours. Holding 4 hours needs about 690 vCPU, assuming near-linear scaling. Then check the quota for the confidential families.
6. **Evidence for the auditor:** attestation tokens logged per cluster start, the Secure Key Release policy in source control, PIM approval history and Lockbox request logs.

**3. Key trade-offs**

- **Confidential computing everywhere:** the strongest story for the regulator, but it costs more, narrows the size and region choice, and leaves the GPU stage unsolved.
- **Baseline only (CMK, Private Link, JIT):** cheaper and faster. It covers insiders and outsiders but not operator access to memory. That is acceptable only if the threat model says so in writing.
- **Hybrid with pseudonymisation:** confidential computing where identities live, ordinary compute elsewhere. It adds a tokenisation service and key custody to run, but it is usually the right answer.
- **Moving regions:** solves the GPU problem, but it is often blocked by residency rules.

#### Follow-up question and quick answer

> **Follow-up:** Isn't pseudonymised data still personal data, so the GPU stage is still in scope?
>
> **Quick answer:** Yes. Under data-protection law it remains personal data, so the baseline controls still apply. What changes is the attack: a host-level memory read in the GPU stage yields tokens, not identities, unless the attacker also breaks the HSM-held token key. Write that reasoning into the threat model, and have the data protection officer sign it.

> 🔗 **Go deeper:** [Step 3: STRIDE per element](#sec-threat-modeling/h-step-3-stride-per-element) · [Q75. Confidential-only nodes for regulated pods](#sa-m02/h-q75-confidential-only-nodes-for-regulated-pods)

## WAF tuning and DDoS Protection (Q918–Q925)

### Q918. DRS 2.2 blocks apostrophes in bet JSON

> **Scenario.** After a sportsbook moves its Front Door WAF to DRS 2.2, 6% of bet-placement requests are blocked by SQL-injection rules matching team names with apostrophes inside a JSON field. Walk me through your tuning choice between exclusions, per-rule overrides and custom rules, and how you avoid opening a real injection path.

#### Architectural answer

**1. Root cause / core challenge**

From DRS 2.0 onwards, the Front Door WAF parses and inspects **JSON request bodies**, so a free-text field such as `selection.teamName` is now visible to the SQLi rules. DRS 2.x uses anomaly scoring with a threshold of 5. A **Critical** rule contributes 5, so one critical match blocks the request on its own. At PL1, DRS 2.2's SQLi group includes critical rules such as 942100, which uses libinjection. A quote character in a name can look like the start of an injection to such rules.

There is a design smell underneath: a bet-placement API should carry selection IDs, not display names. The 6% are bets on fixtures whose team names include an apostrophe.

**How to prove it.** Group blocked bet requests by rule and matched variable:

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

Compare the three tools by how much they leave uninspected:

| Tool | What it does | Blast radius |
|---|---|---|
| **Per-rule exclusion** | Skips one field's value for the named rules only | Smallest. Other SQLi, XSS and RCE rules still inspect the field |
| **Rule override** (disable, or action Log) | The rule stops blocking on **every** field and route under the policy | Large |
| **Custom rule, Allow** | Custom rules run first, and a match stops all further evaluation | Largest. The request bypasses every managed rule |

The steps, in order:

1. **Mitigate in Prevention mode.** Add a per-rule exclusion, `Request body JSON args name` `Equals` `selection.teamName`, scoped to only the rule IDs the logs show. JSON argument names are case sensitive, and nested names use dot notation. Don't switch the policy to Detection mode.
2. **Shrink the scope with a route-level policy.** Exclusions apply to everything the policy covers. Microsoft announced GA on 27 October 2026 of WAF policies at profile, domain and route scope on Front Door Premium, and the most specific scope wins. Give `/api/bets/*` its own policy so the exclusion can't reach login or account routes.
3. **Close the real injection path in the app, not at the WAF.** Prove that the bet service uses parameterised queries only. SAST rules and a code-owner review on data-access code give you that evidence. Validate `teamName` against the fixture catalogue, or better, ignore it and look the name up from `selectionId` on the server.
4. **Then remove the need.** Change the client contract to send IDs only, and delete the exclusion when the old client version is retired.
5. **Use custom rules for positive security, not to allow traffic.** For example, block requests to the bets route without `application/json`, or with bodies over the expected size. Never add an Allow rule for the route.
6. **Regression test.** Replay sanitised blocked requests against a staging policy. Also run the security team's DAST suite there, to show that the other fields on the route are still inspected.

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

Upgrade through the template, not the portal. Learn says assigning a new rule set in the portal resets rule states, actions and rule-level exclusions.

**3. Key trade-offs**

- **Per-rule exclusion:** precise, but the logs only tell you which rules fired, so a new rule in a later DRS may fire again and need its own exclusion.
- **Route-level policy:** a small blast radius, but one more policy to keep in step with the baseline. Generate both from one template.
- **ID-only contract:** the cleanest end state, but it needs a client release and a period supporting both versions.
- **Detection mode, "just for the weekend":** it fixes the 6% and protects nothing. These switch-backs tend to outlive their weekend.

#### Follow-up question and quick answer

> **Follow-up:** Why not add the exclusion to the whole SQLI rule group? It's simpler, and you won't be back next release.
>
> **Quick answer:** A group exclusion takes the field out of every SQLi rule, including ones that would catch a real attack shaped nothing like an apostrophe. Per-rule exclusions cost a little more upkeep, but each one is justified by a log entry. If the field is free text, the real fix is to stop trusting it, not to widen the exclusion.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [The WAF that blocked the payouts it was meant to protect](#sec-zero-trust/h-the-waf-that-blocked-the-payouts-it-was-meant-to-protect) · [Q161. WAF geo-filter and rate limit block monitors and partner](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner)

### Q919. Multipart CV uploads cross the anomaly threshold

> **Scenario.** A recruitment platform runs its Application Gateway WAF in Prevention mode with anomaly scoring. CV uploads sent as multipart forms trip several low-severity rules that together cross the threshold, and 12% of applications fail. Why do individually harmless matches add up, and how do you tune without falling back to Detection mode?

#### Architectural answer

**1. Root cause / core challenge**

Anomaly scoring adds up the severity of **every** rule that matches in a request:

| Severity | Points |
|---|---|
| Critical | 5 |
| Error | 4 |
| Warning | 3 |
| Notice | 2 |

The request is blocked when the total reaches 5. So a Warning plus a Notice blocks (3 + 2 = 5), and two Warnings block (6). Learn doesn't document the threshold as configurable on Application Gateway, so plan to tune rules, not the threshold.

A multipart job application gives the rules many chances to fire:

- free-text fields such as the cover letter and skills, full of quotes, symbols and code-like words;
- file names;
- the multipart structure itself.

Each match is harmless on its own; together they cross the line. A form with more fields fails more often, which is why the failures cluster on rich applications.

On Application Gateway, only `multipart/form-data` parts with a `filename` header count as file uploads. They are governed by the file-upload limit; other content counts toward the request body limit.

**How to prove it.** The block appears as the mandatory anomaly rule ("Inbound Anomaly Score Exceeded", rule 949110 or 0 depending on the version). The contributing rules show `Matched` under the same `transactionId`. Group the failing transactions by their rule combination:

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

*Shape only. These logs hold applicants' personal data in `details_data_s`, so restrict who can query the workspace.*

**2. Production architectural fix**

1. **Give `/apply` its own per-URI WAF policy.** Application Gateway can attach a WAF policy to a path rule, and the most specific policy wins. Tuning then can't weaken the login or admin paths.
2. **Add per-rule exclusions for the contributing rules only.** For each recurring combination, exclude the specific multipart field, for example `RequestArgValues` `Equals` `coverLetter`, from the rule IDs that fire on it. Per-rule exclusions need CRS 3.2 or later, which DRS 2.2 satisfies. Learn is explicit: don't exclude an anomaly-scoring rule instead of the contributing rule.
3. **Stay in Prevention mode throughout.** Measure each change by the drop in blocked transactions on `/apply`, and check that the same rules still fire on other fields.
4. **Take the binary out of the WAF path; this is the durable fix.**
   - The application form posts small JSON.
   - The CV goes directly to Blob Storage with a short-lived, write-only user delegation SAS for one blob name.
   - Defender for Storage on-upload malware scanning checks each blob, and Learn lists CV upload sites as a use case. The application only reads blobs whose scan result is clean.
   - A sandboxed worker parses the documents.

   The WAF now inspects a small, well-structured request completely, and malware scanning, the right control for documents, inspects the files.
5. **Set the size settings on purpose.** Set `FileUploadLimitInMB` just above your real maximum CV size. Keep `RequestBodyCheck` on. Don't lower `RequestBodyInspectLimitInKB` for speed, because Learn warns this can let malicious content through uninspected.
6. **Guardrails:**
   - The per-URI policy and its exclusions live in Bicep.
   - CI submits a corpus of synthetic CVs (Unicode names, code samples, quotes) to a staging gateway and fails if any are blocked.
   - An alert fires on the anomaly-block rate per path.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Per-URI policy plus per-rule exclusions | Fast, stays in Prevention | Exclusion upkeep after each rule-set upgrade |
| Direct-to-Blob with SAS and malware scan | Removes the root cause; scales for large files | App changes, SAS issuance, scan latency before processing, per-GB scan cost |
| Disabling body inspection on `/apply` | Instant | The whole form goes uninspected, so avoid it |
| Detection mode | No failed applications | No protection, and these switch-backs tend to become permanent |

#### Follow-up question and quick answer

> **Follow-up:** With direct-to-Blob uploads, haven't you just moved the attack surface to Storage?
>
> **Quick answer:** Partly. That is why the SAS is write-only, single-blob, short-lived and issued after the applicant is authenticated. Uploads land in a quarantine container, and nothing reads a blob until its malware scan result is clean. The parser runs isolated, with no network egress, so a hostile document has nowhere useful to go.

> 🔗 **Go deeper:** [Q37. How do you design large file uploads? Why upload directly to blob storage with SAS?](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas) · [Q159. Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q920. 140 exclusions and a tuning lifecycle

> **Scenario.** A SaaS vendor's WAF has 140 exclusions built up over three years, nobody can explain half of them, and a red team lands cross-site scripting through one broad global exclusion. How do you build a tuning lifecycle, from detection-mode baselining to exclusion review and policy as code, that keeps both false positives and gaps low?

#### Architectural answer

**1. Root cause / core challenge**

Exclusions were treated as fixes, not debts: added under pressure in the portal, with no owner, evidence or expiry.

The dangerous kind is **global**. A global exclusion removes a field from **every** managed rule, the XSS rules included, wherever the policy is attached. Broad operators make it worse: `StartsWith`, `Contains` or `EqualsAny` on a field name can match fields that didn't exist when the exclusion was written.

The platform also favours accumulation. On Application Gateway, assigning a new rule set in the portal resets rule-level exclusions but **keeps global exclusions**. After each upgrade the narrow ones vanish, the broad ones survive, and the quickest fix for the new false positives is another global exclusion.

There were two failures:

- the WAF stopped looking at the field;
- the application reflected that field without output encoding.

The WAF was only ever the second line of defence.

**How to prove it:**

- List every WAF policy and its exclusions with Azure Resource Graph.
- Classify each one by scope (global or rule set, group, rule), operator and selector.
- Join to git history and the Activity Log to find who added it, where that history still exists.
- The red-team transaction shows no WAF match: the field was never inspected.

**2. Production architectural fix**

1. **Contain within the day:**
   - remove the global exclusion that was exploited, and re-add a per-rule exclusion only if a real false positive returns;
   - fix output encoding on the vulnerable page;
   - ship a Content Security Policy in report-only mode, then enforce it.
2. **Inventory and triage the other 139.** Owned and evidenced exclusions are kept and moved to catalogue format. Unexplained ones are put on a removal list, ordered by risk: global first, then broad operators, then group-level.
3. **Baseline the removals safely.** Clone the production policy without the unexplained exclusions and attach it in Detection mode to staging. Feed it sanitised replayed production traffic and the regression suite for two weeks. Only exclusions whose removal produces real matches come back, as per-rule `Equals` exclusions with an owner.
4. **Policy as code.** The catalogue is the only source, and Bicep or Terraform is generated from it:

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
   - Fail on an expiry beyond a set maximum (illustrative: 180 days).
   - A nightly job opens a removal pull request for every expired entry.
6. **Platform guardrails.**
   - Only the pipeline identity can write WAF policies.
   - Assign the built-in Azure Policy definitions that require the WAF mode (Prevention, with Deny) and request body inspection, and the resource-log policies.
   - Change rule-set versions through templates, which preserve customisations, never through the portal.
7. **Measure both errors.**
   - **False positives:** anomaly blocks per route, and support tickets tagged "blocked".
   - **Gaps:** the DAST suite's detection rate against staging, and the number of fields excluded from XSS or SQLi rules, which should trend down.

   Review both monthly; each new exclusion names the gap it opens.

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

- **A lifecycle, not "set and forget":** each false positive takes a day, not a click, but you know what each exclusion costs.
- **Removing unexplained exclusions:** some false positives will come back for a while. The staging baseline catches most of them before customers do.
- **Per-route policies:** a small blast radius, but more policies to keep consistent. Generate them all from one baseline module.
- **Strict CI:** it slows emergency changes. Allow an expedited path with a seven-day expiry and an automatic review.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the WAF is the security team's problem, so they won't fix encoding. How do you respond?
>
> **Quick answer:** Show them the red-team path: one exclusion, one unencoded field, one session stolen. The WAF can't know which fields the application renders unsafely, so output encoding and CSP are the product's controls. Make them a release gate, and make WAF exclusions on rendered fields need the product owner's sign-off.

> 🔗 **Go deeper:** [5. Cross-site scripting: when a note becomes a program](#sec-owasp-web-api/h-5-cross-site-scripting-when-a-note-becomes-a-program) · [Q38. What does a good Content Security Policy look like for VaultPay's web apps, and how do you roll it out without breaking production?](#sec-interview-tier2/h-q38-what-does-a-good-content-security-policy-look-like-for-vaultpay-s-web-apps-and-how-do-you-roll-it-out-without-breaking-production) · [Q918. DRS 2.2 blocks apostrophes in bet JSON](#sa-m19/h-q918-drs-2-2-blocks-apostrophes-in-bet-json)

### Q921. Moving 60 Front Door WAF policies to DRS 2.2

> **Scenario.** Front Door DRS 1.x support ends in March 2027, and a travel group runs 60 WAF policies on DRS 1.1, each with its own overrides. How do you move them to DRS 2.2 safely, measure the new false positives before enforcing, and stop 60 policies drifting apart again?

#### Architectural answer

**1. Root cause / core challenge**

Start with the exact date. Learn's ruleset support policy (updated 2026-11-24) says Front Door DRS 1.x stopped accepting **new** policies on 1 June 2026, and existing policies are supported until **26 March 2027**. The 26 February 2027 date in the same table belongs to Application Gateway CRS 3.0 and 3.1, so don't plan against the wrong row. In this final year, DRS 1.x gets **critical security updates only**, so the policies already run on a frozen rule set. Plan to finish by the end of February, leaving a month of margin.

The hard part is not the version number. Three things change underneath you:

- **Blocking model.** DRS 1.x blocks on any rule match. DRS 2.x uses anomaly scoring: Critical adds 5, Error 4, Warning 3 and Notice 2, and the request is acted on at a score of 5. Some old false positives disappear; new ones appear.
- **Overrides don't carry over cleanly.** Learn warns that assigning a new rule set **in the portal** resets rule states, actions and rule-level exclusions to the new defaults. Changing `ruleSetVersion` through a template, the CLI or REST keeps them. But an override naming a rule ID that 2.2 replaced points at nothing.
- **Sixty hand-tuned policies are drift.** Nobody can say which overrides are still needed.

**How to prove the scale of it:** export all 60 policies with Azure Resource Graph, and group their `ruleGroupOverrides` and `exclusions` by rule ID.

**2. Production architectural fix**

1. **Inventory and classify the overrides.** Put each override in one of three buckets:
   - **Obsolete:** a DRS 1.1 false positive that 2.2 has rewritten.
   - **Application-specific:** for example, a narrow exclusion on one JSON field.
   - **Security debt:** a whole rule group disabled to make an incident go away.

   Map every rule ID to the DRS 2.2 list (paranoia level 1 by default).
2. **One module, 60 overlays.** Write a single Bicep module for the baseline (`Microsoft_DefaultRuleSet` 2.2, the bot rule set and the shared custom rules). Each application gets a parameter file that holds **only** its approved deltas, and each delta carries a ticket ID and a review date. The pipeline renders the 60 policies from these.
3. **Measure before you enforce.** Deploy each rendered policy as a twin, for example `waf-hotels-drs22`, with the anomaly score action set to **Log** and custom rules still enforcing. Run each application's end-to-end suite through a staging endpoint, then cut production over in waves of 5, 15 and 40 policies (illustrative). Learn's tuning page describes profile, domain and route scopes, with route taking precedence, so a twin can start on a low-risk route.
4. **Count the would-be blocks.** Rule `949110` ("Inbound Anomaly Score Exceeded") marks a request that would have been blocked:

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

   For every would-block, join on `trackingReference_s` to find the rules that contributed. Then tune at the narrowest level: rule-level exclusion first, rule group only with a written reason.
5. **Enforce.** Switch the anomaly action to Block for each wave once its would-block rate on legitimate journeys is zero. Keep the DRS 1.1 definitions for rollback.
6. **Stop drift:**
   - The pipeline's identity is the only principal with write access to WAF policies. Teams change an overlay by pull request, not in the portal.
   - Wrap the policies in a deployment stack with deny settings, so portal edits fail.
   - Run a nightly Resource Graph check that fails if any policy is not on 2.2 or has an override missing from its overlay.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Log-only soak per wave | Real false-positive data | DRS 2.2 doesn't block during the soak, so keep the window short and do high-risk apps last |
| Baseline plus overlays | Drift becomes visible in a diff | App teams lose the portal as a quick fix |
| Fewer policies at profile scope | Less to maintain | Broader blast radius per exclusion |

If any policies sit on Front Door (classic), combine this with its migration: classic retires on 2027-03-31.

#### Follow-up question and quick answer

> **Follow-up:** Why not just flip all 60 to DRS 2.2 in Prevention mode overnight, since 2.2 has fewer false positives?
>
> **Quick answer:** "Fewer" is an average. Your 60 applications have their own field names and payloads, and anomaly scoring changes which matches add up to a block. One unmeasured cut-over can stop bookings across every brand at once. A log-only soak per wave costs days and turns the risk into data.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [Q161. WAF geo-filter and rate limit block monitors and partner](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner) · [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide)

### Q922. WAF inspection limit and the 3 MB JSON body

> **Scenario.** A penetration test of an insurer's quote API shows SQL-injection payloads passing the Application Gateway WAF when they sit after a large padding field in a 3 MB JSON body. What hidden inspection limit is in play, and how do you close the gap without breaking legitimate large submissions?

#### Architectural answer

**1. Root cause / core challenge**

On Application Gateway WAF v2 with CRS 3.2 or later, or any DRS version, **body size** and **body inspection** are two separate settings:

| Setting (CLI name) | Range on CRS 3.2+ and DRS | Default |
|---|---|---|
| `max_request_body_size_in_kb` with `request_body_enforcement` | 8 KB to 2 MB when enforced; up to 2 GB with enforcement off | 128 KB |
| `request_body_inspect_limit_in_kb` | 8 KB to 2 MB | 128 KB |

On CRS 3.1 and older, both are capped at 128 KB.

A 3 MB body can't pass while size enforcement is on, because the maximum is 2 MB. So someone turned enforcement **off** to let large quotes through. The inspection limit stayed at 128 KB, or at most 2 MB. Learn is explicit that the inspection limit "tells the Web Application Firewall how deep into a request it should inspect", and that a lower value "might allow for uninspected malicious content to pass through". Everything after that byte offset reaches the API unread. The padding field simply pushes the dangerous part past the line.

Two more points:

- In Detection mode, the WAF inspects up to the limit and ignores the rest.
- The real defect is in the API. The pen test shows the WAF was the **only** control. If the payloads reached a database, there is a SQL-injection sink in the code.

**How to prove it:**

- Read the policy settings: `az network application-gateway waf-policy show --query policySettings`.
- Replay the pen tester's request (from their report, not a public payload list) with the field before and after the padding. Compare `ApplicationGatewayFirewallLog` entries by request.
- Check the Activity Log for who disabled `request_body_enforcement`, and when.

**2. Production architectural fix**

1. **Contain it today.** Raise `request_body_inspect_limit_in_kb` to the 2 MB maximum. This shrinks the blind spot but doesn't close it for 3 MB bodies.
2. **Split the routes.** Give the quote API's general listener a policy with size enforcement **on** and size equal to the inspection limit, so nothing longer than the WAF can read is accepted. Learn documents global, per-site (listener) and per-URI (path rule) WAF policies, and the most specific one wins. Only the large-submission path gets a different policy, and that path changes shape in step 3.
3. **Move the bulk out of the JSON.** Large quotes are almost always attachments or schedules encoded inside JSON. Use the valet-key pattern instead:
   - The client gets a short-lived, write-only user-delegation SAS.
   - It uploads the file to Blob Storage, with Defender for Storage malware scanning if you use it.
   - It then posts a small JSON body holding a reference to the blob.

   The JSON stays under the inspection limit and is inspected fully. The blob is parsed by a worker that treats it as untrusted data.
4. **Fix the sink.** Use parameterised queries or EF Core everywhere, with no string-built SQL. Give the API's database login least privilege. Validate the schema at the gateway (API Management `validate-content` with `max-size`). WAF becomes defence in depth, not the defence.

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
   - An Azure Policy (custom, audit or deny) flags any WAF policy where enforcement is off or the inspection limit is lower than the maximum size.
   - A DAST stage in CI sends large-body regression cases built from the pen test findings.
   - An alert fires on changes to `policySettings` in the Activity Log.

**3. Key trade-offs**

- **Size equal to the inspection limit** rejects some legitimate 2–3 MB quotes until the upload path ships. Give brokers a dated deprecation notice.
- **The upload path** adds a two-step client flow and a scanner, but it also fixes request timeouts and retries on large posts.
- **Inspecting 2 MB** costs WAF CPU and latency. Learn notes lower limits improve performance. Load-test at peak.
- **Moving to Front Door WAF** doesn't help here. Its body inspection limit is 128 KB.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep enforcement off and add a custom rule that blocks any body containing SQL keywords anywhere?
>
> **Quick answer:** Custom rules read the same inspected bytes, so they share the same blind spot past the limit. Keyword rules also cause false positives on real insurance text. Close the gap structurally with size limits, the upload path and parameterised SQL.

> 🔗 **Go deeper:** [Q199. Oversized nested JSON bodies under the rate limit](#sa-m04/h-q199-oversized-nested-json-bodies-under-the-rate-limit) · [Application Gateway v2 with a WAF policy (Bicep)](#az-load-balancing/h-application-gateway-v2-with-a-waf-policy-bicep)

### Q923. UDP game servers timed out after DDoS mitigation

> **Scenario.** A gaming company's UDP game servers on public IPs with DDoS IP Protection survive a large volumetric attack, and mitigation reports success, yet players time out for 40 minutes because their real traffic looks like the attack. How do you tune DDoS policies and redesign the architecture for latency-sensitive UDP workloads?

#### Architectural answer

**1. Root cause / core challenge**

"Mitigation succeeded" means the public IP stayed reachable. It doesn't mean every good packet arrived.

During mitigation, Learn says DDoS Protection checks packets for conformance and tries to tell real clients from spoofed ones, for example with SYN authentication. It rate-limits packets "if no other enforcement method can be performed". UDP has no handshake to challenge. When attack packets match the game's port and packet size, the service can't separate them, so the IP's UDP is rate-limited as a whole. Players share the allowance with the botnet, lose packets, and time out.

Three design choices made it worse:

- **Few IPs, so a big shared bucket.** Every player behind an attacked IP suffers together.
- **The auto-tuned UDP threshold** is learned from that IP's own traffic, not from the game's needs.
- **IP Protection has no DDoS Rapid Response.** No expert could help adjust mitigation during the 40 minutes. The service also has no allowlist or blocklist.

**How to prove it:** compare the public IP's metrics over the incident:

- `UDPPacketsInDDoS` (in);
- `UDPPacketsForwardedDDoS` (forwarded);
- `UDPPacketsDroppedDDoS` (dropped);
- `DDoSTriggerUDPPackets` (the trigger threshold).

A forwarded rate stuck flat near the threshold is clipping. Join `DDoSMitigationFlowLogs` to the matchmaker's session records: if real players' source addresses show up among the drops, the cause is proven. Note that `DDoSMitigationReports` is being retired, with its fields moving into flow logs, from about mid-August 2026.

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

1. **Set a fixed UDP threshold where it helps.** DDoS Protection **custom policies** let you set inbound UDP, TCP and TCP SYN detection thresholds in packets per second. UDP accepts 20,000 to 200,000 pps. Setting one turns off auto-tuning for that protocol only.
   - Size it from peacetime telemetry (preview), using the per-IP peak on match nights plus headroom.
   - Remember the cost of raising it: more attack traffic reaches the VM before mitigation starts, so the NIC and CPU must absorb it.
   - Associations don't follow a replaced IP, so automate re-association.

```shell
# Learn CLI shape; threshold illustrative
az network ddos-custom-policy create -g rg-game -n ddos-udp \
  --detection-rule-name udp --detection-mode TrafficThreshold \
  --traffic-type Udp --packets-per-second 150000
az network public-ip update -g rg-game -n pip-relay-a01 \
  --ddos-custom-policy "id=$(az network ddos-custom-policy show \
  -g rg-game -n ddos-udp --query id -o tsv)"
```

2. **Make real traffic distinguishable.** The matchmaker issues a short-lived connect token. Every packet carries a session ID and a truncated HMAC. Unauthenticated packets are dropped at the first hop, before game logic, which is cheap per packet.
3. **Put a relay tier in front.** Stateless UDP relays on many protected public IPs, with game servers on private IPs only. If one relay pool is attacked, the client switches to another pool mid-match with the same token. An attack on one IP now costs one pool, not the region.
4. **Shrink and hide the targets.** Hand out relay addresses at match start, not in a public server list. Spread across regions, and retire IPs that have been attacked.
5. **Change tier.** With 15 or more protected IPs, Learn's FAQ says Network Protection is the cheaper tier. It also adds Rapid Response (a Severity A "Under attack" case) and cost protection for relay scale-out.
6. **Guardrails:**
   - Alert on `IfUnderDDoSAttack`, and on forwarded traffic falling below the inbound rate.
   - Set a game-level SLO on per-session packet loss.
   - Rehearse with Microsoft-approved simulation partners.

**3. Key trade-offs**

- **Fixed threshold:** predictable, but it stops adapting. Revisit it after every launch.
- **Relays:** an extra in-region hop and more IPs to run. In return, game servers are never exposed.
- **Per-packet HMAC:** CPU cost and a protocol change shipped in a client update.
- **Network Protection:** a fixed monthly fee, which pays off at this IP count and buys human help during an attack.

#### Follow-up question and quick answer

> **Follow-up:** Why not just allowlist your players' IP addresses?
>
> **Quick answer:** Azure DDoS Protection doesn't support allowlists or blocklists. Player addresses change constantly with mobile and CGNAT networks, and UDP source addresses can be spoofed. Prove legitimacy inside the packet with a session HMAC instead.

> 🔗 **Go deeper:** [Non-HTTP workloads](#az-load-balancing/h-non-http-workloads) · [The edge: Front Door, WAF DRS 2.2 and DDoS Protection](#sec-zero-trust/h-the-edge-front-door-waf-drs-2-2-and-ddos-protection)

### Q924. DDoS Network Protection vs IP Protection vs Front Door

> **Scenario.** A logistics SaaS with 40 VNets and 300 public IPs is weighing DDoS Network Protection per VNet, IP Protection per public IP, or putting everything web-facing behind Front Door and protecting little else. Which do you choose per workload, and what do you give up in rapid response, cost protection and coverage?

#### Architectural answer

**1. Root cause / core challenge**

The options are framed wrongly in two ways.

- **Network Protection isn't bought per VNet.** One plan can serve every subscription in the tenant. Its fixed monthly charge covers 100 public IP resources, and extra IPs are billed per resource. IP Protection is a fixed charge per protected IP.
- **"Behind Front Door" protects the edge, not the origins.** Front Door has infrastructure DDoS protection by default, and there's no public IP of yours at the edge to attack. But Learn's application DDoS guidance is blunt: origin public IPs you still expose need Network Protection **and** lock-down. "A protected front end in front of an unprotected, publicly reachable origin isn't protected."

The two tiers share the same core engine: always-on detection, L3/L4 mitigation, metrics, reports, flow logs, tuned policies and custom policies. Learn's comparison table says only Network Protection has:

- **DDoS Rapid Response**;
- **cost protection**, a service credit for scale-out during a documented attack;
- **WAF discount**: Application Gateway WAF in a protected VNet is billed at the non-WAF rate;
- protection for **Basic** public IPs.

Learn's FAQ puts the break-even at about **15 protected IPs**. Neither tier protects multitenant PaaS, Standard NAT Gateway IPs, Virtual WAN, or API Management outside VNet integration.

**How to prove it:** inventory before choosing. Run Resource Graph over all 300 IPs and record each one's attached resource, VNet, `ddosSettings.protectionMode` and protocol. This query is shape only:

```kusto
resources
| where type =~ "microsoft.network/publicipaddresses"
| extend attached = tostring(properties.ipConfiguration.id),
         ddos = tostring(properties.ddosSettings.protectionMode)
| extend kind = extract(@"providers/microsoft\.network/([^/]+)/", 1, tolower(attached))
| summarize ips = count() by subscriptionId, kind, ddos
```

**2. Production architectural fix**

Decide per workload, in this order:

1. **Shrink the attack surface first.**
   - Move web and API front ends to Front Door Premium with WAF and **Private Link origins**, so those origins have no public IP left to protect.
   - Delete orphaned IPs.
   - Each IP you remove is one fewer to attack and one fewer to pay for. Say the 300 fall to about 120 (illustrative).
2. **Choose Network Protection, one plan for the tenant, for VNets that hold:**
   - hub resources such as Azure Firewall, VPN Gateway, Bastion and Application Gateway WAF, where the WAF discount applies;
   - non-HTTP customer endpoints that Front Door can't carry, such as SFTP for shippers, MQTT telemetry from vehicles, or AS2/EDI;
   - origins that must stay public while you migrate.

   At this size it is cheaper than IP Protection, and Rapid Response matters more for a logistics platform than the fee.
3. **Use IP Protection only for outliers.** For example, an isolated VNet or acquired business unit with a handful of IPs and no need for Rapid Response.
4. **Leave genuinely low-risk outbound-only IPs out.** Accept that infrastructure protection covers them, and record that as a documented risk.
5. **Guardrails:**
   - Azure Policy requiring DDoS protection on VNets in landing-zone subscriptions (there is a built-in; check its name and effect).
   - Deny public IP creation outside approved subscriptions.
   - Metric alerts on `IfUnderDDoSAttack` for every protected IP.
   - A Rapid Response runbook with the plan resource named, because a support case must select the plan.

**3. Key trade-offs**

| Option | You gain | You give up |
|---|---|---|
| Network Protection plan | Rapid Response, cost protection, WAF discount, whole-tenant coverage | Fixed fee even with few IPs; overage beyond 100 |
| IP Protection | Cheap for fewer than about 15 IPs | No Rapid Response, cost protection or WAF discount; no Basic IPs |
| Front Door only | No customer public IP at the edge; L7 controls | Non-HTTP and any still-public origin are left with only infrastructure protection, which has no telemetry or alerting and a much higher threshold |

#### Follow-up question and quick answer

> **Follow-up:** Will cost protection pay back the App Service scale-out during an HTTP flood through Front Door?
>
> **Quick answer:** Don't count on it. The pricing page lists App Service among the examples, but the credit is tied to a documented attack on a resource protected by Network Protection. Multitenant App Service behind Front Door isn't a protected resource type, and an HTTP flood is a layer-7 problem. Cap scale-out instead, as in [Q925](#sa-m19/h-q925-http-flood-turns-autoscale-into-an-outage-and-a-bill).

> 🔗 **Go deeper:** [The edge: Front Door, WAF DRS 2.2 and DDoS Protection](#sec-zero-trust/h-the-edge-front-door-waf-drs-2-2-and-ddos-protection) · [Q155. Locking an App Service origin to one Front Door profile](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)

### Q925. HTTP flood turns autoscale into an outage and a bill

> **Scenario.** In a 25-minute HTTP flood, a ticket reseller's WAF blocks most requests, but App Service autoscale climbs from 10 to 60 instances on the remainder, the bill spikes and the database falls over. How do you combine rate rules, caching, scale ceilings and graceful degradation so an attack is neither an outage nor a bill?

#### Architectural answer

**1. Root cause / core challenge**

Autoscale did exactly what it was told. It scaled on load, and the leftover attack traffic was load. Nothing linked the web tier's ceiling to what the database could take. That turned "most requests blocked" into a database outage:

- **Connections multiply with instances.** SqlClient's default `Max Pool Size` is 100 per pool, per process. 10 instances can open about 1,000 connections; 60 can open about 6,000. Learn's pooling guidance says to check that the database limit can handle the maximum pool size "multiplied by every pool in every application instance". New instances also start with empty pools, so scale-out causes a login storm.
- **The ceiling was a quota, not a design choice.** Premium v2–v4 plans cap at 30 instances, so reaching 60 means Isolated v2 (100 per plan) or two plans.
- **The edge let uncached, expensive requests through.** These were event pages, seat maps and availability calls, each one costing a database query.

**How to prove it:**

- Line up Front Door `Request count` and the WAF logs by rule with App Service instance count, SQL `sessions_count` and `workers_percent`, and app 5xx errors.
- Check `cacheStatus` in `FrontDoorAccessLog` to see what share of origin traffic could have been cached.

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

1. **Automate the L7 edge.** Assign the HTTP DDoS ruleset on Front Door Premium.
   - It learns a profile-wide baseline and per-IP thresholds.
   - Offenders go into a penalty box. Rules 500100 and 500110 are GA; the geo rules are preview.
   - It starts in Log; switch to Block after review.
   - It needs 24–36 hours of learning, so assign it well before the on-sale.
2. **Add rate rules.**
   - A per-socket-IP catch-all on a **5-minute** window, which Learn recommends for floods.
   - Tighter rules on search and availability paths.
   - JavaScript challenge on HTML routes and CAPTCHA on checkout. Challenges don't work for API or AJAX calls.
   - On Premium, `Ja4` or `Asn` grouping (preview) catches IP-rotating botnets. Keep the per-IP rule as well.

```json
{ "name": "FloodPerIp5m", "priority": 90, "ruleType": "RateLimitRule",
  "rateLimitDurationInMinutes": 5, "rateLimitThreshold": 1500,
  "matchConditions": [{ "matchVariable": "RequestUri",
    "operator": "Contains", "matchValue": ["/api/"] }],
  "action": "Block" }
```

   Size the threshold (illustrative here) above the per-client p99 from a week of access logs, measured per edge location.
3. **Cache what can be cached.** Event pages, seat-map tiles and "availability band" responses with a 5–30 second TTL (illustrative).
4. **Set ceilings from the database's capacity.** Work backwards: the database's safe connection budget ÷ per-instance `Max Pool Size` = the maximum instance count. For example, a 1,500 budget with `Max Pool Size=50` allows 30 instances (illustrative). Then:
   - set the autoscale profile's maximum to that number;
   - use a slower scale-out cooldown for floods;
   - if you use automatic scaling, set its per-app **Maximum scale limit**, which Learn describes for exactly this purpose.
5. **Degrade on purpose.**
   - An ASP.NET Core concurrency or rate limiter in front of database-bound endpoints, returning 503 with `Retry-After` instead of queuing.
   - Serve stale cached availability from Redis when the database is under pressure.
   - A virtual waiting room for the on-sale.
   - A circuit breaker on the database client.
6. **Guardrails:**
   - Alert when the instance count passes 80% of the ceiling.
   - Budget alerts, and an anomaly alert on scale-out without a matching business metric such as orders.
   - Lock the origin to your Front Door profile so attackers can't go around it.

**3. Key trade-offs**

- **A hard scale ceiling** means real fans get 503s during a true sell-out spike. That is better than a database outage for everyone. Rehearse the on-sale and raise the ceiling deliberately.
- **Caching availability** shows data a few seconds stale. Keep the authoritative check at checkout.
- **Challenges and geo or JA4 grouping** add friction for some real users. Start in Log.
- **Cost protection** under DDoS Network Protection isn't a plan here. See [Q924](#sa-m19/h-q924-ddos-network-protection-vs-ip-protection-vs-front-door).

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't moving the web tier to serverless or Container Apps solve the bill?
>
> **Quick answer:** It moves the bill, it doesn't cap it. Unbounded scale-out still multiplies database connections. Any compute platform needs a maximum derived from the database's capacity and an edge that sheds load before the origin.

> 🔗 **Go deeper:** [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies) · [Q2. Autoscale flapping during a ticket on-sale](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule)

## Infrastructure as code, drift and policy guardrails (Q926–Q934)

### Q926. Broken state lease deletes a route table

> **Scenario.** Two pipelines at a telecom run `terraform apply` against the same state in Azure Storage minutes apart. One breaks the blob lease after a timeout, and the second apply deletes a route table it does not know about. Why did state locking fail, and how do you structure state, locking and pipeline concurrency?

#### Architectural answer

**1. Root cause / core challenge**

Two failures stacked up, and only one of them is about locking.

- **The lock was overridden, not broken.** The azurerm backend locks state with a lease on the state blob, taken before any operation that writes state. A lease works only while everyone honours it. Pipeline B's wrapper waited out its `-lock-timeout`, assumed the holder was dead and broke the lease (`force-unlock -force` or `az storage blob lease break`). HashiCorp warns this "could cause multiple writers".
- **Two configurations shared one state file.** This is what deleted the route table. Pipeline A, from a branch that adds a spoke route, created the route table and recorded it in state. Pipeline B's code never declared it. Terraform destroys anything in state but not in configuration, so B's plan said "destroy 1" and `-auto-approve` carried it out. With a perfect lock, B would still have deleted it, just minutes later. A lock makes writers take turns; it never settles which configuration is right.
- **Plan and apply were one unattended step.** Nobody read "destroy 1", and there was no saved plan that Terraform could reject as stale.

**How to prove it:**

- Diff the state blob's versions: the route table appears in A's write and vanishes in B's.
- `StorageBlobLogs` show the lease-break call and its caller.
- The Activity Log shows the delete, with B's service principal as caller.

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

1. **Stop and restore.** Disable both schedules. Re-apply A's commit to recreate the route table, and check its subnet associations: a subnet without its UDR routes around the firewall. If state is inconsistent, restore the last good blob version and reconcile with `import` blocks until plan is empty.
2. **One writer per state.** Split state by layer, environment and owning team, such as `connectivity/prod`. Exactly one pipeline, from one protected branch, writes each key. Other layers read its outputs through `terraform_remote_state` or data sources. A route table belongs to the layer that owns its subnets.
3. **Take turns in the pipeline, not only in Terraform.** The blob lease becomes the last line of defence.
   - **Azure Pipelines:** an exclusive lock check on the environment for that state key, with `lockBehavior: sequential`. The default, `runLatest`, gives the lock only to the latest run and skips older ones.
   - **GitHub Actions:** a `concurrency` group named after the state key, with `cancel-in-progress: false`. By default a newly queued run cancels the pending one; `queue: max` keeps up to 100 pending runs.
4. **Apply the saved, reviewed plan.** `terraform plan -out`, review, apply that file. If state changes in between, Terraform refuses with "Saved plan is stale". Parse `terraform show -json` and fail any plan that destroys network resources without a labelled approval.
5. **Make force-unlock a human decision.** Remove it from every wrapper. Only the layer owner runs `terraform force-unlock <lock-id>`, after confirming the holding run is dead.
6. **Protect the state store.** Blob versioning and soft delete; Entra authentication (`use_azuread_auth`) through OIDC; Storage Blob Data Contributor only for each container's writing pipeline; a `CanNotDelete` lock on the account; `prevent_destroy` on shared network resources.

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
| Small states, one writer each | Small blast radius, no fight over ownership | More states to version and wire together |
| Pipeline-level locking | Runs queue instead of failing | Slower merges at busy times |
| Saved plan plus review | What you approved is what runs | Stale plans need a re-plan |
| No automated force-unlock | No surprise second writer | A dead run blocks the layer until a human acts |

#### Follow-up question and quick answer

> **Follow-up:** Won't splitting state create a web of cross-state dependencies?
>
> **Quick answer:** Only if dependencies point both ways. Keep them one-directional: connectivity feeds spokes, and spokes feed workloads. Have each layer publish a few stable outputs that the next layer reads without writing. Aim for a handful of layers per environment, not one state per resource.

> 🔗 **Go deeper:** [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock) · [Layers, state and environments](#az-iac/h-layers-state-and-environments) · [Q101. Deleted spoke peering breaks 30 services](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services)

### Q927. Portal hot-fix reverted by scheduled apply

> **Scenario.** During an incident, an engineer at a payments firm hot-fixes an NSG rule in the portal. The next week's scheduled `terraform apply` silently reverts it and the outage returns at 02:00. How do you design drift detection, break-glass changes and reconciliation so emergency fixes survive and end up in code?

#### Architectural answer

**1. Root cause / core challenge**

A scheduled, unattended `apply` is a reconciler with no judgement. It treats every difference from code as an error and fixes it. The hot-fix was right, but it existed only in Azure, not in Git. So at 02:00 Terraform restored the code's version of the rule, and the outage came back. The engineer did what the incident needed. The system had no path for that change to reach code.

Three gaps:

- **No detection.** The drift existed for a week, and nobody saw it.
- **No link.** Nothing tied the portal change to the incident record.
- **No deadline.** No rule said an emergency change must be codified or reverted within a set time.

How the NSG is modelled decides what gets reverted:

- With **inline `security_rule` blocks**, Terraform treats the whole rule list as authoritative. It reverts edits and removes rules added in the portal.
- With **separate `azurerm_network_security_rule` resources**, a rule added in the portal isn't in state, so Terraform ignores it. A rule that already exists and was *modified* is still reverted.
- **Never mix the two.** The provider docs warn that doing so "will overwrite rules".

**How to prove it:** query Resource Graph change history for the NSG. It records who made each change, from which client (for example "Azure Portal") and which properties changed. Then match the 02:00 write in the Activity Log to the pipeline's principal, and match the apply log's `~ security_rule` diff to the same properties.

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

1. **Now.** Reapply the fix, pause the schedule, and raise an expedited pull request that puts the rule in code. Apply it through the pipeline and confirm the plan is empty.
2. **Make scheduled runs detect, never silently apply.**
   - A nightly job runs `terraform plan -detailed-exitcode` for every state. Exit code 0 means no changes, 1 means an error and 2 means changes are pending.
   - Exit code 2 opens a drift ticket for the layer owner, with the diff attached.
   - Applies run only from merged commits.
   - Watch out: `terraform apply -refresh-only` updates state, not configuration. The next normal plan would still revert the fix, so it doesn't "accept" drift.
3. **Prefer an emergency pipeline path to the portal.**
   - A `hotfix/*` branch needs one approver from the on-call rota and gets a review after the event. The fix lands in code from the first minute.
   - The portal is the fallback for when the pipeline itself is down.
4. **Give break-glass a trail.**
   - In production, humans hold Reader by default.
   - Elevation goes through PIM: Network Contributor on the resource group, time-bound, with the incident number as the justification.
   - An Activity Log alert on network writes by user principals automatically raises a drift ticket linked to the incident.
5. **Reconcile within a working day.** Every drift ticket ends in one of three ways, each decided by a person in a pull request:
   - codify the change;
   - revert it;
   - accept it with a documented, narrow `ignore_changes`, for example tags added by Azure Policy `modify`.
6. **Guard the apply.**
   - The apply stage refuses to run while the state has open drift tickets.
   - It also refuses if its plan touches resources outside the pull request's scope. That diff is exactly the signal that last week's apply ignored.
7. **Model it once.** Choose inline rules or separate rule resources for each NSG, and enforce the choice with a module.

**3. Key trade-offs**

- **Detect-only nightly runs** let drift live until a human decides. That is correct for production networks, but it needs a ticket SLA, or drift piles up.
- **A pipeline hotfix path** is slower than a portal click by minutes. It costs on-call engineers some practice, but it removes reconciliation for most incidents.
- **Reader by default with PIM** adds a few minutes of elevation at 02:00. Practise it in drills; see Q884.
- **Blocking applies on open drift** can stall unrelated changes in the same state. That is one more reason to keep states small.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `ignore_changes` on the NSG's rules, so hot-fixes always survive?
>
> **Quick answer:** Because Terraform would then also ignore legitimate rule changes in code, and the NSG would quietly leave code control. Use `ignore_changes` only for attributes another system owns, such as tags that policy adds. Fix hot-fix survival with process and detection, not by blinding the tool.

> 🔗 **Go deeper:** [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide) · [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents) · [Approvals and the pipeline shape](#az-iac/h-approvals-and-the-pipeline-shape)

### Q928. What-if noise hides a private endpoint deletion

> **Scenario.** A bank's Bicep what-if output lists 400 changes for a one-line edit, mostly noise from properties the platform fills in, so reviewers approve without reading. One real deletion of a private endpoint slips through and breaks a payments path. How do you make infrastructure change review trustworthy again?

#### Architectural answer

**1. Root cause / core challenge**

Review failed because the signal-to-noise ratio taught people to stop reading. Learn documents where the noise comes from:

- **Defaults.** Properties the resource provider sets after deployment are reported as deleted when the template omits them.
- **Unevaluated expressions.** `reference()`, `utcNow()`, `newGuid()`, `listKeys()` and secure parameters can't be evaluated outside a deployment, so what-if reports them as changes. One `lastDeployed: utcNow()` tag in a shared module makes every resource show as Modify on every run.
- **Invisible parts.** Nested deployments through `templateLink`, template specs included, aren't expanded at all. Expansion stops after 500 nested templates, 800 resource groups or 5 minutes, and what's left is marked Ignore.

The deletion itself tells you something. In what-if for a standard deployment, **Delete appears only in complete mode**: an incremental deployment never deletes a resource that the template omits. So this pipeline was deploying in complete mode (or as a stack whose `actionOnUnmanage` deletes). The one-line edit flipped a module condition to false for production, and the endpoint left the template. In the pretty-printed output, the resource-level `-` line looked just like the hundreds of `-` property lines around it.

**How to prove it:**

- The saved what-if output for that run contains `changeType: Delete` for the private endpoint.
- The deployment operations list, and the Activity Log entry for `Microsoft.Network/privateEndpoints/delete`, carry the deployment's correlation ID.

**2. Production architectural fix**

1. **Restore.** Redeploy the endpoint from the previous commit. Re-approve the connection if the target uses manual approval, and check that the DNS zone group recreated the A record. Run the payments probe end to end.
2. **Stop complete mode.** Deploy incrementally, or use deployment stacks with `detachAll` for production networking, so deleting anything takes a separate, deliberate change.
3. **Cut noise at the source.**
   - Remove nondeterministic tags.
   - Set explicit values for properties that are normally defaulted on critical types.
   - Move workloads to **deployment stacks**. Stack what-if filters out differences already present in a baseline recorded at deploy time. It applies to stacks created or updated on or after 13 August 2026, so redeploy each stack once to create its baseline. Learn says the filter doesn't remove every difference.
4. **Let a machine triage and humans decide.** Export what-if as JSON and gate on it:
   - any resource-level Delete fails the run until a separate destructive-change approval is given;
   - any change to protected types (private endpoints, route tables, NSGs, DNS) goes to a second reviewer;
   - Unsupported results and diagnostics mean part of the deployment wasn't analysed, so they fail the run.
   - Ignore results are listed for review. They cover resources outside the template, and also anything past the expansion limits.

   The PR comment lists deletions first, then protected types, then counts. Microsoft's own advice: "Don't exclude change types merely to simplify review."
5. **Catch logic changes offline.** Use `bicep snapshot --mode validate` in CI. A condition flip shows up as a diff against a reviewed baseline, with no live-state noise.
6. **Separate the identities.**
   - The CI identity has Reader plus the what-if action, at the `ProviderNoRbac` validation level.
   - The CD identity deploys only after approval.
   - What-if isn't a saved plan, so refresh it just before you deploy.
7. **Add defence in depth.**
   - Stack deny settings `denyDelete`, or a `CanNotDelete` lock, on payments endpoints.
   - An Activity Log alert on endpoint deletes.
   - A synthetic payments probe after every deployment.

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
| Hard gate on deletes | No silent deletions | Legitimate clean-ups need a second approval |
| Failing on Unsupported and diagnostics | No blind spots pass as "no change" | Some templates need restructuring before they pass |
| Deployment stacks | Less noise, deny settings, managed lifecycle | Migration effort, and stack what-if needs extra permissions |
| Snapshots | Catch logic changes offline | Baselines to maintain and review |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't Terraform's plan have caught this, since it is exact?
>
> **Quick answer:** Terraform's saved plan is more deterministic, because it compares against state. It still has provider normalisation noise, and humans still skim long plans. The fix is the same with either tool: classify destructive and protected changes by machine, and route them to a deliberate approval.

> 🔗 **Go deeper:** [Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack) · [Testing: a pyramid for infrastructure](#az-iac/h-testing-a-pyramid-for-infrastructure) · [Q113. Proving SQL private endpoint traffic crosses the firewall](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)

### Q929. Blueprints to deployment stacks before switch-off

> **Scenario.** A public-sector agency still governs 120 subscriptions with Azure Blueprints and its locks. Assignments can no longer be edited after December 2026, and the API switches off on 31 January 2027. How do you move to template specs and deployment stacks with deny settings, and what happens to the old locks on switch-off day?

#### Architectural answer

**1. Root cause / core challenge**

The dates in the scenario match Learn. Retirement is phased:

- **31 October 2026:** no new assignments and no edits to definitions.
- **31 December 2026:** PUT is fully disabled, and only read and delete remain.
- **31 January 2027:** the API stops responding. Microsoft removes all remaining blueprint locks, and any definitions, versions and assignments not exported are deleted for good.

On 12 December, the agency has 19 days of editing left and seven weeks of deleting.

The hidden risk is the locks. Blueprint locks are not management locks. They are **deny assignments**, created by the assignment's managed identity, which only that identity can remove:

- **Read Only** denies everything except reads, so even subscription Owners can't change the resources.
- **Do Not Delete** denies deletes.

On switch-off day, resources stay, but every lock vanishes and effective permissions widen to plain RBAC. Nothing breaks visibly; protection simply stops. Also, blueprint assignment identities usually hold Owner, and user-assigned ones outlive Blueprints.

**How to prove the exposure:** the "View Impacted Blueprints Resources" view and Azure Advisor list affected subscriptions (the Blueprints portal also shows management-group definitions), and listing deny assignments per subscription shows which resources lose protection.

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

1. **Export now.** Export every definition, version and assignment, including lock mode, `excludedPrincipals`, `excludedActions` and parameters, into Git. Once retirement arrives, anything not exported is unrecoverable.
2. **Convert the artifacts** (templates, resource groups, policy and role assignments) into Bicep, published as versioned **template specs** that replace definition versions, with Git as the source.
3. **Design one stack per subscription.** Put a management-group-scope stack at the parent management group, deploying to its child subscription, so subscription Owners can't remove it. Deny assignments aren't supported at management-group scope itself, but they are when a management-group stack deploys to a subscription. With 120 stacks, you stay well inside the 800-stacks-per-scope limit. Map the lock modes:
   - **Read Only** becomes `denyWriteAndDelete`, with `applyToChildScopes`.
   - **Do Not Delete** becomes `denyDelete`.
   - Excluded principals: up to five, so use groups, such as the platform pipeline group and the break-glass group.
   - Carry blueprint excluded actions into the stack's excluded actions (up to 200).
4. **Adopt without destroying.** Run stack what-if against the existing resources and accept only NoChange or Modify results. Use `actionOnUnmanage detachAll`, so nothing is deleted while you adopt.
5. **Cut over per subscription, in one run.**
   - **Order matters for Read Only.** Its deny assignment would block the stack's writes, so delete the blueprint assignment first. That removes the locks and leaves the resources. Then create the stack straight away.
   - **The gap is short but real.** ARM caches role assignment details for up to 30 minutes. For critical subscriptions, place `CanNotDelete` management locks first and remove them once the stack's deny assignments show up.
   - **Do Not Delete allows writes,** so you can create the stack before deleting the assignment.
6. **Close the known gaps.** Deny settings protect only explicitly managed resources, and moving a resource out of its resource group drops stack protection. The platform identity needs `Azure Deployment Stack Owner` to manage deny settings.
7. **Clean up.** Remove leftover blueprint identities and their Owner assignments. Finish all 120 subscriptions with a spare week before 31 January.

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

- **Delete-then-stack** leaves a gap of minutes per subscription without protection. Stack-then-delete works only for Do Not Delete. Interim management locks close the gap, but they also block legitimate changes.
- **`denyWriteAndDelete`** matches Read Only, but it forces every change through the pipeline. Without a working break-glass group, it is the same lockout risk Blueprints had.
- **Template specs** add versioned artifacts with RBAC; with good Git versioning, stacks can deploy straight from Bicep.
- **"Export plus standard locks"** is acceptable, says Learn, only for tenants due for decommissioning soon.

#### Follow-up question and quick answer

> **Follow-up:** Can't we just let switch-off happen and rely on Azure Policy instead of locks?
>
> **Quick answer:** Policy and locks guard different things. Policy decides what a resource may look like, and `denyAction` can block delete calls. Neither stops an Owner from changing a compliant resource to another compliant value. Deny settings do. Use policy for rules across the estate and stacks for protecting specific resources.

> 🔗 **Go deeper:** [Blueprints: what is retiring and when](#az-governance-policy/h-blueprints-what-is-retiring-and-when) · [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings) · [A deployment stack with deny settings for the hub](#az-governance-policy/h-a-deployment-stack-with-deny-settings-for-the-hub)

### Q930. AzureRM 5.0 upgrade across 200 workspaces

> **Scenario.** After a manufacturer upgrades to AzureRM 5.0, first applies in new subscriptions fail with unregistered resource provider errors, and a removed deprecated resource type stops `terraform plan` in 30 modules. How do you sequence a major provider upgrade across 200 workspaces without freezing delivery?

#### Architectural answer

**1. Root cause / core challenge**

The premise checks out. AzureRM 5.0 went GA on 28 July 2026, and 5.16.0 shipped on 3 December 2026. Two of its breaking changes explain both symptoms.

- **Provider registration.**
  - `resource_provider_registrations` now defaults to `none` instead of `legacy`, and `skip_provider_registration` has been removed.
  - 4.x tried to register about 60 resource providers each time it started, which masked how few a freshly vended subscription has.
  - Old subscriptions still work because 4.x registered them long ago. New ones fail at apply with `MissingSubscriptionRegistration` or `NoRegisteredProviderFound`.
  - A provider block that still sets `skip_provider_registration` fails on the removed argument.
- **Removed types.**
  - Examples include `azurerm_app_service`, `azurerm_app_service_plan`, `azurerm_function_app`, the `azurerm_postgresql_server` family and `azurerm_redis_enterprise_cluster`, whose successor is `azurerm_managed_redis`.
  - A configuration that declares one, or a state that still holds one, can't plan on 5.x.

There are quieter changes too:

- Enhanced validation of locations and resource providers is now off by default, so a bad region fails at apply instead of at plan.
- The `enhanced_validation` block moved inside `features`, and `ARM_PROVIDER_ENHANCED_VALIDATION` was removed.
- Preflight validation during `plan` is opt-in and covers only a few resource types.

**How to prove it:**

- Use `az provider list` filtered to `NotRegistered` on a new subscription.
- Scan all 200 workspaces' lock files, `terraform state list` output and module sources for removed types and removed arguments.

**2. Production architectural fix**

1. **Unblock today without a freeze.**
   - The 30 broken workspaces go back to their last 4.x lock file. Delivery continues on 4.x.
   - New subscriptions get their resource providers registered by **subscription vending**, which the platform team owns, not by each workspace's identity.
   - Where vending can't reach yet, `resource_providers_to_register` lists exactly what that workspace needs. Each resource's documentation names the providers it uses.
   - Use `legacy` only as a short bridge. It needs register rights on the subscription.
2. **Inventory and rank.** Use a script, not a spreadsheet. For each workspace, record:
   - its provider version;
   - any removed types in config or state;
   - removed arguments and environment variables;
   - which resources the upgrade guide lists under "Breaking Changes in Resources", for example `azurerm_application_gateway` and `azurerm_api_management`.

   Rank workspaces by blast radius.
3. **Migrate removed types while still on 4.x.** In the last 4.x release, the old type still exists, so you can move without destroying anything:
   - add the successor resource with an `import` block;
   - forget the old address with a `removed` block (`destroy = false`);
   - accept only a plan that shows imports and forgets, with nothing destroyed or created.

   On 5.x the old type is gone, so do this first.
4. **Make shared modules work on both majors.** During the window, constrain modules to `>= 4.x, < 6.0`, and release them as a new module major. Each root module's lock file decides when it moves, so no module release forces a big-bang upgrade.
5. **Roll out in rings with automated pull requests.**
   - **Order:** canary non-production workspaces, then the rest of non-production, then low-risk production, and shared platform states (connectivity, identity) last.
   - **Each pull request:** bumps the lock file, runs `init -upgrade`, and passes only if `plan -detailed-exitcode` returns 0.
   - **Any diff** goes to the owner for review.
   - A dashboard tracks every workspace against a deadline.
6. **Guard the future.**
   - Pin providers with `~>`.
   - Have CI fail on deprecation warnings, so the next major's removals surface months early.
   - Keep explicit provider registration as the norm.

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
| Registration in vending | Least privilege for workspaces, one owner | Vending must track which providers teams need |
| `legacy` registration bridge | Fast unblock | Broad registration rights, and sets that are no longer updated |
| Type migration on 4.x | No destroy and recreate | Two pull requests per workspace instead of one |
| Ringed, per-workspace upgrade | No freeze | Two majors run side by side for weeks, with modules supporting both |

#### Follow-up question and quick answer

> **Follow-up:** How long can workspaces safely stay on 4.x?
>
> **Quick answer:** Check HashiCorp's current support statement for 4.x, rather than assuming fixes continue. The practical limit usually comes first: new Azure features and API versions land only in 5.x. Set a deadline a quarter out, and treat staying on 4.x as an exception with a named owner.

> 🔗 **Go deeper:** [Terraform: a plan, a state and a lock](#az-iac/h-terraform-a-plan-a-state-and-a-lock) · [Azure Verified Modules](#az-iac/h-azure-verified-modules) · [Repository structure](#az-iac/h-repository-structure)

### Q931. Root management group deny breaks deployments

> **Scenario.** A platform team assigns a deny policy requiring private endpoints on every storage account at the root management group. Within an hour, three product teams' deployments fail, including a function app whose host storage cannot comply, and a major incident opens. How should guardrails be rolled out so policy never surprises anyone?

#### Architectural answer

**1. Root cause / core challenge**

The rule was sensible, but it went from nothing to "deny everywhere" in one step. Three properties of `deny` turned that into an incident:

- **It fires on every create or update, not only on new accounts.** Existing storage accounts just turn non-compliant. But any template that PUTs one, even to change a tag, now fails with `RequestDisallowedByPolicy`. So the failures follow deployments, not workloads.
- **It can only test the request in front of it.** A private endpoint is a separate resource, usually created after the account, so a deny can't check that one "exists". In practice the rule tests something like `publicNetworkAccess`.
- **Some workloads can't comply at all.** Learn states plainly that a function app on the Consumption plan can't use a network-secured storage account. That team's only way out was a plan change ([Q21](#sa-m01/h-q21-private-only-function-app-build-order)).

The root scope meant no ring, no pilot and no audit phase. The assignment also had no `nonComplianceMessages`, so the errors didn't say what to do or whom to ask.

**How to prove it:** Activity Log `Policy` deny events carry the assignment ID, deployment errors show `RequestDisallowedByPolicy`, and the compliance view lists every non-compliant account before anyone redeploys it.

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

1. **Mitigate, don't delete.** Set the assignment's `enforcementMode` to `DoNotEnforce`, or override its effect to `Audit`. Learn says `DoNotEnforce` stops enforcement and the deny entries in the Activity Log, but compliance is still evaluated. You keep the data you need for the rollout. Make the change through the policy pipeline, then rerun the three failed deployments.
2. **Measure before you enforce.** Export the non-compliant accounts per subscription and owner. Each one gets a plan: move to the paved road, re-plan (the function app moves to Flex Consumption or Premium), or take a **waiver with `expiresOn`**.
3. **Roll out in rings.** Learn's safe-deployment guidance does it with one assignment at the top scope:
   - Narrow it with `resourceSelectors`, and set the effect to `Audit` through `overrides`.
   - Widen the selector ring by ring and check compliance and application health at each step.
   - Then switch to `Deny`, starting again at the least critical ring.

   Learn's example rings are regions. If your rings are teams, use management-group rings (sandbox, non-prod, prod). The newer `Enroll` enforcement mode is another option: subscriptions opt in through enrollment resources. Its documented API version is a preview one, so check its status first.
4. **Make compliance possible before you require it.** Ship a storage module with the private endpoint, the DNS zone group and `publicNetworkAccess` disabled. Add a working private function app example, and set a clear exemption path.
5. **Tell people the change is coming.** Add `nonComplianceMessages` that link to the module and the exemption form. Publish a policy changelog with dates, and announce the audit window, for example 30 days (illustrative).
6. **Guard the policy pipeline itself.** Policy changes get a PR, an owner and a ring plan. CI fails any new root-scope `deny` without an audit phase, and a canary subscription deploys the reference templates nightly against enforced policies.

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

The property names come from the Learn assignment structure; treat the values as shape only.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Audit first, then deny in rings | No surprise outages; real data before you enforce | The gap stays open for weeks |
| Deny at root on day one | Fastest closure | Breaks teams, and invites broad exemptions |
| `DoNotEnforce` as the rollback | Keeps compliance data | Easy to forget; give it an owner and an end date |
| Paved-road modules | Compliance becomes the default | The platform team must build and support them |

#### Follow-up question and quick answer

> **Follow-up:** Why not use `deployIfNotExists` to create the private endpoints automatically?
>
> **Quick answer:** A private endpoint needs a subnet, a DNS zone group and network rights in every spoke, and the remediation identity would hold those rights everywhere. It also hides a design decision that belongs to the team. Keep DINE for diagnostics and tags; handle network topology with modules plus audit, then deny.

> 🔗 **Go deeper:** [Rolling out and replacing](#az-governance-policy/h-rolling-out-and-replacing) · [The policy-as-code pipeline](#az-governance-policy/h-the-policy-as-code-pipeline)

### Q932. Exemption governance behind 98 percent compliance

> **Scenario.** A retail bank's Azure Policy dashboard shows 98% compliance, but an auditor finds 1,700 exemptions, 400 of them waivers with no expiry, including one that exempts a whole subscription from the deny on public storage. How do you govern exemptions so the compliance score means something?

#### Architectural answer

**1. Root cause / core challenge**

The score counts exemptions as passes. Learn's formula is:

`(compliant + exempt + unknown + protected) / (compliant + exempt + unknown + non-compliant + conflicting + error + protected)`

So every exemption pushes the percentage up. Roll-up adds more noise: a resource exempt from one policy and compliant with the other nine shows as **compliant** for the initiative.

Three governance failures sit underneath:

- **No expiry.** `expiresOn` is optional. Without it, a "temporary" waiver is permanent. When an expiry does pass, Learn says the exemption object stays "for record-keeping" but is no longer honoured, so expired ones also pile up.
- **Too broad.** The subscription-scope exemption switches the public-storage deny off for every current and future account in that subscription. That is a disabled control, not an exception.
- **Too easy to create.** Creating an exemption needs `Microsoft.Authorization/policyExemptions/write` on the scope plus `exempt/action` on the assignment. Owner, Resource Policy Contributor and Security Admin all qualify, so teams can approve their own exceptions.

**How to prove it:** Learn exposes `complianceSubState` for exempt resources: the state the resource *would* have without the exemption. Query it in Resource Graph and calculate the honest score.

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

1. **Close the open door first.** List the storage accounts under the subscription waiver whose compliance substate is non-compliant. Replace the waiver with exemptions on named resources, or narrow it with `resourceSelectors`. Give each one an `expiresOn`, for example 30 days (illustrative), and an owner.
2. **Report two numbers.** Show the dashboard figure and the figure without exemptions, from the substate, split by waiver and mitigated. Treat waivers as **risk acceptances** that go to the risk register, not as compliance.
3. **Write the rules, by category:**
   - A **waiver** has a mandatory `expiresOn` with a maximum term, for example 90 days for deny policies on critical controls (illustrative). Its `metadata` carries `requestedBy`, `approvedBy`, `riskOwner` and `ticketRef`.
   - A **mitigated** exemption names the compensating control, and a scheduled check re-verifies that the control still exists.
   - **Scope:** a subscription or management group needs security-architecture approval. Never on a critical deny.
   - **Identity-based exemptions** (`userPrincipalId` or `groupPrincipalId` selectors) are for break-glass only.
4. **Manage exemptions as code.** Remove `exempt/action` from teams. Only the governance pipeline's identity creates exemptions, from a Git folder. Reviewers are security, never the requester. CI rejects any file without an expiry, metadata or allowed scope.
5. **Detect bypasses.** Alert on any Activity Log `policyExemptions/write` not made by the pipeline identity. Audit `notScopes` exclusions too: they hide resources completely, so they don't even show as exempt.
6. **Run the lifecycle:**
   - A weekly job warns owners 14 days before an expiry (illustrative).
   - Deleting expired objects is optional, as Learn suggests. Keep the Git history as evidence.
   - A quarterly review ranks the most-exempted policies. A policy exempted 300 times is usually the wrong policy, or one missing a paved road ([Q931](#sa-m19/h-q931-root-management-group-deny-breaks-deployments)).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Mandatory expiry | Waivers return for review | Renewal work; with a short term, owners rubber-stamp renewals |
| Exemptions only through the pipeline | Segregation of duties and an audit trail | A slower path in an incident; keep a break-glass route |
| Honest score shown | Leadership sees the real risk | The headline number drops, perhaps sharply |
| Narrow scopes | Small blast radius | More exemption objects to manage |

#### Follow-up question and quick answer

> **Follow-up:** A team says its mitigated exemption is fine because a firewall blocks public access. How do you keep that true?
>
> **Quick answer:** Record the control as a resource ID and rule name in the exemption metadata. A scheduled check confirms the rule still exists and still applies, and alerts if it changes. If the check fails, the exemption becomes a waiver with a short expiry.

> 🔗 **Go deeper:** [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) · [Compliance states and how long they take](#az-governance-policy/h-compliance-states-and-how-long-they-take)

### Q933. PCI change evidence chain from Git to Azure

> **Scenario.** A card-payments start-up's QSA asks for evidence that every change to the cardholder-data environment over 12 months was reviewed, tested and authorised, and that nobody changed it outside the pipeline. What does your evidence chain look like across Git, pipelines, the Activity Log, Azure Policy and deployment stacks?

#### Architectural answer

**1. Root cause / core challenge**

The QSA asks two different things:

1. **A positive chain.** Each change meets PCI DSS 6.5.1: a reason, a security impact, documented approval, testing, and a way back to a secure state.
2. **A negative proof.** Nothing changed any other way.

The first needs **join keys** between systems. The second needs **completeness**: every control-plane write in the CDE, compared against the identities allowed to make it. Most teams fail on the second, for four reasons:

- **Short default retention.** Activity Log: 90 days. Azure DevOps auditing: 90 days, off by default, still marked public preview. Resource Graph changes: 14 days. PCI 10.5.1 needs 12 months, the latest three immediately available, so export from day one.
- **A management-group diagnostic setting is not enough.** Learn notes that subscription events without the `hierarchy` property don't reach it. Keep a setting on each CDE subscription.
- **Gaps in what the Activity Log covers.** It isn't an authentication log, and it doesn't show data-plane changes such as Key Vault secrets or SQL schema. Those need resource logs.
- **Standing write access** turns "nobody changed it" into a hope.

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
   - A protected `main`, and a PR template asking for the work item, security impact and back-out plan.
   - A reviewer who isn't the author, with CODEOWNERS for CDE paths.
   - The merge commit SHA becomes the change ID.
2. **Pipeline (testing and authorisation):**
   - One workload-identity-federation service connection per CDE environment.
   - Approvals and checks on the environment.
   - Stored artefacts per run: unit and policy tests, the what-if or plan output, and the approver's identity and time.
   - The deployment or stack name carries the run ID and SHA, so the ARM record points back to the run.
3. **Deployment stacks (prevention):** Deploy the CDE as stacks with `denyWriteAndDelete` and `applyToChildScopes` where it fits. Excluded principals are capped at **five**, so exclude two groups: the pipeline identities and a PIM-activated break-glass group. Learn warns that deny settings cover only control-plane operations on resources the stack creates explicitly.
4. **Azure Policy (state):** Enforce CDE baselines with deny and `deployIfNotExists`. Keep compliance snapshots, and show Defender for Cloud's PCI DSS regulatory view (check which version your tenant offers).
5. **Retention:**
   - Activity Log diagnostic settings on every CDE subscription send to Log Analytics, kept for at least 12 months; ingestion is free, and you pay retention only beyond 90 days.
   - A copy goes to storage with a time-based immutability policy.
   - Turn on Azure DevOps auditing and stream it. Key Vault and SQL audit logs go to the same workspace.
6. **The negative proof:** A daily query (10.4.1 asks for daily review of security logs) lists CDE writes by anyone except the pipeline identities. Every row must match a break-glass ticket and a follow-up PR within days, or it is an incident.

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
   - A random sample of changes, each traced from work item to Activity Log correlation ID.
   - The exceptions register, with every row closed.
   - Proof that retention and audit streaming ran without gaps, since PCI 10.7 expects failures of logging controls to be detected.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Stacks with deny settings | Prevention, not just detection | Five-principal cap; breaks console-driven fixes |
| 12-month Log Analytics retention | Fast queries for the QSA | Retention charges beyond 90 days |
| An immutable storage copy | Tamper evidence | A second store to run and monitor |
| Break-glass with reconciliation | Incidents stay fixable | Discipline needed to close every row |

#### Follow-up question and quick answer

> **Follow-up:** How do you show that the pipeline itself wasn't changed to skip the tests?
>
> **Quick answer:** Pipeline YAML lives in the same protected repository, so its changes go through the same reviewed PRs. Add a required-template check on the CDE environment so only runs that extend the approved template can deploy. The template version recorded on each run is your evidence.

> 🔗 **Go deeper:** [Approvals and the pipeline shape](#az-iac/h-approvals-and-the-pipeline-shape) · [Deployment stacks: lifecycle plus deny settings](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings) · [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide)

### Q934. EU residency claim beyond allowed locations

> **Scenario.** An EU public-sector client must prove its data stays in the EU. The allowed-locations policy passes, but the auditor asks about Front Door, Entra ID, Defender for Cloud, Log Analytics, backups and support diagnostics. How do you scope the residency claim honestly, and what evidence will a regulator accept?

#### Architectural answer

**1. Root cause / core challenge**

**Allowed locations** checks only the `location` property, and the built-in definition skips resource groups, B2C directories and `global` resources. It says nothing about non-regional services, the Entra tenant (not an ARM resource) or data Microsoft processes to run the service.

Residency is a property of **data flows**, not resource locations. Microsoft's commitment is the **EU Data Boundary (EUDB)**, which covers EU **and EFTA** countries. Datacentres in Norway and Switzerland count. If the regulator means the EU only, pick regions accordingly.

Here is what the EUDB pages say about each item the auditor raised:

| Item | Position in the docs |
|---|---|
| Front Door and CDN | **Excluded**: global edge caching and anycast routing mean "not all traffic will stay" inside |
| Entra ID | In scope if the tenant was created with an EU location, with residual transfers (sign-in logs for incident investigation, fraud IPs published globally) |
| Defender for Cloud | Excluded, with limited US transfers; EU resource data rests in the EU if the tenant is provisioned there |
| Log Analytics | Regional: data stays in the workspace's geography. Application Change Analysis is stored globally for now. |
| Backups | In the vault's region; geo-redundant vaults replicate to the paired region, so check the pair |
| Support diagnostics | Professional Services Data is stored in the EUDB only if ARM's data boundary is set to EU. Case titles and escalated cases may still be stored outside it, and engineers may access data remotely. |

Every service also carries transfers for security operations, network transit and limited directory data, and previews and free trials aren't in the EUDB at all.

**2. Production architectural fix**

1. **Inventory flows, not resources.** For each service, record the data category, where it is stored and processed, which EUDB exception applies and the legal basis for any transfer. This becomes the DPIA annex.
2. **Change the design where a flow is excluded:**
   - Replace Front Door with a regional Application Gateway WAF and DDoS Network Protection in EU regions. Or keep Front Door only for public, non-personal content, with caching off for personal data.
   - Use ZRS or LRS backup vaults, or GRS only where the pair is inside the boundary.
   - Put Sentinel and Log Analytics in EU workspaces.
   - Block preview services in personal-data subscriptions.
3. **Use the tenant-level data boundary if you can start fresh.** An ARM data boundary of `EU` stores Professional Services Data in the EUDB and limits deployments to EUDB regions. It can only be set on a **new, empty** tenant, it can never be removed, and subscriptions can't move in or out. For a programme still in build, a new tenant is worth it.
4. **Govern support access.** Turn on Customer Lockbox, so Microsoft engineers need your approval before they access customer data. Keep personal data out of case titles and attachments.
5. **Policy as a second line:** allowed locations for resources and resource groups, a deny on types with no EU option (such as `Microsoft.Cdn/profiles`) in personal-data subscriptions, and a nightly export of every `global` resource.

```shell
# shape only - check the current docs
az data-boundary show-tenant --default default
az graph query -q "resources | where location =~ 'global' | summarize count() by type"
```

**What a regulator accepts:** a scoped statement, not "everything stays in the EU". For example: customer data at rest and in processing for these in-scope services stays in these EU regions, under Microsoft's EUDB commitment, with these named exceptions and compensating controls. Back it with the contracts (Product Terms and the DPA), a dated snapshot of the EUDB pages (they change), configuration exports and Lockbox logs, and review it whenever Microsoft updates its transfer lists.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Regional edge instead of Front Door | Data stays in the boundary | Worse global latency; you build your own multi-region failover |
| A new tenant with an EU data boundary | The strongest technical evidence | Migration effort; irreversible |
| LRS or ZRS backups | No cross-border copy | No cross-region restore |
| Scoped claim with named exceptions | Survives audit | Harder conversation with leadership |

#### Follow-up question and quick answer

> **Follow-up:** Microsoft engineers outside the EU may access data remotely. Doesn't that break the claim?
>
> **Quick answer:** Only if the claim hides it. Remote access counts as a transfer even though the data stays put, and the EUDB pages document it, with secure admin workstations and no persistent storage. Name it in the claim, require Customer Lockbox approval, and include the Lockbox logs in the evidence.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Q180. Routing EU tenants to EU regions only](#sa-m04/h-q180-routing-eu-tenants-to-eu-regions-only)

## Supply chain, pipeline secrets and GitOps (Q935–Q942)

### Q935. Shared build agents with Contributor everywhere

> **Scenario.** A platform team runs one pool of self-hosted build agents whose VM managed identity is Contributor on every subscription. A compromised package in one team's build script uses the agent's token to create crypto-mining VMs in another team's subscription. How do you isolate agents per trust zone, scope their identities and detect token misuse?

#### Architectural answer

**1. Root cause / core challenge**

A VM's managed identity belongs to the **machine**, not to a pipeline. Any process on the agent can ask the local identity endpoint for a token: the job, its build script, or a dependency's install script. Learn's guidance says it directly: anyone who can run code on a resource has every permission of the identities assigned to it.

So Azure DevOps controls never came into play: approvals, pipeline permissions and checks guard **service connections**, and the package didn't need one.

Three design choices multiplied the damage:

- **One pool for everyone**, so every team's dependencies ran on the same machines.
- **Contributor on every subscription**, so one identity could create anything anywhere.
- **Reused agents.** A persistent agent lets malware survive into the next team's job. Microsoft's own Managed DevOps Pools guidance recommends **Fresh agent every time** "as a defense against supply chain attacks".

It also looked normal: this identity created resources every day.

**How to prove it:** in the victim subscription's Activity Log, find `Microsoft.Compute/virtualMachines/write` with the agent identity as caller, note the caller IP, match the time to that agent's job history, and diff the lockfile.

**2. Production architectural fix**

**Contain:**

1. **Remove the role assignments themselves**, not group memberships. Learn says group claims ride in managed identity tokens that the platform caches for around 24 hours, so membership changes lag by hours. Removing the assignment is honoured much sooner (allow a few minutes to propagate).
2. **Clean up.** Snapshot the mining VMs for forensics, then delete them. Query 90 days of writes by the identity for persistence: role assignments, identities, federated credentials, VM extensions, automation accounts.
3. **Rebuild every agent from a clean image**, rotate anything the identity could read, and block the package version in your Azure Artifacts upstream feed.

**Isolate by trust zone:**

4. **Separate pools.** Use Managed DevOps Pools, one per team or trust zone, split build from deploy:
   - **stateless** agents (the default);
   - limited to named projects, because by default a pool serves every project in the organisation;
   - pipelines authorised one by one, with open access off;
   - pull-request builds on a pool with **no identity** and no route to private networks.
5. **Scope the identities:**
   - Build pools have no managed identity.
   - Deployments use one workload-identity-federation service connection per environment, with approvals ([Q900](#sa-m18/h-q900-build-agents-running-as-a-departed-engineer), [Q896](#sa-m18/h-q896-pull-request-subject-reached-production)).
   - If a deploy pool needs a machine identity, for example to reach private endpoints, give it a user-assigned identity scoped to that team's resource groups, with no `Microsoft.Authorization/*/write`.
6. **Contain the network.** Agent egress goes through Azure Firewall with an allow-list of feeds and Azure DevOps endpoints, which cuts off mining pools and gives agents known egress IPs. Add lockfiles, an internal feed and an age gate on new versions.

**Detect misuse:**

7. **Defender for Cloud:** Defender for Resource Manager flags suspicious management operations and calls from malicious IPs. Defender for Servers can alert on mining behaviour on protected VMs (check your plan).
8. **Policy and budgets as backstops:** allowed VM SKUs and locations in subscriptions that don't run compute, plus budget and quota alerts.
9. **Write your own rules.** Alert when an agent identity writes to a subscription outside its zone, creates VMs or role assignments, or calls ARM from an IP that isn't one of the agents' egress IPs. That last signal suggests a stolen token being used elsewhere.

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
| A pool per trust zone | A compromise stays in one zone | More pools, images and capacity to run |
| Stateless agents | No persistence between jobs | Slower builds with no warm caches |
| WIF connections instead of an agent identity | Scoped, approved, per-pipeline tokens | Every deploy pipeline must migrate |
| Egress allow-list | Blocks mining and exfiltration | Feed changes break builds until the list is updated |

#### Follow-up question and quick answer

> **Follow-up:** A WIF service connection still gives the build script a token during the deploy job. What stops the same attack?
>
> **Quick answer:** The token is limited to that environment's scope and is issued only after the environment's approval and checks. Run deploy jobs from a reviewed template that doesn't run package installs: build artefacts in an identity-less job and deploy them in a separate job.

> 🔗 **Go deeper:** [Build isolation: the control that would have made Monday boring](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring) · [Dependencies: lockfiles, pinning, install scripts and age gates](#sec-devsecops/h-dependencies-lockfiles-pinning-install-scripts-and-age-gates) · [The first hour of a supply-chain incident](#sec-devsecops/h-the-first-hour-of-a-supply-chain-incident)

### Q936. Base64 connection string in 18 months of logs

> **Scenario.** An insurer finds a production SQL connection string in 18 months of Azure DevOps build logs, because a script printed a base64-encoded variable-group value that masking never recognised. How do you contain the exposure, decide whether to purge or retain logs for audit, and redesign so pipelines never handle long-lived secrets?

#### Architectural answer

**1. Root cause / core challenge**

Masking is string replacement, not understanding. The agent replaces the exact values registered as secrets with `***`. Learn says Azure Pipelines "never" masks substrings, and that a transformed value is masked only if a script registers it with `task.setsecret`, and only "from this point forward". Base64 of the password is a different string, so every run of that script wrote a working credential into a log that anyone with read access to the pipeline could open.

The deeper fault is that a pipeline held a long-lived production password at all. Masking is a best-effort guard: the docs say it "isn't foolproof". You can't build on it.

**How to prove the scope:**

- Pull the logs of every run that links the variable group through the REST API, and search for plaintext, base64 and URL-encoded forms.
- List who could read those pipelines over the 18 months, and assume all of them saw it; check whether your audit stream records log reads at all.
- Query SQL auditing for that login from unexpected client IPs or application names.

**2. Production architectural fix**

**Contain it (hours):**

1. **Kill the credential without an outage.** Create a second login with the same roles, put it in Key Vault, roll the applications on to it, then disable the leaked login. Keep it disabled rather than dropped, so it stays available for forensics.
2. **Treat it as a security incident.** Check whether network rules let an outsider reach the server; the data protection officer decides on notification from that evidence.
3. **Find every copy:** agent work folders, SIEM forwarding, downloaded logs, pasted tickets.

**Purge or retain:**

4. Azure DevOps can't redact a log in place. Deleting a run removes its logs, artefacts, test results and metadata. Runs that are retained indefinitely or held by leases must be released before you can delete them. Deleting first would destroy change evidence that an insurer must keep. Once the login is disabled and a test login fails, the logged string is no longer a credential, though it still reveals the server and the login name. So:
   - export the affected runs, hashed, to an immutable Blob container under legal hold that only security and audit can read;
   - record the decision, with compliance sign-off;
   - then delete the runs from Azure DevOps, so the project's wide audience no longer sees them.

**Redesign so there's nothing to leak:**

5. **Applications use managed identities.** Turn on Microsoft Entra-only authentication, which blocks all SQL-authentication logins. Check its limits first: it doesn't support elastic jobs or SQL Data Sync, for example.
6. **Pipelines use workload identity federation service connections (GA February 2024).** Any connection still on the Azure DevOps issuer must move to the Entra issuer before **1 July 2027**. Migrations get a short-lived Entra token, not a password.
7. **For secrets that must remain,** such as a third-party API key:
   - use a Key Vault-linked variable group;
   - map secrets to environment variables, never put them on the command line;
   - call `task.setsecret` before any script encodes or derives a value;
   - store no secrets made of structured data.
8. **Guardrail:** a scheduled job scans new run logs for known secret forms and for high-entropy strings, and pages security when it finds one.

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
| Dual login, then disable | No outage during rotation | A short window with two valid credentials |
| Export, then delete runs | Evidence kept, exposure removed | Evidence now lives outside Azure DevOps and needs its own access control |
| Entra-only SQL | No password left to leak | Loses some features; every client must support Entra tokens |
| Log scanning | Catches the next encoding trick | False positives to tune |

#### Follow-up question and quick answer

> **Follow-up:** A malicious pipeline author can still print the federated token. Haven't you just moved the problem?
>
> **Quick answer:** Partly. But the token expires quickly, carries only that identity's scope, and leaves Entra sign-in logs you can monitor. Put production deployments behind environment approvals and branch checks, and the window and blast radius are far smaller than an 18-month-old password.

> 🔗 **Go deeper:** [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q937. Typosquatted base image and signed-only AKS

> **Scenario.** A bank's AKS clusters must run only images its own pipeline built, yet a team pulled a typosquatted public base image that phones home. How do you design signing with Notation, provenance attestations, controlled import into Azure Container Registry and admission enforcement, so unsigned or unprovenanced images never run?

#### Architectural answer

**1. Root cause / core challenge**

The rule "only images our pipeline built" was met. The pipeline built this image, from a `FROM` line naming a public repository one character away from the real one.

Signing would not have caught it. A signature proves **who built** an image, not **what went into it**. Three controls were missing:

- **intake:** builds could pull any public image;
- **provenance:** nothing recorded or checked the base image's digest;
- **egress:** the pod could call the internet.

**How to prove it:**

- `git blame` on the Dockerfile.
- The image's layer history, or its SBOM, shows the base digest.
- Azure Firewall or DNS logs show the outbound calls.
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

1. Find every image whose layers include the typosquat's base digest, and scale down the workloads running them.
2. Block the destination at the firewall.
3. Rotate anything those pods could read: mounted secrets, and the identities behind any workload-identity tokens.

**Controlled intake:**

4. A platform-owned intake pipeline brings upstream images into a `base-images` repository. It uses `az acr import` **by digest**, from an allow-list of sources. Import is a server-side copy, so no Docker daemon is needed. It needs the `Container Registry Data Importer and Data Reader` role.
5. Defender scans newly imported images, typically within a few hours. The platform then signs the approved digests.
6. Build agents get **no egress to public registries**, so a typo fails the build instead of shipping. A pipeline lint also rejects any `FROM` that isn't the internal registry.

**Sign and attest:**

7. The release pipeline signs with **Notation**. The key can be a Key Vault certificate (HSM-backed if policy demands it) or **Artifact Signing**, the renamed Trusted Signing. Artifact Signing manages the certificate lifecycle and issues short-lived certificates, so verifiers need timestamping configured.
8. Attach the SBOM and a provenance statement (source commit, pipeline run, base digest) as OCI referrers with ORAS, and sign them too. Shape only: Azure Pipelines has no native SLSA provenance, so you generate the statement yourself. GitHub's artifact attestations went GA in June 2024; they give SLSA Build Level 2 provenance and need Enterprise Cloud for private repositories.

**Enforce at admission:**

9. The **AKS Image Integrity** add-on is still preview. Its page, updated May 2026, says it is audit-only, supports only Notation, and should not be used with production registries. For a bank, use the documented open-source path instead:
   - Ratify, at least Helm chart 1.15.0 (Ratify 1.4.0);
   - workload identity for Ratify's access to the registry and Key Vault;
   - a custom Azure Policy definition with effect **Deny**.

   Images outside a trust policy's `registryScopes` fail verification. Trust only the release certificate's `x509.subject`.
10. **Layer the other controls:**
    - the built-in policy "Kubernetes cluster containers should only use allowed images", pinned to your registry;
    - Defender gated deployment for vulnerabilities;
    - FQDN-restricted egress.

    Run everything in audit first, then deny namespace by namespace. Ratify's checks on attestation **content** are evolving; check the current verifier support before relying on them.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Intake by digest | Typos and tag swaps can't reach builds | A platform queue for new base images |
| Key Vault certificate | Full key custody | You own issuance, rotation and expiry |
| Artifact Signing | No certificate lifecycle work | Timestamping, and a dependency on the service |
| Ratify with Deny | Enforced today | You run and upgrade an open-source admission component |

#### Follow-up question and quick answer

> **Follow-up:** The signing certificate is compromised. What happens to the 600 images already running?
>
> **Quick answer:** Remove that certificate from Ratify's trust store and add a new one, then re-sign the known-good digests from the registry's provenance. Running pods keep running, but new pods from the old signatures are denied. That is why the re-sign job must be rehearsed and fast.

> 🔗 **Go deeper:** [Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images) · [5. Azure Container Registry, locked down (Bicep)](#sec-devsecops/h-5-azure-container-registry-locked-down-bicep) · [Q79. FQDN egress control for payment pods](#sa-m02/h-q79-fqdn-egress-control-for-payment-pods)

### Q938. Friday CVE across 900 images without SBOMs

> **Scenario.** A critical CVE in a logging library lands on a Friday, and a retailer cannot say which of its 900 container images include it, because SBOMs were generated but never stored or indexed. How do you build SBOM generation, storage and querying into delivery, and how fast should you answer next time?

#### Architectural answer

**1. Root cause / core challenge**

An SBOM is only useful if three joins work:

- **component to image digest:** which images contain the library;
- **digest to running workload:** where those images run;
- **workload to exposure:** which of those are internet-facing.

The retailer made the documents and then lost them. They sat in build workspaces, or as pipeline artefacts. Azure DevOps deletes pipeline artefacts with the run when retention expires, so many are gone. Even the survivors are keyed by build number, not by image digest, so nothing answers "where does this library run?".

The scanner doesn't cover the gap either:

- Defender's daily registry rescan covers only images pushed or pulled in the last 30 days, or currently running in a monitored cluster.
- A new CVE shows up only once it reaches the scanner's feed.
- Libraries shaded inside archives can hide from manifest-based SBOMs.

**How to prove it:** time the question. Take a known component and see how long it takes to answer "which digests, in which namespaces, internet-facing or not". If the answer is "days", the joins don't exist.

**2. Production architectural fix**

**Friday (hours):**

1. **Use what exists first.** Query Defender for Cloud's container findings for the CVE (Cloud Security Explorer or Azure Resource Graph). Rank them by the attack path for internet-exposed pods running vulnerable images.
2. **In parallel, brute-force the rest.** List the digests running in each cluster and the latest digest of each ACR repository, then generate SBOMs for them in a fan-out job. 900 images is a few hours of compute, not a weekend.
3. **Protect the exposed services first** with the vendor's documented mitigation, egress restrictions and WAF rules for the attack class. Then rebuild on the fixed version.

**Durable design:**

4. **Generate at build time, from the built image** as well as the lockfiles, so shaded and OS components appear. Use SPDX or CycloneDX: Microsoft's `sbom-tool` emits SPDX 2.2 or 3.0.
5. **Store it with the image.** `oras attach` it as an OCI referrer of the digest, and sign it with Notation. ACR supports the OCI Referrers API except on CMK-encrypted registries, where ORAS falls back to the referrers tag schema. `oras copy -r` promotes the image and its SBOM together.
6. **Index it.** An ACR image-push event triggers a function that pulls the SBOM and writes one row per component (`ImageDigest`, `Repo`, `Purl`, `Version`) to Azure Data Explorer or a Log Analytics custom table.
7. **Join it to runtime.** A deployment inventory records which digest runs where, from the GitOps repository and the clusters. Then the Friday question becomes one query:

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
   - the release fails if the SBOM referrer is missing or unsigned;
   - retire images that are neither running nor promotable, so the haystack shrinks;
   - publish VEX statements for components that are present but not exploitable.

**How fast next time:** set service levels and drill them quarterly. Illustrative targets:

| Question | Target |
|---|---|
| Which digests contain it? | 15 minutes |
| Where do they run, and which are internet-facing? | 1 hour |
| Exposed tier rebuilt and redeployed | 24–72 hours, by tier |

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| SBOM from the image as well as lockfiles | Catches OS and shaded components | Slower builds, larger documents |
| Referrers in ACR | SBOM travels with the digest | No native query, so you still need the index |
| Own index plus Defender | Covers images outside the scan window | One more pipeline to run and keep complete |
| Strict SBOM gate | Inventory is always complete | Releases block when the SBOM tooling breaks |

#### Follow-up question and quick answer

> **Follow-up:** The library is vendored inside a fat JAR, so your lockfile SBOM says it isn't there. How do you trust the answer?
>
> **Quick answer:** Generate a second SBOM from the image with a scanner that opens archives, and alert when the build and image SBOMs disagree. Cross-check against Defender's language-package findings for running Linux images. Any mismatch marks the image "unknown", and unknown counts as affected until proven otherwise.

> 🔗 **Go deeper:** [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label) · [The first hour of a supply-chain incident](#sec-devsecops/h-the-first-hour-of-a-supply-chain-incident)

### Q939. Zero-criticals gate freezes releases for three weeks

> **Scenario.** Defender for Cloud shows a SaaS platform 14,000 recommendations and 2,300 container vulnerability findings, and security mandates zero criticals before any release, freezing deployments for three weeks. How do you triage by exploitability, exposure and attack path, set a gate teams can meet, and get releases moving again?

#### Architectural answer

**1. Root cause / core challenge**

The gate measures **stock**, not **flow**. "Zero criticals" counts every critical CVSS finding anywhere: images that are no longer running, OS packages with no fix yet, components the code never loads. Teams can't drive that to zero by any change they control. So the gate blocks everything, **including the releases that would ship the fixes**. A freeze adds risk.

Severity also isn't risk. Defender CSPM computes a separate **risk level** from:

- internet exposure;
- data sensitivity;
- lateral movement;
- the attack paths a finding sits on.

The 14,000 recommendations are mostly posture items, and one base-image or policy change usually clears hundreds of them.

**How to prove it:** export the 2,300 findings through Azure Resource Graph and cut them by:

- running versus registry-only;
- fix available or not;
- listed in CISA's Known Exploited Vulnerabilities catalogue;
- on an internet-exposed workload or attack path;
- the base image they come from.

The set that is exploitable, exposed and fixable is typically a small fraction (illustrative). Show that number to security.

**2. Production architectural fix**

**This week, unfreeze:**

1. **Replace the absolute gate with a ratchet.** A release passes if it introduces **no new** critical or high findings that have a fix, compared with the digest it replaces. A release that reduces findings always passes. Break-glass needs the CISO's sign-off and is logged.

**Triage the backlog in tiers:**

| Tier | Definition | Response |
|---|---|---|
| 0 | Known exploited, or on an internet-exposed attack path such as "Internet exposed Kubernetes pod is running a container with high severity vulnerabilities" | Fix in days; blocks release now |
| 1 | Critical or high with a fix, in running images | Due in 14–30 days |
| 2 | No fix available | Compensating control plus a time-bound exemption |
| 3 | Registry-only and not running | Delete the image; Defender usually drops findings for a deleted image within an hour |

2. **Fix at the root.** Rebuild on a current minimal base, such as chiseled or distroless images, and refresh it weekly. One base update closes findings across many services.

**Enforce what teams can meet:**

3. **Defender for Containers gated deployment (GA, AKS 1.31 or later).**
   - Start in **Audit**, then switch production namespaces to **Deny**.
   - Use time-bound allowed vulnerabilities per CVE as the exemption mechanism.
   - Decide deliberately on "block all deployments with missing artifacts", or unscanned images slip through.
   - Deny adds about one to two seconds to admission.
   - Keep the rule definitions as code beside the pipeline's own diff check.
4. **Governance rules (Defender CSPM).**
   - Assign owners from a resource tag, with due dates of 7, 14, 30 or 90 days by risk level.
   - Weekly emails go to owners, and overdue items go to their managers.
   - The governance report becomes the security review.
5. **Change the metrics.** Track:
   - open tier-0 count;
   - median time to remediate per tier;
   - the share of running images on a base under 30 days old.

   Drop the raw total from dashboards.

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
| Ratchet instead of zero | Releases flow, and fixes ship | Old debt needs a separate deadline |
| Risk-based tiers | Effort goes where attackers would go | Depends on Defender CSPM and accurate exposure data |
| Deny at admission | Can't be bypassed by skipping the pipeline | Admission latency, and a scanner outage can block deploys |
| Exemptions with expiry | Honest about unfixable items | Someone must review them before they lapse |

#### Follow-up question and quick answer

> **Follow-up:** Security says the ratchet lets teams carry known criticals forever. How do you answer that?
>
> **Quick answer:** The ratchet stops growth, and governance due dates force burn-down. Tier 0 blocks immediately whatever the ratchet says, and overdue tier-1 items escalate to the service owner's manager, then to a release block for that service only. Exemptions expire automatically.

> 🔗 **Go deeper:** [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud) · [Template 1: Secure SDLC gate policy](#sec-devsecops/h-template-1-secure-sdlc-gate-policy)

### Q940. Flux prune deletes claims during a repo restructure

> **Scenario.** A refactor moves an insurer's GitOps manifests into a new folder structure. Flux, with pruning on, deletes the claims namespace's deployments and services before a new Kustomization recreates them, causing 14 minutes of downtime. Why did that happen, and how do you restructure a GitOps repository safely?

#### Architectural answer

**1. Root cause / core challenge**

Flux prunes **per Kustomization**, from its inventory. After each apply, kustomize-controller records the objects it applied in `.status.inventory`. On the next run, anything in the old inventory but missing from the new build is garbage-collected when `prune: true`. Deleting a Kustomization does the same through its finalizer under the default `deletionPolicy: MirrorPrune`.

The refactor moved the claims manifests **between** Kustomizations in one commit:

- The old `apps` Kustomization rebuilt its path, found no claims objects, and deleted them.
- The new `claims` Kustomization was defined in a file that a parent Kustomization applies, so it was created only later.
- Then it applied, pulled images and passed readiness: the 14-minute gap.

A detail in the controller source matters here. Garbage collection includes only objects that still carry **its own** ownership labels, and it skips objects labelled `kustomize.toolkit.fluxcd.io/prune: disabled`. So if the new Kustomization had applied first and relabelled the objects, the old one would have left them alone. **Order is the bug.**

**How to prove it:**

- kustomize-controller events and logs show garbage-collection deletions attributed to `apps`.
- `claims` shows `Ready` 14 minutes later.
- The commit diff shows the path move and the new Kustomization in one change.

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

1. **Recover:** revert the commit, or force-reconcile `claims`. Check that no PersistentVolumeClaims or Secrets were pruned. A pruned claim comes back **empty**.
2. **Know the safe case.** Moving folders **within the same Kustomization**, by changing its `path` in the same commit, leaves the inventory unchanged, so nothing is pruned. Danger arises only when objects change owner.
3. **When ownership changes, make before break, in separate pull requests:**
   - **PR 1:** set the old Kustomization to `suspend: true` and `deletionPolicy: Orphan`. The controller source skips deletion when a Kustomization is suspended.
   - **PR 2:** add the new Kustomization. Wait for `Ready`, and check that the objects' labels name the new owner.
   - **PR 3:** remove the old manifests and the old Kustomization. Nothing is deleted.
4. **On the AKS Flux extension,** Kustomizations are defined through `fluxConfigurations`, and Learn says the Azure implementation doesn't support every Flux parameter. Check whether `deletionPolicy` is exposed; if not, suspend the configuration while you move.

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
   - **Prune preview in CI:** run `flux diff kustomization` per changed Kustomization against a staging cluster. Fail the pull request if it would delete objects in a protected namespace, and require platform approval.
   - **Protect state:** annotate Namespaces, PVCs and CRDs with `prune: disabled`, in their own infra Kustomization.
   - **Stable names:** one Kustomization per tenant and environment. Repository refactors go to staging first, and never in the same commit as application changes.
   - **Optional:** an admission policy that denies DELETE on workloads labelled business-critical unless a change annotation is present. Recent Azure Policy extension releases let constraint templates opt in to DELETE operations; check support on your AKS add-on version first.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Keep prune on | No orphaned drift | Moves need choreography |
| Make before break | Zero downtime | Three pull requests and a temporary freeze on the moved objects |
| `prune: disabled` on state | Data survives mistakes | Deleted manifests leave orphans to clean up by hand |
| CI prune preview | Deletions are visible in review | Needs cluster read access from CI |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn pruning off for the whole repository?
>
> **Quick answer:** Then deleting a manifest no longer deletes anything, so retired services keep running, and Git stops describing the cluster. Keep pruning on, protect stateful and namespace objects, and make every ownership change make-before-break, with a prune preview in review.

> 🔗 **Go deeper:** [The reconciliation loop](#k8s-gitops/h-the-reconciliation-loop) · [Repository structure: apps, infra and environments](#k8s-gitops/h-repository-structure-apps-infra-and-environments) · [8. Break-glass and rollback commands](#k8s-gitops/h-8-break-glass-and-rollback-commands)

### Q941. Argo CD self-heal fights the HPA

> **Scenario.** A streaming company's Argo CD application has self-heal enabled, and at peak its replica count snaps from 40 back to 3 every few minutes as Argo CD and the HPA fight, causing buffering spikes. What is the root cause, and how do you decide which fields Git owns and which the cluster owns?

#### Architectural answer

**1. Root cause / core challenge**

Two controllers write the same field. The Deployment manifest in Git still says `spec.replicas: 3`. The HPA writes 40 through the scale subresource. Argo CD compares live against Git, sees 40 versus 3, and marks the app OutOfSync. With `selfHeal: true` it re-syncs live drift on its own after the self-heal timeout, which is `--self-heal-timeout-seconds` on the application controller, 5 seconds by default. The sync writes 3. The Deployment controller then terminates 37 pods at once.

The HPA's scale-down stabilisation window can't soften this, because it only governs the HPA's own decisions. Then the HPA scales back up, pods need time to start and pass readiness, and viewers buffer in the gap. The cycle repeats every time the HPA moves.

The Kubernetes HPA docs predict exactly this. If `spec.replicas` stays in the manifest, every apply scales the workload back to that value, "resulting in thrashing or flapping behavior".

**How to prove it:**

- The app's sync history shows automated syncs with no new commit.
- The Deployment's `metadata.managedFields` shows `replicas` changing hands between the Argo CD manager and `kube-controller-manager`.
- `kubectl describe hpa` shows repeated scale-ups straight after each sync.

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

1. **Stop the fight now.** Add `ignoreDifferences` for `/spec/replicas` on that Deployment, plus the sync option `RespectIgnoreDifferences=true`. Without the option, Argo CD uses the rule only for the diff, and the next sync for any reason, such as a new image tag, still applies 3. With it, Argo CD pre-patches the desired state with the live value. It works only on resources that already exist.
2. **Remove `replicas` from Git, carefully.** The HPA docs warn that removing the field can drop the Deployment to its default of 1, because the last-applied state still claims it. For client-side apply, edit the last-applied configuration first. For server-side apply, follow the Kubernetes guide on transferring field ownership. Rehearse the change in staging under load.
3. **Size the HPA for peaks.** Put `minReplicas` and a scale-up `behavior` policy in Git, so a cold start or a restart never starts from 3 at 20:00.
4. **Write down the ownership rule.** Each field has one writer:

| Git owns | The cluster owns |
|---|---|
| Image, resources, probes, env, PDB | `replicas` under an HPA or KEDA |
| HPA min, max, metrics, behaviour | Sidecars injected by admission webhooks |
| Ingress, NetworkPolicy, RBAC | Webhook `caBundle`, Service `clusterIP`, `status` |

Anything that a controller writes is either left out of Git or ignored with `RespectIgnoreDifferences`. Fields a person might hot-fix are never ignored: self-heal reverting them is the point.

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
   - a CI policy check that fails any Deployment setting `spec.replicas` when an HPA or ScaledObject targets it;
   - an alert on automated syncs with no new revision. A flapping app is a design fault, not noise.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Ignore by JSON pointer per resource | Precise | One more rule per autoscaled workload |
| `managedFieldsManagers: [kube-controller-manager]` | Covers every controller-written field | Too broad: it also hides real drift that controller writes |
| Remove the field from Git | Clean ownership | A one-time handover that can drop pods if done wrong |
| Turn self-heal off | Ends the fight | Loses drift repair for everything else |

#### Follow-up question and quick answer

> **Follow-up:** A VPA in Auto mode is added later. Does the same problem return?
>
> **Quick answer:** Yes, in a different field. VPA rewrites pod requests at admission, so the Pod template in Git and the running pods disagree. Keep VPA in recommendation mode when Git owns requests, and never let VPA and the HPA both act on CPU for the same workload.

> 🔗 **Go deeper:** [Q66. HPA and KEDA fight over one Deployment](#sa-m02/h-q66-hpa-and-keda-fight-over-one-deployment) · [The reconciliation loop](#k8s-gitops/h-the-reconciliation-loop) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula)

### Q942. GitOps engine and hub credentials for 80 clusters

> **Scenario.** A telecom running 80 AKS clusters in three regions must choose between Flux through the AKS extension, an Argo CD hub with ApplicationSets, and Fleet Manager resource placement. Which do you choose, and how do a central hub's credentials to all 80 clusters change your threat model?

#### Architectural answer

**1. Root cause / core challenge**

The real choice is between **push from a hub** and **pull by each cluster**. It also decides where the single most valuable credential lives.

**Status checked against the docs (December 2026):**

- **Flux** (`microsoft.flux`) is the long-standing GA extension. Learn describes it as pure pull: each cluster's controllers fetch from Git, and "no access to clusters is needed by the source repo or by any other cluster". `fluxConfigurations` are ARM resources, so Azure Policy can stamp them across subscriptions. There is no charge for Flux on AKS.
- **The Argo CD extension** is GA for AKS and in preview for Arc-enabled clusters. It supports workload identity.
- **Fleet Manager resource placement** went GA in July 2026, with `ClusterResourcePlacement` and namespace-scoped `ResourcePlacement`:
  - placement types are `PickAll`, `PickFixed` and `PickN`;
  - the default strategy is a rolling update;
  - Fleet's open-source core documents "agent-based pull mode", so the hub doesn't need to reach into members.

An Argo CD hub works the other way. It keeps one cluster Secret per destination, labelled `argocd.argoproj.io/secret-type: cluster`, and pushes. Workload identity removes the stored token, through `argocd-k8s-auth azure` with `AAD_LOGIN_METHOD=workloadidentity`. But the hub's identity still holds admin-level rights on all 80 API servers.

So the hub becomes a single point of compromise. The ways in are:

- the Argo CD UI and API, and its SSO groups;
- repo-server rendering of Helm or plugins;
- any project whose destinations are `*`.

Learn notes that Argo CD admin is effectively cluster admin. On a hub, that means admin on 80 clusters at once.

**2. Production architectural fix**

**My choice:** Flux through the extension on every cluster, plus Fleet Manager for update runs and the platform baseline. There is no Argo CD hub holding push credentials.

1. **Rings in Git, not in a hub.** Lay out `clusters/<region>/<ring>/`, with Kustomize overlays pinned to a release tag or OCI digest. Promotion is a pull request per ring: canary clusters, then one region, then all three.
2. **Assign Flux by Azure Policy.** Use a DeployIfNotExists assignment per management group, so a new cluster gets its baseline `fluxConfiguration` without manual steps. Keep Flux multi-tenancy on (the extension's default) and give each team a namespace-scoped configuration.
3. **Move the trust to Git and the registry.** In a pull model, write access to `main` is the new hub credential. Use:
   - protected branches, CODEOWNERS and required reviews;
   - artifacts signed in the pipeline and verified by Flux before apply. Check which verification options the extension exposes today.
4. **Fleet Manager for what it is good at.** Update runs give staged Kubernetes and node-image upgrades. `ClusterResourcePlacement` with `PickAll` handles cluster-wide baseline objects such as namespaces and RBAC. Lock writes to the hub to the platform pipeline, because whoever writes a placement on the hub writes to every member.
5. **If teams insist on Argo CD's UI:** run the extension **per cluster** or per region, never one global hub. Then:
   - restrict every `AppProject` by source repository, destination namespace and resource kinds;
   - map SSO groups to read-only by default;
   - keep API servers private.

   The upstream argocd-agent project, where workload clusters connect out to the hub, is still in active development. Check its status before you rely on it.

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
| Flux per cluster | Blast radius of one cluster; no inbound access | No single UI; ring ordering lives in Git and pipelines |
| Argo CD hub with ApplicationSets | One UI, generators, fleet-wide view | One credential set for 80 clusters; the hub needs network paths to every API server |
| Fleet placement | Azure-native rollout strategies and overrides | Still needs GitOps to feed the hub; the hub is a write-everywhere control point |

#### Follow-up question and quick answer

> **Follow-up:** Git becomes the hub. What stops one bad merge reaching all 80 clusters within minutes?
>
> **Quick answer:** Ring folders pinned to different tags, so a merge reaches only ring 0, plus health checks that block promotion. Then a second reviewer and signed artifacts, so a compromised maintainer account alone can't publish.

> 🔗 **Go deeper:** [Multi-cluster delivery with Fleet Manager](#k8s-gitops/h-multi-cluster-delivery-with-fleet-manager) · [Removing cluster-admin from CI](#k8s-gitops/h-removing-cluster-admin-from-ci) · [Q897. DR cluster has a new OIDC issuer](#sa-m18/h-q897-dr-cluster-has-a-new-oidc-issuer)

## Progressive delivery and zero-downtime database change (Q943–Q950)

### Q943. Canary blind to a 0.4% card scheme

> **Scenario.** A payments API's automated canary runs at 5% for 30 minutes, passes and promotes, but the new version mishandles one card scheme that is 0.4% of traffic, and refunds fail for six hours. Why did the canary analysis miss it, and how do you design segment-aware canary metrics and bake times?

#### Architectural answer

**1. Root cause / core challenge**

The analysis averaged the failure away. The arithmetic below uses illustrative rates.

- Refunds run at 20 a second, so the canary at 5% sees 1 a second, or **1,800 refunds in 30 minutes**.
- The affected scheme is 0.4% of those: about **7 refunds**.
- Even if all 7 failed, the canary's refund error rate rose by only 0.4 points, below a typical 1% gate.

The same 7 out of 7, measured for that scheme alone, is a 100% failure rate.

Two more gaps widened it:

- **The signal was HTTP, not outcome.** If the API accepts a refund and the acquirer rejects it later through a callback, the canary sees a 202 and a fast latency. The real failure shows up minutes later in another service.
- **Production had no per-scheme alert either.** That is why it took six hours, not 30 minutes.

**How to prove it:** replay the canary window from the metrics store, split by `scheme` and by version. Per scheme, the failure jump is obvious. Pooled, it is not.

**2. Production architectural fix**

1. **Measure outcomes by segment.** Emit `refund_outcome_total{scheme, operation, outcome, version}` when the final result is known, including callbacks. Segments are the dimensions where code branches: scheme, currency, operation and merchant category. Keep the cardinality bounded.
2. **Compare the canary with the baseline per segment.** Use a ratio such as "canary failure rate per scheme, divided by stable's", not an absolute threshold. Fail on the worst segment, not the mean.
3. **Gate on sample size.** A segment with too few events is **inconclusive**, not passed. In Argo Rollouts, a measurement that meets neither condition is Inconclusive, and the rollout pauses for a human.
4. **Derive the bake time, don't pick it.** The time needed is minimum events ÷ (rate × weight × segment share). To see 300 refunds for this scheme at 5%: 300 ÷ (20 × 0.05 × 0.004) = 75,000 seconds, about 21 hours. That's too slow, so:
   - run synthetic refunds with every scheme's test cards against the canary before any real traffic;
   - hold at 25% overnight for payment paths;
   - use header routing to send internal test merchants to the canary.
5. **Keep watching after promotion.** Run background analysis on a per-scheme SLO for 24 hours, with automated rollback while the old ReplicaSet is still warm.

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

- **Longer bakes** catch rare segments but slow every release. Reserve them for money-moving paths.
- **Per-segment gates** raise false alarms on tiny samples. The minimum count and baseline comparison exist to stop that.
- **Synthetic transactions** cover rare paths cheaply, but test cards don't exercise every issuer quirk.
- **Higher canary weights** find faults sooner but expose more customers. A feature flag per scheme can contain a fault better than traffic weight.

#### Follow-up question and quick answer

> **Follow-up:** You have 60 schemes and currencies. Doesn't checking each one multiply false positives?
>
> **Quick answer:** Yes: with 60 tests some will trip by chance. Require a minimum count, compare against the baseline in the same window, and demand a large effect for small segments. A business-owned list of critical segments gets stricter gates.

> 🔗 **Go deeper:** [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions) · [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting)

### Q944. Per-request canary splits viewer sessions

> **Scenario.** A streaming service's canary sends 10% of requests, not 10% of viewers, to v2, so a viewer's session alternates between versions and the player errors whenever v2's resume-position format reaches v1. How do you choose canary assignment by request, user or device, and keep API contracts compatible across both versions?

#### Architectural answer

**1. Root cause / core challenge**

Weighted routing picks a backend **per request**, with no memory of the last one. That applies to Gateway API weights, Istio weights and Container Apps traffic splitting.

A session makes many calls. With 20 calls at 10%, the chance that a viewer never touches v2 is 0.9^20, about 12%. So a "10% canary" exposed roughly **88% of viewers** to both versions. The blast radius was most of the audience, not a tenth of it.

The second fault is the data contract. v2 wrote resume positions in a new format to shared state, and v1 could not read it. Sticky assignment alone would not fix this. On rollback, every v2 viewer goes back to v1 and reads what v2 wrote.

**How to prove it:**

- Group requests by session ID and count the distinct versions per session.
- Match the player's errors to v1 reads of records last written by v2.

**2. Production architectural fix**

1. **Pick the assignment unit by where the state lives:**

| Unit | Use when | Mechanism |
|---|---|---|
| Request | Stateless, idempotent reads; no cross-call state | Plain weights |
| User or profile | Sessions, personalisation, anything written and read back | Hash of user ID into a cohort |
| Device or app build | Client-specific behaviour, signed-out playback | Device ID or app-version header |

For playback, assign by **profile**, falling back to device when signed out.

2. **Assign the cohort once, at the edge.** An auth or edge service computes the cohort from a stable hash and sets a header. The gateway routes on the header, not on a weight. With Argo Rollouts, `setHeaderRoute` does this, but its docs list Istio as the supported router. Container Apps session affinity works only in single revision mode, so it can't pin a canary. In code, App Configuration variant allocation by percentile is stable per user: a given user gets the same percentage calculation, seeded by the feature name by default.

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

3. **Make both versions read both formats (expand-contract):**
   - v2 keeps writing the old `positionSeconds` and **adds** `positionMs` with a `schemaVersion`. It never changes the meaning of an existing field.
   - v1 must be a tolerant reader that ignores unknown fields. If it isn't, ship a v1.1 that is, **before** v2.
   - Drop the old field only after v1 has gone and no rollback window remains.
4. **Test compatibility both ways in CI.** Run consumer-driven contract tests of the v1 client against the v2 API, the v2 client against the v1 API, and v1 reading v2-written records. Release rule: version N reads N-1 data, and N-1 reads N data.
5. **Measure by cohort.** Compute canary health per cohort (playback start failures, rebuffer ratio), not per request.

**3. Key trade-offs**

- **User cohorts** limit the blast radius to real people, but cohorts are lumpy. One heavy user can skew a small canary.
- **Header routing** needs a component that sets the header, and it needs mesh or gateway support.
- **Dual-format writes** cost storage and code for a release or two.
- **Request-level canaries** stay right for stateless reads: they reach statistical confidence fastest.

#### Follow-up question and quick answer

> **Follow-up:** The TV app caches API responses for 24 hours. Does user assignment still keep versions apart?
>
> **Quick answer:** No: cached v2 payloads outlive the cohort and the rollback. Put the version in cache keys, or send only backward-compatible payloads, and keep the compatibility window longer than the longest client cache.

> 🔗 **Go deeper:** [A/B testing is not a canary](#services-deployments/h-a-b-testing-is-not-a-canary) · [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)

### Q945. Blue-green leaves blue consumers running

> **Scenario.** During an airline's blue-green switch, green takes all HTTP traffic, but blue's background workers keep consuming the same Service Bus queue with old handling code, and 3,000 bookings are processed by both versions. What does blue-green have to mean for consumers and scheduled jobs, not just web traffic?

#### Architectural answer

**1. Root cause / core challenge**

The switch moved the **front door**, but a queue has no front door. Every active receiver competes for messages, whatever colour it is, so both colours kept working the same backlog.

The usual tools don't switch receivers:

- Container Apps traffic weights, slot swaps and HTTPRoute weights only govern HTTP. An active Container Apps revision at 0% still runs its replicas and their queue scale rule.
- In Functions slots, non-HTTP triggers run in every slot unless disabled. Learn says it is common to disable timer functions in slots "to prevent simultaneous executions".

Service Bus gives each message to one receiver under peek-lock. So "processed by both" means a booking touched both versions in one of these ways:

- **Redelivery.** Blue was scaled down without a drain, so its locks expired or were abandoned after side effects such as a seat hold or a ticket issue. Green then got the message again: the `DeliveryCount` is above 1.
- **Split workflows.** One booking's messages went to different versions with different rules.
- **Duplicated jobs.** A scheduled "stuck booking" sweeper ran in both colours, and blue's sweeper did not understand a status value that green introduced.

Duplicate detection doesn't help. It drops repeat **sends** with the same `MessageId` within a window. It does nothing about repeat processing.

**How to prove it:** in Application Insights, group by booking ID and show the distinct `application_Version` values and the `DeliveryCount` on each processing span.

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

1. **Make "active colour" a single switch.** Store it in App Configuration. Consumers and schedulers check it, not just the HTTP route.
2. **Cut consumers over in order.** Stop blue, then start green. `ServiceBusProcessor.StopProcessingAsync` stops receiving and waits for in-flight handlers to return. Set the shutdown grace period longer than the longest handler. The pause is seconds of queue growth, not duplicates.
3. **Platform levers per host:**
   - **Functions:** a slot-sticky `AzureWebJobs.<name>.Disabled=true` on the staging slot.
   - **Container Apps:** deactivate the old revision; 0% traffic is not enough.
   - **AKS:** scale blue's workers to zero and pause their KEDA ScaledObject. Set `suspend: true` on blue's CronJobs.
4. **One owner for scheduled jobs.** Use a blob lease or a database lock keyed by job name, so even a mistake can't run the sweeper twice.
5. **Idempotent handlers.** An inbox table keyed by booking ID and step makes a second delivery a no-op. This is the real safety net, because at-least-once delivery will happen anyway.
6. **Compatible messages.** Use expand-contract on the message schema, so a rollback to blue can read whatever green wrote.
7. **Repair the 3,000.** Reconcile them against the inventory and ticketing systems, and compensate any double seat holds or tickets.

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
| Serial cutover of consumers | No overlap | A short backlog while switching |
| Both colours consume, idempotent handlers | No pause | Needs strict message compatibility both ways |
| Separate queues per colour | Hard isolation | Producers must know the colour; in-flight messages get stranded |
| Inbox table | Survives any redelivery | An extra write per message |

#### Follow-up question and quick answer

> **Follow-up:** Green fails 20 minutes after the cutover. How do you roll consumers back?
>
> **Quick answer:** Flip the colour flag: green stops and drains, and blue starts. Blue must read any message green produced, which is why the schema change is expand-only. Messages green dead-lettered are replayed to blue only after triage.

> 🔗 **Go deeper:** [Q260. Duplicate shipments despite duplicate detection](#sa-m06/h-q260-duplicate-shipments-despite-duplicate-detection) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit) · [Strategy 3: Blue-green](#services-deployments/h-strategy-3-blue-green)

### Q946. Tax deadline week release strategy

> **Scenario.** A national tax-filing portal faces its deadline week at 20,000 concurrent filers and must choose between blue-green with full duplicate capacity, a mesh-based canary on AKS, and dark launches behind feature flags. Which do you choose for that week, and what does each cost in capacity, rollback speed and data risk?

#### Architectural answer

**1. Root cause / core challenge**

The three techniques answer different questions, so "which one" is really "what are we allowed to change this week". Deadline week is the point where a bad release costs the most and a new feature is worth the least.

- **Blue-green** swaps the whole stack. Rollback is one routing change, but you pay for a second full copy of compute. The database is shared, so the schema must suit both colours, and in-flight multi-step filings, background consumers and caches all cross the switch.
- **Mesh canary** sends a slice of traffic to v2 through weighted routes. On AKS that is the Istio-based service mesh add-on plus a controller such as Argo Rollouts, which shifts weights on an Istio `VirtualService`. Extra capacity is small and rollback is a weight change. But canary filers make **real submissions**, and a per-request split breaks a filing that spans several pages unless routing is sticky per filer.
- **Dark launch behind flags** ships the code switched off. It costs no extra capacity, and rollback is a flag change, not a deploy. In the App Configuration .NET provider, feature flags refresh on a default 30-second interval, which you can change. The risk moves into the code itself: both paths run in one binary, and "hidden" code can still write data.

**How to decide with evidence:** last year's deadline traffic curve, the change failure rate and time to restore for each mechanism in a rehearsal, and whether the mesh is already proven in production. A mesh installed *for* deadline week is a new failure domain, not a safety net.

**2. Production architectural fix**

My choice for the week: **feature freeze, flags as the main lever, and a canary only for urgent fixes.** Blue-green belongs to the release that ships the week's code, a fortnight earlier.

1. **Two weeks before.** Ship the final release by blue-green or a canary while traffic is normal. All schema changes stay expand-only, so the previous version still runs against them. Every risky path sits behind a flag that defaults to off, with a named owner and a kill switch.
2. **Pre-scale.** Illustrative arithmetic: at 200 concurrent filers per pod, 20,000 filers need 100 pods. Spread them over three zones and keep N+1 zone headroom: 150 pods. Blue-green would add 150 more, plus doubled database connection pools from the idle colour.
3. **During the week, flags only.** Use the targeting filter: staff and synthetic filers first, then a percentage of filers. Every flag is evaluated per filer ID, never per request, so one filing never flips paths mid-journey.
4. **Urgent fixes.** If the mesh already runs in production, use a canary of 1–5% that is sticky by filer, through a header or cookie match. Analysis runs on errors **and** on business signals such as submissions accepted per minute. Abort sets the weight to 0. With no mesh, do a rolling update with surge capacity and readiness gates.
5. **Data guardrails.** Canary and dark code never change the submission contract with the revenue back end. Shadow traffic, if any, uses a sink that cannot submit.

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

*Shape only: check the current feature flag schema.*

**3. Key trade-offs**

| Option | Extra capacity | Rollback speed | Data risk |
|---|---|---|---|
| Blue-green | About 100% more compute, plus connections | Seconds, by routing | Shared schema and in-flight sessions across the switch |
| Mesh canary | Small, for example 5% | Seconds, by weight | Real filings on v2; sidecar overhead and a new failure domain |
| Flags | None | One refresh interval | Both paths in production; flag debt |

Choose blue-green for platform-level changes, such as a node image or the ingress, and only outside peak.

#### Follow-up question and quick answer

> **Follow-up:** What if App Configuration is slow or unreachable at peak? Do 20,000 filers hammer it for flags?
>
> **Quick answer:** No. Flags are cached in-process and refreshed once per interval per instance, so the load scales with pods, not filers. Learn says that if a refresh fails, the app keeps using its cached configuration. Add a replica in a second region and make every kill switch fail safe.

> 🔗 **Go deeper:** [Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code) · [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) · [Q96. Canary revisions for exam submissions](#sa-m02/h-q96-canary-revisions-for-exam-submissions)

### Q947. Contract step in the same release breaks rollback

> **Scenario.** A retailer renames a column using expand-contract but runs the contract step in the same release. When the new version fails its canary, rollback to the old version crashes on the missing column and the site is down for 50 minutes. How should the phases be split across releases, and what keeps each one reversible?

#### Architectural answer

**1. Root cause / core challenge**

Expand-contract works only because each phase ships in its **own** release, and each release leaves a schema that the previous app version can still run on. Here one migration added `PostalCode`, copied `Postcode` into it and dropped `Postcode`, all before the canary started. The pipeline's rollback redeployed only the old app artefact. Schema changes are forward-only, so the old code met a table with no `Postcode`, and every query failed with "Invalid column name" (error 207).

The deeper flaw is a missing invariant: **the rollback target must run against the current schema and the current data.** Nothing checked it. The 50 minutes were spent re-adding the column and copying data back under pressure.

**How to prove it:** the migration history table shows the drop in the same deployment as the app change. The failure rate climbs at the moment the rollback finishes. Error 207 names `Postcode`.

**2. Production architectural fix**

**In the incident:** decide quickly between rolling forward (fix the canary bug) and restoring the column. To restore, add `Postcode` back as nullable, which is a metadata-only change, then copy it from `PostalCode` in keyset batches. Never restore the database to an earlier point while it is taking live orders.

**Then split the phases across releases:**

| Release | Schema | App writes | App reads | Safe rollback to |
|---|---|---|---|---|
| R1 expand | Add `PostalCode`, add a sync trigger, backfill | `Postcode` | `Postcode` | R0 |
| R2 | none | Both | `PostalCode`, behind a flag | R1 |
| R3 | none | `PostalCode`; the trigger keeps `Postcode` filled | `PostalCode` | R2 with its flag on |
| R4 contract | Drop the trigger and `Postcode` | `PostalCode` | `PostalCode` | R3 |

R4 runs only when no release that could be deployed still reads `Postcode`, and after a soak that includes a trading peak.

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

The trigger catches writers from the old version, from batch jobs and from ad hoc scripts. `RECURSIVE_TRIGGERS` is off by default, so its own update does not fire it again.

**Guardrails that keep each step reversible:**

1. **Migrations run as their own pipeline stage**, before the app, never at app start-up. Contract migrations go through a separate pipeline that needs an approval naming the release that last read the column.
2. **A migration linter in CI.** It blocks `DROP COLUMN`, `sp_rename`, narrowing `ALTER COLUMN` and `NOT NULL` without a default, unless the script is tagged as a contract step and the column is absent from the last two released artefacts. Hand-check ORM output too: a scaffolded rename can become `sp_rename`, or a drop and an add.
3. **An N-1 compatibility test.** Apply release N's schema in staging, then run release N-1's integration tests against it. A failure blocks the release.
4. **The rollback runbook says** "roll back the app, never the schema". Any destructive step is the only change in its release.

**3. Key trade-offs**

- **Four releases instead of one.** The rename takes weeks, and two columns plus a trigger add write cost and clutter until R4.
- **Trigger or app dual-writes.** A trigger is complete but hidden. App dual-writes are visible, but they miss scripts and older versions.
- **The N-1 test** adds pipeline time and needs the previous artefact to be kept.
- Skip all of this only for a truly unused column, or when you can take a maintenance window.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the old name alive with a view or a synonym instead of a second column?
>
> **Quick answer:** In SQL Server, synonyms alias objects, not columns. A view that exposes both names can bridge reads, and simple writes, but only if the old code already queries the view. Retrofitting that during an incident is more churn than restoring the column.

> 🔗 **Go deeper:** [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) · [Feature flags and deploy ordering](#db-schema-migrations/h-feature-flags-and-deploy-ordering) · [Q948. Backfill races live updates on 2 billion addresses](#sa-m19/h-q948-backfill-races-live-updates-on-2-billion-addresses)

### Q948. Backfill races live updates on 2 billion addresses

> **Scenario.** A bank moves customer addresses from a 2-billion-row table into a new normalised table with expand-contract. During the backfill, live updates race the batch job and 0.3% of addresses end up stale in the new table. How do you design dual writes, backfill and verification so switching reads is provably safe?

#### Architectural answer

**1. Root cause / core challenge**

0.3% of 2 billion is about **6 million** wrong addresses. A bank cannot switch reads on that.

Stale rows come from a lost update between two writers that each think they are right:

- The **batch job** reads a range, for example under read committed snapshot isolation (on by default in Azure SQL Database), and writes later. Its values can be seconds old by then.
- The **live dual-write** was coded as `UPDATE dbo.CustomerAddress ... WHERE CustomerId = @id`. For a customer the batch had not reached yet, that touched 0 rows and succeeded. The batch then inserted the address it had read *before* the change.

The other common variant: the batch used `MERGE` or upsert and overwrote a fresher live value with its older read.

**How to prove it:** log each batch's key range and its start and end times. For the stale rows, `Customer.ModifiedAt` falls inside the execution window of their own range. Rows outside the windows are clean.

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

1. **Make the live path upsert in the same transaction.** Both tables are in one database, so an `AFTER INSERT, UPDATE` trigger on `dbo.Customer` upserts the new row. It also writes `SourceVersion` = the old row's `rowversion`. The trigger runs inside the user's transaction, so the new table can never lag a committed change, and it catches batch jobs and scripts too. If the tables were in different stores, use an outbox instead.
2. **Make the backfill insert-only.** It never overwrites, and it serialises with the trigger on the key:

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

3. **Throttle.** Illustrative: 10,000 rows per batch is 200,000 batches. Watch log write percentage and replica lag, and back off when they rise.
4. **Verify with an exact invariant, not a sample.** For every customer, `a.SourceVersion = c.RowVer`. `rowversion` changes on every update, so any mismatch is a stale copy. Scan in keyset ranges, repair mismatches from the source, and record a zero count for each range. Then compare values: a cheap aggregate checksum per range first, then a row-level `HASHBYTES` compare only on ranges that differ, because checksums can collide.
5. **Keep it proven until the switch.** Change Tracking on `dbo.Customer` feeds a reconciler that re-checks the invariant for every changed key.
6. **Switch reads in stages.** Shadow reads serve the old table, read both and emit a mismatch metric. Ramp 1%, 10%, 100%. Flip the source of truth only after zero mismatches across a full statement cycle. Then reverse the trigger so the old table stays current for rollback until the contract step.

**3. Key trade-offs**

- **The trigger** adds a keyed upsert to every address write. Address writes are rare next to reads, but measure it in Query Store.
- **`HOLDLOCK` range locks** can block live writers for one batch. Small batches keep that to milliseconds.
- **Full verification** costs a second 2-billion-row scan. It is cheaper than the regulatory cost of wrong addresses.
- **App dual-writes** instead of a trigger are more visible, but they miss jobs and older versions.

#### Follow-up question and quick answer

> **Follow-up:** The invariant passes, but the transform could still be wrong, for example a mis-split address line. How do you catch that?
>
> **Quick answer:** `SourceVersion` proves the copy is current, not correct. Shadow reads compare the rendered address that customers see from both paths. A golden set of tricky addresses runs in CI against the transform.

> 🔗 **Go deeper:** [The backfill race you must design out](#db-schema-migrations/h-the-backfill-race-you-must-design-out) · [Splitting a 2-billion-row table](#db-schema-migrations/h-splitting-a-2-billion-row-table) · [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q949. Expand-contract for Cosmos DB documents and messages

> **Scenario.** A SaaS company's green release writes a new document and event schema to Cosmos DB and Service Bus. When it rolls back, blue cannot deserialise 40,000 documents and messages written by green. How do you apply expand-contract to messages and documents, not only to SQL tables?

#### Architectural answer

**1. Root cause / core challenge**

Schemaless storage moves the schema into every reader. Green did, in one release, what SQL expand-contract would spread over three: it changed shapes in place, for example `total` from a number to `{ amount, currency }`. It also started publishing the new `OrderPlaced` shape. Blue was never built to read either.

Unknown fields are not the problem. System.Text.Json ignores them by default, and so does Newtonsoft (the Cosmos DB v3 SDK's default serializer). The breaks come from:

- **type changes**;
- **renamed or removed fields** that blue requires;
- **new enum values** blue doesn't know.

Two more harms follow:

- **Messages.** Blue's handlers throw and abandon. Service Bus redelivers each message up to the max delivery count (default 10), then dead-letters it with `MaxDeliveryCountExceeded`.
- **Documents.** Blue's replace operations write back its own model, which silently **drops** green's fields.

**How to prove it:**

- In Cosmos DB, count documents with `IS_DEFINED(c.totalMoney)` or with `schemaVersion = 2`.
- In Service Bus, group the dead-letter queue by `DeadLetterReason`.
- In Application Insights, group the exceptions by type.

**2. Production architectural fix**

**Contain:**

1. Make blue dead-letter immediately on a deserialisation error instead of retrying 10 times, and keep the dead-letter queue intact.
2. Ship blue-plus-tolerant-reader: blue's code plus a mapper from the v2 shape to its model. Then resubmit the dead-lettered messages, through a small replayer or Service Bus Explorer.

**Durable rules for documents:**

1. **Version every document** (`schemaVersion`), and change shapes **additively**. A new type gets a new field (`totalMoney`) while `total` keeps being written.
2. **Release the reader first.** N+1 reads v1 and v2 but still writes v1, and it becomes the rollback target. N+2 writes v2, with the v1 fields still filled. Migrate lazily on write, plus a change-feed backfill. N+3 stops writing v1 fields only when no reader needs them: change feed processors, analytics and other services included.
3. **Don't destroy what you don't understand.** Round-trip unknown fields with extension data, or use partial document update (patch) for the fields the code owns. Use ETags for optimistic concurrency.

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

**Durable rules for messages:**

4. **Put the version in the envelope.** Carry `schemaVersion` and the type in application properties, so topic subscription SQL filters can route on them without parsing the body.
5. **Never change a contract in place.** A producer publishes v2 only after every consumer, the rollback target included, reads v2. If one can't, publish both versions during the transition, filtered per subscription.
6. **Contract only after draining.** No v1 messages may remain in queues, dead-letter queues or scheduled messages. The TTL is your upper bound.
7. **Test compatibility in CI.** Feed sample documents and messages from release N into release N-1's deserialisers.

   If you use Avro with Azure Schema Registry, note that rollback needs **forward** compatibility: an old consumer reads new data. Learn defines backward compatibility as new consumers reading old data, and the registry supports schema evolution for Avro only.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Additive fields plus a version | Rollback stays safe | Larger documents and more RU for a while |
| Reader-first releases | Every step is reversible | One more release per change |
| Dual publishing | Old and new consumers both work | Duplicate traffic and filter rules |
| Patch or extension data | No silent field loss | Model and serializer complexity |

#### Follow-up question and quick answer

> **Follow-up:** After the rollback, the change feed keeps delivering green's v2 documents to blue's processors. What now?
>
> **Quick answer:** Change feed processors are readers too. They get the latest version of every changed document, so they need the same tolerant reader and the same N-1 tests. Fix the processor and let it carry on from its lease. Don't rewind the leases unless the side effects are idempotent.

> 🔗 **Go deeper:** [Cosmos DB: schema evolution without ALTER](#db-schema-migrations/h-cosmos-db-schema-evolution-without-alter) · [Q224. Versioning ItemGranted across three event shapes](#sa-m05/h-q224-versioning-itemgranted-across-three-event-shapes)

### Q950. Fleet migration halted at 1,100 of 3,000 tenants

> **Scenario.** A B2B SaaS with 3,000 tenant databases rolls out a schema change through its pipeline. After 1,100 succeed, a lock timeout halts the run, leaving mixed schema versions for two days while the application assumes one. How do you design fleet-wide migrations with version compatibility, waves and resumable runs?

#### Architectural answer

**1. Root cause / core challenge**

The lock timeout was the one part that worked: database 1,101 had a long transaction, and failing fast beats queueing every user behind the DDL's schema-modification lock. Three design gaps turned one busy tenant into a two-day incident:

1. **Fail-fast across the fleet.** The pipeline ran tenants in a loop and stopped on the first error. A per-tenant transient failure was treated as a fleet failure.
2. **No safe resume.** The scripts were not idempotent and there was no per-tenant record. Re-running would have replayed the change on the 1,100 done databases, so the team hand-checked them instead.
3. **The app assumed one version.** The release supported only the new schema, so 1,900 tenants errored for two days. The alternative was just as bad: an old app on the new schema.

**How to prove it:**

- Query the version spread across the fleet, from the migration history table in each database.
- Find error 1222 (lock request time-out) for tenant 1,101 and its head blocker in `sys.dm_exec_requests`.
- Correlate app errors per tenant with that tenant's schema version.

**2. Production architectural fix**

1. **Stop the harm now.** Hotfix the app to read each tenant's schema version from a registry and branch on it. Then resume the remaining 1,900 tenants with retries.
2. **Compatibility contract.** Every fleet migration is expand-only. App release N works on schema S **and** S+1. Code that needs S+1 sits behind a per-tenant flag, which turns on only when the registry says that tenant is on S+1. Contract steps are a later, separate fleet run.
3. **A registry as the single source of truth.** A catalog table holds `(TenantId, Database, Version, State, Attempts, LastError)`, and each database keeps its own history table. The orchestrator, the app and the dashboards all read the registry.
4. **An orchestrator that expects failure.** Azure SQL elastic jobs fit T-SQL-only changes:
   - target groups enumerate servers and pools at run time;
   - steps retry automatically, by default 10 times with exponential backoff;
   - Learn requires scripts to be idempotent;
   - `@max_parallelism` caps concurrent databases per elastic pool;
   - the default JA100 agent tier connects to 100 targets at once, and higher tiers go up to JA800.

   Illustrative: at 30 seconds each, 3,000 databases take about 15 minutes at 100 in parallel, or 25 hours one at a time. For changes that mix code and data, use Durable Functions fan-out over the registry.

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

5. **Waves with gates.** Each gate checks the wave's failure rate, per-tenant app error SLOs and pool log-write pressure.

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

   A single failure is quarantined and retried. Only a failure rate above the threshold (illustrative: 1% of a wave) halts the fleet.
6. **Be polite with locks.** Use a short `LOCK_TIMEOUT`, then retry with jitter. Use `WAIT_AT_LOW_PRIORITY` with `ABORT_AFTER_WAIT = SELF` for online index rebuilds and partition switches. Use resumable online index builds, and schedule each tenant in its own off-peak hours.
7. **Resume by state.** A re-run targets only tenants whose state is not `Done`.
8. **Guardrail.** Alert on version skew older than 24 hours (illustrative) and on any tenant failing N attempts. The app's readiness check confirms the minimum schema version.

**3. Key trade-offs**

- **Supporting two schema versions** costs branching code and tests until the contract step.
- **Waves** trade speed for blast radius. A full rollout takes days, not minutes.
- **Elastic jobs** are simple for T-SQL. A custom orchestrator handles mixed code and data steps, but you own its reliability.

#### Follow-up question and quick answer

> **Follow-up:** One whale tenant needs a six-hour data backfill as part of S+1. How does that fit the waves?
>
> **Quick answer:** Split it in two. The metadata-only expand runs fleet-wide in the waves. The backfill is a throttled, resumable per-tenant job with its own registry state, such as `S+1 backfilling`. The tenant's feature flag waits for `Done`, so the whale never holds up the other 2,999.

> 🔗 **Go deeper:** [Lock timeouts: the one setting that would have saved five minutes](#db-schema-migrations/h-lock-timeouts-the-one-setting-that-would-have-saved-five-minutes) · [Q555. Pools, serverless or shared schema for 1,500 HR databases](#sa-m12/h-q555-pools-serverless-or-shared-schema-for-1-500-hr-databases) · [Q626. Nullable column migration stuck in the lock queue](#sa-m13/h-q626-nullable-column-migration-stuck-in-the-lock-queue)


> **Module 19 is complete.** The answers continue in [Module 20 answers · HA, Observability and Live Debugging](#sa-m20).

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
