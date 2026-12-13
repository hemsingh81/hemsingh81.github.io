---
title: Chapter 3 · Entra ID, Entra External ID and authorisation models
track: Security and Identity
date: 2026-12-02
summary: How to split workforce and customer identity between Microsoft Entra ID and Entra External ID, how app registrations, service principals, consent, scopes, app roles and groups really work, why a multi-tenant API must check the tid claim, how Conditional Access, phishing-resistant MFA and CAE harden sign-in, and how to answer "can this user see this invoice" with RBAC, ABAC and ReBAC in .NET.
---

## In short

Authentication tells you **who** is calling. Everything interesting after that is **authorisation**: what this person, from this organisation, on this device, may do to this particular record. This chapter is about both halves as Microsoft Entra implements them, and about the design decisions that sit between them.

- **Two kinds of people, two kinds of tenant.** Staff, contractors and auditors live in a **workforce tenant** (Microsoft Entra ID). Merchants and their employees live in an **external tenant** (Microsoft Entra External ID), the customer identity (CIAM) successor to **Azure AD B2C**. B2C reached **end of sale for new customers on 1 May 2025** and is supported until **at least May 2030**, with no new features. Never put customers in the workforce directory.
- **An app registration is a blueprint; an enterprise app is the building.** The **application object** lives once, in its home tenant. A **service principal** (shown in the portal as an "enterprise application") is created in every tenant that uses the app, and that's where consent, user assignment, Conditional Access and role assignments live.
- **Multi-tenant means "any tenant can get a token for you".** Entra will happily issue a token for your multi-tenant API to a user from a tenant you've never heard of. The library checks the signature and that the issuer matches the token's own `tid`. **It doesn't check that you have a customer called `tid`.** You must.
- **Scopes, app roles and groups answer different questions.** A **scope** (`scp`) says what the *client app* may do on the user's behalf. An **app role** (`roles`) says what the *user or app* is allowed to be in your application. A **group** (`groups`) is a directory fact that may or may not mean anything to you, and it overflows tokens once a user is in too many.
- **Conditional Access is the sign-in policy engine.** It decides at token issuance: which MFA strength, from which device and location, at what risk. **Phishing-resistant** methods (passkeys/FIDO2, Windows Hello for Business, certificate-based authentication) are the target for staff. **Continuous Access Evaluation (CAE)** lets supporting resources reject a token *before* it expires when something critical changes.
- **RBAC doesn't scale to "this invoice".** Roles answer "what kind of thing can you do". **ABAC** adds "under which conditions" (same merchant, amount below your limit). **ReBAC** answers "how are you related to this object" (you're in the accounting firm that the merchant shared its ledger with). VaultPay uses all three, each where it fits, and keeps the decision out of controllers.

> 🔗 **Deep dive:** the token mechanics this chapter builds on (signature validation, `aud`, `iss`, lifetimes, revocation) are in [Chapter 1 · Authentication, authorisation and tokens under the hood](#sec-tokens). The flows that *get* those tokens (auth code with PKCE, client credentials, on-behalf-of) are in [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows). Workload identities (managed identities and federation) are the subject of [Chapter 4](#sec-managed-identity).

## The breach or audit failure

### Month 1, Monday 09:20: the merchant in the people picker

**Usha Raman**, VaultPay's compliance and audit manager, is three weeks into SOC 2 readiness. She asks a simple question in the weekly security review: "Can you give me the list of everyone who can sign in to our Microsoft 365 tenant?"

**Aniket Pawar**, the identity engineer, runs the export while she waits. The CSV takes a while to open. He scrolls, frowns, scrolls again, then turns his laptop round so everyone can see the row count in the corner: 41,300. VaultPay has 380 employees.

The other 40,900 are **merchant users**. Four years ago, when the merchant portal needed a login, the quickest path was to create every merchant's staff as **member users** in the company's own Entra tenant, and later as **B2B guests**, with a custom attribute holding their merchant ID. It worked. It also meant:

- a merchant's bookkeeper appeared in the Teams people picker for VaultPay staff;
- **member** merchant users could, by default, **read basic directory information**, including the names and job titles of every VaultPay employee (a gift to a phisher);
- the staff Conditional Access policy that blocked legacy authentication also blocked a merchant's ancient accounting plug-in, so someone added an **exclusion group** with 6,000 merchant users in it. Two VaultPay contractors ended up in that group too;
- licence reports, access reviews and joiner-mover-leaver processes all had to filter out 99% of the directory.

> **Auditor's view:** "Logical access to production systems is restricted to authorised personnel" is a SOC 2 Common Criteria control (CC6.1). When your "personnel" directory contains forty thousand customers and an exclusion group nobody owns, the auditor can't sample it meaningfully. Usha writes the first finding of the engagement before lunch.

### Tuesday 14:05: the tenant nobody onboarded

Larger merchants wanted single sign-on with their own Microsoft accounts, so two years ago someone turned the **merchant API** app registration into a **multi-tenant** app. The .NET API accepted tokens from `https://login.microsoftonline.com/organizations`. An external penetration tester, hired for the readiness work, creates a free Entra tenant of their own, signs in to the merchant portal with it, and gets a valid access token for `api://vaultpay-merchant-api`.

The API validates the signature, the audience and the issuer. All three are fine: the token really was issued by Microsoft Entra, for VaultPay's API, by the tester's tenant. The API then looks up the user **by the `email` claim** to find their merchant. The tester had set their own user's email to the address of a real merchant's finance contact, which an administrator of *any* tenant can do.

The tester reads that merchant's invoice list.

> **Attacker's view:** "Multi-tenant" means the identity provider vouches for *who the user is in their own tenant*. It doesn't vouch that the tenant is your customer, and it doesn't vouch that a mutable, unverified attribute like `email` belongs to a person in some *other* organisation. Key on `tid` plus `oid`, check the tenant against your own list, and never authorise from email.

> **Mini-challenge:** The tester's attack needed two mistakes at once. Name them, and say which one, fixed alone, would still have let a stranger's tenant read *something*.

<details><summary>Answer</summary>

Mistake one: the API accepted any Entra tenant, with no check that `tid` belonged to a customer. Mistake two: it found the merchant by the `email` claim. Fixing only the email lookup (keying on `tid` plus `oid`) means the tester's user maps to no merchant, but the API still accepts their token, so any endpoint that doesn't need a merchant (reference data, a health endpoint that leaks versions, a "create merchant" path) is open to every tenant in the world. Fix both: the registry check closes the door, the stable key stops impersonation behind it.

</details>

### Wednesday: 212 app roles

**Revati Dixit**, the API team lead, is still raw from the BOLA incident in her team's invoices API: one merchant could read another merchant's invoices by changing an ID. Her team's fix had been to add more roles. The admin React app's registration now has **212 app roles**: `Invoices.Read.EU`, `Invoices.Read.UK`, `Invoices.Approve.Under5k`, `Invoices.Approve.Under50k`, `Support.Tier2.Payments.ReadOnly`, and so on. Some staff hold 30 of them. Nobody can say what a given combination allows. Two roles have the same display name.

Meanwhile, the staff tokens include a `groups` claim. One support engineer is in 260 groups, which is past the limit for groups in a JWT, so their token contains **no group IDs at all**, just a pointer telling the app to ask Microsoft Graph. The admin app doesn't follow the pointer. For three months, that engineer has been silently treated as having no group-based permissions, and has been asking colleagues to do things for them.

### Thursday: the question the roles can't answer

**Shobha Venkat**, the CTO, brings the product requirement that broke the camel's back. VaultPay is launching an "accountant access" feature: a merchant can invite an external accounting firm, and the firm's staff can see that merchant's invoices, but only the ones in the ledgers they were given, and only until the engagement ends. One accounting firm already serves 140 VaultPay merchants.

"What role do I give the accountant?" Revati asks. There isn't one. The answer depends on a chain of **relationships**: this user works for this firm; this firm has an active engagement with this merchant; this invoice is in a ledger covered by that engagement. That's not a role, and it's not quite an attribute. It's a graph.

### What Mukund wrote in the risk register

**Mukund Saran**, the CISO, closes the week with four entries:

| ID | Risk | Likelihood | Impact | Owner |
|---|---|---|---|---|
| IAM-07 | Customers and staff share one directory; customer accounts can read staff directory data and are swept up in staff policy exceptions | High | High | Aniket Pawar |
| IAM-08 | Multi-tenant merchant API accepts any Entra tenant and maps users by email | High | Critical | Revati Dixit |
| IAM-09 | Role explosion (212 roles) and group overage make access unreviewable and occasionally wrong | High | Medium | Aniket Pawar |
| IAM-10 | No model for object-level, relationship-based access (accountant feature) | Medium | High | You |

Then he turns to you. "Brijesh needs a clean SOC 2 report for the enterprise deals. Give me a target design by Friday."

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

*Month 1 as it was: one directory for everyone, a multi-tenant API that trusts any tenant, and roles standing in for relationships.*

## The protocol and mechanism, step by step

### Tenants: the walled city

A **tenant** is a dedicated instance of Microsoft Entra: one directory of users, groups, applications and policies, with its own ID (a GUID) and one or more domain names. Think of it as a walled city. Everyone inside is a citizen with a passport issued by that city (the `tid` claim in their tokens is the city's name). Visitors from other cities can be let in as **guests** (B2B collaboration), but they keep their home passport.

Three facts matter for architecture:

1. **The tenant is the security boundary for identity.** Conditional Access, authentication methods, consent policy, Privileged Identity Management (PIM), sign-in logs and directory roles all apply per tenant.
2. **Azure subscriptions trust exactly one tenant.** Your Azure RBAC role assignments are for principals in that tenant. The relationship between tenants, billing and management groups is covered in [Billing, tenant and identity](#az-hierarchy-alz/h-billing-tenant-and-identity) in the Azure Infrastructure track.
3. **Members see more than guests.** By default, member users can read a lot of the directory; guests are more restricted. Customer accounts should be neither in your workforce tenant.

Where the walled city breaks: real cities share roads and trade freely. Entra tenants share nothing by default. Every bridge between them (a guest invitation, a multi-tenant consent, a cross-tenant access setting) is an explicit, auditable decision, and that's exactly what you want an auditor to see.

#### Worked example: Usha's export, after the split

| Question | Month 1, one tenant | After the split, three tenants |
|---|---|---|
| Rows in the workforce export | 41,300 | About 400: staff, contractors, a handful of guests |
| Can a merchant's bookkeeper see staff names? | Yes, as a member | No: they're in another directory |
| People in Conditional Access exclusions | 6,000-plus, owner unknown | 2 break-glass accounts |
| What the auditor samples for CC6.1 | Nothing meaningful | 25 joiners and leavers, every one traceable to HR |

The policy work didn't change. The population did, and that made every control testable.

> **Boundary check:** a tenant boundary isolates identities and policies, not data. A merchant user in the external tenant can still reach staff data if your API lets them. Tenants also aren't free: each needs its own admins, break-glass accounts, logging and Conditional Access baseline.

**Edge cases and exceptions:**

- **Guests are visitors with a passport, not citizens.** A B2B guest signs in with their home tenant's credentials and MFA, unless your cross-tenant access settings trust or override them. Decide deliberately whether you trust a partner's MFA claims.
- **Azure resources follow their subscription's tenant.** Splitting identities doesn't move subscriptions. If an Azure subscription trusts the wrong tenant, moving it detaches every role assignment, so plan that as a migration.

### Workforce vs customers: Entra ID and Entra External ID

**In plain English:** staff and customers have different relationships with you, so they get different directories. Staff are managed by HR and held to company policy; customers sign themselves up, bring their own email or social account, and must never see inside the company.

**The everyday analogy:** a department store has a staff entrance with ID badges and a shop door anyone can walk through. Nobody gives the shoppers staff badges because it's quicker than building a door. That's what VaultPay did in year one.

Microsoft now ships two **tenant configurations**:

| | Workforce tenant (Microsoft Entra ID) | External tenant (Microsoft Entra External ID) |
|---|---|---|
| Who | Employees, contractors, partners invited as B2B guests | Customers and consumers (CIAM) |
| Sign-up | Admin-created, HR-driven provisioning, or B2B invitation | Self-service sign-up through **user flows** |
| Sign-in methods | Password plus MFA, passkeys, Windows Hello, certificate-based auth | Email and password, email one-time passcode, social identity providers, and more (check the current docs for the method list) |
| Branding | Company sign-in page | Fully branded, per-app experiences |
| Typical apps | Microsoft 365, internal tools, admin portals | Your product's web and mobile apps |
| Licensing | Per user (P1, P2, Governance) | Usage-based, by monthly active users (check current pricing) |

**Azure AD B2C** is the previous CIAM product. Its **end of sale for new customers was 1 May 2025**, and Microsoft supports it until **at least May 2030** with no new features. Existing B2C tenants keep working; new CIAM work goes to External ID. If you inherited B2C custom policies (the XML "Identity Experience Framework"), plan the migration as a project, not a weekend: map each user journey, decide how passwords migrate (often just-in-time migration on next sign-in), and check which custom-policy features have an External ID equivalent.

> **Aha!** "External ID" is also the umbrella name for **B2B collaboration** inside a workforce tenant. When someone says "use External ID", ask: "in an *external tenant* for customers, or as *B2B guests* in our workforce tenant?" They're different products with different blast radii.

VaultPay's target topology has three tenants:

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

*Staff in one city, customers in another, and the multi-tenant registration in a small publisher tenant so app ownership isn't tangled with the staff directory.*

The **app publisher tenant** is a design choice, not a requirement. Many ISVs register multi-tenant apps in their workforce tenant. VaultPay chose a separate tenant because the people who can edit a multi-tenant app's redirect URIs and credentials can affect *every customer tenant* that consented to it; Aniket wanted that set of people to be five named engineers behind PIM, not anyone with the Application Developer role in a 380-person directory.

#### Worked example: a café owner signs up after the split

1. The owner opens the merchant portal and chooses "Create account". The page is VaultPay-branded and served by the external tenant's user flow.
2. They enter their email, receive a one-time passcode, set a password and register an authenticator.
3. The external tenant creates their user, and VaultPay's onboarding API links that user (`tid` plus `oid` of the external tenant) to a new merchant record.
4. Nothing appears in the workforce tenant. No staff licence is consumed and no staff policy applies.

> **Boundary check:** an external tenant removes customers from your workforce directory; it doesn't remove customer-identity work. Fraudulent sign-ups, account recovery, data deletion requests and migrating 40,900 existing users remain your projects.

**Edge cases and exceptions:**

- **Same person, both cities.** A VaultPay employee who also runs a small shop is a staff user *and* a merchant user. That's correct: two identities, two sets of rights, never linked by email.
- **A different issuer and host.** External tenant tokens come from a `ciamlogin.com` authority, so an API that only trusts the workforce issuer rejects them. Configure each authentication scheme with its own authority.
- **B2C custom policies with no direct equivalent.** Some Identity Experience Framework journeys don't map one-to-one. Inventory them before promising a migration date.

> **Mini-challenge:** Shobha asks whether the 40,900 merchant users could just be converted from members to guests in the workforce tenant, "since guests see less". What do you say?

<details><summary>Answer</summary>

It shrinks one symptom and keeps the disease. Guests still live in the staff directory, still appear in access reviews and licence counts, still get swept into staff Conditional Access and its exclusions, and still need the staff tenant's admins to manage them. And B2B collaboration is designed for partners working inside your tools, not self-service customers. Move them to an external tenant.

</details>

> 🔗 **Deep dive:** whether to build customer identity yourself or buy it is an architecture decision with a scorecard in [Template 2: weighted build-vs-buy scorecard, customer identity](#ea-build-buy/h-template-2-weighted-build-vs-buy-scorecard-customer-identity) in the Enterprise Architecture track.

### App registrations vs enterprise apps

**In plain English:** an app has one master definition, kept by whoever built it, and a local copy in every organisation that uses it. The master says what the app *can* ask for; each local copy records what that organisation *allowed*.

When you "register an app" in Entra, two objects come into existence:

- The **application object**: the global definition. It holds the redirect URIs, the credentials (certificates, secrets, federated credentials), the **app roles** it defines, the **scopes** it exposes, and the API permissions it *requests*. It exists **once**, in the home tenant. Its `appId` (also called the client ID) is the same everywhere.
- The **service principal**: the local representative of that app in a particular tenant. It's created in the home tenant straight away and in any other tenant when a user or admin there **consents**. It holds what *that tenant* decided: which permissions were granted, which users and groups are **assigned** to which app roles, whether "assignment required" is on, which Conditional Access policies target it, and its sign-in logs. The portal calls it an **enterprise application**.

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

*One application object, many service principals. Definitions live on the application; decisions about who may use it live on each tenant's service principal.*

The analogy: the application object is the **franchise manual** for a coffee chain. Each tenant that lets the chain open a shop gets a **local shop** (the service principal), with its own staff rota (role assignments), opening hours (Conditional Access) and landlord's rules (consent). Changing the manual changes every shop; closing one shop doesn't affect the others.

Two practical consequences:

- **To block an app in your tenant, disable or delete its service principal**, not the application object (which you may not own).
- **App role assignments are per tenant.** Assigning Revati the `Invoices.Approver` role in the workforce tenant gives her nothing in a customer's tenant, and vice versa.

#### Worked example: a garden-centre chain onboards, then pauses

The chain's Entra admin approves the merchant API through admin consent. Entra creates a service principal for `api://vaultpay-merchant-api` in the chain's tenant and records the grant there. Six months later the chain pauses its contract. Its admin disables that service principal: staff in the chain can no longer get tokens for VaultPay, and nothing changes for any other merchant. VaultPay, for its part, marks the tenant suspended in its registry. Two independent switches, one on each side.

> **Boundary check:** you control the application object; each customer controls its own service principal. You can't see or change a customer's assignments, consent or Conditional Access. If you delete the application object, existing service principals elsewhere stop working, but you can't clean them up for the customer.

**Edge cases and exceptions:**

- **"Assignment required" is off by default.** With it off, any user in the tenant can sign in, and those with no app role simply get no `roles` claim. Turn it on for internal apps, so access starts from an explicit list.
- **Credentials belong on the application object.** Secrets and certificates added there work in every tenant. That's why the publisher tenant has five PIM-only owners.
- **New permissions need new consent.** Adding a permission to the registration doesn't update grants already given. Customers must consent again, so plan permission changes like a release.

### Single-tenant vs multi-tenant, and why `tid` matters

**In plain English:** a multi-tenant app lets people from other organisations sign in with their own company accounts. Entra proves who they are *in their own organisation*. Whether that organisation is one of your customers is a question only your records can answer.

**The everyday analogy:** a members' club accepts any government-issued photo ID at the door. A genuine passport proves the holder's name; it doesn't put them on the members' list. The `tid` registry check is the members' list.

The **sign-in audience** of an app registration decides which tenants can get tokens for it:

| Audience setting | Who can sign in | Authority to use |
|---|---|---|
| Single tenant | Only accounts in the home tenant (plus its B2B guests) | `https://login.microsoftonline.com/{home-tenant-id}` |
| Multi-tenant (any organisational directory) | Accounts from any Entra tenant, once that tenant consents | `https://login.microsoftonline.com/organizations` |
| Multi-tenant plus personal Microsoft accounts | As above, plus consumer Microsoft accounts | `https://login.microsoftonline.com/common` |

For a single-tenant API, issuer validation is easy: the only valid issuer is `https://login.microsoftonline.com/{home-tenant-id}/v2.0`. For a multi-tenant API there's no single issuer. Every customer tenant has its own, built from the same template:

```text
https://login.microsoftonline.com/{tenantid}/v2.0
```

Microsoft.Identity.Web handles this by default with an **issuer validator that checks the token's `iss` is consistent with the token's own `tid`**. That stops a token from tenant A pretending to be from tenant B. It **does not** check that tenant A is a VaultPay customer. That's a business fact only you know, so the check belongs in your code (or your gateway), against your own tenant registry.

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

*The library proves the token is genuine. Only your tenant registry can prove the tenant is a customer.*

The second half of the Tuesday bug was the **user key**. Rules for identifying a user from an Entra token:

- The **stable, unique user key is `tid` plus `oid`** (or `sub`, which is pairwise per application). Store both.
- `email`, `preferred_username`, `upn` and `name` are **display hints**. They can change, can be set by a tenant administrator, and in some configurations aren't verified. Never authorise from them, and never use them to link an external account to an existing VaultPay user.

> **Watch out!** A user from tenant A and a user from tenant B can have the same `oid` value only by astronomical coincidence, but they *can* have the same email address. The pair (`tid`, `oid`) is the identity. Anything else is a label.

#### Worked example: Tuesday's token, checked properly

| Check | The tester's token | Result |
|---|---|---|
| Signature against Entra's keys | Genuine | Pass |
| `aud` is the merchant API | Yes | Pass |
| `iss` consistent with `tid` | Yes, the tester's own tenant | Pass |
| `tid` in the tenant registry, status active | Unknown tenant | **Fail: 401** |
| User key | (`tid`, `oid`) of the tester; `email` ignored | Never reached |

Three green checks and one red is the normal shape of an attack on a multi-tenant API: everything the library verifies is genuinely fine.

> **Boundary check:** the registry check proves the tenant is a customer, not that this user may see this invoice. Object-level authorisation still runs after the resource is loaded. And a cached registry answer is stale for as long as the cache lives, so offboarding must evict the entry, not wait.

**Edge cases and exceptions:**

- **Guests inside a customer's tenant.** A B2B guest of the garden-centre chain signs in to the chain's tenant, so the token's `tid` is the chain's. That's correct: the customer's admin invited them. Your registry treats them as the chain's user.
- **Personal Microsoft accounts.** An app on the `common` audience also accepts consumer accounts, which all share one fixed tenant ID. Never register that tenant ID as a customer.
- **A customer moves to a new tenant.** After a merger the merchant's users arrive with a new `tid` and new `oid` values. Treat it as re-onboarding plus a mapping exercise, never as "match them by email".

### Consent: user consent, admin consent and the consent phish

**In plain English:** consent is the moment someone says "yes, this app may act for me" or, for an admin, "for everyone here". Whatever is approved is recorded in that tenant and stays until someone removes it.

**The everyday analogy:** giving a valet your car key. The valet key starts the car and opens the door, but not the boot or the glovebox. Consent is you handing over a key, and the scopes are which locks it opens. Admin consent is the building manager handing a key to every resident's flat at once, which is why it needs a manager.

Before an app can call an API on a user's behalf, someone must **consent** to the permissions it requests. Consent is recorded on the service principal in that tenant.

- **Delegated permissions (scopes)** let an app act *as the signed-in user*, never with more access than the user has. Low-risk ones can be consented by users themselves, if the tenant's policy allows it.
- **Application permissions (app roles for apps)** let an app act *as itself*, with no user. They **always need admin consent**.
- **Admin consent** grants permissions for the whole tenant. It's how an enterprise merchant onboards to VaultPay: their Entra administrator approves the merchant API once, and their staff can then sign in.

The admin consent onboarding flow for a new enterprise merchant:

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

*The registry binding is the important step: a tenant becomes a customer only when a consent comes back with a state value VaultPay issued to a known merchant.*

The consent model has a well-known abuse: **illicit consent grants** (consent phishing). An attacker registers a multi-tenant app called "VaultPay Invoice Viewer" with a convincing logo, sends a link, and a user clicks "Accept", granting it `Mail.Read` and `Files.Read.All` on their behalf. No password is stolen; MFA doesn't help, because the user really did sign in and really did consent. The defences, all in the workforce tenant:

- restrict user consent to **verified publishers** and **low-risk permissions** you've classified, or turn user consent off;
- turn on the **admin consent workflow** so users can request an app and an admin reviews it;
- review existing grants regularly (there are scripts and Defender for Cloud Apps policies for this; check the current tooling);
- for VaultPay's own multi-tenant app, become a **verified publisher** so customers' users see the blue badge and policies can allow it.

#### Worked example: the consent phish, before and after

An email reaches a VaultPay finance analyst: "Your invoice viewer needs reauthorising." The link opens a genuine Microsoft consent screen for "VaultPay Invoice Viewer", an attacker's multi-tenant app asking for `Mail.Read` and `Files.Read.All`.

- **Month 1:** user consent is open. The analyst clicks Accept. The attacker's app now reads their mailbox with a refresh token, and MFA never came into it.
- **After the fix:** user consent is limited to verified publishers and low-risk permissions. The screen says "Need admin approval" and offers a request form. The request reaches Aniket's team, who see an unverified publisher asking for mail access and decline it.

> **Boundary check:** restricting consent stops *new* grants. It does nothing about grants already given, and it doesn't stop an admin from approving something harmful. Review existing grants, and treat the admin consent queue as a security control with an owner.

**Edge cases and exceptions:**

- **`.default` asks for everything.** A request for the `.default` scope asks for every permission configured on the registration. That suits admin consent onboarding; for interactive users, request specific scopes so the consent screen is honest.
- **Removing consent doesn't kill issued tokens.** Revoking a grant stops new tokens, but an access token already issued lives until it expires. Revoke the user's sessions too if the app is hostile.

### Scopes, app roles and groups: three different questions

**In plain English:** a token can carry three kinds of permission-looking strings. One limits the app the user is using, one says what the user is in your application, and one just lists directory groups. Confusing them is how "the app may read invoices" turns into "this user may read every invoice".

**The everyday analogy:** a hotel. The valet key you hand over limits what the *valet* may do with your car (scope). Your room key says what *you* may open (app role). Your loyalty tier is a fact about you that the hotel may or may not use (group). A valet with a key isn't a guest, and a gold-tier member doesn't get every room.

This is where most Entra designs go wrong, because all three end up as strings in the token and all three can drive an `[Authorize]` attribute.

| | Scope (`scp`) | App role (`roles`) | Group (`groups`) |
|---|---|---|---|
| Question it answers | What may **this client app** do for this user? | What is **this user or app** allowed to be in this API? | Which directory groups is the user in? |
| Defined by | The API's app registration ("Expose an API") | The API's app registration ("App roles") | The directory, for many purposes |
| Granted by | Consent (user or admin) | Assignment on the service principal (to users, groups or apps) | Group membership |
| Example | `invoices.read` | `Invoices.Approver` | `sg-finance-ops-uk` |
| Appears for app-only tokens? | No | Yes, as application permissions | Not usefully |
| Good for | Limiting what a client (SPA, mobile app) can ask for | Coarse business roles in one application | Feeding role assignments, not checks in code |

The rules VaultPay adopted:

1. **Every API checks a scope (for delegated tokens) or an app role (for app-only tokens) at the door.** A token with neither shouldn't get past the authentication middleware. This is what stops a token minted for some other client and API from being replayed here.
2. **Business roles are app roles, assigned to groups.** The code checks `roles` contains `Invoices.Approver`. Aniket assigns the role to the `sg-finance-approvers-uk` group on the service principal. The code never sees group IDs.
3. **Roles are coarse.** "Approver" yes; "Approver for UK invoices under £5,000" no. The *conditions* belong in ABAC policy, and the *object relationships* in ReBAC (later in this chapter).
4. **Groups in tokens are a last resort**, and if used, filtered to groups assigned to the application.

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

*Each layer answers a narrower question. The scope limits the client, the role limits the user, ABAC limits the conditions and ReBAC limits the object.*

> **Aha!** A scope is about the *app*, not the user. If the VaultPay mobile app is granted `invoices.read` and a junior bookkeeper signs in, the token carries `scp: invoices.read` because the *app* may read invoices for users. Whether *this user* may read *this invoice* is still your API's job. Treating `scp` as user authorisation is the most common Entra mistake in code review.

#### Worked example: three tokens arrive at the merchant API

| Caller | `scp` | `roles` | What the API decides |
|---|---|---|---|
| A bookkeeper in the mobile app | `invoices.read` | `Merchant.Viewer` | Read: allowed at the door, then the object check runs |
| The same bookkeeper trying to approve | `invoices.read` | `Merchant.Viewer` | Approve: 403, no `invoices.write` scope and no approver role |
| The nightly reconciliation job | none | `Invoices.Reconcile.All` | Reconcile endpoint only; user endpoints reject it |

> **Boundary check:** app roles are coarse by design. They can't say "only invoices under the user's limit" or "only this merchant's ledger"; that's ABAC and ReBAC. Roles also change only when someone reassigns them, so they're poor at short-lived access such as a four-hour support case.

**Edge cases and exceptions:**

- **Nested groups don't pass on app roles.** Assigning a role to a group covers its direct members only. Members of a group *inside* that group get nothing. Flatten the groups you assign, or use dynamic groups.
- **No assignment, no claim.** A user with no role assignment gets a token with no `roles` claim at all, so `roles` being absent is normal and must mean "no role", never an error to ignore.
- **Role values are API contracts.** Renaming `Invoices.Approver` silently locks out every approver whose code still checks the old string. Add the new value, migrate, then retire the old one.

> **Mini-challenge:** A developer writes `[Authorize(Roles = "invoices.read")]` on an endpoint. In testing it always returns 403, even for viewers. What's wrong, and what did they mean?

<details><summary>Answer</summary>

`invoices.read` is a scope, carried in `scp`, not in `roles`, so the role check never matches. They meant two separate checks: the scope `invoices.read` (the client may read invoices) and a role such as `Merchant.Viewer` (this user may). The `Invoices.Read` policy in the implementation section does exactly that.

</details>

### Group overage and token bloat

**In plain English:** a token can only carry so many group IDs. Past the limit it carries none, just a note saying "ask Microsoft Graph", and code that doesn't read the note gets the wrong answer.

**The everyday analogy:** checking in a suitcase that's over the weight limit. The airline doesn't quietly remove some of your clothes; it hands you a ticket saying "collect the rest at the desk". An overage token is that ticket, and code that never goes to the desk travels with an empty case.

If you configure an app to emit group claims, Entra puts the user's group object IDs in the token. Tokens travel in HTTP headers, and headers have limits, so Entra caps them. For JWTs the documented limit is **200 groups**; for SAML it's 150 (check the current docs, the numbers have been stable for years). Past the limit, the token doesn't contain a truncated list. It contains **no groups**, plus an **overage indicator**: a `_claim_names` and `_claim_sources` pair pointing at Microsoft Graph.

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

*Overage is not an error. It's a different shape of token, and code that only reads the `groups` claim fails open or closed depending on luck.*

The better fixes, in order:

1. **Don't use groups in tokens.** Use app roles assigned to groups. The `roles` claim only contains roles *for this application*, so it rarely overflows.
2. If you must, set the group claim option to **"groups assigned to the application"** so only relevant groups are emitted.
3. If you still might overflow, handle overage explicitly by calling Graph (with caching), and **fail closed**.

Token bloat has a cost beyond overage: a 12 KB token on every API call, through every gateway and log line, adds latency and storage and occasionally hits a proxy's header-size limit with a confusing 431 or 400 error.

Wednesday's support engineer, replayed: 260 groups, so their token arrives with no `groups` claim and an overage pointer. The admin app read "no groups" as "no permissions" for three months, which failed closed by luck. Had the code granted something to users *without* a group (a "default" tier, say), the same bug would have failed open. After the move to app roles, the same engineer's token carries two roles and is a fraction of the size.

> **Boundary check:** handling overage with a Graph call adds latency, a dependency and a permission your API must hold. It fixes correctness, not design. App roles are the real fix.

**Edge cases and exceptions:**

- **SAML apps overflow sooner.** The limit for SAML tokens is lower than for JWTs, so a user can work in one app and lose groups in another.
- **Overage appears suddenly.** A reorganisation that adds everyone to ten new groups can push hundreds of users over the limit on one Monday. Alert on tokens carrying the overage indicator.

### Conditional Access: the sign-in policy engine

**Conditional Access (CA)** is Entra's policy engine for token issuance. Every time Entra is about to issue a token, it evaluates the policies that apply and returns one of three answers: **block**, **grant** (perhaps after extra requirements are met), or **grant with session controls**. Think of it as an airport security lane that looks at the passenger, the ticket, the bag and the threat level before deciding which checks to run.

**In plain English:** Conditional Access is a set of if-then rules Entra runs every time it's about to hand out a token: if this person, for this app, from this device and place, at this risk level, then block, allow, or allow only after an extra check.

A policy has three parts:

- **Assignments (the "if")**: which users or workload identities, which target resources (apps), and which **conditions**: user risk, sign-in risk, device platform, location, client app type, and filters on devices or apps.
- **Grant controls (the "then")**: block, or require one or more of MFA, an **authentication strength**, a compliant or hybrid-joined device, an approved client app, a password change, or terms of use.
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

*Conditional Access runs when tokens are issued, not on every API call. The access token is a sealed envelope of decisions made at that moment.*

That last point is the important limit. Once a one-hour access token is issued, a normal resource API has no idea that the user's device fell out of compliance ten minutes later. That's the gap **CAE** narrows, for resources that support it.

#### Worked example: three sign-ins to the admin app on one morning

| Who and where | What CA evaluates | Outcome |
|---|---|---|
| Revati, compliant laptop, passkey | Phishing-resistant strength met, device compliant | Token issued, no prompt |
| A contractor, personal laptop | Device not compliant | Blocked; told to use Windows 365 |
| An attacker with a phished password, unfamiliar country | High sign-in risk, no passkey | Blocked before MFA is even offered |

> **Boundary check:** Conditional Access decides at token issuance. It doesn't inspect each API call, it can't see what the user does with a valid token, and policies for workload identities need separate licensing. A policy that's misconfigured fails silently; the sign-in logs and report-only mode are the only way to know what it really does.

VaultPay's staff CA baseline (the full table is in the templates section):

1. Block legacy authentication for everyone.
2. Require **phishing-resistant MFA** for all admin roles and all access to production management planes.
3. Require MFA for all staff, everywhere.
4. Require a **compliant device** for the admin React app and internal APIs.
5. Block sign-in at high sign-in risk; require secure password change at high user risk (needs ID Protection licensing).
6. Separate, narrowly scoped policies for **workload identities** (service principals), for example allowing them only from known IP ranges (needs Workload Identities Premium; check the current licensing).
7. Two **break-glass accounts**, excluded from every policy, using FIDO2 keys kept in a safe, with an alert on any sign-in.

**Edge cases and exceptions:**

- **Break-glass accounts must be excluded everywhere.** A new policy built for "all users" includes them unless excluded. Reference one exclusion group in every policy and alert when a policy omits it.
- **Policies combine; they don't override.** When several policies apply, all their grant controls must be met, and any block wins. A narrowly scoped "allow" policy can't undo a broad block.
- **Report-only can still affect users.** On some platforms a report-only device-compliance policy can prompt for a certificate. Warn the pilot group first.

> **Watch out!** Exclusions are where CA policies go to die. The Month 1 "6,000 merchants" exclusion group also contained two contractors, who were therefore exempt from the legacy-auth block. Every exclusion should be a named group with an owner, an expiry and an access review. And the real fix for that one was moving customers out of the tenant.

### MFA, authentication strengths and phishing-resistant methods

"MFA" isn't one thing. An SMS code and a FIDO2 passkey are both "second factors", but only one of them survives a convincing fake sign-in page. An attacker running an **adversary-in-the-middle (AiTM)** proxy relays the user's password *and* their SMS or app code to the real Entra sign-in page in real time, then steals the session cookie. The user did MFA. The attacker still got in.

**Phishing-resistant** methods defeat this because the cryptographic proof is **bound to the origin** (the real domain). A passkey registered for `login.microsoftonline.com` simply won't produce a signature for `login-microsoftonline.example`. The methods Entra treats as phishing-resistant:

- **Passkeys (FIDO2)**: hardware security keys, and device-bound passkeys in Microsoft Authenticator (check the current docs for synced-passkey support and policy options);
- **Windows Hello for Business**;
- **Certificate-based authentication** configured as multi-factor (smart cards, derived credentials).

**The everyday analogy:** an SMS code is a password you whisper to the person at the door. If the door is a fake, they whisper it to the real door a second later. A passkey is a key cut for one lock only; it doesn't even turn in the fake one.

**Authentication strengths** let a CA policy require a *class* of methods rather than "any MFA". Entra has built-in strengths for MFA, passwordless MFA and phishing-resistant MFA, and you can define custom ones.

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

*The top-left quadrant is where you want staff: methods that are both easy and phishing-resistant. SMS sits in the worst place, slower than push and barely harder to phish.*

For **merchants** in the external tenant, VaultPay can't mandate hardware keys for a café owner. The external tenant gets email one-time passcodes or passwords plus MFA as the floor, passkeys offered and encouraged, and risk-based step-up for sensitive actions (adding a payout bank account always triggers a fresh MFA). Check the current External ID docs for which MFA and passkey options external tenants support; it has been expanding.

#### Worked example: one phishing email, two outcomes

Usha receives a convincing "your evidence portal session expired" email linking to a proxy that mirrors the Entra sign-in page.

- **With SMS MFA:** she types her password; the proxy relays it. She types the SMS code; the proxy relays that too, and keeps the session cookie. The attacker is signed in as Usha.
- **With a passkey:** she types her username. Her browser asks the authenticator for a passkey for the proxy's domain. There isn't one, so nothing is signed and the proxy has nothing to relay. The page simply fails.

> **Boundary check:** phishing-resistant sign-in protects the sign-in, not what happens after. A stolen session cookie or token from malware on the device is still a stolen session. And the strongest method is only as strong as the weakest way to *register* or *recover* one.

**Edge cases and exceptions:**

- **Registration is the soft spot.** If anyone can add a new passkey after signing in with only a password and SMS, an attacker phishes that weaker sign-in and registers their own key. Require a strong method, or a Temporary Access Pass issued by the service desk, to register.
- **Lost keys at 08:00 on fieldwork day.** Plan recovery: a second registered key, a verified service-desk process and a short-lived Temporary Access Pass, never "turn MFA off for today".

> **Mini-challenge:** A support engineer says, "We already have MFA with number matching on push, so we're phishing-resistant." Are they right?

<details><summary>Answer</summary>

No. Number matching defeats MFA fatigue (blindly approving pushes), but an adversary-in-the-middle proxy can show the user the number from the real sign-in, and the user approves it believing they're signing in normally. It's better than plain push, but Entra doesn't count it as phishing-resistant. Passkeys, Windows Hello for Business and certificate-based authentication are bound to the real origin.

</details>

> 🔗 **Deep dive:** NIST SP 800-63B rev 4 sets the password rules VaultPay uses where passwords remain (15 characters minimum when used alone, 8 as part of MFA, no composition rules, no forced rotation). The details, and how to store passwords you can't avoid holding, are in [Chapter 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api).

### Continuous Access Evaluation

**The everyday analogy:** a day ticket at a theme park is valid until closing. Without CAE, a cancelled ticket still works at every ride until the end of the day. With CAE, the rides that subscribe to the park's cancellation list check it and turn you away within minutes. Rides that don't subscribe still let you on.

Access tokens are bearer tokens with a lifetime. Revoking them early is hard because the resource never calls home. **Continuous Access Evaluation (CAE)** is Microsoft's answer: the resource subscribes to **critical events** from Entra and re-checks policy on its side, so it can reject a still-valid token.

What CAE does, per the current Microsoft Learn page:

- **Critical events** that trigger near-real-time revocation: the user is disabled or deleted, their password is changed or reset, MFA is enabled for the user, an admin explicitly revokes their refresh tokens, and high user risk is detected by ID Protection.
- **Resource providers** that implement it: Exchange Online, SharePoint Online and Teams, plus Microsoft Graph for Conditional Access sync.
- **Location policy enforcement**: CAE-capable resources can re-evaluate IP-based named locations. IP enforcement is instant; event propagation can take **up to 15 minutes**. Only **IP-based** named locations are supported, and if a tenant's location policies exceed **5,000 IP ranges**, CAE falls back to a 1-hour token.
- **Longer tokens**: because the resource can revoke them, CAE-aware sessions can receive access tokens valid for **up to 28 hours**.
- **Limits**: **Strict Location Enforcement** is still public preview, and **guest users aren't supported**.

When a CAE resource rejects a token, it returns a **claims challenge**, and the client must go back to Entra for a new token that satisfies it:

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

*A claims challenge is a 401 that carries instructions. Clients must declare they can handle it (the `cp1` client capability) or the resource won't issue long-lived CAE tokens to them.*

**Can VaultPay's own APIs use CAE?** Partly. An API you build can opt in to receiving CAE-enabled tokens and can emit claims challenges for its own reasons (for example, requiring a step-up authentication context for a payout). Microsoft documents this for custom APIs with Microsoft.Identity.Web, but your API doesn't receive Entra's critical-event stream the way Exchange does. Check the current docs before designing around it. For VaultPay's own APIs, the practical controls are short access-token lifetimes for high-risk operations, **authentication context** step-up, and a server-side session store the BFF can kill (see [Chapter 2](#sec-oauth-flows)).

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

*With CAE, a token's life can end in three ways: natural expiry, a claims challenge the user satisfies, or revocation. Without CAE, only the first exists until expiry.*

#### Worked example: a leaver at 17:00

A contractor's engagement ends; their account is disabled at 17:00 (illustrative times).

| Resource | Without CAE | With CAE |
|---|---|---|
| Microsoft Graph and Teams | Access token works until it expires, up to about an hour | Rejected after the critical event propagates (Microsoft documents up to 15 minutes) |
| VaultPay's admin API | Works until token expiry | Still works until expiry: VaultPay's API doesn't receive Entra's critical events |
| Any refresh after 17:00 | Fails: the account is disabled | Fails |

That middle row is why VaultPay keeps high-risk admin tokens short-lived and holds sessions in a BFF it can kill.

> **Boundary check:** CAE shortens the revocation gap only on resources that implement it, only for the listed critical events, and not for guests. It also gives *longer* tokens to CAE-capable clients, so a resource that doesn't enforce CAE but receives such a token gets the long lifetime without the revocation.

**Edge cases and exceptions:**

- **Split-tunnel VPNs and different egress IPs.** If Entra and the resource see a user coming from different IP addresses, location enforcement can reject a legitimate user. Check the current docs on IP address variation before enforcing location policies with CAE.
- **Clients must say they can cope.** Only clients that declare the `cp1` capability receive CAE tokens and handle claims challenges. Older clients get ordinary short tokens.

> **Mini-challenge:** Mukund wants staff access to Microsoft 365 cut "within minutes" when a laptop is reported stolen. With CAE on, which action should the runbook trigger: disabling the device in Intune, or revoking the user's sessions?

<details><summary>Answer</summary>

Revoking the user's refresh tokens (sessions) is one of CAE's listed critical events, so CAE-capable resources such as Exchange Online, SharePoint Online and Teams act on it in near real time. A device compliance change isn't in the critical-event list, so it takes effect when tokens are next issued. Do both, but revoke sessions first, and remember the user then has to sign in again on their other devices.

</details>

### Authorisation models: RBAC, ABAC and ReBAC

Authentication and Conditional Access got the right person, on a healthy device, to the API with a valid token. Now the API must decide whether **this user** may do **this action** on **this invoice**. There are three families of model, and the clearest way to compare them is to model one question three ways.

**In plain English:** RBAC asks "what job do you have?", ABAC asks "do the facts about you, the thing and the moment satisfy the rule?", and ReBAC asks "how are you connected to this thing?".

**The everyday analogy:** a gym. "Members may use the pool" is RBAC. "Off-peak members may use it only before 16:00" is ABAC. "A member's guest may use it while the member is signed in" is ReBAC: the access exists only because of a relationship.

**The question:** can user U see invoice INV-88231?

**The facts:** INV-88231 belongs to merchant M-1042 (a café chain), is in ledger L-UK-2026, has an amount of £4,200, and is in region UK. U might be a café employee, an approver, a VaultPay support agent, or a member of an accounting firm with an engagement.

#### RBAC: who you are

**Role-based access control** assigns permissions to roles and roles to people. "Merchant Viewer can read invoices." It's simple to explain, simple to audit, and maps directly to Entra app roles.

Pure RBAC answers "can U read invoices?", not "can U read *this* invoice?". To scope it, you combine role with **scope**, exactly as Azure RBAC does (role + principal + scope = assignment). The trap is encoding the scope into the role name, which is how VaultPay got 212 roles: `Invoices.Read.Merchant1042`, `Invoices.Read.UK`, `Invoices.Approve.Under5k`. That's **role explosion**: the number of roles grows with the product of every dimension.

#### ABAC: who you are, what it is, and the circumstances

**Attribute-based access control** evaluates a **policy** over attributes of the subject, the resource, the action and the environment:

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

One policy replaces dozens of roles. The approver's limit and region become attributes rather than role names. ABAC is excellent for **conditions** (amount limits, regions, time windows, separation of duties) and for **tenant isolation** (the `merchantId` match is the BOLA fix written as policy).

ABAC's weakness is the question "who can see INV-88231?", which is hard to answer without evaluating the policy against every user, and **relationships that chain** (user is in a firm, firm has an engagement, engagement covers a ledger, ledger contains the invoice), which turn into attribute-fetching gymnastics.

**Azure ABAC** is Microsoft's implementation of conditions for Azure RBAC itself. You add a **condition** to a role assignment, for example "Storage Blob Data Reader, but only on blobs whose `merchant` index tag equals the principal's `merchantId` custom security attribute". It's available for a subset of data actions, mainly Azure Storage blobs and queues (check the current docs for the supported services and attributes). VaultPay uses it for receipt images in Blob Storage, as a second line behind the application's own checks.

#### ReBAC: how you're related to it

**Relationship-based access control** stores **relationships between objects** as tuples and answers access questions by walking the graph. The model popularised by Google's **Zanzibar** paper (2019) stores tuples like `invoice:INV-88231#ledger@ledger:L-UK-2026` and defines permissions as rewrites ("a viewer of an invoice is anyone who is a viewer of its ledger, or a member of its merchant with the viewer role"). Open-source systems in this style include **OpenFGA** (a CNCF project), SpiceDB and others; check each project's current status and features before choosing.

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

*The accountant feature is a graph. ReBAC stores it as tuples and answers "is there a path from this user to this invoice through allowed relations?"*

In ReBAC, "can U see INV-88231?" is true if any of these paths exist:

- U is a `member` of merchant M-1042 with the `viewer` relation, and M-1042 `owns` the ledger that `contains` the invoice;
- U is a `member` of firm F-77, F-77 holds an **active** engagement E-501 granted by M-1042, and E-501 `covers` ledger L-UK-2026;
- U was **directly shared** the invoice.

The win is that the question "who can see this invoice?" (and its reverse, "what can this user see?") becomes a graph query rather than a policy brute-force, which matters for audits and for UI listing. The costs are a new stateful service, the need to keep tuples in sync with your source of truth, and consistency questions (Zanzibar's "new enemy" problem: a revoked share must not be ignored because a stale replica answered).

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

*Same question, three shapes of answer: a label, a predicate, a path.*

| | RBAC | ABAC | ReBAC |
|---|---|---|---|
| Unit of decision | Role membership | Policy over attributes | Path in a relationship graph |
| Best at | Coarse capabilities, admin functions | Conditions, limits, tenant isolation | Sharing, hierarchies, delegation, "who can see X" |
| Audit question it answers easily | "Who has role R?" | "What does the policy say?" | "Who can see object X, and why?" |
| Failure mode | Role explosion | Policy sprawl, attribute freshness | Tuple drift, consistency, an extra service |
| Entra fit | App roles, Azure RBAC | Azure ABAC conditions on Storage; your own policy code | Not built in; an external service or your own tables |

VaultPay's answer is all three, layered: **app roles** for capabilities (`Invoices.Viewer`, `Invoices.Approver`, `Support.Agent`), **ABAC** in code for tenant isolation and limits, and **ReBAC** only for the sharing features (accountant engagements and direct shares), where relationships really are the domain.

> **Mini-challenge:** a VaultPay support agent needs to see a merchant's invoice to resolve a ticket. Which model should grant that, and what extra control do you add?
>
> <details><summary>Answer</summary>
>
> A role (`Support.Agent`) grants the *capability*, but it shouldn't grant standing access to every merchant's invoices. Model it as a time-boxed **relationship**: the ticket creates a `support_case` tuple linking the agent to merchant M-1042 for 4 hours, ideally after the merchant approves ("customer lockbox" style). Add ABAC conditions (agent's region, working hours) and log every access with the ticket ID. Standing "support can see everything" is exactly what an auditor will sample.
> </details>

> **Boundary check:** no model fixes a missing check. RBAC, ABAC and ReBAC all fail the same way if an endpoint never asks the question. And each adds a source of truth to keep correct: role assignments, attribute freshness or relationship tuples.

**Edge cases and exceptions:**

- **Stale attributes.** An approver's limit cut from £50,000 to £5,000 this morning still reads £50,000 if the limit was copied into a token claim at sign-in. Fetch fast-changing attributes at decision time, from a PIP.
- **Lists, not just single objects.** "Show me every invoice I can see" is a different query from "can I see this one". Checking each row against ReBAC is slow; use your ReBAC system's list API or a pre-filtered SQL query.
- **Revocation must win races.** An engagement that ends at 17:00 must stop access at 17:00, even if a replica is a few seconds behind. Use the consistency options for revocation-sensitive checks, as the code below does.

### Where decisions are made: PEP, PDP, PIP and PAP

The vocabulary comes from XACML, and it's useful even if you never touch XACML:

**The everyday analogy:** a nightclub. The bouncer at the door enforces (PEP). The manager's rulebook decides (PDP). The guest list and the ID scanner supply facts (PIP). The office where the owner writes the rules is the PAP.

- **Policy Enforcement Point (PEP)**: the place that intercepts the request and enforces the answer. In VaultPay: Azure API Management at the edge, ASP.NET Core authorisation middleware in each service.
- **Policy Decision Point (PDP)**: the component that evaluates policy and returns permit or deny. It can be in-process (an `IAuthorizationHandler`), a sidecar (Open Policy Agent), or a service (an OpenFGA-style check API).
- **Policy Information Point (PIP)**: where the PDP fetches attributes it doesn't have: the merchant ID of an invoice, the user's approval limit, the engagement status.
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

*Coarse checks at the edge, fine checks next to the data. The gateway can't do object-level checks because it doesn't know which merchant owns INV-88231.*

> **Aha!** BOLA (OWASP API1) exists because the PEP at the gateway can't see the object. Only code that has *loaded the invoice* knows its owner. That's why the fix for Revati's bug lives in a resource-based handler inside the service, and why "we validate tokens at APIM" is never a complete answer to "how do you prevent BOLA?". The exploit and the pen-test finding are walked through in [Chapter 7](#sec-owasp-web-api).

> **Boundary check:** splitting PEP and PDP adds a network call to every decision when the PDP is a service. That costs latency and creates a dependency that must fail closed, and caching decisions brings back the stale-answer problem. Keep the PDP in-process unless relationships really need a shared service.

**Edge cases and exceptions:**

- **The PDP is down.** Fail closed for reads of sensitive data, and show a clear "try again" rather than an empty list that looks like "you have no invoices".
- **Two PEPs disagree.** If APIM's issuer allow list says yes and the service's registry says no, the service wins. The gateway is a filter, never the final decision.

> **Mini-challenge:** To save a call, a developer moves the ReBAC check to APIM, passing the invoice ID from the URL. What breaks?

<details><summary>Answer</summary>

APIM sees the invoice ID the caller *typed*, not the invoice the service *loads*. Any endpoint that reaches an invoice another way (by a payment reference, through a batch, inside a ledger export) skips the check, and the gateway can't apply ABAC conditions such as amount or region because it never loads the row. Object-level decisions belong next to the data.

</details>

> 🔗 **Deep dive:** the gateway side (what APIM should and shouldn't do, and how tokens flow to each service) is in [Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services) and [Tokens in every service](#services-gateways/h-tokens-in-every-service) in the Services track, and the pattern itself in [Pattern: Gatekeeper](#dp-ops-security/h-pattern-gatekeeper) and [Pattern: Federated Identity](#dp-ops-security/h-pattern-federated-identity) in Design Patterns.

> 🔗 **Frontend implementation:** the SPA must *never* be the place that decides access; it only hides buttons. The Angular side (interceptors attaching tokens, route guards as UX, not security) is in [HTTP, interceptors and security](#ng-http/h-the-production-code), and the React admin tools' BFF and token handling in [Frontend security](#react-security/h-the-production-code).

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

## Boundaries, trade-offs and traps

### When to use it

- **Workforce tenant (Entra ID)** for anyone on VaultPay's payroll or under contract, and for partners who need to work *inside* VaultPay's tools (auditors, pen testers) as B2B guests with access reviews and expiry. Compliance trigger: SOC 2 CC6 logical access, PCI DSS requirement 7 and 8 for anyone touching the cardholder data environment.
- **External tenant (Entra External ID)** for every merchant user signing in to VaultPay products. Trust boundary: these users are customers, not personnel; they never see the staff directory.
- **Multi-tenant registration** only when a customer organisation brings its own Entra tenant and wants SSO with its own policies (its own MFA, its own joiner-mover-leaver). Pair it with a tenant registry and admin-consent onboarding.
- **App roles** for capabilities you'd put on a job description. **ABAC** for conditions and tenant isolation. **ReBAC** when users share objects with each other, or access flows through organisational relationships.
- **Phishing-resistant MFA** for every privileged role, every production management plane, and every staff member who can move money or change payout details.

### When NOT to use it

- **Don't put customers in the workforce tenant**, as members or as guests, "just for now". It's the single hardest identity mistake to unwind.
- **Don't start new CIAM work on Azure AD B2C.** End of sale was 1 May 2025. Existing tenants are supported to at least May 2030, which is a migration window, not a reason to build more.
- **Don't make an app multi-tenant because "we might need it".** Single-tenant apps have one issuer and no tenant registry to maintain. Change the audience when an enterprise customer actually needs SSO.
- **Don't reach for ReBAC for coarse permissions.** A Zanzibar-style service for "admins can do admin things" is over-engineering. If nobody shares objects and there's no hierarchy, roles plus an ABAC tenant check are enough.
- **Don't build your own policy language** before trying the `IAuthorizationHandler` model in ASP.NET Core. Most services need a dozen lines of C#, not a DSL.
- **Don't rely on Entra Permissions Management** for cloud entitlement management: it was **retired on 1 November 2025**, with CIEM capabilities moving into Defender for Cloud. Check the current Defender for Cloud docs for what's included.

### Hard boundaries and security traps

- **`tid` not validated.** Library issuer validation for multi-tenant apps proves the token is consistent, not that the tenant is yours. Check `tid` against your registry on every request (cache it).
- **Authorising on `email` or `upn`.** Mutable, sometimes unverified, and settable by any tenant's admin. Use `tid` + `oid`. Linking accounts by email across identity providers is a known account-takeover class.
- **Treating `scp` as user permission.** A scope limits the client app. The user check is a separate step.
- **Accepting tokens meant for another API.** Always validate `aud` equals your API's app ID URI or client ID. A Graph token presented to your API must fail.
- **App-only tokens on user endpoints.** A daemon with an application permission calling an endpoint written for users has no `oid` of a *user*; code that assumes one may skip checks. Require either `scp` or a specific app role per endpoint, explicitly.
- **Group overage.** Code that reads only the `groups` claim silently drops users with more than 200 groups. Prefer app roles; if not, handle overage and fail closed.
- **Token bloat.** Large tokens break proxies and fill logs. Roles over groups; optional claims only when needed.
- **Broad RBAC.** "Contributor at subscription" for a developer, or "Global Administrator" for the identity team every day, turns one phished session into a breach. Use PIM for just-in-time elevation; the Azure side is in [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll).
- **Consent phishing.** MFA doesn't stop a user from granting an evil app access. Restrict user consent and run the admin consent workflow.
- **CAE assumptions.** CAE doesn't cover guests, only supports IP-based named locations, and only applies to resources that implement it. Your own APIs don't get Entra's critical events for free.
- **Returning 403 vs 404.** For object-level denial, returning 404 avoids confirming that INV-88231 exists in another merchant. Be consistent, and log the real reason.
- **ReBAC "new enemy" problem.** If a share is revoked and a stale replica still says yes, you've leaked. Use the consistency tokens your ReBAC system offers (Zanzibar's "zookies", or the equivalent; check your product's docs) for revocation-sensitive checks.

> **How to choose:** put people in the tenant that matches their relationship to you (staff in the workforce tenant, customers in an external tenant). Check the scope or app role at the door, then the conditions with ABAC, and add ReBAC only when access really flows through sharing or organisational relationships. And in a multi-tenant API, never let a valid signature stand in for "this is a customer": always check `tid` and key every user on `tid` plus `oid`.

> **Mini-challenge:** A new feature lets a merchant admin give one employee read access to a single payout report for a week. Role, attribute or relationship?

<details><summary>Answer</summary>

A relationship: a direct share from the admin to one user on one object, with an expiry. A role would grant every payout report; an attribute could express the expiry but not "this report, shared by that admin". Model it as a ReBAC tuple with a condition on the end date, and log who shared it.

</details>

## Templates, policies and threat models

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
| User consent | Verified publishers and low-risk permissions only; admin consent workflow on | On, reviewed weekly by Aniket's team |
| Token claims | `roles` over `groups`; optional claims justified per app | Groups claim removed from every app |
| User key in every database | `tid` + `oid`, never email | Migration completed in month 2 |

### Template 2: multi-tenant token validation checklist

For every API that accepts tokens from more than one tenant. Tick each item in code review.

1. **Signature** validated against keys from the OpenID configuration of the authority, with key rollover handled by the library (cached, refreshed on unknown `kid`).
2. **`aud`** equals this API's app ID URI or client ID. Nothing else.
3. **`iss`** matches the v2.0 issuer template **and** is consistent with `tid`.
4. **`tid`** is in the tenant registry **and** the registry status is active (not suspended for non-payment or offboarding).
5. **`exp`** and **`nbf`** checked with a small clock skew (the default five minutes is generous; consider less for payment APIs).
6. **`scp`** (delegated) or **`roles`** (app-only) contains the permission this endpoint needs. Endpoints declare which they accept.
7. **`azp`** or **`appid`** (the client) is a client you expect for this endpoint, where it matters (for example, only the BFF may call the payout endpoint).
8. **User key** is (`tid`, `oid`). `email`, `upn`, `preferred_username` and `name` are display-only.
9. **Object-level check** runs after loading the resource: the resource's merchant maps to the caller's tenant.
10. **Failure responses** don't explain why: `401` with `invalid_token` for authentication failures, `403` or `404` for authorisation, and the detail goes to logs.

### Template 3: the VaultPay invoice authorisation matrix

This matrix is the contract between product, security and Revati's team. App roles are columns; conditions and relationships are spelled out.

| Action on an invoice | Merchant.Viewer | Merchant.Admin | Invoices.Approver | Accountant (ReBAC) | Support.Agent | Conditions (ABAC) |
|---|---|---|---|---|---|---|
| List own merchant's invoices | Yes | Yes | Yes | Only ledgers covered by an active engagement | Only with an open, approved support case | `tid` maps to the invoice's merchant, or relationship exists |
| View one invoice | Yes | Yes | Yes | Same as above | Same as above | Region allowed for the user |
| Create | No | Yes | Yes | No | No | Merchant not suspended |
| Approve | No | Up to merchant limit | Up to personal `approvalLimit` | No | No | `amount <= approvalLimit` and `createdBy != subject` |
| Export to CSV | No | Yes | No | Yes, for covered ledgers | No | Step-up MFA within the last 15 minutes |
| Delete | No | Draft only | No | No | No | `status == draft` |

### Template 4: Conditional Access baseline (staff)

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

Break-glass accounts are excluded from every policy, have FIDO2 keys, and trigger a Sentinel alert on any sign-in.

### Template 5: STRIDE for the identity plane

The full STRIDE method is in [Chapter 6](#sec-threat-modeling). This is the identity-plane table, filled in for VaultPay.

| Threat | Example at VaultPay | Control | Owner |
|---|---|---|---|
| **S**poofing | A user from an unknown tenant calls the merchant API with a valid token | `tid` registry check, admin-consent onboarding with `state` | Revati Dixit |
| **S**poofing | Account linking by email lets a foreign tenant user claim a merchant identity | Key on `tid` + `oid`; never link by email | Revati Dixit |
| **T**ampering | Someone edits the merchant API's redirect URIs to an attacker domain | Publisher tenant, PIM-only owners, audit alert on app changes | Aniket Pawar |
| **R**epudiation | "I never approved that £48,000 invoice" | Approval requires step-up; log `oid`, `tid`, `acrs`, auth time | Revati Dixit |
| **I**nformation disclosure | Member merchant users read the staff directory | Customers moved to an external tenant | Aniket Pawar |
| **I**nformation disclosure | 403 on another merchant's invoice confirms it exists | Return 404 for object-level denial | Revati Dixit |
| **D**enial of service | Group overage makes a 12 KB token that a proxy rejects | App roles instead of groups | Aniket Pawar |
| **E**levation of privilege | Consent phishing grants a malicious app mail access | User consent restricted, admin consent workflow | Aniket Pawar |
| **E**levation of privilege | Standing Global Administrator for three engineers | PIM, phishing-resistant MFA, access reviews | Mukund Saran |

## Microsoft Entra and Azure implementation

The code below is for .NET 8 or later with **Microsoft.Identity.Web 4.x** (the current major at the time of writing). Property names marked "shape only" should be checked against the current docs.

### 1. App roles and scopes on the API registration

Defined on the merchant API's **application object** (Manifest or Microsoft Graph). Shape only — check the docs for the current manifest format, which now follows the Microsoft Graph schema.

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

Note `requestedAccessTokenVersion: 2`: it makes Entra issue v2.0 tokens for this API, so the issuer and claim names match the validation code below.

### 2. Multi-tenant API configuration with issuer and tenant validation

`appsettings.json` (no secrets in it; the API only *validates* tokens):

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

- `GetTenantId()` and `GetObjectId()` are Microsoft.Identity.Web extension methods on `ClaimsPrincipal`; they handle both the short and long claim-type forms.
- `RequireScope` and `RequireScopeOrAppPermission` are Microsoft.Identity.Web policy-builder extensions. Check the exact overloads for your version.
- The **fallback policy** means a new endpoint someone forgets to annotate still requires a valid permission for *this* API. That's the default-deny the auditor will ask about.
- The registry lookup must be **cached** (a few minutes) and must **fail closed** if the registry is unavailable. Offboarding a tenant must evict its cache entry, or a suspended customer keeps working until the entry ages out.
- `FgaRelationshipChecker` takes an `HttpClient`, so it's registered as a **typed client** with `AddHttpClient`. Registering it as a plain singleton would fail at startup, because nothing else provides an `HttpClient`.
- For the external tenant's tokens (SME merchants) the API adds a **second authentication scheme** with that tenant's authority; each scheme validates its own issuer. Shape only — check the External ID docs for the current authority format (it uses a `ciamlogin.com` host).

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

This is where ABAC and the ReBAC call live. One handler, one place to review, one place to test.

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

Why this shape works:

- The controller never contains an `if (invoice.MerchantId == ...)`. If it did, the next endpoint would forget it. That's how the original BOLA bug happened.
- Every rule from the authorisation matrix maps to a line you can unit-test with a fake `ClaimsPrincipal` and a fake `Invoice`.
- Denials are logged with the `tid`/`oid` key, which is the evidence trail Usha needs for SOC 2.

> **Try this yourself:** write three xUnit tests for this handler: same merchant can view; a different merchant can't view (and no ReBAC relationship); an approver can't approve their own invoice. Then delete the separation-of-duties line and watch the third test fail. That's your regression net for the next refactor.

### 5. A ReBAC check sketch (OpenFGA-style)

An authorisation model in the OpenFGA DSL style. It's a sketch to show the shape; check the OpenFGA docs for the current syntax and features (conditions, for example, are how you'd express "engagement is active until a date").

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

Tuples written when things happen in the product (by the invoices and engagements services, through an outbox so they don't drift from the database):

```text
merchant:M-1042#admin@user:9f3c...:a71b...
ledger:L-UK-2026#owner@merchant:M-1042
accounting_firm:F-77#member@user:5d20...:0c4e...
engagement:E-501#firm@accounting_firm:F-77
engagement:E-501#granted_by@merchant:M-1042
ledger:L-UK-2026#covered_by@engagement:E-501
invoice:INV-88231#ledger@ledger:L-UK-2026
```

The C# side, kept behind an interface so the handler doesn't depend on a vendor SDK. Shape only — check the OpenFGA .NET SDK docs for current type names.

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

User keys in tuples are `tid:oid` pairs (shortened above). The store ID, the path and the consistency option are illustrative.

The FGA service itself runs inside VaultPay's network, authenticates callers with **managed identities** (no API keys; see [Chapter 4](#sec-managed-identity)), and is reachable only through a Private Endpoint ([Chapter 5](#sec-zero-trust)).

### 6. Azure ABAC: receipt images readable only within the merchant

Receipt images live in Blob Storage, each blob tagged `merchant=M-1042`. The receipts service reads them with its managed identity, which needs broad read. But the **merchant export job**, which runs per merchant with a dedicated identity, gets a role assignment with a **condition**. Shape only — check the docs for the exact condition syntax and supported attributes.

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

ABAC here is **defence in depth**: if the export job is ever tricked into requesting another merchant's receipt, Azure Storage itself returns 403.

### 7. APIM: validate at the edge with an explicit issuer allow list

Azure API Management is the first PEP. For the multi-tenant merchant API, it validates the token and checks the issuer against an allow list maintained by the onboarding process (as a named value or a policy fragment). Shape only — check the APIM policy reference.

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

For single-tenant internal APIs, the simpler `validate-azure-ad-token` policy (with `tenant-id`, `client-application-ids` and `audiences`) is the better choice. One timing trap: the issuer list is generated from the registry, so a newly onboarded merchant is rejected at the gateway until the policy is republished. Make onboarding publish the policy and wait for it, or the merchant's first sign-in fails.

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

Start every new CA policy in **report-only** mode (`enabledForReportingButNotEnforced`), watch the sign-in logs for a week, then enforce. Manage CA as code (Graph via a pipeline, or a Terraform provider for Entra) so changes go through review, like Azure Policy in [Azure Policy, RBAC and deployment stacks](#az-governance-policy).

When the payout API needs that context, it returns a claims challenge asking for `acrs` value `c1`, and the BFF sends the user back to Entra to step up. The flow mechanics are in [Chapter 2](#sec-oauth-flows).

### Security checklist

- [ ] Staff, customers and app publishing are in separate tenants; no customer accounts in the workforce tenant.
- [ ] No new CIAM work on Azure AD B2C; a dated migration plan exists for any B2C tenant.
- [ ] Every multi-tenant API checks `tid` against a registry of active customers, and caches the check.
- [ ] Every user record is keyed on `tid` + `oid`; no authorisation or account linking by email.
- [ ] Every API validates `aud`, and every endpoint requires a specific scope or app role (fallback policy is default-deny).
- [ ] App-only and delegated endpoints are declared explicitly; app-only tokens can't reach user endpoints by accident.
- [ ] Business roles are app roles assigned to groups; no `groups` claim in tokens, or overage is handled and fails closed.
- [ ] Object-level authorisation runs in a resource-based handler after loading the object; denial returns 404 and logs the reason.
- [ ] User consent is restricted; the admin consent workflow is on; existing grants are reviewed.
- [ ] VaultPay's multi-tenant app has a verified publisher.
- [ ] Phishing-resistant MFA is required for all admin roles and production management planes; break-glass accounts exist and alert.
- [ ] CA exclusions are named groups with owners, expiry and access reviews.
- [ ] CAE limits are understood (guests not covered, IP-based locations only); high-risk operations use authentication context step-up.
- [ ] Privileged directory and Azure roles are PIM-eligible, not permanent.
- [ ] App registration owners and credentials are reviewed quarterly; no client secrets in production registrations.

## War stories

> **War story:** *The admin who left, and the app that didn't.* An engineer at a mid-sized SaaS company registered a multi-tenant integration app in the workforce tenant, added a client secret "for testing", and left the company a year later. Their account was disabled; the app registration, its secret and its consents in 60 customer tenants were not, because nobody else was an owner. An internal audit found the secret in an old CI variable. **Lesson:** app registrations need at least two owners, owner reviews when people leave, and no secrets. Disabling a user doesn't disable what they built.

> **War story:** *The token that said "Global Reader".* A team built an internal dashboard that read the `wids` claim (directory role template IDs) and granted "admin" in the app if the user had *any* directory role. A helpdesk technician with the Password Administrator role became an admin of the finance dashboard. **Lesson:** directory roles are for administering Entra, not your app. Define app roles for your app and assign them deliberately.

> **War story:** *Report-only saved the weekend.* VaultPay's first draft of CA04 (compliant device for internal apps) targeted "all cloud apps" rather than the internal ones. In report-only mode, the sign-in logs showed it would have blocked every contractor's access to the HR system and the auditors' access to the evidence portal on the Monday Usha's fieldwork started. Aniket narrowed the target resources and enforced it a week later without an incident. **Lesson:** every CA policy starts in report-only, and someone reads the report.

## Interview corner

**Q1. What's the difference between an app registration and an enterprise application?**

An app registration is the **application object**: the global definition of the app (credentials, redirect URIs, app roles, exposed scopes, requested permissions), stored once in its home tenant. An enterprise application is a **service principal**: the app's local instance in a particular tenant, created when the app is used or consented there. Consent grants, user and group assignments to app roles, "assignment required", Conditional Access targeting and sign-in logs all live on the service principal. One application object can have service principals in thousands of tenants. To block an app in your tenant, you disable its service principal.

**Q2. You're building a multi-tenant SaaS API on Entra. Microsoft.Identity.Web validates the token. What else must you do?**

Microsoft.Identity.Web proves the token is genuine: signature, audience, lifetime, and that the issuer is consistent with the `tid` claim. It can't know which tenants are your customers. So: check `tid` against a registry of onboarded, active tenants (populated by an admin-consent onboarding flow with a `state` you issued); key every user on `tid` + `oid`, never email; check the scope or app role per endpoint; and do object-level checks that the resource belongs to the caller's tenant. Skipping the `tid` check lets anyone with any Entra tenant call you.

**Q3. Scopes, app roles and groups: when do you use each?**

A scope (`scp`) limits what a **client app** may do on the user's behalf; check it at the door for delegated calls. An app role (`roles`) says what a **user or app** is in your application; assign it to groups and check it for capabilities, and use application-type app roles for daemons. Groups are a directory construct; don't check them in code. Assign app roles to them instead, which avoids group overage (more than 200 groups in a JWT means no groups claim at all, just a pointer to Graph) and token bloat.

**Q4. RBAC, ABAC or ReBAC for "can this user see this invoice"?**

Usually a combination. RBAC answers the capability ("is this person an invoice viewer?") and is easy to audit, but encoding scope into role names causes role explosion. ABAC adds conditions over attributes: same merchant (which is the BOLA fix), amount under the approval limit, region, separation of duties. ReBAC answers questions where access flows through relationships: an accountant whose firm has an active engagement with the merchant covering this ledger. Use ReBAC only when sharing or hierarchies are real, because it adds a stateful service with consistency concerns. Whatever the model, enforce it in a resource-based handler after loading the object, not at the gateway.

**Q5. A user's account is disabled. How quickly do they lose access, and how would you make it faster?**

Without CAE, they keep any access token until it expires (typically around an hour) and can't refresh, so the window is up to the token lifetime. With CAE on supporting resources (Exchange Online, SharePoint Online, Teams, Microsoft Graph), disabling the user is a critical event: the resource rejects the token with a claims challenge, typically within minutes (Microsoft documents up to 15 minutes for event propagation). For your own APIs, shorten token lifetimes for sensitive operations, use authentication-context step-up, hold sessions server-side in a BFF so you can kill them, and check a revocation or account-status list for the highest-risk actions.

## Check your understanding

1. **Microsoft.Identity.Web has validated a multi-tenant token. Which check is still missing?**

<details><summary>Answer</summary>

That `tid` belongs to an onboarded, active customer, against your own registry. The library only proves `iss` is consistent with `tid`.

</details>

2. **What happens to a user in 260 groups if your app reads only the `groups` claim?**

<details><summary>Answer</summary>

Their token has no `groups` claim, just an overage pointer to Graph, so the app sees no groups at all. Use app roles assigned to groups instead.

</details>

3. **A user is disabled at 09:00. Until when can they use an ordinary one-hour access token against your own API?**

<details><summary>Answer</summary>

Until it expires, up to an hour. Your API doesn't receive Entra's critical events; CAE helps only on resources that implement it.

</details>

4. **Which would you choose for "approver may approve invoices up to their limit, but not their own": RBAC, ABAC or ReBAC?**

<details><summary>Answer</summary>

ABAC: a role grants the capability, and the amount and separation-of-duties conditions are attribute rules.

</details>

5. **Why return 404 rather than 403 when a user asks for another merchant's invoice?**

<details><summary>Answer</summary>

A 403 confirms the invoice exists. Return 404 consistently and log the real reason.

</details>

6. **Where do you block a third-party app in your tenant?**

<details><summary>Answer</summary>

On its service principal (the enterprise application), which your tenant owns. The application object belongs to the publisher.

</details>

## Key takeaways

1. **Staff and customers belong in different tenants.** Entra ID for the workforce, Entra External ID for customers. Azure AD B2C is end of sale (1 May 2025) and supported to at least May 2030: migrate, don't extend.
2. **Application object once, service principal per tenant.** Decisions about who can use an app live on the service principal in each tenant.
3. **Multi-tenant APIs must check `tid` against their own customer list.** A valid signature proves Entra issued the token, not that the tenant is yours.
4. **The identity key is `tid` + `oid`.** Email is a label.
5. **Scopes limit clients; app roles limit users; groups feed role assignments.** Avoid groups in tokens.
6. **Conditional Access decides at token issuance; CAE narrows the gap afterwards** for resources that support it. Phishing-resistant MFA is the target for staff.
7. **RBAC for capabilities, ABAC for conditions, ReBAC for relationships.** Enforce all of them next to the data, in one tested handler, and log denials.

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
