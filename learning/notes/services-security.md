---
title: Chapter 10 · Security, secrets and governance
track: Services
date: 2026-12-01
summary: A leaked connection string and a public storage account push SwiftBite to a zero-password, zero-trust platform built on managed identities, Key Vault, private networking and Azure Policy.
---

## In short

SwiftBite has 8 million users, eight services and a lot of places to hide a password. In one bad week, a database connection string ends up on public GitHub and a storage account full of rider ID documents turns out to be open to the internet. This chapter turns that week into a platform where **no service holds a password**, **no data store is reachable from the internet**, and **guardrails stop mistakes before they ship**. You'll build it with managed identities, Key Vault, private endpoints, Entra ID and Azure Policy.

> **Related tracks:** [Azure Services Field Guide: Ch 6 · Identity, secrets, security posture and governance](#azs-security); [Kubernetes and AKS: Ch 8 · Zero Trust AKS security and identity](#k8s-security).

> **Go deeper:** the [Security and Identity track](#sec-story) takes each step further: [managed identities and Key Vault](#sec-managed-identity/h-what-a-managed-identity-really-is), [Zero Trust with private endpoints](#sec-zero-trust/h-private-endpoints-and-vnet-integration), [Entra ID authorisation](#sec-entra-authz) and [threat modelling with STRIDE](#sec-threat-modeling).

## The crisis

### Tuesday, 09:14: "Is this our password?"

It's a quiet Tuesday. SwiftBite has just passed 8 million users. Varun, a summer intern on the Delivery team, wants to share a load-testing script with a friend at university. He creates a new repository on his personal GitHub account, `swiftbite-load-scripts`, pushes his working folder and makes it public. Inside the folder is `appsettings.Development.json`. Inside that file is this:

```json
"OrderingDb": "Server=tcp:swiftbite-sql-prod.database.windows.net;Database=ordering;User ID=sbadmin;Password=Sw1ftB!te2024;Encrypt=True;"
```

It's not a development password. Months ago, someone debugging a production issue pointed their local settings at production "just for an hour", and the line never went back.

**09:20.** Six minutes after the push, the first failed login attempts appear against `swiftbite-sql-prod` from an IP address nobody recognises. Automated bots scan public GitHub for credentials around the clock. They usually find them within minutes.

**09:31.** Varun's university friend messages him: "Bro, GitHub says your repo has a secret in it?" Varun panics and deletes the repository. He tells nobody for an hour.

**10:42.** Sanjana Kulkarni, the platform lead, sees an Azure SQL auditing alert: a burst of successful logins as `sbadmin` from an unknown address. She pulls Maya Rao into a call.

> **Maya:** "Which app uses `sbadmin`?"
>
> **Sanjana:** "That's the problem. Ordering does. And Payments' reporting job. And Partner Portal. And probably three laptops."
>
> **Maya:** "Rotate it. Now."
>
> **Sanjana:** "If I rotate it, three services go down until we redeploy them with the new password. During lunch."
>
> **Maya:** "Then they go down. Do it."

**10:58.** The password is rotated. Ordering, the Payments reporting job and Partner Portal start failing. Checkout is down for 22 minutes while three teams rush out config updates.

Here's Tuesday morning in order. Notice that deleting the repo changed nothing:

```mermaid
sequenceDiagram
  participant V as Varun
  participant GH as Public GitHub repo
  participant Att as Unknown address
  participant SQL as swiftbite-sql-prod
  participant S as Sanjana
  participant Apps as Three apps sharing sbadmin
  V->>GH: 09:14 pushes appsettings.Development.json with the prod password
  Att->>GH: Bots scan public repos for credentials
  Att->>SQL: 09:20 first failed login attempts
  V->>GH: 09:31 deletes the repo and tells nobody
  Att->>SQL: A burst of successful logins as sbadmin
  SQL->>S: 10:42 auditing alert, logins from an unknown address
  S->>SQL: 10:58 rotates the password
  SQL--xApps: Old password rejected
  Note over S,Apps: Checkout is down for 22 minutes while three teams update config
```

### Thursday, 16:05: the email from a stranger

Two days later, while the team is still writing the postmortem, an email arrives from a security researcher:

> "Your storage account `swiftbiteriderdocs` allows anonymous listing of the container `kyc-uploads`. I can see approximately 41,000 files that look like rider ID cards and driving licences. I have not downloaded them. Please fix this."

Someone had set the container's access level to "Blob" a year earlier so the old Partner Portal could display rider photos without "dealing with auth". The setting quietly stayed on after the feature was removed.

**16:20.** The container is made private. **16:45.** Storage logs show the researcher wasn't the only visitor. **18:00.** Legal, the data protection officer and Maya are in a room drafting a notification to riders.

### Friday: Omkar arrives

Omkar Hegde starts as SwiftBite's first dedicated security engineer the next Monday. Maya had been trying to hire him for months. His first day is spent reading two incident reports. At the end of it he draws one picture on the whiteboard:

> **Omkar:** "You have a password problem, a network problem and a guardrail problem. The password got out because passwords exist. The storage got exposed because it was on the internet. And both mistakes shipped because nothing stops a mistake from shipping. We fix all three. In that order."

That's this chapter.

### First, stop the bleeding: the incident response playbook

Before we build anything new, here's what SwiftBite should have done in the first hour. Keep this table. You will use it one day.

| Phase | What you do | SwiftBite example |
|---|---|---|
| **1. Contain** | Revoke or rotate the leaked secret **immediately**. Block the exposure. Accept short downtime over long compromise. | Rotate `sbadmin`, make the `kyc-uploads` container private, revoke all SAS tokens by rotating the storage keys |
| **2. Assess** | Assume the secret was used. Find out what it could reach and what it actually did. | SQL auditing for every query as `sbadmin` since 09:14; storage logs for anonymous `GetBlob` and `ListBlobs` calls |
| **3. Eradicate** | Remove the secret from every place it lives, including git history. Fix the root cause. | Scan every repo's history with a tool like gitleaks or trufflehog; disable SQL authentication entirely |
| **4. Recover** | Restore service safely. Watch closely for repeat access. | Redeploy services with new config; alert on any login from unknown addresses |
| **5. Notify** | Tell the people the law and your ethics require you to tell, on time. | Data protection authority and affected riders, with legal advice on the local rules and deadlines |
| **6. Learn** | A blameless postmortem. Fix the system, not the person. | "An intern could leak prod credentials" is a system failure, not an intern failure |

> **Watch out!** Deleting a public repository or force-pushing to remove a secret does **not** un-leak it. Forks, caches and bots may already have a copy. The only safe assumption is that the secret is compromised. Rotate it.

> **Aha!** Notice what made the response slow: rotating one password broke three services. A secret that is shared and hard to rotate is a secret you will hesitate to rotate. The real fix is to have no secret to rotate at all.

## The concept in plain English

### Castle-and-moat vs the modern hotel

For years, network security worked like a **castle**. Thick walls on the outside, a moat, one drawbridge. Once you were inside, you could walk into any room. Old corporate networks were built this way: a firewall at the edge, and everything inside trusted everything else.

SwiftBite's monolith on launch day was a small castle. One app, one database, one connection string. The walls were the App Service and SQL firewall rules.

Now picture a **modern hotel**. Anyone can walk into the lobby. But your keycard opens only **your** room, only for **your** stay. The lift checks it. The gym checks it. If someone steals it, it stops working when you check out. And reception can cancel it in one second without changing the locks on every door.

That hotel is **zero trust**.

### Zero trust in three principles

Microsoft describes zero trust with three principles. Here they are in plain English:

| Principle | Plain English | SwiftBite translation |
|---|---|---|
| **Verify explicitly** | Never trust a request because of where it came from. Check who is calling, every time. | Payments checks a token on every call from Ordering, even inside the private network |
| **Use least privilege** | Give every identity only the access it needs, for only as long as it needs it. | Notifications can *receive* from one Service Bus subscription. It cannot send, and it cannot read orders |
| **Assume breach** | Design as if an attacker is already inside. Limit how far they can move. | If Promotions is compromised, it can't reach the Payments database, because the network and the identity both say no |

> **Aha!** Zero trust isn't a product you buy. It's a habit: **every** request proves who it is, **every** identity gets the smallest key, and **every** design asks "what if this part is already compromised?"

### Why secrets are the weakest link

A password, API key or connection string is a **bearer credential**. Whoever holds it *is* you. The database can't tell the difference between Ordering using `sbadmin` and an attacker in another country using `sbadmin`.

Now count how many places SwiftBite's connection string lived before the incident:

1. The App Service configuration of three apps
2. A pipeline variable in Azure DevOps
3. Four developer laptops (in `appsettings.Development.json` and user secrets)
4. A Slack message from month 9 ("here's the prod string for the hotfix")
5. A wiki page called "Prod access (do not share)"
6. One log line, printed by an exception handler that dumped the connection object

That's **secret sprawl**. Every copy is a door, and you only need one to be left open.

Microservices make it worse. A monolith has one database connection. SwiftBite's eight services each talk to three or four things: a database, Service Bus, Storage, Redis, App Configuration. That's more than 30 credentials, each with its own rotation story.

### Identity is the new perimeter

Here's the big idea of this chapter: **instead of giving an app a secret, give it an identity.**

An identity is like a **staff badge issued by the building itself**. You don't carry a copy of the key. You don't choose the badge. Reception (Microsoft Entra ID) knows who you are, and every door asks reception "is this person allowed in?" There's nothing to leak, because the badge only works when *you* wear it.

In Azure, this badge is called a **managed identity**. Azure creates an identity in Entra ID for your App Service, Function, Container App or AKS workload. Your code asks the platform for a **short-lived token**. Azure services like SQL, Service Bus, Storage, Cosmos DB and Key Vault accept that token.

How the token dance works:

1. Your code asks the local identity endpoint for a token for a specific resource, for example "Azure SQL" or "Service Bus".
2. The platform (App Service, Container Apps, the VM's Instance Metadata Service) proves to Entra ID that the request really came from your app's compute. No secret is involved. Azure *knows* which app is running there.
3. Entra ID returns an access token, valid for a limited time (typically about an hour).
4. Your code sends that token to the database or broker. The SDK caches it and refreshes it before it expires.
5. The target service checks the token's signature and asks: does this identity have a role that allows this action?

The same dance as a sequence, for Ordering talking to Azure SQL:

```mermaid
sequenceDiagram
  participant Code as Ordering code
  participant Ep as Local identity endpoint
  participant Entra as Microsoft Entra ID
  participant SQL as Azure SQL
  Code->>Ep: Token for Azure SQL, please
  Ep->>Entra: Platform proves the request came from this app's compute
  Entra-->>Ep: Access token, valid about an hour
  Ep-->>Code: Access token
  Code->>SQL: Connect with the token, no password
  SQL->>SQL: Check the signature and the identity's role
  SQL-->>Code: Connected
  Note over Code,Ep: The SDK caches the token and refreshes it before it expires
```

> **Aha!** With managed identities, there is **no secret anywhere in your code, config, pipeline or laptop**. Varun couldn't have leaked the production database password, because there wouldn't have been one.

### Least privilege and blast radius

**Blast radius** is how much damage one compromised piece can cause. With `sbadmin`, the blast radius was every table in the Ordering database, plus anything else that login could reach. With a managed identity that has only `db_datareader` and `db_datawriter` on the Ordering schema, the blast radius shrinks to "what Ordering could already do".

Least privilege has three dials:

| Dial | Question | Example |
|---|---|---|
| **Action** | What can it do? | Read, not delete |
| **Scope** | On what? | One queue, not the whole namespace |
| **Time** | For how long? | One hour for a human admin, through PIM |

### Defence in depth: layers, not a single wall

Zero trust doesn't throw away the network. It stacks **layers**, so one failure doesn't become a disaster:

| Layer | Question it answers | Azure tools |
|---|---|---|
| Identity | Who are you? | Entra ID, managed identities, Conditional Access |
| Network | Can you even reach me? | Private endpoints, VNets, NSGs, Azure Firewall, WAF |
| Application | Are you allowed to do *this* to *this* object? | JWT validation, app roles, ownership checks |
| Data | If you get the data, can you read it? | Encryption, Always Encrypted, masking, minimisation |
| Governance | Can a mistake even be deployed? | Azure Policy, landing zones, secret scanning |
| Detection | Will we notice? | Defender for Cloud, Sentinel, alerts |

The storage account incident failed at **four** layers at once: no identity required (anonymous access), on the public internet, no governance rule blocked it, and nobody was alerted. Any one layer would have stopped it.

## Monolith vs microservices

| Concern | Monolith | Microservices |
|---|---|---|
| **Attack surface** | One app, one public endpoint, one database | Many services, many endpoints, many data stores, a message broker, a gateway |
| **Number of secrets** | A handful | Dozens, multiplied by environments |
| **Service-to-service trust** | Function calls inside one process. Nothing to secure | Network calls. Every one needs authentication and authorisation |
| **Network** | One app, one firewall rule | East-west traffic between services; needs segmentation |
| **Identity** | One app identity | One identity **per service**, each with its own roles |
| **Blast radius of a compromise** | Everything (it's all one process) | Can be small, *if* you design it with least privilege |
| **Patching and dependencies** | One set of packages | Each service has its own packages and container images |
| **Audit** | One log | Needs correlation across services (Chapter 4) |
| **Governance** | One team can review everything | Needs automated guardrails; humans can't review 40 deploys a day |

**The honest summary:** a monolith has a *smaller* attack surface but a *bigger* blast radius. If an attacker gets into the monolith, they get everything. Microservices give you a much bigger surface but the **chance** of a small blast radius. That chance only becomes real if every service has its own identity, its own narrow permissions and its own network boundary. Microservices with one shared `sbadmin` login are the worst of both worlds: a big surface *and* a big blast radius.

> **Aha!** Splitting a monolith doesn't make it more secure. It makes security **possible to do well** and **easy to do badly**.

## The Azure solution

Omkar's plan has nine steps. Each one closes a door that was open during the bad week.

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    FD["Azure Front Door Premium<br/>WAF + bot protection"]
  end
  subgraph SPOKE["SwiftBite production VNet"]
    APIM["API Management<br/>internal"]
    ACA["Container Apps environment<br/>internal"]
    FW["Azure Firewall<br/>egress allow-list"]
  end
  subgraph DATA["Private endpoints only"]
    SQL["Azure SQL<br/>Entra-only auth"]
    SB["Service Bus<br/>local auth off"]
    ST["Storage<br/>no shared keys, no public access"]
    KV["Key Vault<br/>RBAC"]
  end
  ENTRA["Microsoft Entra ID<br/>managed identities and app roles"]
  FD -->|"Private Link"| APIM
  APIM --> ACA
  ACA --> SQL
  ACA --> SB
  ACA --> ST
  ACA --> KV
  ACA --> FW
  ACA -.->|"tokens"| ENTRA
```

### Step 1: a managed identity for every service

#### System-assigned or user-assigned?

| | System-assigned | User-assigned |
|---|---|---|
| **What it is** | Created with the resource, deleted with it | A standalone Azure resource you create and attach |
| **Lifecycle** | Tied to one app | Independent; survives redeploys and app deletion |
| **Shared?** | No, one per resource | Can be attached to many resources |
| **Grant roles before the app exists?** | No, the identity appears only after the app is created | Yes, create the identity and its roles first in Bicep |
| **Slots and revisions** | Each slot gets its own identity, which complicates swaps | Same identity across slots and revisions |
| **Best for** | Simple, single-resource cases | Services with several compute resources, blue-green deploys, IaC-first teams |

**SwiftBite's rule:** one **user-assigned identity per service per environment**, for example `id-ordering-prod`. All of that service's compute (its Container App, its background job, its slots) uses the same identity. Roles are granted in Bicep *before* the app is deployed, so the first deploy works.

> **Watch out!** Don't share one identity across services "to keep it simple". You'd be rebuilding `sbadmin` with extra steps. One service, one identity.

#### Turning off passwords on the data stores

Managed identities only help if the old doors are closed. SwiftBite turns off **local authentication** (keys, SAS and SQL logins) everywhere it can:

| Service | Setting that closes the password door |
|---|---|
| Azure SQL | Microsoft Entra-only authentication (SQL logins disabled) |
| Service Bus | `disableLocalAuth: true` (no SAS keys) |
| Event Hubs | `disableLocalAuth: true` |
| Storage | `allowSharedKeyAccess: false`, `allowBlobPublicAccess: false` |
| Cosmos DB | `disableLocalAuth: true` (no account keys for data access) |
| App Configuration | `disableLocalAuth: true` |
| Azure Managed Redis | Use Entra ID authentication and disable access keys (check support for your tier) |

#### Azure SQL with a managed identity

First, create a database user for the identity. SQL identities aren't Azure RBAC roles. They're **contained database users** mapped to Entra ID:

```sql
-- Run as the Entra admin of the server, inside the Ordering database
CREATE USER [id-ordering-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [id-ordering-prod];
ALTER ROLE db_datawriter ADD MEMBER [id-ordering-prod];
-- Only if the service runs migrations itself (better: a separate migration identity)
-- ALTER ROLE db_ddladmin ADD MEMBER [id-ordering-prod];
```

Then the connection string has **no password**:

```json
{
  "ConnectionStrings": {
    "OrderingDb": "Server=tcp:swiftbite-sql-prod.database.windows.net;Database=ordering;Authentication=Active Directory Managed Identity;User Id=<client-id-of-id-ordering-prod>;Encrypt=True;"
  }
}
```

`Microsoft.Data.SqlClient` fetches and refreshes the token for you. For a user-assigned identity, `User Id` is the identity's **client ID**. For a system-assigned identity, leave `User Id` out.

> **Try this yourself:** paste that connection string into a public GitHub gist. (Not really. But notice that you *could*, and nothing bad would happen. There's nothing secret in it.)

#### Service Bus, Storage and Cosmos DB in .NET

All modern Azure SDKs accept a `TokenCredential`. Here's the shape (shape only, check names against the package versions you install):

```csharp
using Azure.Identity;
using Azure.Messaging.ServiceBus;
using Azure.Storage.Blobs;
using Microsoft.Azure.Cosmos;

var builder = WebApplication.CreateBuilder(args);

// In production: the exact identity this service should use. No probing, no surprises.
// Locally: your own developer sign-in (az login / Visual Studio).
TokenCredential credential = builder.Environment.IsProduction()
    ? new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!))
    : new DefaultAzureCredential();

builder.Services.AddSingleton(credential);

builder.Services.AddSingleton(_ =>
    new ServiceBusClient("swiftbite-prod.servicebus.windows.net", credential));

builder.Services.AddSingleton(_ =>
    new BlobServiceClient(new Uri("https://swiftbitemedia.blob.core.windows.net"), credential));

builder.Services.AddSingleton(_ =>
    new CosmosClient("https://swiftbite-catalog.documents.azure.com:443/", credential));
```

**Why not `DefaultAzureCredential` in production?** It's a chain: it tries environment variables, workload identity, managed identity, Visual Studio, Azure CLI and more, in order. That's perfect on a laptop. In production it can add start-up latency while it probes, and it can silently pick a different identity than you intended. Be explicit in production; be convenient on laptops.

> **Watch out!** Older code used `ManagedIdentityCredential("<client-id>")`. Newer `Azure.Identity` versions prefer the `ManagedIdentityId` helper shown above. Same idea; check which your version supports.

#### Data-plane roles: the right key for each door

Azure has two kinds of permissions:
- **Control plane**: manage the resource (create a queue, change a setting). Roles like Contributor.
- **Data plane**: use the resource (send a message, read a blob). Roles like "Service Bus Data Sender".

Your services need **data-plane** roles only. Here's SwiftBite's map:

| Service identity | Resource | Role | Scope |
|---|---|---|---|
| id-ordering-prod | Service Bus | Azure Service Bus Data Sender | Topic `order-events` |
| id-notifications-prod | Service Bus | Azure Service Bus Data Receiver | Subscription `notifications` on `order-events` |
| id-catalog-prod | Storage | Storage Blob Data Reader | Container `menu-images` |
| id-partnerportal-prod | Storage | Storage Blob Data Contributor | Container `menu-images` |
| id-delivery-prod | Event Hubs | Azure Event Hubs Data Receiver | Event hub `rider-locations` |
| id-catalog-prod | Cosmos DB | Cosmos DB Built-in Data Reader (a Cosmos DB data-plane role) | Container `menus` |
| every service | App Configuration | App Configuration Data Reader | The store |
| id-payments-prod | Key Vault | Key Vault Secrets User | The Payments vault |
| id-ordering-prod | Azure SQL | `db_datareader` + `db_datawriter` (database roles) | Ordering database |

> **Aha!** Look at the **Scope** column. Notifications can't read the Ordering subscription, can't send messages, and can't touch any other topic. If Notifications is ever compromised, the attacker gets a firehose of order events they could already see, and nothing more.

Here's part of that map as a picture. Each arrow is one role, and each target is the smallest scope that works:

```mermaid
flowchart LR
  ord["Managed identity<br/>id-ordering-prod"]
  noti["Managed identity<br/>id-notifications-prod"]
  cat["Managed identity<br/>id-catalog-prod"]
  pay["Managed identity<br/>id-payments-prod"]
  subgraph sbns["Service Bus namespace"]
    topic["Topic order-events"]
    subn["Subscription notifications"]
  end
  img["Blob container menu-images"]
  kv["Payments Key Vault"]
  sql[("Ordering database<br/>Azure SQL")]
  ord -->|"Data Sender"| topic
  ord -->|"db_datareader and db_datawriter"| sql
  noti -->|"Data Receiver"| subn
  cat -->|"Blob Data Reader"| img
  pay -->|"Secrets User"| kv
```

> **Watch out!** Cosmos DB's data-plane RBAC uses its **own** role definitions and assignments (`sqlRoleAssignments` on the account), not the normal Azure RBAC role assignment resource. Azure SQL uses database users. Everything else uses normal Azure RBAC. Three systems, one idea.

#### The Bicep: identity first, roles second, app third

```bicep
param location string = resourceGroup().location
param serviceBusName string

resource orderingIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-ordering-prod'
  location: location
}

resource sb 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' existing = {
  name: serviceBusName
}

resource orderEvents 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' existing = {
  parent: sb
  name: 'order-events'
}

// Built-in role: Azure Service Bus Data Sender (check the role ID in the docs)
var serviceBusDataSender = '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39'

resource orderingCanSend 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(orderEvents.id, orderingIdentity.id, serviceBusDataSender)
  scope: orderEvents
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', serviceBusDataSender)
    principalId: orderingIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output clientId string = orderingIdentity.properties.clientId
```

Three details that save hours:
- `guid(...)` gives the role assignment a **stable name**, so re-running the template doesn't create duplicates.
- `principalType: 'ServicePrincipal'` avoids a replication-delay error when the identity was created seconds ago.
- The scope is the **topic**, not the namespace.

### Step 2: no secrets in pipelines or Kubernetes either

The app no longer has a password. But the **deployment pipeline** had one: a service principal secret stored in GitHub, with Owner on the whole subscription. That's the most powerful credential SwiftBite owns, sitting in a CI system that runs third-party code on every build.

The fix is **workload identity federation**: Entra ID trusts a token that GitHub (or Kubernetes) issues, so no long-lived secret is needed.

#### GitHub Actions with OIDC

1. Create a user-assigned identity (or app registration) for the pipeline, for example `id-deploy-ordering-prod`.
2. Add a **federated credential** that says: "trust GitHub tokens for repo `swiftbite/ordering`, environment `production`".
3. Grant it the narrowest role that can deploy: Contributor on the Ordering resource group, not Owner on the subscription.

```yaml
# .github/workflows/deploy.yml (shape only)
permissions:
  id-token: write   # lets the job request an OIDC token from GitHub
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production   # must match the federated credential's subject
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}        # not a secret
          tenant-id: ${{ vars.AZURE_TENANT_ID }}        # not a secret
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: az deployment group create -g rg-ordering-prod -f infra/main.bicep
```

The federated credential's subject looks like `repo:swiftbite/ordering:environment:production`. A pull request from a fork can't get that token, and a different repo can't either.

> **Aha!** The three IDs in that workflow are **not secrets**. They're like a username without a password. The trust comes from GitHub signing a token that says "this is the production environment of that exact repo", and Entra ID checking that signature.

#### AKS workload identity

If Dispatch runs on AKS (Chapter 8), pods get identities the same way:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: dispatch-sa
  namespace: delivery
  annotations:
    azure.workload.identity/client-id: "<client-id-of-id-dispatch-prod>"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: dispatch
  namespace: delivery
spec:
  template:
    metadata:
      labels:
        azure.workload.identity/use: "true"
    spec:
      serviceAccountName: dispatch-sa
      containers:
        - name: dispatch
          image: swiftbite.azurecr.io/dispatch:1.42.0
```

The cluster needs the OIDC issuer and workload identity features turned on, and the identity needs a federated credential with the subject `system:serviceaccount:delivery:dispatch-sa`. Then `DefaultAzureCredential` (or `WorkloadIdentityCredential`) in the pod just works.

| Where code runs | How it gets an identity without a secret |
|---|---|
| App Service, Functions, Container Apps | Managed identity |
| AKS pods | Workload identity (federated with the cluster's OIDC issuer) |
| GitHub Actions | OIDC federated credential |
| Azure DevOps pipelines | Workload identity federation service connection |
| A developer laptop | Their own Entra sign-in (`az login`, Visual Studio) |
| Another cloud or on-premises | Workload identity federation with that platform's tokens, or Azure Arc |

### Step 3: Key Vault for the secrets that still must exist

Not everything speaks Entra ID. SwiftBite still has:
- the **PayFlow API key** (the payment provider issues it),
- **webhook signing secrets** for PayFlow callbacks,
- an **SMS provider token** for Notifications,
- **TLS certificates** for custom domains.

These go into **Azure Key Vault**, and Key Vault is accessed with... a managed identity. The chain of trust ends at an identity, never at a password.

#### Access policies or RBAC?

| | Access policies (legacy) | Azure RBAC (recommended) |
|---|---|---|
| **Granularity** | Whole vault, per object type | Down to a single secret if needed |
| **Managed with** | A vault-specific list | Standard Azure role assignments, PIM, Policy |
| **Who can grant access** | Anyone with Contributor on the vault, which is a known escalation path | Only people allowed to assign roles |
| **Audit and governance** | Separate model | Same as everything else in Azure |

**Rule:** use the **Azure RBAC permission model** for every new vault. Common roles: **Key Vault Secrets User** (read secret values), **Key Vault Secrets Officer** (manage secrets), **Key Vault Crypto User** (use keys), **Key Vault Certificates Officer**.

#### What goes in a vault

| Object | What it is | SwiftBite example |
|---|---|---|
| **Secret** | Any small sensitive value | PayFlow API key, SMS token |
| **Key** | A cryptographic key; the private part never leaves the vault | Key for encrypting rider documents (customer-managed key) |
| **Certificate** | A certificate plus its key, with auto-renewal from supported issuers | `api.swiftbite.example` TLS certificate |

**One vault per service per environment** (`kv-payments-prod`, `kv-notifications-prod`). Small vaults mean small blast radius and simple access rules.

#### Soft delete and purge protection

Soft delete is always on for Key Vault now: a deleted secret or vault can be recovered during a retention period. **Purge protection** stops anyone, even an admin, from permanently deleting it before that period ends. Turn it on for production. It protects you from attackers *and* from tired engineers.

#### Using secrets without calling Key Vault on every request

Three good ways to get a secret into your app:

**1. Key Vault references in App Service or Functions settings.** The platform resolves them; your code just reads a setting:

```text
PayFlow__ApiKey = @Microsoft.KeyVault(SecretUri=https://kv-payments-prod.vault.azure.net/secrets/payflow-api-key/)
```

Container Apps has the same idea: a secret that references a Key Vault secret, read with the app's managed identity.

**2. Key Vault references in Azure App Configuration**, resolved by the App Configuration provider with your identity.

**3. The .NET configuration provider**, which loads secrets at start-up and reloads them on a timer:

```csharp
builder.Configuration.AddAzureKeyVault(
    new Uri("https://kv-payments-prod.vault.azure.net/"),
    credential,
    new AzureKeyVaultConfigurationOptions
    {
        ReloadInterval = TimeSpan.FromMinutes(30) // pick up rotated secrets without a restart
    });

var payFlowKey = builder.Configuration["payflow-api-key"];
```

> **Watch out!** Never call Key Vault inside your request path ("get the secret, then call PayFlow"). Key Vault has service limits, and at dinner rush you'll get throttled with 429s. Load at start-up, cache in memory, refresh on a timer.

#### Rotation without downtime

The bad week's rotation took checkout down because there was **one** password and **three** consumers. The pattern for secrets you can't eliminate is **two active credentials**:

1. PayFlow allows two API keys at once: key A and key B.
2. The vault holds key A. All apps use it.
3. To rotate: generate key B at PayFlow, write it as a **new version** of the secret in Key Vault.
4. Apps pick it up on their next reload (within 30 minutes).
5. After the reload window, revoke key A at PayFlow.

Key Vault can publish a `SecretNearExpiry` event to **Event Grid**. A small Azure Function can listen and run steps 3–5 automatically.

#### The zero-password end state

```mermaid
flowchart TB
  subgraph SVC["SwiftBite services"]
    ORD["Ordering<br/>id-ordering-prod"]
    PAY["Payments<br/>id-payments-prod"]
    NOT["Notifications<br/>id-notifications-prod"]
  end
  ENTRA["Microsoft Entra ID<br/>issues short-lived tokens"]
  subgraph AZ["Azure resources: no keys, no passwords"]
    SQL["Azure SQL<br/>Entra-only"]
    SB["Service Bus<br/>local auth off"]
    KV["Key Vault<br/>RBAC"]
  end
  EXT["Third parties<br/>PayFlow, SMS provider"]
  ORD -->|"token"| SQL
  ORD -->|"token"| SB
  NOT -->|"token"| SB
  PAY -->|"token"| KV
  KV -->|"API key, loaded at start-up"| PAY
  PAY --> EXT
  SVC -.-> ENTRA
```

The only real secrets left are the ones a third party forces on you, and they live in one place, readable by one identity.

### Step 4: get the data stores off the internet

The storage account was readable by **anyone on the internet**. Even with perfect identity, it's wise not to be reachable at all. Three Azure features are easy to mix up:

| | VNet integration | Private endpoint | Service endpoint |
|---|---|---|---|
| **Direction** | **Outbound**: lets your app's traffic go *into* a VNet | **Inbound**: gives a PaaS resource a private IP *in* your VNet | Outbound from a subnet to a PaaS service over the Azure backbone |
| **Used on** | App Service, Functions | SQL, Storage, Service Bus, Key Vault, Cosmos DB, Redis, App Configuration… | Subnets |
| **Public endpoint of the target** | Unchanged | Can be **disabled entirely** | Still exists; you restrict it to your subnet |
| **Works from on-premises / peered VNets** | n/a | Yes | No |
| **Data exfiltration protection** | n/a | Strong: you connect to *your* resource only | Weaker: subnet can reach any instance of that service type unless you add policies |
| **SwiftBite use** | App Service apps reach private endpoints | Every data store | Avoid for new designs |

**SwiftBite's pattern:** every data store gets a **private endpoint** and has **public network access disabled**. App Service apps use **VNet integration** to reach them. The Container Apps environment lives *inside* the VNet.

#### Private DNS: the part that always breaks

A private endpoint gives `swiftbite-sql-prod.database.windows.net` a private IP like `10.20.4.5`. But DNS must **return** that private IP. Azure does it with a CNAME to `swiftbite-sql-prod.privatelink.database.windows.net` and a **private DNS zone** `privatelink.database.windows.net` linked to your VNet.

> **Watch out!** If the private DNS zone isn't linked to the VNet your app runs in, DNS returns the **public** IP. Since you disabled public access, the connection is refused. This is the most common private endpoint outage in the world. Test with `nslookup` from inside the VNet: you should see a `10.x` address.

Each service type has its own zone, for example `privatelink.servicebus.windows.net`, `privatelink.blob.core.windows.net`, `privatelink.vaultcore.azure.net`. Manage them centrally in the hub and create them with Azure Policy (`deployIfNotExists`), so no team forgets.

#### Hub-and-spoke, NSGs, firewall and egress

| Piece | What it does | SwiftBite setup |
|---|---|---|
| **Hub VNet** | Shared network services | Azure Firewall, DNS Private Resolver, Bastion, VPN to the office |
| **Spoke VNets** | One per workload and environment | `vnet-swiftbite-prod`, `vnet-swiftbite-staging`, peered to the hub |
| **Subnets** | Separate tiers | Container Apps, private endpoints, APIM, jobs |
| **NSGs** | Allow or deny traffic by IP and port per subnet | Private endpoint subnet only accepts traffic from app subnets |
| **Azure Firewall** | Central inspection and **egress control** | Outbound allowed only to `api.payflow.example`, the SMS provider and Microsoft services |
| **Route tables (UDRs)** | Force outbound traffic through the firewall | `0.0.0.0/0` → firewall |

> **Aha!** Egress control is the forgotten half of network security. If an attacker gets code running inside Promotions, the first thing they want is to **send data out**. A firewall that only allows known destinations turns "data breach" into "blocked connection, and an alert".

#### Containers in a private network

- **Container Apps:** create the environment with your own VNet and as **internal**, so apps have no public IP. Expose only what the gateway needs.
- **AKS:** use a **private cluster** (the API server has no public endpoint) or at least authorised IP ranges. Use **network policies** (for example Azure CNI powered by Cilium, or Calico) so pods can only talk to the pods they need.

#### The edge: WAF on Front Door

Public traffic enters through **Azure Front Door Premium** with **Web Application Firewall**:
- **Managed rule sets** block common attacks (SQL injection, cross-site scripting).
- **Bot protection** fights scrapers (remember the menu scraper from Chapter 7).
- **Rate-limit rules** stop floods per client IP.
- **Private Link origins** let Front Door reach your internal APIM or apps privately, so the origin has no public endpoint to bypass the WAF.

```mermaid
flowchart TB
  USER["Customers, riders, partners"] --> FD["Front Door Premium<br/>WAF, bot rules, rate limits"]
  FD -->|"Private Link"| APIM["API Management<br/>internal mode"]
  subgraph HUB["Hub VNet"]
    FW["Azure Firewall"]
    DNS["Private DNS zones<br/>and resolver"]
  end
  subgraph SPOKE["Spoke: swiftbite-prod"]
    APIM
    ACA["Container Apps<br/>internal environment"]
    PE["Private endpoints<br/>SQL, Storage, Service Bus, Key Vault"]
  end
  APIM --> ACA
  ACA --> PE
  ACA -->|"all outbound"| FW
  FW --> NET["Allowed internet destinations only<br/>PayFlow, SMS provider"]
  SPOKE -.->|"peering"| HUB
```

### Step 5: services prove who they are to each other

Inside the private network, should Payments trust any request that reaches it? Zero trust says **no**. Here are the options:

| Option | How it works | Strength | Watch out |
|---|---|---|---|
| **Network trust only** | "If it reached me, it's from us" | Simple | One compromised pod can call anything. Not zero trust |
| **Shared API key per service** | Callers send a key in a header | Easy | It's a secret. Sprawl, rotation, leaks. Back to the bad week |
| **Entra ID tokens with app roles** | Caller gets a token for the target API using its managed identity; target validates it and checks the role | Strong identity, least privilege per action, no secrets | Small token-acquisition cost (cached); need app registrations for each API |
| **mTLS through a service mesh** | Sidecars or the mesh encrypt every hop and verify both sides' certificates | Encrypts and authenticates all traffic automatically | Platform complexity; mesh identity is about *workloads*, not business permissions |
| **Both** | mTLS for transport, tokens for authorisation | Defence in depth | Most moving parts |

**SwiftBite's choice:** **Entra ID tokens with app roles** for every service-to-service call, plus mTLS where the platform gives it cheaply (Dapr in Container Apps, or the Istio-based mesh add-on in AKS).

#### The caller: Ordering gets a token for Payments

```csharp
// Ordering: a delegating handler that adds a token to calls to Payments
public sealed class PaymentsAuthHandler(TokenCredential credential) : DelegatingHandler
{
    private static readonly string[] Scopes = ["api://swiftbite-payments/.default"];

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken ct)
    {
        // The SDK caches tokens; this is cheap after the first call
        var token = await credential.GetTokenAsync(new TokenRequestContext(Scopes), ct);
        request.Headers.Authorization = new("Bearer", token.Token);
        return await base.SendAsync(request, ct);
    }
}

builder.Services.AddTransient<PaymentsAuthHandler>();
builder.Services.AddHttpClient("payments", c => c.BaseAddress = new Uri("https://payments.internal"))
    .AddHttpMessageHandler<PaymentsAuthHandler>()
    .AddStandardResilienceHandler(); // Chapter 5
```

#### The callee: Payments validates every token

```csharp
// Payments: validate the JWT and require an app role
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorization(o =>
{
    o.AddPolicy("CanCharge", p => p.RequireRole("Payments.Charge"));
    o.AddPolicy("CanRefund", p => p.RequireRole("Payments.Refund"));
});

app.MapPost("/charges", ChargeHandler).RequireAuthorization("CanCharge");
app.MapPost("/refunds", RefundHandler).RequireAuthorization("CanRefund");
```

The Payments app registration defines app roles `Payments.Charge` and `Payments.Refund`. Only `id-ordering-prod` is assigned `Payments.Charge`. Only the Support tool's identity gets `Payments.Refund`. Promotions gets neither, so even from inside the network, Promotions can't charge a card.

Here's one allowed call and one refused call, side by side:

```mermaid
sequenceDiagram
  participant Ord as Ordering
  participant Entra as Microsoft Entra ID
  participant Pay as Payments
  participant Pro as Promotions
  Ord->>Entra: Managed identity asks for a token for the Payments API
  Entra-->>Ord: Token with app role Payments.Charge
  Ord->>Pay: POST /charges with the bearer token
  Pay->>Pay: Validate issuer, audience, expiry and the role
  Pay-->>Ord: Charge accepted
  Pro->>Pay: POST /charges, token has no Payments role
  Pay->>Pay: Token is valid but the role is missing
  Pay-->>Pro: 403 Forbidden
```

> **Aha!** App roles answer a question the network can't: not "can this pod reach that pod?" but "is **Ordering** allowed to **charge**?" That's least privilege at the level of business actions.

#### What about the user?

The **user's** identity matters too: Ananya should only see Ananya's orders. Two common patterns:
- The gateway validates the user's token (Chapter 7) and passes trusted claims (like the customer ID) to services. Services still check ownership.
- For calls that must act *as the user* across services, use the **on-behalf-of** flow to exchange the user's token for one scoped to the downstream API.

> **Watch out!** Don't blindly forward the user's token to every downstream service. A token meant for the mobile BFF shouldn't be accepted by Payments. Check the **audience** on every token.

### Step 6: protect the data itself

Identity and network decide **who can reach** data. Data protection decides **what they get** if something goes wrong anyway.

| Control | What it does | Azure | SwiftBite use |
|---|---|---|---|
| **Encryption at rest** | Data on disk is encrypted | On by default for SQL, Storage, Cosmos DB and more, with platform-managed keys | Everywhere, automatically |
| **Customer-managed keys (CMK)** | You own the encryption key in Key Vault or Managed HSM | Supported by most data services | Rider ID documents only, because a regulator or partner may require it |
| **Encryption in transit** | TLS on every connection | Enforce a minimum TLS version (1.2 or later) | Everywhere; `Encrypt=True` on SQL |
| **Always Encrypted** | Columns are encrypted in the client; the database never sees plaintext | Azure SQL | Rider government ID numbers |
| **Dynamic data masking** | Shows masked values to less-privileged users | Azure SQL | Support staff see `+91 ******4321` |
| **Row-level security** | Database filters rows per user or tenant | Azure SQL | Partner Portal staff see only their own restaurant's orders |
| **Minimisation** | Don't collect or keep what you don't need | Design choice | Delivery keeps a rider's route for 30 days, not forever |

> **Watch out!** Customer-managed keys aren't free security. If the key is deleted or the vault is unreachable, **your own data becomes unreadable**. Use CMK only where a real requirement exists, and protect the key with purge protection.

#### Payments: the best data is data you never hold

SwiftBite never stores card numbers. The mobile app sends card details straight to PayFlow, which returns a **token** like `pf_tok_8x2...`. SwiftBite stores the token, not the card. This keeps most of SwiftBite out of the heaviest card-industry compliance scope, because no SwiftBite system ever sees a full card number.

#### PII across services

Personal data spreads across microservices like glitter. Ananya's phone number might be in Customer Accounts, Ordering, Delivery and Notifications. Two rules:
1. **Each service keeps only the personal data it needs**, for only as long as it needs it. Delivery needs a drop-off address for an active order, not Ananya's history.
2. **Erasure is an event.** When Ananya asks to delete her account, Customer Accounts publishes a `CustomerErasureRequested` event. Every service that holds her data subscribes and deletes or anonymises. Track completion per service.

Here's that erasure as a fan-out:

```mermaid
flowchart LR
  req["Ananya asks to delete her account"] --> ca["Customer Accounts"]
  ca -->|"publishes"| ev["CustomerErasureRequested event"]
  ev --> ord["Ordering<br/>deletes or anonymises"]
  ev --> del["Delivery<br/>deletes or anonymises"]
  ev --> noti["Notifications<br/>deletes or anonymises"]
  ord -->|"done"| track["Completion tracked per service"]
  del -->|"done"| track
  noti -->|"done"| track
```

And never log personal data (Chapter 4). Logs are copied to more places than databases.

**Data residency:** choose regions that satisfy the laws where SwiftBite operates, and remember that backups, logs and replicas count too (Chapter 11 discusses multi-region trade-offs).

### Step 7: secure the application code

Identity, network and data controls don't help if the API itself lets Ananya read Rohit's order. The **OWASP API Security Top 10 (2023)** lists the most common API weaknesses. Here they are, translated to SwiftBite:

| OWASP API risk | What it looks like at SwiftBite | Defence |
|---|---|---|
| **API1: Broken object level authorisation** | Ananya changes `/orders/ORD-7781` to `/orders/ORD-7782` and sees a stranger's order and address | Check ownership in **every** service, on every object |
| **API2: Broken authentication** | A service accepts tokens without checking audience or expiry | Validate issuer, audience, expiry and signature everywhere |
| **API3: Broken object property level authorisation** | The order API returns the rider's phone number and home zone to the customer | Return DTOs built for each caller, never raw entities |
| **API4: Unrestricted resource consumption** | `/menus?pageSize=100000` melts Catalog | Limits on page size, payload size, rate limits at the gateway |
| **API5: Broken function level authorisation** | A customer token can call `/admin/refunds` | Role checks on admin endpoints; separate admin APIs |
| **API6: Unrestricted access to sensitive business flows** | Bots grab every "first order free" promo code | Bot protection, per-account limits, fraud checks |
| **API7: Server-side request forgery (SSRF)** | Partner Portal's "import menu image from URL" fetches `http://169.254.169.254/...` | Allow-list hosts, block private IP ranges, egress firewall |
| **API8: Security misconfiguration** | Detailed exception pages in production; a public storage container | Secure defaults, Azure Policy, config reviews |
| **API9: Improper inventory management** | An old `/v1` endpoint without auth that everyone forgot | API inventory in APIM, retire old versions (Chapter 7) |
| **API10: Unsafe consumption of APIs** | SwiftBite trusts PayFlow webhooks without verifying signatures | Verify webhook signatures, validate third-party data like user input |

The number-one risk deserves code, because it's the one that bites hardest:

```csharp
// Ordering: never trust an ID from the URL on its own
app.MapGet("/orders/{orderId}", async (string orderId, ClaimsPrincipal user, OrderingDb db) =>
{
    var customerId = user.FindFirstValue("swiftbite_customer_id");
    if (customerId is null) return Results.Unauthorized();

    var order = await db.Orders.AsNoTracking()
        .Where(o => o.Id == orderId && o.CustomerId == customerId) // ownership in the query
        .Select(o => new OrderView(o.Id, o.Status, o.TotalAmount, o.EtaMinutes))
        .SingleOrDefaultAsync();

    // 404, not 403: don't confirm that someone else's order exists
    return order is null ? Results.NotFound() : Results.Ok(order);
}).RequireAuthorization();
```

> **Aha!** Put the ownership check **in the query**, not after it. "Load the order, then check the owner" works until someone adds a new endpoint and forgets the second line.

#### Supply chain: the code you didn't write

Most of SwiftBite's running code comes from NuGet packages and base images. Protect that supply chain:

| Practice | Tool |
|---|---|
| Find vulnerable packages | Dependabot, `dotnet list package --vulnerable`, GitHub dependency review |
| Scan container images | Microsoft Defender for Containers (registry and runtime scanning) |
| Small, hardened base images | Microsoft's chiseled or distroless .NET images; run as non-root |
| Know what's inside | Generate an SBOM (software bill of materials), for example with Microsoft's `sbom-tool` |
| Prove images are yours | Sign images (for example with Notation) and verify signatures before deploy |
| Pin dependencies | Lock files, pinned base image digests, pinned GitHub Action versions |

### Step 8: secure the humans

The bad week involved people, not just code: a developer with production credentials on a laptop, an engineer who left a container public. Human identity needs the same zero-trust thinking.

| Control | What it does | SwiftBite rule |
|---|---|---|
| **MFA** | A second factor for every sign-in | Required for everyone, phishing-resistant (passkeys or FIDO2 keys) for admins |
| **Conditional Access** | Rules on *how* people can sign in | Production access only from managed, compliant devices |
| **Privileged Identity Management (PIM)** | Just-in-time elevation: request a role, with a reason and approval, for a few hours | Nobody holds standing Owner or Contributor on production |
| **Access reviews** | Regular "does this person still need this?" checks | Quarterly for production groups |
| **Break-glass accounts** | Two emergency admin accounts excluded from normal policies | Long random credentials or FIDO2 keys stored securely, every sign-in alerts the whole security team |
| **No personal accounts in production data** | Engineers debug with logs and traces, not live database queries | Read-only, audited, time-boxed access via PIM when truly needed |

> **Aha!** "Nobody has standing production access" sounds scary until you realise how many incidents start with an over-privileged human account. PIM makes admin access **rare, visible and temporary**.

### Step 9: guardrails at scale with governance

Here's the uncomfortable truth from the storage incident: **someone made a reasonable-looking change a year ago, and nothing stopped it.** At 40 deployments a day, humans can't review every setting. You need **guardrails**: rules the platform enforces automatically.

#### Management groups and subscriptions

```mermaid
flowchart TB
  ROOT["Tenant root group"] --> SB["SwiftBite"]
  SB --> PLAT["Platform<br/>identity, connectivity, management"]
  SB --> LZ["Landing zones"]
  SB --> SANDBOX["Sandbox<br/>experiments, no prod data"]
  LZ --> PROD["Production<br/>subscription per workload"]
  LZ --> NONPROD["Non-production<br/>dev, test, staging"]
```

Policies assigned at a management group apply to **every subscription underneath**. Put "no public storage" on **Landing zones**, and no team can create a public storage account in production or non-production, ever.

This structure comes from the **Cloud Adoption Framework (CAF) landing zones**: a **platform** landing zone for shared things (hub network, identity, logging) and **application** landing zones where workload teams deploy, inside guardrails they don't have to think about.

#### Azure Policy: the rule that would have saved the rider documents

Azure Policy evaluates resources against rules and can **audit**, **deny**, **modify** or **deploy** fixes automatically.

| Effect | What it does | Example |
|---|---|---|
| **Audit** | Flags non-compliant resources, doesn't block | "Show me storage accounts without private endpoints" |
| **Deny** | Blocks the create or update | "No storage account may allow public blob access" |
| **Modify** | Changes properties or tags on create/update | Add the `costCenter` tag from the resource group |
| **DeployIfNotExists** | Deploys a related resource if missing | Create the private DNS zone record for every new private endpoint |
| **Append** | Adds fields to the request | Add a default network rule |

Azure has a **built-in** policy for exactly the storage problem ("Storage account public access should be disallowed"). Here's the same idea written as a custom rule so you can see how it works:

```json
{
  "mode": "Indexed",
  "policyRule": {
    "if": {
      "allOf": [
        { "field": "type", "equals": "Microsoft.Storage/storageAccounts" },
        {
          "field": "Microsoft.Storage/storageAccounts/allowBlobPublicAccess",
          "notEquals": "false"
        }
      ]
    },
    "then": { "effect": "deny" }
  }
}
```

And assigning a built-in policy at the landing zones management group with Bicep (shape only):

```bicep
targetScope = 'managementGroup'

param builtInPolicyDefinitionId string // look up "Storage account public access should be disallowed"

resource denyPublicStorage 'Microsoft.Authorization/policyAssignments@2024-04-01' = {
  name: 'deny-public-blob'
  properties: {
    displayName: 'Storage accounts must not allow public blob access'
    policyDefinitionId: builtInPolicyDefinitionId
    parameters: {
      effect: { value: 'Deny' }
    }
  }
}
```

SwiftBite's starter policy set:

| Policy | Effect |
|---|---|
| Storage accounts must not allow public blob access | Deny |
| Storage accounts should prevent shared key access | Deny |
| Azure SQL should use Entra-only authentication | Deny (after migration) |
| Service Bus, Event Hubs, Cosmos DB should have local auth disabled | Deny |
| Key Vaults should use the RBAC permission model and have purge protection | Deny |
| PaaS resources should disable public network access | Audit first, then Deny |
| Private endpoints get DNS records in the central private DNS zones | DeployIfNotExists |
| Resources must have `service`, `team`, `env` and `costCenter` tags | Deny or Modify |
| Allowed regions only | Deny |
| Diagnostic settings send logs to the central Log Analytics workspace | DeployIfNotExists |

> **Watch out!** Don't switch on 40 `deny` policies on a Friday. Start in **audit** mode, look at what would break, fix the real issues, then switch to deny. The goal is guardrails, not a wall that stops every deployment.

#### Defender for Cloud and Sentinel

- **Microsoft Defender for Cloud** continuously checks your setup against security recommendations and gives you a **secure score**. Its paid plans add threat protection for servers, containers, storage (including malware scanning on upload), Key Vault, SQL and more. SwiftBite tracks secure score weekly, like a fitness tracker for the platform.
- **Microsoft Sentinel** is Azure's SIEM: it collects security signals across Azure, Entra ID, GitHub and more, correlates them and raises incidents. For SwiftBite it would have connected "secret found on GitHub" and "successful SQL login from an unknown IP" into one alert, at 09:21 instead of 10:42.

#### Stop secrets before they leave the laptop

The cheapest fix for the original leak:
- **GitHub secret scanning** finds known secret patterns in repositories and alerts you (and, for many providers, the provider itself).
- **Push protection** blocks a push that contains a detected secret, before it ever reaches GitHub.
- **Pre-commit hooks** with a scanner like gitleaks catch secrets on the developer's machine.
- **Org policy**: no work code in personal repositories; make new repos private by default.

But remember the lesson of this chapter: scanning is the safety net. **Not having secrets** is the real fix.

### The new-service security checklist

Every new SwiftBite service must tick these before its first production deploy. Lakshmi Iyer made it part of the "production readiness review".

**Identity**
- [ ] Has its own user-assigned managed identity per environment
- [ ] Uses data-plane roles at the narrowest scope (topic, container, database role)
- [ ] No connection strings, keys or passwords in code, config or pipeline variables
- [ ] Pipeline deploys with OIDC federation, scoped to its own resource group

**Secrets**
- [ ] Third-party secrets are in the service's own Key Vault (RBAC model, purge protection on)
- [ ] Secrets are loaded at start-up and reloaded on a timer, never per request
- [ ] A rotation runbook exists, ideally automated

**Network**
- [ ] Data stores have private endpoints and public network access disabled
- [ ] DNS resolves to private IPs from inside the VNet (tested)
- [ ] Outbound traffic goes through the firewall; destinations are allow-listed
- [ ] Only the gateway is reachable from outside

**Application**
- [ ] Validates JWTs (issuer, audience, expiry) and app roles on every endpoint
- [ ] Ownership checks in queries (OWASP API1)
- [ ] Input limits, page-size limits and payload limits
- [ ] Webhooks and third-party responses are verified and validated

**Data**
- [ ] Holds only the personal data it needs, with a retention period
- [ ] Subscribes to `CustomerErasureRequested`
- [ ] Never logs personal data or secrets

**Supply chain**
- [ ] Dependabot and image scanning enabled; no critical vulnerabilities at release
- [ ] Non-root container on a minimal base image; SBOM generated

**Detection**
- [ ] Diagnostic logs flow to the central workspace
- [ ] Defender for Cloud recommendations for its resources are addressed

> **Mini-challenge:** take any service you run today and score it against this checklist. Most teams score below 50% the first time. That's fine. Pick the three items that would have hurt most in SwiftBite's bad week and fix those first.

## Production war stories

> **Production war story: the DNS that lied.** Three weeks into the private endpoint rollout, Sanjana's team moved the Catalog Cosmos DB account to a private endpoint and disabled public access at 14:00. At 14:02 every menu page failed. The private endpoint existed, but the `privatelink.documents.azure.com` zone had been created in the staging subscription and linked only to the staging VNet. Production's DNS still returned the public IP, which now refused connections. **Lesson:** create private DNS zones once, centrally in the hub, link them to every spoke, and let Azure Policy create the records. Test `nslookup` from inside the target VNet *before* disabling public access.

Here's the DNS decision that broke the menu pages, and the setup that fixed it:

```mermaid
flowchart TB
  q["Catalog in the production VNet<br/>looks up the Cosmos DB account name"] --> cname["Public DNS answers with a CNAME<br/>to the privatelink name"]
  cname --> linked{"Is the privatelink.documents.azure.com zone<br/>linked to this VNet?"}
  linked -->|"no, linked only to staging"| pub["Public IP returned<br/>public access disabled, connection refused"]
  linked -->|"yes, hub zone linked to every spoke"| priv["Private 10.x address returned<br/>traffic goes through the private endpoint"]
```

> **Production war story: the vault that said "slow down".** After moving to Key Vault, a well-meaning engineer on Notifications wrote `GetSecretAsync("sms-token")` inside the send loop. On a promo night, Notifications sent 300,000 messages in an hour, Key Vault started returning 429 (throttled), and the SMS sends failed. **Lesson:** load secrets at start-up, cache them, reload on a timer. Key Vault is a safe, not a cache.

> **Production war story: the pipeline with the keys to the kingdom.** During the identity review, Omkar found that the old deployment service principal had **Owner on the whole subscription** and a client secret that hadn't been rotated in two years. A compromised npm or NuGet package running during a build could have deleted every resource SwiftBite owned. **Lesson:** pipelines are production. Use OIDC federation, one identity per service pipeline, scoped to that service's resource group, with Contributor (not Owner).

## Interview corner

**1. What's the difference between a system-assigned and a user-assigned managed identity, and which would you use for a microservice?**
System-assigned lives and dies with one resource. User-assigned is a standalone resource you can create first, grant roles to in IaC, and share across a service's slots and revisions. For microservices, one user-assigned identity per service per environment is usually the cleaner choice.

**2. Private endpoint vs service endpoint vs VNet integration?**
VNet integration is *outbound* from App Service or Functions into a VNet. A private endpoint gives a PaaS resource a private IP *inside* your VNet, so you can switch off its public endpoint. Service endpoints restrict a still-public endpoint to your subnet. For new designs, use private endpoints for data stores and VNet integration for app outbound traffic.

**3. How do services authenticate to each other in a zero-trust design?**
Each service uses its managed identity to get an Entra ID token for the target API. The target validates issuer, audience and expiry, and checks an app role for the specific action. Optionally, add mTLS from a mesh for transport encryption.

**4. A secret leaked to a public repo. What do you do in the first hour?**
Rotate or revoke it immediately, even if it causes downtime. Assume it was used: check audit logs for what it reached. Remove it everywhere (including history), fix the root cause, notify as required, and run a blameless postmortem. Deleting the repo doesn't un-leak it.

**5. How would you stop a team from creating a public storage account?**
An Azure Policy with the `deny` effect, assigned at a management group above all subscriptions, backed by Defender for Cloud monitoring. Start in audit mode to see the impact first.

More security questions, with follow-ups, are in the [Junior and mid-level](#services-interview-junior), [Senior](#services-interview-senior) and [Principal](#services-interview-principal) interview banks.

## Key takeaways

- **The best secret is no secret.** Managed identities, OIDC federation and workload identity remove passwords from apps, pipelines and pods.
- **One service, one identity, smallest scope.** Least privilege at the topic, container and database-role level keeps the blast radius small.
- **Key Vault is for the secrets you can't eliminate**: RBAC model, purge protection, load at start-up, rotate with two active credentials.
- **Get data stores off the internet** with private endpoints, and get DNS right before you disable public access.
- **Control egress.** A firewall that only allows known destinations turns exfiltration into an alert.
- **Every service validates every token** and checks object ownership in the query.
- **Guardrails beat reviews.** Azure Policy at the management group level, landing zones, secret scanning and push protection stop mistakes before they ship.
- **Humans get just-in-time access**, with MFA, Conditional Access and PIM. Nobody holds standing production admin.

Next: SwiftBite is locked down. Now it has to survive the biggest night in its history. On to [Chapter 11 · Scale, reliability and cost](#services-scale).

## Sources

- Microsoft Learn: What are managed identities for Azure resources? https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview
- Microsoft Learn: Zero Trust guidance center. https://learn.microsoft.com/en-us/security/zero-trust/
- Microsoft Learn: Connect to Azure SQL with Microsoft Entra authentication and SqlClient. https://learn.microsoft.com/en-us/sql/connect/ado-net/sql/azure-active-directory-authentication
- Microsoft Learn: Microsoft Entra-only authentication with Azure SQL. https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication
- Microsoft Learn: Azure Identity client library for .NET (DefaultAzureCredential, ManagedIdentityCredential). https://learn.microsoft.com/en-us/dotnet/api/overview/azure/identity-readme
- Microsoft Learn: Workload identity federation. https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation
- Microsoft Learn: Use Microsoft Entra Workload ID with AKS. https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview
- Microsoft Learn: Azure Key Vault security and best practices; Azure RBAC for Key Vault. https://learn.microsoft.com/en-us/azure/key-vault/general/best-practices
- Microsoft Learn: Use Key Vault references for App Service and Azure Functions. https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references
- Microsoft Learn: What is a private endpoint? Azure private endpoint DNS configuration. https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns
- Microsoft Learn: Hub-spoke network topology in Azure (Azure Architecture Center). https://learn.microsoft.com/en-us/azure/architecture/networking/architecture/hub-spoke
- Microsoft Learn: Azure Web Application Firewall on Azure Front Door. https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview
- Microsoft Learn: Protect a web API with Microsoft Identity Web; app roles. https://learn.microsoft.com/en-us/entra/identity-platform/howto-add-app-roles-in-apps
- Microsoft Learn: Azure Policy overview and effects. https://learn.microsoft.com/en-us/azure/governance/policy/overview
- Microsoft Learn: Cloud Adoption Framework, Azure landing zones. https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/
- Microsoft Learn: Microsoft Defender for Cloud; Microsoft Sentinel overview. https://learn.microsoft.com/en-us/azure/defender-for-cloud/
- Microsoft Learn: Privileged Identity Management; Conditional Access. https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/
- GitHub Docs: Secret scanning and push protection. https://docs.github.com/en/code-security/secret-scanning
- OWASP: API Security Top 10 (2023). https://owasp.org/API-Security/
- Sam Newman, *Building Microservices* (2nd edition), chapter on security.
