---
title: Chapter 3 · Entra ID, Entra External ID and authorisation models
track: Security and Identity
date: 2026-12-02
summary: How to split workforce and customer identity between Microsoft Entra ID and Entra External ID, how app registrations, service principals, consent, scopes, app roles and groups really work, why a multi-tenant API must check the tid claim, how Conditional Access, phishing-resistant MFA and CAE harden sign-in, and how to answer "can this user see this invoice" with RBAC, ABAC and ReBAC in .NET.
---

"The sign-in was correct." Everybody in the security review nods, because it's true. Then Sanjay asks what this person could see afterwards, and nobody nods any more. After this chapter, you can give staff and customers the right directories in Microsoft Entra, and decide who may open which invoice.

## Learning objectives

After reading this page, you'll be able to:

- Choose between Entra ID and Entra External ID
- Explain app registrations, service principals and consent
- Tell scopes, app roles and groups apart
- Harden sign-in with Conditional Access and phishing-resistant MFA
- Decide if a user may see a specific item with RBAC, ABAC or ReBAC

## In short

Authentication (checking identity) tells you **who** is calling. After that comes **authorisation** (deciding what they may do).

It decides what this person may do to this one record. For example, a café's bookkeeper may open the café's invoices, but not those of the dental practice next door. The answer depends on their organisation and their device. This chapter shows how Microsoft Entra handles both, and the design choices between them.

- **Two kinds of people, two kinds of tenant (a separate directory).** Staff, contractors and auditors live in a **workforce tenant** (Microsoft Entra ID). Merchants and their employees live in an **external tenant** (Microsoft Entra External ID). This is for customer identity (CIAM). It replaces **Azure AD B2C**. B2C reached **end of sale for new customers on 1 May 2025**. It is supported until **at least May 2030**, with no new features. Never put customers in the workforce directory.
- **An app registration is a blueprint. An enterprise app is the building.** The **application object** exists once, in its home tenant. Every tenant that uses the app gets a **service principal** (the local copy of the app). The portal calls it an "enterprise application". Consent, user assignment, Conditional Access and role assignments live there.
- **Multi-tenant means "any tenant can get a token for you".** A user from a tenant you do not know can ask for a token for your API. Entra will give it. The library checks the signature. It also checks that the issuer matches the token's own `tid` (tenant ID). **It does not check that you have a customer called `tid`.** You must.
- **Scopes, app roles and groups answer different questions.** A **scope** (`scp`) says what the *client app* may do for the user. An **app role** (`roles`) says what the *user or app* is allowed to be in your application. A **group** (`groups`) is a fact in the directory. It may or may not mean anything to you. If a user is in too many groups, they no longer fit in the token.
- **Conditional Access is the sign-in policy engine.** It decides when the token is issued: which MFA strength, from which device and location, at what risk. For staff, the goal is **phishing-resistant** methods (a fake site cannot steal them). Examples are passkeys/FIDO2, Windows Hello for Business and certificate-based authentication. **Continuous Access Evaluation (CAE)** lets supporting services reject a token *before* it expires, when something important changes.
- **RBAC (role-based access control) is not enough for "this invoice".** Roles answer "what kind of thing can you do". **ABAC** (attribute-based access control) adds "under which conditions", such as same merchant or amount below your limit. **ReBAC** (relationship-based access control) answers "how are you related to this object". For example, you work at the accounting firm that the merchant shared its ledger with. VaultPay uses all three, each where it fits. It keeps the decision out of controllers.

> 🔗 **Deep dive:** this chapter builds on how tokens work: signature validation, `aud`, `iss`, lifetimes and revocation. See [Chapter 1 · Authentication, authorisation and tokens under the hood](#sec-tokens). The flows that *get* those tokens are in [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows). They are auth code with PKCE, client credentials and on-behalf-of. Workload identities (managed identities and federation) are in [Chapter 4](#sec-managed-identity).

## Words you need

| Word | Simple meaning |
|---|---|
| Tenant | One organisation's own directory in Microsoft Entra |
| Claim | One fact inside a token, such as `tid` or `email` |
| `tid` | The claim that names the tenant |
| `oid` | The claim that names the user inside that tenant |
| Application object | The one main definition of an app |
| Service principal | The local copy of an app in one tenant |
| Consent | Saying "yes, this app may act for me" |
| Scope | What the client app may do for the user |
| App role | A named role that your application defines |
| Conditional Access | Rules that decide who may sign in, and how |
| MFA | Sign-in with more than one proof |
| Break-glass account | An emergency admin account, kept for lock-outs |
| RBAC | Access decided by role |
| ABAC | Access decided by facts and conditions |
| ReBAC | Access decided by how you are related to the object |

## The breach or audit failure

One week, four surprises. Nobody did anything foolish. Every shortcut made sense on the day somebody took it.

### Month 1, Monday 09:20: the merchant in the people picker

**Rekha** is VaultPay's compliance and audit manager. She is three weeks into SOC 2 (a security audit standard) readiness. In the weekly security review she asks a simple question: "Can you give me the list of everyone who can sign in to our Microsoft 365 tenant?"

**Vivek**, the identity engineer, runs the export while she waits. The CSV file takes a while to open. He scrolls, frowns and scrolls again. Then he shows everyone the row count: 41,300. VaultPay has 380 employees.

The other 40,900 are **merchant users**. Four years ago, the merchant portal needed a login. The quickest way was to create each merchant's staff as **member users** in the company's own Entra tenant.

Later they were created as **B2B guests** (invited outside users), with a custom attribute holding their merchant ID. It worked. It also meant:

- a merchant's bookkeeper appeared in the Teams people picker for VaultPay staff;
- **member** merchant users could, by default, **read basic directory information**. This included the names and job titles of every VaultPay employee. That helps a phisher (someone who tricks people with fake messages);
- the staff Conditional Access policy blocked legacy (old) authentication. It also blocked a merchant's very old accounting plug-in. So someone added an **exclusion group** (people the policy skips) with 6,000 merchant users in it. Two VaultPay contractors ended up in that group too;
- licence reports, access reviews and joiner-mover-leaver processes all had to remove 99% of the directory first.

> **Auditor's view:** "Logical access to production systems is restricted to authorised personnel" is a SOC 2 Common Criteria control (CC6.1). Here the "personnel" directory holds forty thousand customers and an exclusion group with no owner. The auditor cannot sample it in any useful way. Rekha writes the first finding of the audit work before lunch.

### Tuesday 14:05: the tenant nobody onboarded

Larger merchants wanted single sign-on with their own Microsoft accounts. So two years ago someone made the **merchant API** app registration **multi-tenant**. The .NET API accepted tokens from `https://login.microsoftonline.com/organizations`.

A penetration tester (someone hired to attack and report) does this work for the readiness project. The tester creates a free Entra tenant of their own. They sign in to the merchant portal with it, and get a valid access token for `api://vaultpay-merchant-api`.

The API checks the signature, the audience and the issuer. All three are fine. Microsoft Entra really did issue the token, for VaultPay's API, from the tester's tenant.

The API then looks up the user **by the `email` claim** to find their merchant. The tester had set their own user's email to a real merchant's finance contact. An administrator of *any* tenant can do this.

The tester reads that merchant's invoice list.

> **Attacker's view:** "Multi-tenant" means the identity provider confirms *who the user is in their own tenant*. It does not confirm that the tenant is your customer. It also does not confirm that `email` belongs to a person in some *other* organisation. `email` can be changed and is not verified. Identify users by `tid` plus `oid`. Check the tenant against your own list. Never authorise from email.

> **Mini-challenge:** The tester's attack needed two mistakes at the same time. Name them. Then say which one, if fixed alone, would still let a stranger's tenant read *something*.

<details><summary>Answer</summary>

Mistake one: the API accepted any Entra tenant. It did not check that `tid` belonged to a customer.

Mistake two: it found the merchant by the `email` claim.

Suppose you fix only the email lookup, using `tid` plus `oid`. The tester's user then matches no merchant. But the API still accepts their token.

So every endpoint that does not need a merchant is open to every tenant in the world. Examples are reference data, a health endpoint that shows versions, or a "create merchant" path.

Fix both. The registry check stops strangers. The stable key stops one user pretending to be another.

</details>

### Wednesday: 212 app roles

**Anjali** is the API team lead. Her team still remembers the BOLA (broken object level authorisation) incident in their invoices API. One merchant could read another merchant's invoices by changing an ID.

The team's fix was to add more roles. The admin React app's registration now has **212 app roles**. Examples are `Invoices.Read.EU`, `Invoices.Read.UK`, `Invoices.Approve.Under5k`, `Invoices.Approve.Under50k` and `Support.Tier2.Payments.ReadOnly`.

Some staff hold 30 of them. Nobody can say what a given mix allows. Two roles have the same display name.

Also, staff tokens include a `groups` claim. One support engineer is in 260 groups. That is over the limit for groups in a JWT (the token format).

So their token contains **no group IDs at all**. It only has a pointer that tells the app to ask Microsoft Graph (the directory API). The admin app does not follow the pointer.

For three months, the app treated that engineer as having no group permissions. "Could you open this ticket for me? My screen is empty again," the engineer asked a colleague, week after week. Nobody thought of a security problem. They thought of a slow laptop.

### Thursday: the question the roles can't answer

**Meera**, the CTO, brings a new product requirement that the role design cannot handle. VaultPay is launching "accountant access". A merchant can invite an outside accounting firm.

The firm's staff can see that merchant's invoices. They see only the ledgers they were given, and only until the work ends. One accounting firm already serves 140 VaultPay merchants.

"What role do I give the accountant?" Anjali asks. There is no such role. The answer depends on a chain of **relationships**:

- this user works for this firm;
- this firm has an active engagement (agreed work) with this merchant;
- this invoice is in a ledger covered by that engagement.

That is not a role, and it is not quite an attribute. It is a graph (things connected by links).

### What Sanjay wrote in the risk register

**Sanjay**, the CISO (head of security), ends the week with four entries:

| ID | Risk | Likelihood | Impact | Owner |
|---|---|---|---|---|
| IAM-07 | Customers and staff share one directory. Customer accounts can read staff directory data. They are also caught in staff policy exceptions | High | High | Vivek |
| IAM-08 | Multi-tenant merchant API accepts any Entra tenant and maps users by email | High | Critical | Anjali |
| IAM-09 | Role explosion (212 roles) and group overage make access unreviewable and occasionally wrong | High | Medium | Vivek |
| IAM-10 | No model for object-level, relationship-based access (accountant feature) | Medium | High | You |

Then he turns to you. "Rajesh needs a clean SOC 2 report for the large company deals. Give me a target design by Friday."

```mermaid
flowchart LR
  Staff["380 staff"] --> WF["One Microsoft Entra ID tenant"]
  Merch["40,900 merchant users<br/>members and guests"] --> WF
  WF --> CA["Staff Conditional Access<br/>with a 6,000-user exclusion"]
  WF --> Admin["Admin React app<br/>212 app roles"]
  Ext["Any other Entra tenant"] -->|"valid token"| API["Merchant API<br/>multi-tenant, no tid check"]
  WF --> API
  API -->|"user lookup by email"| DB["Invoices database"]
  Admin --> DB
```

*Month 1 as it was: one directory for everyone. A multi-tenant API trusts any tenant. Roles are used in place of relationships.*

## The protocol and mechanism, step by step

Keep one question in mind on the way: who decides here, Entra or your own code?

> [!IMPORTANT]
> A multi-tenant API must check the `tid` claim against its own customer list. A valid signature is not enough.

### Tenants: the walled city

A **tenant** is your own separate instance of Microsoft Entra. It is one directory of users, groups, applications and policies. It has its own ID (a GUID) and one or more domain names.

Think of it as a walled city. Everyone inside is a citizen with a passport from that city. The `tid` claim in their tokens is the city's name. Visitors from other cities can come in as **guests** (B2B collaboration), but they keep their home passport.

"So it's like a department," says Rekha. "Finance, support, merchants."

"Departments live behind the same wall," says Vivek. "That's our trouble today. The merchants need a wall of their own."

Three facts matter for architecture:

1. **The tenant is the security boundary for identity.** All these apply per tenant. They are Conditional Access, authentication methods, consent policy and Privileged Identity Management (PIM, temporary admin rights). Sign-in logs and directory roles are also per tenant.
2. **Azure subscriptions trust exactly one tenant.** Your Azure RBAC role assignments are for principals (users or apps) in that tenant. [Billing, tenant and identity](#az-hierarchy-alz/h-billing-tenant-and-identity), in the Azure Infrastructure track, covers how tenants, billing and management groups relate.
3. **Members see more than guests.** By default, member users can read a lot of the directory. Guests can read less. Customer accounts should be neither in your workforce tenant.

The walled city picture has one limit. Real cities share roads and trade freely. Entra tenants share nothing by default. Every link between them is a clear decision that an auditor can see: a guest invitation, a multi-tenant consent or a cross-tenant access setting. For example, Rekha can ask who invited the outside auditor, and there's a name and a date.

#### Worked example: Rekha's export, after the split

| Question | Month 1, one tenant | After the split, three tenants |
|---|---|---|
| Rows in the workforce export | 41,300 | About 400: staff, contractors, a handful of guests |
| Can a merchant's bookkeeper see staff names? | Yes, as a member | No: they're in another directory |
| People in Conditional Access exclusions | 6,000-plus, owner unknown | 2 break-glass accounts |
| What the auditor samples for CC6.1 | Nothing useful | 25 joiners and leavers, every one traceable to HR |

The policy work did not change. The set of users did. That made every control possible to test.

> **Boundary check:** a tenant boundary separates identities and policies, not data. A merchant user in the external tenant can still reach staff data if your API lets them. Tenants also cost something. Each needs its own admins, break-glass accounts (emergency admins), logging and basic Conditional Access rules.

**Edge cases and exceptions:**

- **Guests are visitors with a passport, not citizens.** A B2B guest signs in with their home tenant's password and MFA. Your cross-tenant access settings can change that. Decide on purpose whether you trust a partner's MFA claims.
- **Azure resources stay with their subscription's tenant.** Splitting identities does not move subscriptions. A subscription may trust the wrong tenant. Moving it removes every role assignment, so plan that as a migration.

### Workforce vs customers: Entra ID and Entra External ID

**In plain English:** staff and customers have different relationships with you, so they get different directories. HR manages staff, and staff follow company policy. Customers sign themselves up and bring their own email or social account. They must never see inside the company.

**The everyday analogy:** a department store has a staff entrance with ID badges, and a shop door anyone can use. Nobody gives shoppers staff badges just because it is quicker than building a door. VaultPay did that in year one.

Microsoft now offers two **tenant configurations**:

| | Workforce tenant (Microsoft Entra ID) | External tenant (Microsoft Entra External ID) |
|---|---|---|
| Who | Employees, contractors, and partners invited as B2B guests | Customers and consumers (CIAM) |
| Sign-up | Admin-created, HR-driven provisioning, or B2B invitation | Self-service sign-up through **user flows** |
| Sign-in methods | Password plus MFA, passkeys, Windows Hello, certificate-based auth | Email and password, email one-time passcode, social identity providers, and more (check the current docs for the method list) |
| Branding | Company sign-in page | Fully branded, different for each app |
| Typical apps | Microsoft 365, internal tools, admin portals | Your product's web and mobile apps |
| Licensing | Per user (P1, P2, Governance) | Usage-based, by monthly active users (check current pricing) |

> **Why Entra External ID, and not our own login?** A login page looks like a small job. Behind it are password hashing, reset, MFA and lockout, and each mistake is a security hole. VaultPay's merchants handle money, so this isn't the place to practise. **I'd change when** the company already runs another provider, such as Okta, for everything. It speaks the same standards, so the API code stays nearly the same. [Duel in detail](#why-identity/h-entra-okta-or-our-own-login)

**Azure AD B2C** is the older CIAM product. Its **end of sale for new customers was 1 May 2025**. Microsoft supports it until **at least May 2030** with no new features. Existing B2C tenants keep working. New CIAM work goes to External ID.

You may have B2C custom policies (the XML "Identity Experience Framework"). If so, plan the migration as a real project, not a weekend job:

- map each user journey;
- decide how passwords move (often "just-in-time": each user moves at their next sign-in);
- check which custom-policy features exist in External ID.

> **Aha!** "External ID" is also the general name for **B2B collaboration** inside a workforce tenant. When someone says "use External ID", ask which they mean. Is it an *external tenant* for customers, or *B2B guests* in our workforce tenant? These are different products. A mistake affects very different things.

VaultPay's target design has three tenants:

```mermaid
flowchart TB
  subgraph WFT["Workforce tenant: vaultpay.com"]
    Staff["Staff and contractors"]
    Guests["B2B guests<br/>QSA, pen testers"]
    AdminApp["Admin React app<br/>single-tenant"]
  end
  subgraph EXT["External tenant: Microsoft Entra External ID"]
    SME["SME merchant users<br/>self-service sign-up"]
    SPA["Angular SPA and mobile apps"]
  end
  subgraph PUB["App publisher tenant"]
    MT["Merchant API<br/>multi-tenant registration"]
  end
  Ent["Enterprise merchants'<br/>own Entra tenants"] -->|"admin consent, then SSO"| MT
  SPA --> API["VaultPay merchant API"]
  MT --> API
  AdminApp --> Internal["Internal admin APIs"]
```

*Staff are in one tenant and customers in another. The multi-tenant registration is in a small publisher tenant. This keeps app ownership apart from the staff directory.*

The **app publisher tenant** is a design choice, not a requirement. Many software vendors (ISVs) register multi-tenant apps in their workforce tenant. VaultPay chose a separate tenant.

The reason: people who can edit a multi-tenant app's redirect URIs and credentials can affect *every customer tenant* that consented. Vivek wanted only five named engineers, using PIM. He did not want anyone with the Application Developer role in a directory of 380 people.

#### Worked example: a café owner signs up after the split

1. The owner opens the merchant portal and chooses "Create account". The page is VaultPay-branded and served by the external tenant's user flow.
2. They enter their email, receive a one-time passcode, set a password and register an authenticator.
3. The external tenant creates their user. VaultPay's onboarding API links that user to a new merchant record. It uses `tid` plus `oid` from the external tenant.
4. Nothing appears in the workforce tenant. No staff licence is consumed and no staff policy applies.

> **Boundary check:** an external tenant removes customers from your workforce directory. It does not remove the customer identity work. Fake sign-ups, account recovery, data deletion requests and moving 40,900 existing users are still your projects.

**Edge cases and exceptions:**

- **The same person on both sides.** A VaultPay employee who also runs a small shop is a staff user *and* a merchant user. That is correct: two identities and two sets of rights. Never link them by email.
- **A different issuer and host.** External tenant tokens come from a `ciamlogin.com` authority. An API that trusts only the workforce issuer rejects them. Give each authentication scheme its own authority.
- **B2C custom policies with no direct match.** Some Identity Experience Framework journeys do not map one-to-one. List them all before you promise a migration date.

> **Mini-challenge:** Meera asks about the 40,900 merchant users. "Guests see less. Can we just change them from members to guests in the workforce tenant?" What do you say?

<details><summary>Answer</summary>

It reduces one symptom and keeps the cause. Guests still live in the staff directory. They still appear in access reviews and licence counts.

Staff Conditional Access and its exclusions still catch them. The staff tenant's admins still have to manage them. Also, B2B collaboration is made for partners who work inside your tools, not for self-service customers. Move them to an external tenant.

</details>

> 🔗 **Deep dive:** should you build customer identity yourself, or buy it? That is an architecture decision. There is a scorecard in [Template 2: weighted build-vs-buy scorecard, customer identity](#ea-build-buy/h-template-2-weighted-build-vs-buy-scorecard-customer-identity) in the Enterprise Architecture track.

### App registrations vs enterprise apps

**In plain English:** an app has one main definition, kept by whoever built it. Every organisation that uses it has a local copy. The main definition says what the app *can* ask for. Each local copy records what that organisation *allowed*.

When you "register an app" in Entra, two objects are created:

- The **application object**: the global definition. It exists **once**, in the home tenant. Its `appId` (also called the client ID) is the same everywhere. It holds:
  - the redirect URIs;
  - the credentials (certificates, secrets, federated credentials);
  - the **app roles** it defines and the **scopes** it offers;
  - the API permissions it *requests*.
- The **service principal**: the local copy of that app in one tenant. It is created at once in the home tenant. In any other tenant, it is created when a user or admin there **consents**. The portal calls it an **enterprise application**. It holds what *that tenant* decided:
  - which permissions were granted;
  - which users and groups are **assigned** to which app roles;
  - whether "assignment required" is on;
  - which Conditional Access policies apply to it, and its sign-in logs.

```mermaid
erDiagram
  TENANT ||--o{ APPLICATION_OBJECT : "is home of"
  APPLICATION_OBJECT ||--o{ SERVICE_PRINCIPAL : "is instantiated as"
  TENANT ||--o{ SERVICE_PRINCIPAL : "contains"
  APPLICATION_OBJECT ||--o{ APP_ROLE : "defines"
  APPLICATION_OBJECT ||--o{ SCOPE : "exposes"
  SERVICE_PRINCIPAL ||--o{ APP_ROLE_ASSIGNMENT : "records"
  APP_ROLE ||--o{ APP_ROLE_ASSIGNMENT : "is granted by"
  USER_OR_GROUP ||--o{ APP_ROLE_ASSIGNMENT : "receives"
  SERVICE_PRINCIPAL ||--o{ PERMISSION_GRANT : "holds consent for"
  TENANT ||--o{ USER_OR_GROUP : "contains"
```

*One application object, many service principals. Definitions live on the application. Decisions about who may use it live on each tenant's service principal.*

An analogy: the application object is the **franchise manual** for a coffee chain. Each tenant that lets the chain open a shop gets a **local shop** (the service principal). The shop has its own staff rota (role assignments), opening hours (Conditional Access) and landlord's rules (consent).

Changing the manual changes every shop. Closing one shop does not affect the others.

Two practical results:

- **To block an app in your tenant, disable or delete its service principal.** Do not try to delete the application object, which you may not own.
- **App role assignments are per tenant.** Assigning Anjali the `Invoices.Approver` role in the workforce tenant gives her nothing in a customer's tenant, and vice versa.

#### Worked example: a garden-centre chain onboards, then pauses

The chain's Entra admin approves the merchant API through admin consent. Entra creates a service principal for `api://vaultpay-merchant-api` in the chain's tenant and records the grant there.

Six months later the chain pauses its contract. Its admin disables that service principal. Staff in the chain can no longer get tokens for VaultPay. Nothing changes for any other merchant. VaultPay also marks the tenant as suspended in its registry. These are two separate switches, one on each side.

> **Boundary check:** you control the application object. Each customer controls its own service principal. You cannot see or change a customer's assignments, consent or Conditional Access. If you delete the application object, service principals in other tenants stop working. But you cannot clean them up for the customer.

**Edge cases and exceptions:**

- **"Assignment required" is off by default.** When it is off, any user in the tenant can sign in. Users with no app role just get no `roles` claim. Turn it on for internal apps, so that access starts from a clear list.
- **Credentials belong on the application object.** Secrets and certificates added there work in every tenant. That is why the publisher tenant has five owners who must use PIM.
- **New permissions need new consent.** Adding a permission to the registration does not change grants already given. Customers must consent again. So plan permission changes like a release.

### Single-tenant vs multi-tenant, and why `tid` matters

**In plain English:** a multi-tenant app lets people from other organisations sign in with their own company accounts. Entra proves who they are *in their own organisation*. Only your records can say whether that organisation is your customer.

**The everyday analogy:** a members' club accepts any government photo ID at the door. A real passport proves the holder's name. It does not put them on the members' list. The `tid` registry check is the members' list.

The **sign-in audience** of an app registration decides which tenants can get tokens for it:

| Audience setting | Who can sign in | Authority to use |
|---|---|---|
| Single tenant | Only accounts in the home tenant (plus its B2B guests) | `https://login.microsoftonline.com/{home-tenant-id}` |
| Multi-tenant (any organisational directory) | Accounts from any Entra tenant, once that tenant consents | `https://login.microsoftonline.com/organizations` |
| Multi-tenant plus personal Microsoft accounts | As above, plus consumer Microsoft accounts | `https://login.microsoftonline.com/common` |

For a single-tenant API, checking the issuer is easy. The only valid issuer is `https://login.microsoftonline.com/{home-tenant-id}/v2.0`. A multi-tenant API has no single issuer. Every customer tenant has its own, built from the same pattern:

```text
https://login.microsoftonline.com/{tenantid}/v2.0
```

Microsoft.Identity.Web handles this by default with an **issuer validator**. It checks that the token's `iss` (issuer) matches the token's own `tid`. That stops a token from tenant A pretending to be from tenant B.

It **does not** check that tenant A is a VaultPay customer. Only you know that business fact. So the check belongs in your code (or your gateway), against your own tenant registry (your list of customer tenants).

```mermaid
sequenceDiagram
  participant U as User in tenant X
  participant E as Microsoft Entra ID
  participant API as VaultPay merchant API
  participant JW as Entra JWKS endpoint
  participant REG as Tenant registry
  U->>E: GET /organizations/oauth2/v2.0/authorize with client_id, scope api vaultpay-merchant-api invoices.read, PKCE
  E-->>U: 302 to redirect_uri with code
  U->>E: POST /organizations/oauth2/v2.0/token with code and code_verifier
  E-->>U: 200 access_token with iss tenant X, tid X, oid, scp invoices.read
  U->>API: GET /invoices with Authorization Bearer token
  API->>JW: GET /common/discovery/v2.0/keys, cached
  JW-->>API: signing keys
  API->>API: check signature, aud, exp, and iss consistent with tid
  API->>REG: is tenant X onboarded and active
  alt tenant X is a customer
    REG-->>API: yes, merchant M-1042
    API-->>U: 200 invoices for M-1042 only
  else unknown tenant
    REG-->>API: no
    API-->>U: 401 invalid_token, tenant not onboarded
  end
```

*The library proves the token is real. Only your tenant registry can prove the tenant is a customer.*

The second half of the Tuesday bug was the **user key** (how you identify a user). Rules for identifying a user from an Entra token:

- The **stable, unique user key is `tid` plus `oid`** (or `sub`, which is different for each application). Store both.
- `email`, `preferred_username`, `upn` and `name` are only **labels for display**. They can change. A tenant administrator can set them. In some setups they are not verified. Never authorise from them. Never use them to link an outside account to an existing VaultPay user.

> **Watch out!** Users from two tenants would have the same `oid` value only by an extremely unlikely accident. But they *can* have the same email address. The pair (`tid`, `oid`) is the identity. Anything else is a label.

#### Worked example: Tuesday's token, checked properly

| Check | The tester's token | Result |
|---|---|---|
| Signature against Entra's keys | Genuine | Pass |
| `aud` is the merchant API | Yes | Pass |
| `iss` consistent with `tid` | Yes, the tester's own tenant | Pass |
| `tid` in the tenant registry, status active | Unknown tenant | **Fail: 401** |
| User key | (`tid`, `oid`) of the tester; `email` ignored | Never reached |

Three checks pass and one fails. This is the normal shape of an attack on a multi-tenant API. Everything the library checks really is fine.

> **Boundary check:** the registry check proves the tenant is a customer. It does not prove that this user may see this invoice. Object-level authorisation still runs after the record is loaded. Also, a cached registry answer stays old for as long as the cache lives. So when you remove a customer, delete the cache entry at once. Do not wait.

**Edge cases and exceptions:**

- **Guests inside a customer's tenant.** A B2B guest of the garden-centre chain signs in to the chain's tenant. So the token's `tid` is the chain's. That is correct, because the customer's admin invited them. Your registry treats them as the chain's user.
- **Personal Microsoft accounts.** An app with the `common` audience also accepts consumer accounts. They all share one fixed tenant ID. Never register that tenant ID as a customer.
- **A customer moves to a new tenant.** After a merger, the merchant's users arrive with a new `tid` and new `oid` values. Treat it as onboarding again, plus a mapping task. Never "match them by email".

### Consent: user consent, admin consent and the consent phish

**In plain English:** consent is when someone says "yes, this app may act for me". An admin can say "yes, for everyone here". The approval is recorded in that tenant. It stays until someone removes it.

**The everyday analogy:** you give a valet (someone who parks cars) a valet key. It starts the car and opens the door, but not the boot or the glovebox. Consent is handing over a key. The scopes are the locks it opens. Admin consent is a building manager handing over a key to every flat at once. That is why it needs a manager.

Before an app can call an API for a user, someone must **consent** to the permissions it asks for. The consent is recorded on the service principal in that tenant.

- **Delegated permissions (scopes)** let an app act *as the signed-in user*, never with more access than the user has. Users can consent to low-risk ones themselves, if the tenant's policy allows it.
- **Application permissions (app roles for apps)** let an app act *as itself*, with no user. They **always need admin consent**.
- **Admin consent** grants permissions for the whole tenant. This is how a large merchant joins VaultPay. Their Entra administrator approves the merchant API once, and then their staff can sign in.

The admin consent flow for onboarding a new large merchant:

```mermaid
sequenceDiagram
  participant A as Merchant's Entra admin
  participant P as VaultPay onboarding page
  participant E as Microsoft Entra ID
  participant REG as Tenant registry
  A->>P: start onboarding, signed in to VaultPay with an onboarding code
  P->>REG: create pending record, onboarding code to merchant M-2210, state S
  P-->>A: 302 to Entra admin consent endpoint
  A->>E: GET /organizations/v2.0/adminconsent with client_id, scope api vaultpay-merchant-api .default, redirect_uri, state S
  E-->>A: consent screen listing the permissions
  A->>E: approve for the organisation
  E->>E: create service principal and permission grants in the merchant tenant
  E-->>A: 302 to redirect_uri with tenant T, admin_consent True, state S
  A->>P: GET /onboarding/callback with tenant T and state S
  P->>REG: match state S, bind tenant T to merchant M-2210, status active
  P-->>A: onboarding complete
```

*The registry binding is the important step. A tenant becomes a customer only when a consent comes back with a state value that VaultPay gave to a known merchant.*

The consent model has a well-known abuse: **illicit consent grants** (also called consent phishing).

An attacker registers a multi-tenant app called "VaultPay Invoice Viewer" with a believable logo. They send a link. A user clicks "Accept". This gives the app `Mail.Read` and `Files.Read.All` for that user. No password is stolen. MFA does not help, because the user really did sign in and really did consent.

The defences are all in the workforce tenant:

- allow user consent only for **verified publishers** and **low-risk permissions** that you have classified, or turn user consent off;
- turn on the **admin consent workflow** so users can request an app and an admin reviews it;
- review existing grants regularly (there are scripts and Defender for Cloud Apps policies for this; check the current tools);
- for VaultPay's own multi-tenant app, become a **verified publisher**, so that customers' users see the blue badge and their policies can allow it.

#### Worked example: the consent phish, before and after

An email reaches a VaultPay finance analyst: "Your invoice viewer needs reauthorising." The link opens a real Microsoft consent screen for "VaultPay Invoice Viewer". It is an attacker's multi-tenant app asking for `Mail.Read` and `Files.Read.All`.

- **Month 1:** user consent is open. The analyst clicks Accept. The attacker's app now reads their mailbox with a refresh token (a token that gets new tokens). MFA never played any part.
- **After the fix:** user consent is limited to verified publishers and low-risk permissions. The screen says "Need admin approval" and offers a request form. The request reaches Vivek's team. They see an unverified publisher asking for mail access, and they refuse it.

> **Boundary check:** limiting consent stops *new* grants. It does nothing about grants already given. It also does not stop an admin from approving something harmful. Review existing grants. Treat the admin consent queue as a security control with a named owner.

**Edge cases and exceptions:**

- **`.default` asks for everything.** A request for the `.default` scope asks for every permission set on the registration. That is fine for admin consent onboarding. For users who sign in themselves, ask for named scopes, so the consent screen is honest.
- **Removing consent does not cancel tokens already issued.** Removing a grant stops new tokens. But an access token already issued works until it expires. If the app is hostile, end the user's sessions too.

### Scopes, app roles and groups: three different questions

**In plain English:** a token can carry three kinds of text that look like permissions. One limits the app the user is using. One says what the user is in your application. One just lists directory groups. If you mix them up, "the app may read invoices" becomes "this user may read every invoice".

**The everyday analogy:** a hotel. The valet key limits what the *valet* may do with your car (scope). Your room key says what *you* may open (app role). Your loyalty level is a fact about you that the hotel may or may not use (group). A valet with a key is not a guest. A gold-level member does not get every room.

Most Entra designs go wrong here. All three end up as strings in the token, and all three can drive an `[Authorize]` attribute.

| | Scope (`scp`) | App role (`roles`) | Group (`groups`) |
|---|---|---|---|
| Question it answers | What may **this client app** do for this user? | What is **this user or app** allowed to be in this API? | Which directory groups is the user in? |
| Defined by | The API's app registration ("Expose an API") | The API's app registration ("App roles") | The directory, for many purposes |
| Granted by | Consent (user or admin) | Assignment on the service principal (to users, groups or apps) | Group membership |
| Example | `invoices.read` | `Invoices.Approver` | `sg-finance-ops-uk` |
| Appears for app-only tokens? | No | Yes, as application permissions | Not usefully |
| Good for | Limiting what a client (SPA, mobile app) can ask for | Coarse business roles in one application | Feeding role assignments, not checks in code |

The rules VaultPay chose:

1. **Every API checks at the start for a scope (delegated tokens) or an app role (app-only tokens).** A token with neither should not get past the authentication middleware. This stops someone reusing here a token made for a different client and API.
2. **Business roles are app roles, assigned to groups.** The code checks `roles` contains `Invoices.Approver`. Vivek assigns the role to the `sg-finance-approvers-uk` group on the service principal. The code never sees group IDs.
3. **Roles are broad.** "Approver" yes. "Approver for UK invoices under £5,000" no. The *conditions* belong in ABAC policy. The *object relationships* belong in ReBAC (later in this chapter).
4. **Groups in tokens are a last choice.** If you use them, include only groups assigned to the application.

```mermaid
flowchart TD
  Q1{"Is a user present<br/>in the call?"} -->|"no, app-only"| R1["Check roles claim<br/>application permission"]
  Q1 -->|"yes, delegated"| Q2{"Does the scp claim<br/>include the needed scope?"}
  Q2 -->|"no"| D1["403, client not allowed"]
  Q2 -->|"yes"| Q3{"Does the roles claim<br/>include the business role?"}
  Q3 -->|"no"| D2["403, user not allowed"]
  Q3 -->|"yes"| Q4{"Do ABAC conditions hold?<br/>merchant, amount, region"}
  Q4 -->|"no"| D3["403 or 404"]
  Q4 -->|"yes"| Q5{"Does ReBAC say the user<br/>relates to this invoice?"}
  Q5 -->|"no"| D4["404 to avoid leaking existence"]
  Q5 -->|"yes"| OK["Allow"]
  R1 --> Q4
```

*Each layer answers a smaller question. The scope limits the client. The role limits the user. ABAC limits the conditions. ReBAC limits the object.*

> **Aha!** A scope is about the *app*, not the user. Say the VaultPay mobile app is granted `invoices.read`, and a junior bookkeeper signs in. The token carries `scp: invoices.read` because the *app* may read invoices for users. Your API must still decide whether *this user* may read *this invoice*. Treating `scp` as user authorisation is the most common Entra mistake found in code review.

#### Worked example: three tokens arrive at the merchant API

| Caller | `scp` | `roles` | What the API decides |
|---|---|---|---|
| A bookkeeper in the mobile app | `invoices.read` | `Merchant.Viewer` | Read: allowed at the door, then the object check runs |
| The same bookkeeper trying to approve | `invoices.read` | `Merchant.Viewer` | Approve: 403, no `invoices.write` scope and no approver role |
| The nightly reconciliation job | none | `Invoices.Reconcile.All` | Reconcile endpoint only; user endpoints reject it |

> **Boundary check:** app roles are broad on purpose. They cannot say "only invoices under the user's limit" or "only this merchant's ledger". That is ABAC and ReBAC. Roles also change only when someone reassigns them. So they are poor for short access, such as a four-hour support case.

**Edge cases and exceptions:**

- **Nested groups do not pass on app roles.** A role given to a group covers only its direct members. Members of a group *inside* that group get nothing. Make the groups you assign flat, or use dynamic groups.
- **No assignment, no claim.** A user with no role assignment gets a token with no `roles` claim at all. So a missing `roles` claim is normal. It must mean "no role", never an error to ignore.
- **Role values are part of the API contract.** If you rename `Invoices.Approver`, every approver is locked out where code still checks the old string. There is no warning. Add the new value, move to it, then remove the old one.

> **Mini-challenge:** A developer writes `[Authorize(Roles = "invoices.read")]` on an endpoint. In testing it always returns 403, even for viewers. What is wrong, and what did they mean?

<details><summary>Answer</summary>

`invoices.read` is a scope. It is carried in `scp`, not in `roles`, so the role check never matches. They meant two separate checks:

- the scope `invoices.read` (the client may read invoices);
- a role such as `Merchant.Viewer` (this user may).

The `Invoices.Read` policy in the implementation section does exactly that.

</details>

### Group overage and token bloat

**In plain English:** a token can carry only so many group IDs. Past the limit it carries none. It carries only a note saying "ask Microsoft Graph". Code that does not read the note gets the wrong answer.

**The everyday analogy:** you check in a suitcase that is over the weight limit. The airline does not quietly remove some of your clothes. It gives you a ticket saying "collect the rest at the desk". An overage token (too many groups) is that ticket. Code that never goes to the desk travels with an empty case.

If you set an app to send group claims, Entra puts the user's group object IDs in the token. Tokens travel in HTTP headers, and headers have size limits, so Entra sets a maximum.

For JWTs the documented limit is **200 groups**. For SAML it is 150 (check the current docs, the numbers have been stable for years).

Past the limit, the token does not contain a shortened list. It contains **no groups**. It has an **overage indicator** instead: a `_claim_names` and `_claim_sources` pair pointing at Microsoft Graph.

```mermaid
sequenceDiagram
  participant C as Admin React app
  participant API as Admin API
  participant G as Microsoft Graph
  C->>API: GET /support/cases with Bearer token, no groups claim, _claim_names groups
  API->>API: detect overage, groups claim missing but _claim_names present
  API->>G: POST /v1.0/me/getMemberObjects with securityEnabledOnly true, using an OBO token
  G-->>API: 200 list of 260 group ids
  API->>API: intersect with the groups the app cares about
  API-->>C: 200 cases, or 403
  Note over API: the bug was skipping this branch, so overage users silently had no groups
```

*Overage is not an error. It is a token with a different shape. Code that reads only the `groups` claim may allow too much or too little, depending on luck.*

The better fixes, in order:

1. **Do not use groups in tokens.** Use app roles assigned to groups. The `roles` claim holds only roles *for this application*, so it rarely overflows.
2. If you must use them, set the group claim option to **"groups assigned to the application"**, so only the useful groups are sent.
3. If it can still overflow, handle overage yourself. Call Graph (with caching), and **fail closed** (refuse when unsure).

Very large tokens have a cost even below the limit. A 12 KB token goes on every API call, through every gateway and log line. It adds delay and storage. Sometimes it hits a proxy's header size limit and gives a confusing 431 or 400 error.

Wednesday's support engineer again: they are in 260 groups. So their token arrives with no `groups` claim and an overage pointer. For three months the admin app read "no groups" as "no permissions". By luck, this failed closed.

The code might have given something to users *without* a group (a "default" level, say). Then the same bug would have failed open.

After the move to app roles, the same engineer's token carries two roles. It is a fraction of the size.

> **Boundary check:** handling overage with a Graph call adds delay, a dependency and a permission your API must hold. It fixes the wrong answers, not the design. App roles are the real fix.

**Edge cases and exceptions:**

- **SAML apps overflow sooner.** The limit for SAML tokens is lower than for JWTs. So a user can work in one app and lose groups in another.
- **Overage appears suddenly.** A company reorganisation may add everyone to ten new groups. Hundreds of users can pass the limit on one Monday. Raise an alert on tokens that carry the overage indicator.

### Conditional Access: the sign-in policy engine

**Conditional Access (CA)** is Entra's rule engine for issuing tokens. Every time Entra is about to issue a token, it checks the policies that apply. It then gives one of three answers:

- **block**;
- **grant** (maybe after extra requirements are met);
- **grant with session controls**.

Think of an airport security lane. It looks at the passenger, ticket, bag and threat level before it chooses which checks to run.

**In plain English:** Conditional Access is a set of if-then rules. Entra runs them every time it is about to give out a token. The rule looks at the person, app, device, place and risk level. Then it blocks, allows, or allows only after an extra check.

A policy has three parts:

- **Assignments (the "if")**: which users or workload identities, which target resources (apps), and which **conditions**. Conditions include user risk, sign-in risk, device platform, location, client app type, and filters on devices or apps.
- **Grant controls (the "then")**: block, or require one or more of these. MFA, an **authentication strength**, or a compliant or hybrid-joined device. An approved client app, a password change, or terms of use.
- **Session controls**: sign-in frequency, persistent browser session, app-enforced restrictions, and token protection where supported (check the current docs for which clients support token protection).

```mermaid
sequenceDiagram
  participant B as Browser on a staff laptop
  participant E as Microsoft Entra ID
  participant CA as Conditional Access engine
  participant AD as Admin React app
  B->>E: GET /{workforce-tenant}/oauth2/v2.0/authorize with client_id admin-app, scope admin-api, PKCE
  E->>B: sign-in page, user enters username
  B->>E: password or passkey assertion
  E->>CA: evaluate policies for user, app admin-api, device, IP, risk
  CA-->>E: require phishing-resistant strength and compliant device
  alt user signed in with password only
    E-->>B: step-up page, use a passkey or Windows Hello
    B->>E: WebAuthn assertion from a passkey
  end
  E->>E: check device compliance from Intune
  E-->>B: 302 to redirect_uri with code
  B->>AD: callback with code, app exchanges code for tokens
  Note over E,CA: every rule is evaluated at issuance, the access token itself carries the result
```

*Conditional Access runs when tokens are issued, not on every API call. The access token is a sealed envelope of the decisions made at that moment.*

That last point is the important limit. Say a one-hour access token is issued. Ten minutes later the user's device falls out of compliance (stops meeting your rules). A normal resource API has no idea. **CAE** makes that gap smaller, for resources that support it.

#### Worked example: three sign-ins to the admin app on one morning

| Who and where | What CA evaluates | Outcome |
|---|---|---|
| Anjali, compliant laptop, passkey | Phishing-resistant strength met, device compliant | Token issued, no prompt |
| A contractor, personal laptop | Device not compliant | Blocked. Told to use Windows 365 |
| An attacker with a phished password, unfamiliar country | High sign-in risk, no passkey | Blocked before MFA is even offered |

> **Boundary check:** Conditional Access decides when the token is issued. It does not inspect each API call. It cannot see what the user does with a valid token. Policies for workload identities need separate licences. A wrong policy gives no warning. Only the sign-in logs and report-only mode show what it really does.

VaultPay's basic staff CA rules (the full table is in the templates section):

1. Block legacy authentication for everyone.
2. Require **phishing-resistant MFA** for all admin roles and all access to production management planes.
3. Require MFA for all staff, everywhere.
4. Require a **compliant device** for the admin React app and internal APIs.
5. Block sign-in at high sign-in risk. Require a secure password change at high user risk (needs ID Protection licensing).
6. Separate, narrow policies for **workload identities** (service principals). For example, allow them only from known IP ranges (needs Workload Identities Premium; check the current licensing).
7. Two **break-glass accounts**, left out of every policy. They use FIDO2 keys kept in a safe. Any sign-in raises an alert.

**Edge cases and exceptions:**

- **Break-glass accounts must be left out of every policy.** A new policy for "all users" includes them unless you exclude them. Use one exclusion group in every policy. Raise an alert when a policy does not use it.
- **Policies add together. One does not override another.** When several policies apply, all their grant controls must be met, and any block wins. A narrow "allow" policy cannot cancel a broad block.
- **Report-only can still affect users.** On some platforms, a report-only device compliance policy can ask for a certificate. Warn the pilot group first.

> **Watch out!** Exclusions are where CA policies stop working. The Month 1 "6,000 merchants" exclusion group also held two contractors. So the legacy-auth block did not apply to them. Every exclusion should be a named group with an owner, an end date and an access review. The real fix here was to move customers out of the tenant.

### MFA, authentication strengths and phishing-resistant methods

"MFA" is not one thing. An SMS code and a FIDO2 passkey are both "second factors". Only one of them survives a believable fake sign-in page.

An attacker may run an **adversary-in-the-middle (AiTM)** proxy (a fake page that sits in the middle). It passes the user's password *and* their SMS or app code to the real Entra sign-in page at once. Then it steals the session cookie. The user did MFA. The attacker still got in.

**Phishing-resistant** methods stop this, because the cryptographic proof is **tied to the origin** (the real domain). A passkey made for `login.microsoftonline.com` will not sign anything for `login-microsoftonline.example`. Entra treats these methods as phishing-resistant:

- **Passkeys (FIDO2)**: hardware security keys, and device-bound passkeys in Microsoft Authenticator (check the current docs for synced-passkey support and policy options);
- **Windows Hello for Business**;
- **Certificate-based authentication** configured as multi-factor (smart cards, derived credentials).

**The everyday analogy:** an SMS code is a password you whisper to the person at the door. If the door is fake, they whisper it to the real door a second later. A passkey is a key cut for one lock only. It does not even turn in the fake lock.

**Authentication strengths** let a CA policy require a *type* of method, not just "any MFA". Entra has built-in strengths for MFA, passwordless MFA and phishing-resistant MFA. You can also define your own.

```mermaid
quadrantChart
  title Sign-in methods, phishing resistance vs user friction
  x-axis Low friction --> High friction
  y-axis Phishable --> Phishing-resistant
  quadrant-1 Strong but costly
  quadrant-2 The target
  quadrant-3 Weakest
  quadrant-4 Annoying and weak
  Password only: [0.1, 0.05]
  SMS code: [0.45, 0.15]
  Authenticator push with number match: [0.3, 0.35]
  Device-bound passkey in Authenticator: [0.25, 0.85]
  Windows Hello for Business: [0.15, 0.9]
  FIDO2 security key: [0.45, 0.92]
  Smart card CBA: [0.75, 0.88]
```

*You want staff in the top-left area: methods that are easy and phishing-resistant. SMS is in the worst place. It is slower than push and hardly harder to phish.*

VaultPay cannot force a café owner to buy a hardware key. So for **merchants** in the external tenant:

- the minimum is email one-time passcodes, or passwords plus MFA;
- passkeys are offered and encouraged;
- sensitive actions get an extra check based on risk (adding a payout bank account always asks for MFA again).

Check the current External ID docs for the MFA and passkey options that external tenants support. The list has been growing.

#### Worked example: one phishing email, two outcomes

Rekha gets a believable email: "your evidence portal session expired". It links to a proxy that copies the Entra sign-in page.

- **With SMS MFA:** she types her password, and the proxy passes it on. She types the SMS code, and the proxy passes that on too. It keeps the session cookie. The attacker is signed in as Rekha.
- **With a passkey:** she types her username. Her browser asks the authenticator for a passkey for the proxy's domain. There is none. So nothing is signed and the proxy has nothing to pass on. The page just fails.

> **Boundary check:** phishing-resistant sign-in protects the sign-in, not what happens later. Malware on the device can steal a session cookie or token. That is still a stolen session. Also, the strongest method is only as strong as the weakest way to *register* or *recover* one.

**Edge cases and exceptions:**

- **Registration is the weak point.** Say anyone can add a new passkey after signing in with only a password and SMS. Then an attacker phishes that weaker sign-in and registers their own key. To register, require a strong method, or a Temporary Access Pass from the service desk.
- **Keys lost at 08:00 on a day of fieldwork.** Plan recovery: a second registered key, a checked service desk process and a short Temporary Access Pass. Never "turn MFA off for today".

> **Mini-challenge:** A support engineer says, "We already have MFA with number matching on push, so we are phishing-resistant." Are they right?

<details><summary>Answer</summary>

No. Number matching stops MFA fatigue (approving pushes without looking). But an adversary-in-the-middle proxy can show the user the number from the real sign-in.

The user approves it, thinking it is a normal sign-in. It is better than plain push, but Entra does not count it as phishing-resistant. Passkeys, Windows Hello for Business and certificate-based authentication are tied to the real origin.

</details>

> 🔗 **Deep dive:** where passwords are still used, VaultPay follows the rules in NIST SP 800-63B rev 4. The rules are 15 characters minimum when used alone and 8 as part of MFA. There are no composition rules and no forced changes. The details are in [Chapter 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api), with how to store passwords you must hold.

### Continuous Access Evaluation

**The everyday analogy:** a theme park day ticket is valid until closing. Without CAE, a cancelled ticket still works on every ride until the day ends. With CAE, some rides check the park's cancellation list and turn you away within minutes. Rides that do not check still let you on.

Access tokens are bearer tokens (whoever holds one can use it) with a lifetime. Cancelling them early is hard, because the resource does not call back to Entra. **Continuous Access Evaluation (CAE)** is Microsoft's answer.

The resource subscribes to **critical events** from Entra and checks policy again on its side. So it can reject a token that has not expired yet.

What CAE does, according to the current Microsoft Learn page:

- **Critical events** that cancel access almost at once: the user is disabled or deleted, their password is changed or reset, or MFA is enabled for the user. Also when an admin revokes their refresh tokens, and ID Protection detects high user risk.
- **Resource providers** that implement it: Exchange Online, SharePoint Online and Teams, plus Microsoft Graph for Conditional Access sync.
- **Location policy checks**: resources that support CAE can check IP-based named locations again. IP enforcement is instant. Event delivery can take **up to 15 minutes**. Only **IP-based** named locations are supported. If a tenant's location policies have more than **5,000 IP ranges**, CAE falls back to a 1-hour token.
- **Longer tokens**: because the resource can cancel them, CAE-aware sessions can get access tokens valid for **up to 28 hours**.
- **Limits**: **Strict Location Enforcement** is still public preview, and **guest users aren't supported**.

When a CAE resource rejects a token, it returns a **claims challenge** (a request for a better token). The client must go back to Entra for a new token that meets it:

```mermaid
sequenceDiagram
  participant C as CAE-capable client
  participant R as Microsoft Graph
  participant E as Microsoft Entra ID
  C->>R: GET /v1.0/me/messages with Bearer token, 20 hours old, still valid
  Note over R,E: earlier, an admin disabled the account, Entra sent a critical event
  R-->>C: 401 with WWW-Authenticate Bearer error insufficient_claims, claims base64 challenge
  C->>E: POST /oauth2/v2.0/token with refresh_token and the claims challenge
  E->>E: re-evaluate, user is disabled
  E-->>C: 400 invalid_grant, user account is disabled
  C-->>C: sign the user out
```

*A claims challenge is a 401 that carries instructions. Clients must say they can handle it (the `cp1` client capability). Otherwise the resource will not issue long-lived CAE tokens to them.*

**Can VaultPay's own APIs use CAE?** Partly. An API you build can choose to receive CAE-enabled tokens. It can send claims challenges for its own reasons, for example to require an extra sign-in step for a payout.

Microsoft documents this for custom APIs with Microsoft.Identity.Web. But your API does not receive Entra's critical events the way Exchange does. Check the current docs before you design around it.

For VaultPay's own APIs, the practical controls are:

- short access token lifetimes for high-risk actions;
- **authentication context** step-up (an extra sign-in check for one action);
- a server-side session store that the BFF (backend for frontend) can end (see [Chapter 2](#sec-oauth-flows)).

```mermaid
stateDiagram-v2
  [*] --> Issued: sign-in passes Conditional Access
  Issued --> InUse: client calls resource
  InUse --> InUse: resource accepts, no critical event
  InUse --> Challenged: critical event or IP outside policy
  Challenged --> Reissued: client presents claims challenge, user satisfies policy
  Challenged --> Revoked: user disabled or policy blocks
  Reissued --> InUse
  InUse --> Expired: lifetime ends, up to 28 hours with CAE
  Expired --> Reissued: refresh token still valid
  Expired --> Revoked: refresh token revoked
  Revoked --> [*]
```

*With CAE, a token's life can end in three ways: normal expiry, a claims challenge the user meets, or revocation. Without CAE, only expiry exists.*

#### Worked example: a leaver at 17:00

A contractor's work ends. Their account is disabled at 17:00 (illustrative times).

| Resource | Without CAE | With CAE |
|---|---|---|
| Microsoft Graph and Teams | Access token works until it expires, up to about an hour | Rejected after the critical event arrives (Microsoft documents up to 15 minutes) |
| VaultPay's admin API | Works until token expiry | Still works until expiry: VaultPay's API does not receive Entra's critical events |
| Any refresh after 17:00 | Fails: the account is disabled | Fails |

That middle row is why VaultPay keeps high-risk admin tokens short. It also holds sessions in a BFF that it can end.

> **Boundary check:** CAE makes the revocation gap shorter only on resources that support it. It works only for the listed critical events, and not for guests. It also gives *longer* tokens to CAE-capable clients. A resource may receive such a token but not enforce CAE. It then gets the long lifetime without the revocation.

**Edge cases and exceptions:**

- **Split-tunnel VPNs and different outgoing IPs.** Entra and the resource may see one user at different IP addresses. Then location rules can reject a real user. Check the current docs on IP address variation before you enforce location policies with CAE.
- **Clients must say they can cope.** Only clients that declare the `cp1` capability get CAE tokens and handle claims challenges. Older clients get normal short tokens.

> **Mini-challenge:** Sanjay wants staff access to Microsoft 365 cut "within minutes" when a laptop is reported stolen. CAE is on. Which action should the runbook start: disabling the device in Intune, or revoking the user's sessions?

<details><summary>Answer</summary>

Revoke the sessions. Revoking the user's refresh tokens (sessions) is one of CAE's listed critical events. So CAE-capable resources such as Exchange Online, SharePoint Online and Teams act on it almost at once.

A device compliance change is not in the list, so it takes effect when tokens are next issued. Do both, but revoke sessions first. Remember that the user then has to sign in again on their other devices.

</details>

### Moving apps and customers to a new identity provider

An **identity provider** is the system that signs people in and tells apps who they are. VaultPay might move one from an old server, or from an older customer sign-in service, into Entra. The sign-in screen is the easy part. The hard part is everything the apps quietly expect.

**Keep the same user identifier.** An app often saves each account under the identifier it first received. In SAML this is the **NameID**; in OpenID Connect the standard one is the `sub` claim, though many Entra apps use the object ID. If the new provider sends another value, the app sees a stranger and makes an empty second account. Before the switch, list what each app receives today. Configure the new provider to send exactly that value, and compare real test sign-ins side by side. Entra creates its own `sub` and object ID, so apps keyed on old ones must link accounts first. Watch for defaults and for apps that ask for a particular identifier format.

**Treat claim rules as code.** A **claim** is one fact about the user inside the token. Old federation servers let admins write rules that build claims from many sources. Those rules often hide access decisions that nobody wrote down. Export them, sort apps into "simple", "needs a change" and "no longer used", and test the middle group one by one. A rule the new system can't express must move into the app, a directory attribute or a custom extension.

**Plan how passwords travel.** Customers should not all have to reset passwords on one day. One common pattern is **just-in-time migration**: at a customer's first sign-in on the new system, the password is checked against the old one and then saved in the new one. People who never return need a reset path before the old system closes. Check the current limits and supported features early, because custom sign-in logic rarely moves one-to-one.

**How you see it works:** duplicate accounts stay at zero in a pilot group, and sign-in failures match the level before the move. The share of users not yet moved falls every week. Keep a way to switch one app back.

### Finding the access that no policy or review covers

Access often goes wrong not because a rule is bad, but because no rule applies at all. Three places are worth checking.

**Conditional Access gaps.** Conditional Access lets a sign-in through when no policy matches it. With many narrow policies and many exclusions, holes appear between them. Look in the sign-in logs for results where no policy applied, and group them by user and app. Use the What If tool to test risky cases. Then put a small set of broad baseline policies under everything, for all users and all apps. Keep exclusions to a few emergency accounts, and alert when those are used.

**Guest accounts that never end.** A **guest** is a person from another company invited into your tenant. The invitation has no end date of its own. Give every guest a **sponsor**, an internal person who answers for them. Add an expiry date, and run **access reviews** where the sponsor confirms the need. Grant access through groups or access packages, not by sharing one file at a time, so the review can see it. Remember that tokens already issued to a guest may keep working until they expire.

**Scope changes in provisioning.** **Provisioning** copies users from your directory into another app. A **scoping filter** decides who is copied. When you edit the filter, users who fall out of scope can be disabled in bulk. An empty attribute or a difference in capital letters is enough. Test the new filter on single users first, and compare the expected count with today's. Set the **accidental deletion threshold**, which pauses a run that would disable or delete too many accounts.

**How you see it works:** the number of sign-ins with no policy falls towards zero. No guest is without a sponsor and an end date. A deliberately large test change stops at the threshold instead of running.

### Central rules, local decisions and permission freshness

An access check has two jobs that are easy to mix up: **managing** the rules and **applying** them. The part that applies an answer is the **policy enforcement point**. The part that works out the answer is the **policy decision point**.

**Manage centrally, decide close to the caller.** Suppose each VaultPay service asked one central server before every internal call. That server adds delay at every step, and when it is slow or down, everything is. Instead, keep the rules in one reviewed repository and publish them to each service. A library or a small helper beside the service then decides locally. Only checks that need fresh, shared data go to a central service. Plan what happens when an update fails: keep the last good rules, alert on their age, and refuse the most sensitive actions if they get too old.

**Don't let a permission answer be older than the data.** Caching answers is fast, but it creates a trap. A user is removed from a merchant's ledger, then a new report is added to it. A stale cache still says "allowed", and the removed person reads the new report. Some relationship-based engines solve this with a **consistency token**, a marker for "the permission data as of this moment". Save the token with the content when the content or its access changes. Send it with later checks, so the engine only uses answers at least that new. Older content can still use the cache.

The diagram shows where the token travels.

```mermaid
flowchart LR
  W["Reports service"] -->|"write permissions"| P["Permission engine"]
  P -->|"consistency token"| W
  W -->|"save report and token"| D["Reports database"]
  R["Read request"] -->|"check with saved token"| P
```

**How you see it works:** test it on purpose. Remove a test user, add a document at once, and confirm that the user is refused. Also stop the policy publisher and confirm the services still decide, then raise an alert.

### Authorisation models: RBAC, ABAC and ReBAC

Authentication and Conditional Access got the right person, on a healthy device, to the API with a valid token. Now the API must decide whether **this user** may do **this action** on **this invoice**. There are three families of model. The clearest way to compare them is to answer one question three ways.

**In plain English:** RBAC asks "what job do you have?". ABAC asks "do the facts about you, the object and the moment meet the rule?". ReBAC asks "how are you connected to this object?".

**The everyday analogy:** a gym.

- "Members may use the pool" is RBAC.
- "Off-peak members may use it only before 16:00" is ABAC.
- "A member's guest may use it while the member is signed in" is ReBAC. The access exists only because of a relationship.

**The question:** can user U see invoice INV-88231?

**The facts:** INV-88231 belongs to merchant M-1042 (a café chain). It is in ledger L-UK-2026, has an amount of £4,200, and is in region UK. U might be a café employee, an approver, a VaultPay support agent, or a member of an accounting firm with an engagement.

#### RBAC: who you are

**Role-based access control** gives permissions to roles, and roles to people. "Merchant Viewer can read invoices." It is simple to explain and audit, and it maps directly to Entra app roles.

Pure RBAC answers "can U read invoices?", not "can U read *this* invoice?". To narrow it, you add a **scope** to the role, exactly as Azure RBAC does (role + principal + scope = assignment).

The trap is putting the scope into the role name. That is how VaultPay got 212 roles: `Invoices.Read.Merchant1042`, `Invoices.Read.UK`, `Invoices.Approve.Under5k`. This is **role explosion**. Every new dimension multiplies the number of roles.

#### ABAC: who you are, what it is, and the circumstances

**Attribute-based access control** checks a **policy** (a rule) against facts about the user, the object, the action and the situation:

```text
allow read on invoice
  if subject.merchantId == resource.merchantId
  and subject.roles contains "Merchant.Viewer"
  and resource.region in subject.allowedRegions

allow approve on invoice
  if subject.merchantId == resource.merchantId
  and subject.roles contains "Invoices.Approver"
  and resource.amount <= subject.approvalLimit
  and resource.createdBy != subject.id
```

One policy replaces dozens of roles. The approver's limit and region become attributes, not role names. ABAC is very good for:

- **conditions** (amount limits, regions, time windows, separation of duties);
- **tenant isolation** (the `merchantId` match is the BOLA fix written as a policy).

ABAC has two weak points. First, "who can see INV-88231?" is hard to answer without running the policy for every user. Second, **relationships that chain** are awkward. For example: user is in a firm, firm has an engagement, engagement covers a ledger, ledger holds the invoice. You end up doing many complex attribute lookups.

**Azure ABAC** is Microsoft's form of conditions for Azure RBAC itself. You add a **condition** to a role assignment. For example: "Storage Blob Data Reader, but only on blobs whose `merchant` index tag equals the principal's `merchantId` custom security attribute".

It works for only some data actions, mainly Azure Storage blobs and queues (check the current docs for the supported services and attributes). VaultPay uses it for receipt images in Blob Storage. It is a second line of defence behind the application's own checks.

#### ReBAC: how you're related to it

**Relationship-based access control** stores **relationships between objects** as tuples (small fixed records). It answers access questions by following the links in the graph.

Google's **Zanzibar** paper (2019) made this model popular. It stores tuples like `invoice:INV-88231#ledger@ledger:L-UK-2026`. It defines permissions as rewrite rules. Example: "a viewer of an invoice is anyone who is a viewer of its ledger, or a member of its merchant with the viewer role".

Open-source systems of this kind include **OpenFGA** (a CNCF project), SpiceDB and others. Check each project's current status and features before choosing.

```mermaid
erDiagram
  USER ||--o{ MERCHANT_MEMBERSHIP : "has"
  MERCHANT ||--o{ MERCHANT_MEMBERSHIP : "has"
  MERCHANT ||--o{ LEDGER : "owns"
  LEDGER ||--o{ INVOICE : "contains"
  ACCOUNTING_FIRM ||--o{ FIRM_MEMBERSHIP : "employs"
  USER ||--o{ FIRM_MEMBERSHIP : "has"
  ACCOUNTING_FIRM ||--o{ ENGAGEMENT : "holds"
  MERCHANT ||--o{ ENGAGEMENT : "grants"
  ENGAGEMENT }o--o{ LEDGER : "covers"
  USER ||--o{ INVOICE_SHARE : "receives"
  INVOICE ||--o{ INVOICE_SHARE : "is shared by"
```

*The accountant feature is a graph. ReBAC stores it as tuples. It answers "is there a path from this user to this invoice through allowed relations?"*

In ReBAC, the answer to "can U see INV-88231?" is yes if any of these paths exist:

- U is a `member` of merchant M-1042 with the `viewer` relation, and M-1042 `owns` the ledger that `contains` the invoice;
- U is a `member` of firm F-77, F-77 holds an **active** engagement E-501 granted by M-1042, and E-501 `covers` ledger L-UK-2026;
- U was **directly shared** the invoice.

The benefit: "who can see this invoice?" (and the reverse, "what can this user see?") becomes a graph query. You do not have to try every policy by force. This matters for audits and for lists in the UI. The costs are:

- a new service that holds state;
- the need to keep tuples in step with your source of truth;
- consistency questions. Zanzibar calls this the "new enemy" problem. A removed share must not be ignored because an out-of-date replica answered.

```mermaid
flowchart LR
  subgraph RB["RBAC"]
    R1["User has role<br/>Merchant.Viewer"] --> R2["Allowed to read<br/>all invoices in scope"]
  end
  subgraph AB["ABAC"]
    A1["subject.merchantId equals<br/>resource.merchantId"] --> A3["Allowed to read<br/>this invoice"]
    A2["amount within limit<br/>region allowed"] --> A3
  end
  subgraph RE["ReBAC"]
    B1["user member of firm F-77"] --> B2["F-77 engagement E-501<br/>active, granted by M-1042"]
    B2 --> B3["E-501 covers ledger<br/>L-UK-2026"]
    B3 --> B4["Ledger contains<br/>INV-88231"]
  end
```

*One question, three kinds of answer: a label, a yes/no rule, a path.*

| | RBAC | ABAC | ReBAC |
|---|---|---|---|
| Unit of decision | Role membership | Policy over attributes | Path in a relationship graph |
| Best at | Coarse capabilities, admin functions | Conditions, limits, tenant isolation | Sharing, hierarchies, delegation, "who can see X" |
| Audit question it answers easily | "Who has role R?" | "What does the policy say?" | "Who can see object X, and why?" |
| Failure mode | Role explosion | Policy sprawl, attribute freshness | Tuple drift, consistency, an extra service |
| Entra fit | App roles, Azure RBAC | Azure ABAC conditions on Storage; your own policy code | Not built in; an external service or your own tables |

VaultPay uses all three, in layers:

- **app roles** for abilities (`Invoices.Viewer`, `Invoices.Approver`, `Support.Agent`);
- **ABAC** in code for tenant isolation and limits;
- **ReBAC** only for the sharing features (accountant engagements and direct shares), where the subject really is relationships.

> **Mini-challenge:** a VaultPay support agent needs to see a merchant's invoice to solve a ticket. Which model should grant that, and what extra control do you add?
>
> <details><summary>Answer</summary>
>
> A role (`Support.Agent`) gives the *ability*. But it should not give permanent access to every merchant's invoices. Model it as a **relationship** with a time limit. The ticket creates a `support_case` tuple. It links the agent to merchant M-1042 for 4 hours, ideally after the merchant approves ("customer lockbox" style). Add ABAC conditions (agent's region, working hours). Log every access with the ticket ID. An auditor will surely sample any permanent "support can see everything" access.
> </details>

> **Boundary check:** no model fixes a missing check. RBAC, ABAC and ReBAC all fail the same way if an endpoint never asks the question. Each one also adds a source of truth to keep correct: role assignments, fresh attributes or relationship tuples.

**Edge cases and exceptions:**

- **Old attributes.** An approver's limit drops from £50,000 to £5,000 this morning. If the limit was copied into a token claim at sign-in, it still reads £50,000. Fetch fast-changing attributes at decision time, from a PIP (source of facts).
- **Lists, not just single objects.** "Show me every invoice I can see" is a different query from "can I see this one". Checking each row against ReBAC is slow. Use your ReBAC system's list API, or an SQL query that filters first.
- **Revocation must win races.** An engagement that ends at 17:00 must stop access at 17:00, even if a replica is a few seconds behind. For checks where revocation matters, use the consistency options, as the code below does.

### Where decisions are made: PEP, PDP, PIP and PAP

These words come from XACML (an access control standard). They are useful even if you never use XACML:

**The everyday analogy:** a nightclub. The doorman at the door enforces (PEP). The manager's rule book decides (PDP). The guest list and the ID scanner give facts (PIP). The office where the owner writes the rules is the PAP.

- **Policy Enforcement Point (PEP)**: the place that stops the request and enforces the answer. In VaultPay: Azure API Management at the edge, and ASP.NET Core authorisation middleware in each service.
- **Policy Decision Point (PDP)**: the part that checks the policy and returns permit or deny. It can run inside the app (an `IAuthorizationHandler`), as a sidecar (Open Policy Agent), or as a service (an OpenFGA-style check API).
- **Policy Information Point (PIP)**: where the PDP gets facts it does not have: the merchant ID of an invoice, the user's approval limit, the engagement status.
- **Policy Administration Point (PAP)**: where policies and relationships are written and reviewed: the app role definitions in Entra, policy files in Git, the tuple-writing admin API.

```mermaid
sequenceDiagram
  participant C as Angular SPA via BFF
  participant G as Azure API Management
  participant S as Invoices service
  participant H as Authorisation handler
  participant F as ReBAC check service
  participant D as Invoices database
  C->>G: GET /invoices/INV-88231 with Bearer token
  G->>G: PEP 1, validate-jwt, audience, issuer allow list, scope invoices.read
  G->>S: forward with the validated token
  S->>D: SELECT merchant_id, ledger_id, amount FROM invoices WHERE id INV-88231
  D-->>S: M-1042, L-UK-2026, 4200
  S->>H: PEP 2, AuthorizeAsync user, invoice, policy Invoice.View
  H->>H: PDP in-process, ABAC, tid maps to an onboarded merchant, region allowed
  H->>F: POST /stores/vp/check with user U, relation viewer, object invoice INV-88231
  F-->>H: allowed true, via engagement E-501
  H-->>S: succeed
  S-->>C: 200 invoice body
```

*Broad checks at the edge, detailed checks next to the data. The gateway cannot do object-level checks, because it does not know which merchant owns INV-88231.*

> **Aha!** BOLA (OWASP API1) exists because the PEP at the gateway cannot see the object. Only code that has *loaded the invoice* knows its owner. So the fix for Anjali's bug lives in a resource-based handler inside the service. "We check tokens at APIM" is never a full answer to "how do you prevent BOLA?". [Chapter 7](#sec-owasp-web-api) walks through the attack and the pen test finding.

> **Boundary check:** if the PDP is a separate service, every decision needs a network call. That adds delay, and a dependency that must fail closed. Caching decisions brings back the old-answer problem. Keep the PDP inside the app unless relationships really need a shared service.

**Edge cases and exceptions:**

- **The PDP is down.** Fail closed for reads of sensitive data. Show a clear "try again". Do not show an empty list that looks like "you have no invoices".
- **Two PEPs disagree.** If APIM's allowed issuer list says yes and the service's registry says no, the service wins. The gateway is a filter, never the final decision.

> **Mini-challenge:** To save a call, a developer moves the ReBAC check to APIM, and passes the invoice ID from the URL. What breaks?

<details><summary>Answer</summary>

APIM sees the invoice ID the caller *typed*, not the invoice the service *loads*. Some endpoints reach an invoice another way (by a payment reference, through a batch, inside a ledger export). They skip the check.

The gateway also cannot apply ABAC conditions such as amount or region, because it never loads the row. Object-level decisions belong next to the data.

</details>

> 🔗 **Deep dive:** for the gateway side, see the Services track. It covers what APIM should and should not do, and how tokens reach each service.
> Read [Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services) and [Tokens in every service](#services-gateways/h-tokens-in-every-service).
> The pattern itself is in Design Patterns: [Pattern: Gatekeeper](#dp-ops-security/h-pattern-gatekeeper) and [Pattern: Federated Identity](#dp-ops-security/h-pattern-federated-identity).

> 🔗 **Frontend implementation:** the SPA must *never* be the place that decides access. It only hides buttons. For the Angular side, see [HTTP, interceptors and security](#ng-http/h-the-production-code). There, interceptors attach tokens, and route guards help the user experience but give no security. For the React admin tools' BFF and token handling, see [Frontend security](#react-security/h-the-production-code).

```mermaid
mindmap
  root((Entra and authorisation))
    Tenants
      Workforce tenant
      External tenant for customers
      App publisher tenant
      B2B guests
    Applications
      Application object
      Service principal
      Single or multi-tenant
      Admin consent
    Token contents
      scp for client apps
      roles for users and apps
      groups and overage
      tid and oid as the key
    Sign-in policy
      Conditional Access
      Authentication strengths
      Phishing-resistant MFA
      CAE and claims challenges
    Decision models
      RBAC
      ABAC
      ReBAC
      PEP PDP PIP PAP
```

*The whole chapter on one page.*

### Trusting another tenant's MFA and device checks

When a guest from another company opens your app, your Conditional Access policies apply. Your tenant doesn't have to believe the checks that the guest already passed at home.

**An everyday example:** you show a work badge at your own office. At a partner's office, they decide whether that badge is enough or you must sign in again.

**Cross-tenant access settings** hold this decision. The **inbound trust** settings say whether your policies accept three claims (facts in the token) from the other tenant:

- the user completed MFA;
- the device is marked compliant (it meets that company's rules);
- the device is Microsoft Entra hybrid joined (joined to both on-premises and cloud directories).

You can set a default for all other tenants and different settings for one named partner.

This table shows what a guest meets in each case.

| Your policy asks for | Trust off | Trust on |
|---|---|---|
| MFA | The guest sets up and does MFA for your tenant | The home tenant's MFA counts |
| Compliant device | The guest is blocked, because you don't manage the device | The home tenant's device claim counts |

Trust is a risk decision. When you accept a partner's claim, you rely on how that partner runs its rules. So trust named partners whose controls you've checked, rather than everyone. Agree with them what happens after a security incident.

Test with a real guest account, and read the sign-in logs to see which tenant met each requirement.

**The mistake people make:** requiring a compliant device for all users without thinking about suppliers. All of them are locked out at once.

## Boundaries, trade-offs and traps

Each model costs something. So first ask what you really need, then what it costs.

> [!TIP]
> Try a new Conditional Access policy in report-only mode first. You can see who it would block before it blocks them.

### When to use it

"Three directories for one company?" asks Rajesh. "Who pays for that?"

"We do," says Vivek. "Each one needs its own admins, logs and emergency accounts. But today the auditor must look past 40,900 customers to find 380 staff. We pay for that too, every year."

- **Workforce tenant (Entra ID)** for anyone on VaultPay's payroll or under contract. Also for partners who need to work *inside* VaultPay's tools (auditors, pen testers), as B2B guests with access reviews and an end date. Compliance reasons: SOC 2 CC6 logical access, and PCI DSS requirements 7 and 8 for anyone who touches the cardholder data environment.
- **External tenant (Entra External ID)** for every merchant user signing in to VaultPay products. Trust boundary: these users are customers, not staff. They never see the staff directory.
- **Multi-tenant registration** only when a customer organisation brings its own Entra tenant. It must also want SSO with its own rules (its own MFA, its own joiner-mover-leaver). Use it together with a tenant registry and admin consent onboarding.
- **App roles** for abilities you would put on a job description. **ABAC** for conditions and tenant isolation. **ReBAC** when users share objects with each other, or access follows relationships between organisations.
- **Phishing-resistant MFA** for every privileged role, every production management plane, and every staff member who can move money or change payout details.

### When NOT to use it

Anjali likes the graph so much that she wants it everywhere. "Then we can delete all 212 roles!"

"And who may restart a failed export?" you ask.

"An admin."

"That's one role. You don't need a graph to find it."

- **Do not put customers in the workforce tenant**, as members or as guests, "just for now". It is the hardest identity mistake to undo.
- **Do not start new CIAM work on Azure AD B2C.** End of sale was 1 May 2025. Existing tenants are supported to at least May 2030. That gives you time to migrate, not a reason to build more.
- **Do not make an app multi-tenant because "we might need it".** A single-tenant app has one issuer and no tenant registry to look after. Change the audience when a large customer really needs SSO.
- **Do not use ReBAC for simple broad permissions.** A Zanzibar-style service for "admins can do admin things" is much more than you need. If nobody shares objects and there is no hierarchy, roles plus an ABAC tenant check are enough.
- **Do not build your own policy language** before you try the `IAuthorizationHandler` model in ASP.NET Core. Most services need a dozen lines of C#, not a custom language (DSL).
- **Do not rely on Entra Permissions Management** to manage cloud permissions. It was **retired on 1 November 2025**, and its CIEM features are moving into Defender for Cloud. Check the current Defender for Cloud docs for what is included.

### Hard boundaries and security traps

"The library checks the token for us," says Anjali. "What's left?"

"Everything that the library can't know," says Vivek. "It has never seen our customer list."

Most points below are of this kind: the token is real, and the answer is still no.

- **`tid` not checked.** For multi-tenant apps, the library's issuer check proves the token is consistent. It does not prove the tenant is yours. Check `tid` against your registry on every request (cache it).
- **Authorising on `email` or `upn`.** They can change, are sometimes unverified, and any tenant's admin can set them. Use `tid` + `oid`. Linking accounts by email across identity providers is a known way to take over accounts.
- **Treating `scp` as user permission.** A scope limits the client app. The user check is a separate step.
- **Accepting tokens meant for another API.** Always check that `aud` equals your API's app ID URI or client ID. A Graph token sent to your API must fail.
- **App-only tokens on user endpoints.** A background service with an application permission may call an endpoint written for users. It has no `oid` of a *user*, so code that expects one may skip checks. For example, a nightly export job has no person behind it. For each endpoint, clearly require either `scp` or a specific app role.
- **Group overage.** Code that reads only the `groups` claim silently treats users with more than 200 groups as having none. Prefer app roles. If you cannot, handle overage and fail closed.
- **Token bloat.** Large tokens break proxies and fill logs. Prefer roles to groups. Add optional claims only when needed.
- **Broad RBAC.** A developer with "Contributor at subscription", or the identity team using "Global Administrator" every day, turns one phished session into a breach. Use PIM for short-term extra rights. The Azure side is in [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll).
- **Consent phishing.** MFA does not stop a user from giving a bad app access. Limit user consent and use the admin consent workflow.
- **CAE assumptions.** CAE does not cover guests. It supports only IP-based named locations. It applies only to resources that implement it. Your own APIs do not automatically get Entra's critical events.
- **Returning 403 or 404.** For object-level refusal, 404 avoids confirming that INV-88231 exists at another merchant. Be consistent, and log the real reason. For example, the screen says "not found", and the log says "other merchant".
- **ReBAC "new enemy" problem.** If a share is removed and an old replica still says yes, you have leaked data. For checks where revocation matters, use your ReBAC system's consistency tokens (Zanzibar's "zookies", or similar; check your product's docs).

> **How to choose:**
>
> - Put people in the tenant that matches their relationship to you: staff in the workforce tenant, customers in an external tenant.
> - Check the scope or app role at the door.
> - Then check the conditions with ABAC.
> - Add ReBAC only when access really comes from sharing or relationships between organisations.
> - In a multi-tenant API, a valid signature never means "this is a customer". Always check `tid`, and identify every user by `tid` plus `oid`.

> **Mini-challenge:** A new feature lets a merchant admin give one employee read access to a single payout report for a week. Is this a role, an attribute or a relationship?

<details><summary>Answer</summary>

A relationship: a direct share from the admin to one user for one object, with an end date. A role would give every payout report. An attribute could express the end date, but not "this report, shared by that admin".

Model it as a ReBAC tuple with a condition on the end date, and log who shared it.

</details>

## Templates, policies and threat models

These are policies and checklists you can adapt for your own tenant.

### Template 1: tenant and app registration standard

Copy this into your identity standard and fill in the right-hand column. VaultPay's answers are shown.

| Decision | Rule | VaultPay |
|---|---|---|
| Staff directory | One workforce tenant; no customer accounts, ever | `vaultpay.com` workforce tenant |
| Customer directory | External tenant per product line, or one shared | One external tenant for all merchant products |
| Multi-tenant registrations | In an app publisher tenant with PIM-only owners | `vaultpay-apps` publisher tenant, 5 owners via PIM |
| App registration owners | At least two named owners; no departed users | Owners reviewed quarterly by access review |
| Credentials on registrations | No client secrets in production; certificates or federated credentials only | Enforced by an app management policy (check current licensing) |
| Redirect URIs | Exact HTTPS URIs; no wildcards; no `localhost` in production apps | Separate dev registrations for local work |
| Sign-in audience | Single tenant unless a named customer needs SSO | Only the merchant API is multi-tenant |
| Assignment required | On, for every internal app | On, assigned by group |
| User consent | Verified publishers and low-risk permissions only; admin consent workflow on | On, reviewed weekly by Vivek's team |
| Token claims | `roles` over `groups`; optional claims justified per app | Groups claim removed from every app |
| User key in every database | `tid` + `oid`, never email | Migration completed in month 2 |

### Template 2: multi-tenant token validation checklist

For every API that accepts tokens from more than one tenant. Tick each item in code review.

1. **Signature** checked against keys from the authority's OpenID configuration. The library handles key changes (cached, refreshed on unknown `kid`).
2. **`aud`** equals this API's app ID URI or client ID. Nothing else.
3. **`iss`** matches the v2.0 issuer template **and** is consistent with `tid`.
4. **`tid`** is in the tenant registry **and** the registry status is active (not suspended for non-payment or offboarding).
5. **`exp`** and **`nbf`** checked with a small allowed clock difference (the default of five minutes is a lot; consider less for payment APIs).
6. **`scp`** (delegated) or **`roles`** (app-only) contains the permission this endpoint needs. Endpoints declare which they accept.
7. **`azp`** or **`appid`** (the client) is a client you expect for this endpoint, where it matters. For example, only the BFF may call the payout endpoint.
8. **User key** is (`tid`, `oid`). `email`, `upn`, `preferred_username` and `name` are display-only.
9. **Object-level check** runs after loading the resource: the resource's merchant maps to the caller's tenant.
10. **Error responses** do not explain why. Use `401` with `invalid_token` for authentication failures, and `403` or `404` for authorisation. The details go to logs.

### Template 3: the VaultPay invoice authorisation matrix

This matrix is the agreement between product, security and Anjali's team. App roles are the columns. Conditions and relationships are written out.

"Where do I find 'it depends'?" asks Meera. "In the last column," says Anjali. "That's the one that we never wrote down before."

| Action on an invoice | Merchant.Viewer | Merchant.Admin | Invoices.Approver | Accountant (ReBAC) | Support.Agent | Conditions (ABAC) |
|---|---|---|---|---|---|---|
| List own merchant's invoices | Yes | Yes | Yes | Only ledgers covered by an active engagement | Only with an open, approved support case | `tid` maps to the invoice's merchant, or relationship exists |
| View one invoice | Yes | Yes | Yes | Same as above | Same as above | Region allowed for the user |
| Create | No | Yes | Yes | No | No | Merchant not suspended |
| Approve | No | Up to merchant limit | Up to personal `approvalLimit` | No | No | `amount <= approvalLimit` and `createdBy != subject` |
| Export to CSV | No | Yes | No | Yes, for covered ledgers | No | Step-up MFA within the last 15 minutes |
| Delete | No | Draft only | No | No | No | `status == draft` |

### Template 4: Conditional Access baseline (staff)

Read the notes on the right before you switch anything on. For example, CA03 only watches for its first week. Nobody is blocked, but you already see who would be.

| # | Name | Users | Target resources | Conditions | Grant or session | Notes |
|---|---|---|---|---|---|---|
| CA01 | Block legacy auth | All users | All resources | Client apps: legacy | Block | No exclusions except break-glass |
| CA02 | Phishing-resistant MFA for admins | Directory roles and PIM-eligible admins | All resources | Any | Authentication strength: phishing-resistant MFA | Applies on activation too |
| CA03 | MFA for all staff | All staff | All resources | Any | Require MFA | Report-only for one week first |
| CA04 | Compliant device for internal apps | All staff | Admin app, internal APIs, Azure management | Any platform | Require compliant device | Contractors use Windows 365 or AVD |
| CA05 | High sign-in risk | All staff | All resources | Sign-in risk: high | Block | Needs ID Protection licensing |
| CA06 | High user risk | All staff | All resources | User risk: high | Require secure password change | Needs ID Protection licensing |
| CA07 | Payout changes need fresh strong auth | All staff | Authentication context `c1-payout` | Any | Phishing-resistant MFA, sign-in frequency every time | Triggered by the API via claims challenge |
| CA08 | Workload identities from known ranges | Selected service principals | All resources | Locations: not trusted | Block | Check workload identity licensing |
| CA09 | Guests: MFA and terms of use | Guests | All resources | Any | MFA, terms of use | QSA and pen testers |

Break-glass accounts are left out of every policy, have FIDO2 keys, and raise a Sentinel alert on any sign-in.

### Template 5: STRIDE for the identity plane

The full STRIDE method (a way to list threats) is in [Chapter 6](#sec-threat-modeling). This is the identity table, filled in for VaultPay.

| Threat | Example at VaultPay | Control | Owner |
|---|---|---|---|
| **S**poofing | A user from an unknown tenant calls the merchant API with a valid token | `tid` registry check, admin-consent onboarding with `state` | Anjali |
| **S**poofing | Account linking by email lets a foreign tenant user claim a merchant identity | Key on `tid` + `oid`; never link by email | Anjali |
| **T**ampering | Someone edits the merchant API's redirect URIs to an attacker domain | Publisher tenant, PIM-only owners, audit alert on app changes | Vivek |
| **R**epudiation | "I never approved that £48,000 invoice" | Approval requires step-up; log `oid`, `tid`, `acrs`, auth time | Anjali |
| **I**nformation disclosure | Member merchant users read the staff directory | Customers moved to an external tenant | Vivek |
| **I**nformation disclosure | 403 on another merchant's invoice confirms it exists | Return 404 for object-level denial | Anjali |
| **D**enial of service | Group overage makes a 12 KB token that a proxy rejects | App roles instead of groups | Vivek |
| **E**levation of privilege | Consent phishing grants a malicious app mail access | User consent restricted, admin consent workflow | Vivek |
| **E**levation of privilege | Standing Global Administrator for three engineers | PIM, phishing-resistant MFA, access reviews | Sanjay |

## Microsoft Entra and Azure implementation

First comes the set-up in Entra, then the authorisation code in .NET.

The code below is for .NET 8 or later with **Microsoft.Identity.Web 4.x** (the current major version at the time of writing). Check property names marked "shape only" against the current docs.

### 1. App roles and scopes on the API registration

They are defined on the merchant API's **application object** (Manifest or Microsoft Graph). Shape only — check the docs for the current manifest format, which now follows the Microsoft Graph schema.

```json
{
  "appRoles": [
    {
      "allowedMemberTypes": [ "User" ],
      "displayName": "Merchant viewer",
      "value": "Merchant.Viewer",
      "description": "Read invoices and payouts for the user's own merchant.",
      "id": "6f1c2a9e-0000-4000-8000-000000000001",
      "isEnabled": true
    },
    {
      "allowedMemberTypes": [ "User" ],
      "displayName": "Invoice approver",
      "value": "Invoices.Approver",
      "description": "Approve invoices up to the user's approval limit.",
      "id": "6f1c2a9e-0000-4000-8000-000000000002",
      "isEnabled": true
    },
    {
      "allowedMemberTypes": [ "Application" ],
      "displayName": "Reconciliation job",
      "value": "Invoices.Reconcile.All",
      "description": "App-only: read invoices for reconciliation across merchants.",
      "id": "6f1c2a9e-0000-4000-8000-000000000003",
      "isEnabled": true
    }
  ],
  "api": {
    "requestedAccessTokenVersion": 2,
    "oauth2PermissionScopes": [
      {
        "value": "invoices.read",
        "type": "User",
        "adminConsentDisplayName": "Read invoices",
        "adminConsentDescription": "Allows the app to read invoices the signed-in user can access.",
        "id": "9b0d6c1e-0000-4000-8000-000000000010",
        "isEnabled": true
      }
    ]
  }
}
```

Note `requestedAccessTokenVersion: 2`. It makes Entra issue v2.0 tokens for this API, so the issuer and claim names match the checking code below.

### 2. Multi-tenant API configuration with issuer and tenant validation

`appsettings.json` (no secrets in it, because the API only *checks* tokens):

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "organizations",
    "ClientId": "3c5e9f2a-0000-4000-8000-00000000a001",
    "Audience": "api://vaultpay-merchant-api"
  }
}
```

`Program.cs`:

```csharp
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Identity.Web;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

// Microsoft.Identity.Web validates signature, audience, lifetime, and that iss is
// consistent with tid (the multi-tenant issuer validator). It does NOT know which
// tenants are VaultPay customers. Add that check after the built-in validation.
builder.Services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, options =>
{
    options.TokenValidationParameters.ClockSkew = TimeSpan.FromMinutes(2);

    var builtIn = options.Events.OnTokenValidated;
    options.Events.OnTokenValidated = async context =>
    {
        if (builtIn is not null)
        {
            await builtIn(context);
        }

        var tenantId = context.Principal?.GetTenantId();   // reads tid
        var objectId = context.Principal?.GetObjectId();   // reads oid
        if (string.IsNullOrEmpty(tenantId) || string.IsNullOrEmpty(objectId))
        {
            context.Fail("Missing tid or oid.");
            return;
        }

        var registry = context.HttpContext.RequestServices.GetRequiredService<ITenantRegistry>();
        var tenant = await registry.FindActiveAsync(tenantId, context.HttpContext.RequestAborted);
        if (tenant is null)
        {
            // Don't tell the caller why. Log it with the tid for investigation.
            context.Fail("Tenant is not an active VaultPay customer.");
            return;
        }

        // Make the merchant available to authorisation handlers as a trusted claim.
        var identity = (System.Security.Claims.ClaimsIdentity)context.Principal!.Identity!;
        identity.AddClaim(new System.Security.Claims.Claim("vp_merchant_id", tenant.MerchantId));
    };
});

builder.Services.AddSingleton<ITenantRegistry, CachedTenantRegistry>();
builder.Services.AddScoped<IAuthorizationHandler, InvoiceAuthorizationHandler>();
builder.Services.AddHttpClient<IRelationshipChecker, FgaRelationshipChecker>(client =>
    client.BaseAddress = new Uri(builder.Configuration["Fga:BaseUrl"]!));   // typed client: DI supplies the HttpClient

builder.Services.AddAuthorizationBuilder()
    // Default: every endpoint needs an authenticated caller with SOME permission for this API.
    .SetFallbackPolicy(new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .RequireScopeOrAppPermission(
            allowedScopeValues: new[] { "invoices.read", "invoices.write" },
            allowedAppPermissionValues: new[] { "Invoices.Reconcile.All" })
        .Build())
    .AddPolicy("Invoices.Read", p => p
        .RequireScope("invoices.read")
        .RequireRole("Merchant.Viewer", "Merchant.Admin", "Invoices.Approver"))
    .AddPolicy("Invoices.Approve", p => p
        .RequireScope("invoices.write")
        .RequireRole("Invoices.Approver", "Merchant.Admin"))
    .AddPolicy("Invoices.Reconcile", p => p
        .RequireRole("Invoices.Reconcile.All")          // app-only tokens
        .RequireAssertion(ctx => !ctx.User.HasClaim(c => c.Type == "scp")));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapInvoiceEndpoints();
app.Run();
```

Notes on the code:

- `GetTenantId()` and `GetObjectId()` are Microsoft.Identity.Web extension methods on `ClaimsPrincipal`. They handle both the short and long claim type forms.
- `RequireScope` and `RequireScopeOrAppPermission` are Microsoft.Identity.Web policy-builder extensions. Check the exact overloads for your version.
- The **fallback policy** covers a new endpoint that someone forgets to mark. It still needs a valid permission for *this* API. That is the "deny by default" the auditor will ask about.
- The registry lookup must be **cached** (a few minutes). It must **fail closed** if the registry is not available. When you remove a tenant, delete its cache entry. Otherwise a suspended customer keeps working until the entry expires.
- `FgaRelationshipChecker` takes an `HttpClient`, so it is registered as a **typed client** with `AddHttpClient`. A plain singleton registration would fail at startup, because nothing else provides an `HttpClient`.
- For the external tenant's tokens (SME merchants), the API adds a **second authentication scheme** with that tenant's authority. Each scheme checks its own issuer. Shape only — check the External ID docs for the current authority format (it uses a `ciamlogin.com` host).

### 3. Endpoints that declare their policies

```csharp
public static class InvoiceEndpoints
{
    public static void MapInvoiceEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/invoices");

        group.MapGet("/{id}", async (string id, ClaimsPrincipal user,
                IInvoiceRepository repo, IAuthorizationService authz, CancellationToken ct) =>
        {
            var invoice = await repo.FindAsync(id, ct);
            if (invoice is null) return Results.NotFound();

            var result = await authz.AuthorizeAsync(user, invoice, InvoiceOperations.View);
            // 404, not 403: don't confirm another merchant's invoice exists.
            return result.Succeeded ? Results.Ok(InvoiceDto.From(invoice)) : Results.NotFound();
        })
        .RequireAuthorization("Invoices.Read");

        group.MapPost("/{id}/approve", async (string id, ClaimsPrincipal user,
                IInvoiceRepository repo, IAuthorizationService authz, CancellationToken ct) =>
        {
            var invoice = await repo.FindAsync(id, ct);
            if (invoice is null) return Results.NotFound();

            var result = await authz.AuthorizeAsync(user, invoice, InvoiceOperations.Approve);
            if (!result.Succeeded) return Results.NotFound();

            await repo.ApproveAsync(invoice, approverTenant: user.GetTenantId()!,
                approverObjectId: user.GetObjectId()!, ct);
            return Results.NoContent();
        })
        .RequireAuthorization("Invoices.Approve");
    }
}
```

### 4. A resource-based authorisation handler (the PDP)

This is where ABAC and the ReBAC call live. One handler, so there is one place to review and one place to test.

```csharp
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Infrastructure;
using Microsoft.Identity.Web;

public static class InvoiceOperations
{
    public static readonly OperationAuthorizationRequirement View = new() { Name = "view" };
    public static readonly OperationAuthorizationRequirement Approve = new() { Name = "approve" };
}

public sealed class InvoiceAuthorizationHandler
    : AuthorizationHandler<OperationAuthorizationRequirement, Invoice>
{
    private readonly IRelationshipChecker _rebac;
    private readonly IApprovalLimits _limits;
    private readonly ILogger<InvoiceAuthorizationHandler> _log;

    public InvoiceAuthorizationHandler(IRelationshipChecker rebac, IApprovalLimits limits,
        ILogger<InvoiceAuthorizationHandler> log)
        => (_rebac, _limits, _log) = (rebac, limits, log);

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        OperationAuthorizationRequirement requirement,
        Invoice invoice)
    {
        var user = context.User;
        var callerMerchant = user.FindFirst("vp_merchant_id")?.Value;  // set from the tid registry
        var userKey = $"{user.GetTenantId()}:{user.GetObjectId()}";

        switch (requirement.Name)
        {
            case "view":
                // ABAC: same merchant is the fast path, and the BOLA fix.
                if (callerMerchant is not null && callerMerchant == invoice.MerchantId)
                {
                    context.Succeed(requirement);
                    return;
                }
                // ReBAC: accountant engagements and direct shares.
                if (await _rebac.CheckAsync(userKey, "viewer", $"invoice:{invoice.Id}"))
                {
                    context.Succeed(requirement);
                    return;
                }
                break;

            case "approve":
                if (callerMerchant != invoice.MerchantId) break;                 // tenant isolation
                if (invoice.CreatedBy == userKey) break;                        // separation of duties
                var limit = await _limits.GetLimitAsync(userKey, invoice.MerchantId);
                if (invoice.Amount.Amount <= limit)                             // amount condition
                {
                    context.Succeed(requirement);
                    return;
                }
                break;
        }

        // Log the real reason; the endpoint returns a bland 404.
        _log.LogWarning("Authorisation denied {Operation} on {InvoiceId} for {UserKey} in merchant {CallerMerchant}",
            requirement.Name, invoice.Id, userKey, callerMerchant);
    }
}
```

Why this design works:

- The controller never has an `if (invoice.MerchantId == ...)`. If it did, the next endpoint would forget it. That is how the original BOLA bug happened.
- Every rule in the authorisation matrix matches a line you can unit test with a fake `ClaimsPrincipal` and a fake `Invoice`.
- Refusals are logged with the `tid`/`oid` key. This is the evidence Rekha needs for SOC 2.

> **Try this yourself:** write three xUnit tests for this handler:
>
> - a user from the same merchant can view;
> - a different merchant cannot view (and has no ReBAC relationship);
> - an approver cannot approve their own invoice.
>
> Then delete the separation-of-duties line and watch the third test fail. These tests will protect you in the next refactor.

### 5. A ReBAC check sketch (OpenFGA-style)

An authorisation model in the style of the OpenFGA DSL. It is a sketch to show the shape. Check the OpenFGA docs for the current syntax and features (for example, conditions express "engagement is active until a date").

```plaintext
model
  schema 1.1

type user

type accounting_firm
  relations
    define member: [user]

type merchant
  relations
    define admin: [user]
    define viewer: [user] or admin

type engagement
  relations
    define firm: [accounting_firm]
    define granted_by: [merchant]
    define accountant: member from firm

type ledger
  relations
    define owner: [merchant]
    define covered_by: [engagement]
    define viewer: viewer from owner or accountant from covered_by

type invoice
  relations
    define ledger: [ledger]
    define shared_with: [user]
    define viewer: viewer from ledger or shared_with
```

Tuples are written when things happen in the product. The invoices and engagements services write them through an outbox (a queue table saved with the data), so they stay in step with the database:

```text
merchant:M-1042#admin@user:9f3c...:a71b...
ledger:L-UK-2026#owner@merchant:M-1042
accounting_firm:F-77#member@user:5d20...:0c4e...
engagement:E-501#firm@accounting_firm:F-77
engagement:E-501#granted_by@merchant:M-1042
ledger:L-UK-2026#covered_by@engagement:E-501
invoice:INV-88231#ledger@ledger:L-UK-2026
```

The C# side is behind an interface, so the handler does not depend on a vendor's SDK. Shape only — check the OpenFGA .NET SDK docs for current type names.

```csharp
public interface IRelationshipChecker
{
    Task<bool> CheckAsync(string userKey, string relation, string @object, CancellationToken ct = default);
}

public sealed class FgaRelationshipChecker : IRelationshipChecker
{
    private readonly HttpClient _http;   // base address: the internal FGA service, via Private Endpoint
    public FgaRelationshipChecker(HttpClient http) => _http = http;

    public async Task<bool> CheckAsync(string userKey, string relation, string @object, CancellationToken ct = default)
    {
        var body = new
        {
            tuple_key = new { user = $"user:{userKey}", relation, @object = @object },
            // For revocation-sensitive checks, ask for a fresh read rather than a cached answer.
            consistency = "HIGHER_CONSISTENCY"
        };

        using var response = await _http.PostAsJsonAsync("/stores/vaultpay/check", body, ct);
        if (!response.IsSuccessStatusCode)
        {
            return false;   // fail closed
        }

        var result = await response.Content.ReadFromJsonAsync<CheckResult>(cancellationToken: ct);
        return result?.Allowed == true;
    }

    private sealed record CheckResult(bool Allowed);
}
```

User keys in tuples are `tid:oid` pairs (shortened above). The store ID, the path and the consistency option are examples only.

The FGA service runs inside VaultPay's network. It checks callers with **managed identities** (no API keys; see [Chapter 4](#sec-managed-identity)). It can be reached only through a Private Endpoint ([Chapter 5](#sec-zero-trust)).

### 6. Azure ABAC: receipt images readable only within the merchant

Receipt images are in Blob Storage. Each blob is tagged `merchant=M-1042`. The receipts service reads them with its managed identity, which needs broad read access.

The **merchant export job** is different. It runs for one merchant at a time with its own identity, and gets a role assignment with a **condition**. Shape only — check the docs for the exact condition syntax and supported attributes.

```bicep
param storageAccountName string
param exportJobPrincipalId string

resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: storageAccountName
}

// Storage Blob Data Reader (check the role definition ID in the docs)
var blobDataReader = subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
  '2a2b9908-6ea1-4ae2-8e65-a410df84e7d1')

resource readOwnMerchantOnly 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(sa.id, exportJobPrincipalId, 'receipts-abac')
  scope: sa
  properties: {
    roleDefinitionId: blobDataReader
    principalId: exportJobPrincipalId
    principalType: 'ServicePrincipal'
    conditionVersion: '2.0'
    condition: '''
(
 (
  !(ActionMatches{'Microsoft.Storage/storageAccounts/blobServices/containers/blobs/read'})
 )
 OR
 (
  @Resource[Microsoft.Storage/storageAccounts/blobServices/containers/blobs/tags:merchant<$key_case_sensitive$>]
    StringEquals 'M-1042'
 )
)
'''
  }
}
```

ABAC here is **defence in depth** (a second layer). If someone tricks the export job into asking for another merchant's receipt, Azure Storage itself returns 403.

### 7. APIM: validate at the edge with an explicit issuer allow list

Azure API Management (APIM) is the first PEP. For the multi-tenant merchant API, it checks the token and compares the issuer with an allowed list. The onboarding process keeps this list (as a named value or a policy fragment). Shape only — check the APIM policy reference.

```xml
<inbound>
  <base />
  <validate-jwt header-name="Authorization" require-scheme="Bearer"
                failed-validation-httpcode="401" failed-validation-error-message="Unauthorized"
                output-token-variable-name="jwt">
    <openid-config url="https://login.microsoftonline.com/organizations/v2.0/.well-known/openid-configuration" />
    <audiences>
      <audience>api://vaultpay-merchant-api</audience>
    </audiences>
    <!-- Allow list of onboarded tenants. Generated from the tenant registry. -->
    <issuers>
      <issuer>https://login.microsoftonline.com/11111111-1111-1111-1111-111111111111/v2.0</issuer>
      <issuer>https://login.microsoftonline.com/22222222-2222-2222-2222-222222222222/v2.0</issuer>
    </issuers>
    <required-claims>
      <claim name="scp" match="any" separator=" ">
        <value>invoices.read</value>
        <value>invoices.write</value>
      </claim>
    </required-claims>
  </validate-jwt>
  <!-- The service repeats the tid check. The gateway is a filter, not the decision. -->
</inbound>
```

For single-tenant internal APIs, the simpler `validate-azure-ad-token` policy (with `tenant-id`, `client-application-ids` and `audiences`) is the better choice.

There is one timing trap. The issuer list is built from the registry. So the gateway rejects a newly onboarded merchant until the policy is published again. Make onboarding publish the policy and wait for it. Otherwise the merchant's first sign-in fails.

### 8. Lock down consent and add a Conditional Access policy (az CLI and Graph)

```bash
# Restrict user consent to low-risk permissions from verified publishers.
# Shape only: the permission grant policy ID and the property path, check the Graph docs.
az rest --method PATCH \
  --url "https://graph.microsoft.com/v1.0/policies/authorizationPolicy" \
  --body '{
    "defaultUserRolePermissions": {
      "permissionGrantPoliciesAssigned": [
        "managePermissionGrantsForSelf.microsoft-user-default-low"
      ]
    }
  }'

# Create CA07: phishing-resistant MFA for the payout authentication context.
# Shape only: check the authentication strength ID and schema in the Graph docs.
az rest --method POST \
  --url "https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies" \
  --body '{
    "displayName": "CA07 Payout changes need phishing-resistant MFA",
    "state": "enabledForReportingButNotEnforced",
    "conditions": {
      "users": { "includeGroups": [ "<sg-staff-all-object-id>" ] },
      "applications": { "includeAuthenticationContextClassReferences": [ "c1" ] },
      "clientAppTypes": [ "all" ]
    },
    "grantControls": {
      "operator": "AND",
      "authenticationStrength": { "id": "00000000-0000-0000-0000-000000000004" }
    },
    "sessionControls": {
      "signInFrequency": { "isEnabled": true, "frequencyInterval": "everyTime", "authenticationType": "primaryAndSecondaryAuthentication" }
    }
  }'
```

Start every new CA policy in **report-only** mode (`enabledForReportingButNotEnforced`). Watch the sign-in logs for a week, then enforce it. Manage CA as code (Graph through a pipeline, or a Terraform provider for Entra), so changes are reviewed. This is like Azure Policy in [Azure Policy, RBAC and deployment stacks](#az-governance-policy).

When the payout API needs that context, it returns a claims challenge asking for `acrs` value `c1`. The BFF sends the user back to Entra to step up. How the flow works is in [Chapter 2](#sec-oauth-flows).

### Security checklist

"Don't bring me ticks," says Rekha. "Bring me something to look at for each tick." For example, for the exclusion groups she wants an export with an owner and an end date on every line.

- [ ] Staff, customers and app publishing are in separate tenants. There are no customer accounts in the workforce tenant.
- [ ] No new CIAM work on Azure AD B2C. Any B2C tenant has a migration plan with dates.
- [ ] Every multi-tenant API checks `tid` against a registry of active customers, and caches the check.
- [ ] Every user record is keyed on `tid` + `oid`. No authorisation or account linking by email.
- [ ] Every API checks `aud`, and every endpoint requires a specific scope or app role (the fallback policy denies by default).
- [ ] App-only and delegated endpoints are clearly marked. App-only tokens cannot reach user endpoints by accident.
- [ ] Business roles are app roles assigned to groups. Tokens have no `groups` claim, or overage is handled and fails closed.
- [ ] Object-level authorisation runs in a resource-based handler after loading the object. A refusal returns 404 and logs the reason.
- [ ] User consent is limited. The admin consent workflow is on. Existing grants are reviewed.
- [ ] VaultPay's multi-tenant app has a verified publisher.
- [ ] Phishing-resistant MFA is required for all admin roles and production management planes; break-glass accounts exist and alert.
- [ ] CA exclusions are named groups with owners, end dates and access reviews.
- [ ] The team understands CAE limits (guests not covered, only IP-based locations). High-risk actions use authentication context step-up.
- [ ] Privileged directory and Azure roles are PIM-eligible, not permanent.
- [ ] App registration owners and credentials are reviewed every quarter. Production registrations have no client secrets.

## War stories

Three small decisions: two became expensive, and one saved a weekend. Guess the lesson before you read it.

> **War story:** *The admin who left, and the app that stayed.* An engineer at a mid-sized SaaS company registered a multi-tenant integration app in the workforce tenant. They added a client secret "for testing". A year later they left the company. Their account was disabled. But the app registration, its secret and its consents in 60 customer tenants were not, because nobody else was an owner. An internal audit found the secret in an old CI variable. **Lesson:** app registrations need at least two owners, owner reviews when people leave, and no secrets. Disabling a user does not disable what they built.

> **War story:** *The token that said "Global Reader".* A team built an internal dashboard. It read the `wids` claim (directory role template IDs). It made the user an "admin" in the app if they had *any* directory role. A helpdesk technician with the Password Administrator role became an admin of the finance dashboard. **Lesson:** directory roles are for running Entra, not your app. Define app roles for your app and assign them on purpose.

> **War story:** *Report-only saved the weekend.* VaultPay's first draft of CA04 (compliant device for internal apps) targeted "all cloud apps", not just the internal ones. In report-only mode, the sign-in logs showed a problem. It would have blocked every contractor from the HR system. It would also have blocked the auditors from the evidence portal on the Monday Rekha's fieldwork started. Vivek made the target resources narrower and enforced it a week later with no incident. **Lesson:** every CA policy starts in report-only, and someone reads the report.

## Interview corner

Practise explaining these choices in plain words. Then compare with the model answer.

**Q1. What's the difference between an app registration and an enterprise application?**

An app registration is the **application object**. It is the global definition of the app (credentials, redirect URIs, app roles, offered scopes, requested permissions). It is stored once, in its home tenant.

An enterprise application is a **service principal**. It is the app's local copy in one tenant, created when the app is used or consented there. These live on the service principal: consent grants, assignments of users and groups to app roles, "assignment required", Conditional Access targeting and sign-in logs.

One application object can have service principals in thousands of tenants. To block an app in your tenant, you disable its service principal.

**Q2. You're building a multi-tenant SaaS API on Entra. Microsoft.Identity.Web validates the token. What else must you do?**

Microsoft.Identity.Web proves the token is real: signature, audience, lifetime, and that the issuer matches the `tid` claim. It cannot know which tenants are your customers. So you must:

- check `tid` against a registry of onboarded, active tenants (filled by an admin consent onboarding flow with a `state` value you issued);
- identify every user by `tid` + `oid`, never email;
- check the scope or app role on each endpoint;
- check at object level that the record belongs to the caller's tenant.

If you skip the `tid` check, anyone with any Entra tenant can call you.

**Q3. Scopes, app roles and groups: when do you use each?**

- A scope (`scp`) limits what a **client app** may do for the user. Check it at the door for delegated calls.
- An app role (`roles`) says what a **user or app** is in your application. Assign it to groups and check it for abilities. Use application-type app roles for background services.
- Groups belong to the directory. Do not check them in code. Assign app roles to them instead. This avoids group overage and token bloat. (More than 200 groups in a JWT means no groups claim at all, only a pointer to Graph.)

**Q4. RBAC, ABAC or ReBAC for "can this user see this invoice"?**

Usually a mix.

- RBAC answers the ability question ("is this person an invoice viewer?") and is easy to audit. But putting scope into role names causes role explosion.
- ABAC adds conditions on facts: same merchant (which is the BOLA fix), amount under the approval limit, region, separation of duties.
- ReBAC answers questions where access comes from relationships. For example, an accountant whose firm has an active engagement with the merchant that covers this ledger.

Use ReBAC only when sharing or hierarchies are real, because it adds a service that holds state and has consistency problems. Whatever the model, enforce it in a resource-based handler after loading the object, not at the gateway.

**Q5. A user's account is disabled. How quickly do they lose access, and how would you make it faster?**

Without CAE, they keep any access token until it expires (usually about an hour) and cannot refresh it. So access can last up to the token lifetime.

With CAE on supporting resources (Exchange Online, SharePoint Online, Teams, Microsoft Graph), disabling the user is a critical event. The resource rejects the token with a claims challenge, usually within minutes (Microsoft documents up to 15 minutes for event delivery).

For your own APIs:

- shorten token lifetimes for sensitive actions;
- use authentication context step-up;
- hold sessions on the server in a BFF, so you can end them;
- check a revocation or account status list for the riskiest actions.

## Check your understanding

1. **Microsoft.Identity.Web has validated a multi-tenant token. Which check is still missing?**

<details><summary>Answer</summary>

That `tid` belongs to an onboarded, active customer, using your own registry. The library only proves `iss` matches `tid`.

</details>

2. **What happens to a user in 260 groups if your app reads only the `groups` claim?**

<details><summary>Answer</summary>

Their token has no `groups` claim, only an overage pointer to Graph. So the app sees no groups at all. Use app roles assigned to groups instead.

</details>

3. **A user is disabled at 09:00. Until when can they use an ordinary one-hour access token against your own API?**

<details><summary>Answer</summary>

Until it expires, up to an hour. Your API does not receive Entra's critical events. CAE helps only on resources that implement it.

</details>

4. **Which would you choose for "approver may approve invoices up to their limit, but not their own": RBAC, ABAC or ReBAC?**

<details><summary>Answer</summary>

ABAC. A role gives the ability. The amount and separation-of-duties conditions are rules about attributes.

</details>

5. **Why return 404 rather than 403 when a user asks for another merchant's invoice?**

<details><summary>Answer</summary>

A 403 confirms the invoice exists. Always return 404, and log the real reason.

</details>

6. **Where do you block a third-party app in your tenant?**

<details><summary>Answer</summary>

On its service principal (the enterprise application), which your tenant owns. The application object belongs to the publisher.

</details>

## Key takeaways

1. **Staff and customers belong in different tenants.** Entra ID for staff, Entra External ID for customers. Azure AD B2C is end of sale (1 May 2025) and supported to at least May 2030. Migrate from it; do not build more on it.
2. **Application object once, service principal per tenant.** Decisions about who can use an app live on the service principal in each tenant.
3. **Multi-tenant APIs must check `tid` against their own customer list.** A valid signature proves Entra issued the token, not that the tenant is yours.
4. **The identity key is `tid` + `oid`.** Email is a label.
5. **Scopes limit clients. App roles limit users. Groups feed role assignments.** Avoid groups in tokens.
6. **Conditional Access decides when a token is issued. CAE closes some of the gap later,** for resources that support it. Phishing-resistant MFA is the goal for staff.
7. **RBAC for abilities, ABAC for conditions, ReBAC for relationships.** Enforce all of them next to the data, in one tested handler, and log refusals.

## Next steps

- [Chapter 4 · Eliminating secrets: managed identities, workload identity and Key Vault](#sec-managed-identity)
- [Chapter 7 · OWASP Top 10 for web and APIs, with exploits and fixes](#sec-owasp-web-api)

## Sources

- Microsoft Learn: [Tenancy in Microsoft Entra ID](https://learn.microsoft.com/entra/identity-platform/single-and-multi-tenant-apps)
- Microsoft Learn: [Application and service principal objects in Microsoft Entra ID](https://learn.microsoft.com/entra/identity-platform/app-objects-and-service-principals)
- Microsoft Learn: [Microsoft Entra External ID overview](https://learn.microsoft.com/entra/external-id/external-identities-overview) and [External ID for customers FAQ](https://learn.microsoft.com/en-us/entra/external-id/customers/faq-customers)
- Microsoft Learn: [Azure AD B2C FAQ (end of sale and support)](https://learn.microsoft.com/azure/active-directory-b2c/faq)
- Microsoft Learn: [Add app roles and get them from a token](https://learn.microsoft.com/entra/identity-platform/howto-add-app-roles-in-apps)
- Microsoft Learn: [Configure group claims for applications (overage limits)](https://learn.microsoft.com/entra/identity/hybrid/connect/how-to-connect-fed-group-claims)
- Microsoft Learn: [Configure how users consent to applications](https://learn.microsoft.com/entra/identity/enterprise-apps/configure-user-consent) and [admin consent workflow](https://learn.microsoft.com/entra/identity/enterprise-apps/configure-admin-consent-workflow)
- Microsoft Learn: [Conditional Access overview](https://learn.microsoft.com/entra/identity/conditional-access/overview) and [authentication strengths](https://learn.microsoft.com/entra/identity/authentication/concept-authentication-strengths)
- Microsoft Learn: [Continuous access evaluation](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation)
- Microsoft Learn: [Azure attribute-based access control (Azure ABAC)](https://learn.microsoft.com/azure/role-based-access-control/conditions-overview)
- Microsoft Learn: [Entra Permissions Management retirement](https://learn.microsoft.com/en-us/entra/permissions-management/how-to-offboard-permissions-management)
- Microsoft Learn: [API Management validate-jwt policy](https://learn.microsoft.com/azure/api-management/validate-jwt-policy) and [validate-azure-ad-token policy](https://learn.microsoft.com/azure/api-management/validate-azure-ad-token-policy)
- NuGet: [Microsoft.Identity.Web](https://www.nuget.org/packages/Microsoft.Identity.Web)
- Microsoft Learn: [Resource-based authorization in ASP.NET Core](https://learn.microsoft.com/aspnet/core/security/authorization/resourcebased)
- IETF: [RFC 9068, JWT profile for OAuth 2.0 access tokens](https://datatracker.ietf.org/doc/html/rfc9068) and [RFC 9700, OAuth 2.0 Security Best Current Practice](https://datatracker.ietf.org/doc/html/rfc9700)
- OpenID Foundation: [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
- NIST: [SP 800-162, Guide to Attribute Based Access Control](https://csrc.nist.gov/pubs/sp/800/162/upd2/final) and [SP 800-63B rev 4](https://pages.nist.gov/800-63-4/sp800-63b.html)
- Pang et al., Google: [Zanzibar: Google's Consistent, Global Authorization System (USENIX ATC 2019)](https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/)
- OpenFGA: [Documentation](https://openfga.dev/docs)
- OWASP: [API Security Top 10 2023, API1 Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) and [Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- MITRE ATT&CK: [T1528 Steal Application Access Token (consent phishing)](https://attack.mitre.org/techniques/T1528/)
- Microsoft: [Threat Modeling Tool](https://learn.microsoft.com/azure/security/develop/threat-modeling-tool); Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
- Microsoft Learn: [ID token claims reference](https://learn.microsoft.com/entra/identity-platform/id-token-claims-reference)
- Microsoft Learn: [Accidental deletions prevention in provisioning](https://learn.microsoft.com/entra/identity/app-provisioning/accidental-deletions)
- Microsoft Learn: [Cross-tenant access overview](https://learn.microsoft.com/entra/external-id/cross-tenant-access-overview)
