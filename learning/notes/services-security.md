---
title: Chapter 10 · Security, secrets and governance
track: Services
date: 2026-12-01
summary: A leaked database password and a storage account open to the public force SwiftBite to change. It builds a platform with no passwords and zero trust (check every request), using managed identities, Key Vault, private networking and Azure Policy.
---

A door stands open in a busy street. Thousands of people walk past it, week after week, and nobody says a word. Is your own system such a door? After this page, you can build a system where no service holds a password and no database stands in the street. And a rule says no before a risky setting goes live.

## Learning objectives

After reading this page, you'll be able to:

- Explain zero trust in plain words
- Replace passwords with managed identities
- Keep the remaining secrets in Key Vault
- Close public network access to data
- Enforce rules with Azure Policy

## In short

SwiftBite has 8 million users, eight services and many places to hide a password. One week goes very badly:

- A database connection string (the address and password for a database) is put on public GitHub.
- A storage account full of rider ID documents is open to the internet.

This chapter builds a safer platform after that week:

- **No service holds a password.**
- **No data store can be reached from the internet.**
- **Guardrails** (automatic rules) **stop mistakes before they are released.**

You will build it with managed identities, Key Vault, private endpoints, Entra ID and Azure Policy.

> **Related tracks:** [Azure Services Field Guide: Ch 6 · Identity, secrets, security posture and governance](#azs-security); [Kubernetes and AKS: Ch 8 · Zero Trust AKS security and identity](#k8s-security).

> **Go deeper:** the [Security and Identity track](#sec-story) explains each step in more detail:
> [managed identities and Key Vault](#sec-managed-identity/h-what-a-managed-identity-really-is), [Zero Trust with private endpoints](#sec-zero-trust/h-private-endpoints-and-vnet-integration),
> [Entra ID authorisation](#sec-entra-authz) and [threat modelling with STRIDE](#sec-threat-modeling).

## Words you need

| Word | Simple meaning |
|---|---|
| Secret | Anything that must stay private, such as a password or API key |
| Connection string | One line of text that says how to connect to a database, often with a password |
| Identity | Proof of who a person or a program is |
| Managed identity | An identity for your app that Azure creates and looks after. No password for you to keep. |
| Token | A short-lived digital pass that proves who you are |
| Entra ID | Microsoft's sign-in service. It gives out tokens. |
| Role | A named set of permissions |
| Zero trust | Check every request, even from inside your own network |
| Least privilege | Give only the access that is really needed |
| Blast radius | How much damage one broken or stolen part can cause |
| Private endpoint | A private network address for an Azure service |
| Key Vault | An Azure service that stores secrets safely |
| Rotate | Replace an old secret with a new one |
| Guardrail | An automatic rule that blocks a risky change |

## The crisis

### Tuesday, 09:14: "Is this our password?"

It is a quiet Tuesday. SwiftBite has just passed 8 million users. Rohan, a summer intern (a student doing short-term work) on the Delivery team, wants to share a load-testing script with a friend at university.

He creates a new repository (a project folder on GitHub) on his personal GitHub account, `swiftbite-load-scripts`. He pushes (uploads) his working folder and makes it public. Inside the folder is `appsettings.Development.json`. Inside that file is this:

```json
"OrderingDb": "Server=tcp:swiftbite-sql-prod.database.windows.net;Database=ordering;User ID=sbadmin;Password=Sw1ftB!te2024;Encrypt=True;"
```

It is not a development password. Months ago, someone was fixing a problem in production (the live system). They pointed their local settings at production "just for an hour". The line was never changed back.

Rohan types `git push` and watches the progress bar reach 100%. He goes to make chai and feels happy. The script really is clever. He does not know that the first stranger to read it will not be his friend.

**09:20.** Six minutes after the push, the first failed login attempts appear against `swiftbite-sql-prod`. They come from an IP address nobody knows. Automatic programs (bots) search public GitHub for passwords all day and night. They usually find them within minutes.

**09:31.** Rohan's university friend sends him a message: "Bro, GitHub says your repo has a secret in it?" Rohan panics and deletes the repository. He tells nobody for an hour.

**10:42.** Ritu, the platform lead, sees an alert from Azure SQL auditing (the database's activity log). There are many successful logins as `sbadmin` from an unknown address. She calls Meera.

> **Meera:** "Which app uses `sbadmin`?"
>
> **Ritu:** "That's the problem. Ordering does. And Payments' reporting job. And Partner Portal. And probably three laptops."
>
> **Meera:** "Rotate it. Now."
>
> **Ritu:** "If I rotate it, three services stop working until we deploy them again with the new password. During lunch."
>
> **Meera:** "Then they stop. Do it."

**10:58.** The password is rotated (changed). Ordering, the Payments reporting job and Partner Portal start to fail. Checkout is down for 22 minutes while three teams quickly send out new settings.

Look at 09:31. The repository is deleted, and it changes nothing:

```mermaid
sequenceDiagram
  participant V as Rohan
  participant GH as Public GitHub repo
  participant Att as Unknown address
  participant SQL as swiftbite-sql-prod
  participant S as Ritu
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

Two days later, the team is still writing the postmortem (the written review of an incident). Then an email arrives from a security researcher:

> "Your storage account `swiftbiteriderdocs` allows anonymous listing of the container `kyc-uploads`. I can see approximately 41,000 files that look like rider ID cards and driving licences. I have not downloaded them. Please fix this."

Someone had set the container's access level to "Blob" a year earlier. They wanted the old Partner Portal to show rider photos without "dealing with auth" (the sign-in checks). The feature was removed later, but the setting stayed on.

**16:20.** The container is made private. **16:45.** Storage logs show that the researcher was not the only visitor. **18:00.** The legal team, the data protection officer and Meera sit in a room and write a notice to the riders.

### Friday: Sanjay arrives

Sanjay starts the next Monday. He is SwiftBite's first full-time security engineer. Meera had tried to hire him for months. He spends his first day reading two incident reports. At the end of the day he draws one picture on the whiteboard:

> **Sanjay:** "You have three problems: passwords, network and guardrails. The password got out because passwords exist. The storage was exposed because it was on the internet. And both mistakes were released because nothing stops a mistake from being released. We fix all three. In that order."

This chapter is about that plan.

### First, stop the bleeding: the incident response playbook

Before we build anything new, here is what SwiftBite should have done in the first hour. A playbook is a list of steps for an emergency. Keep this table. You will use it one day.

| Phase | What you do | SwiftBite example |
|---|---|---|
| **1. Contain** | Cancel or change the leaked secret **immediately**. Block the open access. A short outage is better than a long break-in. | Rotate `sbadmin`, make the `kyc-uploads` container private, cancel all SAS tokens (temporary access links) by rotating the storage keys |
| **2. Assess** | Assume someone used the secret. Find out what it could reach and what it really did. | SQL auditing for every query as `sbadmin` since 09:14; storage logs for anonymous `GetBlob` and `ListBlobs` calls |
| **3. Eradicate** | Remove the secret from every place where it is kept, including git history. Fix the root cause. | Scan every repo's history with a tool such as gitleaks or trufflehog; turn off SQL authentication completely |
| **4. Recover** | Start the service again safely. Watch closely for new access by the attacker. | Deploy services again with new settings; alert on any login from unknown addresses |
| **5. Notify** | Tell the people whom the law and your ethics require you to tell, on time. | Data protection authority and affected riders, with legal advice on the local rules and deadlines |
| **6. Learn** | A blameless postmortem (a review that blames no person). Fix the system, not the person. | "An intern could leak prod credentials" is a failure of the system, not of the intern |

> **Watch out!** Deleting a public repository, or force-pushing (overwriting git history) to remove a secret, does **not** make it private again. Copies of the repository, caches and bots may already have it. The only safe view is that the secret is known to others. Rotate it.

> **Aha!** Notice what made the response slow. Changing one password broke three services. If a secret is shared and hard to change, you will wait before you change it. The real fix is to have no secret to change at all.

**The everyday analogy:** you lose your house keys on a train. You do not first walk back to look for them. You call a locksmith and change the locks. Then you check if anything is missing. Only after that, you buy a key hook for the wall.

> **Boundary check:** the playbook limits the damage. It does not undo it. Data that was read stays read. The only thing you control is how fast you contain it, and that decides how much leaks. This is why "accept a short outage" is phase 1, not a last choice. The longer guide is [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook).

**Edge cases and exceptions:**

- **Storage has two keys, and SAS tokens depend on both.** An account SAS is signed with one of the two account keys. If you change only `key1`, every SAS signed with `key2` still works. Change both. A user delegation SAS stops when you cancel the user delegation keys. A service SAS tied to a stored access policy stops when you delete the policy.
- **Logs are part of the leak.** The error-handling code had written the connection string to the log. So the log store now holds a copy. Restrict or delete it, and include it in the assessment.
- **Notification deadlines start when you find out.** Many data protection laws count time from when you learned of a breach, not from when you fixed it. (Check with legal for where you operate.) Thursday 16:05 was day zero for the rider documents.

> **Mini-challenge:** At 10:58 Ritu rotates the `sbadmin` password. At 11:30 the unknown address logs in again, with success. What did the team miss?
>
> <details><summary>Answer</summary>
>
> Persistence (the attacker made a second way in). While the attacker had `sbadmin`, they could create their own login or contained user. They could give it roles, or add a server firewall rule for their address. Changing the password removes none of that.
>
> The "Assess" phase must look for what the attacker **created or changed**, not only what they read: new logins and users, role changes, firewall rules. Remove them, then rotate again.
>
> </details>

## The concept in plain English

**Zero trust** means you check every request, even one from inside your network. For example, when Ordering wants to charge a card, Payments still asks: "Who are you, and may you do this?"

### Castle-and-moat vs the modern hotel

For years, network security worked like a **castle**. It had thick outer walls, a moat (a ditch of water) and one bridge. Once you were inside, you could walk into any room. Old company networks were built this way. A firewall (a network filter) stood at the edge, and everything inside trusted everything else.

SwiftBite's monolith (one big app) on launch day was a small castle. One app, one database, one connection string. The walls were the App Service and SQL firewall rules.

"But inside, everybody is one of us," Meera says.

"On Tuesday, a stranger had the right password," Sanjay says. "For the castle, that stranger was one of us too."

Now picture a **modern hotel**. Anyone can walk into the lobby (the entrance hall). But your keycard opens only **your** room, only for **your** stay.

The lift checks it. The gym checks it. If someone steals it, it stops working when you check out.

And the front desk can cancel it in one second, without changing the locks on every door.

That hotel is **zero trust**.

But a hotel lock checks every card automatically. In software, the "lock" is code that each team writes. One service that forgets to check is like a door left open.

### Zero trust in three principles

Microsoft describes zero trust with three principles. Here they are in plain English:

| Principle | Plain English | SwiftBite translation |
|---|---|---|
| **Verify explicitly** | Never trust a request because of where it came from. Check who is calling, every time. | Payments checks a token on every call from Ordering, even inside the private network |
| **Use least privilege** | Give every identity only the access it needs, and only for as long as it needs it. | Notifications can *receive* from one Service Bus subscription. It cannot send, and it cannot read orders |
| **Assume breach** | Design as if an attacker is already inside. Limit how far they can move. | If someone takes over Promotions, it cannot reach the Payments database, because both the network and the identity say no |

> **Aha!** Zero trust is not a product you buy. It is a habit. **Every** request proves who it is. **Every** identity gets the smallest key. **Every** design asks "what if an attacker already controls this part?"

**A worked example: Tuesday again, under each principle.**

- *Verify explicitly:* with Entra-only authentication there is no password to try. The attacker would need a token, and only SwiftBite's own servers can ask for managed identity tokens.
- *Least privilege:* `sbadmin` could do anything. Ordering's identity can only read and write Ordering's tables.
- *Assume breach:* an alert on logins from unknown addresses calls Ritu at 09:20, not 10:42.

> **Boundary check:** zero trust does not make a stolen identity harmless. If an attacker runs code inside Ordering, they **are** Ordering until someone notices. Checking identity decides who gets in. Least privilege and detection decide how much damage happens when the wrong one gets in.

**Edge cases and exceptions:**

- **Some callers cannot send your tokens.** Health probes (automatic "are you alive?" checks) and many outside webhooks (messages sent to your server) arrive without them. Keep `/health` small and harmless. Check webhooks with signatures instead.
- **Partners who can only use IP allow-lists.** Some outside companies can only promise "we will call from these addresses". Treat that as one weak check. Add a signed message or mTLS (both sides show certificates) as well.

### Why secrets are the weakest link

A password, API key or connection string is a **bearer credential**: whoever holds it *is* you. The database cannot see the difference between Ordering using `sbadmin` and an attacker in another country using `sbadmin`.

Now count the places where SwiftBite's connection string was kept before the incident:

1. The App Service configuration of three apps
2. A pipeline variable in Azure DevOps
3. Four developer laptops (in `appsettings.Development.json` and user secrets)
4. A Slack message from month 9 ("here's the prod string for the hotfix")
5. A wiki page called "Prod access (do not share)"
6. One log line, printed by an exception handler that dumped the connection object

That is **secret sprawl** (secrets copied into many places). Every copy is a door, and only one needs to be left open.

Microservices (many small services) make it worse. A monolith has one database connection. SwiftBite's eight services each talk to three or four things: a database, Service Bus, Storage, Redis, App Configuration. That is more than 30 passwords and keys. Each one must be changed in its own way.

**The everyday analogy:** a house key that anyone can copy for free, secretly, from a photo. You would never know how many copies exist. So you would have to change the lock every time you felt worried. That is what rotating `sbadmin` was. It was one lock that six different doors depended on.

> **Boundary check:** "no secrets" means no secrets that **you** look after. Managed identities still use credentials. But Azure creates, stores and rotates them, and they never appear in your settings. Outside keys, such as PayFlow's, are still secrets. Step 3 deals with those.

**Edge cases and exceptions:**

- **Secrets leak through side routes.** Crash files, error messages, HTTP logging and diagnostic pages that print environment variables can all show connection strings. Remove them in logging, and never log a connection object.
- **"Development" settings that point at production.** This is exactly what happened on Tuesday. Make production impossible to reach from laptops (Step 4). Then a copied string fails even if it gets out.

### Identity is the new perimeter

Here is the big idea of this chapter: **give an app an identity, not a secret.** The "perimeter" means the outer line of defence.

An identity is like a **staff badge made by the building itself**. You do not carry a copy of a key. You do not choose the badge.

The front desk (Microsoft Entra ID) knows who you are. Every door asks the desk "is this person allowed in?" There is nothing to leak, because the badge only works when *you* wear it.

In Azure, this badge is called a **managed identity**. Azure creates an identity in Entra ID for your App Service, Function, Container App or AKS workload. Your code asks the platform for a **short-lived token**. Azure services such as SQL, Service Bus, Storage, Cosmos DB and Key Vault accept that token.

How a token is obtained and used:

1. Your code asks the local identity endpoint (a local address) for a token for one resource, for example "Azure SQL" or "Service Bus".
2. The platform (App Service, Container Apps, or the VM's Instance Metadata Service) proves to Entra ID that the request really came from your app's server. No secret is used. Azure *knows* which app is running there.
3. Entra ID returns an access token. It works for a limited time (usually about an hour).
4. Your code sends that token to the database or the broker (message server). The SDK (code library) keeps it and gets a new one before it expires.
5. The target service checks the token's signature. Then it asks: does this identity have a role that allows this action?

The same steps as a sequence diagram, for Ordering talking to Azure SQL:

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

> **Aha!** With managed identities, there is **no secret anywhere in your code, settings, pipeline or laptop**. Rohan could not have leaked the production database password, because there would be no password.

A staff badge is checked once, at the door. But a token is checked by every service that receives it. And a stolen token works until it expires, usually after about an hour.

> **Boundary check:** managed identities only work where the platform can confirm which server is asking. That means Azure services, plus pods, pipelines and other clouds through federation (a trust link between two identity systems, Step 2). An identity is also only as safe as the code allowed to run there. Any code running on Ordering's server can ask for Ordering's token.

**Edge cases and exceptions:**

- **Role changes do not work at once.** The SDK and Azure keep copies of tokens (they cache them). So a removed role may still work until the cached tokens expire. That can take hours (check the current docs; see [tokens are cached](#sec-managed-identity/h-tokens-are-cached-what-that-means-for-role-changes)).
- **SSRF can steal tokens.** SSRF means an attacker makes your app open web addresses for them. Then the local identity endpoint is a target. On VMs, IMDS requires a `Metadata: true` header and rejects requests that carry `X-Forwarded-For`. This stops the simplest tricks. App Service and Container Apps use a secret header for the same reason. Still block internal addresses in any "fetch this URL" feature (Step 7).

> **Mini-challenge:** Rohan asks: "If there is no password, how do I run Ordering on my laptop?"
>
> <details><summary>Answer</summary>
>
> `DefaultAzureCredential` then uses his own developer sign-in (`az login` or Visual Studio). Put developers in an Entra group that has data-plane roles (rights to the data itself) on **development** resources. Give that group no rights in production.
>
> The laptop now proves who **Rohan** is, not who Ordering is. That is exactly what you want in the audit log.
>
> </details>

### Least privilege and blast radius

**Blast radius** means how much damage one stolen or broken part can cause. With `sbadmin`, the damage could reach every table in the Ordering database, plus anything else that login could reach. A managed identity with only `db_datareader` and `db_datawriter` on the Ordering schema can do much less. It can do only "what Ordering could already do".

Least privilege has three settings:

| Dial | Question | Example |
|---|---|---|
| **Action** | What can it do? | Read, not delete |
| **Scope** | On what? | One queue, not the whole namespace |
| **Time** | For how long? | One hour for a human admin, through PIM (access that you switch on for a short time) |

**The everyday analogy:** a hotel cleaner's card opens floor 3 between 09:00 and 15:00. It does not open the safe or floor 7, and it stops working at 15:01. Those are the three settings: action, scope and time.

**A worked example.** Suppose an attacker steals Notifications' credentials.

- Before: `sbadmin` gives them every Ordering table, including addresses.
- After: `id-notifications-prod` can receive from one Service Bus subscription. In the worst case, they read order events that Notifications already sees.

> **Boundary check:** least privilege has a cost: more roles, more assignments, more "access denied" messages on Friday afternoons. If it is too painful, teams ask for Contributor (a very wide role) "just to unblock". Aim for the smallest scope that lets a service work without special cases. For example, Catalog may read one container with menu pictures, not the whole storage account. Review it regularly.

**Edge cases and exceptions:**

- **Role assignments take time to spread.** A deployment that creates an assignment and uses it seconds later can get a 403 (access refused). Assign roles earlier in the pipeline, or retry with backoff (longer waits each time) for the first minutes.
- **Admin power hides in unusual permissions.** The right to create role assignments, list keys or edit a Key Vault access policy is really admin power. Audit those actions, not only role names.

### Defence in depth: layers, not a single wall

Zero trust does not remove the network protection. It adds **layers**, so one failure does not become a disaster:

| Layer | Question it answers | Azure tools |
|---|---|---|
| Identity | Who are you? | Entra ID, managed identities, Conditional Access |
| Network | Can you even reach me? | Private endpoints, VNets, NSGs, Azure Firewall, WAF |
| Application | Are you allowed to do *this* to *this* object? | JWT validation, app roles, ownership checks |
| Data | If you get the data, can you read it? | Encryption, Always Encrypted, masking, minimisation |
| Governance | Can a mistake even be deployed? | Azure Policy, landing zones, secret scanning |
| Detection | Will we notice? | Defender for Cloud, Sentinel, alerts |

Rohan counts the rows. "Six layers. Which one failed with the rider documents?"

"**Four**, at the same time," Sanjay says. "No identity was needed, because the access was anonymous. It was on the public internet. No governance rule blocked it. And nobody received an alert."

"So we needed all four?"

"No. Any one of them would have stopped it."

**The everyday analogy:** a bank has a locked door, a guard, a timed vault, numbered boxes and CCTV cameras. Any one can fail. A robber has to beat all five, and the cameras record the attempt.

> **Boundary check:** layers only help if they fail **independently** (one failure does not cause another). If one Owner account can switch off the firewall rule, the policy and the alert, you have one layer with six names. Use different people to manage each layer. Protect the control plane (the part that changes Azure settings) with PIM (Step 8).

> **Mini-challenge:** For the rider-documents container, which layer would have been cheapest to add a year earlier? Which one would have noticed first?
>
> <details><summary>Answer</summary>
>
> Cheapest: governance. One `deny` policy on public blob access at the management group (a folder of subscriptions) covers every subscription, permanently. First to notice: detection. An alert on anonymous reads in the storage logs, or Defender for Cloud's advice about public access, would have found the container. That was months before a stranger sent an email.
>
> </details>

## Monolith vs microservices

More services mean more places to attack and more secrets to protect.

| Concern | Monolith | Microservices |
|---|---|---|
| **Attack surface** (places an attacker can try) | One app, one public endpoint, one database | Many services, many endpoints, many data stores, a message broker, a gateway |
| **Number of secrets** | A few | Many tens, multiplied by the number of environments |
| **Service-to-service trust** | Function calls inside one process. Nothing to secure | Network calls. Every one needs authentication (who are you?) and authorisation (what may you do?) |
| **Network** | One app, one firewall rule | Traffic between services (east-west); the network must be split into parts |
| **Identity** | One app identity | One identity **per service**, each with its own roles |
| **Blast radius of a compromise** | Everything (it is all one process) | Can be small, *if* you design it with least privilege |
| **Patching and dependencies** | One set of packages | Each service has its own packages and container images |
| **Audit** | One log | Logs must be linked across services (Chapter 4) |
| **Governance** | One team can review everything | Needs automatic guardrails; people cannot review 40 deploys a day |

"So the old monolith was safer?" Meera asks.

"It had fewer doors," Sanjay says. "But behind every door was the whole house."

**The honest summary:**

- A monolith has a *smaller* attack surface but a *bigger* blast radius. If an attacker gets into the monolith, they get everything.
- Microservices have a much bigger surface, but a **chance** of a small blast radius.

That chance is only real if every service has its own identity, its own narrow permissions and its own network limit. Microservices that share one `sbadmin` login get the worst of both: a big surface *and* a big blast radius.

> **Aha!** Splitting a monolith does not make it more secure. It makes good security **possible**, and bad security **easy**.

> **Boundary check:** the table assumes you really do the microservices work. Eight services that share one Key Vault, one Contributor pipeline and one storage account have most of the surface and little of the separation. Count shared credentials and shared data stores, not services.

## The Azure solution

The plan has nine steps. Each one closes a door that was left open.

> [!WARNING]
> If a secret reaches a public place, rotate or cancel it at once. Deleting the file is not enough.

Start at the top. The internet reaches only one box, Front Door. Then look at the data stores at the bottom, and try to find a way from the street to them.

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
| **What it is** | Created with the resource, deleted with it | A separate Azure resource that you create and attach |
| **Lifecycle** | Tied to one app | Independent; stays after new deploys and after the app is deleted |
| **Shared?** | No, one per resource | Can be attached to many resources |
| **Grant roles before the app exists?** | No, the identity appears only after the app is created | Yes, create the identity and its roles first in Bicep (Azure's setup language) |
| **Slots and revisions** | Each slot (a second copy of the app) gets its own identity, which makes swaps harder | Same identity across slots and revisions |
| **Best for** | Simple cases with one resource | Services with several compute resources, blue-green deploys (two copies, then switch), teams that write infrastructure as code first |

**SwiftBite's rule:** one **user-assigned identity per service per environment**, for example `id-ordering-prod`. All of that service's compute (its Container App, its background job, its slots) uses the same identity. Bicep grants the roles *before* the app is deployed, so the first deploy works.

> **Watch out!** Do not share one identity between services "to keep it simple". You would be building `sbadmin` again in a longer way. One service, one identity.

#### Turning off passwords on the data stores

Managed identities only help if the old doors are closed. SwiftBite turns off **local authentication** (keys, SAS and SQL logins) wherever it can:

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

First, create a database user for the identity. SQL permissions for an identity are not Azure RBAC roles. You create **contained database users** (users stored inside the database) linked to Entra ID:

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

`Microsoft.Data.SqlClient` gets and renews the token for you. For a user-assigned identity, `User Id` is the identity's **client ID**. For a system-assigned identity, leave `User Id` out.

> **Try this yourself:** paste that connection string into a public GitHub gist (a small public code page). (Not really. But notice that you *could*, and nothing bad would happen. There is nothing secret in it.)

#### Service Bus, Storage and Cosmos DB in .NET

All modern Azure SDKs accept a `TokenCredential` (an object that gets tokens). Here is the basic form (check names against the package versions you install):

```csharp
using Azure.Core;          // TokenCredential lives here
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

**Why not `DefaultAzureCredential` in production?** It is a chain. It tries several ways to sign in, one after another: environment variables, workload identity, managed identity, Visual Studio, Azure CLI and more. That is perfect on a laptop.

In production it can make start-up slower while it tries them. It can also silently choose a different identity from the one you wanted. In production, say exactly which one. On laptops, choose what is easy.

> **Watch out!** Older code used `ManagedIdentityCredential("<client-id>")`. Newer `Azure.Identity` versions prefer the `ManagedIdentityId` helper shown above. The idea is the same. Check which one your version supports.

#### Data-plane roles: the right key for each door

Azure has two kinds of permissions:
- **Control plane**: manage the resource (create a queue, change a setting). Example role: Contributor.
- **Data plane**: use the resource (send a message, read a blob). Example role: "Service Bus Data Sender".

Your services need **data-plane** roles only. Here is SwiftBite's list:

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

> **Aha!** Look at the **Scope** column. Notifications cannot read the Ordering subscription, cannot send messages, and cannot touch any other topic. Suppose an attacker takes over Notifications. They get a very large flow of order events that Notifications could already see, and nothing more.

Here is part of that list as a picture. Each arrow is one role. Each target is the smallest scope that works:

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

> **Watch out!** Cosmos DB's data-plane RBAC (role-based access control) uses its **own** role definitions and assignments (`sqlRoleAssignments` on the account). It does not use the normal Azure RBAC role assignment resource. Azure SQL uses database users. Everything else uses normal Azure RBAC. Three systems, one idea.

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
- `guid(...)` gives the role assignment a **stable name**. So running the template again does not make copies.
- `principalType: 'ServicePrincipal'` avoids an error when the identity was created seconds ago and is not copied everywhere yet.
- The scope is the **topic**, not the namespace.

**The everyday analogy:** a hospital replaces one master key on a hook with named badges. First give out the badges (identities). Then set which doors each badge opens (roles). Then remove the keyholes (local auth off). In any other order, staff are locked out in the middle of work.

**A worked example: Ordering's migration week.**

- Monday: Bicep creates `id-ordering-prod` and its Service Bus role.
- Tuesday: the Entra admin runs the `CREATE USER` script.
- Wednesday: Ordering releases the connection string without a password. `sbadmin` still works.
- Thursday: the SQL audit logs have shown no `sbadmin` logins from Ordering for a day. Now Entra-only authentication is switched on.

> **Boundary check:** turning off local auth is hard to reverse for anything that still uses keys: a forgotten report job, an old Function, a partner script. Before you switch it off, read the sign-in and diagnostic logs over a full business cycle (including month-end jobs).

**Edge cases and exceptions:**

- **SQL has to read Entra.** `CREATE USER ... FROM EXTERNAL PROVIDER` looks up the identity in Entra ID. If the server's own identity cannot read the directory, the command fails. Give it the permission that the current docs describe.
- **Names are not unique.** If two identities have the same display name, the lookup cannot choose. Azure SQL can create the user from the object ID instead (`WITH OBJECT_ID`; check the syntax for your version).

> **Mini-challenge:** Ordering's identity has Data Sender on the `order-events` topic. A developer adds start-up code that creates its own subscription with `ServiceBusAdministrationClient`. What happens on the next deploy?

> <details><summary>Answer</summary>

> Start-up fails with an authorisation error. Creating entities (topics, subscriptions) is a management action. It needs a manage-level role (such as Azure Service Bus Data Owner). Data Sender can only send.

> Do not "fix" it by giving Data Owner. Create topics and subscriptions in Bicep, and keep the app's identity for sending only.

> </details>

### Step 2: no secrets in pipelines or Kubernetes either

The app no longer has a password. But the **deployment pipeline** (the automatic release steps) had one. It was a service principal (an account for a program) secret stored in GitHub, with Owner rights on the whole subscription.

That is the most powerful secret SwiftBite has. It sits in a CI system that runs other people's code on every build.

The fix is **workload identity federation**. Entra ID trusts a token that GitHub (or Kubernetes) creates. So no long-lived secret is needed.

#### GitHub Actions with OIDC

1. Create a user-assigned identity (or app registration) for the pipeline, for example `id-deploy-ordering-prod`.
2. Add a **federated credential** (a trust rule) that says: "trust GitHub tokens for repo `swiftbite/ordering`, environment `production`".
3. Give it the smallest role that can deploy: Contributor on the Ordering resource group, not Owner on the subscription.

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

The federated credential's subject (the text that names who may sign in) looks like `repo:swiftbite/ordering:environment:production`. A pull request from a fork (another person's copy) cannot get that token. A different repo cannot either.

> **Aha!** The three IDs in that workflow are **not secrets**. They are like a username without a password. The trust comes from two things. GitHub signs a token that says "this is the production environment of that exact repo". Entra ID checks that signature.

#### AKS workload identity

If Dispatch runs on AKS (Azure's Kubernetes service, Chapter 8), pods get identities in the same way:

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
  selector:
    matchLabels:
      app: dispatch
  template:
    metadata:
      labels:
        app: dispatch
        azure.workload.identity/use: "true"
    spec:
      serviceAccountName: dispatch-sa
      containers:
        - name: dispatch
          image: swiftbite.azurecr.io/dispatch:1.42.0
```

The cluster needs the OIDC issuer and workload identity features turned on. The identity needs a federated credential with the subject `system:serviceaccount:delivery:dispatch-sa`. Then `DefaultAzureCredential` (or `WorkloadIdentityCredential`) in the pod simply works.

| Where code runs | How it gets an identity without a secret |
|---|---|
| App Service, Functions, Container Apps | Managed identity |
| AKS pods | Workload identity (federated with the cluster's OIDC issuer) |
| GitHub Actions | OIDC federated credential |
| Azure DevOps pipelines | Workload identity federation service connection |
| A developer laptop | Their own Entra sign-in (`az login`, Visual Studio) |
| Another cloud or on-premises (your own servers) | Workload identity federation with that platform's tokens, or Azure Arc |

**The everyday analogy:** a visitor badge made by a partner company's front desk. Your building does not know the visitor. But it trusts that desk, checks that the badge was made today for this meeting, and lets them in. No permanent key is handed over.

> **Boundary check:** federation removes the stored secret, not the power. A job that gets a production token can still delete the resource group if its role allows it. So the role scope matters as much as before. The trust is also only as narrow as the subject. If you trust every branch of a repo, every branch can deploy.

**Edge cases and exceptions:**

- **The subject must match exactly.** A job without `environment: production` sends a different subject, and login fails with a confusing error. When you debug, copy the subject from the token's claims (the facts inside the token). Wildcard ("flexible") federated credentials exist but are in preview at the time of writing.
- **Azure DevOps issuers are changing.** Federated service connections that use the Azure DevOps issuer must be changed to the Entra issuer before 1 July 2027.
- **Tags can move.** `actions/checkout@v4` is a tag, and its owner can point it at different code. Pin outside actions to a commit SHA (a fixed code version). Give `id-token: write` only to jobs that deploy.

> **Mini-challenge:** A pull request from a fork edits `deploy.yml` to run `az group delete`. Does it get a production token?

> <details><summary>Answer</summary>

> No. Its token's subject describes a pull request, not `environment:production`. So Entra ID will not exchange it. The production environment's protection rules (required reviewers, allowed branches) also stop the job first.

> The real danger is `pull_request_target`. It runs in the context of the main repository, with its permissions. Never check out and run code from a fork in that trigger.

> </details>

### Step 3: Key Vault for the secrets that still must exist

Not every system understands Entra ID. SwiftBite still has:
- the **PayFlow API key** (the payment company gives it),
- **webhook signing secrets** for PayFlow callbacks (messages PayFlow sends back),
- an **SMS provider token** for Notifications,
- **TLS certificates** (files that secure web traffic) for custom domains.

These go into **Azure Key Vault**. And Key Vault is opened with... a managed identity. The chain of trust ends at an identity, never at a password.

> **Why Key Vault for the PayFlow key, and not app settings?** Everybody who may manage the app can read its settings. SwiftBite's database password was in the settings of three apps. With Key Vault, only the identity of Payments gets the role, and each change is a new version. **I'd change when** the value isn't a secret, for example a feature flag. App Configuration is the simpler place for that. [Duel in detail](#why-identity/h-key-vault-or-app-settings)

#### Access policies or RBAC?

| | Access policies (legacy) | Azure RBAC (recommended) |
|---|---|---|
| **Granularity** (how fine the control is) | Whole vault, per object type | Down to a single secret if needed |
| **Managed with** | A list that belongs to the vault | Standard Azure role assignments, PIM, Policy |
| **Who can grant access** | Anyone with Contributor on the vault, which is a known way to gain more rights | Only people allowed to assign roles |
| **Audit and governance** | Separate model | Same as everything else in Azure |

**Rule:** use the **Azure RBAC permission model** for every new vault. Common roles: **Key Vault Secrets User** (read secret values), **Key Vault Secrets Officer** (manage secrets), **Key Vault Crypto User** (use keys), **Key Vault Certificates Officer**.

#### What goes in a vault

| Object | What it is | SwiftBite example |
|---|---|---|
| **Secret** | Any small sensitive value | PayFlow API key, SMS token |
| **Key** | A cryptographic key; the private part never leaves the vault | Key for encrypting rider documents (customer-managed key) |
| **Certificate** | A certificate plus its key, with auto-renewal from supported issuers | `api.swiftbite.example` TLS certificate |

**One vault per service per environment** (`kv-payments-prod`, `kv-notifications-prod`). Small vaults mean a small blast radius and simple access rules. For example, somebody who takes over Notifications finds the SMS token, but not the PayFlow key.

#### Soft delete and purge protection

Soft delete is now always on for Key Vault. A deleted secret or vault can be recovered during a set time (the retention period). **Purge protection** stops anyone, even an admin, from deleting it for ever before that time ends. Turn it on for production. It protects you from attackers *and* from tired engineers.

#### Using secrets without calling Key Vault on every request

There are three good ways to get a secret into your app:

**1. Key Vault references in App Service or Functions settings.** The platform fetches the value, and your code just reads a setting:

```text
Name:  PayFlow__ApiKey
Value: @Microsoft.KeyVault(SecretUri=
       https://kv-payments-prod.vault.azure.net/
       secrets/payflow-api-key/)
```

The value is one line in the real setting. It is split here to fit.

Container Apps has the same idea: a secret that points to a Key Vault secret, read with the app's managed identity.

**2. Key Vault references in Azure App Configuration.** The App Configuration provider fetches the values with your identity.

**3. The .NET configuration provider.** It loads secrets at start-up and loads them again on a timer:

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

> **Watch out!** Never call Key Vault while handling a user's request ("get the secret, then call PayFlow"). Key Vault has service limits. At the dinner rush you will be slowed down with 429 errors (too many requests). Load at start-up, keep it in memory, refresh on a timer.

#### Rotation without downtime

In the bad week, changing the password stopped checkout because there was **one** password and **three** users of it. For secrets you cannot remove, the pattern is **two active credentials**:

1. PayFlow allows two API keys at the same time: key A and key B.
2. The vault holds key A. All apps use it.
3. To rotate: create key B at PayFlow. Save it as a **new version** of the secret in Key Vault.
4. Apps pick it up at their next reload (within 30 minutes).
5. After the reload time has passed, cancel key A at PayFlow.

Key Vault can send a `SecretNearExpiry` event to **Event Grid** (an Azure service that delivers events). A small Azure Function can listen for it and run steps 3–5 automatically.

Here is one rotation from start to end:

```mermaid
sequenceDiagram
  participant KV as kv-payments-prod
  participant Fn as Rotation Function
  participant PF as PayFlow
  participant Pay as Payments replicas
  KV->>Fn: SecretNearExpiry event for payflow-api-key
  Fn->>PF: Create key B while key A stays valid
  Fn->>KV: Write key B as a new secret version
  Pay->>KV: Scheduled reload within 30 minutes
  KV-->>Pay: Key B
  Note over Fn,Pay: Wait longer than the reload interval, plus a margin
  Fn->>PF: Revoke key A
```

**The everyday analogy:** a safe box at a hotel front desk. You show your room key and take out what you need, and every opening is written down. But you do not visit the safe before every purchase, and your app should not call Key Vault on every request.

> **Boundary check:** rotation without downtime needs the **outside company** to allow two working keys. If PayFlow allowed only one key, every rotation would be a short outage planned for 04:00. Ask about two keys before you sign with a provider.

**Edge cases and exceptions:**

- **Wait for your slowest app copy.** A copy that has not reloaded breaks as soon as key A is cancelled. Before you cancel, check that every user of the key now uses key B (PayFlow's usage logs, or a metric that reports the secret version).
- **Names of soft-deleted items stay taken.** If you delete `kv-payments-staging` during clean-up, you cannot use the name again until retention ends. With purge protection on, nobody can make that shorter. Use unique names for short-lived environments.
- **New vaults use RBAC by default.** With control-plane API version 2026-02-01 or later, new vaults use the Azure RBAC model unless you choose not to. Preview versions of this API stop working from 28 February 2027, and the older stable versions have no date at the moment. Update fixed API versions in Bicep and set `enableRbacAuthorization` clearly.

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

The only real secrets left are the ones that outside companies require. They are kept in one place, and one identity can read them.

### Step 4: get the data stores off the internet

**Anyone on the internet** could read the storage account. Even with perfect identity, it is wise not to be reachable at all. Three Azure features are easy to confuse:

| | VNet integration | Private endpoint | Service endpoint |
|---|---|---|---|
| **Direction** | **Outbound** (going out): lets your app's traffic go *into* a VNet (private network) | **Inbound** (coming in): gives a PaaS (managed) resource a private IP *in* your VNet | Outbound from a subnet to a PaaS service over Azure's own network |
| **Used on** | App Service, Functions | SQL, Storage, Service Bus, Key Vault, Cosmos DB, Redis, App Configuration… | Subnets (parts of a VNet) |
| **Public endpoint of the target** | Unchanged | Can be **disabled entirely** | Still exists; you restrict it to your subnet |
| **Works from on-premises / peered VNets** | n/a | Yes | No |
| **Protection against data being sent out** | n/a | Strong: you connect to *your* resource only | Weaker: the subnet can reach any instance of that service type unless you add policies |
| **SwiftBite use** | App Service apps reach private endpoints | Every data store | Avoid for new designs |

**SwiftBite's pattern:** every data store gets a **private endpoint** and has **public network access turned off**. App Service apps use **VNet integration** to reach them. The Container Apps environment sits *inside* the VNet.

**The everyday analogy:** a bank moves the vault entrance from the main street to a corridor for staff only. Then it closes the street door with bricks. DNS (the internet's address book) is the direction board in the lobby. If it still says "vault: street entrance", staff walk outside and find a brick wall.

#### Private DNS: the part that always breaks

A private endpoint gives `swiftbite-sql-prod.database.windows.net` a private IP such as `10.20.4.5`. But DNS must **return** that private IP. Azure does this with a CNAME (another name) to `swiftbite-sql-prod.privatelink.database.windows.net` and a **private DNS zone** `privatelink.database.windows.net` linked to your VNet.

> **Watch out!** If the private DNS zone is not linked to the VNet where your app runs, DNS returns the **public** IP. You turned off public access, so the connection is refused. This is the most common private endpoint outage in the world. Test with `nslookup` from inside the VNet: you should see a `10.x` address.

Each service type has its own zone, for example `privatelink.servicebus.windows.net`, `privatelink.blob.core.windows.net`, `privatelink.vaultcore.azure.net`. Manage them in one central place (the hub). Create them with Azure Policy (`deployIfNotExists`), so no team forgets.

#### Hub-and-spoke, NSGs, firewall and egress

| Piece | What it does | SwiftBite setup |
|---|---|---|
| **Hub VNet** (the central network) | Shared network services | Azure Firewall, DNS Private Resolver, Bastion (safe admin access), VPN to the office |
| **Spoke VNets** (side networks) | One per workload and environment | `vnet-swiftbite-prod`, `vnet-swiftbite-staging`, joined (peered) to the hub |
| **Subnets** | Separate layers | Container Apps, private endpoints, APIM, jobs |
| **NSGs** (network rules) | Allow or block traffic by IP and port for each subnet | The private endpoint subnet accepts traffic only from app subnets |
| **Azure Firewall** | Checks traffic in one place and controls **egress** (traffic going out) | Traffic out is allowed only to `api.payflow.example`, the SMS provider and Microsoft services |
| **Route tables (UDRs)** | Force outgoing traffic through the firewall | `0.0.0.0/0` → firewall |

> **Aha!** Controlling outgoing traffic is the forgotten half of network security. If an attacker gets code running inside Promotions, the first thing they want is to **send data out**. For example, a customer list cannot travel to an unknown server, because only known destinations are allowed. The "data breach" becomes a "blocked connection and an alert".

#### Containers in a private network

- **Container Apps:** create the environment with your own VNet and set it to **internal**, so apps have no public IP. Open only what the gateway needs.
- **AKS:** use a **private cluster** (the API server has no public address) or at least a list of allowed IP ranges. Use **network policies** (for example Azure CNI powered by Cilium, or Calico) so pods can only talk to the pods they need.

#### The edge: WAF on Front Door

Public traffic comes in through **Azure Front Door Premium** with a **Web Application Firewall** (WAF, a filter for web attacks):
- **Managed rule sets** (rules Microsoft maintains) block common attacks (SQL injection, cross-site scripting).
- **Bot protection** fights scrapers (programs that copy your data; remember the menu scraper from Chapter 7).
- **Rate-limit rules** stop floods from one client IP.
- **Private Link origins** let Front Door reach your internal APIM or apps privately. So the origin (the real server) has no public address that could skip the WAF.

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

> **Boundary check:** private networking limits who can **reach** a resource, not who is **allowed** to use it. Anything inside the VNet, including a taken-over Promotions container, can reach the private IP. So the identity checks of Step 1 stay on. It also costs money every month: private endpoints and the firewall are billed. And every new data store needs its DNS set up correctly.

**Edge cases and exceptions:**

- **A default route does not catch private endpoint traffic.** A private endpoint adds a /32 route (a route for one single address). A UDR must be at least as wide as the VNet prefix to replace it, and `0.0.0.0/0` is not. To check that traffic at the firewall, add the wider route and turn on route-table support on the endpoint subnet.
- **Your laptop is now outside.** Turning off public access also blocks data views in the portal and data-plane CLI commands from your desk. Set up admin access through Bastion or the VPN first.
- **The office needs a resolver (a service that answers DNS questions).** VPN users ask the office DNS servers, which cannot see Azure private zones. Send the `privatelink` zone requests to the DNS Private Resolver in the hub ([centralise resolution](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub)).

> **Mini-challenge:** Ritu checks `nslookup` for the Catalog Cosmos DB account from her laptop on the office VPN. It returns a `10.x` address. At 14:00 she turns off public access. At 14:02 the menus fail. How can both be true?
>
> <details><summary>Answer</summary>
>
> Her laptop gets DNS answers through the hub's resolver, which sees a zone linked to the hub. Catalog runs in a spoke. The spoke's VNet is not linked to that zone, so Catalog still gets the public IP. DNS answers depend on **where** you ask from.
>
> Run the test from inside the same VNet that the app uses (a console in the container), not from your desk.
>
> </details>

### Step 5: services prove who they are to each other

Inside the private network, should Payments trust every request that reaches it? Zero trust says **no**. Here are the choices:

| Option | How it works | Strength | Watch out |
|---|---|---|---|
| **Network trust only** | "If it reached me, it is from us" | Simple | One taken-over pod can call anything. Not zero trust |
| **Shared API key per service** | Callers send a key in a header | Easy | It is a secret. It gets copied, must be rotated and can leak. Back to the bad week |
| **Entra ID tokens with app roles** | The caller uses its managed identity to get a token for the target API. The target checks the token and the role | Strong identity, least privilege for each action, no secrets | Small cost to get a token (it is cached); needs an app registration for each API |
| **mTLS through a service mesh** | Sidecars (helper containers) or the mesh encrypt every hop and check both sides' certificates | Encrypts and authenticates all traffic automatically | More platform complexity; a mesh identity is about *workloads*, not business permissions |
| **Both** | mTLS to protect the connection, tokens to decide what is allowed | Defence in depth | Most moving parts |

**SwiftBite's choice:** **Entra ID tokens with app roles** for every call between services. It adds mTLS where the platform gives it cheaply (Dapr in Container Apps, or the Istio-based mesh add-on in AKS).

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

The Payments app registration defines two app roles: `Payments.Charge` and `Payments.Refund`. Only `id-ordering-prod` gets `Payments.Charge`. Only the Support tool's identity gets `Payments.Refund`. Promotions gets neither. So even from inside the network, Promotions cannot charge a card.

Here is one allowed call and one refused call, side by side:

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

> **Aha!** App roles answer a question that the network cannot answer. The network asks "can this pod reach that pod?" An app role asks "is **Ordering** allowed to **charge**?" That is least privilege for business actions.

#### What about the user?

The **user's** identity matters too: Geeta should only see Geeta's orders. There are two common patterns:
- The gateway checks the user's token (Chapter 7) and passes trusted facts (claims, such as the customer ID) to services. Services still check who owns the data.
- Sometimes a call must act *as the user* across services. Then use the **on-behalf-of** flow. It exchanges the user's token for one that works only for the next API.

> **Watch out!** Do not just send the user's token on to every service behind you. Payments should not accept a token made for the mobile BFF (backend for the mobile app). Check the **audience** (who the token is for) on every token.

**The everyday analogy:** a hospital pharmacy. Anyone can walk up to the counter (the network lets them). But the pharmacist gives medicine only against a signed prescription that names the medicine. A porter with no prescription gets nothing, however friendly.

> **Boundary check:** app roles answer "may Ordering charge?". They do not answer "may Ordering charge **this** customer **this** amount?". For example, a charge for 400 pizzas by mistake has a valid token too. Amount limits, ownership checks and idempotency (safe to repeat) still belong in Payments' code. More detail: [service-to-service authentication](#sec-zero-trust/h-service-to-service-authentication).

**Edge cases and exceptions:**

- **Removing a role does not take back tokens already given.** A token that carries `Payments.Charge` stays valid until it expires, usually about an hour. In an emergency, block the caller's client ID in Payments instead of waiting.
- **401 and 403 tell you which half failed.** 401: the token is missing or not valid (issuer, audience, expiry). 403: the token is fine but has no such role. Log which check failed. This cuts debugging time in half.

> **Mini-challenge:** The Promotions team asks for `Payments.Charge` "only to give promo credit". What do you offer instead?
>
> <details><summary>Answer</summary>
>
> A role that matches the business action. For example, a new `Payments.PromoCredit` role on a new endpoint with its own limits. Or a `PromoCreditGranted` event that Payments handles with its own rules. A role should name a business action, not be "whichever existing role happens to work".
>
> </details>

### Step 6: protect the data itself

Identity and network decide **who can reach** data. Data protection decides **what they get** if something goes wrong anyway.

"But our disks were encrypted the whole time," Rohan says. "Why didn't that help on Tuesday?"

"Because nobody carried a disk away," Sanjay says. "The stranger signed in, and the database opened the data for them."

| Control | What it does | Azure | SwiftBite use |
|---|---|---|---|
| **Encryption at rest** (data on disk) | Data on disk is encrypted | On by default for SQL, Storage, Cosmos DB and more, with keys that the platform manages | Everywhere, automatically |
| **Customer-managed keys (CMK)** | You own the encryption key in Key Vault or Managed HSM (special key hardware) | Supported by most data services | Rider ID documents only, because a regulator or partner may require it |
| **Encryption in transit** (data moving on the network) | TLS on every connection | Require a minimum TLS version (1.2 or later) | Everywhere; `Encrypt=True` on SQL |
| **Always Encrypted** | Columns are encrypted in the client. The database never sees the readable value | Azure SQL | Rider government ID numbers |
| **Dynamic data masking** | Shows hidden values to users with fewer rights | Azure SQL | Support staff see `+91 ******4321` |
| **Row-level security** | The database shows only some rows to each user or tenant (customer group) | Azure SQL | Partner Portal staff see only their own restaurant's orders |
| **Minimisation** | Do not collect or keep what you do not need | A design choice | Delivery keeps a rider's route for 30 days, not forever |

> **Watch out!** Customer-managed keys are not free security. If the key is deleted or the vault cannot be reached, **you cannot read your own data**. Use CMK only where there is a real requirement, and protect the key with purge protection.

#### Payments: the best data is data you never hold

SwiftBite never stores card numbers. The mobile app sends card details directly to PayFlow. PayFlow returns a **token** such as `pf_tok_8x2...`. SwiftBite stores the token, not the card. No SwiftBite system ever sees a full card number. So most of SwiftBite stays outside the strictest card-industry rules.

#### PII across services

Personal data (PII) spreads across microservices very easily. Geeta's phone number might be in Customer Accounts, Ordering, Delivery and Notifications. Two rules:
1. **Each service keeps only the personal data it needs**, and only for as long as it needs it. Delivery needs a drop-off address for a current order, not Geeta's history. For example, Sonu must know where tonight's dinner goes, not what she ate last year.
2. **Erasure (deleting a person's data) is an event.** Geeta asks to delete her account. Customer Accounts publishes a `CustomerErasureRequested` event. Every service that holds her data receives it, then deletes the data or removes her name from it. Track that each service finished.

Geeta presses one button, and three services have work to do. The last box checks that nobody forgot:

```mermaid
flowchart LR
  req["Geeta asks to delete her account"] --> ca["Customer Accounts"]
  ca -->|"publishes"| ev["CustomerErasureRequested event"]
  ev --> ord["Ordering<br/>deletes or anonymises"]
  ev --> del["Delivery<br/>deletes or anonymises"]
  ev --> noti["Notifications<br/>deletes or anonymises"]
  ord -->|"done"| track["Completion tracked per service"]
  del -->|"done"| track
  noti -->|"done"| track
```

And never log personal data (Chapter 4). Logs are copied to more places than databases.

**Data residency** (which country the data is kept in): choose regions that meet the laws where SwiftBite works. Remember that backups, logs and copies count too (Chapter 11 discusses the trade-offs of many regions).

**The everyday analogy:** a jeweller puts copies in the window, keeps the real stones in the safe, and leaves only a little cash in the till. Break the window and you get only glass.

> **Boundary check:** encryption at rest protects stolen disks and backups, not data that is read after a valid sign-in. Always Encrypted protects against the database and its admins, but limits what queries can do on those columns. Each control stops a certain kind of attacker. Write down which one.

**Edge cases and exceptions:**

- **Erasure meets backups.** Backups keep Geeta's data until they are old enough to be deleted. Write down that period honestly. After any restore, do the erasures again.
- **Erasure meets replay.** If Delivery rebuilds a read model (a copy made for reading) by replaying old events, her address comes back. Keep personal data out of long-lived events, or apply erasures during replay.
- **Masking is not access control.** Someone who can run their own queries can often guess hidden values by filtering on them. Use masking for display, and limit who can run queries at all.

### Data masking is not a security boundary

Masking hides or changes values when someone reads them. It's applied by the engine that runs the query, and it has two limits.

**Filters see the real values.** SQL dynamic data masking changes only the result. A `WHERE` clause still tests the true value. Suppose a SwiftBite analyst sees rider pay as zero. By asking which riders earn more than some amount, then narrowing the range, they can work out each value. So use masking only for screens with fixed queries. For people who write their own SQL, deny access to the column, or give them a table without it.

**Files can be read directly.** A view or masking policy in a query engine protects only reads that go through that engine. If the same user can open the data files in storage, the rules are skipped. A second tool with a storage key does the same. A view over files isn't enough either, if users may write their own file queries.

Give storage access only to the engine's own identity, not to the readers. Remove shared keys and long-lived access tokens. Where someone must read files, give them a filtered copy.

Test as the restricted user. Try a range filter, then try reading the files directly. Both should fail, and storage logs should show only the expected identities.

### TRUSTWORTHY: when a database owner becomes server admin

SQL Server has a database setting called `TRUSTWORTHY`. When it's on, the server trusts code in that database to act outside it.

That's dangerous when the database owner is a powerful login, such as a member of `sysadmin`. A member of the `db_owner` role controls the database. With both conditions true, that person can raise their own rights to the whole server. A supplier's app account for one SwiftBite database could then reach every database there.

Keep the setting off. Make database owners logins with no server rights. If code needs one server-level action, sign the module with a certificate and grant only that permission. Ask the supplier which exact task needed the setting.

You can list risky databases with a short query. Then check who owns each one.

```sql
SELECT name, SUSER_SNAME(owner_sid) AS owner_login
FROM sys.databases
WHERE is_trustworthy_on = 1 AND name <> 'msdb';
```

The system database `msdb` has it on by design, so the query leaves it out. Alert when another database appears in this list.

Before you turn the setting off on a live system, test the application on a copy. Note which calls fail, and fix each one with a narrower permission.

### Step 7: secure the application code

Identity, network and data controls do not help if the API itself lets Geeta read Raju's order. The **OWASP API Security Top 10 (2023)** lists the most common API weaknesses. Here they are, in SwiftBite's terms:

| OWASP API risk | What it looks like at SwiftBite | Defence |
|---|---|---|
| **API1: Broken object level authorisation** | Geeta changes `/orders/ORD-7781` to `/orders/ORD-7782` and sees a stranger's order and address | Check who owns the object, in **every** service, on every object |
| **API2: Broken authentication** | A service accepts tokens without checking audience or expiry | Check issuer (who made it), audience, expiry and signature everywhere |
| **API3: Broken object property level authorisation** | The order API returns the rider's phone number and home zone to the customer | Return DTOs (data shapes) built for each caller, never the raw database objects |
| **API4: Unrestricted resource consumption** | `/menus?pageSize=100000` overloads Catalog | Limits on page size and request size, rate limits at the gateway |
| **API5: Broken function level authorisation** | A customer token can call `/admin/refunds` | Role checks on admin endpoints; separate admin APIs |
| **API6: Unrestricted access to sensitive business flows** | Bots take every "first order free" promo code | Bot protection, limits per account, fraud checks |
| **API7: Server-side request forgery (SSRF)** | Partner Portal's "import menu image from URL" fetches `http://169.254.169.254/...` | Allow only listed hosts, block private IP ranges, egress firewall |
| **API8: Security misconfiguration** (unsafe settings) | Detailed error pages in production; a public storage container | Safe defaults, Azure Policy, reviews of settings |
| **API9: Improper inventory management** | An old `/v1` endpoint without sign-in that everyone forgot | A list of all APIs in APIM, retire old versions (Chapter 7) |
| **API10: Unsafe consumption of APIs** | SwiftBite trusts PayFlow webhooks without checking signatures | Check webhook signatures, validate outside data like user input |

The number-one risk needs code, because it causes the most harm:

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

> **Aha!** Put the ownership check **inside the query**, not after it. "Load the order, then check the owner" works until someone adds a new endpoint and forgets the second line.

#### Supply chain: the code you didn't write

Most of the code SwiftBite runs comes from NuGet packages and base images (ready-made container images). Protect this supply chain:

| Practice | Tool |
|---|---|
| Find vulnerable packages | Dependabot, `dotnet list package --vulnerable`, GitHub dependency review |
| Scan container images | Microsoft Defender for Containers (registry and runtime scanning) |
| Small, hardened base images | Microsoft's chiseled or distroless .NET images (very small images); run as non-root (not as administrator) |
| Know what is inside | Create an SBOM (a list of all software parts), for example with Microsoft's `sbom-tool` |
| Prove images are yours | Sign images (for example with Notation) and check signatures before deploy |
| Fix dependency versions | Lock files, fixed base image digests, fixed GitHub Action versions |

**The everyday analogy:** a coat-room worker gives back a coat only for the matching numbered ticket. BOLA is a worker who gives coat 7782 to anyone who says "7782".

> **Boundary check:** an ownership filter in the query protects customers' own orders. Restaurant staff, riders and support agents have different ownership rules. So each kind of caller needs its own policy. It is best kept in one authorisation handler, not spread across many `Where` clauses. More detail: [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours).

**Edge cases and exceptions:**

- **IDs that are hard to guess are not authorisation.** GUIDs make guessing harder, but IDs leak through URLs, screenshots and logs. Keep the ownership check.
- **SSRF through redirects.** An allowed host may redirect to `169.254.169.254`. This gets past a check made only on the first URL. Turn off automatic redirects on the import client, or check every step again.

> **Mini-challenge:** a new "reorder" endpoint is released with this check. Find three problems.

```csharp
var order = await db.Orders.FindAsync(orderId);
if (order.CustomerId != customerId) return Results.Forbid();
return Results.Ok(order);
```

<details><summary>Answer</summary>

1. A missing order makes `order` null. So the second line throws an error and returns a 500.
2. `Forbid()` (403) tells the caller that someone else's order exists. This helps an attacker find real IDs. Return 404.
3. It returns the raw database object, including the rider phone number (API3). Filter in the query and return only a view, as the code above does.

</details>

### Step 8: secure the humans

The bad week involved people, not just code.

"What do we write in the report?" Meera asks. "Who was it?"

"A laptop could reach production, and nothing checked the push," Sanjay says. "Write that. A name repairs nothing."

So people's identities need the same zero-trust thinking.

| Control | What it does | SwiftBite rule |
|---|---|---|
| **MFA** (two-step sign-in) | A second proof for every sign-in | Required for everyone; admins use methods that resist phishing (passkeys or FIDO2 keys) |
| **Conditional Access** | Rules about *how* people can sign in | Production access only from company-managed devices that meet the rules |
| **Privileged Identity Management (PIM)** | Admin rights only when needed: ask for a role, give a reason, get approval, for a few hours | Nobody holds Owner or Contributor on production all the time |
| **Access reviews** | Regular "does this person still need this?" checks | Every three months for production groups |
| **Break-glass accounts** | Two emergency admin accounts that skip the normal policies | Long random passwords or FIDO2 keys kept safely; every sign-in alerts the whole security team |
| **No personal accounts in production data** | Engineers debug with logs and traces, not live database queries | Read-only, recorded, time-limited access through PIM when truly needed |

> **Aha!** "Nobody has permanent production access" sounds scary. Then you notice how many incidents start with a person's account that had too many rights. PIM makes admin access **rare, visible and temporary**.

**The everyday analogy:** the cupboard for controlled medicines on a hospital ward. Nurses do not keep its key all day. They sign it out with a witness, use it and sign it back. Every signature is reviewed.

> **Boundary check:** PIM and Conditional Access slow down real emergencies a little, on purpose. If activation needs an approver who is asleep, a 02:00 Sev 1 (most serious incident) waits. Decide who can activate by themselves during incidents. Keep break-glass accounts tested.

**Edge cases and exceptions:**

- **Untested break-glass accounts fail when you need them.** A sign-in method can expire, or a new policy can block the account. Test sign-in on a schedule, and alert on every use.
- **Too many approval prompts.** If MFA asks again and again, a tired engineer may tap "approve" without thinking. Number matching helps. Phishing-resistant methods (passkeys, FIDO2 keys) solve the problem, and admins should use them ([MFA and authentication strengths](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)).

### Step 9: guardrails at scale with governance

Here is the hard truth from the storage incident. **Someone made a change that looked reasonable a year ago, and nothing stopped it.** With 40 deployments a day, people cannot check every setting. You need **guardrails**: rules that the platform applies automatically.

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

Policies set at a management group apply to **every subscription below it**. Put "no public storage" on **Landing zones**. Then no team can ever create a public storage account, in production or non-production.

This structure comes from the **Cloud Adoption Framework (CAF) landing zones** (Microsoft's standard layout). There is a **platform** landing zone for shared things (hub network, identity, logging). There are **application** landing zones where teams deploy. Guardrails are already there, so teams do not have to think about them.

#### Azure Policy: the rule that would have saved the rider documents

Azure Policy checks resources against rules. It can **audit** (report), **deny** (block), **modify** (change) or **deploy** fixes automatically.

| Effect | What it does | Example |
|---|---|---|
| **Audit** | Marks resources that break the rule, but does not block them | "Show me storage accounts without private endpoints" |
| **Deny** | Blocks the create or update | "No storage account may allow public blob access" |
| **Modify** | Changes properties or tags on create/update | Add the `costCenter` tag from the resource group |
| **DeployIfNotExists** | Deploys a related resource if missing | Create the private DNS zone record for every new private endpoint |
| **Append** | Adds fields to the request | Add a default network rule |

Azure has a **built-in** policy for exactly the storage problem ("Storage account public access should be disallowed"). Here is the same idea written as a custom rule, so you can see how it works:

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

And here is how to assign a built-in policy at the landing zones management group with Bicep (basic form only):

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

SwiftBite's first set of policies:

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

> **Watch out!** Do not switch on 40 `deny` policies on a Friday. Start in **audit** mode. See what would break, fix the real problems, then switch to deny. The goal is guardrails, not a wall that stops every deployment.

**The everyday analogy:** building rules. Nobody asks each builder to remember the fire-door rules. The inspector simply does not approve a building without fire doors.

**A worked example.** Play the storage mistake again with the deny policy in place. A year ago, someone tries to allow public blob access so the old Partner Portal can show rider photos. The request fails with `RequestDisallowedByPolicy`, and the message names the policy.

They ask in the platform team's chat. The feature is released with short-lived SAS links instead. Cost: one conversation.

> **Boundary check:** Azure Policy checks requests to Azure Resource Manager (the part that creates and changes resources). It cannot see data-plane actions (who reads which blob) or your app code. Also, `deny` blocks only new creates and updates. Resources that already broke the rule are marked, not fixed, until someone fixes them.

**Edge cases and exceptions:**

- **`modify` and `deployIfNotExists` need an identity and a remediation (repair) task.** The assignment's managed identity makes the fix. Existing resources are fixed only when you run remediation.
- **Exemptions (allowed exceptions) should expire.** An old integration may need one. Give it an owner and an end date, or it becomes permanent.
- **There are more effects than five.** `denyAction`, for example, can block deleting an important resource; see [all eleven effects](#az-governance-policy/h-all-eleven-effects).

> **Mini-challenge:** The deny policy is assigned at **Landing zones**. A team creates a storage account in the **Sandbox** subscription with public access on. They copy real rider documents into it "for a demo". What stopped them?
>
> <details><summary>Answer</summary>
>
> Nothing. Sandbox is outside the Landing zones management group. Assign the main data-protection policies higher (at the SwiftBite group). Keep production data out of sandboxes, by rule and by network. Guardrails only cover the scope you assign them to.
>
> </details>

#### Defender for Cloud and Sentinel

- **Microsoft Defender for Cloud** checks your setup all the time against security advice and gives you a **secure score**. Its paid plans add threat protection for servers, containers, storage (including virus scanning on upload), Key Vault, SQL and more. SwiftBite checks its secure score every week, like a fitness tracker for the platform.
- **Microsoft Sentinel** is Azure's SIEM (a central system for security events). It collects security signals from Azure, Entra ID, GitHub and more, connects them and creates incidents. For SwiftBite it would have joined "secret found on GitHub" and "successful SQL login from an unknown IP" into one alert. That would be at 09:21, not 10:42.

#### Stop secrets before they leave the laptop

The cheapest fixes for the first leak:
- **GitHub secret scanning** finds known secret patterns in repositories and alerts you (and, for many providers, the provider too).
- **Push protection** blocks a push that contains a found secret, before it ever reaches GitHub.
- **Pre-commit hooks** (checks that run before a commit) with a scanner such as gitleaks catch secrets on the developer's machine.
- **Company rule**: no work code in personal repositories; make new repos private by default.

But remember the lesson of this chapter: scanning is the safety net. **Having no secrets** is the real fix.

### Replace a leaked key that's still in use

A key leaked, and a live system uses the same key. Waiting leaves the door open. Replacing it at once stops the live system.

**The everyday analogy:** your house key is lost while guests are inside. You bolt the other doors first, give the guests a new key, then change the lock.

First ask what the key can do: read, change or delete, and on which data. That sets how much time you have.

Then work in order:

1. **Narrow the way in** now, if you can: allow only your own networks. This locks strangers out and keeps your app running.
2. Many services give two keys. Move the app to the **second key**, and check that it works.
3. Replace the leaked key.
4. Read the access logs for use that wasn't yours.
5. Later, move to a sign-in without keys, such as a managed identity.

Before you start, agree the limit with the business owner, and write it down. For example: "If we see strange reads or deletes, we switch the key off at once." That holds even if the app stops.

Replacing a key also cancels other things made from it, such as signed links. List them first.

**The mistake:** you only remove the key from the code. It's still in the history, and it still works.

### Accounts that automatic user sync never touches

**SCIM** is a standard that lets your identity system create, change and switch off accounts in another product. It manages only the accounts it's linked to and that are in its scope.

**The everyday analogy:** the school sends the club a list of pupils who left. The club removes them, but not the friend who joined by filling in a paper form.

So these can slip past:

- accounts made by hand that sync doesn't match to a person in scope;
- a local password on a synced account, if the product still accepts it;
- roles or group rights added inside the product;
- API keys and tokens that the person created.

Close the gap like this:

1. Export all accounts from the product, and compare them with your directory.
2. Link or delete each account that doesn't match. Give every one that stays an owner.
3. Turn off password sign-in once single sign-on works. Keep one guarded emergency account.
4. Grant roles through synced groups, not by hand.
5. Test with a leaver: disable a test user, then try every way in.

Repeat the comparison on a schedule, because new side doors appear.

**The mistake:** the sync log is green, so the team believes every leaver is gone.

### A view doesn't protect the files underneath

A **view** is a saved query that shows only chosen rows or columns. It controls what that query returns. It doesn't control who can read the files behind it.

**The everyday analogy:** a shop window shows a few items. If the back door is open, the window limits nothing.

In a data lake, a SQL engine can query files directly, for example with `OPENROWSET`. A user who has read rights on the storage can skip your view and read the raw files. They may also use another tool that never talks to your SQL engine.

So enforce the limit where the data lives:

- Give analysts no direct read rights on the storage.
- Let the query engine reach the files with its own identity, and grant users the view only.
- Deny users the right to run open file queries. Some engines, such as Synapse serverless, still need them to have rights to reference the stored credential.
- Put data with different rules in separate folders or containers.

Then test as an ordinary user. Try the view, a direct file query, the storage browser and a script. Only the view should work.

Check the current docs for your engine, because the way it passes identity to storage differs.

**The mistake:** you hide a salary column in a view and call it secured.

### The new-service security checklist

Every new SwiftBite service must pass all of these before its first production deploy. Anita made it part of the "production readiness review".

"22 boxes?" Amit asks. "For a service that only sends text messages?"

"Which one do you want to cross out?" Anita asks.

Amit reads the list once more and gives it back.

**Identity**
- [ ] Has its own user-assigned managed identity per environment
- [ ] Uses data-plane roles at the narrowest scope (topic, container, database role)
- [ ] No connection strings, keys or passwords in code, config or pipeline variables
- [ ] Pipeline deploys with OIDC federation, scoped to its own resource group

**Secrets**
- [ ] Third-party secrets are in the service's own Key Vault (RBAC model, purge protection on)
- [ ] Secrets are loaded at start-up and reloaded on a timer, never on each request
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

> **Mini-challenge:** take any service you run today and score it with this checklist. Most teams score below 50% the first time. That is fine. Choose the three items that would have hurt most in SwiftBite's bad week, and fix those first.
>
> <details><summary>Answer</summary>
>
> For SwiftBite's bad week, choose these three:
>
> - "No connection strings, keys or passwords in code, config or pipeline variables" (the leak becomes impossible).
> - "Data stores have private endpoints and public network access disabled" (nobody can reach the rider documents).
> - "Pipeline deploys with OIDC federation" (this removes the most powerful credential the company had).
>
> </details>

## Production war stories

Security work can break things too. Ritu still remembers the exact minute: 14:02.

> **Production war story: the DNS that lied.** This was three weeks after private endpoints started to roll out. At 14:00 Ritu's team moved the Catalog Cosmos DB account to a private endpoint and turned off public access. At 14:02 every menu page failed. The private endpoint existed. But the `privatelink.documents.azure.com` zone had been created in the staging subscription and linked only to the staging VNet. Production's DNS still returned the public IP, which now refused connections.
>
> **Lesson:** create private DNS zones once, centrally in the hub. Link them to every spoke, and let Azure Policy create the records. Test `nslookup` from inside the target VNet *before* you turn off public access.

Here is the DNS decision that broke the menu pages, and the setup that fixed it:

```mermaid
flowchart TB
  q["Catalog in the production VNet<br/>looks up the Cosmos DB account name"] --> cname["Public DNS answers with a CNAME<br/>to the privatelink name"]
  cname --> linked{"Is the privatelink.documents.azure.com zone<br/>linked to this VNet?"}
  linked -->|"no, linked only to staging"| pub["Public IP returned<br/>public access disabled, connection refused"]
  linked -->|"yes, hub zone linked to every spoke"| priv["Private 10.x address returned<br/>traffic goes through the private endpoint"]
```

> **Production war story: the vault that said "slow down".** After the move to Key Vault, an engineer on Notifications meant well. They wrote `GetSecretAsync("sms-token")` inside the send loop. On a promo night, Notifications sent 300,000 messages in an hour. Key Vault started to return 429 (too many requests), and the SMS sends failed.
>
> **Lesson:** load secrets at start-up, keep them in memory, reload on a timer. Key Vault is a safe, not a cache.

> **Production war story: the pipeline with the keys to everything.** During the identity review, Sanjay found a problem with the old deployment service principal. It had **Owner on the whole subscription**. Its client secret had not been changed for two years. A harmful npm or NuGet package running during a build could have deleted every resource SwiftBite had.
>
> **Lesson:** pipelines are production. Use OIDC federation and one identity for each service pipeline. Limit it to that service's resource group, with Contributor (not Owner).

## Interview corner

"Question 4 is our Tuesday," Rohan says.

"Yes," says Sanjay. "So you can answer it better than most people who ask it."

**1. What's the difference between a system-assigned and a user-assigned managed identity, and which would you use for a microservice?**
System-assigned is born and deleted with one resource. User-assigned is a separate resource. You can create it first, give it roles in IaC (infrastructure as code), and share it across a service's slots and revisions. For microservices, one user-assigned identity per service per environment is usually the cleaner choice.

**2. Private endpoint vs service endpoint vs VNet integration?**
VNet integration is *outbound*, from App Service or Functions into a VNet. A private endpoint gives a PaaS resource a private IP *inside* your VNet, so you can turn off its public endpoint. A service endpoint leaves the endpoint public but limits it to your subnet. For new designs, use private endpoints for data stores and VNet integration for app outbound traffic.

**3. How do services authenticate to each other in a zero-trust design?**
Each service uses its managed identity to get an Entra ID token for the target API. The target checks issuer, audience and expiry. It also checks an app role for the exact action. You can also add mTLS from a mesh to encrypt the connection.

**4. A secret leaked to a public repo. What do you do in the first hour?**
Rotate or cancel it immediately, even if it causes a short outage. Assume someone used it: check the audit logs for what it reached. Remove it everywhere (including git history). Fix the root cause, tell the people you must tell, and run a blameless postmortem. Deleting the repo does not make the secret private again.

**5. How would you stop a team from creating a public storage account?**
Use an Azure Policy with the `deny` effect, set at a management group above all subscriptions. Use Defender for Cloud to watch as well. Start in audit mode to see the effect first.

More security questions, with follow-ups, are in the [Junior and mid-level](#services-interview-junior), [Senior](#services-interview-senior) and [Principal](#services-interview-principal) interview banks.

## Check your understanding

1. A production secret was pushed to a public repo, and the repo was deleted ten minutes later. Is that enough?

<details><summary>Answer</summary>

No. Bots, copies of the repository and caches may already have it. Rotate or cancel it immediately. Then check what it was used for, including anything the attacker created.

</details>

2. A service runs in a Container App plus a background job, with blue-green deploys. System-assigned or user-assigned identity?

<details><summary>Answer</summary>

User-assigned. All of the service's compute shares one identity. Create it and give it roles in Bicep before the first deploy. It does not change when you swap versions.

</details>

3. Why does SwiftBite avoid `DefaultAzureCredential` in production?

<details><summary>Answer</summary>

It tries a chain of sign-in methods. This makes start-up slower, and it can silently choose an identity you did not want. In production, name the exact managed identity.

</details>

4. You add a private endpoint, disable public access, and the app gets "connection refused". What do you check first?

<details><summary>Answer</summary>

DNS from inside the app's VNet. If the name gives a public IP, the `privatelink` zone is not linked to that VNet.

</details>

5. Promotions calls `POST /charges` on Payments with a valid Entra token for the Payments API. 401 or 403?

<details><summary>Answer</summary>

403. The token is valid (so not 401), but it does not have the `Payments.Charge` role.

</details>

6. You want to stop public storage across 30 subscriptions. Do you choose a review checklist, a Defender alert or a deny policy at the management group?

<details><summary>Answer</summary>

The deny policy, ideally after running it in audit mode first. A checklist depends on people remembering. An alert fires after the data is already exposed. Keep the alert as the second layer.

</details>

## Key takeaways

- **The best secret is no secret.** Managed identities, OIDC federation and workload identity remove passwords from apps, pipelines and pods.
- **One service, one identity, smallest scope.** Least privilege for one topic, container or database role keeps the blast radius small.
- **Key Vault is for the secrets you cannot remove**: RBAC model, purge protection, load at start-up, rotate with two active credentials.
- **Take data stores off the internet** with private endpoints. Set up DNS correctly before you turn off public access.
- **Control egress** (outgoing traffic). A firewall that allows only known destinations turns data theft into an alert.
- **Every service checks every token** and checks who owns the object inside the query.
- **Guardrails are better than reviews.** Azure Policy at the management group level, landing zones, secret scanning and push protection stop mistakes before release.
- **People get access only when needed**, with MFA, Conditional Access and PIM. Nobody has permanent production admin rights.

SwiftBite is now secure. Next, it has to survive the biggest night in its history. Go to [Chapter 11 · Scale, reliability and cost](#services-scale).

## Next steps

- [Chapter 11 · Scale, reliability and cost](#services-scale)
- [Chapter 9 · Zero-downtime deployments](#services-deployments)
- [Chapter 7 · Gateways, APIs and service discovery](#services-gateways)

## Sources

- Microsoft Learn: [How application provisioning works](https://learn.microsoft.com/entra/identity/app-provisioning/how-provisioning-works) (scope of automatic user sync)
- Microsoft Learn: Use serverless SQL pool to build a logical data warehouse (view and credential rights). https://learn.microsoft.com/en-us/azure/synapse-analytics/sql/tutorial-logical-data-warehouse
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
