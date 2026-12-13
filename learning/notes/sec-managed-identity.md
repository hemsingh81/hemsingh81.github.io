---
title: Chapter 4 · Eliminating secrets: managed identities, workload identity and Key Vault
track: Security and Identity
date: 2026-12-02
summary: Why the safest secret is the one that doesn't exist, how managed identities get tokens from IMDS and the App Service identity endpoint, when to use system- or user-assigned identities, why ManagedIdentityCredential beats DefaultAzureCredential in production, how to reach Azure SQL, Storage, Service Bus and Cosmos DB with no connection strings, how workload identity federation removes secrets from GitHub Actions, Azure Pipelines and AKS, and how to run Key Vault for the few secrets that remain.
---

## In short

A **secret** is a string that grants power to whoever holds it. It doesn't care who you are, where you are or why you want it. It can be copied, pasted, logged, committed, screenshotted and emailed, and every copy is as powerful as the original. That's why secrets leak, and why "be more careful" never fixes the problem.

The fix is architectural, and it has an order of preference:

1. **Eliminate** the secret. Give each workload a **managed identity**: an Entra identity whose credential Azure holds and rotates for you. The code asks the platform for a short-lived token and never sees a password. Azure SQL, Storage, Service Bus, Cosmos DB, Key Vault and most Azure data services accept Entra tokens, so the connection string becomes a host name.
2. **Federate** where the workload runs outside Azure's managed-identity reach: GitHub Actions, Azure Pipelines, AKS pods, other clouds. **Workload identity federation** lets Entra trust a short-lived OIDC token from that platform instead of a stored client secret.
3. **Vault** the secrets you truly can't remove (a card processor's API key, a webhook signing secret, a partner's SFTP password). Put them in **Key Vault** with RBAC, soft delete, purge protection, private networking, expiry dates, rotation and alerts.
4. **Detect** the ones that escape anyway: secret scanning with **push protection** in every repository, plus scanning of pipeline logs and container images.

Key facts to anchor on:

- **New key vaults default to Azure RBAC** for data-plane access when created with control-plane **API version 2026-02-01 or later**. Existing vaults are unchanged, and all control-plane API versions **before 2026-02-01 retire on 27 February 2027**.
- **Managed identities as federated identity credentials** are GA (May 2025), including cross-tenant access without secrets.
- On a VM, a managed identity token comes from **IMDS** at `169.254.169.254`, which demands a `Metadata: true` header and rejects requests carrying `X-Forwarded-For`, which is a deliberate anti-SSRF control.
- In production, prefer an explicit **`ManagedIdentityCredential`** over `DefaultAzureCredential`, so the code can only ever authenticate one way.

> 🔗 **Deep dive:** this chapter is the central reference for workload identity on the site. The Services track applies it to one app team in [Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service), [Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) and [Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). The platform pipeline side is in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) in the Azure Infrastructure track.

## The breach or audit failure

### Month 2, Tuesday 10:12: the push

**Keshav Nanda** is a careful backend developer. On Tuesday morning he's chasing a bug in the way VaultPay's settlement service serialises currency amounts, and he suspects the open-source library underneath. The library's maintainers ask for a minimal reproduction. Keshav copies the settlement service's project folder into a new repository, strips out the business code, keeps the bits that reproduce the bug, and pushes it to a **public** GitHub repository so the maintainers can see it.

The folder includes `appsettings.Development.json`. It has always included it. The service template VaultPay's teams have copied for four years ships with a "real" development connection string so new developers can run the service on day one. Over time, "development" quietly came to point at the shared **production-like** settlement database, because the dev database kept falling behind on migrations. The file contains:

```json
{
  "ConnectionStrings": {
    "Settlement": "Server=tcp:sql-vaultpay-settle.database.windows.net,1433;Database=settlement;User ID=svc_settlement;Password=Wint3r!2022-Settl3;Encrypt=True;"
  }
}
```

(The password above is invented for this story. The shape is not.)

At 10:12 Keshav types `git push -u origin main`, watches `* [new branch] main -> main` scroll past, and goes to make tea. He's pleased: the maintainers will have their reproduction before lunch. By the time the kettle boils, a scanner somewhere has already read his file.

### 10:19: the alert nobody owned

Seven minutes later, VaultPay's shared security mailbox gets an automated notice from GitHub's secret scanning: a potential secret pattern was found in a public repository associated with an organisation member. The mailbox has 3,400 unread messages. Nobody sees it until Thursday.

Automated scanners that watch public GitHub pushes are faster than people. Here is what the later investigation reconstructs:

```mermaid
timeline
  title Month 2, the leaked connection string
  section Tuesday
    10.12 : Keshav pushes the repro to a public repository
    10.19 : GitHub secret scanning emails an unread shared mailbox
    10.26 : An unknown host clones the repository
    10.41 : First failed SQL logins from an unfamiliar IP range
    10.58 : Successful login as svc_settlement through the public SQL endpoint
    11.20 : Defender for SQL raises a login-from-unusual-location alert
  section Wednesday
    09.05 : The alert is triaged and linked to the push
    09.40 : Mukund opens a security incident
    10.15 : Password rotated, nine services fail because they share the login
    13.30 : Services restored with the new password in nine config files
  section Thursday
    16.00 : Scope confirmed, schema read and about 2,000 merchant contact rows
```

*Every step after 10.12 was the system working as designed. That's the problem.*

The attacker read the schema and roughly 2,000 rows of merchant contact data (names, business emails, phone numbers) before the password was rotated. No card data: VaultPay never holds full card numbers, which sit with its payment processor, so PCI scope held. But merchant contact data is personal data, so Usha Raman starts the breach-notification assessment, and Brijesh Talwar spends Friday on calls with VaultPay's three largest enterprise prospects.

### What the incident review found

Mukund Saran runs a blameless review. He opens it by saying, before anyone else can: "Keshav did what the template taught him to do. The system allowed it. We're here to fix the system."

The review finds that the leak was the visible tip of something larger. **You** ask the platform team to inventory every secret in VaultPay's pipelines, Kubernetes manifests, app settings and variable groups. The count is **140**:

```mermaid
pie title The 140 secrets found in month 2, by kind
  "SQL connection strings with passwords" : 38
  "Storage account keys and SAS tokens" : 22
  "Service Bus SAS connection strings" : 17
  "Cosmos DB account keys" : 9
  "Service principal client secrets in pipelines" : 14
  "Third-party API keys" : 11
  "Webhook signing secrets" : 8
  "Certificates with PFX passwords" : 6
  "Unknown or unused" : 15
```

*Most of the 140 are secrets only because nobody asked the Azure service to accept an identity instead.*

The deeper findings:

- **Shared logins.** `svc_settlement` was used by nine services. Rotating it was an outage, which is why it hadn't been rotated in three years.
- **No owner, no expiry.** None of the 140 had an expiry date or a named owner. Fifteen weren't used by anything anyone could find.
- **Secrets in five places at once.** The same Storage key appeared in an Azure DevOps variable group, two GitHub repository secrets, a Kubernetes Secret (base64, which isn't encryption) and a developer's `.env` file.
- **Pipelines used client secrets.** Fourteen service principals deployed to Azure with client secrets, two of which had been printed in debug logs.
- **No push protection.** Secret scanning alerts went to an unowned mailbox; nothing *blocked* a push.
- **SQL authentication was on**, and the SQL server had a public endpoint (that part is [Chapter 5](#sec-zero-trust)'s problem).

> **Mini-challenge:** Rotating one password on Wednesday took three and a half hours and broke nine services. Which single design choice turned a routine rotation into an outage, and what would rotation have looked like without it?

<details><summary>Answer</summary>

The shared login. Nine services used `svc_settlement`, so changing its password meant editing nine configurations at once, and every service down until its file was fixed. With one identity per service, a leaked credential affects one service, and you rotate (or, better, simply don't have) one credential at a time. With managed identities there's no password to rotate at all.

</details>

### Why "be more careful" is the wrong fix

The first instinct in the room was a policy: "Developers must not commit secrets." Mukund vetoed it. A rule that relies on 60 people never making a mistake across thousands of commits a month will fail, and when it does, the person who made the mistake gets blamed for a system design flaw.

The right question is: **why did a string that can read the settlement database exist in a file a developer could copy?** The answer is that nothing forced it to exist. Azure SQL has accepted Entra tokens for years. The design goal for month 2 becomes:

> **Auditor's view:** for SOC 2 (CC6.1, logical access) and PCI DSS (requirement 8, identification and authentication, and requirement 3/4 for protecting stored and transmitted secrets), the strongest evidence isn't "we rotate secrets every 90 days". It's "this class of secret doesn't exist; here's the policy that prevents it from being created, and here's the compliance report". Usha wants that sentence in the evidence pack.

```mermaid
flowchart LR
  Inv["Inventory<br/>140 secrets"] --> Q1{"Does the target service<br/>accept Entra tokens?"}
  Q1 -->|"yes"| Elim["Eliminate<br/>managed identity plus RBAC"]
  Q1 -->|"no"| Q2{"Is the caller outside Azure<br/>but speaks OIDC?"}
  Q2 -->|"yes"| Fed["Federate<br/>workload identity federation"]
  Q2 -->|"no"| Q3{"Is it still used?"}
  Q3 -->|"no"| Del["Delete and revoke"]
  Q3 -->|"yes"| Vault["Vault it<br/>owner, expiry, rotation"]
  Elim --> Off["Turn off local auth<br/>on the service"]
  Vault --> Scan["Secret scanning<br/>and push protection"]
  Fed --> Scan
  Off --> Scan
```

*The disposition order: eliminate, federate, delete, vault. Detection wraps all of them, because something will always slip through.*

## The protocol and mechanism, step by step

### What a managed identity really is

**In plain English:** a managed identity is a login for a piece of software, where Azure keeps the password and nobody, not even you, ever sees it. Your code asks the platform "who am I?" and gets back a short-lived pass, valid for an hour or so.

A **managed identity** is a **service principal in Microsoft Entra ID whose credential Azure manages**. It's a real identity: it has an object ID, it can be given Azure RBAC roles, it appears in sign-in logs. What makes it "managed" is that nobody, not you, not your developers, not your pipeline, ever sees its credential. Azure stores it, rotates it, and only hands out **access tokens** to code running on the resource the identity is attached to.

The analogy is a hotel key card system. A connection string with a password is a **brass key**: anyone holding it can open the door, it can be copied at any key-cutter, and changing the lock means finding every copy. A managed identity is a **key card issued at reception to the guest in room 412**: it opens only the doors that guest is allowed through, it expires at checkout, it's reissued automatically, and if someone steals it they get a card that stops working tomorrow. The guest never sees how the card is encoded. Where the analogy breaks: a stolen key card is a physical object someone must carry away. A managed identity can't be carried away at all, but anyone who can run code *inside room 412* can keep asking reception for fresh cards. The threat moves from "someone copies the key" to "someone gets into the room".

What a managed identity is **not**:

- It isn't a network control. It proves *who* is calling, not *from where*. You still need private networking ([Chapter 5](#sec-zero-trust)).
- It isn't authorisation by itself. An identity with no role assignments can get a token and do nothing with it. The **role assignments** are the policy.
- It doesn't make an over-privileged service safe. A managed identity with Contributor on a subscription is a very convenient way to lose a subscription.

#### Worked example: the same leak, before and after

| | Tuesday 10:12, `svc_settlement` | After the move to `id-settlement-prod` |
|---|---|---|
| What's in `appsettings.Development.json` | Server, database, user name and password | Server and database names only |
| What an attacker can do with the file | Log in from anywhere on the internet | Nothing: there's no credential in it |
| What it takes to impersonate the service | Read one file | Run code on the settlement service's own compute |
| What rotation looks like | Edit nine configs, outage | Nothing to rotate; Azure handles the credential |

> **Boundary check:** a managed identity removes the stored credential, not the need for least privilege or network controls. It works only with services that accept Entra tokens, and only for code running on the resource it's attached to. A developer's laptop, a partner's server or a GitHub runner needs a different answer (federation or, last resort, a vaulted secret).

**Edge cases and exceptions:**

- **Several identities on one resource.** Attach more than one user-assigned identity and the SDK can't guess which you meant. Always pass the client ID explicitly.
- **Everything in the process shares the identity.** A third-party library, a plug-in or a script your service launches can request tokens too. Treat "runs inside the service" as "holds its permissions".

> **Mini-challenge:** Keshav asks: "If an attacker gets remote code execution on the settlement service, does the managed identity help at all?"

<details><summary>Answer</summary>

Less than you'd like, but yes. The attacker can request tokens and use every role `id-settlement-prod` holds, for as long as they keep code running there. What they can't do is take a credential away and keep using it after you've evicted them, or use it from their own machine, because there's nothing to copy, and tokens are short-lived. Narrow roles and private networking limit what they can reach in the meantime.

</details>

### System-assigned vs user-assigned

**In plain English:** a system-assigned identity is born and dies with one resource. A user-assigned identity is its own resource that you attach to things, so it survives when they're replaced.

**The everyday analogy:** a system-assigned identity is a name plate screwed to one office desk: replace the desk and the plate goes in the skip. A user-assigned identity is the staff badge of the person who sits there: move them to a new desk and every door still opens.

| | System-assigned | User-assigned |
|---|---|---|
| Created by | Turning it on for a resource | Creating a `Microsoft.ManagedIdentity/userAssignedIdentities` resource |
| Lifecycle | Tied to the resource: deleted when the resource is deleted | Independent: lives until you delete it |
| Sharing | One resource only | Can be attached to many resources |
| Per resource | One | Several (check the current limit per resource type in the docs) |
| Role assignments survive a redeploy that recreates the resource? | No, the new resource gets a new identity | Yes, the identity is unchanged |
| Pre-provisioning | Can't grant roles until the resource exists | Grant roles first, then deploy the app |
| Federated credentials (for AKS, GitHub) | Not supported | Supported |
| Typical use | One app, one identity, simple lifecycle | Blue/green, scale sets, slots, AKS workload identity, anything recreated often |

```mermaid
stateDiagram-v2
  state "System-assigned" as SA {
    [*] --> SACreated: enable identity on the app
    SACreated --> SAGranted: role assignments added
    SAGranted --> SADeleted: app deleted or recreated
    SADeleted --> [*]: role assignments orphaned
  }
  state "User-assigned" as UA {
    [*] --> UACreated: create the identity resource
    UACreated --> UAGranted: role assignments added first
    UAGranted --> UAAttached: attached to app, slot or pod
    UAAttached --> UAGranted: app recreated, identity unchanged
    UAGranted --> [*]: identity deleted deliberately
  }
```

*A system-assigned identity dies with its resource. A user-assigned identity outlives any single resource, which is what you want when resources are cattle.*

**VaultPay's rule:** user-assigned by default, **one identity per service per environment** (`id-settlement-prod`, `id-settlement-test`), never shared between services. Sharing an identity across services recreates the `svc_settlement` problem in a new form: you can't tell from the logs which service did what, and you can't narrow one service's access without affecting the others. System-assigned is allowed for simple, single-resource cases (a Function that writes to one queue).

#### Worked example: rebuilding the settlement Function app

Suppose a platform rebuild deletes and recreates the settlement Function app from IaC.

- **With a system-assigned identity:** the new app gets a brand-new identity with a new object ID and client ID. The old role assignments now point at a deleted principal (the portal shows them as "Identity not found"). The SQL contained user was created for the old identity, so logins fail. Someone has to re-grant everything by hand, during the outage.
- **With `id-settlement-prod` (user-assigned):** the new app is attached to the existing identity. Same object ID, same roles, same SQL user. The first request works.

> **Boundary check:** user-assigned identities trade convenience for lifecycle work. Nobody deletes them automatically, so an identity whose last app was retired keeps its roles until someone notices. Review identities with no attached resources the way you review leavers.

**Edge cases and exceptions:**

- **Recreated with the same name isn't the same identity.** Delete `id-settlement-prod` and create it again, and it has new IDs. Every role assignment, SQL user and federated credential must be recreated.
- **Slots and scale sets share by design.** A deployment slot or every instance in a scale set using the same user-assigned identity is fine: it's the same service. The rule is one identity per *service*, not per instance.

> **Watch out!** "One user-assigned identity for the whole platform, it's easier" is the most common way teams undo the benefit. The blast radius of that identity is the union of every service's permissions. Keep the count of identities equal to the count of services, and let IaC create them.

### How a managed identity gets a token: IMDS on a VM

**The everyday analogy:** a hotel room phone with a button marked "Reception". It only works from inside the room, and reception asks "which room is this?" before answering. Nobody outside the hotel can dial it, which is exactly why an attacker wants to trick a guest's phone into making the call.

On a virtual machine (and VM scale sets), the token comes from the **Azure Instance Metadata Service (IMDS)**, a REST endpoint at the link-local address **`169.254.169.254`**. It's non-routable: only code running *on that VM* can reach it. The platform intercepts the request on the host and asks Entra for a token on behalf of the VM's identity.

```mermaid
sequenceDiagram
  participant App as Settlement service on a VM
  participant IMDS as IMDS 169.254.169.254
  participant Host as Azure host agent
  participant E as Microsoft Entra ID
  participant SQL as Azure SQL Database
  App->>IMDS: GET /metadata/identity/oauth2/token with api-version, resource https database.windows.net, client_id of the UAMI, header Metadata true
  IMDS->>IMDS: reject if Metadata header missing or X-Forwarded-For present
  IMDS->>Host: token request for the VM's identity
  Host->>E: authenticate with the platform-held credential
  E-->>Host: access token, aud database.windows.net, oid of the identity
  Host-->>IMDS: token
  IMDS-->>App: 200 JSON with access_token, expires_on, resource, token_type Bearer
  App->>SQL: TDS login with the access token, no password
  SQL->>SQL: validate token, map oid to contained user
  SQL-->>App: session established
```

*The `Metadata: true` header and the `X-Forwarded-For` rejection exist for one reason: to stop a server-side request forgery bug from fetching the VM's tokens.*

That anti-SSRF design matters to VaultPay specifically. In month 5, an external penetration tester will find that the receipt-image fetcher can be pointed at arbitrary URLs ([Chapter 7](#sec-owasp-web-api)). On a VM, a plain `GET http://169.254.169.254/...` from that fetcher fails because the fetcher doesn't add `Metadata: true`. If the fetcher let users control headers, or ran through a proxy that stripped `X-Forwarded-For`, that protection could fail. Defence in depth: the fetcher must block link-local and private address ranges itself, and the identity must have only the roles it needs.

#### Worked example: three requests from the receipt fetcher

The pen tester submits receipt URLs and watches what comes back (illustrative):

| URL submitted | What the fetcher sends | IMDS answer |
|---|---|---|
| `http://169.254.169.254/metadata/identity/oauth2/token?...` | A plain GET, no `Metadata` header | Rejected: header missing |
| The same URL, plus a "custom headers" field the fetcher forwards | GET with `Metadata: true` | **Token issued**: the protection is gone |
| The same URL after the fix | Nothing: link-local range blocked before connecting | Never reached |

The middle row is the lesson. The platform's header check only works while the attacker can't choose headers.

> **Boundary check:** IMDS protections assume the attacker controls only the URL. They don't help against code execution on the VM, and they can be undone by a feature that forwards headers or by a misconfigured proxy. Blocking link-local and private ranges in your own fetch code is the real control.

**Edge cases and exceptions:**

- **Redirects and DNS tricks.** A fetcher that checks the URL's host and then follows a redirect, or resolves a hostname that later points to `169.254.169.254`, can still land on IMDS. Check the resolved IP of every hop, after redirects.
- **Containers on a VM can reach the host's IMDS.** On VMs and AKS nodes, code in a container may be able to call the node's IMDS and get the node's identity tokens. Restrict pod egress to link-local addresses with network policy, and check the current AKS guidance.
- **IMDS has request limits.** Calling it on every request can be throttled. `Azure.Identity` caches tokens; hand-rolled code often doesn't.

> **Mini-challenge:** A developer proposes moving the receipt fetcher from a VM to Container Apps "so IMDS can't be reached". Does that close the SSRF risk?

<details><summary>Answer</summary>

It changes the target, not the risk. Container Apps has its own local identity endpoint, protected by a header from the environment, and the fetcher can still reach anything else on the network: other internal services, private endpoints, the cluster's metadata. The fix is in the fetcher: allow only the schemes and public destinations it needs, check the resolved IP of every hop, never forward user headers, and give the identity only the roles it needs.

</details>

> **Attacker's view:** IMDS is a famous SSRF target across clouds because it turns "I can make the server fetch a URL" into "I have the server's cloud credentials". Azure's header requirement raises the bar, but a fetcher that forwards attacker-controlled headers lowers it again. Treat any outbound fetch of a user-supplied URL as a request that could reach your identity endpoint.

### App Service, Functions and Container Apps: the identity endpoint

**In plain English:** on App Service, Functions and Container Apps the idea is identical to IMDS, only the address differs: the platform gives your app a private local URL and a one-off password-like header, and your SDK uses both to fetch tokens.

Platform-as-a-service hosts don't expose IMDS to your code. Instead, the platform injects two environment variables into the app: **`IDENTITY_ENDPOINT`** (a local URL) and **`IDENTITY_HEADER`** (a per-instance value that must be sent back as a header, which plays the same anti-SSRF role as `Metadata: true`). Shape only — the variable names, the header name and the supported API version are documented per service; check the current docs.

```mermaid
sequenceDiagram
  participant App as Invoices API on Container Apps
  participant IDP as Local identity endpoint from IDENTITY_ENDPOINT
  participant E as Microsoft Entra ID
  participant SB as Azure Service Bus
  App->>App: read IDENTITY_ENDPOINT and IDENTITY_HEADER from the environment
  App->>IDP: GET identity endpoint with resource https servicebus.azure.net, api-version, client_id, header X-IDENTITY-HEADER
  IDP->>IDP: verify the header matches this instance
  IDP->>E: token request for the attached identity
  E-->>IDP: access token
  IDP-->>App: 200 JSON with access_token and expires_on
  App->>SB: AMQP connect, CBS put-token with the access token
  SB->>SB: check RBAC, Azure Service Bus Data Sender on the topic
  SB-->>App: link attached
```

*You never write this HTTP call yourself. `Azure.Identity` detects the environment and does it, and caches the token until shortly before expiry.*

> **Boundary check:** the identity header stops a naive SSRF, but any code running inside the app, including a child process or a sidecar that inherits the environment, can read `IDENTITY_HEADER` and use it. The endpoint protects against requests from outside the process, not from inside.

### Tokens are cached: what that means for role changes

**The everyday analogy:** a festival wristband. Changing the rules at the gate doesn't change the wristbands already on people's arms. A role removed at 14:00 is a rule change at the gate; tokens issued at 13:55 are wristbands.

Managed identity tokens are cached at two levels: by `Azure.Identity` in your process (until near expiry), and by the Azure platform's managed identity infrastructure. Microsoft documents that changes to a managed identity's **group memberships or role assignments can take hours to take effect** because of this caching. Check the current docs for the exact figures.

Two practical consequences:

- **Grant before you deploy.** Create the user-assigned identity and its role assignments in IaC *before* the app that uses it starts. Otherwise the first token may be cached without the role, and you'll spend an afternoon debugging a 403 that fixes itself.
- **Revocation isn't instant.** Removing a role assignment from a compromised identity may not stop it immediately. In an incident, also isolate the workload: stop it, cut its network path, or remove the identity from the resource.

#### Worked example: a compromised identity at 14:00

Suppose `id-receipts-prod` is suspected of misuse at 14:00 (illustrative).

1. 14:02: Revati removes its Storage Blob Data Contributor assignment. Tokens already issued still carry no role claim to revoke; Storage checks RBAC per request, but cached authorisation and propagation mean access may continue for a while.
2. 14:04: she also detaches the identity from the receipts app and stops the app. No new tokens can be requested from that compute.
3. 14:10: Storage's network rules block the app's subnet. Anything still holding a token now has no path to the account.

Belt, braces and a second belt: removing the role is necessary, but it isn't the fast control.

> **Boundary check:** "hours" in the docs is a worst case for propagation, not a guarantee of how long an attacker keeps access. Don't design an incident plan on either the best or the worst case. Plan for "not immediate", and use isolation for speed.

### DefaultAzureCredential vs ManagedIdentityCredential

`Azure.Identity` offers `DefaultAzureCredential`, which tries a **chain** of credential types in order until one works: environment variables, workload identity, managed identity, then developer tools (Visual Studio, Azure CLI, Azure PowerShell, Azure Developer CLI and others; the exact order varies by version, so check the docs).

```mermaid
sequenceDiagram
  participant App as Service code
  participant D as DefaultAzureCredential
  participant Env as EnvironmentCredential
  participant WI as WorkloadIdentityCredential
  participant MI as ManagedIdentityCredential
  participant Tools as Developer tool credentials
  App->>D: GetTokenAsync for storage
  D->>Env: AZURE_CLIENT_SECRET set
  alt someone left a client secret in env vars
    Env-->>D: token for the WRONG identity
    D-->>App: token, silently not the managed identity
  else not set
    Env-->>D: unavailable
    D->>WI: federated token file present
    WI-->>D: unavailable
    D->>MI: probe managed identity endpoint
    MI-->>D: token for the attached identity
    D-->>App: token
  end
  Note over D,Tools: if MI were unavailable, the chain would continue to developer tools
```

*Convenient on a laptop, surprising in production: the credential that wins depends on what happens to be in the environment.*

**The everyday analogy:** a house with spare keys under five different flowerpots. Whoever checks the flowerpots in order gets in with the first key they find, and if a stranger has added a key under the first pot, that's the one that gets used.

It's great for local development: the same code runs on your laptop (using your `az login`) and in Azure (using the managed identity). In production it has three problems:

1. **Ambiguity.** A stray `AZURE_CLIENT_SECRET` environment variable, left over from a migration, makes the app authenticate as a different, probably over-privileged service principal, and nothing tells you.
2. **Latency and noise.** Probing credentials that aren't there adds start-up latency and confusing log lines, especially when the managed identity endpoint is slow on cold start.
3. **Auditability.** "How does this service authenticate?" should have one answer you can read in the code.

VaultPay's rule: **production code uses an explicit `ManagedIdentityCredential` with the user-assigned identity's client ID**; local development uses `AzureCliCredential` or `VisualStudioCredential`; the choice is made once, at start-up, by environment. Newer versions of `Azure.Identity` also let you restrict `DefaultAzureCredential` to a subset via an environment variable (`AZURE_TOKEN_CREDENTIALS`); check the current docs if you prefer that route. The code is in the implementation section.

#### Worked example: the leftover secret

During the migration, the settlement container still had `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` set from the old service principal, `sp-settlement-legacy`, which held Contributor on the resource group. With `DefaultAzureCredential`, the environment credential is tried first, so the app quietly kept using the old, over-privileged principal. The managed identity was attached, granted and never used. Logs showed successful calls, so nobody noticed. With `ManagedIdentityCredential`, the leftover variables would have been ignored, and the over-privileged principal would never have signed in again.

> **Boundary check:** an explicit credential makes behaviour predictable; it doesn't fix the identity's roles. And it moves a decision to start-up: if the configuration is wrong (a missing client ID), the app must fail fast and loudly, not fall back to something that works.

**Edge cases and exceptions:**

- **No client ID means system-assigned.** `ManagedIdentityCredential` without a client ID asks for the system-assigned identity. If the resource has none, it fails; if it has one you forgot about, it silently uses that instead.
- **On AKS, it's the other credential.** Workload ID pods use `WorkloadIdentityCredential`. A `ManagedIdentityCredential` there may reach the node's identity instead, which is the wrong principal.

> **Mini-challenge:** A service works in staging with `DefaultAzureCredential`, then fails in production with 403 from Key Vault. Nobody changed the code. Where do you look first?

<details><summary>Answer</summary>

At which credential actually won in each environment. Staging may have had a leftover environment variable or a different identity attached, so the chain picked a principal with Key Vault access; production picked the managed identity, which lacks the role. `Azure.Identity` logs which credential succeeded when you enable its logging. Then make the credential explicit so both environments behave the same way.

</details>

### Entra auth to data services: no connection strings

**In plain English:** most Azure data services can check an Entra token instead of a password or key. Once every caller uses a token, you switch the password door off entirely, and a leaked key stops working anywhere.

**The everyday analogy:** an office moving from a shared door code to badge readers. While the keypad stays on the wall, the code still opens the door for anyone who learned it. "Turn off local auth" is unscrewing the keypad.

Here is the core of "eliminate". Each major Azure data service accepts Entra tokens, and each can then have its **key- or password-based "local" authentication switched off**, which is what turns "we use managed identity" into "a leaked key is worthless".

| Service | Token audience | Data-plane authorisation | Turn off local auth | Gotcha |
|---|---|---|---|---|
| Azure SQL Database | `https://database.windows.net/` | Contained database users created `FROM EXTERNAL PROVIDER`, plus database roles | **Microsoft Entra-only authentication** on the server | You need an Entra admin on the server to create the users |
| Azure Storage (Blob, Queue, Table, Files over REST) | `https://storage.azure.com/` | Azure RBAC data roles (Storage Blob Data Reader, Contributor, and so on), optional ABAC conditions | `allowSharedKeyAccess: false` | Shared-key off also breaks account SAS; use user delegation SAS instead |
| Azure Service Bus | `https://servicebus.azure.net/` | Azure RBAC: Azure Service Bus Data Sender, Receiver, Owner | `disableLocalAuth: true` | Scope roles to the topic or queue, not the namespace |
| Azure Cosmos DB (NoSQL API) | The account endpoint | **Cosmos DB's own data-plane RBAC** (SQL role definitions and assignments), not Azure RBAC | `disableLocalAuth: true` | Control-plane Azure roles don't grant data access, and data roles are assigned with Cosmos-specific APIs |
| Azure Key Vault | `https://vault.azure.net` | Azure RBAC data roles (Key Vault Secrets User, Crypto User, and so on) | Not applicable: no keys to disable; use RBAC instead of access policies | Vault-level RBAC is the default for new vaults from API 2026-02-01 |
| Azure Event Hubs | `https://eventhubs.azure.net/` | Azure RBAC data roles | `disableLocalAuth: true` | Kafka clients use OAUTHBEARER; see the messaging track |

Property names above are shape only; check each resource provider's current API reference.

A connection string **without** a password isn't a secret. `Server=tcp:sql-vaultpay-settle.database.windows.net;Database=settlement;Authentication=Active Directory Managed Identity;User Id=<client-id>` is configuration: you can commit it, print it, put it in a ticket. That's the moment the leak class disappears.

```mermaid
sequenceDiagram
  participant S as Settlement service
  participant C as ManagedIdentityCredential
  participant E as Microsoft Entra ID
  participant SQL as Azure SQL Database
  S->>C: GetToken scope https database.windows.net .default
  C->>E: via the platform identity endpoint
  E-->>C: token, oid of id-settlement-prod
  C-->>S: token, cached until near expiry
  S->>SQL: TDS pre-login, then Login7 with FEDAUTH access token
  SQL->>SQL: validate signature, aud, tenant
  SQL->>SQL: map oid to user id-settlement-prod in database settlement
  SQL-->>S: login OK, roles db_datareader plus EXECUTE on schema settle
  Note over SQL: Entra-only authentication is on, so a SQL login with a password would be refused
```

*With Entra-only authentication on, Keshav's leaked string would fail at the Login7 step, from anywhere.*

#### Worked example: Keshav's string, replayed in month 3

An attacker tries the leaked connection string again after the migration (illustrative):

1. The public endpoint is gone ([Chapter 5](#sec-zero-trust)), so the connection fails before TLS. Suppose it hadn't been:
2. The SQL login `svc_settlement` was dropped, so the password authenticates nothing. Suppose it hadn't been:
3. Entra-only authentication is on, so SQL refuses any password login, whatever the user name.

Three independent controls, each sufficient on its own. That's the difference between "we rotated the password" and "the class of attack no longer exists".

> **Boundary check:** turning off local auth breaks everything that still uses keys, and the breakage is immediate. Inventory callers first (diagnostic logs show which requests used keys or SAS), migrate them, then switch off. It also doesn't cover services or SKUs that don't support Entra auth: those secrets stay in Key Vault.

**Edge cases and exceptions:**

- **Platform-owned connections.** The Functions host's own storage connection (`AzureWebJobsStorage`) and some triggers and bindings use keys unless configured for identity-based connections. Check each binding before setting `allowSharedKeyAccess: false`, or the Function stops starting.
- **Tools your people use.** Storage Explorer, scripts and BI tools often default to account keys. Switch them to Entra sign-in before the cut-over, or the first complaint will be from finance at month-end.
- **SAS tokens.** Account and service SAS are signed with the account key, so shared key off kills them. User delegation SAS, signed with Entra credentials, still works.

> **Mini-challenge:** Revati's team switches the receipts service to managed identity but leaves `allowSharedKeyAccess` on "until next sprint". Is S-014 closed?

<details><summary>Answer</summary>

No. The code no longer uses the key, but the key still works for anyone who has it, including whoever copied it from any of the five places it lived. The finding closes when shared key access is off (and Azure Policy denies turning it back on), not when the code changes.

</details>

> 🔗 **Deep dive:** the messaging track shows Entra auth for Kafka clients on Event Hubs in [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id), and the Service Bus topology with role assignments in [Topology as code: Bicep for the namespace, entities, rules and roles](#messaging-service-bus/h-2-topology-as-code-bicep-for-the-namespace-entities-rules-and-roles). The AI services equivalent (Foundry and Azure OpenAI with managed identity, keys off) is in [Identity: Microsoft Entra ID and managed identity](#azure-production/h-identity-microsoft-entra-id-and-managed-identity) in the Azure AI Playbook.

### Workload identity federation: trust a token from somewhere else

Managed identities only work for code running *on Azure compute that supports them*. A GitHub Actions runner, an Azure Pipelines agent, a pod in Kubernetes, or a job in another cloud can't ask IMDS for a token. The old answer was a **service principal with a client secret** stored in the CI system. That's where 14 of VaultPay's 140 secrets came from.

**Workload identity federation** replaces the stored secret with **trust in another identity provider's short-lived token**. The external platform (GitHub, Azure DevOps, the Kubernetes cluster) already issues signed OIDC tokens that say who the workload is. You configure a **federated identity credential (FIC)** on an Entra app registration or a **user-assigned managed identity** that says: "trust tokens from *this issuer*, with *this subject*, for *this audience*". The workload then presents its platform token to Entra as a **client assertion** and receives an Entra access token in return. That's the OAuth 2.0 client credentials grant with a JWT assertion instead of a secret.

The analogy: instead of giving the courier a copy of your office key (a secret), you tell your receptionist "let in anyone wearing a badge from *this* courier company, with *this* name printed on it, today". The courier company issues fresh badges each morning. There's nothing for you to store, rotate or leak.

Where the courier analogy breaks: your receptionist can glance at a badge and spot a fake. Entra can only compare strings. If the rule says "any badge from this company", it will admit any badge from that company, including one issued to a stranger's job in a fork. The precision of the subject is the whole security.

A federated credential has three matching fields:

| Field | Meaning | GitHub Actions example | AKS example |
|---|---|---|---|
| **Issuer** | Who signs the external token | `https://token.actions.githubusercontent.com` | The cluster's OIDC issuer URL |
| **Subject** | Which workload, exactly | `repo:vaultpay/settlement:environment:production` | `system:serviceaccount:settlement:settlement-api` |
| **Audience** | Who the external token is for | `api://AzureADTokenExchange` | `api://AzureADTokenExchange` |

Matching is **exact** for standard FICs. A subject for `environment:production` won't match a job on a feature branch. **Flexible federated identity credentials** (wildcard-style claim matching for GitHub, GitLab and Terraform Cloud) exist, but they are still in **preview** per the Learn page (updated September 2026), so keep production trust on exact-match subjects. There's also a limit on how many FICs one identity can hold (documented as 20 at the time of writing; check the docs), which is one reason to have one identity per service and environment rather than one identity with dozens of subjects.

#### Worked example: three jobs knock on the same door

The FIC on `id-deploy-settlement-prod` trusts `repo:vaultpay/settlement:environment:production`.

| Job | Token subject | Result |
|---|---|---|
| Deploy from `main`, approved in the `production` environment | `repo:vaultpay/settlement:environment:production` | Token issued |
| A feature-branch build with no environment | `repo:vaultpay/settlement:ref:refs/heads/feature/x` | Rejected: no matching federated identity record |
| A job in a copied repository | `repo:someone-else/settlement:...` | Rejected |

> **Boundary check:** federation removes the stored secret, not the trust. Whoever can run a job that produces a matching token *is* the identity: environment protection rules, branch rules and who can edit workflow files are now part of your Azure security. It also depends on the external issuer staying trustworthy and reachable.

**Edge cases and exceptions:**

- **Changing the subject format breaks sign-in.** Customising GitHub's subject claim, or renaming a repository or environment, changes the `sub` value, and every FIC that expected the old value stops matching. Change the FIC in the same release.
- **Pull-request jobs need their own identity.** A read-only identity for plan or validation jobs, never the production one.

#### GitHub Actions

```mermaid
sequenceDiagram
  participant J as GitHub Actions job, environment production
  participant GI as GitHub OIDC issuer
  participant E as Microsoft Entra ID
  participant MI as id-deploy-settlement-prod, user-assigned
  participant ARM as Azure Resource Manager
  J->>GI: GET ACTIONS_ID_TOKEN_REQUEST_URL with audience api AzureADTokenExchange, Authorization bearer request token
  GI-->>J: signed JWT, iss token.actions.githubusercontent.com, sub repo vaultpay settlement environment production
  J->>E: POST /{tenant}/oauth2/v2.0/token with grant_type client_credentials, client_id of MI, client_assertion_type jwt-bearer, client_assertion GitHub JWT, scope management.azure.com .default
  E->>GI: fetch GitHub JWKS, cached
  E->>MI: find FIC with matching issuer, subject, audience
  MI-->>E: match
  E-->>J: 200 access_token for ARM, short-lived
  J->>ARM: PUT deployment with Bearer token
  ARM-->>J: RBAC check against id-deploy-settlement-prod role assignments
```

*The job needs `id-token: write` permission to ask GitHub for the JWT. Nothing about Azure is stored in GitHub except three non-secret IDs: client, tenant and subscription.*

The design rules for VaultPay's pipelines:

- **Bind the subject to a GitHub environment, not a branch.** `environment:production` only matches jobs that passed the environment's protection rules (required reviewers, branch restrictions). A branch-based subject can be satisfied by anyone who can push that branch.
- **Separate identities for plan and apply**, or for build and deploy. The identity used by pull-request jobs should be read-only.
- **Customise the subject claim** if you need more precision (GitHub lets an organisation or repository include more claims in `sub`, such as the workflow file). Check GitHub's docs for the current options.
- **Three IDs aren't secrets.** Client ID, tenant ID and subscription ID can live in repository variables. They don't grant anything without a matching token from GitHub.

> 🔗 **Deep dive:** the full GitHub Actions pipeline for Terraform with OIDC, plan, approval and apply is in [GitHub Actions: Terraform with OIDC, plan, approval, apply](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply), and the bootstrap commands for the platform's identities in [az CLI: bootstrapping the federated identities](#az-iac/h-az-cli-bootstrapping-the-federated-identities). This chapter gives the application team's version.

#### Azure Pipelines

Azure DevOps supports **workload identity federation for Azure Resource Manager service connections**. The service connection's identity (an app registration or a user-assigned managed identity) gets a federated credential whose issuer is Azure DevOps's token issuer for your organisation and whose subject names the service connection. Shape only — the issuer and subject formats look like `https://vstoken.dev.azure.com/{organization-id}` and `sc://{organization}/{project}/{service-connection-name}`; check the current docs. Azure DevOps can **convert** existing secret-based service connections to federation in place, which is how VaultPay retired eight of its fourteen pipeline secrets in an afternoon. Conversion swaps the credential, not the permissions: a service connection that had Contributor on a subscription still has it afterwards. Aniket's team reviewed each connection's role assignments in the same change.

Protect federated service connections the same way as secrets were protected, because whoever can *use* the service connection can act as its identity: restrict which pipelines may use it, require approvals and checks on the production connection, and require a specific YAML template (the "required template" check) so a pull request can't run arbitrary steps with production credentials.

#### AKS workload identity

On AKS, **Microsoft Entra Workload ID** (GA since April 2023) uses the same mechanism with the cluster as the issuer. The cluster's **OIDC issuer** signs **projected service account tokens**; a mutating webhook injects the environment variables and token file into pods that opt in; `Azure.Identity`'s `WorkloadIdentityCredential` exchanges the token. It replaces the deprecated **pod-managed identity** (the open-source project was deprecated in October 2022 and archived in 2023; the AKS add-on's support ended in September 2025 per Microsoft's migration guidance; check the docs for removal dates).

```mermaid
sequenceDiagram
  participant K as AKS API server, OIDC issuer
  participant W as Workload identity webhook
  participant P as Pod settlement-api
  participant E as Microsoft Entra ID
  participant KV as Key Vault
  P->>K: pod created with label azure.workload.identity use true, service account settlement-api
  K->>W: admission review
  W-->>K: inject AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_FEDERATED_TOKEN_FILE, projected token volume
  K->>P: kubelet mounts a signed service account token, audience api AzureADTokenExchange
  P->>E: POST /{tenant}/oauth2/v2.0/token with client_assertion the projected token, client_id of id-settlement-prod
  E->>K: fetch the issuer's OIDC discovery and JWKS
  E->>E: match FIC issuer and subject system serviceaccount settlement settlement-api
  E-->>P: access token for vault.azure.net
  P->>KV: GET /secrets/processor-api-key with Bearer token
  KV-->>P: 200 secret value, RBAC Key Vault Secrets User
```

*The pod never holds a long-lived credential. The projected token is short-lived and refreshed by the kubelet; the FIC binds it to one namespace and one service account.*

**Edge cases and exceptions:**

- **Forget the label, lose the identity.** A pod without `azure.workload.identity/use: "true"` gets no injected variables or token file, and the SDK may fall back to something else, such as the node's IMDS. Fail fast when `AZURE_FEDERATED_TOKEN_FILE` is missing in production.
- **The token file changes.** The kubelet rotates the projected token. `Azure.Identity` re-reads the file; hand-written code that reads it once at start-up fails a few hours later.
- **One identity, many clusters.** A blue/green cluster pair has two OIDC issuers, so the identity needs one FIC per cluster, and those count towards the per-identity FIC limit.

The subject is **namespace plus service account**, so the Kubernetes RBAC that controls who can create pods with a given service account in a given namespace is now part of your Azure security boundary. Anyone who can run a pod as `settlement/settlement-api` can act as `id-settlement-prod`. On AKS, that means "who may create pods in the `settlement` namespace" is now an Azure security question: lock it down with Kubernetes RBAC and admission policy, and alert on new pods using that service account outside the expected deployment.

> 🔗 **Deep dive:** KEDA scaling on AKS with workload identity (no connection strings for the scaler either) is in [KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity). The Kubernetes track, coming later, will go deeper into AKS cluster security.

#### Cross-tenant without secrets

Managed identities can themselves be used as **federated credentials on an app registration** (GA since May 2025). This solves a common SaaS problem: VaultPay's reconciliation service, running with a managed identity in VaultPay's tenant, needs to call an API in an enterprise customer's tenant through a multi-tenant app. Previously that app needed a client secret or certificate. Now the managed identity's token is the assertion, and there's no secret anywhere. Check the current docs for the exact configuration steps.

> **Boundary check:** cross-tenant federation removes VaultPay's secret, not the customer's control. The customer's admin still consents to the multi-tenant app in their tenant and decides what it may reach there, and can switch it off at any time. Design the reconciliation job to fail clearly when that happens.

### Key Vault: for the secrets that must exist

**In plain English:** Key Vault is a locked, audited cabinet for the few secrets you can't get rid of. It doesn't make a secret less powerful; it controls who can take it out, records every time they do, and helps you replace it on schedule.

**The everyday analogy:** a bank's safe deposit box. The bank checks your identity every visit, writes down when you came, and won't let anyone drill the box open early. What you take out of the box and leave on the bus is still your problem.

After eliminating and federating, VaultPay is left with **31 secrets** that really exist: the card processor's API key, SMS and email provider keys, partner webhook signing secrets, a handful of TLS certificates, and some vendor credentials nobody can yet replace. They go into **Azure Key Vault**.

#### Secrets, keys and certificates

Key Vault stores three kinds of object, and they're different:

- **Secrets**: arbitrary strings up to a size limit (API keys, passwords, connection strings for non-Azure systems). You put them in and get them out; Key Vault doesn't understand them.
- **Keys**: cryptographic keys (RSA, EC) that **never leave the vault** in plaintext for HSM-protected keys. You send data to Key Vault to sign, verify, wrap or unwrap. Used for customer-managed keys (CMK) on Storage, SQL TDE and Cosmos DB, and for application signing.
- **Certificates**: X.509 certificates with lifecycle management. A certificate object has an associated key and secret (the private key, retrievable as a PFX if the policy allows export). Key Vault can **auto-renew** certificates from integrated public CAs or self-signed, at a set percentage of lifetime.

#### Access model: Azure RBAC by default

Key Vault has two data-plane permission models:

- **Vault access policies**: the original model. Per-vault lists of principals with permissions per object type. Anyone with Contributor on the vault (a control-plane role) can edit its access policies and therefore grant themselves data access, which is a well-known escalation path.
- **Azure RBAC**: data-plane roles like **Key Vault Secrets User** (read secret values), **Key Vault Secrets Officer** (manage secrets), **Key Vault Crypto User**, **Key Vault Certificates Officer** and **Key Vault Administrator**, assignable at vault scope or on an individual secret, key or certificate. Managed through the same PIM, access reviews and Azure Policy as everything else.

From control-plane **API version 2026-02-01**, **new vaults default to Azure RBAC** (`enableRbacAuthorization` defaults to `true`); to use access policies you must explicitly set it to `false`. **Existing vaults are unchanged.** All control-plane API versions **before 2026-02-01 retire on 27 February 2027** (the data plane is unaffected), and the tooling that uses the new default is Azure CLI 2.90+ and Az PowerShell 16.3+. If your Bicep pins an older API version, it still creates access-policy vaults until you update it, and it stops working after the retirement date.

VaultPay's rule: **RBAC only**, a vault per application per environment (so a service's identity can read its own secrets and nobody else's), and Azure Policy denying `enableRbacAuthorization: false`.

The escalation path, concretely: under access policies, a platform engineer with Contributor on `kv-payments-prod` can't read the processor key directly, but can add an access policy granting themselves "get secret", then read it. Under RBAC, Contributor manages the vault but grants no data access, and granting yourself Key Vault Secrets User needs a role that can write role assignments (Owner, User Access Administrator and a few others), which VaultPay hands out only through PIM, with approval.

#### Soft delete and purge protection

- **Soft delete** keeps deleted vaults and objects recoverable for a retention period (7 to 90 days, default 90). It's on for all vaults and can't be turned off for new ones.
- **Purge protection** stops anyone, including an Owner, from permanently purging a soft-deleted vault or object before the retention period ends. **Once on, it can't be turned off.** It's required by several Azure services before they'll use your vault for customer-managed keys.

Together they defend against a nasty scenario: an attacker (or a bad script) deletes your vault and purges it, and every database encrypted with a CMK from that vault becomes unreadable. With purge protection, the vault can be recovered.

```mermaid
stateDiagram-v2
  [*] --> Enabled: secret version created with exp date
  Enabled --> NearExpiry: about 30 days before exp, event raised
  NearExpiry --> Enabled: new version created by rotation
  Enabled --> Disabled: disabled during an incident
  Disabled --> Enabled: re-enabled after review
  Enabled --> SoftDeleted: deleted
  Disabled --> SoftDeleted: deleted
  SoftDeleted --> Enabled: recovered within retention
  SoftDeleted --> Purged: purge after retention, or earlier only without purge protection
  NearExpiry --> Expired: exp passes, no rotation
  Expired --> SoftDeleted: cleaned up
  Purged --> [*]
```

*Every secret version has a lifecycle. Expiry dates and near-expiry events turn "it expired on a Friday" into a ticket three weeks earlier.*

#### Rotation and near-expiry events

Rotation is where vaulted secrets usually fail. Key Vault helps in three ways:

- **Keys** support an **automatic rotation policy**: Key Vault generates a new key version on a schedule, and services using a versionless key URI (for CMK) pick it up.
- **Certificates** auto-renew from integrated CAs before expiry, by policy.
- **Secrets** can't rotate themselves, because Key Vault doesn't know how to create a new card-processor API key. Instead, Key Vault publishes **Event Grid events**, including `Microsoft.KeyVault.SecretNearExpiry` (raised ahead of the expiry date; documented as 30 days at the time of writing), `SecretExpired` and `SecretNewVersionCreated`. You subscribe a Function (or Logic App) that calls the third party's API to create a new credential, stores it as a new version, and later revokes the old one.

```mermaid
flowchart LR
  KV["Key Vault<br/>processor-api-key, exp set"] -->|"SecretNearExpiry"| EG["Event Grid system topic"]
  EG --> Fn["Rotation Function<br/>Managed Identity"]
  Fn -->|"create new key"| Vendor["Card processor API"]
  Fn -->|"set new version"| KV
  Fn -->|"after grace period,<br/>revoke old key"| Vendor
  App["Payments service<br/>Managed Identity"] -->|"read latest version,<br/>cache 5 minutes"| KV
  EG -->|"SecretExpired"| Alert["Alert to the owning team"]
  KV --> Logs["Diagnostic logs<br/>to Log Analytics"]
```

*Rotation runs in two phases (add the new credential, then revoke the old one after a grace period), so apps that cached the old value keep working until they refresh.*

The **dual-credential pattern** matters here. If the vendor allows two active keys, rotation is: create key B, store it, wait for all apps to pick it up, then revoke key A. If the vendor allows only one, rotation is an outage window, and that's a vendor risk to write down.

#### Worked example: the processor key's first automated rotation

1. Day 0: the key is stored with `exp` set 90 days ahead.
2. Day 60: `SecretNearExpiry` fires (documented as 30 days before expiry). The rotation Function asks the processor for key B and stores it as a new version.
3. Days 60 to 61: payments instances refresh their cached value within five minutes. Both keys work at the processor.
4. Day 61: the scheduled second phase revokes key A. Any instance still using A would now fail, so the grace period must exceed the longest cache.
5. Day 150: the cycle repeats for key B.

> **Boundary check:** Key Vault protects a secret at rest and controls who can fetch it. Once an app has read it, it's an ordinary string in memory, able to reach logs, crash dumps and error messages. Purge protection stops deletion, not a wrong value written as a new version (older versions stay retrievable for that reason).

**Edge cases and exceptions:**

- **Events arrive at least once.** Event Grid can deliver `SecretNearExpiry` twice. Without a check, the Function creates two vendor keys and stores both. Make rotation idempotent: skip if a version newer than the event already exists.
- **A deleted vault keeps its name.** With soft delete, a recreated vault with the same name fails until the old one is purged or recovered. Ephemeral environments need unique vault names.
- **Copies defeat rotation.** A secret pasted into an app setting at deploy time is a second copy that never rotates. Key Vault references or the configuration provider keep one source of truth.

> **Mini-challenge:** The card processor allows only one active key at a time. What does that do to the rotation design, and what do you tell Mukund?

<details><summary>Answer</summary>

Rotation becomes a short, planned outage: create the new key (which invalidates the old one), store it, and wait for every instance to refresh. Shorten the cache before the window, schedule it for low traffic, and have a rollback plan. Tell Mukund it's a vendor risk for the register, with a request to the processor for dual-key support, because the single-key design is theirs, not VaultPay's.

</details>

Apps should **read secrets by name without a version** (to get the latest) and **cache with a short TTL** (minutes), or use the Key Vault configuration provider with reload. Never copy a secret into an app setting at deploy time; that's a second copy with no rotation. App Service and Functions support **Key Vault references** in app settings, which resolve at runtime through the app's managed identity.

#### Network and monitoring

- **Private Endpoint** for every vault, with public network access disabled. Trusted Microsoft services bypass is needed only for specific scenarios (some CMK integrations); check the docs and keep it off otherwise. The network design is in [Chapter 5](#sec-zero-trust).
- **Diagnostic settings** sending `AuditEvent` logs to Log Analytics, with alerts on unusual volumes of `SecretGet`, on access from unexpected identities, and on any purge attempt.
- **Defender for Key Vault** (part of Defender for Cloud) for anomaly detection on access patterns; check the current plan names and pricing.

#### Managed HSM and Premium

- **Standard** vaults protect keys with software.
- **Premium** vaults can hold **HSM-protected keys** (FIPS 140 Level 3 validated hardware; check the docs for the current certificate level).
- **Managed HSM** is a separate, **single-tenant**, fully HSM-backed service with its own local RBAC and a **security domain** you hold, so Microsoft can't access the keys. It's for regulatory requirements that demand exclusive key control, and for high-volume cryptographic operations. It's considerably more expensive and operationally heavier (you must back up the security domain and its quorum of keys). VaultPay doesn't need it today; card data never touches its systems. If a QSA's scope ever pulled card data in, the conversation would start here.

```mermaid
flowchart TB
  Q1{"Is the material a<br/>cryptographic key?"} -->|"no, a secret or password"| Std["Key Vault Standard<br/>RBAC, Private Endpoint"]
  Q1 -->|"yes"| Q2{"Must keys be in<br/>validated HSMs?"}
  Q2 -->|"no"| Std
  Q2 -->|"yes"| Q3{"Need single-tenant<br/>exclusive key control?"}
  Q3 -->|"no"| Prem["Key Vault Premium<br/>HSM-protected keys"]
  Q3 -->|"yes"| MHSM["Managed HSM<br/>security domain you hold"]
  Std --> Note1["One vault per app<br/>per environment"]
  Prem --> Note1
```

*Most workloads stop at Standard. Premium is for HSM-backed CMK. Managed HSM is a compliance decision, not a default.*

> **Boundary check:** an HSM guarantees the key can't be exported, not that it can't be *used*. Any identity with the crypto role can still ask the HSM to decrypt or sign. The access control on who may call the key matters as much as the hardware it lives in.

### Secret scanning and push protection

Eliminating secrets reduces what can leak. Scanning catches what still does.

- **GitHub secret scanning** detects known secret formats from many providers (including Azure storage keys, service principal secrets and many SaaS tokens) in repository history, issues and pull requests. For public repositories, GitHub's **partner programme** also notifies the provider, which may revoke the token automatically; check which Azure secret types participate.
- **Push protection** blocks a push that contains a detected secret *before it lands*, showing the developer what was found. Developers can bypass with a reason, and bypasses are audited. This is the control that would have stopped Keshav's push at his terminal.
- For private repositories, these features are part of GitHub's paid security offering (sold as **GitHub Secret Protection** since 2025; check current packaging and pricing). For Azure Repos, **GitHub Advanced Security for Azure DevOps** offers secret scanning with push protection.
- **Custom patterns** catch VaultPay-specific formats, such as an internal API key prefix.
- **Pre-commit hooks** (for example gitleaks) catch secrets even earlier, but they run on developer machines and can be skipped, so treat them as a convenience, not a control.
- **Defender for Cloud DevOps security** can surface secret-scanning and code-scanning findings from GitHub and Azure DevOps in one place (check the current feature set; it has changed several times). The supply-chain side of this is in [Chapter 9](#sec-devsecops).

When a secret leaks, the order matters: **revoke first, then clean up**. Rewriting Git history to remove the secret is worth doing, but it doesn't un-leak anything: clones, forks, caches and scanners already have it.

> **Boundary check:** scanning only finds formats it recognises, and only where it looks: repositories, not wikis, chat or screenshots. Month 2's alert also proves the other half: a detection that reaches an unowned mailbox is the same as no detection. Route alerts to an on-call queue. The pipeline side of push protection, and the replayed week-1 push, are in [Chapter 9's secret scanning section](#sec-devsecops/h-secret-scanning-and-push-protection).

```mermaid
quadrantChart
  title VaultPay secret classes, likelihood of leak vs blast radius
  x-axis Low likelihood of leak --> High likelihood of leak
  y-axis Small blast radius --> Large blast radius
  quadrant-1 Eliminate first
  quadrant-2 Guard closely
  quadrant-3 Monitor
  quadrant-4 Reduce exposure
  Shared SQL login: [0.85, 0.9]
  Storage account keys: [0.75, 0.8]
  Pipeline client secrets: [0.7, 0.85]
  Service Bus SAS: [0.65, 0.55]
  Cosmos DB keys: [0.55, 0.75]
  Card processor API key: [0.3, 0.8]
  Webhook signing secrets: [0.4, 0.35]
  SMS provider key: [0.45, 0.25]
```

*The top-right quadrant was VaultPay's month-2 plan: every secret there was eliminated or federated within six weeks.*

> 🔗 **Deep dive:** AI coding agents are a new source of leaked secrets (they read `.env` files and paste values into prompts or commits). The controls are in [Secrets exposure: where agents find keys](#agentic-security/h-secrets-exposure-where-agents-find-keys) and [Security and secret scanning in the loop](#agentic-testing-review/h-security-and-secret-scanning-in-the-loop) in the Agentic SDLC track.

```mermaid
mindmap
  root((Zero-secret workloads))
    Eliminate
      Managed identity per service
      Entra auth to SQL Storage Service Bus Cosmos
      Local auth disabled
    Federate
      GitHub Actions OIDC
      Azure Pipelines service connections
      AKS Workload ID
      Managed identity as FIC
    Vault
      Key Vault with RBAC
      Soft delete and purge protection
      Expiry and near-expiry events
      Rotation Functions
      Managed HSM when required
    Detect
      Secret scanning
      Push protection
      Log and image scanning
      Revoke first
```

*Four verbs, in this order.*

## Boundaries, trade-offs and traps

### When to use it

- **Managed identity** for every Azure-hosted workload calling any Azure service that accepts Entra tokens. Trust boundary: workload to Azure control or data plane. Compliance trigger: SOC 2 CC6.1 and CC6.6, PCI DSS requirement 8 (unique IDs for system components) and requirement 3/4 (protection of authentication data).
- **User-assigned** when the resource is recreated often, when you need roles in place before deployment, when you need a federated credential, or when several instances of the *same* service share an identity (scale set, slots).
- **Workload identity federation** for CI/CD (GitHub Actions, Azure Pipelines), AKS pods, workloads in other clouds, and cross-tenant calls.
- **Key Vault** for third-party secrets, certificates and customer-managed keys. **Managed HSM** only when a regulator or contract requires single-tenant HSM control.
- **Push protection** on every repository, public or private, from day one.

### When NOT to use it

- **Don't vault what you can eliminate.** Moving an Azure Storage key into Key Vault is better than leaving it in a pipeline, but it's still a key. Turn on RBAC and switch shared-key access off.
- **Don't build mTLS between services where managed identity suffices.** Running your own internal CA and certificate distribution to authenticate service-to-Azure-service calls is over-engineering when the Azure service accepts Entra tokens. mTLS has a place (service mesh traffic encryption, some partner connections), but not as a substitute for a token the platform already issues.
- **Don't share one identity across services** to save effort. It recreates the shared-login problem.
- **Don't use `DefaultAzureCredential` in production** without restricting it. Its strength (it works everywhere) is its weakness (you can't tell which credential it used).
- **Don't use the deprecated AKS pod-managed identity.** Use Workload ID.
- **Don't keep using a Key Vault access-policy template** after the 2026-02-01 API change; and plan for older control-plane API versions retiring on 27 February 2027.

### Hard boundaries and security traps

- **A managed identity is only as safe as its roles.** Contributor at subscription scope on a web app's identity means any code execution bug in that app is a subscription compromise. Scope roles to the specific resource (the queue, the container, the database) with data-plane roles.
- **Anyone who can deploy code to the resource can use its identity.** Deployment rights (to App Service, to a Function, to an AKS namespace) are now effectively credential rights. Protect them accordingly.
- **SSRF reaches identity endpoints.** IMDS's `Metadata` header and the App Service identity header are mitigations, not guarantees. Validate and restrict outbound fetches of user-supplied URLs.
- **Role assignment propagation is slow and token caching is long.** Grant before deploy; isolate the workload in an incident rather than relying on role removal alone.
- **Federated subjects that are too broad.** A subject for a branch anyone can push, or a Kubernetes service account anyone can bind, gives away the identity. Bind to protected environments and locked-down namespaces.
- **Kubernetes Secrets are base64, not encryption.** Use the Secrets Store CSI driver with Key Vault (with rotation via `--enable-secret-rotation`, default poll every 2 minutes), or better, have the pod call Key Vault directly with workload identity.
- **Local auth left on.** Managed identity in the code with shared keys still enabled on the service means a leaked key still works. The control is `disableLocalAuth`, `allowSharedKeyAccess: false` and Entra-only SQL, enforced by Azure Policy.
- **Purge protection is one-way.** Turn it on deliberately; you can't undo it, and soft-deleted vault names stay reserved for the retention period.
- **Secrets in logs.** Debug logging of HTTP headers or environment variables prints tokens and secrets. Scrub logs, and never echo variables in pipelines.

> **How to choose:** for every credential, ask "does the target accept an Entra token?" If yes, use a managed identity (user-assigned, one per service per environment) and turn off local auth. If the caller runs outside Azure but speaks OIDC, federate. Only what's left goes into Key Vault, with an owner, an expiry and a rotation path. And put push protection in front of every repository, because the last secret always finds a way out.

> **Mini-challenge:** For each, choose eliminate, federate, vault or delete: (a) a Service Bus SAS string in the ledger service, (b) a client secret used by Azure Pipelines to deploy, (c) a partner's SFTP password, (d) a Storage key nobody can link to any caller.

<details><summary>Answer</summary>

(a) Eliminate: managed identity with Data Sender or Receiver on the topic, then local auth off. (b) Federate: convert the service connection to workload identity federation. (c) Vault: SFTP to a partner can't take an Entra token, so it goes in Key Vault with an owner, an expiry and a rotation path agreed with the partner. (d) Delete, after a scream test, and switch shared key access off so it can't be revived.

</details>

## Templates, policies and threat models

### Template 1: the secret inventory and disposition register

Every secret gets one row. "Disposition" is one of **eliminate**, **federate**, **vault** or **delete**. VaultPay's register had 140 rows; a sample:

| ID | Secret | Where found | Used by | Owner | Disposition | Replacement | Target date | Status |
|---|---|---|---|---|---|---|---|---|
| S-001 | `svc_settlement` SQL password | 9 app configs, 1 public repo | 9 services | Revati Dixit | Eliminate | 9 user-assigned identities, contained users, Entra-only auth | Week 2 | Done |
| S-014 | Receipts Storage account key | Variable group, 2 GitHub secrets, K8s Secret, `.env` | Receipts, export job | Keshav Nanda | Eliminate | `id-receipts-prod` with Blob Data Contributor on one container; shared key off | Week 3 | Done |
| S-052 | Payments topic SAS | App settings | Payments, ledger | Revati Dixit | Eliminate | Data Sender and Data Receiver per topic; local auth off | Week 3 | Done |
| S-071 | `sp-deploy-prod` client secret | Azure DevOps variable group | Release pipeline | Platform team | Federate | Service connection converted to workload identity federation | Week 1 | Done |
| S-083 | GitHub Actions `AZURE_CREDENTIALS` | 6 repos | Deploy workflows | Platform team | Federate | `id-deploy-*-prod` with environment-bound FICs | Week 2 | Done |
| S-101 | Card processor API key | App settings | Payments | Revati Dixit | Vault | `kv-payments-prod`, exp 90 days, near-expiry rotation Function | Week 4 | Done |
| S-118 | Partner webhook signing secret | App settings | Webhooks | Revati Dixit | Vault | `kv-webhooks-prod`, dual-secret verification during rotation | Week 5 | Done |
| S-131 | Old reporting tool password | Variable group | Nothing found | Unknown | Delete | Revoked at source after 14-day scream test | Week 2 | Done |

The disposition summary Usha put in the SOC 2 evidence pack:

| Disposition | Count | Evidence |
|---|---|---|
| Eliminated with managed identity, local auth disabled | 86 | Azure Policy compliance report: shared key, SAS and SQL auth disabled |
| Federated (no stored credential) | 14 | Service connection and FIC inventory; zero client secrets on deployment identities |
| Vaulted with owner, expiry and rotation | 31 | Key Vault inventory with `exp` set on every secret; rotation runbooks |
| Deleted and revoked | 9 | Revocation tickets |
| **Total** | **140** | |

### Template 2: role assignment matrix (data plane, per service, per environment)

| Identity | Resource | Role | Scope | Why |
|---|---|---|---|---|
| `id-settlement-prod` | Azure SQL `settlement` | `db_datareader`, `EXECUTE` on schema `settle` | Database | Reads ledgers, runs settlement procedures |
| `id-settlement-prod` | Service Bus `sbns-vaultpay-prod` | Azure Service Bus Data Sender | Topic `settlements` | Publishes settlement events |
| `id-receipts-prod` | Storage `stvpreceipts` | Storage Blob Data Contributor | Container `receipts` | Writes and reads receipt images |
| `id-receipt-export-prod` | Storage `stvpreceipts` | Storage Blob Data Reader with ABAC condition | Container `receipts` | Reads only tagged merchant's blobs |
| `id-payments-prod` | Key Vault `kv-payments-prod` | Key Vault Secrets User | Vault | Reads the card processor key |
| `id-rotation-prod` | Key Vault `kv-payments-prod` | Key Vault Secrets Officer | Secret `processor-api-key` | Writes new versions during rotation |
| `id-deploy-settlement-prod` | Container App `ca-settlement-prod` | Custom role: update revisions only | Resource | Deploys from the `production` environment only |
| Humans (on-call) | Key Vault `kv-payments-prod` | Key Vault Secrets Officer via PIM | Vault, 2 hours, approval | Break-glass rotation |

Rules: no **Owner**, **Contributor** or **User Access Administrator** on any workload identity; data roles at the narrowest scope the service supports; humans only through PIM. The Azure RBAC mechanics are in [RBAC in one page](#az-governance-policy/h-rbac-in-one-page).

### Template 3: Key Vault standard

| Setting | Standard | Enforced by |
|---|---|---|
| Vault granularity | One per application per environment | Subscription vending and IaC modules |
| Permission model | Azure RBAC (`enableRbacAuthorization: true`) | Azure Policy deny; default from API 2026-02-01 |
| Control-plane API version in IaC | 2026-02-01 or later | Module pinning; pre-2026-02-01 versions retire 27 February 2027 |
| Soft delete retention | 90 days | Default |
| Purge protection | On | Azure Policy deny if off |
| Public network access | Disabled; Private Endpoint in the spoke | Azure Policy deny |
| Secret expiry | `exp` set on every secret (max 1 year; 90 days for high-risk) | Azure Policy audit; rotation register |
| Near-expiry handling | Event Grid subscription to the owning team's Function or alert | IaC module |
| Logging | `AuditEvent` to Log Analytics, 1 year retention | Policy deployIfNotExists |
| Human access | PIM-eligible Secrets Officer; no standing data access | Access reviews every quarter |
| Keys for CMK | Premium (HSM-backed) with automatic rotation policy | Per workload decision |

### Template 4: STRIDE for workload identity

| Threat | VaultPay example | Control |
|---|---|---|
| **S**poofing | A leaked SQL password lets an outsider log in as `svc_settlement` | Entra-only auth; managed identity; no passwords exist |
| **S**poofing | A feature-branch workflow matches a production FIC | Subject bound to the protected `production` environment |
| **T**ampering | A pipeline with Contributor rewrites the Key Vault network rules | Deployment identity has a custom role without `Microsoft.KeyVault/vaults/write` |
| **R**epudiation | "Which service deleted those blobs?" with a shared key | One identity per service; Storage logs show the `oid` |
| **I**nformation disclosure | SSRF in the receipt fetcher requests IMDS | Fetcher blocks link-local and private ranges; never forwards user headers; least-privilege roles |
| **I**nformation disclosure | Kubernetes Secret with a base64 storage key in a Helm chart | No keys exist; pods use Workload ID to reach Key Vault |
| **D**enial of service | Rotating a shared password breaks nine services | No shared credentials; dual-version rotation for vaulted secrets |
| **D**enial of service | An attacker deletes and purges the CMK vault | Purge protection; resource lock; delete alerts |
| **E**levation of privilege | Contributor on a vault edits access policies to read secrets | RBAC model only; Contributor doesn't grant data access |
| **E**levation of privilege | Anyone who can deploy to the Function app uses its identity | Deployment rights restricted and federated; PR review; environment approvals |

### Template 5: leaked-secret runbook

1. **Revoke or rotate at the source, now.** Don't wait to confirm exploitation. If rotation breaks consumers, that's the cost of the shared credential; take it.
2. **Find every place the secret worked.** Check sign-in logs, SQL audit, Storage logs and Key Vault logs from the moment of exposure (not from the moment of discovery).
3. **Contain.** Block the source IPs if known, disable the identity or login, isolate affected workloads.
4. **Scope the data.** What could the secret reach, and what did it reach? Preserve logs as evidence.
5. **Notify.** Mukund decides on security incident status; Usha runs the regulatory and contractual notification assessment. The breach-communication process is in [Chapter 9](#sec-devsecops).
6. **Clean up the repository** (history rewrite, cache purge requests) *after* revocation.
7. **Fix the class, not the instance.** Which disposition (eliminate, federate, vault) applies? Add the pattern to push protection's custom patterns. Write it into the register.
8. **Blameless review** within five working days.

## Microsoft Entra and Azure implementation

### 1. C#: one credential, every data service

The service chooses its credential once, at start-up. Production uses the user-assigned identity explicitly; development uses the developer's Azure CLI login. Shape notes: `ManagedIdentityId` is available in recent `Azure.Identity` versions; older versions take the client ID as a string (`new ManagedIdentityCredential(clientId)`).

```csharp
using Azure.Core;
using Azure.Identity;
using Microsoft.Extensions.Azure;
using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);

TokenCredential credential = builder.Environment.IsDevelopment()
    ? new AzureCliCredential()
    : new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(
            builder.Configuration["Identity:ClientId"]
            ?? throw new InvalidOperationException("Identity:ClientId is required in production.")));

// Azure SDK clients: Blob, Service Bus, Key Vault, Cosmos DB. No keys anywhere.
builder.Services.AddAzureClients(clients =>
{
    clients.UseCredential(credential);
    clients.AddBlobServiceClient(new Uri(builder.Configuration["Storage:ReceiptsEndpoint"]!));
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]!);
    clients.AddSecretClient(new Uri(builder.Configuration["KeyVault:Uri"]!));
});

builder.Services.AddSingleton(_ => new Microsoft.Azure.Cosmos.CosmosClient(
    builder.Configuration["Cosmos:Endpoint"]!, credential,
    new Microsoft.Azure.Cosmos.CosmosClientOptions { ApplicationName = "vaultpay-settlement" }));

// Key Vault as a configuration source, with reload so rotated secrets are picked up.
builder.Configuration.AddAzureKeyVault(
    new Uri(builder.Configuration["KeyVault:Uri"]!),
    credential,
    new Azure.Extensions.AspNetCore.Configuration.Secrets.AzureKeyVaultConfigurationOptions
    {
        ReloadInterval = TimeSpan.FromMinutes(5)
    });

// Azure SQL: the same credential, via the access token callback (Microsoft.Data.SqlClient 5.2 or later).
builder.Services.AddScoped(_ =>
{
    var connection = new SqlConnection(builder.Configuration.GetConnectionString("Settlement"));
    connection.AccessTokenCallback = async (_, cancellationToken) =>
    {
        var token = await credential.GetTokenAsync(
            new TokenRequestContext(new[] { "https://database.windows.net/.default" }),
            cancellationToken);
        return new SqlAuthenticationToken(token.Token, token.ExpiresOn);
    };
    return connection;
});

var app = builder.Build();
app.Run();
```

The configuration file now contains **no secrets**, and it's safe to commit:

```json
{
  "Identity": { "ClientId": "7d2b1c4e-0000-4000-8000-0000000000aa" },
  "ConnectionStrings": {
    "Settlement": "Server=tcp:sql-vaultpay-settle.database.windows.net,1433;Database=settlement;Encrypt=True;"
  },
  "Storage": { "ReceiptsEndpoint": "https://stvpreceipts.blob.core.windows.net" },
  "ServiceBus": { "Namespace": "sbns-vaultpay-prod.servicebus.windows.net" },
  "KeyVault": { "Uri": "https://kv-settlement-prod.vault.azure.net/" },
  "Cosmos": { "Endpoint": "https://cosmos-vaultpay-prod.documents.azure.com:443/" }
}
```

If you use EF Core and prefer connection-string-only configuration, `Authentication=Active Directory Managed Identity;User Id=<client-id>` in the connection string does the same thing through the driver's own managed identity support. The callback version keeps one credential object for the whole service, which makes "how does this service authenticate?" a one-line answer.

Using the clients:

```csharp
public sealed class SettlementPublisher(ServiceBusClient bus, BlobServiceClient blobs)
{
    private readonly ServiceBusSender _sender = bus.CreateSender("settlements");

    public async Task PublishAsync(Settlement s, CancellationToken ct)
    {
        // Data Sender on the topic is the only permission this needs.
        await _sender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(s))
        {
            MessageId = s.Id,              // idempotency for consumers
            Subject = "settlement.completed"
        }, ct);
    }

    public async Task<Stream> OpenReceiptAsync(string merchantId, string receiptId, CancellationToken ct)
    {
        var blob = blobs.GetBlobContainerClient("receipts").GetBlobClient($"{merchantId}/{receiptId}.jpg");
        var response = await blob.DownloadStreamingAsync(cancellationToken: ct);
        return response.Value.Content;
    }
}
```

### 2. Azure SQL: contained users for each identity

Run once per database by an Entra admin (a PIM-activated member of the SQL admin group), ideally from a deployment script:

```sql
-- The name is the managed identity's display name. Entra resolves it to the oid.
CREATE USER [id-settlement-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-settlement-prod];
GRANT EXECUTE ON SCHEMA::settle TO [id-settlement-prod];

-- No db_owner, no db_datawriter on everything. Write through procedures in the settle schema.

-- After all nine services are migrated, the old login goes.
DROP USER IF EXISTS [svc_settlement];
```

Then turn on **Microsoft Entra-only authentication** on the server (in Bicep below), which disables SQL logins entirely.

### 3. Bicep: user-assigned identity, role assignments and local auth off

```bicep
@description('Service name, for example settlement')
param service string
param env string = 'prod'
param location string = resourceGroup().location
param serviceBusNamespaceName string
param storageAccountName string
param keyVaultName string

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-${service}-${env}'
  location: location
}

// Service Bus: local (SAS) auth off, Data Sender on one topic only.
resource sb 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' existing = {
  name: serviceBusNamespaceName
}

resource topic 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' existing = {
  parent: sb
  name: 'settlements'
}

var roles = {
  serviceBusDataSender: '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39'
  storageBlobDataContributor: 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'
  keyVaultSecretsUser: '4633458b-17de-408a-b874-0445c86b69e6'
}
// Role definition IDs: check them against the built-in roles reference before use.

resource sendOnTopic 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(topic.id, identity.id, roles.serviceBusDataSender)
  scope: topic
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.serviceBusDataSender)
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// Storage: shared key off, Entra only, contributor on one container.
resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: storageAccountName
}

resource receipts 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' existing = {
  name: '${storageAccountName}/default/receipts'
}

resource blobOnContainer 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(receipts.id, identity.id, roles.storageBlobDataContributor)
  scope: receipts
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.storageBlobDataContributor)
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

// Key Vault: Secrets User on this service's own vault.
resource kv 'Microsoft.KeyVault/vaults@2026-02-01' existing = {
  name: keyVaultName
}

resource kvSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, identity.id, roles.keyVaultSecretsUser)
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roles.keyVaultSecretsUser)
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output clientId string = identity.properties.clientId
output principalId string = identity.properties.principalId
```

The namespaces, accounts and servers themselves are created by the platform module with local auth off. The relevant properties (shape only — check each provider's API reference):

```bicep
// Service Bus namespace
properties: {
  disableLocalAuth: true
  publicNetworkAccess: 'Disabled'
  minimumTlsVersion: '1.2'
}

// Storage account
properties: {
  allowSharedKeyAccess: false
  defaultToOAuthAuthentication: true
  allowBlobPublicAccess: false
  publicNetworkAccess: 'Disabled'
  minimumTlsVersion: 'TLS1_2'
}

// Cosmos DB account
properties: {
  disableLocalAuth: true
  publicNetworkAccess: 'Disabled'
}

// Azure SQL logical server: Entra admin group, Entra-only authentication
properties: {
  administrators: {
    administratorType: 'ActiveDirectory'
    principalType: 'Group'
    login: 'sg-sql-admins-prod'
    sid: sqlAdminGroupObjectId
    tenantId: subscription().tenantId
    azureADOnlyAuthentication: true
  }
  publicNetworkAccess: 'Disabled'
  minimalTlsVersion: '1.2'
}
```

Cosmos DB data access uses its **own** role assignments (`Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments`), with built-in data roles such as "Cosmos DB Built-in Data Contributor"; an Azure RBAC role assignment on the account doesn't grant data access. Check the Cosmos DB RBAC docs for the role IDs and scopes.

### 4. Bicep: the Key Vault itself

```bicep
param name string
param location string = resourceGroup().location
param peSubnetId string
param privateDnsZoneId string   // privatelink.vaultcore.azure.net, owned by the hub
param logAnalyticsWorkspaceId string

resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = {
  name: name
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true        // the default from 2026-02-01; set it anyway, explicitly
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true           // one-way: cannot be turned off
    publicNetworkAccess: 'Disabled'
    networkAcls: {
      defaultAction: 'Deny'
      bypass: 'None'                      // AzureServices only where a CMK integration needs it
    }
  }
}

resource pe 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: 'pe-${name}'
  location: location
  properties: {
    subnet: { id: peSubnetId }
    privateLinkServiceConnections: [
      {
        name: 'vault'
        properties: {
          privateLinkServiceId: kv.id
          groupIds: [ 'vault' ]
        }
      }
    ]
  }
}

resource peDns 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: pe
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      { name: 'vault', properties: { privateDnsZoneId: privateDnsZoneId } }
    ]
  }
}

resource diag 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name: 'to-law'
  scope: kv
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [ { categoryGroup: 'audit', enabled: true } ]
  }
}

resource noDelete 'Microsoft.Authorization/locks@2020-05-01' = {
  name: 'no-delete'
  scope: kv
  properties: { level: 'CanNotDelete', notes: 'Holds CMKs and payment secrets.' }
}

output uri string = kv.properties.vaultUri
```

If your Bicep CLI doesn't yet know the `2026-02-01` type, it warns and still deploys; the important part is setting `enableRbacAuthorization: true` explicitly so behaviour doesn't depend on the API version's default. Private DNS zone placement (hub vs spoke) is covered in [Private endpoints and DNS](#az-private-endpoints-dns) in the Azure Infrastructure track, summarised in [Private endpoints vs service endpoints](#az-cheatsheet/h-private-endpoints-vs-service-endpoints).

### 5. Near-expiry events to a rotation Function

```bicep
param keyVaultId string
param rotationFunctionId string   // resource ID of the function, not the app

resource topic 'Microsoft.EventGrid/systemTopics@2024-06-01-preview' = {
  name: 'evgt-${last(split(keyVaultId, '/'))}'
  location: resourceGroup().location
  properties: {
    source: keyVaultId
    topicType: 'Microsoft.KeyVault.vaults'
  }
}

resource sub 'Microsoft.EventGrid/systemTopics/eventSubscriptions@2024-06-01-preview' = {
  parent: topic
  name: 'secret-rotation'
  properties: {
    destination: {
      endpointType: 'AzureFunction'
      properties: { resourceId: rotationFunctionId }
    }
    filter: {
      includedEventTypes: [
        'Microsoft.KeyVault.SecretNearExpiry'
        'Microsoft.KeyVault.SecretExpired'
      ]
    }
  }
}
```

The Function (isolated worker), with its own managed identity holding **Key Vault Secrets Officer** on the one secret it rotates:

```csharp
public sealed class RotateProcessorKey(SecretClient secrets, IProcessorKeyApi processor, ILogger<RotateProcessorKey> log)
{
    [Function(nameof(RotateProcessorKey))]
    public async Task Run([EventGridTrigger] EventGridEvent evt, CancellationToken ct)
    {
        var data = evt.Data.ToObjectFromJson<KeyVaultSecretEventData>();
        if (data.ObjectName != "processor-api-key") return;

        // Phase 1: create a new credential at the vendor and store it as a new version.
        var newKey = await processor.CreateKeyAsync(label: $"vaultpay-{DateTime.UtcNow:yyyyMMdd}", ct);
        var secret = new KeyVaultSecret("processor-api-key", newKey.Value)
        {
            Properties =
            {
                ExpiresOn = DateTimeOffset.UtcNow.AddDays(90),
                ContentType = "text/plain",
                Tags = { ["vendorKeyId"] = newKey.Id, ["owner"] = "payments" }
            }
        };
        await secrets.SetSecretAsync(secret, ct);
        log.LogInformation("Stored new processor key version {KeyId}", newKey.Id);

        // Phase 2 is scheduled, not immediate: revoke the previous vendor key after
        // the apps' cache TTL plus a margin (for example 24 hours), via a durable timer or a queue message.
    }

    private sealed record KeyVaultSecretEventData(string ObjectName, string VaultName, string Version);
}
```

Never log the secret value. The log line records the vendor's key ID, not the key. The Function above assumes one event per rotation. Event Grid delivers at least once, so in production check the secret's current version and tags first, and skip if a key newer than the event's version already exists.

### 6. GitHub Actions: federated credential setup

Bootstrap, run once by the platform team (shape only — check `az identity federated-credential` flags for your CLI version):

```bash
RG=rg-settlement-prod
ID=id-deploy-settlement-prod
APP_SCOPE=$(az containerapp show -g $RG -n ca-settlement-prod --query id -o tsv)

az identity create --resource-group $RG --name $ID
CLIENT_ID=$(az identity show -g $RG -n $ID --query clientId -o tsv)
PRINCIPAL_ID=$(az identity show -g $RG -n $ID --query principalId -o tsv)

# Trust GitHub's OIDC tokens, only for the protected production environment of one repo.
az identity federated-credential create \
  --resource-group $RG \
  --identity-name $ID \
  --name gh-settlement-production \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:vaultpay/settlement:environment:production \
  --audiences api://AzureADTokenExchange

# Narrow role: a custom role that can update Container App revisions, on that one app.
az role assignment create \
  --assignee-object-id $PRINCIPAL_ID \
  --assignee-principal-type ServicePrincipal \
  --role "VaultPay Container App Deployer" \
  --scope $APP_SCOPE

# Three non-secret identifiers, stored as variables (not secrets) on the GitHub environment.
gh variable set AZURE_CLIENT_ID --env production --body "$CLIENT_ID" --repo vaultpay/settlement
gh variable set AZURE_TENANT_ID --env production --body "$(az account show --query tenantId -o tsv)" --repo vaultpay/settlement
gh variable set AZURE_SUBSCRIPTION_ID --env production --body "$(az account show --query id -o tsv)" --repo vaultpay/settlement
```

The workflow:

```yaml
name: deploy-settlement
on:
  push:
    branches: [ main ]

permissions:
  id-token: write     # lets the job request a GitHub OIDC token
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production        # required reviewers; FIC subject matches only this
    steps:
      - uses: actions/checkout@v4

      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}

      - name: Deploy new revision
        run: |
          az containerapp update \
            --resource-group rg-settlement-prod \
            --name ca-settlement-prod \
            --image acrvaultpay.azurecr.io/settlement:${{ github.sha }}
```

There's no `AZURE_CREDENTIALS` secret, no `client-secret`, nothing to expire. Pin third-party actions to a full commit SHA in production workflows (supply-chain hygiene is in [Chapter 9](#sec-devsecops)).

### 7. AKS: Workload ID for a pod

```bash
az aks update -g rg-aks-prod -n aks-vaultpay-prod --enable-oidc-issuer --enable-workload-identity
ISSUER=$(az aks show -g rg-aks-prod -n aks-vaultpay-prod --query oidcIssuerProfile.issuerUrl -o tsv)

az identity federated-credential create \
  --resource-group rg-settlement-prod \
  --identity-name id-settlement-prod \
  --name aks-settlement-api \
  --issuer "$ISSUER" \
  --subject system:serviceaccount:settlement:settlement-api \
  --audiences api://AzureADTokenExchange
```

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: settlement-api
  namespace: settlement
  annotations:
    azure.workload.identity/client-id: "7d2b1c4e-0000-4000-8000-0000000000aa"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: settlement-api
  namespace: settlement
spec:
  replicas: 3
  selector:
    matchLabels: { app: settlement-api }
  template:
    metadata:
      labels:
        app: settlement-api
        azure.workload.identity/use: "true"   # the webhook injects env vars and the token volume
    spec:
      serviceAccountName: settlement-api
      automountServiceAccountToken: false
      containers:
        - name: api
          image: acrvaultpay.azurecr.io/settlement:1.42.0
          securityContext:
            runAsNonRoot: true
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
```

In the pod, the C# code uses `new WorkloadIdentityCredential()` (it reads the injected `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_FEDERATED_TOKEN_FILE`), in place of `ManagedIdentityCredential`. Check the docs for whether `automountServiceAccountToken: false` interacts with your workload identity version; the projected token is mounted separately by the webhook.

### 8. Azure Policy: keep it secretless

Assign built-in policies at the landing-zone management group, with **deny** for new resources. The display names below are approximate; search the built-in definitions for the current names and IDs.

| Policy (approximate display name) | Effect |
|---|---|
| Storage accounts should prevent shared key access | Deny |
| Azure SQL Database should have Microsoft Entra-only authentication enabled | Deny |
| Service Bus namespaces should have local authentication methods disabled | Deny |
| Cosmos DB database accounts should have local authentication methods disabled | Deny |
| Event Hub namespaces should have local authentication methods disabled | Deny |
| Azure Key Vault should use RBAC permission model | Deny |
| Key vaults should have deletion protection enabled | Deny |
| Azure Key Vault should disable public network access | Deny |
| Key Vault secrets should have an expiration date | Audit |

The policy-as-code mechanics, including remediation with a managed identity, are in [deployIfNotExists and modify: remediation with a managed identity](#az-governance-policy/h-deployifnotexists-and-modify-remediation-with-a-managed-identity), and the governance operating model in [Policy as code: rules in a repository, with a pipeline](#ea-governance/h-policy-as-code-rules-in-a-repository-with-a-pipeline).

### Security checklist

- [ ] Every Azure-hosted service has its own user-assigned managed identity per environment; no shared identities across services.
- [ ] Production code uses an explicit `ManagedIdentityCredential` (or `WorkloadIdentityCredential` on AKS); `DefaultAzureCredential` is restricted or used only in development.
- [ ] Role assignments are data-plane roles at the narrowest scope (topic, container, database, vault); no Owner or Contributor on workload identities.
- [ ] Role assignments are created in IaC before the workload deploys.
- [ ] SQL Entra-only authentication, Storage shared key off, Service Bus, Event Hubs and Cosmos DB local auth off, enforced by Azure Policy deny.
- [ ] All CI/CD uses workload identity federation; zero client secrets on deployment identities; subjects bound to protected environments.
- [ ] AKS uses Workload ID; no pod-managed identity; no keys in Kubernetes Secrets.
- [ ] Key Vaults: RBAC model, purge protection, private endpoint, public access off, one vault per app per environment, audit logs to Log Analytics.
- [ ] IaC uses Key Vault control-plane API 2026-02-01 or later (older versions retire 27 February 2027).
- [ ] Every vaulted secret has an owner, an `exp` date and a rotation path; near-expiry events reach the owning team.
- [ ] Apps read secrets by name with short caching or Key Vault references; no secret copied into app settings at deploy time.
- [ ] Secret scanning and push protection are on for every repository, with custom patterns for internal formats; alerts route to an owned queue, not a shared mailbox.
- [ ] Outbound fetches of user-supplied URLs block link-local and private ranges (IMDS and identity endpoints).
- [ ] The leaked-secret runbook exists, starts with "revoke", and has been rehearsed.

## War stories

> **War story:** *The 403 that fixed itself.* A team deployed a new Function with a system-assigned identity, then added its Storage role assignment in the next pipeline stage. The first requests failed with 403; an engineer spent two hours checking firewall rules and SAS settings. By the time they'd opened a support ticket, it worked. The first token had been issued and cached before the role assignment existed and had propagated. **Lesson:** create user-assigned identities and their role assignments first, deploy the app second, and don't debug a fresh 403 for an hour before waiting ten minutes.

> **War story:** *One identity to rule them all.* A company created a single user-assigned identity, `id-platform`, and attached it to 30 Function apps "to keep it simple". It had Contributor on two subscriptions because one app needed to restart VMs. A dependency vulnerability gave an attacker code execution in a low-value webhook Function; with `id-platform`'s token, they listed storage account keys and read everything. **Lesson:** an identity's blast radius is the union of every permission anyone ever needed. One identity per service, data-plane roles only, and nothing that can list keys.

> **War story:** *The vault that was deleted twice.* During a cost clean-up, an engineer's script deleted an "unused" resource group that contained the Key Vault holding customer-managed keys for three Storage accounts. Soft delete was on; purge protection was on. The vault was recovered within the hour and the Storage accounts never noticed. A week later, a test environment without purge protection suffered the same script, and its vault was purged by a follow-up step: the test data was gone for good. **Lesson:** purge protection and delete locks cost nothing until the day they're priceless.

## Interview corner

**Q1. System-assigned vs user-assigned managed identity: which do you choose, and why?**

System-assigned is tied to one resource's lifecycle: created with it, deleted with it, can't be shared, can't hold federated credentials. User-assigned is a standalone resource: you can create it and grant its roles before the app exists, it survives redeployments, it can be attached to several instances of the same service, and it can carry federated credentials for AKS or CI. I default to user-assigned, one per service per environment, created in IaC with its role assignments, and allow system-assigned for simple single-resource cases. I never share one identity across different services, because its blast radius becomes the union of all their permissions.

**Q2. How does code on a VM get a managed identity token, and why does that matter for SSRF?**

The code calls the Instance Metadata Service at `169.254.169.254`, path `/metadata/identity/oauth2/token`, with the target resource and, for a user-assigned identity, its client ID. IMDS requires the `Metadata: true` header and rejects requests with `X-Forwarded-For`, which stops naive SSRF (where an attacker makes your server fetch a URL) from retrieving the token. On App Service, Functions and Container Apps the equivalent is a local identity endpoint plus a secret header from environment variables. Mitigations aren't guarantees, so any feature fetching user-supplied URLs must block link-local and private ranges, and the identity must have least-privilege roles.

**Q3. Why not just use DefaultAzureCredential everywhere?**

It's ideal for development because the same code works with a developer login and in Azure. In production it's a chain that tries several credential types in order, so a leftover environment variable (say, a client secret) can silently make the app authenticate as a different, more privileged principal; the probing adds latency; and "how does this service authenticate?" has no single answer. I use an explicit `ManagedIdentityCredential` with the user-assigned client ID in production (or `WorkloadIdentityCredential` on AKS), and a developer credential locally, chosen at start-up by environment.

**Q4. Explain workload identity federation for GitHub Actions to someone who's used client secrets.**

Instead of storing a client secret in GitHub, you put a federated identity credential on a user-assigned managed identity (or an app registration) that says "trust tokens issued by `token.actions.githubusercontent.com` with subject `repo:org/repo:environment:production` and audience `api://AzureADTokenExchange`". The job, with `id-token: write`, asks GitHub for a short-lived signed JWT, then exchanges it at Entra's token endpoint as a client assertion in a client credentials grant. Entra checks the issuer's signature and the exact subject, and returns a short-lived Azure token. Nothing is stored in GitHub except non-secret IDs, nothing expires on a Friday, and binding to a protected environment means only approved jobs match.

**Q5. A developer pushes a storage account key to a public repo. Walk me through the first hour, and the fix.**

First, rotate the key immediately, before investigating; I accept the outage that may cause. Then check Storage logs from the moment of the push for access by unknown callers, contain (disable public access, block IPs), and scope what data was reachable. Open an incident so compliance can assess notification duties. Only then clean up the repository history. The real fix is the class: switch the app to a managed identity with a data-plane role on one container, set `allowSharedKeyAccess: false` so keys stop working entirely, enforce it with Azure Policy, and turn on push protection so the next one is blocked at `git push`. And the review is blameless: the system let a key exist where a developer could copy it.

## Check your understanding

1. **Why does turning off local auth matter if the code already uses a managed identity?**

<details><summary>Answer</summary>

While keys still work, every leaked copy is still a way in. Local auth off makes leaked keys worthless.

</details>

2. **What happens to role assignments when a system-assigned identity's resource is deleted and recreated?**

<details><summary>Answer</summary>

The new resource gets a new identity. Old assignments point at a deleted principal and must be recreated, along with SQL users.

</details>

3. **A GitHub job on a feature branch tries to use an FIC whose subject is `environment:production`. What happens?**

<details><summary>Answer</summary>

Entra finds no matching federated credential and refuses the token. Matching is exact.

</details>

4. **Why prefer `ManagedIdentityCredential` over `DefaultAzureCredential` in production?**

<details><summary>Answer</summary>

One predictable way to authenticate. The chain can silently pick up a leftover client secret and act as a different principal.

</details>

5. **You remove a compromised identity's role. Is it locked out immediately?**

<details><summary>Answer</summary>

Not necessarily: caching and propagation delay it. Also detach the identity, stop the workload or cut its network path.

</details>

6. **Which would you choose for a webhook signing secret shared with a partner: managed identity, federation or Key Vault?**

<details><summary>Answer</summary>

Key Vault, with an owner, an expiry and dual-secret verification during rotation. The partner can't accept an Entra token for it.

</details>

## Key takeaways

1. **The safest secret is the one that doesn't exist.** Eliminate, then federate, then vault, then detect, in that order.
2. **Managed identity plus local auth off** is what makes leaked keys worthless. Code changes alone don't.
3. **User-assigned, one per service per environment**, roles granted in IaC before deployment, data-plane roles at the narrowest scope.
4. **Explicit credentials in production.** `ManagedIdentityCredential` or `WorkloadIdentityCredential`, not an unrestricted `DefaultAzureCredential` chain.
5. **Federate every pipeline and pod.** GitHub Actions, Azure Pipelines and AKS all support it; bind subjects to protected environments and locked-down namespaces.
6. **Key Vault: RBAC (the default for new vaults from API 2026-02-01), purge protection, private endpoint, expiry dates and near-expiry events.** Rotate in two phases.
7. **Push protection is the net under everything.** And when something leaks, revoke first.

## Sources

- Microsoft Learn: [What are managed identities for Azure resources?](https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/overview)
- Microsoft Learn: [Managed identity best practice recommendations](https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations)
- Microsoft Learn: [Azure Instance Metadata Service](https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service) and [How to use managed identities on a VM to acquire an access token](https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/how-to-use-vm-token)
- Microsoft Learn: [Managed identities for App Service and Azure Functions](https://learn.microsoft.com/azure/app-service/overview-managed-identity) and [Managed identities in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/managed-identity)
- Microsoft Learn: [Azure Identity client library for .NET](https://learn.microsoft.com/dotnet/api/overview/azure/identity-readme) and [Credential chains in the Azure Identity library](https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains)
- Microsoft Learn: [Microsoft Entra authentication for Azure SQL](https://learn.microsoft.com/azure/azure-sql/database/authentication-aad-overview) and [Microsoft Entra-only authentication](https://learn.microsoft.com/azure/azure-sql/database/authentication-azure-ad-only-authentication)
- Microsoft Learn: [Prevent Shared Key authorization for a storage account](https://learn.microsoft.com/azure/storage/common/shared-key-authorization-prevent)
- Microsoft Learn: [Service Bus: disable local or SAS key authentication](https://learn.microsoft.com/azure/service-bus-messaging/disable-local-authentication) and [Cosmos DB role-based access control](https://learn.microsoft.com/azure/cosmos-db/how-to-setup-rbac)
- Microsoft Learn: [Workload identity federation](https://learn.microsoft.com/entra/workload-id/workload-identity-federation) and [Flexible federated identity credentials](https://learn.microsoft.com/entra/workload-id/workload-identities-flexible-federated-identity-credentials)
- Microsoft Identity blog: [Access cloud resources across tenants without secrets (GA)](https://devblogs.microsoft.com/identity/access-cloud-resources-across-tenants-without-secrets-ga/)
- Microsoft Learn: [Use Microsoft Entra Workload ID with AKS](https://learn.microsoft.com/azure/aks/workload-identity-overview) and [Migrate from pod-managed identity](https://learn.microsoft.com/azure/aks/workload-identity-migrate-from-pod-identity)
- Microsoft Learn: [Use the Secrets Store CSI driver with Key Vault on AKS](https://learn.microsoft.com/azure/aks/csi-secrets-store-driver)
- Microsoft Learn: [Azure DevOps: connect to Azure with workload identity federation](https://learn.microsoft.com/azure/devops/pipelines/release/configure-workload-identity)
- GitHub Docs: [About security hardening with OpenID Connect](https://docs.github.com/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect), [About secret scanning](https://docs.github.com/code-security/secret-scanning/introduction/about-secret-scanning) and [About push protection](https://docs.github.com/code-security/secret-scanning/introduction/about-push-protection)
- Microsoft Learn: [Key Vault access control default change (API 2026-02-01)](https://learn.microsoft.com/azure/key-vault/general/access-control-default), [Azure RBAC for Key Vault](https://learn.microsoft.com/azure/key-vault/general/rbac-guide) and [Soft delete and purge protection](https://learn.microsoft.com/azure/key-vault/general/soft-delete-overview)
- Microsoft Learn: [Key Vault and Event Grid](https://learn.microsoft.com/azure/key-vault/general/event-grid-overview) and [Automate secret rotation](https://learn.microsoft.com/azure/key-vault/secrets/tutorial-rotation-dual)
- Microsoft Learn: [Azure Managed HSM overview](https://learn.microsoft.com/azure/key-vault/managed-hsm/overview)
- IETF: [RFC 7523, JWT profile for OAuth 2.0 client authentication and authorization grants](https://datatracker.ietf.org/doc/html/rfc7523) and [RFC 9700, OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- OWASP: [Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) and [Server-Side Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
- NIST: [SP 800-57 Part 1 rev 5, Recommendation for Key Management](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final)
- MITRE ATT&CK: [T1552.001 Unsecured Credentials: Credentials in Files](https://attack.mitre.org/techniques/T1552/001/) and [T1552.005 Cloud Instance Metadata API](https://attack.mitre.org/techniques/T1552/005/)
- Microsoft: [Threat Modeling Tool](https://learn.microsoft.com/azure/security/develop/threat-modeling-tool); Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
