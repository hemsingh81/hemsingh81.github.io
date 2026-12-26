---
title: Chapter 4 · Eliminating secrets: managed identities, workload identity and Key Vault
track: Security and Identity
date: 2026-12-02
summary: Why the safest secret is the one that doesn't exist, how managed identities get tokens from IMDS and the App Service identity endpoint, when to use system- or user-assigned identities, why ManagedIdentityCredential beats DefaultAzureCredential in production, how to reach Azure SQL, Storage, Service Bus and Cosmos DB with no connection strings, how workload identity federation removes secrets from GitHub Actions, Azure Pipelines and AKS, and how to run Key Vault for the few secrets that remain.
---

At 10:12, Amit does an open-source project a favour and goes to make tea. Seven minutes later, an email arrives at VaultPay. It's the right email, and it comes at the right time. After this chapter, you can build services that need no password at all, with **managed identities** that Azure looks after. And you can lock away the few secrets that must stay.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a service gets a token without a stored secret
- Choose between a system-assigned and a user-assigned identity
- Connect to Azure data services without connection strings
- Remove secrets from pipelines and AKS with federation
- Protect the few secrets that remain in Key Vault

## In short

A **secret** is a string that gives power to whoever holds it. It does not care who you are, where you are or why you want it. It can be copied, pasted, logged, committed, screenshotted and emailed.

Every copy is as powerful as the first one. That is why secrets leak, and why "be more careful" never fixes the problem.

The fix is a change of design. Try these in this order:

1. **Remove** the secret. Give each workload (running app or service) a **managed identity**. This is an Entra identity whose password or key Azure holds and changes for you. The code asks the platform for a short-lived token (a temporary pass) and never sees a password. Azure SQL, Storage, Service Bus, Cosmos DB, Key Vault and most Azure data services accept Entra tokens. So the connection string becomes just a host name.
2. **Federate** (trust another platform's token) where the workload runs outside the reach of Azure managed identities. Examples: GitHub Actions, Azure Pipelines, AKS pods, other clouds. With **workload identity federation**, Entra trusts a short-lived OIDC token from that platform instead of a stored client secret.
3. **Vault** the secrets you really cannot remove. Examples: a card processor's API key, a webhook signing secret, a partner's SFTP password. Put them in **Key Vault** with RBAC, soft delete, purge protection, private networking, expiry dates, rotation (regular change) and alerts.
4. **Detect** the ones that escape anyway. Use secret scanning with **push protection** (it blocks the push) in every repository. Also scan pipeline logs and container images.

Key facts to remember:

- **New key vaults use Azure RBAC by default** for data-plane access (reading the secrets themselves). This applies when they are created with control-plane (management) **API version 2026-02-01 or later**. Existing vaults do not change. Preview versions of this API retire from **28 February 2027**. For the stable versions before 2026-02-01, Microsoft put the date off until further notice.
- **Managed identities as federated identity credentials** are GA (May 2025), including cross-tenant access without secrets.
- On a VM, a managed identity token comes from **IMDS** (a local token service) at `169.254.169.254`. IMDS requires a `Metadata: true` header. It rejects requests that carry `X-Forwarded-For`. This is a deliberate defence against SSRF (tricking a server into making requests).
- In production, choose an explicit **`ManagedIdentityCredential`** over `DefaultAzureCredential`. Then the code can only ever sign in one way.

> 🔗 **Deep dive:** this chapter is the main reference for workload identity on the site. The Services track applies it to one app team in these steps:
> [Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service), [Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) and [Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist).
> The platform pipeline side is in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) in the Azure Infrastructure track.

## Words you need

| Word | Simple meaning |
|---|---|
| Secret | A password, key or string that gives access to whoever holds it |
| Workload | A running app, service or job |
| Managed identity | A login for software where Azure keeps the password |
| Service principal | An identity in Entra that stands for an app |
| Token | A short-lived pass that proves who is calling |
| RBAC | Access decided by the role you are given |
| Role assignment | Giving one role to one identity on one resource |
| Least privilege | Give only the access that is needed |
| Federation | Trusting a token from another platform |
| Key Vault | The Azure service that stores secrets safely |
| Rotation | Changing a secret on a regular plan |
| IMDS | A local service on a VM that hands out tokens |
| SSRF | Tricking a server into making a request for you |
| Push protection | Blocking a `git push` that contains a secret |
| Data plane | Using the data itself, not managing the resource |

## The breach or audit failure

It starts with a good deed. While you read, count the places where a password is stored. The team did that too, but later.

### Month 2, Tuesday 10:12: the push

**Amit** is a careful backend developer. On Tuesday morning he is chasing a bug in how VaultPay's settlement service writes currency amounts. He thinks the open-source library underneath is the cause. "Can you send us a small example that shows the bug?" ask the maintainers of the library.

Amit copies the settlement service's project folder into a new repository. He removes the business code and keeps the parts that show the bug. Then he pushes it to a **public** GitHub repository so the maintainers can see it.

The folder includes `appsettings.Development.json`. It has always included it. VaultPay's teams have copied the same service template for four years. It ships with a "real" development connection string, so new developers can run the service on day one.

Over time, "development" slowly came to point at the shared settlement database, which is close to **production**. This happened because the dev database kept falling behind on migrations (schema changes). The file contains:

```json
{
  "ConnectionStrings": {
    "Settlement": "Server=tcp:sql-vaultpay-settle.database.windows.net,1433;Database=settlement;User ID=svc_settlement;Password=Wint3r!2022-Settl3;Encrypt=True;"
  }
}
```

(The password above is made up for this story. The pattern is real.)

At 10:12 Amit types `git push -u origin main`. He watches `* [new branch] main -> main` scroll past and goes to make tea. He is pleased: the maintainers will have their example before lunch. By the time the kettle boils, a scanner somewhere has already read his file.

### 10:19: the alert nobody owned

Seven minutes later, VaultPay's shared security mailbox gets an automatic notice from GitHub's secret scanning. It says a possible secret was found in a public repository linked to a member of the organisation. The mailbox has 3,400 unread messages. Nobody sees it until Thursday.

Automatic scanners that watch public GitHub pushes are faster than people. The later investigation rebuilds what happened:

```mermaid
timeline
  title Month 2, the leaked connection string
  section Tuesday
    10.12 : Amit pushes the repro to a public repository
    10.19 : GitHub secret scanning emails an unread shared mailbox
    10.26 : An unknown host clones the repository
    10.41 : First failed SQL logins from an unfamiliar IP range
    10.58 : Successful login as svc_settlement through the public SQL endpoint
    11.20 : Defender for SQL raises a login-from-unusual-location alert
  section Wednesday
    09.05 : The alert is triaged and linked to the push
    09.40 : Sanjay opens a security incident
    10.15 : Password rotated, nine services fail because they share the login
    13.30 : Services restored with the new password in nine config files
  section Thursday
    16.00 : Scope confirmed, schema read and about 2,000 merchant contact rows
```

*Every step after 10.12 was the system working as designed. That is the problem.*

The attacker read the database schema and roughly 2,000 rows of merchant contact data (names, business emails, phone numbers) before the password was changed. No card data was involved. VaultPay never holds full card numbers, which stay with its payment processor, so the PCI scope held.

But merchant contact data is personal data. So Rekha starts the assessment for breach notification. Rajesh spends Friday on calls with VaultPay's three largest enterprise prospects.

### What the incident review found

Sanjay runs a blameless review (one that looks for causes, not people to blame). He opens it before anyone else can speak: "Amit did what the template taught him to do. The system allowed it. We are here to fix the system."

The review finds that the leak was only the visible part of something bigger. **You** ask the platform team to list every secret in VaultPay's pipelines, Kubernetes manifests, app settings and variable groups. The count is **140**:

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

- **Shared logins.** Nine services used `svc_settlement`. Changing its password caused an outage, so nobody had changed it in three years.
- **No owner, no expiry.** None of the 140 had an expiry date or a named owner. Nobody could find anything that used fifteen of them.
- **Secrets in five places at once.** The same Storage key was in an Azure DevOps variable group and two GitHub repository secrets. It was also in a Kubernetes Secret (base64, which is not encryption) and a developer's `.env` file.
- **Pipelines used client secrets.** Fourteen service principals deployed to Azure with client secrets, two of which had been printed in debug logs.
- **No push protection.** Secret scanning alerts went to a mailbox with no owner. Nothing *blocked* a push.
- **SQL authentication was on**, and the SQL server had a public endpoint (that part is [Chapter 5](#sec-zero-trust)'s problem).

> **Mini-challenge:** Changing one password on Wednesday took three and a half hours and broke nine services. Which one design choice turned a normal rotation into an outage? What would rotation look like without it?

<details><summary>Answer</summary>

The shared login. Nine services used `svc_settlement`. So changing its password meant editing nine settings at once, and each service was down until its file was fixed.

With one identity per service, a leaked credential affects one service. You rotate (or better, simply do not have) one credential at a time. With managed identities there is no password to rotate at all.

</details>

### Why "be more careful" is the wrong fix

The first idea in the room was a rule: "Developers must not commit secrets." Sanjay rejected it. Such a rule needs 60 people to never make a mistake, across thousands of commits a month. It will fail. Then the person who made the mistake gets blamed for a flaw in the system design.

The right question is this. **Why did a string that can read the settlement database exist in a file a developer could copy?** The answer: nothing forced it to exist. Azure SQL has accepted Entra tokens for years. The design goal for month 2 becomes:

> **Auditor's view:** think of SOC 2 (CC6.1, logical access) and PCI DSS (requirement 8, identification and authentication, and requirement 3/4 for protecting stored and sent secrets). "We change secrets every 90 days" is not the strongest evidence. This is stronger: "this kind of secret does not exist; here is the policy that stops it being created, and here is the compliance report". Rekha wants that sentence in the evidence pack.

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

*The order of choice: remove, federate, delete, vault. Detection covers all of them, because something will always get through.*

## The protocol and mechanism, step by step

Ask one question at every step: where's the password now? In the best case, there's no answer.

> [!IMPORTANT]
> Changing the code is not enough. Turn off local key authentication too, so that a leaked key is useless.

### What a managed identity really is

**In plain English:** a managed identity is a login for a piece of software. Azure keeps the password, and nobody, not even you, ever sees it. Your code asks the platform "who am I?" and gets back a short-lived pass, valid for about an hour.

A **managed identity** is a **service principal in Microsoft Entra ID whose credential Azure manages**. It is a real identity. It has an object ID, you can give it Azure RBAC roles, and it appears in sign-in logs.

It is "managed" because nobody ever sees its credential: not you, not your developers, not your pipeline. Azure stores it and rotates it. It gives **access tokens** only to code running on the resource the identity is attached to.

Think of a hotel.

- A connection string with a password is a **metal key**. Anyone holding it can open the door. Any key shop can copy it. Changing the lock means finding every copy.
- A managed identity is a **key card from reception for the guest in room 412**. It opens only that guest's doors. It stops working at checkout. It is issued again automatically. A thief gets a card that stops working tomorrow. The guest never sees how the card is coded.

The picture has one limit. Someone must physically carry a stolen key card away. A managed identity cannot be carried away at all. But anyone who can run code *inside room 412* can keep asking reception for new cards. So the threat changes from "someone copies the key" to "someone gets into the room".

What a managed identity is **not**:

- It is not a network control. It proves *who* is calling, not *from where*. You still need private networking ([Chapter 5](#sec-zero-trust)).
- It is not authorisation (permission to act) by itself. An identity with no role assignments can get a token but can do nothing with it. The **role assignments** are the policy. For example, the receipts service may write receipt images. With the same token, it can't read the settlement database.
- It does not make an over-powerful service safe. A managed identity with Contributor on a subscription is a very easy way to lose a subscription.

#### Worked example: the same leak, before and after

| | Tuesday 10:12, `svc_settlement` | After the move to `id-settlement-prod` |
|---|---|---|
| What is in `appsettings.Development.json` | Server, database, user name and password | Server and database names only |
| What an attacker can do with the file | Log in from anywhere on the internet | Nothing: there is no credential in it |
| What it takes to pretend to be the service | Read one file | Run code on the settlement service's own compute |
| What rotation looks like | Edit nine configs, outage | Nothing to rotate; Azure handles the credential |

> **Boundary check:** a managed identity removes the stored credential. You still need least privilege (only the access needed) and network controls. It works only with services that accept Entra tokens, and only for code running on the resource it is attached to. A developer's laptop, a partner's server or a GitHub runner needs a different answer: federation or, as a last choice, a secret in a vault.

**Edge cases and exceptions:**

- **Several identities on one resource.** If you attach more than one user-assigned identity, the SDK cannot guess which one you mean. Always pass the client ID clearly.
- **Everything in the process shares the identity.** A third-party library, a plug-in or a script your service starts can also ask for tokens. Treat "runs inside the service" as "has its permissions".

> **Mini-challenge:** Amit asks: "If an attacker gets remote code execution (runs their own code) on the settlement service, does the managed identity help at all?"

<details><summary>Answer</summary>

Less than you would like, but yes. The attacker can ask for tokens and use every role of `id-settlement-prod`, for as long as their code keeps running there. They cannot take a credential away and keep using it after you remove them.

They cannot use it from their own machine. There is nothing to copy, and tokens are short-lived. Narrow roles and private networking limit what they can reach in the meantime.

</details>

### System-assigned vs user-assigned

**In plain English:** a system-assigned identity is created and deleted together with one resource. A user-assigned identity is its own resource that you attach to things. So it stays when those things are replaced.

**The everyday analogy:** a system-assigned identity is a name plate fixed to one office desk. Replace the desk and the plate is thrown away. A user-assigned identity is the staff badge of the person who sits there. Move them to a new desk and every door still opens.

| | System-assigned | User-assigned |
|---|---|---|
| Created by | Turning it on for a resource | Creating a `Microsoft.ManagedIdentity/userAssignedIdentities` resource |
| Lifecycle | Tied to the resource: deleted when the resource is deleted | Separate: lives until you delete it |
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

*A system-assigned identity is deleted with its resource. A user-assigned identity lives longer than any one resource. You want this when resources are often deleted and recreated.*

**VaultPay's rule:** user-assigned by default, with **one identity per service per environment** (`id-settlement-prod`, `id-settlement-test`). Services never share one.

Sharing an identity recreates the `svc_settlement` problem in a new form. You cannot tell from the logs which service did what. You cannot narrow one service's access without affecting the others.

System-assigned is allowed for simple cases with one resource (a Function that writes to one queue).

#### Worked example: rebuilding the settlement Function app

Suppose a platform rebuild deletes and recreates the settlement Function app from IaC (infrastructure written as code).

- **With a system-assigned identity:** the new app gets a new identity with a new object ID and client ID. The old role assignments now point at a deleted principal (the portal shows "Identity not found"). The SQL contained user was made for the old identity, so logins fail. Someone must grant everything again by hand, during the outage.
- **With `id-settlement-prod` (user-assigned):** the new app is attached to the existing identity. Same object ID, same roles, same SQL user. The first request works.

> **Boundary check:** user-assigned identities are less convenient, because you manage their life yourself. Nobody deletes them automatically. An identity whose last app was retired keeps its roles until someone notices. Review identities with no attached resources, the same way you review people who leave.

**Edge cases and exceptions:**

- **A new one with the same name is not the same identity.** Delete `id-settlement-prod` and create it again, and it has new IDs. Every role assignment, SQL user and federated credential must be created again.
- **Slots and scale sets share on purpose.** A deployment slot, or every instance in a scale set, may use the same user-assigned identity. That is fine, because it is the same service. The rule is one identity per *service*, not per instance.

> **Watch out!** "One user-assigned identity for the whole platform, it is easier" is the most common way teams lose the benefit. That identity can do everything any service can do. So the possible damage is very large. Have as many identities as services, and let IaC create them.

### How a managed identity gets a token: IMDS on a VM

**The everyday analogy:** a hotel room phone with a button marked "Reception". It works only from inside the room. Reception asks "which room is this?" before answering. Nobody outside the hotel can dial it. That is exactly why an attacker wants to trick a guest's phone into making the call.

On a virtual machine (and VM scale sets), the token comes from the **Azure Instance Metadata Service (IMDS)**. It is a REST endpoint at the link-local address (reachable only from that machine) **`169.254.169.254`**. It cannot be routed, so only code running *on that VM* can reach it.

The platform catches the request on the host and asks Entra for a token for the VM's identity.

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

*The `Metadata: true` header and the refusal of `X-Forwarded-For` exist for one reason. They stop a server-side request forgery (SSRF) bug from fetching the VM's tokens.*

This defence matters to VaultPay in particular. In month 5, an outside penetration tester will find that the receipt image fetcher can be pointed at any URL ([Chapter 7](#sec-owasp-web-api)). On a VM, a plain `GET http://169.254.169.254/...` from that fetcher fails, because the fetcher does not add `Metadata: true`.

The protection could fail if the fetcher let users control headers, or ran through a proxy that removed `X-Forwarded-For`. So add a second layer. The fetcher must block link-local and private address ranges itself. The identity must have only the roles it needs.

#### Worked example: three requests from the receipt fetcher

The pen tester sends receipt URLs and watches what comes back (example only):

| URL submitted | What the fetcher sends | IMDS answer |
|---|---|---|
| `http://169.254.169.254/metadata/identity/oauth2/token?...` | A plain GET, no `Metadata` header | Rejected: header missing |
| The same URL, plus a "custom headers" field the fetcher forwards | GET with `Metadata: true` | **Token issued**: the protection is gone |
| The same URL after the fix | Nothing: link-local range blocked before connecting | Never reached |

The middle row is the lesson. The platform's header check works only while the attacker cannot choose headers.

> **Boundary check:** IMDS protections assume the attacker controls only the URL. They do not help if someone runs code on the VM. A feature that forwards headers, or a wrongly set proxy, can also undo them. The real control is blocking link-local and private ranges in your own fetch code.

**Edge cases and exceptions:**

- **Redirects and DNS tricks.** A fetcher may check the URL's host and then follow a redirect. Or a host name may later point to `169.254.169.254`. Either way it can still reach IMDS. Check the resolved IP address of every step, after redirects.
- **Containers on a VM can reach the host's IMDS.** On VMs and AKS nodes, code in a container may be able to call the node's IMDS. It can then get the node's identity tokens. Use network policy to block pods from link-local addresses. Check the current AKS guidance.
- **IMDS limits the number of requests.** If you call it on every request, it may throttle (slow or refuse) you. `Azure.Identity` caches tokens. Code you write yourself often does not.

> **Mini-challenge:** A developer suggests moving the receipt fetcher from a VM to Container Apps "so IMDS cannot be reached". Does that remove the SSRF risk?

<details><summary>Answer</summary>

No. It changes the target, not the risk. Container Apps has its own local identity endpoint, protected by a header from the environment. The fetcher can still reach everything else on the network: other internal services, private endpoints, the cluster's metadata.

Fix the fetcher instead:

- allow only the URL types and public destinations it needs;
- check the resolved IP address of every step;
- never forward user headers;
- give the identity only the roles it needs.

</details>

> **Attacker's view:** IMDS is a famous SSRF target in all clouds. It turns "I can make the server fetch a URL" into "I have the server's cloud credentials". Azure's header requirement makes this harder. A fetcher that forwards headers chosen by the attacker makes it easy again. Treat any fetch of a user-supplied URL as a request that could reach your identity endpoint.

### App Service, Functions and Container Apps: the identity endpoint

**In plain English:** on App Service, Functions and Container Apps the idea is the same as IMDS. Only the address is different. The platform gives your app a private local URL and a special header that works like a password. Your SDK uses both to fetch tokens.

"Works like a password?" asks Amit. "I thought we wanted to get rid of those!"

"It works only inside this one app," says Vivek. "The platform puts it there. You never write it into a file."

Platform-as-a-service hosts do not let your code reach IMDS. Instead, the platform puts two environment variables into the app. They are **`IDENTITY_ENDPOINT`** (a local URL) and **`IDENTITY_HEADER`**. The second is a value for this instance that must be sent back as a header.

The header does the same anti-SSRF job as `Metadata: true`. Shape only — the variable names, the header name and the supported API version are documented per service; check the current docs.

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

*You never write this HTTP call yourself. `Azure.Identity` detects the environment, makes the call, and caches the token until shortly before it expires.*

> **Boundary check:** the identity header stops a simple SSRF. But any code running inside the app can read `IDENTITY_HEADER` and use it. This includes a child process or a sidecar (helper container) that gets the environment. The endpoint protects against requests from outside the process, not from inside.

### Tokens are cached: what that means for role changes

**The everyday analogy:** a festival wristband. Changing the rules at the gate does not change the wristbands already on people's arms. A role removed at 14:00 is a rule change at the gate. Tokens issued at 13:55 are wristbands.

Managed identity tokens are cached in two places: by `Azure.Identity` in your process (until near expiry), and by Azure's own managed identity systems. Microsoft documents that changes to a managed identity's **group memberships or role assignments can take hours to take effect** because of this cache. Check the current docs for exact figures.

Two practical results:

- **Grant before you deploy.** Create the user-assigned identity and its role assignments in IaC *before* the app that uses it starts. Otherwise the first token may be cached without the role. Then you spend an afternoon on a 403 error that fixes itself.
- **Removing access is not instant.** Removing a role from a stolen or misused identity may not stop it at once. In an incident, also isolate the workload: stop it, cut its network path, or remove the identity from the resource.

#### Worked example: a compromised identity at 14:00

Suppose someone may be misusing `id-receipts-prod` at 14:00 (example only).

1. 14:02: Anjali removes its Storage Blob Data Contributor assignment. Tokens already issued carry no role claim to cancel. Storage checks RBAC on each request, but because of caching and delay, access may continue for a while.
2. 14:04: she also removes the identity from the receipts app and stops the app. That compute can now ask for no new tokens.
3. 14:10: Storage's network rules block the app's subnet. Anyone still holding a token now has no path to the account.

Use several protections together. Removing the role is needed, but it is not the fast control.

> **Boundary check:** "hours" in the docs is the worst case for the change to spread. It does not promise how long an attacker keeps access. Do not plan an incident on the best case or the worst case. Plan for "not immediate", and use isolation for speed.

### DefaultAzureCredential vs ManagedIdentityCredential

`Azure.Identity` offers `DefaultAzureCredential`. It tries a **chain** of credential types in order until one works:

- environment variables;
- workload identity;
- managed identity;
- then developer tools (Visual Studio, Azure CLI, Azure PowerShell, Azure Developer CLI and others).

The exact order differs between versions, so check the docs.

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

*Easy on a laptop, surprising in production: which credential wins depends on what is in the environment.*

**The everyday analogy:** a house with spare keys under five flowerpots. Someone checks the pots in order and uses the first key they find. If a stranger added a key under the first pot, that key gets used.

It is very good for local development. The same code runs on your laptop (using your `az login`) and in Azure (using the managed identity). In production it has three problems:

1. **It is unclear.** An old `AZURE_CLIENT_SECRET` environment variable, left from a migration, makes the app sign in as a different service principal. That one is probably too powerful, and nothing tells you.
2. **Delay and noise.** Trying credentials that are not there slows start-up and fills logs with confusing lines, especially when the managed identity endpoint is slow on cold start.
3. **Hard to audit.** "How does this service sign in?" should have one answer you can read in the code.

VaultPay's rule: **production code uses an explicit `ManagedIdentityCredential` with the client ID of the user-assigned identity**. Local development uses `AzureCliCredential` or `VisualStudioCredential`. The choice is made once, at start-up, by environment.

Newer versions of `Azure.Identity` also let you limit `DefaultAzureCredential` to some types with an environment variable (`AZURE_TOKEN_CREDENTIALS`); check the current docs if you prefer that way. The code is in the implementation section.

#### Worked example: the leftover secret

During the migration, the settlement container still had `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` set from the old service principal, `sp-settlement-legacy`. That principal held Contributor on the resource group.

`DefaultAzureCredential` tries the environment credential first. So the app quietly kept using the old, too-powerful principal. The managed identity was attached and granted, but never used. Logs showed successful calls, so nobody noticed.

With `ManagedIdentityCredential`, the app would have ignored the old variables. The too-powerful principal would never have signed in again.

> **Boundary check:** an explicit credential makes behaviour predictable. It does not fix the identity's roles. It also moves a decision to start-up. If the configuration is wrong (a missing client ID), the app must fail fast and loudly. It must not fall back to something that works.

**Edge cases and exceptions:**

- **No client ID means system-assigned.** `ManagedIdentityCredential` without a client ID asks for the system-assigned identity. If the resource has none, it fails. If it has one you forgot about, it silently uses that one.
- **On AKS, use the other credential.** Workload ID pods use `WorkloadIdentityCredential`. A `ManagedIdentityCredential` there may reach the node's identity instead, which is the wrong principal.

> **Mini-challenge:** A service works in staging with `DefaultAzureCredential`, then fails in production with 403 from Key Vault. Nobody changed the code. Where do you look first?

<details><summary>Answer</summary>

Find which credential actually won in each environment. Staging may have had an old environment variable or a different identity attached. So the chain picked a principal with Key Vault access.

Production picked the managed identity, which lacks the role. `Azure.Identity` logs which credential worked when you turn on its logging. Then set the credential explicitly, so both environments behave the same way.

</details>

### Entra auth to data services: no connection strings

**In plain English:** most Azure data services can check an Entra token instead of a password or key. Once every caller uses a token, you turn the password door off completely. A leaked key then stops working everywhere.

**The everyday analogy:** an office moves from a shared door code to badge readers. While the keypad stays on the wall, the code still opens the door for anyone who learned it. "Turn off local auth" means removing the keypad.

This is the heart of "remove". Each major Azure data service accepts Entra tokens. Each can also have its **"local" sign-in with keys or passwords turned off**. That is what turns "we use managed identity" into "a leaked key is useless".

| Service | Token audience | Data-plane authorisation | Turn off local auth | Gotcha |
|---|---|---|---|---|
| Azure SQL Database | `https://database.windows.net/` | Contained database users created `FROM EXTERNAL PROVIDER`, plus database roles | **Microsoft Entra-only authentication** on the server | You need an Entra admin on the server to create the users |
| Azure Storage (Blob, Queue, Table, Files over REST) | `https://storage.azure.com/` | Azure RBAC data roles (Storage Blob Data Reader, Contributor, and so on), optional ABAC conditions | `allowSharedKeyAccess: false` | Shared-key off also breaks account SAS; use user delegation SAS instead |
| Azure Service Bus | `https://servicebus.azure.net/` | Azure RBAC: Azure Service Bus Data Sender, Receiver, Owner | `disableLocalAuth: true` | Scope roles to the topic or queue, not the namespace |
| Azure Cosmos DB (NoSQL API) | The account endpoint | **Cosmos DB's own data-plane RBAC** (SQL role definitions and assignments), not Azure RBAC | `disableLocalAuth: true` | Control-plane Azure roles don't grant data access, and data roles are assigned with Cosmos-specific APIs |
| Azure Key Vault | `https://vault.azure.net` | Azure RBAC data roles (Key Vault Secrets User, Crypto User, and so on) | Not applicable: no keys to disable; use RBAC instead of access policies | Vault-level RBAC is the default for new vaults from API 2026-02-01 |
| Azure Event Hubs | `https://eventhubs.azure.net/` | Azure RBAC data roles | `disableLocalAuth: true` | Kafka clients use OAUTHBEARER; see the messaging track |

Property names above are shape only; check each resource provider's current API reference.

A connection string **without** a password is not a secret. For example, `Server=tcp:sql-vaultpay-settle.database.windows.net;Database=settlement;Authentication=Active Directory Managed Identity;User Id=<client-id>` is just configuration. You can commit it, print it or put it in a ticket. That is when this kind of leak disappears.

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

*With Entra-only authentication on, Amit's leaked string would fail at the Login7 step (SQL sign-in), from anywhere.*

#### Worked example: Amit's string, replayed in month 3

An attacker tries the leaked connection string again after the migration (example only):

1. The public endpoint is gone ([Chapter 5](#sec-zero-trust)), so the connection fails before TLS. Suppose it had not been gone:
2. The SQL login `svc_settlement` was deleted, so the password signs in nothing. Suppose it had not been deleted:
3. Entra-only authentication is on, so SQL refuses every password login, with any user name.

There are three separate controls, and each one is enough alone. "We changed the password" is different from "this kind of attack cannot happen any more".

> **Boundary check:** turning off local auth breaks everything that still uses keys, at once. List the callers first (diagnostic logs show which requests used keys or SAS). Move them, then turn it off. It also does not cover services or pricing tiers (SKUs) without Entra auth. Those secrets stay in Key Vault.

**Edge cases and exceptions:**

- **Connections owned by the platform.** The Functions host uses its own storage connection (`AzureWebJobsStorage`). It and some triggers and bindings use keys unless you set identity-based connections. Check each binding before setting `allowSharedKeyAccess: false`, or the Function stops starting.
- **Tools your people use.** Storage Explorer, scripts and BI tools often use account keys by default. Change them to Entra sign-in before the switch. Otherwise finance will complain first, at month end.
- **SAS tokens** (signed access links). Account and service SAS are signed with the account key, so turning shared key off stops them. User delegation SAS, signed with Entra credentials, still works.

> **Mini-challenge:** Anjali's team moves the receipts service to managed identity but leaves `allowSharedKeyAccess` on "until next sprint". Is finding S-014 closed?

<details><summary>Answer</summary>

No. The code no longer uses the key, but the key still works for anyone who has it. That includes whoever copied it from any of the five places it was kept.

The finding closes when shared key access is off, and Azure Policy stops it being turned on again. It does not close when the code changes.

</details>

> 🔗 **Deep dive:** the messaging track shows Entra auth for Kafka clients on Event Hubs in [Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id). It shows the Service Bus design with role assignments in [Topology as code: Bicep for the namespace, entities, rules and roles](#messaging-service-bus/h-2-topology-as-code-bicep-for-the-namespace-entities-rules-and-roles). For AI services (Foundry and Azure OpenAI with managed identity, keys off), see [Identity: Microsoft Entra ID and managed identity](#azure-production/h-identity-microsoft-entra-id-and-managed-identity) in the Azure AI Playbook.

### Workload identity federation: trust a token from somewhere else

Managed identities work only for code running *on Azure compute that supports them*. These cannot ask IMDS for a token: a GitHub Actions runner, an Azure Pipelines agent, a Kubernetes pod, or a job in another cloud.

The old answer was a **service principal with a client secret** stored in the CI system. That is where 14 of VaultPay's 140 secrets came from.

**Workload identity federation** replaces the stored secret with **trust in another identity provider's short-lived token**. The outside platform (GitHub, Azure DevOps, the Kubernetes cluster) already issues signed OIDC tokens that say who the workload is.

You set up a **federated identity credential (FIC)** on an Entra app registration or a **user-assigned managed identity**. It says: "trust tokens from *this issuer*, with *this subject*, for *this audience*".

The workload then gives its platform token to Entra as a **client assertion** (proof of who it is). It gets an Entra access token back. This is the OAuth 2.0 client credentials grant, with a JWT instead of a secret.

An analogy: you do not give the courier a copy of your office key (a secret). Instead you tell your receptionist: "today, let in anyone wearing a badge from *this* courier company, with *this* name on it". The courier company gives out new badges each morning. You have nothing to store, rotate or leak.

The courier picture has a limit. Your receptionist can look at a badge and see a fake. Entra can only compare text.

If the rule says "any badge from this company", it lets in every badge from that company. That includes one given to a stranger's job in a fork (a copy of your repository). How exact the subject is decides all the security.

A federated credential has three matching fields:

| Field | Meaning | GitHub Actions example | AKS example |
|---|---|---|---|
| **Issuer** | Who signs the external token | `https://token.actions.githubusercontent.com` | The cluster's OIDC issuer URL |
| **Subject** | Which workload, exactly | `repo:vaultpay/settlement:environment:production` | `system:serviceaccount:settlement:settlement-api` |
| **Audience** | Who the external token is for | `api://AzureADTokenExchange` | `api://AzureADTokenExchange` |

For standard FICs, matching is **exact**. A subject for `environment:production` will not match a job on a feature branch.

**Flexible federated identity credentials** (wildcard-style claim matching for GitHub, GitLab and Terraform Cloud) exist. But they are still in **preview** according to the Learn page (updated September 2026). So keep production trust on exact-match subjects.

One identity can hold only a limited number of FICs (documented as 20 at the time of writing; check the docs). This is one reason to have one identity per service and environment, not one identity with dozens of subjects.

#### Worked example: three jobs knock on the same door

The FIC on `id-deploy-settlement-prod` trusts `repo:vaultpay/settlement:environment:production`.

| Job | Token subject | Result |
|---|---|---|
| Deploy from `main`, approved in the `production` environment | `repo:vaultpay/settlement:environment:production` | Token issued |
| A feature-branch build with no environment | `repo:vaultpay/settlement:ref:refs/heads/feature/x` | Rejected: no matching federated identity record |
| A job in a copied repository | `repo:someone-else/settlement:...` | Rejected |

> **Boundary check:** federation removes the stored secret, not the trust. Whoever can run a job that produces a matching token *is* the identity. So environment protection rules, branch rules and who can edit workflow files are now part of your Azure security. It also depends on the outside issuer staying trustworthy and reachable.

**Edge cases and exceptions:**

- **Changing the subject format breaks sign-in.** Customising GitHub's subject claim, or renaming a repository or environment, changes the `sub` value. Every FIC that expected the old value stops matching. Change the FIC in the same release.
- **Pull request jobs need their own identity.** Use a read-only identity for plan or check jobs, never the production one.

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

*The job needs the `id-token: write` permission to ask GitHub for the JWT. GitHub stores nothing about Azure except three IDs that are not secret: client, tenant and subscription.*

The design rules for VaultPay's pipelines:

- **Tie the subject to a GitHub environment, not a branch.** `environment:production` matches only jobs that passed the environment's protection rules (required reviewers, branch limits). Anyone who can push to a branch can meet a subject based on that branch.
- **Separate identities for plan and apply**, or for build and deploy. The identity used by pull-request jobs should be read-only.
- **Customise the subject claim** if you need to be more exact. GitHub lets an organisation or repository add more claims to `sub`, such as the workflow file. Check GitHub's docs for the current options.
- **The three IDs are not secrets.** Client ID, tenant ID and subscription ID can be stored in repository variables. They give no access without a matching token from GitHub.

> 🔗 **Deep dive:** the full GitHub Actions pipeline for Terraform with OIDC, plan, approval and apply is in [GitHub Actions: Terraform with OIDC, plan, approval, apply](#az-iac/h-github-actions-terraform-with-oidc-plan-approval-apply). The setup commands for the platform's identities are in [az CLI: bootstrapping the federated identities](#az-iac/h-az-cli-bootstrapping-the-federated-identities). This chapter gives the application team's version.

#### Azure Pipelines

Azure DevOps supports **workload identity federation for Azure Resource Manager service connections**. The service connection's identity is an app registration or a user-assigned managed identity. It gets a federated credential.

The issuer is Azure DevOps's token issuer for your organisation, and the subject names the service connection. Shape only — the issuer and subject look like `https://vstoken.dev.azure.com/{organization-id}` and `sc://{organization}/{project}/{service-connection-name}`; check the current docs.

Azure DevOps can **convert** existing secret-based service connections to federation in place. That is how VaultPay removed eight of its fourteen pipeline secrets in one afternoon. Conversion changes the credential, not the permissions.

A service connection with Contributor on a subscription still has it afterwards. Vivek's team reviewed each connection's role assignments in the same change.

Protect federated service connections as carefully as you protected secrets. Whoever can *use* the service connection can act as its identity. So:

- limit which pipelines may use it;
- require approvals and checks on the production connection;
- require a specific YAML template (the "required template" check), so that a pull request cannot run any steps it likes with production credentials.

#### AKS workload identity

On AKS, **Microsoft Entra Workload ID** (GA since April 2023) works the same way, with the cluster as the issuer:

- the cluster's **OIDC issuer** signs **projected service account tokens** (short-lived tokens placed in the pod);
- a mutating webhook (a hook that edits new pods) adds the environment variables and token file to pods that opt in;
- `Azure.Identity`'s `WorkloadIdentityCredential` exchanges the token.

It replaces **pod-managed identity**, which is deprecated (being retired). The open-source project was deprecated in October 2022 and archived in 2023. Support for the AKS add-on ended in September 2025, according to Microsoft's migration guide. Check the docs for removal dates.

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

*The pod never holds a long-lived credential. The projected token is short-lived, and the kubelet (the node agent) refreshes it. The FIC ties it to one namespace and one service account.*

**Edge cases and exceptions:**

- **Forget the label, lose the identity.** A pod without `azure.workload.identity/use: "true"` gets no variables or token file. The SDK may then use something else, such as the node's IMDS. In production, fail fast when `AZURE_FEDERATED_TOKEN_FILE` is missing.
- **The token file changes.** The kubelet rotates the projected token. `Azure.Identity` reads the file again. Code you write yourself that reads it once at start-up fails a few hours later.
- **One identity, many clusters.** A blue/green pair of clusters has two OIDC issuers. So the identity needs one FIC per cluster, and these count towards the FIC limit per identity.

The subject is **namespace plus service account**. So the Kubernetes RBAC that controls who can create pods with a given service account in a namespace is now part of your Azure security boundary. Anyone who can run a pod as `settlement/settlement-api` can act as `id-settlement-prod`.

On AKS, "who may create pods in the `settlement` namespace" is now an Azure security question. Lock it down with Kubernetes RBAC and admission policy (rules checked before a pod is created). Raise an alert on new pods that use that service account outside the expected deployment.

> 🔗 **Deep dive:** KEDA scaling on AKS with workload identity (the scaler needs no connection strings either) is in [KEDA on AKS, with workload identity](#messaging-dapr-keda/h-9-keda-on-aks-with-workload-identity). The Kubernetes track, coming later, will go deeper into AKS cluster security.

#### Cross-tenant without secrets

Managed identities can also be used as **federated credentials on an app registration** (GA since May 2025). This solves a common SaaS problem. VaultPay's reconciliation service runs with a managed identity in VaultPay's tenant.

It needs to call an API in a large customer's tenant through a multi-tenant app. Before, that app needed a client secret or certificate. Now the managed identity's token is the proof, and there is no secret anywhere. Check the current docs for the exact setup steps.

> **Boundary check:** federation across tenants removes VaultPay's secret, not the customer's control. The customer's admin still consents to the multi-tenant app in their tenant. They decide what it may reach there, and they can turn it off at any time. Design the reconciliation job to fail clearly when that happens.

### Key Vault: for the secrets that must exist

**In plain English:** Key Vault is a locked cabinet with a record of every visit. It is for the few secrets you cannot remove. It does not make a secret less powerful. It controls who can take it out, records each time they do, and helps you replace it on time.

**The everyday analogy:** a bank's safe deposit box. The bank checks your identity at each visit and writes down when you came. It will not let anyone force the box open early. If you take something out and leave it on the bus, that is still your problem.

After removing and federating, VaultPay is left with **31 secrets** that must really exist. They include the card processor's API key, SMS and email provider keys, and partner webhook signing secrets. There are also a few TLS certificates and some vendor credentials that nobody can yet replace. They go into **Azure Key Vault**.

> **Why Key Vault for the 31 secrets, and not app settings?** App settings are encrypted too, so encryption isn't the difference. The difference is control. Key Vault has its own rights, a version for each change, and a log of each read if you switch it on. Its limit is 4,000 reads in 10 seconds, so keep values in memory. **I'd change when** the value isn't secret, such as a page size. [Duel in detail](#why-identity/h-key-vault-or-app-settings)

#### Secrets, keys and certificates

Key Vault stores three kinds of object, and they are different:

- **Secrets**: any text up to a size limit (API keys, passwords, connection strings for systems outside Azure). You put them in and take them out. Key Vault does not understand them.
- **Keys**: cryptographic keys (RSA, EC). HSM-protected keys (kept in special hardware) **never leave the vault** as plain text. You send data to Key Vault to sign, verify, wrap or unwrap. They are used for customer-managed keys (CMK) on Storage, SQL TDE and Cosmos DB, and for application signing.
- **Certificates**: X.509 certificates with management of their whole life. A certificate object has a linked key and secret (the private key, which you can get as a PFX file if the policy allows export). Key Vault can **renew certificates automatically** from connected public CAs or self-signed, at a set percentage of their lifetime.

#### Access model: Azure RBAC by default

Key Vault has two data-plane permission models:

- **Vault access policies**: the first model. Each vault has a list of principals with permissions per object type. Anyone with Contributor on the vault (a control-plane role) can edit these policies. So they can give themselves access to the data. This is a well-known way to gain extra rights.
- **Azure RBAC**: data-plane roles such as **Key Vault Secrets User** (read secret values) and **Key Vault Secrets Officer** (manage secrets). Others are **Key Vault Crypto User**, **Key Vault Certificates Officer** and **Key Vault Administrator**.
  You can assign them on a whole vault or on one secret, key or certificate. They use the same PIM, access reviews and Azure Policy as everything else.

From control-plane **API version 2026-02-01**, **new vaults use Azure RBAC by default** (`enableRbacAuthorization` defaults to `true`). To use access policies you must set it to `false` yourself. **Existing vaults do not change.**

Preview versions of this API retire from **28 February 2027**. For the stable versions before 2026-02-01, Microsoft put the date off until further notice (the data plane is not affected). The tools that use the new default are Azure CLI 2.90+ and Az PowerShell 16.3+. If your Bicep uses a fixed older API version, it still creates access policy vaults until you update it. It stops working when that version retires.

VaultPay's rule: **RBAC only**, and one vault per application per environment. So a service's identity reads its own secrets and nobody else's. Azure Policy blocks `enableRbacAuthorization: false`.

Here is the escalation path (way to gain more rights). Under access policies, a platform engineer with Contributor on `kv-payments-prod` cannot read the processor key directly. But they can add a policy that gives themselves "get secret", and then read it.

Under RBAC, Contributor manages the vault but gives no data access. To give yourself Key Vault Secrets User, you need a role that can write role assignments (Owner, User Access Administrator and a few others). VaultPay gives those out only through PIM, with approval.

#### Soft delete and purge protection

- **Soft delete** keeps deleted vaults and objects recoverable for a set time (7 to 90 days, default 90). It is on for all vaults and cannot be turned off for new ones.
- **Purge protection** stops anyone, even an Owner, from permanently deleting a soft-deleted vault or object before that time ends. **Once on, it cannot be turned off.** Several Azure services require it before they use your vault for customer-managed keys.

Together they protect against a bad case. An attacker (or a bad script) deletes your vault and purges it. Then every database encrypted with a CMK from that vault cannot be read. With purge protection, you can recover the vault.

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

*Every secret version has a life cycle. Expiry dates and near-expiry events turn "it expired on a Friday" into a ticket three weeks earlier.*

#### Rotation and near-expiry events

Rotation is where vault secrets usually fail. Key Vault helps in three ways:

- **Keys** support an **automatic rotation policy**. Key Vault makes a new key version on a schedule. Services that use a key URI without a version (for CMK) pick it up.
- **Certificates** renew automatically from connected CAs before expiry, by policy.
- **Secrets** cannot rotate themselves, because Key Vault does not know how to create a new card processor API key. Instead, Key Vault publishes **Event Grid events**. They include `Microsoft.KeyVault.SecretNearExpiry` (raised before the expiry date; documented as 30 days at the time of writing), `SecretExpired` and `SecretNewVersionCreated`. You subscribe a Function (or Logic App). It calls the other company's API to create a new credential, saves it as a new version, and later cancels the old one.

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

*Rotation runs in two steps: add the new credential, then cancel the old one after a waiting time. So apps that cached the old value keep working until they refresh.*

The **two-credential pattern** matters here. Suppose the vendor allows two active keys. Then rotation is: create key B, store it, wait for all apps to pick it up, then cancel key A. If the vendor allows only one key, rotation causes an outage window. Write that down as a vendor risk.

#### Worked example: the processor key's first automated rotation

1. Day 0: the key is stored with `exp` set 90 days ahead.
2. Day 60: `SecretNearExpiry` fires (documented as 30 days before expiry). The rotation Function asks the processor for key B and stores it as a new version.
3. Days 60 to 61: payment instances refresh their cached value within five minutes. Both keys work at the processor.
4. Day 61: the second step, already scheduled, cancels key A. Any instance still using A would now fail. So the waiting time must be longer than the longest cache.
5. Day 150: the cycle repeats for key B.

> **Boundary check:** Key Vault protects a secret while it is stored, and controls who can fetch it. Once an app has read it, it is normal text in memory. It can reach logs, crash dumps and error messages. Purge protection stops deletion. It does not stop someone writing a wrong value as a new version (that is why old versions can still be read).

**Edge cases and exceptions:**

- **Events arrive at least once.** Event Grid can deliver `SecretNearExpiry` twice. Without a check, the Function creates two vendor keys and stores both. Make rotation safe to repeat (idempotent). Skip it if a version newer than the event already exists.
- **A deleted vault keeps its name.** With soft delete, a new vault with the same name fails until the old one is purged or recovered. Short-lived environments need unique vault names.
- **Copies defeat rotation.** A secret pasted into an app setting at deploy time is a second copy that never rotates. Key Vault references or the configuration provider keep one source of truth.

> **Mini-challenge:** The card processor allows only one active key at a time. How does that change the rotation design, and what do you tell Sanjay?

<details><summary>Answer</summary>

Rotation becomes a short, planned outage. Create the new key (this cancels the old one), store it, and wait for every instance to refresh. Make the cache shorter before the window.

Schedule it for low traffic, and have a rollback plan (a way back). Tell Sanjay it is a vendor risk for the risk register. Also ask the processor to support two keys, because the one-key design is theirs, not VaultPay's.

</details>

Apps should **read secrets by name without a version** (to get the latest), and **cache them for a short time** (minutes). Or use the Key Vault configuration provider with reload. Never copy a secret into an app setting at deploy time.

That is a second copy with no rotation. App Service and Functions support **Key Vault references** in app settings. They are read at run time through the app's managed identity.

#### Network and monitoring

- **Private Endpoint** for every vault, with public network access turned off. The bypass for trusted Microsoft services is needed only for some cases (some CMK integrations); check the docs and keep it off otherwise. The network design is in [Chapter 5](#sec-zero-trust).
- **Diagnostic settings** that send `AuditEvent` logs to Log Analytics. Raise alerts on unusual numbers of `SecretGet`, on access from unexpected identities, and on any purge attempt.
- **Defender for Key Vault** (part of Defender for Cloud) to spot unusual access patterns; check the current plan names and pricing.

#### Managed HSM and Premium

- **Standard** vaults protect keys with software.
- **Premium** vaults can hold **HSM-protected keys** (FIPS 140 Level 3 validated hardware; check the docs for the current certificate level).
- **Managed HSM** is a separate service for **one tenant** only, fully backed by HSMs. It has its own local RBAC and a **security domain** that you hold, so Microsoft cannot reach the keys. It is for rules that require you alone to control the keys, and for very many crypto operations. It costs much more and is harder to run (you must back up the security domain and its set of recovery keys). VaultPay does not need it today, because card data never touches its systems. If a QSA (card industry assessor) ever brought card data into scope, the discussion would start here.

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

> **Boundary check:** an HSM guarantees the key cannot be exported. It does not guarantee the key cannot be *used*. Any identity with the crypto role can still ask the HSM to decrypt or sign. Who may call the key matters as much as the hardware it is in.

### Signing speed limits and one key for each tenant

Keys in a hardware store are safe, but the store has limits on speed and on how you divide things up. Plan for both before you promise them to anyone.

**Signing limits and envelope signing.** An **HSM** (hardware security module) is a device that keeps private keys and uses them inside itself. It can do only so many signatures a second. If payouts arrive faster, a queue grows. First check the client: requests in progress equal the rate multiplied by the time each one takes. At 500 signatures a second and 20 milliseconds each, you need 10 in flight. Send only the **digest** (a short fingerprint of the message), not the message.

If the HSM itself is the limit, add capacity or sign less often. With **envelope signing**, one signature covers a whole batch, such as a list of digests. Every receiver must accept that format, so agree it first. Don't solve speed by copying the private key into application memory. That removes the protection you bought.

**Customer-managed keys per tenant.** A **customer-managed key** is an encryption key that you, or your customer, control. It protects only the unit it is attached to, such as a whole database or storage account. It doesn't protect single rows in a shared table. So a tenant who must be able to switch off their own data needs their own unit. That costs more and runs into subscription limits. A common answer is two service levels: most tenants share, and the few who require their own key get a separate stamp (a full copy of the stack).

Remember the copies. Search indexes, logs and exports may sit outside the tenant's key.

**How you see it works:** load test signing above your busiest hour and watch queue age. For tenant keys, disable a test tenant's key, then check each copy of the data. Expect a delay before services notice, because keys are cached.

### Secret scanning and push protection

Removing secrets means fewer things can leak. Scanning catches what still does.

"If the secrets are gone, why do we still scan?" asks Amit.

"Because 31 of them have to stay," says Sanjay. "And because somebody will copy an old template again."

- **GitHub secret scanning** finds known secret formats from many providers in repository history, issues and pull requests. These include Azure storage keys, service principal secrets and many SaaS tokens. For public repositories, GitHub's **partner programme** also tells the provider, which may cancel the token automatically; check which Azure secret types take part.
- **Push protection** blocks a push that contains a detected secret *before it arrives*, and shows the developer what was found. Developers can skip the block if they give a reason, and each skip is recorded. This control would have stopped Amit's push at his terminal.
- For private repositories, these features are part of GitHub's paid security product (sold as **GitHub Secret Protection** since 2025; check current packaging and pricing). For Azure Repos, **GitHub Advanced Security for Azure DevOps** offers secret scanning with push protection.
- **Custom patterns** catch VaultPay-specific formats, such as an internal API key prefix.
- **Pre-commit hooks** (for example gitleaks) catch secrets even earlier. But they run on developer machines and can be skipped. So treat them as a help, not a control.
- **Defender for Cloud DevOps security** can show secret scanning and code scanning results in one place. They come from GitHub and Azure DevOps. Check the current features, as they have changed several times. The supply chain side is in [Chapter 9](#sec-devsecops).

When a secret leaks, the order matters: **cancel it first, then clean up**. Rewriting Git history to remove the secret is worth doing, but it does not undo the leak. Clones, forks, caches and scanners already have it. For example, Amit's repository was cloned after 14 minutes. Deleting it at noon would change nothing.

> **Boundary check:** scanning finds only formats it knows, and only where it looks: repositories, not wikis, chat or screenshots. Month 2's alert shows one more thing. An alert that goes to a mailbox with no owner is the same as no alert. Send alerts to an on-call queue. The pipeline side of push protection, and a replay of the week-1 push, are in [Chapter 9's secret scanning section](#sec-devsecops/h-secret-scanning-and-push-protection).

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

*The top-right area was VaultPay's month-2 plan. Every secret there was removed or federated within six weeks.*

> 🔗 **Deep dive:** AI coding agents are a new source of leaked secrets. They read `.env` files and paste values into prompts or commits. The controls are in [Secrets exposure: where agents find keys](#agentic-security/h-secrets-exposure-where-agents-find-keys) and [Security and secret scanning in the loop](#agentic-testing-review/h-security-and-secret-scanning-in-the-loop) in the Agentic SDLC track.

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

*Four actions, in this order.*

### Proving a rotated key reached every service

Rotating a key creates a **new version**. It doesn't change what other services use. Some move to the new version by themselves, some need a setting, and some keep the old one until you change them.

**An everyday example:** you order new locks. The job is finished only when each door has its lock and the old key opens nothing.

For keys that protect stored data (customer-managed keys), check each service in turn:

1. **List the users of the key.** Include storage accounts, databases, disks and backups.
2. **Check how each names the key.** An address with a version number usually stays on that version, unless the service has an auto-rotate setting. An address without one can follow new versions, if the service supports it. Check each service's documents.
3. **Rotate, then look.** Read the key version each service reports.
4. **Keep the old version enabled** until everything has moved, including old backups that still need it.
5. **Alert on drift**: any service still on an old version after your allowed time.

For illustration, a vault rotates a key every 90 days. Twelve resources use it. Nine follow it by themselves, and three have the version written into their templates. Without a check, those three look healthy until someone disables the old version. Then their data can't be read.

Secrets need the same proof. Find which apps read the new value, and which hold the old one in memory until a restart.

**Disabling is not rotating.** Disable an old version only after the usage logs show that nothing calls it.

**The mistake people make:** marking the task done because the vault shows a new version.

## Boundaries, trade-offs and traps

A managed identity is the first answer, but not to every question. And some habits quietly undo it.

> [!CAUTION]
> An identity can do everything its roles allow. Don't share one powerful identity across many apps.

### When to use it

"What does it cost to have no passwords?" asks Rajesh.

"The identities cost nothing," you say. "The move does. Somebody has to look at all 140 entries. For example, nobody can say who uses 15 of them."

- **Managed identity** for every workload hosted in Azure that calls an Azure service that accepts Entra tokens. Trust boundary: from workload to Azure's control or data plane. Compliance reasons: SOC 2 CC6.1 and CC6.6, PCI DSS requirement 8 (unique IDs for system parts) and requirement 3/4 (protecting authentication data).
- **User-assigned** when the resource is often recreated, or you need roles in place before deployment. Also when you need a federated credential, or several instances of the *same* service share an identity (scale set, slots).
- **Workload identity federation** for CI/CD (GitHub Actions, Azure Pipelines), AKS pods, workloads in other clouds, and calls across tenants.
- **Key Vault** for other companies' secrets, certificates and customer-managed keys. **Managed HSM** only when a regulator or contract requires HSM control for one tenant.
- **Push protection** on every repository, public or private, from day one.

### When NOT to use it

"I put all 140 into Key Vault, and we're finished on Friday," says Amit.

"Then we have 140 secrets in a better cupboard," says Sanjay. "And somebody must still change every one of them."

- **Do not vault what you can remove.** It is better to put an Azure Storage key in Key Vault than to leave it in a pipeline. But it is still a key. Turn on RBAC and switch shared key access off.
- **Do not build mTLS (two-way TLS) between services where managed identity is enough.** When the service accepts Entra tokens, running your own certificate authority is too much work. So is handing out certificates just to call Azure services.
  mTLS has a use (encrypting service mesh traffic, some partner links). But it does not replace a token the platform already gives.
- **Do not share one identity across services** to save work. It brings back the shared login problem.
- **Do not use `DefaultAzureCredential` in production** without limiting it. Its strength (it works everywhere) is its weakness (you cannot tell which credential it used).
- **Do not use the deprecated AKS pod-managed identity.** Use Workload ID.
- **Do not keep using a Key Vault access policy template** after the 2026-02-01 API change. Also plan for the day when older control-plane API versions retire.

### Hard boundaries and security traps

"Who can use this identity?" asks Vivek.

"Only the payments service," says Anjali.

"And who can deploy the payments service?"

Anjali begins to count, and needs both hands. Many traps below are like this: the identity is fine, but the way to it is open.

- **A managed identity is only as safe as its roles.** Say a web app's identity has Contributor on a subscription. Then any code execution bug in that app takes over the subscription. Limit roles to the one resource (the queue, the container, the database) with data-plane roles.
- **Anyone who can deploy code to the resource can use its identity.** Deploy rights include App Service, a Function or an AKS namespace. So the right to deploy is now as powerful as holding a credential. Protect it that way.
- **SSRF can reach identity endpoints.** IMDS's `Metadata` header and the App Service identity header reduce the risk but do not remove it. Check and limit outgoing fetches of user-supplied URLs.
- **Role changes spread slowly, and tokens are cached for a long time.** Grant before you deploy. In an incident, isolate the workload; do not rely only on removing the role.
- **Federated subjects that are too broad.** A subject for a branch anyone can push to, or a Kubernetes service account anyone can use, gives away the identity. Tie it to protected environments and locked-down namespaces.
- **Kubernetes Secrets are base64, not encryption.** Use the Secrets Store CSI driver with Key Vault (with rotation through `--enable-secret-rotation`, default check every 2 minutes). Better still, let the pod call Key Vault itself with workload identity.
- **Local auth left on.** The code may use managed identity while shared keys are still on. Then a leaked key still works. The controls are `disableLocalAuth`, `allowSharedKeyAccess: false` and Entra-only SQL, enforced by Azure Policy.
- **Purge protection cannot be undone.** Turn it on on purpose. Names of soft-deleted vaults stay reserved for the retention period.
- **Secrets in logs.** Debug logging of HTTP headers or environment variables prints tokens and secrets. For example, two of VaultPay's fourteen pipeline secrets were found in debug logs. Clean your logs, and never print variables in pipelines.

> **How to choose:** for every credential, ask "does the target accept an Entra token?"
>
> - If yes, use a managed identity (user-assigned, one per service per environment) and turn off local auth.
> - If the caller runs outside Azure but speaks OIDC, federate.
> - Only what is left goes into Key Vault, with an owner, an expiry date and a way to rotate.
>
> Also put push protection on every repository, because the last secret always finds a way out.

> **Mini-challenge:** For each one, choose remove, federate, vault or delete:
> (a) a Service Bus SAS string in the ledger service, (b) a client secret that Azure Pipelines uses to deploy,
> (c) a partner's SFTP password, (d) a Storage key that nobody can link to any caller.

<details><summary>Answer</summary>

- (a) Remove: managed identity with Data Sender or Receiver on the topic, then local auth off.
- (b) Federate: change the service connection to workload identity federation.
- (c) Vault: SFTP to a partner cannot take an Entra token. So it goes in Key Vault with an owner, an expiry date and a rotation plan agreed with the partner.
- (d) Delete, after a scream test (turn it off and see who complains). Switch shared key access off so it cannot come back.

</details>

## Templates, policies and threat models

These are things you can copy, such as policies, checks and a list of threats.

### Template 1: the secret inventory and disposition register

Every secret gets one row. "Disposition" (what we will do) is one of **eliminate**, **federate**, **vault** or **delete**. VaultPay's register had 140 rows. In the sample below, read the Owner column first. "What does 'Unknown' mean?" asks Rekha. "That we turn it off and wait for a phone call," says Sanjay. In 14 days, nobody called.

| ID | Secret | Where found | Used by | Owner | Disposition | Replacement | Target date | Status |
|---|---|---|---|---|---|---|---|---|
| S-001 | `svc_settlement` SQL password | 9 app configs, 1 public repo | 9 services | Anjali | Eliminate | 9 user-assigned identities, contained users, Entra-only auth | Week 2 | Done |
| S-014 | Receipts Storage account key | Variable group, 2 GitHub secrets, K8s Secret, `.env` | Receipts, export job | Amit | Eliminate | `id-receipts-prod` with Blob Data Contributor on one container; shared key off | Week 3 | Done |
| S-052 | Payments topic SAS | App settings | Payments, ledger | Anjali | Eliminate | Data Sender and Data Receiver per topic; local auth off | Week 3 | Done |
| S-071 | `sp-deploy-prod` client secret | Azure DevOps variable group | Release pipeline | Platform team | Federate | Service connection converted to workload identity federation | Week 1 | Done |
| S-083 | GitHub Actions `AZURE_CREDENTIALS` | 6 repos | Deploy workflows | Platform team | Federate | `id-deploy-*-prod` with environment-bound FICs | Week 2 | Done |
| S-101 | Card processor API key | App settings | Payments | Anjali | Vault | `kv-payments-prod`, exp 90 days, near-expiry rotation Function | Week 4 | Done |
| S-118 | Partner webhook signing secret | App settings | Webhooks | Anjali | Vault | `kv-webhooks-prod`, dual-secret verification during rotation | Week 5 | Done |
| S-131 | Old reporting tool password | Variable group | Nothing found | Unknown | Delete | Revoked at source after 14-day scream test | Week 2 | Done |

Rekha put this summary of dispositions in the SOC 2 evidence pack:

| Disposition | Count | Evidence |
|---|---|---|
| Eliminated with managed identity, local auth disabled | 86 | Azure Policy compliance report: shared key, SAS and SQL auth disabled |
| Federated (no stored credential) | 14 | Service connection and FIC inventory; zero client secrets on deployment identities |
| Vaulted with owner, expiry and rotation | 31 | Key Vault inventory with `exp` set on every secret; rotation runbooks |
| Deleted and revoked | 9 | Revocation tickets |
| **Total** | **140** | |

### Template 2: role assignment matrix (data plane, per service, per environment)

Read each row as one sentence: who may do what, where, and why. For example, the payments service may read the secrets of one vault, but it can't change them.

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

Rules:

- no **Owner**, **Contributor** or **User Access Administrator** on any workload identity;
- data roles at the narrowest scope the service supports;
- humans only through PIM.

How Azure RBAC works is in [RBAC in one page](#az-governance-policy/h-rbac-in-one-page).

### Template 3: Key Vault standard

The right column does the work. A setting that nobody enforces is only a wish.

| Setting | Standard | Enforced by |
|---|---|---|
| Vault granularity | One per application per environment | Subscription vending and IaC modules |
| Permission model | Azure RBAC (`enableRbacAuthorization: true`) | Azure Policy deny; default from API 2026-02-01 |
| Control-plane API version in IaC | 2026-02-01 or later | Module pinning; older versions retire in steps |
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

"Who was it?" is often the first question after a leak. You won't find it in this list. The first step is about the secret, and it can't wait for a name.

1. **Cancel or change the secret at its source, now.** Do not wait to confirm someone used it. If changing it breaks the services that use it, that is the price of a shared credential. Accept it.
2. **Find every place the secret worked.** Check sign-in logs, SQL audit, Storage logs and Key Vault logs. Start from the moment it was exposed (not from when you found out).
3. **Contain.** Block the source IPs if you know them, turn off the identity or login, and isolate affected workloads.
4. **Scope the data.** What could the secret reach, and what did it reach? Keep the logs as evidence.
5. **Tell people.** Sanjay decides if it is a security incident. Rekha checks what regulators and contracts require you to report. The breach communication process is in [Chapter 9](#sec-devsecops).
6. **Clean up the repository** (rewrite history, ask for caches to be cleared) *after* cancelling the secret.
7. **Fix the whole kind of problem, not just this case.** Which disposition (eliminate, federate, vault) applies? Add the pattern to push protection's custom patterns. Write it in the register.
8. **Blameless review** within five working days.

### After a leak: showing that the stranger is gone

Weeks after a leaked key, somebody asks: "Prove that the attacker is not still inside." Nobody can prove a "never". You can show what you checked, what you found and what would catch it next time.

Think of a lost house key. Changing the lock is not enough if the visitor copied the garage key or left a window open.

A changed secret ends one way in. An attacker may have made another one that lives longer. So look for these:

| Look for | Because |
|---|---|
| New accounts, role assignments, app registrations and credentials | They work without the old key |
| Tokens and shared access links made with the old key | Some stay valid until their own end date |
| Other secrets inside the files that were read | One leak opens the next door |
| Changed code, pipelines, images and scheduled jobs | They can bring the attacker back |
| New forwarding or export rules | Data can leave quietly |

Give the auditor four things:

1. **A timeline:** when the key leaked, when it stopped working, and which logs cover the time between. Say openly where a log is missing.
2. **The list above with results**, and who checked what.
3. **What has changed for good:** no key any more, because the apps use managed identities.
4. **A test:** put a fake test key into a repository, and show that the alarm comes within minutes.

Point 4 convinces more than any document, because it shows the guard at work.

**The mistake:** you say "we rotated the key, so it's over". Then nobody can say what happened between the leak and the rotation.

### One encryption key per service keeps damage small

With a **customer-managed key**, your data in Azure is protected by a key that you hold in Key Vault. You gain control. You also gain a new way to stop everything: when a service can't reach its key, it can't read its data.

Think of one master key for a whole hotel. If it breaks in the lock, no guest gets into any room.

If four services share one key, then one disabled key, one deleted access right or one wrong firewall rule on the vault stops all four. Restoring access later helps, but each service may need its own time, or manual steps, to come back.

Plan the keys by damage:

- **One key per service and environment.** Production never shares a key with test.
- **Separate vaults** where different teams or rules apply. A vault setting hits every key inside.
- **Soft delete and purge protection on**, so a deleted key can come back.
- **Few people** may disable or delete keys, with approval and an alert on each such action.
- **Rotation one service at a time.** Keep the old key version switched on until you've confirmed that the service uses the new one.
- **A practice run** in test: take the access away, watch what users see, and give it back.

More keys mean more work, so create them with Bicep and not by hand. For data without a special rule, keys managed by Microsoft are simpler and can't be broken by you.

**The mistake:** the key plan is drawn for the auditor only. Nobody asks what stops when the key is gone.

## Microsoft Entra and Azure implementation

This section shows the set-up in code, pipelines and infrastructure files.

### 1. C#: one credential, every data service

The service chooses its credential once, at start-up. Production uses the user-assigned identity by name. Development uses the developer's Azure CLI login. Shape notes: `ManagedIdentityId` is available in recent `Azure.Identity` versions; older versions take the client ID as a string (`new ManagedIdentityCredential(clientId)`).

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

The configuration file now has **no secrets**, so it is safe to commit:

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

You may use EF Core and want configuration with only a connection string. Then `Authentication=Active Directory Managed Identity;User Id=<client-id>` in the connection string does the same job, using the driver's own managed identity support. The callback version keeps one credential object for the whole service. Then "how does this service sign in?" has a one-line answer.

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

An Entra admin runs this once per database (a member of the SQL admin group, activated in PIM), ideally from a deployment script:

```sql
-- The name is the managed identity's display name. Entra resolves it to the oid.
CREATE USER [id-settlement-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-settlement-prod];
GRANT EXECUTE ON SCHEMA::settle TO [id-settlement-prod];

-- No db_owner, no db_datawriter on everything. Write through procedures in the settle schema.

-- After all nine services are migrated, the old login goes.
DROP USER IF EXISTS [svc_settlement];
```

Then turn on **Microsoft Entra-only authentication** on the server (in the Bicep below). This turns SQL logins off completely.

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

The platform module creates the namespaces, accounts and servers with local auth off. The important properties (shape only — check each provider's API reference):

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

Cosmos DB data access uses its **own** role assignments (`Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments`), with built-in data roles such as "Cosmos DB Built-in Data Contributor". An Azure RBAC role assignment on the account does not give data access. Check the Cosmos DB RBAC docs for the role IDs and scopes.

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

If your Bicep CLI does not yet know the `2026-02-01` type, it warns and still deploys. The important part is setting `enableRbacAuthorization: true` yourself, so behaviour does not depend on the API version's default. Where to place the private DNS zone (hub or spoke) is covered in [Private endpoints and DNS](#az-private-endpoints-dns) in the Azure Infrastructure track. It is summarised in [Private endpoints vs service endpoints](#az-cheatsheet/h-private-endpoints-vs-service-endpoints).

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

Never log the secret value. The log line records the vendor's key ID, not the key.

The Function above assumes one event per rotation. But Event Grid delivers at least once. So in production, check the secret's current version and tags first. Skip the work if a key newer than the event's version already exists.

### 6. GitHub Actions: federated credential setup

The platform team runs this setup once (shape only — check `az identity federated-credential` flags for your CLI version):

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

There is no `AZURE_CREDENTIALS` secret, no `client-secret` and nothing to expire. In production workflows, pin third-party actions to a full commit SHA (a safety habit for your supply chain, covered in [Chapter 9](#sec-devsecops)).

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

In the pod, the C# code uses `new WorkloadIdentityCredential()` instead of `ManagedIdentityCredential`. It reads the injected `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_FEDERATED_TOKEN_FILE`. Check the docs for how `automountServiceAccountToken: false` works with your workload identity version; the webhook mounts the projected token separately.

### 8. Azure Policy: keep it secretless

Assign built-in policies at the landing zone management group, with **deny** for new resources. The display names below are approximate. Search the built-in definitions for the current names and IDs.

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

How policy as code works, including fixing resources with a managed identity, is in [deployIfNotExists and modify: remediation with a managed identity](#az-governance-policy/h-deployifnotexists-and-modify-remediation-with-a-managed-identity). How the team runs governance is in [Policy as code: rules in a repository, with a pipeline](#ea-governance/h-policy-as-code-rules-in-a-repository-with-a-pipeline).

### Security checklist

"Where do I start?" asks Amit. "At the end," says Sanjay. "Rehearse the runbook once, with an invented leak. Then you'll see which of the other points are missing."

- [ ] Every Azure-hosted service has its own user-assigned managed identity per environment; no shared identities across services.
- [ ] Production code uses an explicit `ManagedIdentityCredential` (or `WorkloadIdentityCredential` on AKS); `DefaultAzureCredential` is restricted or used only in development.
- [ ] Role assignments are data-plane roles at the narrowest scope (topic, container, database, vault); no Owner or Contributor on workload identities.
- [ ] Role assignments are created in IaC before the workload deploys.
- [ ] SQL Entra-only authentication, Storage shared key off, Service Bus, Event Hubs and Cosmos DB local auth off, enforced by Azure Policy deny.
- [ ] All CI/CD uses workload identity federation; zero client secrets on deployment identities; subjects bound to protected environments.
- [ ] AKS uses Workload ID; no pod-managed identity; no keys in Kubernetes Secrets.
- [ ] Key Vaults: RBAC model, purge protection, private endpoint, public access off, one vault per app per environment, audit logs to Log Analytics.
- [ ] IaC uses Key Vault control-plane API 2026-02-01 or later (older versions retire in steps).
- [ ] Every vaulted secret has an owner, an `exp` date and a rotation path; near-expiry events reach the owning team.
- [ ] Apps read secrets by name with short caching or Key Vault references; no secret copied into app settings at deploy time.
- [ ] Secret scanning and push protection are on for every repository, with custom patterns for internal formats. Alerts route to an owned queue, not a shared mailbox.
- [ ] Outbound fetches of user-supplied URLs block link-local and private ranges (IMDS and identity endpoints).
- [ ] The leaked-secret runbook exists, starts with "revoke", and has been rehearsed.

## War stories

One team waited too little, one shared too much, and one deleted the same thing twice.

> **War story:** *The 403 that fixed itself.* A team deployed a new Function with a system-assigned identity. They added its Storage role assignment in the next pipeline stage. The first requests failed with 403. An engineer spent two hours checking firewall rules and SAS settings. By the time they had opened a support ticket, it worked. The app had started before the role assignment existed and had spread to every place that checks it. **Lesson:** create user-assigned identities and their roles first, then deploy the app. Wait ten minutes before you spend an hour debugging a new 403.

> **War story:** *One identity for everything.* A company created one user-assigned identity, `id-platform`, and attached it to 30 Function apps "to keep it simple". It had Contributor on two subscriptions, because one app needed to restart VMs. A flaw in a dependency let an attacker run code in an unimportant webhook Function. With `id-platform`'s token, they listed storage account keys and read everything. **Lesson:** an identity can do everything anyone ever needed it to do. Use one identity per service, data-plane roles only, and nothing that can list keys.

> **War story:** *The vault that was deleted twice.* During a cost clean-up, an engineer's script deleted an "unused" resource group. It held the Key Vault with the customer-managed keys for three Storage accounts. Soft delete and purge protection were on. The vault was recovered within the hour, and the Storage accounts never noticed. A week later, the same script hit a test environment without purge protection. A follow-up step purged its vault, and the test data was lost for ever. **Lesson:** purge protection and delete locks cost nothing, until the day they save everything.

## Interview corner

Practise explaining how you would remove a secret. Then compare with the model answer.

**Q1. System-assigned vs user-assigned managed identity: which do you choose, and why?**

A system-assigned identity is tied to the life of one resource. It is created and deleted with it, cannot be shared, and cannot hold federated credentials.

A user-assigned identity is a resource of its own. You can create it and give it roles before the app exists. It stays through redeployments. It can be attached to several instances of the same service. It can carry federated credentials for AKS or CI.

I choose user-assigned by default, one per service per environment, created in IaC with its role assignments. I allow system-assigned for simple cases with one resource. I never share one identity across different services, because it can then do everything all of them can do.

**Q2. How does code on a VM get a managed identity token, and why does that matter for SSRF?**

The code calls the Instance Metadata Service at `169.254.169.254`, path `/metadata/identity/oauth2/token`. It sends the target resource and, for a user-assigned identity, its client ID.

IMDS requires the `Metadata: true` header and rejects requests with `X-Forwarded-For`. This stops a simple SSRF (where an attacker makes your server fetch a URL) from getting the token. On App Service, Functions and Container Apps, the same job is done by a local identity endpoint plus a secret header from environment variables.

These protections are not guarantees. So any feature that fetches user-supplied URLs must block link-local and private ranges, and the identity must have least-privilege roles.

**Q3. Why not just use DefaultAzureCredential everywhere?**

It is ideal for development, because the same code works with a developer login and in Azure.

In production it is a chain that tries several credential types in order. So an old environment variable (say, a client secret) can silently make the app sign in as a different, more powerful principal. The extra checks add delay. And "how does this service sign in?" has no single answer.

In production I use an explicit `ManagedIdentityCredential` with the user-assigned client ID (or `WorkloadIdentityCredential` on AKS). Locally I use a developer credential. The choice is made at start-up by environment.

**Q4. Explain workload identity federation for GitHub Actions to someone who's used client secrets.**

You do not store a client secret in GitHub. Instead, you put a federated identity credential on a user-assigned managed identity (or an app registration). It says: "trust tokens issued by `token.actions.githubusercontent.com` with subject `repo:org/repo:environment:production` and audience `api://AzureADTokenExchange`".

The job, with `id-token: write`, asks GitHub for a short-lived signed JWT. It then exchanges it at Entra's token endpoint as a client assertion, in a client credentials grant. Entra checks the issuer's signature and the exact subject. Then it returns a short-lived Azure token.

GitHub stores nothing except IDs that are not secret. Nothing expires on a Friday. And because it is tied to a protected environment, only approved jobs match.

**Q5. A developer pushes a storage account key to a public repo. Walk me through the first hour, and the fix.**

First, change the key at once, before you investigate. I accept any outage that causes.

Then check Storage logs from the moment of the push for access by unknown callers. Contain it (turn off public access, block IPs). Work out what data could be reached. Open an incident, so compliance can check whether you must report it. Only then clean up the repository history.

The real fix removes the whole kind of problem:

- move the app to a managed identity with a data-plane role on one container;
- set `allowSharedKeyAccess: false`, so keys stop working completely;
- enforce it with Azure Policy;
- turn on push protection, so the next one is blocked at `git push`.

The review is blameless: the system let a key exist where a developer could copy it.

## Check your understanding

1. **Why does turning off local auth matter if the code already uses a managed identity?**

<details><summary>Answer</summary>

While keys still work, every leaked copy is still a way in. With local auth off, leaked keys are useless.

</details>

2. **What happens to role assignments when a system-assigned identity's resource is deleted and recreated?**

<details><summary>Answer</summary>

The new resource gets a new identity. Old assignments point at a deleted principal. They must be created again, and so must SQL users.

</details>

3. **A GitHub job on a feature branch tries to use an FIC whose subject is `environment:production`. What happens?**

<details><summary>Answer</summary>

Entra finds no matching federated credential and refuses to give a token. Matching is exact.

</details>

4. **Why prefer `ManagedIdentityCredential` over `DefaultAzureCredential` in production?**

<details><summary>Answer</summary>

It gives one predictable way to sign in. The chain can silently pick up an old client secret and act as a different principal.

</details>

5. **You remove a compromised identity's role. Is it locked out immediately?**

<details><summary>Answer</summary>

Not always. Caching and delay can slow it down. Also remove the identity from the resource, stop the workload or cut its network path.

</details>

6. **Which would you choose for a webhook signing secret shared with a partner: managed identity, federation or Key Vault?**

<details><summary>Answer</summary>

Key Vault, with an owner, an expiry date and two-secret checking during rotation. The partner cannot accept an Entra token for it.

</details>

## Key takeaways

1. **The safest secret is the one that does not exist.** Remove, then federate, then vault, then detect, in that order.
2. **Managed identity plus local auth off** is what makes leaked keys useless. Changing only the code does not.
3. **User-assigned, one per service per environment**, roles granted in IaC before deployment, data-plane roles at the narrowest scope.
4. **Explicit credentials in production.** `ManagedIdentityCredential` or `WorkloadIdentityCredential`, not an unrestricted `DefaultAzureCredential` chain.
5. **Federate every pipeline and pod.** GitHub Actions, Azure Pipelines and AKS all support it. Tie subjects to protected environments and locked-down namespaces.
6. **Key Vault: RBAC (the default for new vaults from API 2026-02-01), purge protection, private endpoint, expiry dates and near-expiry events.** Rotate in two phases.
7. **Push protection is the safety net under everything.** When something does leak, cancel it first.

## Next steps

- [Chapter 5 · Zero Trust network and application architecture](#sec-zero-trust)
- [Chapter 9 · Secure SDLC, supply chain and security incident response](#sec-devsecops)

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
- Microsoft Learn: [Customer-managed keys for Azure Storage](https://learn.microsoft.com/azure/storage/common/customer-managed-keys-overview), [Rotate the TDE protector in Azure SQL](https://learn.microsoft.com/azure/azure-sql/database/transparent-data-encryption-byok-key-rotation) and [Disk encryption](https://learn.microsoft.com/azure/virtual-machines/disk-encryption)
