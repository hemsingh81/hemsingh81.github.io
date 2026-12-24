---
title: Interview bank · Tier 3, principal and architect scenarios
track: Security and Identity
date: 2026-12-02
summary: Eighteen principal-level security and identity scenarios, from OBO chains and multi-tenant isolation to signing-key compromise, ReBAC, PCI scope and a live payments threat model, each answered with VaultPay sequence diagrams, red flags and hard CISO follow-ups.
---

The phone rings in the middle of a meeting. You listen, you put it down, and now everybody looks at you. What do you say first? These eighteen scenarios put you in that chair. After them, you can design, decide and lead a response aloud, and name the price of your choice.

## Learning objectives

After reading this page, you'll be able to:

- Design sign-in, sessions and tenant isolation for a large product
- Plan identity migrations and key rotation without downtime
- Lead the response to a stolen key or a compromised library
- Stop a class of bug across many services
- Explain how to reduce audit scope and review another company

## In short

Tier 1 checked that you know what a JWT is. Tier 2 checked that you can choose the right OAuth flow and fix a BOLA bug. Tier 3 checks whether **you can be trusted with the security design of a whole company**: its identity system, its keys, its audit and its worst day.

These 18 questions (Q41 to Q58) are what a principal security architect, a staff (very senior) identity engineer or a cloud security architect gets. They come in a final interview, often with the CISO (head of security) in the room.

They are scenario questions. There is no single right answer, but some answers are clearly better than others. The difference is almost always **judgement**: what you choose not to build, what you do first, and how you would know you were wrong.

Every answer uses **VaultPay**, the fintech (financial technology company) from this track. It has an Angular single-page app, React admin tools, iOS and Android apps and 20 .NET microservices on Azure.
It faces a SOC 2 Type II and a PCI DSS audit. It has had three incidents: a leaked secret, a BOLA data leak and a messy identity setup.

The questions are grouped into five parts:

- **Part A**, identity architecture at scale (Q41 to Q45)
- **Part B**, secrets, keys and privileged access (Q46 to Q49)
- **Part C**, authorisation and application attacks at scale (Q50 to Q53)
- **Part D**, Zero Trust, compliance and the supply chain (Q54 to Q56)
- **Part E**, two live architecture rounds (Q57 and Q58)

## How principal-level security answers differ

A senior engineer knows how to set up a control. A principal knows **which controls matter for this business, in what order, at what cost, and what risk remains**. Sanjay, VaultPay's CISO, says this when he interviews architects:

> **Sanjay:** "I don't need someone who can repeat the OAuth specification. I need someone who can tell the board which three things we are doing this quarter, and why those three. They must also say what we are *not* doing yet, on purpose."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Threats** | Lists OWASP categories | Names the attacker, their goal, their path through *this* system, and the one control that breaks the path |
| **Controls** | "Add MFA, add a WAF" | Puts controls in layers by damage size and says which layer catches what when others fail |
| **Identity** | Sets up a flow | Designs the trust boundaries: who issues tokens, who checks them, what a token is allowed to mean |
| **Trade-offs** | "More secure is better" | Weighs security against speed, cost, developer effort and availability, and picks a point |
| **Failure** | Prevention only | Assumes a breach will happen: detection, containment, recovery, and what auditors and regulators will ask |
| **Change** | Designs the end state | Designs the **move** there, keeps every step reversible and never locks the admins out |
| **People** | Solves it alone | Names who decides (CISO, legal, product), what proof the auditor needs and who owns each action |
| **Saying no** | Builds what is asked | Objects with the risk in money and time, and offers a safer way to get the business result |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>assets, actors, trust boundaries, compliance"] --> B["2 · Name the threat<br/>who attacks, what they want, which path"]
  B --> C["3 · Options<br/>with trade-offs at VaultPay's scale"]
  C --> D["4 · Recommend<br/>pick one, say why, say what's deferred"]
  D --> E["5 · Assume breach<br/>blast radius, detection, response"]
  E --> F["6 · Migration<br/>reversible steps, no lockouts"]
  F --> G["7 · Evidence<br/>metrics, audit artefacts, how we'd know"]
```

> **Aha!** Step 5 is what separates principals from seniors. Every design fails in the end. The question is whether you have already decided how you will notice, and how far it spreads. Also how you will explain it to Rekha's auditors and to the regulator.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Reasoning from threats:** did you start from the attacker and what they want, not from a list of products?
2. **Detail when asked:** when the CISO pushes on one control, can you go down to the HTTP request, the claim, the role assignment?
3. **Practical sense:** did you order the work so the biggest risk goes first, and avoid adding more than needed?
4. **Communication:** could both the CEO and a junior developer follow you?

For example, "we add a WAF" is an answer without a reason. "First we take the secrets out of the builds, because that's what was stolen" is a decision.

Each question below has a **Short answer**, a **Full answer** with VaultPay diagrams, **What great candidates add** and **Red flags**. It ends with two or three **Interviewer / CISO follow-ups**.

---

## Part A · Identity architecture at scale

### Q41. A merchant action flows through five services, and each one uses the on-behalf-of flow to call the next. Latency is up, tokens are huge and Entra is throttling you. Redesign it.

> **The idea:** Pass the user's identity only where the next service must check the user's own rights. Elsewhere, a service identity is simpler.

**Short answer:** OBO (on-behalf-of) is the right tool when the next service must check **the user's own permissions** on something it protects. It is the wrong tool for every step of an internal chain.

- Keep OBO for the one or two steps where user-tied access really matters (the ledger write).
- Change the rest to **service identities** (managed identity, client credentials), and pass the user information along in a form that cannot be changed.
- Make tokens smaller by sending **app roles instead of groups**.

**Full answer:**

Here is VaultPay's "approve invoice and pay" chain as Anjali's team first built it. The web app's BFF (backend for frontend) calls Invoices, which calls Payments, which calls Ledger, which calls Risk and Notifications. Each service swapped the token it received for a new one, using OBO.

```mermaid
sequenceDiagram
  autonumber
  participant BFF as Web BFF
  participant Inv as Invoices API
  participant Entra as Microsoft Entra ID
  participant Pay as Payments API
  participant Led as Ledger API
  BFF->>Inv: POST /invoices/881/approve, Authorization Bearer token A, aud invoices
  Inv->>Entra: POST /tenant-id/oauth2/v2.0/token, grant_type jwt-bearer, assertion token A, scope payments default, requested_token_use on_behalf_of
  Entra-->>Inv: 200, token B, aud payments
  Inv->>Pay: POST /payments, Bearer token B
  Pay->>Entra: POST token, jwt-bearer, assertion token B, scope ledger default, on_behalf_of
  Entra-->>Pay: 200, token C, aud ledger
  Pay->>Led: POST /entries, Bearer token C
  Note over Inv,Led: Two more hops to Risk and Notifications repeat the pattern
  Note over BFF,Led: Five token exchanges, five network calls to Entra on a cold cache, each token carrying the user's groups
```

Three problems add up:

- **Slowness, and each service depending on others.** Each step adds a token swap when nothing is cached. Every step now waits for Entra. When the token service starts limiting requests (throttling), a traffic peak turns into failed payments.
- **Very large tokens.** Each token carried the user's group memberships. Finance users at big merchants were in 80+ groups. Above a limit (200 groups for JWTs), Entra stops adding them and sends an overage marker, which then needs a call to Microsoft Graph. Before that, headers grow past proxy limits. Many proxies and servers limit request headers to about 8 to 32 KB (check yours), and requests fail with 431 or 400 errors.
- **Unclear permissions.** Does Notifications really need to act *as the user*? No. It only needs to know which user to tell. OBO gave it a token with the user's rights anyway.

The better design sorts each step:

| Hop | Does the callee enforce the user's own permissions on its data? | Mechanism |
|---|---|---|
| BFF to Invoices | Yes, the user must be allowed to approve this invoice | User token (audience Invoices) |
| Invoices to Payments | Yes, starting a payment is a money action tied to a user | **OBO**, one step |
| Payments to Ledger | No. Ledger trusts Payments as the only writer and records the user as data. | **Managed identity** with app role `Ledger.Write`, user ID in a signed context |
| Ledger to Risk | No, Risk scores a transaction | Managed identity, `Risk.Score` |
| Ledger to Notifications | No, it happens later (asynchronous) | Event on Service Bus, managed identity |

```mermaid
flowchart LR
  BFF["Web BFF<br/>user session"] -->|"user token"| INV["Invoices API"]
  INV -->|"OBO, user-bound"| PAY["Payments API"]
  PAY -->|"Managed Identity<br/>role Ledger.Write"| LED["Ledger API"]
  LED -->|"Managed Identity<br/>role Risk.Score"| RISK["Risk API"]
  LED -->|"event"| SB["Service Bus"]
  SB --> NOTIF["Notifications"]
```

The danger of removing OBO is the **confused deputy** (a trusted service tricked into using its power for someone else). If Ledger trusts anything Payments says, a hacked Payments service can write entries "for" any user. Fixes:

- Ledger accepts writes **only** from the Payments managed identity (checked with the `azp` or `appid` claim plus the app role). So the damage is limited to one service, not "anything inside the network".
- Payments passes the user information as a **small signed object** (user ID, merchant ID, the original token's `jti` and sign-in time). Ledger then records it. Ledger does not decide permissions from it, because Payments already did. It is for knowing who did what, and for audit.
- The business rules are enforced in Ledger whoever calls: balanced entries, idempotency keys (so a repeat does nothing), limits per merchant.

For token size: set the app registrations to send **app roles** instead of groups (or only groups assigned to the application). Remove optional claims you do not use. Never send ID tokens to APIs.

Cache OBO tokens per user and audience (MSAL's token cache, backed by a shared encrypted cache). Then the swap happens once per token lifetime, not once per request.

**What great candidates add:**
- They mention the IETF **Transaction Tokens** work (an Internet-Draft, not final, at the time of writing). They call it where standards are heading for "short-lived, signed, internal call chain information". They note that Entra does not issue these.
- They separate **who is calling** (which service is this?) from **who it is acting for** (which user?), and design both clearly.
- They give numbers: "OBO adds a token swap when nothing is cached. At 400 approvals a second at peak, we cannot afford that on five steps."

**Red flags:**
- "Just pass the user's token to every service." That is token forwarding, the week-2 crisis from [Chapter 2](#sec-oauth-flows). Every service then accepts a token that was not meant for it.
- "Make tokens live longer so we call Entra less." Token lifetime is a choice about how fast access can be cancelled, not a speed setting.
- Not knowing that groups overage exists.

**Interviewer / CISO follow-up:** *Payments is hacked. With your design, what can the attacker do to the ledger, and how would you notice?*

**Answer:** They can write ledger entries as Payments, naming any user they invent, because Ledger trusts Payments' identity. That is why Ledger enforces rules that do not depend on the caller being honest:

- entries must balance (double entry);
- daily limits per merchant;
- idempotency keys;
- a reconciliation job that matches every ledger entry to a payment instruction with an approval record signed by the user.

You would notice from that reconciliation (entries with no matching approval). Also from rules that flag unusual behaviour by Payments' managed identity (too many calls, or calls from an unexpected machine). Also from a `jti` in the user information that the Invoices API never logged.

To remove even this risk on the most valuable path, I would do one more thing. I would keep OBO from Payments to Ledger and accept the cost on that one step.

**Interviewer / CISO follow-up:** *Why not let the API gateway create one internal token at the front, and let every service trust it?*

**Answer:** That is a real pattern (sometimes called a phantom or internal token), and it removes the swaps at each step. The trade-off is that the gateway now issues tokens. It has its own signing key to protect and change, and every internal service must trust it.

It works well when the gateway is a small, well-protected component and the internal token is short-lived and limited to each service. I would still not let it replace service identity. Each service should also check who is calling it directly.

Otherwise anything that can reach the network can reuse an internal token.

---

### Q42. VaultPay is a multi-tenant SaaS. Design tenant isolation end to end, from sign-in to the database, for 40,000 merchants, including a few large enterprises with their own Entra tenants.

> **The idea:** Decide which tenant a request belongs to from a trusted source. Then enforce that at every layer, down to the data.

**Short answer:** The tenant (customer company) is a **security boundary**. So it must come from a trusted source (the token plus VaultPay's list of members), never from the URL or a header. Enforce it at every layer:

- identity (checked issuer and tenant);
- API (permission checks on each resource);
- data (row-level security or a separate partition per tenant);
- keys (a key per tenant for those who pay for it);
- capacity (rate limits per tenant).

Use a shared (**pooled**) model for the many small customers, and separate (**siloed**) deployments for the few large ones that need them.

**Full answer:**

Start with the isolation models, because different types of customer get different answers:

| Model | What's shared | Isolation strength | Cost | VaultPay use |
|---|---|---|---|---|
| **Pool** | Everything, tenant ID on every row | Separation by code and RLS | Lowest | 39,950 small business merchants |
| **Bridge** | Shared compute, one database per tenant | Strong data separation | Medium | Merchants with data location clauses |
| **Silo** (stamp: a full copy of the system) | Nothing, own deployment | Strongest; damage stays separate | Highest | A few large merchants who pay for it |

**Identity.** Users of small business merchants sign in through **Entra External ID** (the customer identity tenant; see [Chapter 3](#sec-entra-authz)). Large merchants want their staff to use their own company Entra. There are two ways: connect their Entra as an OIDC identity provider to External ID, or register a multi-tenant app that their tenant agrees to.

Either way, the API must check the **issuer** exactly and keep an **allowed list of joined tenant IDs** (`tid`). Accepting "any Entra tenant" because the signature is valid is the month-1 crisis: anyone with a free tenant can create a validly signed token.

**Tenant context.** The token proves *who the user is*. VaultPay's membership records say *which merchants they belong to, and with which role*. An accountant may belong to six merchants. The chosen merchant comes from the request, but it is **checked** against membership every time.

```mermaid
sequenceDiagram
  autonumber
  participant App as Angular SPA via BFF
  participant API as Invoices API
  participant Mem as Membership store
  participant SQL as Azure SQL with RLS
  App->>API: GET /merchants/m-204/invoices, Bearer token with oid u-77 and tid
  API->>API: Validate signature, issuer in allow-list, audience, expiry
  API->>Mem: Is u-77 a member of m-204, which role
  Mem-->>API: Yes, role Accountant
  API->>SQL: EXEC sp_set_session_context MerchantId m-204, read_only
  API->>SQL: SELECT invoices WHERE status open
  SQL->>SQL: RLS predicate adds MerchantId equals SESSION_CONTEXT
  SQL-->>API: Only m-204 rows
  API-->>App: 200, invoices for m-204
```

**Data.** In Azure SQL, use row-level security (the database filters rows) with a rule on `SESSION_CONTEXT(N'MerchantId')`. Then a forgotten `WHERE` clause returns nothing instead of everything. Set the session context as **read-only** for the life of the connection.

Be careful with connection pooling (reusing connections): set it on every request, and test that it cannot carry over between requests. In Cosmos DB, use `merchantId` as the partition key (or a multi-level key) and use it in queries.

In storage, use a container or folder per tenant, with SAS or RBAC limited to it.

**Keys.** Microsoft-managed encryption keys for the pool. **Customer-managed keys** for each siloed tenant, in its own Key Vault. Then when a tenant leaves, you can destroy the key, which makes their data unreadable (crypto-shredding).

**Capacity.** Rate limits per merchant in Azure API Management, counted by the merchant claim, not the IP address. So one tenant's large export cannot slow everyone else. A "noisy neighbour" (one tenant using too much) is an availability problem, and availability is part of security.

**Tests.** A cross-tenant test set runs in CI (the build pipeline). For every endpoint in the OpenAPI specification (the API description), tenant A's token tries tenant B's objects. It is the BOLA fix from [Chapter 7](#sec-owasp-web-api), applied everywhere.

```mermaid
erDiagram
  IDENTITY ||--o{ MEMBERSHIP : has
  MERCHANT ||--o{ MEMBERSHIP : grants
  MERCHANT ||--o{ INVOICE : owns
  MERCHANT }o--|| STAMP : "hosted on"
  MERCHANT ||--o| TENANT_KEY : "encrypted with"
  IDENTITY {
    string oid
    string issuer
    string tid
  }
  MEMBERSHIP {
    string role
    date granted
  }
  STAMP {
    string model
    string region
  }
```

**What great candidates add:**
- Identify users in VaultPay's own records by **issuer plus subject** (or `tid` plus `oid`), never by email. Email can change and is sometimes not verified.
- Separate **control plane** isolation (who can manage a tenant) from **data plane** isolation (who can read its rows). Support staff get access to tenant data only for a short time, logged, and visible to the merchant.
- Plan for a tenant **leaving**: export, delete, prove deletion, change any shared secrets.

**Red flags:**
- Taking the tenant ID from a header like `X-Merchant-Id` without a membership check.
- "We'll give every merchant its own database" for 40,000 merchants, with no plan for cost or operations.
- "The WAF will stop cross-tenant access."

**Interviewer / CISO follow-up:** *A developer's background job connects to SQL without setting the session context. What happens?*

**Answer:** If the RLS rules filter on the session context, the job sees **no** rows. That fails safely and is noticed at once. Some jobs really need all tenants (billing, analytics).

Give them a **separate database identity** that the policy excludes on purpose. Audit it, make it read-only where possible, and never let request-handling code use it. Then "skips RLS" is a property of an identity you can review, not of some code someone forgot.

**Interviewer / CISO follow-up:** *A large merchant asks for proof that its data is separated. What do you give them?*

**Answer:**

- a description of their isolation design (own deployment, own database, own key);
- the SOC 2 report sections on access control and tenant isolation;
- the cross-tenant test results from the latest pen test (hired attack test);
- proof that the cross-tenant tests run in CI;
- if they use a customer-managed key, the ability to see and remove our access to their key.

Claims without proof do not get through a customer's buying checks.

---

### Q43. Design authentication for VaultPay's Angular SPA, its mobile apps, 30 partner integrations and its internal machine-to-machine traffic.

> **The idea:** Start by listing who is signing in and from what kind of client. Each kind then gets the flow that suits it.

**Short answer:** One identity provider for each audience, and one flow for each type of client.

- **Web app:** a backend-for-frontend with authorisation code and PKCE (a one-time proof per sign-in). Tokens stay on the server, and the browser gets a cookie session.
- **Mobile:** authorisation code and PKCE through the system browser. Refresh tokens in the phone's secure store.
- **Partners:** client credentials with a **certificate or private-key JWT** (mTLS for the payouts API). One client per partner, limited by app roles and APIM products.
- **Machines:** managed identities and workload identity federation, no secrets.

ROPC and implicit flows are not used at all.

**Full answer:**

```mermaid
flowchart TB
  START["Who is the client?"] --> Q1{"A person in a browser?"}
  Q1 -->|"Yes"| BFF["BFF with auth code and PKCE<br/>HttpOnly SameSite cookie"]
  Q1 -->|"No"| Q2{"A person in a native app?"}
  Q2 -->|"Yes"| MOB["Auth code and PKCE<br/>system browser, keystore"]
  Q2 -->|"No"| Q3{"Runs in our cloud or<br/>a federated CI platform?"}
  Q3 -->|"Yes"| MI["Managed identity or<br/>workload identity federation"]
  Q3 -->|"No"| Q4{"External partner<br/>moving money?"}
  Q4 -->|"Yes"| MTLS["Client credentials<br/>with mTLS bound tokens"]
  Q4 -->|"No"| PKJ["Client credentials<br/>with private key JWT"]
```

**The web app.** RFC 10017 (OAuth 2.0 for Browser-Based Applications, BCP 212) ranks the **BFF** pattern first, a token-mediating backend second and a browser-only client last. VaultPay's merchant console handles invoices and payouts, so it uses a BFF.

The browser never holds an access or refresh token. It holds only a session cookie with the `__Host-` prefix, `HttpOnly`, `Secure` and `SameSite=Strict`. XSS can still *use* the session while the page is open.

That is why CSP (Content Security Policy) and output encoding still matter (see the React track's [BFF section](#react-security/h-the-bff-pattern-tokens-never-reach-the-browser)). But XSS cannot steal a long-lived refresh token.

```mermaid
sequenceDiagram
  autonumber
  participant Br as Browser
  participant BFF as VaultPay BFF
  participant ExtID as Entra External ID
  participant API as Invoices API
  Br->>BFF: GET /login
  BFF-->>Br: 302 to authorize with response_type code, code_challenge S256, state, nonce
  Br->>ExtID: GET /authorize with those parameters
  ExtID-->>Br: 302 to BFF callback with code and state
  Br->>BFF: GET /signin-oidc with code and state
  BFF->>ExtID: POST /token with code, code_verifier, client assertion
  ExtID-->>BFF: 200, id token, access token, refresh token
  BFF->>BFF: Store tokens server-side, keyed by session ID
  BFF-->>Br: 302 to app, Set-Cookie __Host-vp-session HttpOnly Secure SameSite Strict
  Br->>BFF: GET /api/invoices with cookie and anti-forgery header
  BFF->>API: GET /invoices, Authorization Bearer access token
  API-->>BFF: 200
  BFF-->>Br: 200
```

**Mobile.** Pooja's apps had used ROPC (the app collects the password itself; the week-2 crisis). RFC 9700 says ROPC MUST NOT be used. They now use MSAL with authorisation code and PKCE through the system browser (ASWebAuthenticationSession on iOS, Custom Tabs on Android), following RFC 8252.

Refresh tokens are in the Keychain or Keystore. For the payout screen, the app asks for a step-up: an authentication context that requires a fresh, phishing-resistant sign-in method.

**Partners.** Thirty accounting platforms and banks call VaultPay's APIs. Each gets **one client registration per partner per environment**, with a certificate (or a private-key JWT) instead of a shared secret. App roles say what each partner may do (`Invoices.Read`, `Payouts.Initiate`). Azure API Management adds a product per partner level with usage limits.

For `Payouts.Initiate`, VaultPay requires access tokens **tied to the client's certificate** (mTLS-bound, RFC 8705) or, as another option, DPoP (RFC 9449). Then a stolen token alone is useless without the partner's private key. Check which of these your token issuer and gateway support today, because it varies.

**Machines.** Inside Azure: managed identities, preferably user-assigned ones for services that run many copies. In pipelines: workload identity federation (sign-in with no stored secret) from GitHub or Azure DevOps. In AKS (Azure Kubernetes Service): workload identity. No client secrets anywhere. That is the lesson of [Chapter 4](#sec-managed-identity).

**What great candidates add:**
- Separate **tenants** for staff and for customers (External ID), with partners registered where the API's audience is.
- **Outgoing** sign-in too: webhooks (event messages) that VaultPay sends to partners are signed. Use HMAC (with a timestamp and a time window against replays) or a private key.
- A **client list** with owners, certificate expiry dates and a quarterly review of unused clients.

**Red flags:**
- Tokens in `localStorage` "because the SPA needs them".
- One shared client secret for all partners.
- mTLS for every internal service call when managed identity already proves who is calling (more than needed, and it creates certificate renewal work).

**Interviewer / CISO follow-up:** *The mobile team says the system browser reduces sign-ups and asks for a web view inside the app. Your answer?*

**Answer:** No web view inside the app for sign-in. The app can read what users type into it. So it teaches users to type passwords into apps, and many identity providers block it.

If sign-up loss is the problem, solve it directly. Use **passkeys**, which give a one-tap native experience and resist fake pages. And keep the user signed in with a long-lived refresh token tied to the device.

External ID also has native authentication APIs for some cases. Check what they can do today and their security trade-offs before you choose them for a payments app.

**Interviewer / CISO follow-up:** *A partner cannot do mTLS. Do you lower the standard?*

**Answer:** Not for moving money. I would offer DPoP as another way to tie the token to the client, if our systems support it. Otherwise I would limit that partner to actions that do not move money, with a short-lived token.

APIM's allowed IP list would be an extra signal, not the main control. Add transaction-level controls such as an approved list of receivers and speed limits (how many per period). Record the accepted risk on Sanjay's list, with an end date.

---

### Q44. VaultPay's consumer-facing sign-in runs on Azure AD B2C. Plan the migration to Entra External ID.

> **The idea:** A safe migration lets old and new sign-in work side by side. Keep a stable user ID that doesn't depend on either provider.

**Short answer:** Do not panic. Plan. B2C (Azure AD B2C) stopped being sold to new customers on 1 May 2025 . It is supported until at least May 2030, with no new features. Move carefully:

- match the custom policy features to what External ID can do;
- put a fixed VaultPay user ID in front of both identity providers;
- make APIs accept **both issuers** during the move;
- move users with **just-in-time password migration** (at their next sign-in) or a passwordless reset;
- switch group by group, with a way back.

**Full answer:**

**Step 1: list what B2C does today.** VaultPay's B2C tenant had four user flows and two custom policies (IEF, B2C's XML policy engine). One called a REST API to add merchant IDs to the claims.

One ran an old "magic link" (sign-in by email link) flow. External ID uses user flows plus **custom authentication extensions** (calls to your APIs at points in the flow), not IEF XML. Some B2C custom policy patterns have no direct match.

Each feature gets one row: keep, rebuild, replace or drop. Check the current External ID feature list, because it has been changing quickly.

**Step 2: separate user identity from the identity provider.** Every API and database at VaultPay identified users by the B2C `oid`. That ID changes when users move to a new tenant. So create a **VaultPay user ID**.

It is stored in VaultPay's own profile store, and both B2C and External ID send it. They do this as a custom claim during the move (through the claims API). The apps switch to that ID first, while still on B2C. This step makes everything after it reversible.

**Step 3: accept two issuers.** Set the APIs to check tokens from both the B2C issuer and the External ID issuer. Each has its own settings address, audience and signing keys. Do not weaken the checks to do it: list both clearly.

**Step 4: move users.** You cannot export password hashes from B2C. Options:

| Option | User experience | Effort | Risk |
|---|---|---|---|
| **Create all accounts, force a reset** (email a one-time code, then set a password or passkey) | One extra step for everyone | Low | Users giving up; fake emails that copy your mass email |
| **Just-in-time migration** (at first sign-in on External ID, check the password against the old system, then store it) | Invisible | Medium to high | Old system must stay running; the checking path is sensitive |
| **Go passwordless** (passkeys or email one-time code at first sign-in) | One tap after setup | Medium | Account recovery design matters |

Microsoft has documented a just-in-time password migration pattern for External ID using a custom authentication extension. Check its current status and limits before you design around it.

```mermaid
sequenceDiagram
  autonumber
  participant U as Merchant user
  participant Ext as Entra External ID
  participant Mig as Migration API
  participant Old as Legacy B2C validation
  participant Prof as VaultPay profile store
  U->>Ext: Sign in with email and password
  Ext->>Ext: User pre-created, flagged as needs migration
  Ext->>Mig: Custom authentication extension call with email and password, over TLS, authenticated
  Mig->>Old: Validate credentials against the legacy directory
  Old-->>Mig: Valid
  Mig->>Prof: Look up VaultPay user ID for this email
  Prof-->>Mig: vp-user-91022
  Mig-->>Ext: Accept, set password, clear migration flag
  Ext-->>U: Tokens with the same vaultpay_user_id claim as before
```

**Step 5: switch group by group.** Start with staff test accounts, then 1% of merchants, then by region. Mobile apps need new sign-in addresses and client IDs. So release app versions that know both setups **weeks before** a group switches, and switch them with a remote setting.

Keep B2C running, read-only, until the last group has moved and the time for going back has passed.

**Step 6: shut it down.** Remove the B2C issuer from every API's allowed list, delete app registrations and keep logs as your retention rules say.

**What great candidates add:**
- A **custom domain** for sign-in pages, so the address users learn does not change with the platform.
- Messages that think about phishing: if you email millions of users "please reset your password", attackers will copy the email the same day. Tell users what you will never ask for.
- Planning licences and costs (External ID is priced differently from B2C).

**Red flags:**
- "Microsoft is turning B2C off next year, we need to rush." Wrong date, so wrong urgency.
- Switching everyone at once on a Friday.
- Identifying users by email.

**Interviewer / CISO follow-up:** *The migration API receives passwords as plain text. How do you protect it?*

**Answer:** It is the most sensitive part of the whole project, so treat it like a password store:

- only the identity provider can reach it (checked callback, network limits);
- never log request bodies anywhere (including APIM diagnostics and Application Insights);
- rate limits and lockout that match the old system;
- a short life (turned off when the move ends);
- its own threat model.

Results of checks are recorded without the password. When the move is complete, delete the API and its identity, not only turn them off.

**Interviewer / CISO follow-up:** *Half the users never sign in during the move. What happens to them?*

**Answer:** Create them in External ID in advance with no usable password, and mark them. When they come back, they use the reset or passwordless path, with an extra check. The check matches the account's risk (merchant admins with payout rights get a stronger check).

Accounts unused for longer than our retention rules are offered deletion, which also leaves less data to be stolen.

---

### Q45. Design session management for a merchant who uses the web console, two phones and the admin app. They want to see every active session and sign out of any one, and a payout must need fresh proof.

> **The idea:** To show and end sessions, you must keep a record of them. Short access tokens make ending a session take effect quickly.

**Short answer:** Make sessions **real records** that VaultPay owns, not only tokens that are out in the world. Each device session has an ID, a refresh token, a sign-in strength and a last-seen time. Cancelling a session deletes it and its refresh token.

Access tokens are short-lived, so cancelling works quickly. "Sign out everywhere" also cancels the user's refresh tokens at the identity provider. Payouts require **step-up** (a stronger, fresh sign-in check) through an authentication context, checked on the server.

**Full answer:**

```mermaid
stateDiagram-v2
  [*] --> Active: Sign-in, session record created
  Active --> Active: Refresh, last seen updated, refresh token rotated
  Active --> StepUpRequired: Payout requested, auth too old or too weak
  StepUpRequired --> Elevated: Fresh phishing-resistant MFA
  Elevated --> Active: Elevation expires after 10 minutes
  Active --> Idle: No activity for 30 minutes on web
  Idle --> Active: Activity, within absolute limit
  Idle --> Ended: Idle limit reached
  Active --> Revoked: User or admin revokes this device
  Active --> Ended: Absolute lifetime reached
  Revoked --> [*]
  Ended --> [*]
```

**The session list.** A table in VaultPay's identity service: `session_id`, `user_id`, `device_label`, `client` (web, iOS, Android, admin), `created`, `last_seen`, `ip_last`, `auth_methods`, `auth_time`, `refresh_token_family_id`. The "your devices" page shows these.

**Web.** The BFF holds the tokens, and the browser holds only the session cookie (Q43). Idle timeout 30 minutes, maximum life 12 hours for merchant admins. Cancelling a web session deletes it on the server, and the cookie stops working at once.

**Mobile.** The app keeps a refresh token in the phone's secure store. VaultPay's mobile gateway records which session each refresh token belongs to. Cancelling a phone session marks it cancelled.

The next refresh fails and the app returns to sign-in. Access tokens live about an hour, which limits the gap. For a shorter gap on high-risk APIs, the API checks a **list of cancelled session IDs** in a fast cache. (The session ID is a claim in the token, or found from the token's `sid`.)

**Sign out everywhere.** Delete all of the user's VaultPay sessions. Then call Microsoft Graph to cancel the user's refresh tokens at the identity provider, so no client can quietly get new tokens:

```mermaid
sequenceDiagram
  autonumber
  participant U as Merchant admin
  participant BFF as VaultPay BFF
  participant Sess as Session registry
  participant Graph as Microsoft Graph
  participant Cache as Revocation cache
  participant Phone as Phone app
  U->>BFF: POST /account/sessions/revoke-all with anti-forgery token
  BFF->>Sess: Mark all sessions for vp-user-91022 revoked
  BFF->>Cache: Add session IDs to revoked set, TTL equal to max access token life
  BFF->>Graph: POST /users/user-id/revokeSignInSessions
  Graph-->>BFF: 200, refresh tokens invalidated
  BFF-->>U: 200, signed out of 4 sessions
  Phone->>BFF: POST /token refresh with refresh token
  BFF->>Sess: Session revoked
  BFF-->>Phone: 401, invalid_grant, sign in again
```

**Step-up for payouts.** Entra Conditional Access **authentication contexts** let an app ask for a specific policy for a sensitive action. (For example, "phishing-resistant MFA within the last 10 minutes".) The API checks the `acrs` claim in the token.

If it is missing, the API returns a **claims challenge**, so the client signs in again with that context. The check is on the server. Hiding a button on screen proves nothing.

**What great candidates add:**
- **Change the refresh token at each use, and detect reuse**. If an old refresh token is used again, assume it was stolen. Cancel all tokens from that chain.
- Continuous Access Evaluation (CAE, near-instant token cancelling) works for Microsoft services and clients that support it. For VaultPay's own APIs, the cancelled-session cache does the same job. Check current CAE support for custom APIs.
- Tell the user when a new device signs in or bank details change. Then the user helps detect attacks.

**Red flags:**
- "JWTs are stateless, so we cannot cancel them" as a final answer.
- 24-hour access tokens for convenience.
- Step-up checked only in the screens.

**Interviewer / CISO follow-up:** *An attacker steals a session cookie with malware on the merchant's laptop. What limits the damage?*

**Answer:** Several layers.

- The cookie only works through the BFF. The BFF can tie the session to signals such as device fingerprint and IP range, and ask for sign-in again when they change a lot.
- Payouts need a fresh phishing-resistant step-up, which the attacker cannot pass with a cookie alone.
- New payout destinations have a waiting period and send notices.
- Device-bound session credentials in browsers (a new standard; check browser support) would make the stolen cookie useless on another machine.
- Detection of unusual behaviour on the session list flags one session used from two countries.

**Interviewer / CISO follow-up:** *Cancelling all sessions also logs out your own support staff who are helping the user. Is that acceptable?*

**Answer:** Yes, and it is on purpose. Support staff should never act inside a merchant's session. They use their own staff identity with short-term support access that the merchant can see. The merchant's "sign out everywhere" does not touch it.

---

## Part B · Secrets, keys and privileged access

### Q46. "To read a secret from the vault, I need a credential. Where does that credential live?" Solve the secret-zero problem for VaultPay's AKS workloads, pipelines and the one on-premises settlement server.

> **The idea:** If a secret unlocks your secrets, you still have a first secret to protect. Let the platform prove the workload's identity instead.

**Short answer:** Do not store the first secret at all. Let the **platform vouch for the workload's identity** (a workload is a running app or job):

- managed identity on Azure compute;
- **workload identity federation** for AKS pods and CI pipelines (a token signed by the platform is swapped for an Entra token);
- Azure Arc's managed identity, or a certificate protected by a TPM (security chip), for the on-premises server.

Then Key Vault holds only the secrets that really cannot be replaced by identity, such as another company's API key.

**Full answer:**

Secret zero is the starting problem: any secret you use to get other secrets is itself a secret, so you have only moved the problem. Amit's week-1 leak was a connection string. The fix in [Chapter 4](#sec-managed-identity) was not "put it in Key Vault and store the Key Vault client secret somewhere safer". It was **"do not have a client secret"**.

The trick is that something trustworthy already knows who the workload is:

| Workload | Who vouches for it | Mechanism | Secret stored by VaultPay |
|---|---|---|---|
| App Service, Functions, Container Apps, VMs | The Azure platform | Managed identity, token from the local identity address | None |
| AKS pods | The cluster's OIDC issuer signs a service account token | **Workload identity federation** to a user-assigned managed identity | None |
| GitHub Actions and Azure Pipelines | The CI platform signs an OIDC token for the job | Workload identity federation | None |
| On-premises settlement server | Azure Arc agent, or hardware | Managed identity for Arc-enabled servers, or a certificate whose key cannot be exported, held in the TPM | None that can be exported |
| Outside SaaS that only gives API keys | Nobody | Key Vault secret, read with managed identity | One, changed regularly, in Key Vault |

Here is the AKS exchange as it travels. Nothing in the pod's image or settings is secret:

```mermaid
sequenceDiagram
  autonumber
  participant Pod as payouts pod
  participant Kubelet as Kubelet
  participant Entra as Microsoft Entra ID
  participant KV as Key Vault
  Kubelet->>Pod: Project service account token to AZURE_FEDERATED_TOKEN_FILE, signed by the cluster OIDC issuer
  Pod->>Pod: Azure.Identity reads AZURE_CLIENT_ID, AZURE_TENANT_ID and the token file
  Pod->>Entra: POST /tenant-id/oauth2/v2.0/token, grant client_credentials, client_assertion_type jwt-bearer, client_assertion the SA token, scope vault default
  Entra->>Entra: Fetch cluster OIDC discovery and JWKS, verify signature, issuer and subject system serviceaccount payouts payouts-sa
  Entra-->>Pod: 200, access token for the managed identity, about 1 hour
  Pod->>KV: GET /secrets/bank-partner-api-key, Bearer token
  KV->>KV: RBAC check, Key Vault Secrets User on this secret only
  KV-->>Pod: 200, secret value
```

The security boundary is the **subject of the federated credential** (`system:serviceaccount:payouts:payouts-sa`). Anyone who can create pods with that service account in that namespace gets the identity. So Kubernetes RBAC (who may do what) on the namespace is now part of how you protect secrets.

Use one service account and one managed identity per workload, not one per cluster.

For the **on-premises settlement server**, Azure Arc gives it a system-assigned managed identity. Its local token address is protected by a file that only administrators can read. If you cannot use Arc, use a certificate whose private key cannot be exported and is stored in the TPM.

Register it as the credential on an app registration. It is still a credential, but nobody can copy it off the machine, and that is what matters.

**What great candidates add:**
- They make **"zero client secrets"** a target you can measure. Use an Azure Policy, or a Microsoft Graph report of app registrations with password credentials. The number should move towards zero.
- They name the trust that remains. Whoever can deploy to the namespace, edit the federated credential or run code on the VM gets the identity. So the real question becomes **who can access the deployment system**.
- In production they prefer `ManagedIdentityCredential` (or `WorkloadIdentityCredential`) to `DefaultAzureCredential`. Then a stray environment variable or a developer credential cannot change which identity is used.

**Red flags:**
- "We encrypt the Key Vault client secret with another key." (That only creates another secret to protect, again and again.)
- One managed identity shared by all 20 services.
- Not knowing that workload identity federation exists for CI.

**Interviewer / CISO follow-up:** *An attacker can run code in the payouts pod. What does your design give them?*

**Answer:** The payouts identity. That is a Key Vault token limited to the secrets that identity can read, plus whatever app roles payouts has on other APIs. This is real, which is why each identity covers one workload and can read as few secrets as possible.

They do not get a reusable credential to take away. The token expires in about an hour. The federated token cannot be swapped from outside unless they also steal the mounted token file, which is short-lived too.

Detection: Key Vault and Entra sign-in logs for that identity. Alert on reads of secrets it does not usually read, and on token use from unexpected IP addresses.

**Interviewer / CISO follow-up:** *The partner bank insists on a fixed API key. How do you stop it becoming Amit's connection string again?*

**Answer:** It lives only in Key Vault, readable by one identity. It is never in settings files, pipeline variables or developer machines. Set an end date, subscribe to the "about to expire" event, and change it automatically with the partner if their API allows.

If not, follow a written procedure on a calendar with two keys that overlap. Push protection and secret scanning get a custom pattern for that key's format. Ask the partner to accept the key only from VaultPay's outgoing IP addresses.

---

### Q47. Design key and secret rotation across VaultPay so that nothing goes down when a key changes.

> **The idea:** Change keys with an overlap period. Both old and new must be accepted while everyone switches over.

**Short answer:** Changing keys without downtime has one rule: **overlap**. At every moment, the checker accepts both the old and the new key while the signer switches. That means:

- two active keys for shared secrets;
- published key sets for signing keys;
- key references without a version number for encryption keys and certificates;
- automation started by Key Vault expiry events.

Even better, remove whole groups of secrets by using Entra sign-in, so there is nothing to change.

**Full answer:**

Sort them first, because each type changes in a different way:

| Class | Example at VaultPay | Overlap mechanism | Who triggers |
|---|---|---|---|
| **Can be removed** | Storage account keys, SQL passwords | Turn off shared-key and SQL sign-in, use Entra | Not needed |
| **Shared secret with a partner** | Partner bank API key, webhook HMAC secret | Two active secrets, switch the sender, then remove the old | Key Vault "about to expire" event |
| **Token signing key** | VaultPay's partner token service | JWKS publishes both keys; sign with the new one after caches refresh | On a schedule, every 90 days |
| **Encryption key (KEK: a key that protects other keys)** | Customer-managed key for SQL TDE and Storage | Key address without a version; the new version protects new data keys, old versions stay to unlock old ones | Key Vault rotation policy |
| **TLS certificate** | Front Door and Application Gateway custom domains | Secret reference without a version, automatic renewal | Key Vault certificate policy |

**Signing keys** are the tricky one. If you start signing with a new key before every checker has fetched it, they reject valid tokens. If you remove the old key before all tokens signed with it have expired, users are logged out.

```mermaid
sequenceDiagram
  autonumber
  participant Ops as Rotation job
  participant KV as Key Vault
  participant TS as VaultPay token service
  participant JW as JWKS endpoint
  participant API as Partner-facing APIs
  Ops->>KV: Create key version k2, non-exportable
  Ops->>JW: Publish k1 and k2 in the key set
  Note over JW,API: Wait longer than the APIs' JWKS cache period, for example 24 hours
  API->>JW: GET /.well-known/jwks.json on schedule
  JW-->>API: 200, keys k1 and k2
  Ops->>TS: Switch active signing key to k2
  TS->>API: New tokens carry kid k2
  Note over TS,API: Old tokens with kid k1 still verify until they expire
  Note over Ops,JW: Wait longer than the maximum token lifetime
  Ops->>JW: Remove k1 from the key set
  Ops->>KV: Disable k1, keep for audit
```

Apps that check tokens with Microsoft.IdentityModel refresh the key settings on a schedule. They also refresh when they see an unknown `kid` (with a limit, so they do not flood the address). Check the current default values in your library version, and set them on purpose.

**Webhook HMAC secrets** use the same idea. VaultPay signs outgoing webhooks with the active secret. During a change, it puts **two signatures** in the header (one per active secret). So partners can switch their checking when it suits them.

**Encryption keys** use envelope encryption: data is encrypted with data keys, and those are locked by a key-encryption key (KEK) in Key Vault. Changing the KEK means the new version locks keys from now on.

Azure services that use a key address **without a version** pick up the new version automatically. A routine change needs no mass re-encryption. (After a suspected theft it is different: you re-lock everything and consider re-encrypting the data.)

```mermaid
flowchart LR
  EG["Event Grid<br/>SecretNearExpiry"] --> FN["Rotation function<br/>managed identity"]
  FN --> NEW["Create new secret<br/>at the partner, second slot"]
  NEW --> KV["Key Vault<br/>new version, tagged pending"]
  KV --> SMOKE["Smoke test<br/>call partner with new secret"]
  SMOKE --> SWAP["Mark new version current<br/>apps read latest on refresh"]
  SWAP --> OLD["Revoke old secret<br/>after the overlap window"]
```

Apps must **read the latest version with a short cache** (minutes, not "only at startup"). Otherwise a change needs a restart and becomes an outage.

**What great candidates add:**
- Key changes are **tested in production regularly**, because the first change after two years always breaks something nobody remembered.
- Measurements: the age of every secret, how many are older than the policy allows, changes that failed.
- They separate a **planned change** (overlap, calm) from an **emergency change** (no overlap, accept breakage, Q48).

**Red flags:**
- "We change keys every 30 days by redeploying everything."
- Tying apps to one specific key or secret version.
- No plan for cached signing keys.

**Interviewer / CISO follow-up:** *Why change a key that has never left the HSM (hardware security module)?*

**Answer:** A fair challenge. For an HSM key that cannot be exported, a routine change mainly limits how much data or how many tokens one key version protects. It also proves your change process works before you need it in an emergency.

I would change HSM signing and encryption keys less often (yearly, or as policy and compliance require). I would put the effort into making emergency changes fast. For secrets that can be copied, held in partners' systems and in people's heads, frequent change matters much more.

**Interviewer / CISO follow-up:** *A partner has not moved to the new webhook secret when the overlap ends. What do you do?*

**Answer:** Extend the overlap for that partner only, with an end date, and raise it with their account manager. Do not extend it for everyone. A separate secret per partner makes this possible. One shared webhook secret for all partners would force a choice between breaking one partner and leaving everyone open.

---

### Q48. At 06:40 you learn that a private key VaultPay uses to sign partner access tokens may have been copied from a backup. Walk me through the response.

> **The idea:** Whoever holds a signing key can make tokens you'll trust. So stop trusting it first, and investigate next.

**Short answer:** Treat it as SEV1 (the highest incident level). Anyone who has that key can create tokens your APIs will believe.

1. **Stop trusting the key first, then hunt.**
2. Publish a key set without the stolen `kid`.
3. Force every checking system to refresh (and use a block list at the gateway for those that cache).
4. Create a new key that cannot be exported.
5. Accept that every token signed with the old key stops working.
6. Then hunt for fake tokens by matching every `jti` seen against the log of issued tokens.

**Full answer:**

Speed matters more here than almost anywhere, because the attacker does not need to touch your systems to use the key. They can create tokens offline and use them whenever they like.

**06:40 to 07:00: declare and assess.** Appoint an incident commander (see [Chapter 9](#sec-devsecops)). Get these facts fast:

- which key (`kid`);
- what it signs (partner access tokens for the Payouts and Invoices APIs);
- the longest token life (60 minutes);
- which systems trust it;
- whether it could be exported (it could: it was created as a software key and backed up as a file, which is the root cause).

*"You don't know that it was copied,"* says the interviewer. *"And you stop 30 partners?"*

*"Yes,"* says the candidate. *"I can say sorry for an hour without payouts. I can't take back a false one."*

**07:00: contain.** Do not wait to be sure it was copied.

```mermaid
sequenceDiagram
  autonumber
  participant IC as Incident commander
  participant KV as Key Vault HSM
  participant TS as Token service
  participant JW as JWKS endpoint
  participant APIM as Azure API Management
  participant API as Payouts API
  IC->>KV: Create new key k9, non-exportable, HSM-backed
  IC->>TS: Switch signing to k9 immediately
  IC->>JW: Publish key set with k9 only, compromised k7 removed
  IC->>APIM: Push deny-list policy, reject any token with kid k7
  APIM-->>IC: Policy active on all partner APIs
  IC->>API: Force metadata refresh, restart pods if the library caches keys
  API->>JW: GET /.well-known/jwks.json
  JW-->>API: 200, k9 only
  Note over IC,API: Every k7 token now fails, partners re-authenticate and get k9 tokens
```

The **block list at the gateway** matters because checking systems cache key sets, sometimes for 24 hours. Removing the key from the JWKS does not help with a service that will not look again until tomorrow. A gateway rule that rejects `kid k7` works in seconds.

**Breakage is the price.** For up to an hour, partners' valid tokens fail. Tell partners to ask for new tokens. That is acceptable. Leaving a key trusted when it can fake tokens is not.

**07:30 onwards: hunt.** VaultPay's token service logs every issued token's `jti`, client, scopes and expiry. Fake tokens have valid signatures but **no issue record**. Search API and APIM logs for tokens with `kid k7` whose `jti` is not in the issue log.

Also search for tokens whose claims do not match what was issued (a different client, extra scopes, a longer life).

```kusto
// shape only: depends on how VaultPay logs token metadata
ApiRequestLogs
| where TimeGenerated > ago(30d) and TokenKid == "k7"
| join kind=leftanti (TokenIssuanceLog | project Jti) on $left.TokenJti == $right.Jti
| summarize Calls = count(), FirstSeen = min(TimeGenerated) by ClientId, CallerIp, Operation
```

Anything you find makes the incident bigger: "what did they do with it?" Payouts started, data read, and the legal duties to notify that follow (legal decides).

**After: fix the cause.** Create signing keys in an HSM as **non-exportable**. Back up Key Vault keys only as encrypted files that can be restored only to Key Vault in the same geography. Never keep them as PEM (plain key) files.

Keep token lives short. And the review after the incident asks why the key could be exported in the first place.

> **War story:** In 2023 an attack group used a stolen Microsoft signing key for consumer accounts. Microsoft calls the group Storm-0558. It used the key to create fake tokens. Some company mailboxes accepted them. A checking flaw let a consumer key sign company tokens.
> The US Cyber Safety Review Board's 2024 report on it is required reading. The lessons apply widely. Keep signing keys in hardware. Give each key exactly one purpose. Make checking systems test the issuer and the key's purpose strictly. Keep enough logs to hunt.

**What great candidates add:**
- If the stolen key is **Microsoft's** (Entra's signing keys), VaultPay cannot change it. Its job is to check tokens strictly (issuer, `tid`, audience, signing key from the right settings address). Then a key for another purpose is not accepted, and to keep logs long enough to hunt.
- They know the limits of **tokens tied to the sender** (mTLS or DPoP). These defeat token *theft*, not token *faking*. Someone with the signing key simply puts their own key's fingerprint in the `cnf` claim. Candidates who offer DPoP as the fix here are mixing up the two.
- They raise the question of notifying people clearly, and give legal the facts to decide.

**Red flags:**
- "Change the key on the normal schedule with overlap." Overlap is for calm days.
- Not knowing that checking systems cache keys.
- No log of issued tokens, so you cannot tell real tokens from fake ones.

**Interviewer / CISO follow-up:** *The CEO asks whether you can say "no customer was affected". Can you?*

**Answer:** Only after the hunt, and only for the time your logs cover. I would say what we know, with proof: "we found no tokens signed with the stolen key that we did not issue ourselves. We checked 30 days of logs, which covers the time since the backup was made".

If logs do not cover the whole risk period, I would say so. Legal and communications choose the words. My job is to make sure they are true.

**Interviewer / CISO follow-up:** *Why not switch to opaque reference tokens (random strings the server looks up), so this cannot happen?*

**Answer:** Reference tokens move the problem:

- the lookup (introspection) service becomes the thing to protect;
- every API call costs a lookup (or a cache, which brings back old data);
- cancelling becomes easy, which is really valuable.

For VaultPay's partner API at its volume, this is a reasonable balance. It has short-lived tokens that carry their own data, a key held in an HSM, and a kill switch at the gateway. For very sensitive actions, adding the lookup at the gateway makes sense.

---

### Q49. Design break-glass access and privileged identity management for VaultPay's Entra tenant and Azure estate.

> **The idea:** Admin power should be switched on only when needed, and for a short time. Keep a tested emergency way in for when normal sign-in fails.

**Short answer:** **Nobody holds permanent admin rights except two emergency accounts.** Everyone else is only *allowed to request* a role through Privileged Identity Management. They turn it on when needed, with MFA, a reason, approval for the most powerful roles and a short time limit.

The two break-glass (emergency) accounts are cloud-only, use phishing-resistant sign-in stored separately. They are left out of the Conditional Access rules that could lock them out. They alert on every sign-in and are tested every quarter.

**Full answer:**

Month 1's "messy identity setup" included 23 permanent Global Administrators (the most powerful Entra role). Vivek, VaultPay's identity engineer, now owns the plan.

**Break-glass accounts.** Microsoft's guidance on emergency access, in short:

- **At least two** accounts, cloud-only, on the `*.onmicrosoft.com` domain (no dependence on federation or on-premises sync).
- **Permanently assigned** Global Administrator (the one exception to "no permanent admin").
- **Phishing-resistant sign-in**, such as FIDO2 security keys, with the keys kept in separate physical places. Microsoft now requires MFA for Azure admin portals, so emergency accounts need a strong method, not no method. Check Microsoft's current emergency access guidance, which changed when MFA became required.
- **Left out of Conditional Access rules that could lock everyone out** (device compliance, named locations, another company's MFA provider). They must still requiring their own strong method.
- **Watched:** any sign-in sends a high-priority alert to the CISO and the on-call security person.
- **Tested** every quarter: sign in, confirm access, sign out, write it down. An emergency account that is never tested is only a hope.

**PIM.** Privileged Identity Management needs Entra ID P2 or Entra ID Governance licences for the users who use it.

| Role | Assignment | Max duration | Approval | Extra |
|---|---|---|---|---|
| Global Administrator | Can request, 3 people | 2 hours | Yes, by Sanjay or Meera | Phishing-resistant MFA through authentication context |
| Privileged Role Administrator | Can request, 2 people | 2 hours | Yes | Same |
| Application Administrator | Can request, identity team | 4 hours | No | Reason plus ticket |
| Azure Owner on production subscriptions | Can request through PIM for Groups | 2 hours | Yes | Change ticket linked |
| Azure Contributor on production resource groups | Can request | 4 hours | No | Reason |
| Key Vault Administrator, payment vaults | Can request, 2 people | 1 hour | Yes, two-person rule | Alert when turned on |

```mermaid
sequenceDiagram
  autonumber
  participant Ani as Vivek
  participant PIM as Privileged Identity Management
  participant CA as Conditional Access
  participant App as Approver Sanjay
  participant Log as Sentinel
  Ani->>PIM: Request activation, Global Administrator, 2 hours, ticket CHG-4471
  PIM->>CA: Require authentication context, phishing-resistant MFA
  CA-->>Ani: Prompt for FIDO2 key
  Ani->>CA: Touch security key
  PIM->>App: Approval request with justification and ticket
  App->>PIM: Approve
  PIM-->>Ani: Role active until 11.40
  PIM->>Log: Activation event, who, role, reason, approver
  Note over Ani,Log: At 11.40 the role is removed automatically
```

**Beyond turning roles on:**

- quarterly **access reviews** of who can request roles;
- alerts when roles are given outside PIM;
- no powerful roles for guest accounts;
- separate admin and daily accounts for anyone who can request the highest (tier-0) roles;
- special locked-down computers for turning on Global Administrator, if the risk justifies it.

```mermaid
flowchart TB
  NEED["Admin action needed"] --> NORMAL{"Is PIM and<br/>sign-in working?"}
  NORMAL -->|"Yes"| ACT["Activate eligible role<br/>MFA, reason, approval"]
  NORMAL -->|"No"| BG["Break-glass procedure<br/>two people, retrieve key"]
  BG --> SIGN["Sign in with<br/>emergency account"]
  SIGN --> ALERT["Alert fires<br/>CISO and on-call"]
  SIGN --> FIX["Fix the lockout only"]
  FIX --> RESET["Post-use review<br/>rotate keys if needed"]
  ACT --> AUTO["Role expires automatically"]
```

**What great candidates add:**
- They think through each **lockout case**: a broken Conditional Access rule, an MFA provider outage, a federation outage, a hacked admin who removes the others. Break-glass must work in every one.
- **Azure RBAC** and **Entra roles** are separate systems. PIM covers both, but the Azure side is often forgotten. The Azure Infrastructure track covers [PIM for Azure roles](#az-governance-policy/h-pim-owner-on-request-not-on-payroll).
- Workload identities are powerful too. An app registration with `RoleManagement.ReadWrite.Directory` is in effect a Global Administrator.

**Red flags:**
- "Break-glass accounts are excluded from MFA." That was the old thinking. It is not acceptable now.
- One break-glass account whose password is in the shared password manager everyone uses.
- PIM with 8-hour periods and no approvals, which is permanent access with extra clicks.

**Interviewer / CISO follow-up:** *An attacker takes over the laptop of someone who can request Global Administrator. What stops them?*

**Answer:** They would need to turn the role on. That needs phishing-resistant MFA and an approver. The hardware key is not on the laptop alone: it needs a touch, and FIDO2 ties it to the real site, which defeats fake middle pages.

If they use a session where the role is already on, the time limit restricts them, and every powerful action is logged and alerted. The response plan cancels the user's sessions, removes their right to request the role and reviews every action taken while it was on.

**Interviewer / CISO follow-up:** *How do you prove all this to the SOC 2 auditor?*

**Answer:** Rekha exports:

- the PIM history of when roles were turned on, with approvals and reasons;
- records that access reviews were done;
- the list of permanent assignments (the two break-glass accounts only);
- the break-glass test log for each quarter;
- the alert rule settings, with a sample alert.

The auditor checks samples and confirms each had a ticket. Proof made by the system, not put together by hand, is what passes a Type II period (a review over months).

---

## Part C · Authorisation and application attacks at scale

### Q50. VaultPay fixed the BOLA bug in the invoices API. There are 20 services and about 400 endpoints that take object IDs. How do you make sure BOLA never ships again?

> **The idea:** One fix closes one hole. To stop the bug returning, make safe access the default and test every endpoint.

**Short answer:** Fix the **pattern**, not one bug. Make the safe way the normal way:

- a data access layer that cannot query without naming a tenant;
- permission checks on each resource, run by a shared library;
- row-level security in the database as a backup;
- an automatic cross-tenant test for every endpoint in the OpenAPI specification.

Then catch what slips through by studying 403 and 404 patterns at the gateway.

**Full answer:**

Anjali's team's bug was one line. `GET /invoices/{id}` loaded the invoice by ID and returned it, without checking that it belonged to the caller's merchant. A pen tester changed `id` and read another merchant's invoices (see [Chapter 7](#sec-owasp-web-api)).

BOLA (broken object level authorisation: reading or changing objects that are not yours) is number one on the OWASP API Security Top 10 2023 for a reason. Scanners cannot see it, because the code works correctly but does the wrong business thing. For example, the invoice opens fast, without an error, for the wrong merchant.

At 400 endpoints, code review alone will not work. A principal answer builds **four layers**:

| Layer | Control | Catches | VaultPay owner |
|---|---|---|---|
| **1. Data access** | EF Core global query filter on `MerchantId`, set from the checked request information; no "get by ID without a tenant" method exists | Forgotten checks when reading | Platform team (shared library) |
| **2. Permission check** | ASP.NET Core resource-based authorisation: `IAuthorizationService.AuthorizeAsync(user, invoice, "CanApprove")` after loading | Wrong role in the right tenant, writes to another merchant | Each service, with shared handlers |
| **3. Database** | Azure SQL row-level security on `SESSION_CONTEXT` (Q42) | Anything that goes around the data library (ORM): raw SQL, reports | Data platform |
| **4. Testing** | Generated cross-tenant tests in CI; unusual-behaviour detection at the gateway | Bugs that come back and new endpoints | Security engineering |

```mermaid
sequenceDiagram
  autonumber
  participant C as Merchant A client
  participant APIM as Azure API Management
  participant API as Invoices API
  participant Ctx as Request context
  participant Repo as Repository with query filter
  participant SQL as Azure SQL with RLS
  C->>APIM: GET /invoices/inv-55120, Bearer token for merchant A
  APIM->>APIM: Validate JWT, rate limit per merchant, log object ID
  APIM->>API: Forward
  API->>Ctx: Resolve merchant A from token and membership
  API->>Repo: FindAsync inv-55120
  Repo->>SQL: SELECT with WHERE MerchantId equals A, session context A
  SQL-->>Repo: No row, the invoice belongs to merchant B
  Repo-->>API: null
  API-->>APIM: 404 Not Found
  APIM->>APIM: Count 404s on object IDs per caller
  APIM-->>C: 404
```

Return **404, not 403**, for objects in another tenant, so the API does not confirm that they exist.

**The test generator** reads every service's OpenAPI specification and finds path parameters that look like object IDs. It creates test data in two test merchants, and calls each endpoint as merchant A with merchant B's IDs.

Any success (`2xx`) fails the build. New endpoints are covered automatically. An endpoint can be left out only with a reviewed note explaining why the object is public.

**Detection:** a Sentinel rule on APIM logs for a caller who tries many different object IDs and gets many 404s, or tries IDs in order. That is what guessing through IDs looks like.

**What great candidates add:**
- They do not rely on **hard-to-guess IDs** as the control. UUIDs (long random IDs) make guessing harder but leak through URLs, logs, emails and referrer headers. They are still useful as an extra layer.
- They cover the related flaws: **BOPLA** (API3, property level, such as a merchant user setting `isVerified` on their own profile through mass assignment). They also cover **BFLA** (API5, function level, such as a clerk calling an admin endpoint).
- They measure coverage: the share of endpoints with a cross-tenant test, moving towards 100%.

**Red flags:**
- "Add a WAF rule for BOLA."
- Permission logic copied by hand into every controller.
- Returning 403 for other tenants' objects and thinking the job is done.

**Interviewer / CISO follow-up:** *A list endpoint, `GET /invoices?status=open`, returns other merchants' invoices. Your query filter should have stopped it. What happened?*

**Answer:** Most likely the query skipped the filter. Possible causes:

- `IgnoreQueryFilters()`;
- a raw SQL call;
- a Dapper query (a small data library) in a reporting path;
- a filter that reads the merchant from a service that was not filled in on that path, so it was empty. It then matched nothing or everything depending on how it was written.

This is exactly why layer 3 exists: row-level security in the database would have returned nothing. Follow-up actions:

- a code analyser rule that flags `IgnoreQueryFilters` and raw SQL outside approved modules;
- a filter that **throws an error** if the merchant is missing, instead of using a default;
- a list version of the cross-tenant test generator.

**Interviewer / CISO follow-up:** *Accountants are allowed to see invoices from six merchants. Does your design still work?*

**Answer:** Yes, if the request context is "the merchant chosen for this request, checked against membership", not "the merchant in the token". A view across merchants (an accountant's dashboard over all clients) is a separate endpoint.

It reads the memberships first and then fetches data per merchant. The filter is never simply turned off. When relationships get this complex, it shows we need a proper permission service, which is Q51.

---

### Q51. Design an authorisation service for VaultPay: merchants, teams, external accountants, approval limits by amount, and invoices shared between organisations.

> **The idea:** Permissions that depend on relationships and amounts are hard to express as roles alone. Model who is related to what, then add conditions.

**Short answer:**

- Use **relationship-based access control (ReBAC)** for "who is related to which object", like Google's Zanzibar system.
- Add **conditions on attributes** for amount limits.
- Keep **Entra app roles** for broad permissions at service level.
- Run it as a central decision service (OpenFGA, SpiceDB or similar), with each service enforcing the answer.
- Update relationship records from business events.
- Use consistency tokens to avoid out-of-date decisions.
- Allow a few milliseconds of delay, and **refuse by default** when it fails (fail closed).

**Full answer:**

Roles stopped working at VaultPay in month 1 (see [Chapter 3](#sec-entra-authz)): `InvoiceApprover`, `InvoiceApproverUnder5k`, `InvoiceApproverForMerchant204` and so on, until the list of roles exploded. The real questions are about relationships:

- Can an outside accountant at a bookkeeping firm view invoice 881? Yes, because the firm is the **accountant of** merchant 204, and invoice 881 **belongs to** merchant 204.
- Can this team member approve it? Yes, if they are an **approver** on the team that **owns** the cost centre, **and** the amount is within their limit.

**The model** (written like a Zanzibar schema, shown as plain text):

```text
type user
type organisation
  relations
    define member: [user]
    define admin: [user]
type merchant
  relations
    define owner_org: [organisation]
    define accountant_org: [organisation]
    define admin: admin from owner_org
    define viewer: member from owner_org or member from accountant_org
type team
  relations
    define parent: [merchant]
    define approver: [user with within_limit]
type invoice
  relations
    define merchant: [merchant]
    define owning_team: [team]
    define can_view: viewer from merchant
    define can_approve: approver from owning_team
condition within_limit(limit: double, amount: double) {
  amount <= limit
}
```

The syntax only shows the shape, and each product has its own. The **ideas** apply everywhere: objects, relations, groups of users that pass rights through relations, and conditions checked with information from the request.

```mermaid
flowchart LR
  U["User u-77"] -->|"member"| ORG["Accountancy firm"]
  ORG -->|"accountant_org"| M["Merchant m-204"]
  INV["Invoice 881"] -->|"merchant"| M
  INV -->|"owning_team"| T["Team finance-ops"]
  U2["User u-12"] -->|"approver, limit 5000"| T
  M -->|"viewer derives"| VIEW["u-77 can_view 881"]
  T -->|"approver derives"| APPR["u-12 can_approve 881<br/>if amount within limit"]
```

**At run time:**

```mermaid
sequenceDiagram
  autonumber
  participant API as Invoices API
  participant PEP as Authz client library
  participant PDP as Authorisation service
  participant Store as Tuple store
  participant Bus as Service Bus
  Bus->>PDP: Event TeamMemberAdded, write tuple team finance-ops approver u-12
  PDP->>Store: Write tuple, return consistency token zk-9921
  API->>PEP: Can u-12 approve invoice 881, amount 3200
  PEP->>PDP: POST /check, user u-12, relation can_approve, object invoice 881, context amount 3200, at least zk-9921
  PDP->>Store: Walk relations, evaluate condition
  PDP-->>PEP: allowed true, decision ID d-55
  PEP-->>API: Allow, log decision ID with the request
```

**Design decisions a principal states clearly:**

- **Consistency.** The "new enemy" problem: you remove a former employee, then share a sensitive invoice, but an out-of-date copy still sees the old membership. Zanzibar-style systems return a **consistency token** when data is written. Sensitive checks send it back to require data at least that fresh.
- **Delay and availability.** Checks happen on almost every request. Allow a few milliseconds at p99 (99% of requests). Put the decision service close to callers (per region, possibly as a sidecar with a local cache). **Refuse when it fails** for writes and money. For low-risk reads, a short-lived cached answer may be acceptable. Write that rule down.
- **Filtering lists.** "Show me the invoices I can see" cannot call `check` 10,000 times. Use the engine's feature for listing objects, or filter in the database by merchant membership first and then check the page shown.
- **Who owns the data.** Services own their business data. The permission service owns **relationships**. Relationship records (tuples) are written from business events. A reconciliation job compares them with the master tables, because when they drift apart, permissions break without anyone noticing.
- **Policy as code.** The model lives in a repository with review, tests ("u-77 must not approve 881") and versioned releases.
- **Audit.** Every decision has an ID logged with the request, so Rekha can answer "why could this person see that?"

**What great candidates add:**
- They know the options: OpenFGA and SpiceDB (based on Zanzibar ideas), Cedar (a policy language that supports attributes and relationships), OPA (a general policy engine). They choose by how well the model fits and how hard it is to run, not by fashion.
- They keep **broad** permissions in Entra app roles (may this client call the Payouts API at all?) and **detailed** permissions in the permission service. Putting per-object permissions in tokens causes the large token problem from Q41.
- They introduce it in stages: one area first (invoices), then shadow mode (run both and compare old and new decisions), then enforce.

**Red flags:**
- Putting every permission in the JWT.
- A central permission service with no cache, no delay budget and no plan for when it is down.
- "We'll build our own graph engine."

**Interviewer / CISO follow-up:** *The permission service is down. What happens to payments?*

**Answer:** Payment approvals are refused (fail closed). The user sees "temporarily unavailable", and nothing is approved without a decision. Meera and Sanjay approved that business choice.

It comes with an SLO (service target) for the decision service at least as strict as for payments. It runs in several zones, with local caches with short lives for read-only checks. The worst result would be a fallback that silently allows.

A slow "no" can be fixed later. A wrong "yes" on a payout cannot.

**Interviewer / CISO follow-up:** *How do you move 20 services from scattered role checks to this without switching everything at once?*

**Answer:** Shadow mode. Each service keeps its old check, also calls the new service, and logs both decisions. A dashboard shows where they disagree, by endpoint.

Fix the model until the only disagreements are cases where the old logic was wrong (there will be some, which is free bug finding). Then switch enforcement one endpoint at a time, starting with the lowest-risk reads, with a feature switch to go back.

---

### Q52. The receipt-image fetcher had an SSRF that could reach the instance metadata service. Design SSRF defences for a cloud environment, not just this one bug.

> **The idea:** Don't rely on checking addresses in one place. Limit what the fetching service can reach and what identity it holds.

**Short answer:** Best: **do not download URLs that users give you** at all. Accept uploads, or download only from an allowed list of hosts. If you must, isolate the download service:

- its own compute with **no managed identity** (or one with no roles);
- outgoing traffic only through Azure Firewall with a list of allowed domain names (FQDN);
- DNS results checked against private, loopback (the machine itself) and link-local ranges at the moment of connecting;
- redirects checked again;
- size and time limits.

Platform protections such as the `Metadata: true` header that Azure IMDS requires help, but they are the last defence, not the first.

**Full answer:**

In month 5 ([Chapter 7](#sec-owasp-web-api)), the pen tester sent a receipt "URL" pointing at `169.254.169.254`. The download service was a general web proxy that let the caller set headers. Azure IMDS requires the `Metadata: true` header and rejects requests containing `X-Forwarded-For`.

That is its built-in protection against SSRF, so a plain `GET` from a simple download service would usually fail. But this service passed on the caller's headers. So the request worked, and the token address returned a token for the service's identity.

That identity had `Storage Blob Data Contributor` on the receipts account.

```mermaid
sequenceDiagram
  autonumber
  participant Att as Attacker
  participant API as Receipts API
  participant F as Fetcher
  participant IMDS as Instance metadata 169.254.169.254
  participant Store as Storage account
  Att->>API: POST /receipts/import with url pointing at the metadata identity endpoint and header Metadata true
  API->>F: Fetch this URL with these headers
  F->>IMDS: GET /metadata/identity/oauth2/token with resource storage and header Metadata true
  IMDS-->>F: 200, access token for the fetcher identity
  F-->>API: Body contains the token
  API-->>Att: Import failed, here is what we received
  Att->>Store: GET every receipt blob with the stolen token
  Store-->>Att: 200, other merchants' receipts
```

Every arrow in that diagram is a chance to break the chain. The layered design:

| Layer | Control | Breaks which step |
|---|---|---|
| **Product** | Merchants upload images or forward emails; download by URL is limited to an allowed list of known receipt providers | Step 1 |
| **Building the request** | The download service never passes on the caller's headers; fixed method, fixed headers | Step 2 |
| **Target checks** | Look up the DNS name, reject private, loopback, link-local and metadata ranges (IPv4 and IPv6), connect to the **checked IP** to defeat DNS rebinding. Check each redirect again or turn redirects off | Step 3 |
| **Network** | Download service in its own subnet, outgoing traffic through Azure Firewall with allowed domain names, no route to internal ranges | Step 3 |
| **Identity** | The download service's compute has **no managed identity**; it puts results on a queue, and another component with storage rights reads them | Step 4 |
| **Output** | Never return downloaded content or error details to the caller; check that the response is an image | Step 5 |
| **Data** | Each merchant can read only their own receipts; alerts on unusual bulk reading | Step 6 |

```mermaid
flowchart LR
  USER["Merchant"] --> API["Receipts API<br/>allow-listed providers only"]
  API --> Q1["Service Bus<br/>fetch request"]
  Q1 --> F["Fetcher<br/>no identity, own subnet"]
  F --> FW["Azure Firewall<br/>FQDN allow list"]
  FW --> EXT["Receipt provider"]
  F --> Q2["Service Bus<br/>image bytes reference"]
  Q2 --> PROC["Processor<br/>Managed Identity, write only"]
  PROC --> ST["Storage account<br/>per-merchant containers"]
```

In .NET, put target checks in `SocketsHttpHandler.ConnectCallback`. It runs after the DNS lookup, with the actual IP being connected to. So a host name that gives a different answer the second time cannot get past the check. The classic mistake is checking only the URL text, before the lookup.

Other Azure compute types have their own identity address. App Service and Functions provide `IDENTITY_ENDPOINT` and require an `X-IDENTITY-HEADER` secret from the environment, which plain SSRF cannot read. That helps.

But if the attacker can run code or control headers, the protection is gone. The real control is not giving the download service an identity worth stealing.

**What great candidates add:**
- SSRF is now part of **A01 Broken Access Control** in the OWASP Top 10:2025 . It is still **API7** in the API Security Top 10 2023. They name both, briefly.
- **Blind SSRF** (no response comes back) still lets attackers scan internal ports by measuring time, and hit internal addresses that change things. Hiding the output is not enough on its own.
- They look for the same pattern elsewhere. Examples: registering webhook URLs, PDF makers that load outside resources, URL previews and SVG image processing. Also XML external entities, and "import from URL" features in admin tools.

**Red flags:**
- A block list of text such as "localhost" and "169.254".
- "IMDS needs a header, so we're safe."
- Downloading inside the same service that holds the storage credentials.

**Interviewer / CISO follow-up:** *An attacker registers a webhook URL whose DNS first gives a public IP, then 10.0.4.7. How does your design handle it?*

**Answer:** That is DNS rebinding. Checking only when the URL is registered is useless. The webhook sender looks up the name when it sends, checks the resulting IP and connects to that exact IP (through the connect callback).

So a second lookup cannot change the target. The sender also lives in a separate subnet whose firewall has no route to internal ranges. So even a bug in the check cannot reach `10.0.4.7`.

**Interviewer / CISO follow-up:** *Where would you look for SSRF in the AI expense assistant?*

**Answer:** Anywhere the model can cause a download. Examples: a "look up this supplier's website" tool, a browsing tool, or opening links in receipts. Also image URLs in model output that the app displays. Tools that download must use the same isolated download service.

And the model must never choose any URL it likes for tools that carry an identity. That leads to Q53.

---

### Q53. VaultPay wants its AI expense assistant to issue refunds and update expense policies through tools. Design the security architecture.

> **The idea:** Treat the model's output as a suggestion from someone you don't trust. Rules outside the model decide what really happens.

**Short answer:** Treat the model as an **untrusted part that suggests actions**, never one that holds power.

- Every tool call goes through a **policy gateway** that checks permission as the end user (not as a powerful agent identity).
- Fixed limits are enforced outside the model.
- High-impact actions (refunds, policy changes) need **confirmation by a person outside the chat**.
- Break the "lethal trifecta": private data, untrusted content and a way to send data out, all together.
- Filter hidden instructions with Prompt Shields, log everything, and attack-test (red-team) before launch.

**Full answer:**

Month 6's incident ([Chapter 8](#sec-owasp-llm)): a receipt image contained text that the vision model read as instructions. The assistant had a `refund` tool running with a powerful service identity, and it tried a refund the user never asked for.

That is **LLM01 Prompt Injection** (hidden instructions steering the model) meeting **LLM06 Excessive Agency** (the AI has more power than it needs). Both are from the OWASP Top 10 for LLM Applications 2025.

You cannot make the model immune to injection. Assume it will sometimes follow hostile instructions. Design so that **when it does, nothing bad happens without a person noticing**.

```mermaid
sequenceDiagram
  autonumber
  participant U as Merchant user
  participant App as Expense app via BFF
  participant Ag as Assistant orchestrator
  participant LLM as Model deployment
  participant GW as Tool policy gateway
  participant Conf as Confirmation service
  participant Ref as Refunds API
  U->>App: Why was this expense rejected, receipt attached
  App->>Ag: User request with user token context
  Ag->>Ag: Prompt Shields on the receipt text, flag injection attempt
  Ag->>LLM: System prompt, user question, receipt text marked as untrusted data
  LLM-->>Ag: Proposed tool call refund 940 to card ending 4410
  Ag->>GW: Tool call refund with user context
  GW->>GW: Is refund allowed for this user, this merchant, this amount, this session
  GW->>Conf: High-impact action, require out-of-band confirmation
  Conf->>U: Push to the mobile app, approve refund of 940 pounds, step-up required
  U-->>Conf: Decline, I never asked for this
  Conf-->>GW: Declined
  GW-->>Ag: Denied, recorded as suspected injection
  Ag-->>App: I can't do that. I've flagged this receipt for review.
```

**The controls, in layers:**

| Layer | Control | Why it works without trusting the model |
|---|---|---|
| **Identity** | Tools run **as the user** (OBO or a token tied to the user), with the user's rights, not a powerful agent identity | The model cannot do anything the user could not |
| **Tool design** | Narrow tools (`propose_refund(expense_id)`), not general ones (`call_api(url, body)`); the server looks up amounts and targets by ID | The model cannot choose where money goes |
| **Policy gateway** | Fixed checks in code: maximum amounts, daily limits, allowed states, rate limits | Rules a prompt cannot argue with |
| **Person in the loop** | Confirmation outside the chat, showing the real details of the action, with step-up for money | The confirmation is outside the conversation the attacker controls |
| **Input filtering** | Prompt Shields for direct and hidden injection, content marked as data | Reduces attempts, with no guarantee |
| **Trifecta** | The assistant that reads untrusted receipts has no tool that sends data out (no email, no free web fetching) | Removes the way to send data out |
| **Output handling** | Model output is encoded before display; no Markdown images from any URL | Blocks data leaking through displayed content |
| **Watching** | Every prompt, tool suggestion, decision and confirmation logged with IDs (without card data) | Detection and investigation |
| **Budget** | Limits on tokens and tool calls per session (LLM10 Unbounded Consumption) | Stops endless loops and cost attacks |

**Policy changes** (the assistant changing a merchant's expense policy) are treated like code changes. The assistant writes a draft change, and an admin reviews the difference and approves it in the admin console. The assistant never applies policy itself.

**What great candidates add:**
- They separate actions that can be **undone** (draft a reply, sort an expense into a category), which can run automatically. The others are actions that **cannot be undone or move money**, which always need confirmation.
- They attack-test with a collection of hidden instructions in receipts, emails and PDFs, and keep it as a test set that runs again. The Azure AI Playbook track covers [red-teaming and guards](#azure-production/h-red-teaming).
- They know the same principles apply to coding agents in the build pipeline: see the Agentic SDLC track's [excessive agency](#agentic-security/h-excessive-agency) and [lethal trifecta](#agentic-security/h-the-lethal-trifecta) sections.

**Red flags:**
- "We'll tell the model in the system prompt not to issue refunds unless asked."
- An agent identity with Contributor on the subscription "so it can help with anything".
- Confirmation inside the chat ("Type YES to confirm"), which the injected content can also produce.

**Interviewer / CISO follow-up:** *The product team says the confirmation step ruins the feature. What is your compromise?*

**Answer:** Make confirmation match the impact.

- Some refunds need only one tap to confirm in the app, without step-up. The refund is under a small limit, goes to the original payment method, and is for an expense the user is looking at now. It is also within a daily maximum.
- Refunds above the limit, to a different target, or many at once: step-up required.
- Policy changes: always admin review.

We measure how often good users are slowed or blocked, and adjust limits together with Sanjay, not alone. What I will not accept is no confirmation at all for moving money.

**Interviewer / CISO follow-up:** *How would you detect that the assistant is being attacked at scale?*

**Answer:** Signals:

- Prompt Shields detections per merchant and per document source;
- how often the policy gateway refuses tool suggestions;
- rejected confirmations (a user saying "I never asked for this" is very useful);
- unusual sequences of tool calls.

These go into Sentinel with a response plan: set aside the source document and tell the merchant. If it is a campaign (the same content across merchants), block the pattern and restrict the allowed tools while we investigate.

---

## Part D · Zero Trust, compliance and the supply chain

### Q54. VaultPay has 20 services on Azure, an office network, a VPN everyone uses, an on-premises Active Directory synced to Entra, and a legacy settlement server in a colocation facility. Design Zero Trust for this hybrid estate, and tell me what you'd do first.

> **The idea:** Network location stops being proof. Identity and device health decide access, and you start where the risk is highest.

**Short answer:** Zero Trust means **every access decision uses identity, device health and context, never just which network you are on**.

- Make Entra ID the central control point for every way in.
- Protect the bridge between old and cloud identity (on-premises AD and the sync server) as tier 0 (the most critical).
- Replace the VPN, which opens the whole network, with access per application.
- Put data stores behind Private Endpoints (private network addresses), and split workloads into separate network areas.

First 90 days: phishing-resistant MFA and Conditional Access for everyone, PIM for admins, lock down the tier-0 sync servers, and close the public SQL address.

**Full answer:**

The month-3 crisis in [Chapter 5](#sec-zero-trust) was a flat network (no internal walls) where "internal" meant "trusted". The VPN made it worse. Once connected, a laptop could reach the server in the rented data centre (colo), the office printers. It could also reach anything with a private IP in Azure linked to the office.

**The principles, applied to VaultPay:**

| Principle | What it means here |
|---|---|
| **Verify explicitly** | Conditional Access checks every sign-in: user risk, sign-in risk, device compliance, location, sign-in strength |
| **Least privilege** | Access per app instead of a VPN to the whole network; PIM for admin roles; limited managed identities for services |
| **Assume breach** | Split networks, Private Endpoints, logs sent to Sentinel, identity servers isolated as tier 0 |

```mermaid
flowchart TB
  USER["Staff on any network"] --> CA["Microsoft Entra ID<br/>Conditional Access on identity, device, risk"]
  CA --> GSA["Entra Private Access<br/>per-app tunnels"]
  CA --> SAAS["SaaS and the admin console<br/>via SSO"]
  GSA --> COLO["Settlement server<br/>colo, one port"]
  GSA --> ONPREM["Office file shares"]
  CA --> AFD["Azure Front Door<br/>WAF"]
  AFD --> APIM["Azure API Management"]
  APIM --> SVC["Microservices<br/>Managed Identity"]
  SVC --> PE["Private Endpoint"]
  PE --> SQL["Azure SQL<br/>public access off"]
  DC["On-premises AD and sync server<br/>tier 0"] -->|"syncs identities"| CA
```

**The hybrid identity bridge is tier 0.** Some people control the on-premises domain controllers, or the server running Entra Connect Sync (or the agents for Cloud Sync). They have great power. They can often take over cloud identities too. A sync server holds very powerful credentials for both directories. So treat these servers like domain controllers:

- no internet browsing;
- administer them only from special locked-down computers;
- Defender for Identity on the domain controllers, and Defender for Endpoint on everything.

Keep cloud admin accounts **cloud-only**, so a break-in on-premises does not sync into Global Administrator. Consider whether Cloud Sync (lighter agents) fits better than Connect Sync, and check the current feature comparison.

**Replace the VPN with access per app.** Microsoft's Security Service Edge product, Global Secure Access, includes **Entra Private Access**. It offers specific private applications (the settlement server's management port, the office file share) to specific groups, with Conditional Access on each.

A hacked laptop then reaches only the apps its user is allowed to use, not a whole network.

```mermaid
sequenceDiagram
  autonumber
  participant Lap as Staff laptop with GSA client
  participant Entra as Microsoft Entra ID
  participant GSA as Global Secure Access edge
  participant Conn as Private network connector in colo
  participant Srv as Settlement server
  Lap->>Entra: Request access to app settlement-admin
  Entra->>Entra: Conditional Access, compliant device, phishing-resistant MFA, user in group
  Entra-->>Lap: Token for the Private Access app
  Lap->>GSA: Tunnel traffic for settlement-admin host and port only
  GSA->>Conn: Forward over outbound-initiated connection
  Conn->>Srv: TCP 8443
  Srv-->>Lap: Admin console
  Note over Lap,Srv: Any other colo host or port is unreachable from this laptop
```

**Order of work (principals are judged on this part):**

| Phase | Weeks | Work | Why first |
|---|---|---|---|
| 1 | 0 to 6 | Phishing-resistant MFA for admins, MFA for all, block old-style sign-in, PIM, break-glass (Q49) | Identity attacks are the most common way in, and these are cheap |
| 2 | 0 to 6 | Lock down domain controllers and the sync server (tier 0); close public SQL; Private Endpoints for data stores | Removes the two disaster paths |
| 3 | 6 to 16 | Device compliance in Conditional Access; Private Access for colo and office apps, VPN shrinking app by app | Removes trust based on the network |
| 4 | 12 to 24 | Split the Azure network (hub-and-spoke with Azure Firewall), workload identities everywhere, Sentinel analysis | Stops attackers moving sideways |
| 5 | Ongoing | Sort data by sensitivity, continuous access evaluation, shut down the VPN | The long remaining work |

The network detail is in the Azure Infrastructure track's [hub-and-spoke chapter](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

**What great candidates add:**
- They say what they will **not** do yet: for example, no service mesh mTLS everywhere in phase 1 when managed identity already proves which service is calling.
- Results you can measure: share of sign-ins with phishing-resistant MFA, and number of permanent admins. Also the number of apps still reachable only by VPN, and public addresses on data stores.
- Old protocols: the settlement server may use NTLM or Kerberos. Private Access can carry these, but the server itself still needs patches or isolation, because Zero Trust does not fix an unpatched machine.

**Red flags:**
- "Zero Trust is a product we buy."
- Starting with very fine network splitting while admins still have permanent Global Administrator.
- Forgetting the sync server.

**Interviewer / CISO follow-up:** *The CFO (finance head) asks why we need this if we have a firewall. You have one minute.*

**Answer:** "Our firewall decides who gets *into the building*. Almost every serious break-in today starts with someone who is already inside: a stolen password, a tricked laptop, a supplier's account. Zero Trust checks who you are, whether your device is healthy and whether you need this exact system, every time. So one stolen password opens one door, not every door. The first phase costs mostly licences we already pay for and six weeks of the identity team."

**Interviewer / CISO follow-up:** *The supplier of the settlement server says their software needs domain admin. What now?*

**Answer:** Challenge it with proof. Most "needs domain admin" claims mean "we never tested with less". Test with a limited delegated account in a lab.

If it truly needs high rights, isolate it: its own domain or a separate management forest, access only through Private Access with PIM-style approval, and close monitoring. Record the remaining risk with an end date, and plan to replace it.

---

### Q55. The PCI DSS assessment is in five months. VaultPay's whole Azure estate is currently considered in scope. How do you reduce PCI scope?

> **The idea:** The less card data touches your systems, the less you must protect and prove. Remove it first, then separate what is left.

**Short answer:** **You do not have to protect card numbers you never touch.**

- Move card entry to the payment service provider's (PSP) hosted fields or payment page, so full card numbers (PANs) never reach VaultPay's servers.
- Replace stored card numbers with the PSP's tokens (stand-in values).
- **Separate** whatever still touches card data into a small, isolated environment with its own subscription, network, identities and pipeline.
- Prove the separation with testing.

The scope shrinks from 20 services to a few.

**Full answer:**

PCI DSS scope is the **cardholder data environment** (CDE). These are systems that store, process or send card data or sensitive authentication data. Scope is the CDE **plus** systems that are connected to it or can affect its security.
With a flat network and shared admin accounts, everything can affect it. So everything is in scope. That is VaultPay today.

**Step 1: find how data flows.** Where does a card number enter, where does it go, where is it stored? VaultPay found four paths:

- the web checkout form posting card numbers to the Payments API;
- the mobile apps doing the same;
- an old "card on file" table in the Payments database;
- (the surprise) Application Insights request logs saving full request bodies, including card numbers.

**Step 2: stop touching card numbers.**

```mermaid
sequenceDiagram
  autonumber
  participant Br as Payer browser
  participant VP as VaultPay checkout page
  participant PSP as PSP hosted fields iframe
  participant PSPAPI as PSP API
  participant Pay as VaultPay Payments API
  Br->>VP: GET /checkout
  VP-->>Br: Page with iframe from the PSP domain, CSP allows only that frame source
  Br->>PSP: Card number typed directly into the PSP iframe
  PSP->>PSPAPI: Card data to the PSP, never to VaultPay
  PSPAPI-->>PSP: Single-use payment token
  PSP-->>Br: postMessage with the token only
  Br->>Pay: POST /payments with token, amount, merchant
  Pay->>PSPAPI: Charge with token, authenticated with VaultPay credentials
  PSPAPI-->>Pay: Authorised, reusable card reference
  Pay->>Pay: Store PSP reference and last four digits, no PAN
```

Mobile apps switch to the PSP's native SDK, which does the same. The card-on-file table is moved to PSP tokens (the PSP can import card numbers with its own secure process) and then **securely deleted**.

Logging is fixed: no request body logging for payment routes, and a filter that removes anything that looks like a card number. A test sends a test card number and checks it never appears in logs.

> **Watch out!** Moving to hosted fields does not take the checkout page fully out of scope. A script injected into the outer page can cover or change the inner frame (iframe). PCI DSS v4.0.1 requirements 6.4.3 (managing payment page scripts) and 11.6.1 (detecting unapproved changes to payment pages) aim at exactly this. The PCI Council changed the SAQ A (short self-assessment) eligibility rules around them in 2025. Check the current SAQ and your assessor's (QSA's) view. The controls are CSP, Subresource Integrity (checking script fingerprints) and a list of scripts. The React track covers [CSP in practice](#react-security/h-how-it-works-in-plain-english).

**Step 3: separate what remains.** Some functions might still handle card data (for example, if VaultPay acts as a service provider for merchants in ways that need it). Put them in a **CDE landing zone**:

- a dedicated subscription under its own management group, with stricter Azure Policy;
- its own virtual network, with Azure Firewall rules allowing only defined flows;
- its own Key Vault with HSM keys;
- separate admin groups through PIM;
- a separate pipeline with its own federated identity;
- no shared jump servers.

```mermaid
flowchart LR
  subgraph OUT["Out of scope"]
    WEB["Angular SPA and BFF"]
    SVC["18 microservices"]
  end
  subgraph CON["Connected, in scope"]
    PAY["Payments API<br/>tokens only"]
  end
  subgraph CDE["CDE landing zone"]
    VAULT["Card reference service"]
    KV["Key Vault<br/>HSM keys"]
  end
  WEB --> PAY
  SVC --> PAY
  PAY -->|"Azure Firewall<br/>one port, one identity"| VAULT
  VAULT --> KV
  PSP["Payment service provider"] --> PAY
```

**Step 4: prove it.** The separation must be checked by penetration testing. PCI DSS requires this at least once a year, and more often for service providers (check the current rule for your type). Give the assessor (QSA) data flow diagrams, network diagrams, the Azure Policy assignments and the test results.

The governance side (scope decisions, risk acceptance, evidence) is in the Enterprise Architecture track's [PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch).

**What great candidates add:**
- They ask whether VaultPay is assessed as a **merchant**, a **service provider** or both. This matters because it changes the reporting level, how often testing happens and who the QSA reports to.
- **Sensitive authentication data** (CVV, full card stripe data, PIN) must never be stored after the payment is approved, even encrypted.
- Reducing scope also **reduces cost**: every system out of scope is one the QSA does not check.

**Red flags:**
- "We encrypt card numbers, so we're out of scope." Encryption does not remove scope if you hold the keys.
- "Tokenisation" by hashing card numbers. There are few enough possible card numbers that an attacker can try them all and reverse the hash.
- Forgetting logs, backups, analytics exports and support tools.

**Interviewer / CISO follow-up:** *A support engineer asks to see full card numbers to solve disputes. Do you allow it?*

**Answer:** No. Solve disputes with the PSP reference, the last four digits, the expiry date and the PSP's dispute tools. The PSP already holds the card number in its own compliant system.

Giving support access to card numbers would pull their tools, laptops and identities into scope. The answer to "I need the card number" is almost always "you need a better reference".

**Interviewer / CISO follow-up:** *Five months is short. If you can only do two things, which?*

**Answer:** Hosted fields on web and mobile (removes the biggest data flow). Also the log filtering fix plus deleting old logs (removes the most worrying stored copy). Together they take most systems out of scope.

The card-on-file move comes next. If it cannot finish in time, that table and its service become the CDE for this assessment, tightly separated. The move then finishes before the next one.

---

### Q56. A widely used library in VaultPay's .NET services is reported compromised at 09:00. You don't yet know if you're affected. Lead the response.

> **The idea:** You can't respond until you know where the library is used. Use build records to find it, then contain and check.

**Short answer:** Declare an incident and find the scope **with data**.

1. Search the SBOM index (the list of parts in each build) for the package and bad versions.
2. Match the hits to running image digests and deployments.
3. Contain at the same time: block the versions in the internal package feed, pause pipelines that downloaded them, and keep evidence.
4. If you are hit, assume the bad code ran with the build or runtime identity.
5. List every credential it could reach, and change them all as one batch.
6. Rebuild from known-good lockfiles, redeploy by digest, hunt for misuse, and let legal decide on notifications.

Communicate once, correctly, with VEX statements (whether you are actually affected) for customers.

**Full answer:**

This is the month-7 incident from [Chapter 9](#sec-devsecops), run again with the controls VaultPay built afterwards. The difference is mostly **time**: finding the scope took 20 minutes instead of 30 hours.

```mermaid
sequenceDiagram
  autonumber
  participant Adv as Advisory feed
  participant OC as Security on-call
  participant IC as Incident commander
  participant SB as SBOM index
  participant Feed as Azure Artifacts feed
  participant K8s as AKS clusters
  participant Leg as Legal
  Adv->>OC: Package Acme.Http.Utils 7.2.1 and 7.2.2 malicious
  OC->>SB: Find components with purl for those versions
  SB-->>OC: 2 images, payouts-api and receipts-worker, built in the last 48 hours
  OC->>IC: Declare SEV2, affected images found
  IC->>Feed: Block versions 7.2.1 and 7.2.2 upstream
  IC->>K8s: Which deployments run those digests
  K8s-->>IC: receipts-worker in prod, payouts-api only in staging
  IC->>IC: Preserve, snapshot nodes, export logs, list identities the pods held
  IC->>IC: Batch-rotate secrets those identities could read, revoke tokens
  IC->>K8s: Roll back to previous signed digests
  IC->>Leg: Facts so far, no customer data access evidence yet
  Leg-->>IC: Hold notifications pending hunt, start decision log
```

**Important judgement calls:**

- **Did the bad code run at build time or at run time?** Was it in an install script (affects build machines)? Or in the library's normal code (affects running services)? The answer decides which identities to treat as stolen.
  NuGet packages cannot run any install script they like, as npm `postinstall` can. But MSBuild targets in a package can run during the build. Normal code runs with the service's identity. Assume both until analysis shows otherwise.
- **Roll back or roll forward?** Going back to the previous signed image digest is fast and safe if that version did not contain the bad code. Admission control that requires signatures means a rollback can only deploy images VaultPay built.
- **List first, then change all credentials in one batch.** Not one secret at a time.
- **Hunt.** For the receipts-worker's managed identity: Entra sign-ins from unexpected IP addresses, unusual Key Vault reads, storage access volume. Also check outgoing connections from the pods. (Azure Firewall logs show attempts to reach unknown hosts, which the allowed list should have blocked.)
- **Customers.** Large customers will ask "are you affected?" within hours. The communications lead answers with a reviewed statement. When VaultPay contains a component but cannot be exploited through it (payouts-api in staging only), a **VEX** statement records that exactly.

**If VaultPay is the publisher** (for example its mobile SDK that merchants build into their apps), the job changes. Withdraw the bad version, publish a fixed one, tell users of it through every channel, publish indicators of compromise (signs to look for).

Work with the package registry. That is a supplier's duty, and it is in VaultPay's contracts.

**What great candidates add:**
- They separate **known-vulnerable** (a CVE, a published flaw: patch it) from **known-malicious** (an incident: assume it ran).
- They mention the team habits: the incident commander rota, the written first-hour plan and quarterly practice exercises made 20 minutes possible.
- They plan the review question "where did we get lucky?" in advance.

**Red flags:**
- "Run `dotnet list package` on every repo" as the way to find the scope. Code repositories are not what is running.
- Upgrading to the next version without checking that it is clean.
- Telling customers "not affected" before the hunt is finished.

**Interviewer / CISO follow-up:** *The SBOM says payouts-api in production does not contain the package. But a developer says they patched it by hand last week. What do you do?*

**Answer:** Trust what is actually built and running, and check the claim. Admission control should run only signed images with SBOMs. Then a hand patch either went through the pipeline (and has an SBOM), or it did not run.

If we find a running image without a valid signature, that is a second incident: a control was bypassed. Either way, I would get the running digest from the cluster, check its signature and SBOM directly, and not rely on anyone's memory.

**Interviewer / CISO follow-up:** *How do you know your SBOMs are complete?*

**Answer:** We create them from the built image, not from the package list files. We also test the tool that creates them: a test package deliberately put in a test image must appear in its SBOM, or the build fails.

We compare the number of components across builds too, and alert on sudden drops, which usually mean the tool missed a layer.

---

## Part E · Live architecture rounds

### Q57. Threat-model VaultPay's instant payouts feature, live, in 30 minutes. I'll play the product manager.

> **The idea:** With little time, agree the scope and follow a fixed timetable. Spend most effort where money can move.

**Short answer:** Set strict times:

- 3 minutes: scope and what must be protected;
- 7 minutes: draw the data flow diagram with trust boundaries;
- 12 minutes: STRIDE on each part, focused on the money path;
- 5 minutes: rank by impact and likelihood;
- 3 minutes: fixes, owners and what ships.

The top threats for instant payouts are:

- **account takeover, then a bank detail change and a payout**;
- **double payouts from retries and requests at the same moment**;
- **permission flaws on payout targets**;
- **fake bank callbacks**.

**Full answer:**

*"Can we skip the drawing?"* asks the interviewer, who plays the product manager. *"We ship on Thursday."*

*"Give me seven minutes for it,"* says the candidate. *"Then we argue about the same picture."*

This is [Chapter 6](#sec-threat-modeling)'s method, done as a strong candidate runs it in a room.

**Minutes 0 to 3: scope.** "Instant payouts let a merchant move their available balance to their bank account in seconds, for a fee. Assets (what to protect): merchant balances, bank account details, the sign-in secrets for the payout system. Actors: merchant admins, merchant staff, VaultPay operations, the partner bank, attackers with stolen merchant passwords, dishonest staff. Not covered today: the bank's own systems."

**Minutes 3 to 10: data flow diagram.**

```mermaid
flowchart LR
  MA["Merchant admin<br/>web or mobile"] -->|"TB1 internet"| AFD["Azure Front Door<br/>WAF"]
  AFD --> BFF["BFF"]
  BFF -->|"user token"| PAYO["Payouts API"]
  PAYO --> LED["Ledger API"]
  PAYO --> RISK["Risk engine"]
  PAYO --> BANKD["Bank details store"]
  PAYO -->|"TB2 partner"| RAIL["Bank partner<br/>payout rail"]
  RAIL -->|"callback"| HOOK["Webhook receiver"]
  HOOK --> LED
  OPS["VaultPay ops console"] --> PAYO
```

**Minutes 10 to 22: STRIDE on the money path.**

| # | Element | STRIDE | Threat | Mitigation |
|---|---|---|---|---|
| T1 | Merchant admin session | Spoofing | Account taken over by phishing, then payout to the attacker's account | Phishing-resistant step-up for payouts (Q45), new device notices |
| T2 | Bank details store | Tampering | Attacker changes bank details, then pays out at once | **Waiting period** (for example 24 to 72 hours) for new targets, confirmation sent to the old contact details, step-up to change |
| T3 | Payouts API | Elevation | A staff user (not admin) starts payouts (BFLA) | Permission check on the payout action, ReBAC role (Q51) |
| T4 | Payouts API | Tampering | Payout to a bank account ID that belongs to another merchant (BOLA) | Target found by ID only inside the merchant's own records (Q50) |
| T5 | Payouts API to Ledger | Tampering | Double payout from client retries or requests at the same moment | **Idempotency key** per payout, ledger rule "balance cannot go below zero", only one writer at a time per merchant balance |
| T6 | Webhook receiver | Spoofing | A fake "payout failed" callback puts money back and causes a second payout | mTLS or signature checks on callbacks, confirm with the bank system's API before acting |
| T7 | Payouts API | Repudiation | Merchant claims they never asked for a payout | Signed audit record with step-up proof (`acrs`, sign-in time, device) |
| T8 | Payout system sign-in secrets | Information disclosure | The bank system's API key leaks from settings | Key Vault, one managed identity, regular changes (Q46, Q47) |
| T9 | Payouts API | Denial of service | Many payout attempts use up the partner's request limits | Per-merchant speed limits in APIM and in code |
| T10 | Operations console | Elevation | A dishonest staff member redirects a payout | Two people must approve manual payouts, PIM, alerts |

**Minutes 22 to 27: rank.**

```mermaid
quadrantChart
  title Instant payouts threats, likelihood vs impact
  x-axis Low likelihood --> High likelihood
  y-axis Low impact --> High impact
  quadrant-1 Must fix before launch
  quadrant-2 Fix before scale
  quadrant-3 Monitor
  quadrant-4 Fix soon
  T1 ATO then payout: [0.85, 0.9]
  T2 Bank detail swap: [0.75, 0.9]
  T5 Double payout: [0.6, 0.75]
  T6 Forged callback: [0.35, 0.8]
  T4 BOLA destination: [0.4, 0.85]
  T3 Staff initiates: [0.45, 0.55]
  T10 Insider reroute: [0.2, 0.85]
  T9 Velocity abuse: [0.5, 0.35]
```

**Minutes 27 to 30: decide.** "These block the launch: T1, T2, T4, T5. They are the ones where a single failure sends money to the wrong place. T6 and T10 must be done before we open to all merchants. T9 can ship with simple limits and be adjusted later. Owners: Anjali's team for T4 and T5, Vivek for the T1 step-up, product for the screen design of the T2 waiting period."

The "PM" may push back ("a waiting period destroys the instant in instant payouts"). The principal answer is a trade. The waiting period applies only to **new** targets. Existing checked targets are paid at once. Fraud follows a change of bank details, so that is where the delay belongs.

**What great candidates add:**
- They write threats as **attacker stories** ("an attacker who tricked a merchant admin adds their own bank account and pays out the balance"). Product people understand stories like this.
- They name **misuse cases** as well as security threats: refund-then-payout tricks, accounts used to move stolen money (mule accounts).
- They leave with a **living document**: the threat model goes into the repository next to the code and is updated when the feature changes.

**Red flags:**
- Spending 20 minutes on the drawing style of the diagram.
- Treating every STRIDE cell as equal instead of ranking.
- Ignoring misuse of business rules because "that's fraud, not security".

**Interviewer / CISO follow-up:** *You only have time for one control before launch. Which?*

**Answer:** The waiting period for new payout targets, with a notice to the existing contact details. Most real payout fraud goes "take over the account, change where the money goes, withdraw". That control breaks the chain even when sign-in protection fails, and it is cheap to build.

Step-up is a close second, but it depends on users having set up strong sign-in methods.

**Interviewer / CISO follow-up:** *How do you stop this threat model from going out of date?*

**Answer:** Tie it to changes:

- a question in the pull request template ("does this change a trust boundary, a data store or a money flow?") that links to the model;
- a security champion (a team member who cares for security) who owns it;
- a review whenever a new outside integration or a new kind of actor appears.

Also feed incidents back in: every incident or pen test finding about this feature becomes a row in the model.

---

### Q58. VaultPay is acquiring a 15-person startup that does AI receipt extraction. You have two weeks to review its security architecture before the deal closes and integration begins. How do you run it, and what do you deliver?

> **The idea:** You can't fix everything before a deal closes. Find what could harm you, and block connections until it is fixed.

**Short answer:** Review **risk to VaultPay**, not perfection. What could the startup bring into VaultPay (stolen identities, leaked secrets, weak code, legal duties about data)? What must be true before any connection of network, identity or data?

Run it in three rounds: most valuable assets and data, then identity and secrets, then cloud and code. Deliver a ranked list of findings, **integration gates** that block connection until the critical items are fixed, and a 30/60/90-day plan with owners.

**Full answer:**

**Days 1 to 2: set up.** Meet the startup's CTO (technology head). List the cloud accounts and subscriptions, identity provider, source control, CI, outside online services, data stores, and customers with their contracts. Ask three questions that find most problems quickly: "Who has admin to everything?", "Where are your secrets?" and "What would you do if your laptop was stolen tonight?"

**Days 3 to 10: three rounds.**

```mermaid
flowchart TB
  START["Inventory and interviews"] --> P1["Pass 1 · Crown jewels<br/>data, models, customer contracts"]
  START --> P2["Pass 2 · Identity and secrets<br/>admins, MFA, SSO, keys in repos"]
  START --> P3["Pass 3 · Cloud and code<br/>posture, exposure, pipeline, deps"]
  P1 --> RANK["Rank findings<br/>impact on VaultPay"]
  P2 --> RANK
  P3 --> RANK
  RANK --> GATES["Integration gates<br/>what must be true first"]
  RANK --> PLAN["30, 60, 90 day plan<br/>owners and dates"]
  GATES --> BOARD["Readout to Sanjay<br/>and deal team"]
  PLAN --> BOARD
```

What VaultPay's review found (a typical mix):

| # | Finding | Severity for VaultPay | Why it matters |
|---|---|---|---|
| F1 | Founders' personal accounts own the cloud; one has no MFA | Critical | One tricked founder gives away the whole environment, which will soon be connected to VaultPay |
| F2 | 41 secrets in Git history, including a production storage key | Critical | Receipts (personal data) exposed, and the key still works |
| F3 | Receipt images include card numbers in plain text, stored without masking | Critical | Brings the startup into PCI scope, and VaultPay too when they are joined |
| F4 | Customer receipts are used to train a model without clear permission in contracts | High | Legal and privacy risk, questions about the AI supply chain |
| F5 | Public storage container for "debug" uploads | High | Data exposed |
| F6 | Logs kept for 7 days only | High | No way to investigate past events |
| F7 | Dependencies years out of date, no lockfiles | Medium | Supply chain risk (Chapter 9) |
| F8 | Only one production environment, developers deploy from laptops | Medium | No change control for SOC 2 |

**Days 11 to 12: integration gates.** This is the most valuable result. Nothing is connected until these are true:

| Gate | Before... | Must be true |
|---|---|---|
| G1 | Any identity federation or guest access | F1 fixed: all admins on phishing-resistant MFA, no personal accounts with admin, break-glass set up |
| G2 | Any network connection to VaultPay | F2 and F5 fixed: secrets changed, history scanned, public containers closed; a security settings scan shows no critical findings |
| G3 | Any VaultPay data going to the startup's systems | F3 fixed: card numbers masked before storage, existing data deleted or turned into tokens; data processing agreement (DPA) and data flow review done |
| G4 | Startup code running in VaultPay's environment | Rebuilt through VaultPay's pipeline: SBOM, signing, scanning, managed identities |

**Days 13 to 14: report back.** Write one page for the deal team: what this means for price, promises in the contract and timing. Write a detailed report for engineering. Add risk list entries for Sanjay. Findings that affect the deal terms (F3 and F4) go to legal at once, not at the end.

```mermaid
quadrantChart
  title Acquisition findings, effort to fix vs risk to VaultPay
  x-axis Low effort --> High effort
  y-axis Low risk --> High risk
  quadrant-1 Plan before integration
  quadrant-2 Fix this week
  quadrant-3 Backlog
  quadrant-4 Reconsider scope
  F1 Admin MFA: [0.1, 0.95]
  F2 Secrets in Git: [0.35, 0.9]
  F3 Card numbers in images: [0.7, 0.92]
  F4 Training consent: [0.6, 0.75]
  F5 Public container: [0.1, 0.7]
  F6 Short logs: [0.25, 0.6]
  F7 Old dependencies: [0.55, 0.45]
  F8 Laptop deploys: [0.5, 0.5]
```

**What great candidates add:**
- They treat the review as the start of a relationship. The startup's engineers will be colleagues, and a review that reads like an accusation makes people hide problems. Keep it blameless, like a review after an incident.
- They assume a break-in may already have happened. Before connecting anything, check for signs (unknown admin accounts, strange sign-in places, resources nobody can explain). Buying a company that is already hacked is a known way to bring an attacker inside.
- They separate **must fix before the deal closes** (affects the deal), **must fix before integration** (technical) and **must fix within 90 days**.

**Red flags:**
- Running a general 300-item checklist and delivering it with no ranking.
- Suggesting immediate full network connection "to bring them under our controls".
- Reviewing only code and ignoring identity, data and contracts.

**Interviewer / CISO follow-up:** *The deal team wants integration in week 3 for income reasons. Gate G3 will not be met by then. What do you do?*

**Answer:** Offer a safer way to the same income. The startup can process VaultPay receipts in a **new, clean environment** built in VaultPay's landing zone, through VaultPay's pipeline. It has card number masking from day one.

Meanwhile the old environment is shut down step by step. That meets the date without bringing in the risk. If the business still wants to connect the old environment, Rajesh and Sanjay must accept that risk.

They do it in writing, with an end date and backup controls. My job is to make the trade-off clear, not to block without saying why or to approve silently.

**Interviewer / CISO follow-up:** *What would make you advise not to go ahead with the deal?*

**Answer:**

- proof of a break-in that is still going on, whose size cannot be worked out;
- legal duties about data that VaultPay cannot take on. (For example, customer data used in ways contracts or law do not allow, with no way to fix it.)
- a main product that only works by doing something VaultPay cannot do while following the rules.

These are rare. Most findings can be fixed and should affect price and timing, not the decision.

---

## Questions to ask your interviewer

At principal level, your questions are part of the assessment. Good questions show you think about the job the way they do:

- "What on the security risk list today keeps the CISO awake at night, and who owns each item?"
- "How do product teams work with security: approval gates, champions, open help hours, or all of these? Where does it break down?"
- "What was the last serious security incident, and what changed afterwards?"
- "Who decides to accept a risk, and how are exceptions tracked and ended?"
- "Who owns identity for staff, customers and workloads? One team or three?"
- "What proof does the audit team still collect by hand?"

## Your prep plan

| Day | Study | Practise |
|---|---|---|
| 1 | [The VaultPay story](#sec-story) and the [cheat sheet](#sec-cheatsheet) | Draw VaultPay's trust boundaries from memory |
| 2 | [Chapter 1, tokens](#sec-tokens) | Validate a JWT by hand: every check, in order |
| 3 | [Chapter 2, OAuth flows](#sec-oauth-flows) | Q43 out loud, then draw the BFF sequence |
| 4 | [Chapter 3, Entra and authorisation](#sec-entra-authz) | Q41 and Q42 |
| 5 | [Chapter 4, managed identity and Key Vault](#sec-managed-identity) | Q46 and Q47 |
| 6 | [Chapter 5, Zero Trust](#sec-zero-trust) | Q54, including the one-minute CFO answer |
| 7 | [Chapter 6, threat modelling](#sec-threat-modeling) | Q57 with a 30-minute timer |
| 8 | [Chapter 7, OWASP web and API](#sec-owasp-web-api) | Q50 and Q52 |
| 9 | [Chapter 8, OWASP for LLMs](#sec-owasp-llm) | Q53 |
| 10 | [Chapter 9, secure SDLC and incident response](#sec-devsecops) | Q48 and Q56 as tabletop exercises |
| 11 | [Tier 1](#sec-interview-tier1) and [Tier 2](#sec-interview-tier2) | Rapid-fire, one minute per answer |
| 12 | This page | Q49, Q51, Q55, then Q58 as a full mock with a friend playing the CISO |

## Summary

- Take the tenant from a trusted source and enforce it at every layer.
- Rotate keys with overlap, and stop trusting a stolen key first.
- Fix bug patterns with safe defaults and automatic tests.
- Treat AI model output as an untrusted suggestion.
- Reduce audit scope by not handling data you don't need.

## Sources

- RFC 9700, OAuth 2.0 Security Best Current Practice (BCP 240): https://www.rfc-editor.org/rfc/rfc9700
- RFC 10017, OAuth 2.0 for Browser-Based Applications (BCP 212): https://www.rfc-editor.org/info/rfc10017
- RFC 8693, OAuth 2.0 Token Exchange: https://datatracker.ietf.org/doc/html/rfc8693
- RFC 8705, OAuth 2.0 Mutual-TLS Client Authentication and Certificate-Bound Access Tokens: https://datatracker.ietf.org/doc/html/rfc8705
- RFC 9449, OAuth 2.0 Demonstrating Proof of Possession (DPoP): https://datatracker.ietf.org/doc/html/rfc9449
- RFC 8252, OAuth 2.0 for Native Apps: https://datatracker.ietf.org/doc/html/rfc8252
- IETF OAuth working group, Transaction Tokens (Internet-Draft): https://datatracker.ietf.org/doc/draft-ietf-oauth-transaction-tokens/
- Microsoft Learn, on-behalf-of flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-on-behalf-of-flow
- Microsoft Learn, group claims and overage: https://learn.microsoft.com/entra/identity-platform/id-token-claims-reference
- Microsoft Learn, Azure AD B2C FAQ (end of sale and support): https://learn.microsoft.com/azure/active-directory-b2c/faq
- Microsoft Learn, Entra External ID for customers FAQ: https://learn.microsoft.com/entra/external-id/customers/faq-customers
- Microsoft Learn, Conditional Access authentication context: https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-cloud-apps
- Microsoft Learn, continuous access evaluation: https://learn.microsoft.com/entra/identity/conditional-access/concept-continuous-access-evaluation
- Microsoft Learn, manage emergency access accounts: https://learn.microsoft.com/entra/identity/role-based-access-control/security-emergency-access
- Microsoft Learn, Privileged Identity Management: https://learn.microsoft.com/entra/id-governance/privileged-identity-management/pim-configure
- Microsoft Learn, workload identity federation and AKS workload identity: https://learn.microsoft.com/entra/workload-id/workload-identity-federation and https://learn.microsoft.com/azure/aks/workload-identity-overview
- Microsoft Learn, Azure Instance Metadata Service: https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- Microsoft Learn, Key Vault key rotation and access control defaults: https://learn.microsoft.com/azure/key-vault/keys/how-to-configure-key-rotation and https://learn.microsoft.com/azure/key-vault/general/access-control-default
- Microsoft Learn, Global Secure Access and Entra Private Access: https://learn.microsoft.com/entra/global-secure-access/overview-what-is-global-secure-access
- Microsoft Learn, Azure SQL row-level security: https://learn.microsoft.com/sql/relational-databases/security/row-level-security
- Microsoft Learn, Prompt Shields in Azure AI Content Safety: https://learn.microsoft.com/azure/ai-services/content-safety/concepts/jailbreak-detection
- OWASP API Security Top 10 2023: https://api-security.owasp.org/editions/2023/en/0x11-t10
- OWASP Top 10:2025: https://top10.owasp.org/2025/0x00_2025-Introduction
- OWASP Top 10 for LLM Applications 2025: https://genai.owasp.org/llm-top-10/
- OWASP Server-Side Request Forgery Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- Pang et al., "Zanzibar: Google's Consistent, Global Authorization System" (USENIX ATC 2019): https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/
- Cyber Safety Review Board, Review of the Summer 2023 Microsoft Exchange Online Intrusion (2024): https://www.cisa.gov/resources-tools/resources/CSRB-review-summer-2023-microsoft-exchange-online-intrusion
- PCI Security Standards Council, PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- NIST SP 800-207, Zero Trust Architecture: https://csrc.nist.gov/pubs/sp/800/207/final
- NIST SP 800-61 Rev. 3, Incident Response Recommendations: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- SLSA specification v1.0: https://slsa.dev/spec/v1.0/levels
- MITRE ATT&CK, T1606 Forge Web Credentials and T1195 Supply Chain Compromise: https://attack.mitre.org/techniques/T1606/ and https://attack.mitre.org/techniques/T1195/
- Microsoft Threat Modeling Tool: https://learn.microsoft.com/azure/security/develop/threat-modeling-tool
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
