---
title: Interview bank · Tier 3, principal and architect scenarios
track: Security and Identity
date: 2026-12-02
summary: Eighteen principal-level security and identity scenarios, from OBO chains and multi-tenant isolation to signing-key compromise, ReBAC, PCI scope and a live payments threat model, each answered with VaultPay sequence diagrams, red flags and hard CISO follow-ups.
---

## In short

Tier 1 checked that you know what a JWT is. Tier 2 checked that you can pick the right OAuth flow and fix a BOLA bug. Tier 3 checks whether **you can be trusted with the security architecture of a whole company**: its identity plane, its keys, its audit and its worst day.

These 18 questions (Q41 to Q58) are the ones a principal security architect, a staff identity engineer or a cloud security architect gets in a final round, often with the CISO in the room. They're scenario questions. There's no single right answer, but there are clearly better and worse ones, and the difference is almost always **judgement**: what you choose not to build, what you sequence first, and how you'd know you were wrong.

Every answer uses **VaultPay**, the fintech from this track: an Angular SPA, React admin tools, iOS and Android apps, 20 .NET microservices on Azure, a SOC 2 Type II and a PCI DSS audit ahead, and three incidents behind it (a leaked secret, a BOLA data leak and a chaotic identity estate).

The questions are grouped into five parts:

- **Part A**, identity architecture at scale (Q41 to Q45)
- **Part B**, secrets, keys and privileged access (Q46 to Q49)
- **Part C**, authorisation and application attacks at scale (Q50 to Q53)
- **Part D**, Zero Trust, compliance and the supply chain (Q54 to Q56)
- **Part E**, two live architecture rounds (Q57 and Q58)

## How principal-level security answers differ

A senior engineer knows how to configure the control. A principal knows **which controls matter for this business, in what order, at what cost, and what risk is left over**. Mukund Saran, VaultPay's CISO, puts it like this when he interviews architects:

> **Mukund:** "I don't need someone who can recite the OAuth spec. I need someone who can tell the board which three things we're doing this quarter, why those three, and what we're deliberately *not* doing yet."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Threats** | Lists OWASP categories | Names the attacker, their goal, the path they'd take through *this* system, and the one control that breaks the path |
| **Controls** | "Add MFA, add a WAF" | Layers controls by blast radius and says which layer catches what when the others fail |
| **Identity** | Configures a flow | Designs the trust boundaries: who issues tokens, who validates them, what a token is allowed to mean |
| **Trade-offs** | "More secure is better" | Prices security against latency, cost, developer friction and availability, and picks a point |
| **Failure** | Prevention only | Assumes breach: detection, containment, recovery, and what the auditors and regulators will ask |
| **Change** | Designs the target state | Designs the **migration**, keeps every step reversible and never locks the admins out |
| **People** | Solves it alone | Names who decides (CISO, legal, product), what evidence the auditor needs and who owns each action |
| **Saying no** | Builds what's asked | Pushes back with risk in money and time, and offers a safer way to get the business outcome |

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

> **Aha!** Step 5 separates principals from seniors. Every design fails eventually. The question is whether you've already decided how you'll notice, how far it spreads and how you'll explain it to Usha Raman's auditors and to the regulator.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Threat-led reasoning:** did you start from the attacker and the asset, not from a product list?
2. **Depth on demand:** when the CISO pushes on one control, can you go to the HTTP request, the claim, the role assignment?
3. **Pragmatism:** did you sequence work so the biggest risk falls first, and did you avoid gold-plating?
4. **Communication:** could both the CEO and a junior developer follow you?

Each question below has a **Short answer**, a **Full answer** with VaultPay diagrams, **What great candidates add**, **Red flags**, and two or three **Interviewer / CISO follow-ups**.

---

## Part A · Identity architecture at scale

### Q41. A merchant action flows through five services, and each one uses the on-behalf-of flow to call the next. Latency is up, tokens are huge and Entra is throttling you. Redesign it.

**Short answer:** OBO is the right tool when a downstream service must enforce **the user's own permissions** on a resource it protects. It's the wrong tool for every hop of an internal chain. Keep OBO for the one or two hops where user-bound access really matters (the ledger write), switch the rest to **service identities** (managed identity, client credentials) with an explicit, integrity-protected user context, and shrink tokens by emitting **app roles instead of groups**.

**Full answer:**

Here's VaultPay's "approve invoice and pay" chain as Revati Dixit's team first built it: the SPA's BFF calls the Invoices API, which calls Payments, which calls Ledger, which calls Risk and Notifications. Each service exchanged the token it received for a new one, via OBO.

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

Three problems compound:

- **Latency and availability coupling.** Each hop adds a token exchange on a cache miss. Entra becomes a synchronous dependency at every hop, and token endpoint throttling turns a traffic spike into failed payments.
- **Token bloat.** Each token carried the user's group memberships. Finance users in big merchants belonged to 80+ groups. Past a threshold (200 groups for JWTs) Entra stops emitting them and sends an overage indicator instead, which then needs a Graph call. Before that, headers grow past proxy limits (many proxies and servers cap request headers somewhere around 8 to 32 KB; check yours) and requests fail with 431 or 400.
- **Fuzzy authorisation.** Does Notifications really need to act *as the user*? No. It needs to know which user to notify. OBO gave it a user-delegated token anyway.

The principal redesign classifies each hop:

| Hop | Does the callee enforce the user's own permissions on its data? | Mechanism |
|---|---|---|
| BFF to Invoices | Yes, user must be allowed to approve this invoice | User token (audience Invoices) |
| Invoices to Payments | Yes, payment initiation is a user-attributable financial act | **OBO**, one hop |
| Payments to Ledger | No, Ledger trusts Payments as the only writer and records the user as data | **Managed identity** with app role `Ledger.Write`, user ID in a signed context |
| Ledger to Risk | No, Risk scores a transaction | Managed identity, `Risk.Score` |
| Ledger to Notifications | No, asynchronous | Event on Service Bus, managed identity |

```mermaid
flowchart LR
  BFF["Web BFF<br/>user session"] -->|"user token"| INV["Invoices API"]
  INV -->|"OBO, user-bound"| PAY["Payments API"]
  PAY -->|"Managed Identity<br/>role Ledger.Write"| LED["Ledger API"]
  LED -->|"Managed Identity<br/>role Risk.Score"| RISK["Risk API"]
  LED -->|"event"| SB["Service Bus"]
  SB --> NOTIF["Notifications"]
```

The danger of dropping OBO is the **confused deputy**: if Ledger trusts anything Payments says, a compromised Payments service can write entries "for" any user. Mitigations:

- Ledger accepts writes **only** from the Payments managed identity (checked via the `azp` or `appid` claim plus the app role), so the blast radius is one service, not "anything inside the network".
- Payments forwards the user context as a **small signed object** (user ID, merchant ID, the original token's `jti` and auth time), and Ledger records it. Ledger doesn't make authorisation decisions on it; Payments already did. It's for attribution and audit.
- Business invariants live in Ledger regardless of caller: balanced entries, idempotency keys, per-merchant limits.

For token size: configure the app registrations to emit **app roles** rather than groups (or groups assigned to the application only), remove unused optional claims, and never forward ID tokens to APIs. Cache OBO tokens per user and audience (MSAL's token cache, backed by a distributed encrypted cache) so the exchange happens once per token lifetime, not once per request.

**What great candidates add:**
- They mention the IETF **Transaction Tokens** work (an Internet-Draft at the time of writing) as the standards direction for "short-lived, signed, internal call-chain context", and hedge that it's not something Entra issues.
- They separate **authentication of the caller** (which service is this?) from **attribution of the user** (on whose behalf?), and design both explicitly.
- They put a budget on it: "OBO adds a token exchange on cache miss. At 400 approvals a second at peak, that's a dependency we can't afford on five hops."

**Red flags:**
- "Just pass the user's token through to every service." That's token forwarding, the week-2 crisis from [Chapter 2](#sec-oauth-flows): every service then accepts a token whose audience isn't itself.
- "Make the token lifetime longer so we hit Entra less." Lifetime is a revocation trade-off, not a performance knob.
- Not knowing that groups overage exists.

**Interviewer / CISO follow-up:** *Payments is compromised. With your design, what can the attacker do to the ledger, and how would you notice?*

**Answer:** They can write ledger entries as Payments, attributed to any user they invent, because Ledger trusts Payments' identity. That's why Ledger enforces invariants that don't depend on the caller's honesty: double-entry balance, per-merchant daily limits, idempotency keys, and a reconciliation job that matches every ledger entry to a payment instruction with a user-signed approval record. Detection comes from that reconciliation (entries with no matching approval), from anomaly rules on Payments' managed identity (calls at unusual volume or from an unusual compute instance) and from the attribution field referring to a `jti` that the Invoices API never logged. If I wanted to remove even that risk for the highest-value path, I'd keep OBO for Payments to Ledger as well and accept the cost on that one hop.

**Interviewer / CISO follow-up:** *Why not have the API gateway mint one internal token at the edge and let every service trust it?*

**Answer:** That's a legitimate pattern (sometimes called a phantom or internal token) and it removes the per-hop exchanges. The trade-off is that the gateway becomes a token issuer, with its own signing key to protect and rotate, and every internal service must trust it. It works well when the gateway is a hardened, small component and the internal token is short-lived and audience-restricted per service. I'd still not let it replace service identity: each service should authenticate its immediate caller too, otherwise anything that can reach the network can replay an internal token.

---

### Q42. VaultPay is a multi-tenant SaaS. Design tenant isolation end to end, from sign-in to the database, for 40,000 merchants, including a few large enterprises with their own Entra tenants.

**Short answer:** The tenant is a **security boundary**, so it must come from a trusted source (the token plus VaultPay's membership store), never from the URL or a header. Enforce it at every layer: identity (validated issuer and tenant), API (resource-based authorisation), data (row-level security or partition per tenant), keys (per-tenant keys for those who pay for it), and capacity (per-tenant rate limits). Use a **pooled** model for the long tail and **siloed stamps** for the few enterprises who need it.

**Full answer:**

Start with the isolation models, because the answer differs by customer segment:

| Model | What's shared | Isolation strength | Cost | VaultPay use |
|---|---|---|---|---|
| **Pool** | Everything, tenant ID on every row | Logical, depends on code and RLS | Lowest | 39,950 SME merchants |
| **Bridge** | Compute shared, database per tenant | Strong data isolation | Medium | Merchants with data-residency clauses |
| **Silo** (stamp) | Nothing, dedicated deployment | Strongest, separate blast radius | Highest | A handful of enterprise merchants paying for it |

**Identity.** SME merchant users sign in through **Entra External ID** (the CIAM tenant; see [Chapter 3](#sec-entra-authz)). Enterprise merchants want their staff to use their own corporate Entra. Two shapes work: federate their Entra as an OIDC identity provider into External ID, or register a multi-tenant app that their tenant consents to. Either way, the API must validate the **issuer** precisely and keep an **allow-list of onboarded tenant IDs** (`tid`). Accepting "any Entra tenant" because the signature checks out is the month-1 crisis: anyone with a free tenant can mint a validly signed token.

**Tenant context.** The token proves *who the user is*. VaultPay's membership store says *which merchants they belong to, with which role*. An accountant can belong to six merchants. The selected merchant comes from the request, but it's **checked** against membership every time.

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

**Data.** In Azure SQL, row-level security with a predicate on `SESSION_CONTEXT(N'MerchantId')` means a forgotten `WHERE` clause returns nothing instead of everything. Set the session context as **read-only** for the connection's lifetime, and be careful with connection pooling: set it on every request, and test that it can't leak between requests. In Cosmos DB, use `merchantId` as the partition key (or a hierarchical key) and route queries with it. In storage, a container or prefix per tenant with SAS or RBAC scoped to it.

**Keys.** Platform-managed encryption for the pool; **customer-managed keys** per siloed tenant in its own Key Vault, so a tenant's data can be crypto-shredded on exit.

**Capacity.** Rate limits per merchant in Azure API Management (keyed on the merchant claim, not the IP), so one tenant's batch export can't starve others. Noisy neighbours are an availability-isolation problem, and availability is part of security.

**Tests.** A cross-tenant test suite runs in CI: for every endpoint in the OpenAPI spec, tenant A's token tries tenant B's objects. It's the BOLA fix from [Chapter 7](#sec-owasp-web-api), generalised.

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
- Key users in VaultPay's own store by **issuer plus subject** (or `tid` plus `oid`), never by email, which is mutable and sometimes unverified.
- Separate **control-plane** isolation (who can administer a tenant) from **data-plane** isolation (who can read its rows). Support staff access to tenant data goes through just-in-time, logged, merchant-visible access.
- Plan for tenant **offboarding**: export, delete, prove deletion, rotate any shared secrets.

**Red flags:**
- Taking the tenant ID from a header like `X-Merchant-Id` without a membership check.
- "We'll give every merchant its own database" for 40,000 merchants, without a cost or operations model.
- "The WAF will stop cross-tenant access."

**Interviewer / CISO follow-up:** *A developer uses a background job that connects to SQL without setting the session context. What happens?*

**Answer:** With RLS predicates written to filter on the session context, the job sees **no** rows, which fails safe and gets noticed immediately. For legitimate cross-tenant jobs (billing, analytics), use a **separate database identity** that is exempt from the policy by design, with its own audit, read-only where possible, and never reachable from request-handling code. That way "bypasses RLS" is a property of an identity you can review, not of a code path someone forgot.

**Interviewer / CISO follow-up:** *An enterprise merchant asks for proof that its data is isolated. What do you give them?*

**Answer:** An architecture description of their isolation model (silo stamp, dedicated database, their own key), the SOC 2 report sections covering logical access and tenant isolation, the results of the latest pen test's cross-tenant testing, evidence of the CI cross-tenant suite, and, if they're on a customer-managed key, the ability to see and revoke our access to their key. Claims without evidence don't survive procurement.

---

### Q43. Design authentication for VaultPay's Angular SPA, its mobile apps, 30 partner integrations and its internal machine-to-machine traffic.

**Short answer:** One identity provider per audience, one flow per client type. **SPA:** a backend-for-frontend with authorisation code and PKCE, tokens kept server-side, cookie session to the browser. **Mobile:** authorisation code and PKCE through the system browser, refresh tokens in the platform keystore. **Partners:** client credentials with **certificate or private-key JWT** credentials (mTLS for the payouts API), one client per partner, scoped by app roles and APIM products. **Machines:** managed identities and workload identity federation, no secrets. ROPC and implicit are off the table.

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

**The SPA.** RFC 10017 (OAuth 2.0 for Browser-Based Applications, BCP 212) ranks the **BFF** pattern first, a token-mediating backend second and a browser-only client last. VaultPay's merchant console handles invoices and payouts, so it uses a BFF: the browser never holds an access or refresh token, only a `__Host-` prefixed, `HttpOnly`, `Secure`, `SameSite=Strict` session cookie. XSS can still *use* the session while the page is open, which is why CSP and output encoding still matter (see the React track's [BFF section](#react-security/h-the-bff-pattern-tokens-never-reach-the-browser)), but it can't steal a long-lived refresh token.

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
  BFF-->>Br: 302 to app, Set-Cookie __Host-vp_session HttpOnly Secure SameSite Strict
  Br->>BFF: GET /api/invoices with cookie and anti-forgery header
  BFF->>API: GET /invoices, Authorization Bearer access token
  API-->>BFF: 200
  BFF-->>Br: 200
```

**Mobile.** Sonal Gokhale's apps had used ROPC (the week-2 crisis); RFC 9700 says ROPC MUST NOT be used. They now use MSAL with authorisation code and PKCE through the system browser (ASWebAuthenticationSession on iOS, Custom Tabs on Android), per RFC 8252. Refresh tokens sit in the Keychain or Keystore. For the payout screen, the app requests a step-up (an authentication context requiring a fresh, phishing-resistant method).

**Partners.** Thirty accounting platforms and banks call VaultPay's APIs. Each gets **one client registration per partner per environment**, with a certificate (or a private-key JWT assertion) instead of a shared secret. App roles express what each partner may do (`Invoices.Read`, `Payouts.Initiate`). Azure API Management adds a product per partner tier with quotas. For `Payouts.Initiate`, VaultPay requires **mTLS-bound** access tokens (RFC 8705) or, as an alternative, DPoP (RFC 9449), so a stolen token alone is useless without the partner's private key. Check which sender-constraining options your token issuer and gateway support today; that varies.

**Machines.** Inside Azure: managed identities, preferring user-assigned ones for services that scale out. In pipelines: workload identity federation from GitHub or Azure DevOps. In AKS: workload identity. No client secrets anywhere, which is the lesson of [Chapter 4](#sec-managed-identity).

**What great candidates add:**
- Separate **tenants** for workforce (staff) and customers (External ID), with partners registered where the API's audience lives.
- **Outbound** auth too: webhooks VaultPay sends to partners are signed with HMAC (with timestamp and replay window) or asymmetric signatures.
- A **client registry** with owners, expiry dates for certificates and a quarterly review of unused clients.

**Red flags:**
- Tokens in `localStorage` "because the SPA needs them".
- One shared client secret for all partners.
- mTLS for every internal service call when managed identity already proves who's calling (over-engineering that creates a certificate-rotation problem).

**Interviewer / CISO follow-up:** *The mobile team says the system browser hurts conversion and asks for an embedded web view. Your answer?*

**Answer:** No to an embedded web view for sign-in: the app can read what users type into it, so it trains users to type passwords into apps, and many identity providers block it. If conversion is the problem, attack it directly: **passkeys**, which give a one-tap native experience with phishing resistance, and keeping the user signed in with a long-lived, device-bound refresh token. External ID also has native authentication APIs for some scenarios; check their current capabilities and the security trade-offs before choosing them for a payments app.

**Interviewer / CISO follow-up:** *A partner can't do mTLS. Do you lower the bar?*

**Answer:** Not for moving money. I'd offer DPoP as an alternative sender-constraining mechanism if our stack supports it, or restrict that partner to non-monetary scopes plus a short-lived token, IP allow-listing at APIM as an extra signal (not the main control) and transaction-level controls like a beneficiary allow-list and velocity limits. The risk acceptance goes on Mukund's register with an expiry.

---

### Q44. VaultPay's consumer-facing sign-in runs on Azure AD B2C. Plan the migration to Entra External ID.

**Short answer:** Don't panic, plan. B2C reached end of sale for new customers on 1 May 2025 and is supported until at least May 2030, with no new features. Migrate deliberately: map custom-policy features to External ID's capabilities, put a stable VaultPay user ID in front of both identity providers, make APIs accept **both issuers** during the transition, move users with **just-in-time password migration** or a passwordless reset, and cut over cohort by cohort with a rollback path.

**Full answer:**

**Step 1: inventory what B2C does today.** VaultPay's B2C tenant had four user flows and two custom policies (IEF): one calling a REST API to enrich claims with merchant IDs, and one for a legacy "magic link" flow. External ID uses user flows plus **custom authentication extensions** (calls to your APIs at points in the flow) rather than IEF XML. Some B2C custom-policy patterns have no direct equivalent. Each feature gets a row: keep, rebuild, replace or drop. Check the current External ID feature list; it has been moving quickly.

**Step 2: decouple identity from the IdP.** Every API and database at VaultPay keyed users on the B2C `oid`. That ID changes when users move tenants. Introduce a **VaultPay user ID**, stored in VaultPay's own profile store and emitted as a custom claim by both B2C and External ID during the transition (via the claims enrichment API). Apps switch to that ID first, while still on B2C. This is the step that makes everything else reversible.

**Step 3: accept two issuers.** Configure APIs to validate tokens from both the B2C issuer and the External ID issuer, each with its own metadata endpoint, audience and signing keys. Don't loosen validation to do it: list both explicitly.

**Step 4: move users.** You can't export password hashes from B2C. Options:

| Option | User experience | Effort | Risk |
|---|---|---|---|
| **Bulk create, force reset** (email one-time code, then set a password or passkey) | One extra step for everyone | Low | Drop-off; phishing lookalikes during a mass email |
| **Just-in-time migration** (first sign-in on External ID validates the password against the old system, then stores it) | Invisible | Medium to high | Old system must stay up; the validation path is sensitive |
| **Go passwordless** (passkeys or email OTP on first sign-in) | One-tap after setup | Medium | Account recovery design matters |

Microsoft has documented a just-in-time password migration pattern for External ID using a custom authentication extension; check its current status and limits before you design around it.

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

**Step 5: cut over by cohort.** Start with staff test accounts, then 1% of merchants, then by region. Mobile apps need new authority and client IDs, so ship app versions that know both configurations **weeks before** the cohort flip and switch by remote config. Keep B2C running read-only until the last cohort plus a rollback window.

**Step 6: decommission.** Remove the B2C issuer from every API's allow-list, delete app registrations, archive logs per retention policy.

**What great candidates add:**
- A **custom domain** for sign-in pages, so the login URL users learn doesn't change with the platform.
- Phishing-aware comms: if you email millions of users "please reset your password", attackers will copy the email the same day. Tell users what you will never ask.
- Licence and cost modelling (External ID prices differently from B2C).

**Red flags:**
- "Microsoft is turning B2C off next year, we need to rush." Wrong date, wrong urgency.
- A big-bang cutover on a Friday.
- Keying users on email.

**Interviewer / CISO follow-up:** *The migration API receives plaintext passwords. How do you protect it?*

**Answer:** It's the most sensitive component in the programme, so it gets the treatment of a credential store: reachable only from the identity provider (authenticated callback, network restrictions), no logging of request bodies anywhere (including APIM diagnostics and Application Insights), rate limiting and lockout aligned with the old system, a short lifetime (switched off when the migration window ends), and a dedicated threat model. Validation results are recorded without the password. Once migration completes, the API and its identity are deleted, not just disabled.

**Interviewer / CISO follow-up:** *Half the users never sign in during the migration window. What happens to them?*

**Answer:** They're pre-created in External ID without a usable password and flagged. When they eventually return, they go through the reset or passwordless path with an extra verification step proportional to the account's risk (merchant admins with payout rights get a stronger check). Accounts dormant for longer than our retention policy are offered deletion, which also reduces our breach surface.

---

### Q45. Design session management for a merchant who uses the web console, two phones and the admin app. They want to see every active session and sign out of any one, and a payout must need fresh proof.

**Short answer:** Make sessions **first-class records** that VaultPay owns, not just tokens in the wild. Each device session has an ID, a refresh token, an authentication strength and a last-seen time. Revoking one session deletes it and its refresh token; access tokens are short-lived so revocation takes effect quickly. "Sign out everywhere" also revokes the user's refresh tokens at the identity provider. Payouts require **step-up** via an authentication context, checked on the server.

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

**The session registry.** A table in VaultPay's identity service: `session_id`, `user_id`, `device_label`, `client` (web, iOS, Android, admin), `created`, `last_seen`, `ip_last`, `auth_methods`, `auth_time`, `refresh_token_family_id`. The "your devices" page lists these.

**Web.** The BFF holds the tokens; the browser holds only the session cookie (Q43). Idle timeout 30 minutes, absolute lifetime 12 hours for merchant admins. Revoking a web session deletes it server-side; the cookie becomes useless immediately.

**Mobile.** The app holds a refresh token in the keystore. VaultPay's mobile gateway records which session each refresh token belongs to. Revoking a phone session marks it revoked; the next refresh fails and the app returns to sign-in. Access tokens live about an hour, which bounds the gap. For a tighter bound on high-risk APIs, the API checks a **revocation list** of session IDs (a claim in the token, or looked up from the token's `sid`) in a fast cache.

**Sign out everywhere.** Delete all VaultPay sessions for the user, then call Microsoft Graph to revoke the user's refresh tokens at the identity provider, so no client can silently get new tokens:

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

**Step-up for payouts.** Entra Conditional Access **authentication contexts** let an app ask for a specific policy (for example "phishing-resistant MFA within the last 10 minutes") for a sensitive action. The API checks the `acrs` claim in the token, and if it's missing, returns a **claims challenge** so the client re-authenticates with that context. The check is on the server: the UI hiding a button proves nothing.

**What great candidates add:**
- **Refresh token rotation with reuse detection**: if an old refresh token is used again, assume theft and revoke the whole family.
- Continuous Access Evaluation applies to Microsoft resources and CAE-capable clients; for VaultPay's own APIs, the revocation cache does the equivalent job. Check current CAE support for custom APIs.
- Notifying the user when a new device signs in or bank details change, which turns the user into a detection control.

**Red flags:**
- "JWTs are stateless, so we can't revoke them" as a final answer.
- 24-hour access tokens for convenience.
- Step-up enforced only in the UI.

**Interviewer / CISO follow-up:** *An attacker steals a session cookie through malware on the merchant's laptop. What limits the damage?*

**Answer:** Several layers. The cookie only works through the BFF, which can bind the session to signals such as device fingerprint and IP range and require re-authentication when they change sharply. Payouts need a fresh phishing-resistant step-up, which the attacker can't satisfy with a cookie alone. New payout destinations have a cooling-off period and notifications. Device-bound session credentials in browsers (an emerging standard; check browser support) would make the stolen cookie useless on another machine. And anomaly detection on the session registry flags one session used from two countries.

**Interviewer / CISO follow-up:** *Revoking all sessions logs out your own support staff who are helping the user. Is that acceptable?*

**Answer:** Yes, and it's intended: support staff should never act inside a merchant's session. They use their own workforce identity with just-in-time, merchant-visible support access, which isn't touched by the merchant's "sign out everywhere".

---

## Part B · Secrets, keys and privileged access

### Q46. "To read a secret from the vault, I need a credential. Where does that credential live?" Solve the secret-zero problem for VaultPay's AKS workloads, pipelines and the one on-premises settlement server.

**Short answer:** Stop storing the first secret at all. Let the **platform attest the workload's identity**: managed identity on Azure compute, **workload identity federation** for AKS pods and CI pipelines (a platform-signed token exchanged for an Entra token), and Azure Arc's managed identity or a TPM-protected certificate for the on-premises server. Then Key Vault holds only the secrets that genuinely can't be replaced by identity, such as a third-party API key.

**Full answer:**

Secret zero is the bootstrap problem: any secret you use to fetch other secrets is itself a secret, so you've just moved the problem. Keshav's week-1 leak was a connection string; the fix in [Chapter 4](#sec-managed-identity) wasn't "put it in Key Vault and store the Key Vault client secret somewhere safer". It was **"don't have a client secret"**.

The trick is that something trustworthy already knows who the workload is:

| Workload | Who vouches for it | Mechanism | Secret stored by VaultPay |
|---|---|---|---|
| App Service, Functions, Container Apps, VMs | The Azure platform | Managed identity, token from the local identity endpoint | None |
| AKS pods | The cluster's OIDC issuer signs a service account token | **Workload identity federation** to a user-assigned managed identity | None |
| GitHub Actions and Azure Pipelines | The CI platform signs an OIDC token for the job | Workload identity federation | None |
| On-premises settlement server | Azure Arc agent, or hardware | Arc-enabled server managed identity, or a certificate with a non-exportable key in the TPM | None exportable |
| Third-party SaaS that only issues API keys | Nobody | Key Vault secret, read via managed identity | One, rotated, in Key Vault |

Here's the AKS exchange on the wire. Nothing in the pod's image or configuration is secret:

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

The **federated credential's subject** (`system:serviceaccount:payouts:payouts-sa`) is the security boundary. Anyone who can create pods with that service account in that namespace gets the identity, so Kubernetes RBAC on the namespace is now part of your secret management. Use one service account and one managed identity per workload, not one per cluster.

For the **on-premises settlement server**, Azure Arc gives it a system-assigned managed identity whose local token endpoint is protected by a file readable only by administrators. If Arc isn't an option, use a certificate whose private key is non-exportable and stored in the TPM, registered as the credential on an app registration. It's still a credential, but it can't be copied off the box, which is the property that matters.

**What great candidates add:**
- They make **"zero client secrets"** a measurable target: an Azure Policy or a Graph-based report of app registrations with password credentials, trending to zero.
- They note the remaining trust: whoever can deploy to the namespace, edit the federated credential or run code on the VM inherits the identity. Secret zero becomes **access zero** to the deployment plane.
- They prefer `ManagedIdentityCredential` (or `WorkloadIdentityCredential`) in production over `DefaultAzureCredential`, so a stray environment variable or developer credential can't change which identity is used.

**Red flags:**
- "We encrypt the Key Vault client secret with another key." Turtles all the way down.
- One managed identity shared by all 20 services.
- Not knowing that workload identity federation exists for CI.

**Interviewer / CISO follow-up:** *An attacker gets code execution in the payouts pod. What does your design give them?*

**Answer:** The payouts identity: a token for Key Vault limited to the secrets that identity can read, and whatever app roles payouts has on other APIs. That's real, which is why each identity is scoped to one workload and the secrets it can read are the minimum. They don't get a reusable credential to take away: the token expires in about an hour and the federated token can't be exchanged from outside unless they steal the projected token file too, which is short-lived as well. Detection: Key Vault and Entra sign-in logs for that identity, alerting on reads of secrets it doesn't normally read and on token use from unexpected IPs.

**Interviewer / CISO follow-up:** *The bank partner insists on a static API key. How do you keep it from becoming Keshav's connection string again?*

**Answer:** It lives only in Key Vault, readable by one identity. It's never in configuration files, pipeline variables or developer machines. We set an expiry, subscribe to the near-expiry event and automate rotation with the partner if their API allows it; if not, a calendar-driven runbook with two overlapping keys. Push protection and secret scanning have a custom pattern for that key's format, and we ask the partner to restrict it to VaultPay's egress IPs.

---

### Q47. Design key and secret rotation across VaultPay so that nothing goes down when a key changes.

**Short answer:** Rotation without downtime has one rule: **overlap**. At every moment, the verifier accepts both the old and the new key while the signer switches. That means two active keys for symmetric secrets, published key sets for signing keys, versionless key references for encryption keys and certificates, and automation driven by Key Vault expiry events. Better still, remove whole classes of secret with Entra authentication so there's nothing to rotate.

**Full answer:**

Classify first, because each class rotates differently:

| Class | Example at VaultPay | Overlap mechanism | Who triggers |
|---|---|---|---|
| **Eliminable** | Storage account keys, SQL passwords | Disable shared-key and SQL auth, use Entra | Not applicable |
| **Shared secret with a partner** | Bank partner API key, webhook HMAC secret | Two active secrets, switch the sender, then retire the old | Key Vault near-expiry event |
| **Token-signing key** | VaultPay's partner token service | JWKS publishes both keys, sign with new after caches refresh | Scheduled, every 90 days |
| **Encryption key (KEK)** | Customer-managed key for SQL TDE and Storage | Versionless key URI, new version wraps new DEKs, old versions stay for unwrap | Key Vault rotation policy |
| **TLS certificate** | Front Door and Application Gateway custom domains | Versionless secret reference, auto-renewal | Key Vault certificate policy |

**Signing keys** are the subtle one. If you switch signing to a new key before every verifier has fetched it, they reject valid tokens. If you remove the old key before all tokens signed with it have expired, users get logged out.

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

Relying parties built on Microsoft.IdentityModel refresh metadata on a schedule and also when they see an unknown `kid` (rate-limited, so they don't hammer the endpoint). Check the current defaults in the library version you use, and set them deliberately.

**Webhook HMAC secrets** use the same idea. VaultPay signs outgoing webhooks with the active secret and, during rotation, includes **two signatures** in the header (one per active secret), so partners can switch their verification on their own schedule.

**Encryption keys** use envelope encryption: data is encrypted with data encryption keys, which are wrapped by the key-encryption key in Key Vault. Rotating the KEK means new versions wrap keys going forward; Azure services that reference a **versionless** key URI pick up the new version automatically. No bulk re-encryption is needed for routine rotation. (After a suspected compromise, it's different: you re-wrap everything and consider re-encrypting data.)

```mermaid
flowchart LR
  EG["Event Grid<br/>SecretNearExpiry"] --> FN["Rotation function<br/>managed identity"]
  FN --> NEW["Create new secret<br/>at the partner, second slot"]
  NEW --> KV["Key Vault<br/>new version, tagged pending"]
  KV --> SMOKE["Smoke test<br/>call partner with new secret"]
  SMOKE --> SWAP["Mark new version current<br/>apps read latest on refresh"]
  SWAP --> OLD["Revoke old secret<br/>after the overlap window"]
```

Applications must **read the latest version on a short cache** (minutes, not "at startup only"), otherwise rotation needs a restart and becomes an outage.

**What great candidates add:**
- Rotation is **tested in production regularly**, because the first rotation after two years always breaks something nobody remembered.
- Metrics: age of every secret, number of secrets past policy, rotations that failed.
- They distinguish **scheduled rotation** (overlap, calm) from **emergency rotation** (no overlap, accept breakage, Q48).

**Red flags:**
- "We rotate every 30 days by redeploying everything."
- Pinning applications to a specific key or secret version.
- No answer for signing-key caches.

**Interviewer / CISO follow-up:** *Why bother rotating a key that's never left the HSM?*

**Answer:** Fair challenge. For a non-exportable HSM key, routine rotation mostly limits how much data or how many tokens any single key version protects, and it proves your rotation machinery works when you need it in an emergency. I'd rotate HSM-backed signing and encryption keys on a longer cycle (yearly, or per policy and compliance requirements) and put the effort into making emergency rotation fast. For exportable secrets that live in partners' systems and humans' heads, frequent rotation matters much more.

**Interviewer / CISO follow-up:** *A partner hasn't switched to the new webhook secret by the end of the overlap window. What do you do?*

**Answer:** Extend the overlap for that partner only, with an expiry, and escalate through their account manager. Don't extend it globally. Per-partner secrets make that possible; one shared webhook secret for all partners would force us to choose between breaking one partner and leaving everyone exposed.

---

### Q48. At 06:40 you learn that a private key VaultPay uses to sign partner access tokens may have been copied from a backup. Walk me through the response.

**Short answer:** Treat it as SEV1: anyone holding that key can mint tokens your APIs will believe. **Kill the key's trust first, then hunt.** Publish a key set without the compromised `kid`, force every relying party to refresh (and use a deny-list kill switch for those that cache), issue a new non-exportable key, accept that every token signed with the old key dies, then hunt for forged tokens by matching every presented `jti` against the issuance log.

**Full answer:**

Speed matters more here than almost anywhere, because the attacker doesn't need to touch your systems to use the key. They can mint tokens offline and present them whenever they like.

**06:40 to 07:00: declare and assess.** Incident commander appointed (see [Chapter 9](#sec-devsecops)). Facts to establish fast: which key (`kid`), what it signs (partner access tokens for the Payouts and Invoices APIs), maximum token lifetime (60 minutes), which relying parties trust it, and whether it was exportable (it was: it had been created as a software key and backed up as a file, which is the root cause).

**07:00: contain.** Don't wait for certainty that it was copied.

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

The **deny-list at the gateway** matters because relying parties cache key sets, sometimes for 24 hours. Removing the key from the JWKS doesn't help a service that won't look again until tomorrow. A gateway policy that rejects `kid k7` works in seconds.

**Breakage is the price.** For up to an hour, partners' valid tokens fail. Comms tell partners to re-request tokens. That's acceptable; leaving a forgeable key trusted isn't.

**07:30 onwards: hunt.** VaultPay's token service logs every issued token's `jti`, client, scopes and expiry. Forged tokens have valid signatures but **no issuance record**. Query API and APIM logs for tokens with `kid k7` whose `jti` isn't in the issuance log, or whose claims don't match what was issued (a different client, extra scopes, a longer lifetime).

```kusto
// shape only: depends on how VaultPay logs token metadata
ApiRequestLogs
| where TimeGenerated > ago(30d) and TokenKid == "k7"
| join kind=leftanti (TokenIssuanceLog | project Jti) on $left.TokenJti == $right.Jti
| summarize Calls = count(), FirstSeen = min(TimeGenerated) by ClientId, CallerIp, Operation
```

Anything found widens the incident to "what did they do with it?": payouts initiated, data read, and the notification duties that follow (legal decides).

**After: fix the cause.** Signing keys are created in an HSM as **non-exportable**; backups of Key Vault keys are encrypted blobs only restorable to Key Vault in the same geography, never PEM files. Token lifetimes stay short. And the post-incident review asks why the key was exportable in the first place.

> **War story:** In 2023 a threat actor Microsoft tracks as Storm-0558 used a stolen Microsoft consumer-account signing key to forge tokens that some enterprise mailboxes accepted, because of a validation flaw that let a consumer key sign enterprise tokens. The US Cyber Safety Review Board's 2024 report on it is required reading. The lessons generalise: keep signing keys in hardware, scope each key to exactly one purpose, make relying parties validate the issuer and key scope strictly, and keep enough logs to hunt.

**What great candidates add:**
- If the compromised key is **Microsoft's** (Entra's signing keys), VaultPay can't rotate it; its job is to validate tokens strictly (issuer, `tid`, audience, signing key from the right metadata endpoint) so a key from the wrong scope can't be accepted, and to keep logs long enough to hunt.
- They know the limits of **sender-constrained** tokens (mTLS or DPoP): they defeat token *theft*, not token *forgery*. A forger holding the signing key simply puts their own key's thumbprint in the `cnf` claim. Candidates who offer DPoP as the fix here are mixing up the two.
- They name the notification question explicitly and hand it to legal with facts.

**Red flags:**
- "Rotate the key on the normal schedule with overlap." Overlap is for calm days.
- Not knowing that relying parties cache keys.
- No issuance log, so no way to tell real tokens from forged ones.

**Interviewer / CISO follow-up:** *The CEO asks whether you can say "no customer was affected". Can you?*

**Answer:** Only after the hunt, and only within the log retention window. I'd say what we know with evidence: "we found no tokens signed with the compromised key that we didn't issue ourselves, across 30 days of logs, which covers the period since the backup was taken". If logs don't cover the whole exposure window, I'd say so. Legal and comms decide the wording; my job is to make sure it's true.

**Interviewer / CISO follow-up:** *Why not just switch to opaque reference tokens so this can't happen?*

**Answer:** Reference tokens move the problem: the introspection endpoint becomes the thing to protect, every API call costs an introspection round trip (or a cache, which reintroduces staleness), and revocation becomes easy, which is genuinely valuable. For VaultPay's partner API at its volume, short-lived self-contained tokens plus an HSM-held key plus a gateway kill switch is a reasonable balance. For extremely sensitive operations, introspection at the gateway is a sensible addition.

---

### Q49. Design break-glass access and privileged identity management for VaultPay's Entra tenant and Azure estate.

**Short answer:** **Nobody holds standing admin rights except two emergency accounts.** Everyone else is *eligible* through Privileged Identity Management and activates roles just in time, with MFA, justification, approval for the most powerful roles and a short duration. The two break-glass accounts are cloud-only, use phishing-resistant credentials stored separately, are excluded from the Conditional Access policies that could lock them out, alert on every sign-in and are tested every quarter.

**Full answer:**

Month 1's "chaotic identity setup" included 23 permanent Global Administrators. Aniket Pawar, VaultPay's identity engineer, now owns the plan.

**Break-glass accounts.** Microsoft's emergency-access guidance, in essence:

- **At least two** accounts, cloud-only, on the `*.onmicrosoft.com` domain (no dependency on federation or on-premises sync).
- **Permanently assigned** Global Administrator (the one exception to "no standing admin").
- **Phishing-resistant authentication**, such as FIDO2 security keys, with keys held in separate physical locations. Microsoft's mandatory MFA for Azure admin portals means emergency accounts need a strong method rather than no method. Check Microsoft's current emergency-access guidance, which has changed with mandatory MFA.
- **Excluded from Conditional Access policies that could lock everyone out** (device compliance, named locations, a third-party MFA provider) while still requiring their own strong method.
- **Monitored:** any sign-in raises a high-severity alert to the CISO and the security on-call.
- **Tested** quarterly: sign in, confirm access, sign out, document. An untested break-glass account is a hope.

**PIM.** Privileged Identity Management needs Entra ID P2 or Entra ID Governance licences for the users who use it.

| Role | Assignment | Max duration | Approval | Extra |
|---|---|---|---|---|
| Global Administrator | Eligible, 3 people | 2 hours | Yes, by Mukund or Shobha | Phishing-resistant MFA via authentication context |
| Privileged Role Administrator | Eligible, 2 people | 2 hours | Yes | Same |
| Application Administrator | Eligible, identity team | 4 hours | No | Justification plus ticket |
| Azure Owner on production subscriptions | Eligible through PIM for Groups | 2 hours | Yes | Change ticket linked |
| Azure Contributor on production resource groups | Eligible | 4 hours | No | Justification |
| Key Vault Administrator, payment vaults | Eligible, 2 people | 1 hour | Yes, two-person rule | Alert on activation |

```mermaid
sequenceDiagram
  autonumber
  participant Ani as Aniket
  participant PIM as Privileged Identity Management
  participant CA as Conditional Access
  participant App as Approver Mukund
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

**Beyond activation:** quarterly **access reviews** of eligible assignments; alerts on roles assigned outside PIM; no privileged roles for guest accounts; separate admin accounts from daily accounts for anyone with eligible tier-0 roles; privileged access workstations for Global Administrator activations if the risk justifies it.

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
- They model the **lockout scenarios** explicitly: a broken Conditional Access policy, an MFA provider outage, a federation outage, a compromised admin who removes others. Break-glass must survive each.
- **Azure RBAC** and **Entra roles** are separate planes; PIM covers both, but the Azure side often gets forgotten. The Azure Infrastructure track covers [PIM for Azure roles](#az-governance-policy/h-pim-owner-on-request-not-on-payroll).
- Workload identities are privileged too: an app registration with `RoleManagement.ReadWrite.Directory` is a Global Administrator in disguise.

**Red flags:**
- "Break-glass accounts are excluded from MFA." That was older thinking; it isn't acceptable now.
- One break-glass account whose password is in the shared password manager everyone uses.
- PIM with 8-hour activations and no approvals, which is standing access with extra clicks.

**Interviewer / CISO follow-up:** *An attacker compromises an eligible Global Administrator's laptop. What stops them?*

**Answer:** They'd need to activate, which requires phishing-resistant MFA (the hardware key isn't on the laptop alone; it needs a touch and, for FIDO2, origin binding defeats phishing proxies) and an approver. If they ride a session where the role is already active, the activation window limits the time, and every privileged action is logged and alerted. The response playbook revokes the user's sessions, removes eligibility and reviews every action taken during the active window.

**Interviewer / CISO follow-up:** *How do you prove all this to the SOC 2 auditor?*

**Answer:** Usha exports PIM activation history with approvals and justifications, access review completion records, the list of permanent assignments (two break-glass accounts only), the break-glass test log for each quarter and the alert rule configuration with a sample alert. The auditor samples activations and checks each had a ticket. Evidence that is generated by the system, not compiled by hand, is what survives a Type II period.

---

## Part C · Authorisation and application attacks at scale

### Q50. VaultPay fixed the BOLA bug in the invoices API. There are 20 services and about 400 endpoints that take object IDs. How do you make sure BOLA never ships again?

**Short answer:** Fix the **pattern**, not the instance. Make the secure path the default: a data-access layer that cannot query without a tenant scope, resource-based authorisation checks enforced by a shared library, row-level security as a backstop, and an automated cross-tenant test generated for every endpoint in the OpenAPI spec. Then detect what slips through with gateway analytics on 403 and 404 patterns.

**Full answer:**

Revati's team's bug was one line: `GET /invoices/{id}` loaded the invoice by ID and returned it, without checking that it belonged to the caller's merchant. A pen tester changed `id` and read another merchant's invoices (see [Chapter 7](#sec-owasp-web-api)). BOLA is number one on the OWASP API Security Top 10 2023 for a reason: scanners can't see it, because it's correct code doing the wrong business thing.

At 400 endpoints, code review alone won't hold. A principal answer builds **four layers**:

| Layer | Control | Catches | VaultPay owner |
|---|---|---|---|
| **1. Data access** | EF Core global query filter on `MerchantId`, set from the validated request context; repositories have no "get by ID without scope" method | Forgotten checks on reads | Platform team (shared library) |
| **2. Authorisation** | ASP.NET Core resource-based authorisation: `IAuthorizationService.AuthorizeAsync(user, invoice, "CanApprove")` after loading | Wrong role within the right tenant, cross-merchant writes | Each service, with shared handlers |
| **3. Database** | Azure SQL row-level security on `SESSION_CONTEXT` (Q42) | Anything that bypasses the ORM: raw SQL, reports | Data platform |
| **4. Verification** | Generated cross-tenant tests in CI; gateway anomaly detection | Regressions and new endpoints | Security engineering |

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

Return **404, not 403**, for objects in another tenant, so the API doesn't confirm they exist.

**The test generator** reads every service's OpenAPI spec, finds path parameters that look like object IDs, creates fixtures in two test merchants, and calls each endpoint as merchant A with merchant B's IDs. Any `2xx` fails the build. New endpoints are covered automatically; an endpoint can opt out only with a reviewed annotation explaining why the object is public.

**Detection:** a Sentinel rule on APIM logs for a caller hitting many distinct object IDs with a high 404 rate, or sequential IDs, which is what enumeration looks like.

**What great candidates add:**
- They don't rely on **unguessable IDs** as the control (UUIDs reduce enumeration but leak via URLs, logs, emails and referrers), but they use them as defence in depth.
- They cover the siblings: **BOPLA** (API3, object property level, such as a merchant user setting `isVerified` on their own profile through mass assignment) and **BFLA** (API5, function level, such as a clerk calling an admin endpoint).
- They measure coverage: percentage of endpoints with a cross-tenant test, trending to 100%.

**Red flags:**
- "Add a WAF rule for BOLA."
- Authorisation logic copied by hand into every controller.
- Returning 403 for other tenants' objects and calling it done.

**Interviewer / CISO follow-up:** *A list endpoint, `GET /invoices?status=open`, returns other merchants' invoices. Your query filter should have prevented it. What happened?*

**Answer:** Most likely the query bypassed the filter: `IgnoreQueryFilters()`, a raw SQL call, a Dapper query in a reporting path, or a filter that reads the merchant from a scoped service that wasn't populated in that code path, defaulting to null and matching nothing or everything depending on how it was written. That's exactly why layer 3 exists: RLS in the database would have returned nothing. The follow-up actions are an analyzer rule that flags `IgnoreQueryFilters` and raw SQL outside approved modules, a filter that **throws** if the merchant context is missing rather than defaulting, and a list-endpoint variant in the cross-tenant test generator.

**Interviewer / CISO follow-up:** *Accountants legitimately see invoices from six merchants. Does your design still hold?*

**Answer:** Yes, if the request context is "the merchant selected for this request, verified against membership", not "the merchant in the token". Cross-merchant views (an accountant's dashboard across clients) are a separate, explicit endpoint that queries membership first and then fetches per merchant, never a filter that's simply switched off. Once relationships get this rich, it's a sign we need a proper authorisation service, which is Q51.

---

### Q51. Design an authorisation service for VaultPay: merchants, teams, external accountants, approval limits by amount, and invoices shared between organisations.

**Short answer:** Use **relationship-based access control (ReBAC)** for "who is related to which object", in the style of Google's Zanzibar, with **attribute conditions** for amount limits, and keep **Entra app roles** for coarse, service-level permissions. Run it as a central decision service (OpenFGA, SpiceDB or similar) with local enforcement, tuples updated from domain events, consistency tokens to avoid stale decisions, a latency budget of a few milliseconds and a **fail-closed** default.

**Full answer:**

Roles stopped working at VaultPay in month 1 (see [Chapter 3](#sec-entra-authz)): `InvoiceApprover`, `InvoiceApproverUnder5k`, `InvoiceApproverForMerchant204`... the role list exploded. The real questions are relational:

- Can an external accountant at a bookkeeping firm view invoice 881? Yes, because the firm is the **accountant of** merchant 204, and invoice 881 **belongs to** merchant 204.
- Can this team member approve it? Yes, if they're an **approver** on the team that **owns** the cost centre, **and** the amount is within their limit.

**The model** (in a Zanzibar-style schema, shown as plain text):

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

The syntax is shape only; each engine has its own. The **concepts** are portable: objects, relations, usersets that inherit through relations, and conditions evaluated with request context.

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

**Runtime:**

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

**Design decisions a principal makes explicit:**

- **Consistency.** The "new enemy" problem: you remove an ex-employee, then share a sensitive invoice, and a stale replica still sees the old membership. Zanzibar-style systems return a **consistency token** on writes, and sensitive checks pass it back to demand a snapshot at least that fresh.
- **Latency and availability.** Checks happen on almost every request. Budget a few milliseconds at p99, deploy the decision service close to callers (per region, possibly as a sidecar with a local cache) and **fail closed** for writes and money. For low-risk reads, a short-lived cached decision may be acceptable; write that policy down.
- **List filtering.** "Show me the invoices I can see" can't call `check` 10,000 times. Use the engine's list-objects capability, or pre-filter in the database by merchant memberships and check the page.
- **Data ownership.** Services own their domain data; the authorisation service owns **relationships**. Tuples are written from domain events, with a reconciliation job that compares tuples with source-of-truth tables, because drift is how authorisation quietly breaks.
- **Policy as code.** The model lives in a repository with review, tests ("u-77 must not approve 881") and versioned rollout.
- **Audit.** Every decision has an ID logged with the request, so Usha can answer "why could this person see that?"

**What great candidates add:**
- They know the options: OpenFGA and SpiceDB (Zanzibar-inspired), Cedar (policy language with attribute and relationship support), OPA (general policy engine). They choose by model fit and operations, not hype.
- They keep **coarse** permissions in Entra app roles (can this client call the Payouts API at all?) and **fine** permissions in the authorisation service. Putting per-object permissions in tokens is the token-bloat trap from Q41.
- They stage adoption: one domain first (invoices), shadow mode comparing old and new decisions, then enforce.

**Red flags:**
- Putting every permission in the JWT.
- A central authorisation service with no cache, no latency budget and no plan for its outage.
- "We'll build our own graph engine."

**Interviewer / CISO follow-up:** *The authorisation service is down. What happens to payments?*

**Answer:** Payment approvals fail closed: the user sees "temporarily unavailable", and nothing is approved without a decision. That's a business decision Shobha and Mukund signed off, with an SLO for the decision service at least as strict as the payments SLO, multi-zone deployment, and local caches for read-only checks with short lifetimes. The worst outcome would be a fallback that silently allows; a slow "no" is recoverable, a wrong "yes" on a payout isn't.

**Interviewer / CISO follow-up:** *How do you migrate 20 services from scattered role checks to this without a big bang?*

**Answer:** Shadow mode. Each service keeps its existing check and also calls the new service, logging both decisions. A dashboard shows disagreements by endpoint. We fix the model until disagreements are only the cases where the old logic was wrong (there will be some: that's free bug-finding). Then we flip enforcement per endpoint, starting with the lowest-risk reads, with a feature flag to roll back.

---

### Q52. The receipt-image fetcher had an SSRF that could reach the instance metadata service. Design SSRF defences for a cloud environment, not just this one bug.

**Short answer:** Best: **don't fetch user-supplied URLs** at all (accept uploads, or fetch only from an allow-listed set of hosts). If you must, isolate the fetcher: its own compute with **no managed identity** (or one with zero roles), egress only through Azure Firewall with an FQDN allow-list, DNS resolution checked against private, loopback and link-local ranges at connection time, redirects re-validated, size and time limits. Platform protections like Azure IMDS's required `Metadata: true` header help, but they're the last line, not the first.

**Full answer:**

In month 5 ([Chapter 7](#sec-owasp-web-api)), the pen tester submitted a receipt "URL" pointing at `169.254.169.254`. The fetcher was a general HTTP proxy that let the caller set headers. Azure IMDS requires the `Metadata: true` header and rejects requests containing `X-Forwarded-For`, which is its built-in anti-SSRF control, so a plain `GET` from a naive fetcher would usually fail. But this fetcher forwarded caller-supplied headers, so the request succeeded, and the managed identity token endpoint handed back a token for the fetcher's identity, which had `Storage Blob Data Contributor` on the receipts account.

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

Every arrow in that diagram is a place to break the chain. The layered design:

| Layer | Control | Breaks which step |
|---|---|---|
| **Product** | Merchants upload images or forward emails; URL import is limited to an allow-list of known receipt providers | Step 1 |
| **Request shaping** | Fetcher never forwards caller headers; fixed method, fixed headers | Step 2 |
| **Destination checks** | Resolve DNS, reject private, loopback, link-local and metadata ranges (IPv4 and IPv6), connect to the **validated IP** to defeat DNS rebinding, re-validate each redirect or disable redirects | Step 3 |
| **Network** | Fetcher in its own subnet, egress via Azure Firewall with an FQDN allow-list, no route to internal ranges | Step 3 |
| **Identity** | Fetcher compute has **no managed identity**; it writes results to a queue that a different component with storage rights reads | Step 4 |
| **Output** | Never return fetched bodies or error details to the caller; validate the response is an image | Step 5 |
| **Data** | Receipts readable per merchant only; anomaly alerts on bulk reads | Step 6 |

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

In .NET, destination checks belong in `SocketsHttpHandler.ConnectCallback`, which runs after DNS resolution with the actual IP being connected to, so the check can't be bypassed by a hostname that resolves differently the second time. Checking the URL string alone, before resolution, is the classic mistake.

Other Azure compute has its own identity endpoint: App Service and Functions expose `IDENTITY_ENDPOINT` and require an `X-IDENTITY-HEADER` secret from the environment, which a pure SSRF can't read. That's helpful, but if the attacker has code execution or header control, it's gone. The real control is not giving the fetcher an identity worth stealing.

**What great candidates add:**
- SSRF is now part of **A01 Broken Access Control** in the OWASP Top 10:2025 and remains **API7** in the API Security Top 10 2023. They name both, briefly.
- **Blind SSRF** (no response returned) still lets attackers scan internal ports by timing and hit state-changing internal endpoints; output suppression isn't enough on its own.
- They look for the same pattern elsewhere: webhook URL registration, PDF renderers that load remote resources, URL previews, SVG processing, XML external entities, import-from-URL features in admin tools.

**Red flags:**
- A deny-list of strings like "localhost" and "169.254".
- "IMDS needs a header, so we're safe."
- Fetching from the same service that holds the storage credentials.

**Interviewer / CISO follow-up:** *An attacker registers a webhook URL whose DNS first resolves to a public IP, then to 10.0.4.7. How does your design handle it?*

**Answer:** That's DNS rebinding. Validation at registration time is useless on its own. The webhook sender resolves at send time, validates the resolved IP and connects to that exact IP (via the connect callback), so a second resolution can't change the destination. The sender also lives in an isolated subnet whose firewall has no route to internal ranges, so even a validation bug can't reach `10.0.4.7`.

**Interviewer / CISO follow-up:** *Where would you look for SSRF in the AI expense assistant?*

**Answer:** Anywhere the model can cause a fetch: a "look up this vendor's website" tool, a browsing tool, link expansion in receipts, image URLs in model output rendered by the client. Tools that fetch must go through the same isolated fetcher, and the model must never choose arbitrary URLs for tools that carry identity. That's the bridge to Q53.

---

### Q53. VaultPay wants its AI expense assistant to issue refunds and update expense policies through tools. Design the security architecture.

**Short answer:** Treat the model as an **untrusted component that proposes actions**, never one that holds authority. Every tool call goes through a **policy gateway** that authorises it as the end user (not as a superuser agent identity), enforces deterministic limits outside the model, and routes high-impact actions (refunds, policy changes) to **out-of-band human confirmation**. Break the lethal trifecta of private data, untrusted content and an exfiltration channel. Filter indirect prompt injection with Prompt Shields, log everything, and red-team before launch.

**Full answer:**

Month 6's incident ([Chapter 8](#sec-owasp-llm)): a receipt image carried text that the vision model read as instructions, and the assistant, which had a `refund` tool running with a broad service identity, attempted a refund the user never asked for. That's **LLM01 Prompt Injection** meeting **LLM06 Excessive Agency** from the OWASP Top 10 for LLM Applications 2025.

You can't make the model immune to injection. Assume it will sometimes follow hostile instructions, and design so that **when it does, nothing bad happens without a human noticing**.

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

**The controls, layered:**

| Layer | Control | Why it works without trusting the model |
|---|---|---|
| **Identity** | Tools run **as the user** (OBO or a user-bound token), with the user's permissions, not a superuser agent identity | The model can't do anything the user couldn't |
| **Tool design** | Narrow tools (`propose_refund(expense_id)`), not general ones (`call_api(url, body)`); server looks up amounts and destinations by ID | The model can't choose where money goes |
| **Policy gateway** | Deterministic checks in code: amount caps, daily limits, allowed states, rate limits | Rules a prompt can't argue with |
| **Human in the loop** | Out-of-band confirmation with the action's real details, with step-up for money | The confirmation is outside the conversation the attacker controls |
| **Input filtering** | Prompt Shields for direct and indirect injection, content marked as data | Reduces attempts, doesn't guarantee |
| **Trifecta** | The assistant that reads untrusted receipts has no tool that sends data outward (no email, no arbitrary fetch) | Removes the exfiltration channel |
| **Output handling** | Model output is encoded before rendering; no Markdown images from arbitrary URLs | Blocks exfiltration through rendered content |
| **Observability** | Every prompt, tool proposal, decision and confirmation logged with IDs (without card data) | Detection and forensics |
| **Budget** | Token and tool-call limits per session (LLM10 Unbounded Consumption) | Contains runaway loops and cost attacks |

**Policy changes** (the assistant updating a merchant's expense policy) are treated like code changes: the assistant drafts a change, an admin reviews a diff and approves it in the admin console. The assistant never applies policy directly.

**What great candidates add:**
- They distinguish **reversible** actions (draft a reply, categorise an expense) that can run automatically from **irreversible or financial** ones that always need confirmation.
- They red-team with a library of indirect injections in receipts, emails and PDFs, and keep it as a regression suite. The Azure AI Playbook track covers [red-teaming and guards](#azure-production/h-red-teaming).
- They know the same principles govern coding agents in the pipeline: see the Agentic SDLC track's [excessive agency](#agentic-security/h-excessive-agency) and [lethal trifecta](#agentic-security/h-the-lethal-trifecta) sections.

**Red flags:**
- "We'll tell the model in the system prompt not to issue refunds unless asked."
- An agent identity with Contributor on the subscription "so it can help with anything".
- Confirmation inside the chat ("Type YES to confirm"), which the injected content can also produce.

**Interviewer / CISO follow-up:** *Product says the confirmation step kills the feature. What's your compromise?*

**Answer:** Make confirmation proportional to impact. Refunds under a small threshold to the original payment method, for an expense the user is currently viewing, and within a daily cap, can be one-tap in-app confirmation without step-up. Refunds above the threshold, to a different destination, or bulk actions require step-up. Policy changes always go to admin review. We measure false-decline friction and adjust thresholds with Mukund, not unilaterally. What I won't accept is zero confirmation for moving money.

**Interviewer / CISO follow-up:** *How would you detect that the assistant is being attacked at scale?*

**Answer:** Signals: Prompt Shields detections per merchant and per document source, the rate of tool proposals that the policy gateway denies, confirmation declines (a user saying "I never asked for this" is a gift), and unusual tool sequences. These feed Sentinel with a playbook: quarantine the source document, notify the merchant, and if it's a campaign (same payload across merchants), block the pattern and tighten the tool allow-list while we investigate.

---

## Part D · Zero Trust, compliance and the supply chain

### Q54. VaultPay has 20 services on Azure, an office network, a VPN everyone uses, an on-premises Active Directory synced to Entra, and a legacy settlement server in a colocation facility. Design Zero Trust for this hybrid estate, and tell me what you'd do first.

**Short answer:** Zero Trust means **every access decision uses identity, device health and context, never network location alone**. Make Entra ID the control plane for every access path, protect the hybrid identity bridge (on-premises AD and the sync server) as tier 0, replace the flat VPN with per-application access, put data stores behind Private Endpoints, and segment workloads. First 90 days: phishing-resistant MFA and Conditional Access for everyone, PIM for admins, tier-0 hardening of the sync infrastructure, and the public SQL endpoint closed.

**Full answer:**

The month-3 crisis in [Chapter 5](#sec-zero-trust) was a flat network where "internal" meant "trusted". The VPN made it worse: once connected, a laptop could reach the colo server, the office printers and anything with a private IP in Azure peered to the office.

**Principles, applied to VaultPay:**

| Principle | What it means here |
|---|---|
| **Verify explicitly** | Every sign-in evaluated by Conditional Access: user risk, sign-in risk, device compliance, location, authentication strength |
| **Least privilege** | Per-app access instead of network-wide VPN; PIM for admin roles; scoped managed identities for services |
| **Assume breach** | Segmented networks, Private Endpoints, logging to Sentinel, tier-0 isolation of identity infrastructure |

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

**The hybrid identity bridge is tier 0.** Whoever controls the on-premises domain controllers, or the server running Entra Connect Sync (or the agents for Cloud Sync), can often take over cloud identities too: a sync server holds highly privileged credentials for both directories. Treat these servers like domain controllers: no internet browsing, admin only from privileged access workstations, Defender for Identity on the domain controllers, and Defender for Endpoint on everything. Keep cloud admin accounts **cloud-only**, so an on-premises compromise doesn't sync into Global Administrator. Consider whether Cloud Sync (lighter agents) fits better than Connect Sync; check the current feature comparison.

**Replace the VPN with per-app access.** Microsoft's Security Service Edge offering, Global Secure Access, includes **Entra Private Access**, which publishes specific private applications (the settlement server's management port, the office file share) to specific groups, with Conditional Access on each. A compromised laptop gets access to the apps its user is entitled to, not to a network.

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

**Sequence of work (the part principals are judged on):**

| Phase | Weeks | Work | Why first |
|---|---|---|---|
| 1 | 0 to 6 | Phishing-resistant MFA for admins, MFA for all, block legacy authentication, PIM, break-glass (Q49) | Identity attacks are the most common entry point and these are cheap |
| 2 | 0 to 6 | Tier-0 hardening of domain controllers and the sync server; close public SQL; Private Endpoints for data stores | Removes the two catastrophic paths |
| 3 | 6 to 16 | Device compliance in Conditional Access; Private Access for colo and office apps, VPN shrinking by app | Removes network-wide trust |
| 4 | 12 to 24 | Network segmentation in Azure (hub-and-spoke with Azure Firewall), workload identities everywhere, Sentinel analytics | Contains lateral movement |
| 5 | Ongoing | Data classification, continuous access evaluation, decommission VPN | Long tail |

The networking detail lives in the Azure Infrastructure track's [hub-and-spoke chapter](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

**What great candidates add:**
- They say what they'll **not** do yet: no service mesh mTLS everywhere in phase 1 when managed identity already authenticates service calls.
- Measurable outcomes: percentage of sign-ins with phishing-resistant MFA, number of standing admins, number of apps still only reachable by VPN, number of public endpoints on data stores.
- Legacy protocols: the settlement server may use NTLM or Kerberos; Private Access can carry it, but the server itself needs patching or isolation, because Zero Trust doesn't fix an unpatched box.

**Red flags:**
- "Zero Trust is a product we buy."
- Starting with micro-segmentation while admins still have standing Global Administrator.
- Forgetting the sync server.

**Interviewer / CISO follow-up:** *The CFO asks why we need this if we have a firewall. One minute.*

**Answer:** "Our firewall decides who gets *into the building*. Almost every serious breach today starts with someone who's already inside: a stolen password, a phished laptop, a supplier's account. Zero Trust checks who you are, whether your device is healthy and whether you need this specific system, every time, so one stolen password opens one door instead of every door. The first phase costs mostly licences we already pay for and six weeks of the identity team."

**Interviewer / CISO follow-up:** *The settlement server vendor says their software needs domain admin. What now?*

**Answer:** Push back with evidence (most "needs domain admin" claims mean "we never tested with less"), test with a delegated account in a lab, and if it genuinely needs high privilege, isolate it: its own domain or a dedicated management forest, access only through Private Access with PIM-style approval, and heavy monitoring. Record the residual risk with an expiry and put replacement on the roadmap.

---

### Q55. The PCI DSS assessment is in five months. VaultPay's whole Azure estate is currently considered in scope. How do you reduce PCI scope?

**Short answer:** **Don't protect card numbers you never touch.** Move card capture to the payment service provider's hosted fields or payment page so primary account numbers never reach VaultPay's servers, replace stored PANs with the PSP's tokens, then **segment** whatever still touches cardholder data into a small, isolated environment with its own subscription, network, identities and pipeline, and prove the segmentation with testing. Scope shrinks from 20 services to a handful.

**Full answer:**

The PCI DSS scope is the **cardholder data environment** (CDE: systems that store, process or transmit cardholder data or sensitive authentication data) **plus** systems that are connected to it or can affect its security. A flat network with shared admin accounts means everything can affect it, so everything is in scope. That's VaultPay today.

**Step 1: data-flow discovery.** Where does a PAN enter, where does it go, where does it rest? VaultPay found four paths: the web checkout form posting card numbers to the Payments API, the mobile apps doing the same, a legacy "card on file" table in the Payments database, and (the surprise) Application Insights request logs capturing full request bodies, including card numbers.

**Step 2: stop touching PANs.**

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

Mobile apps switch to the PSP's native SDK, which does the same thing. The card-on-file table is migrated to PSP tokens (the PSP can import PANs under its own secure process) and then **securely deleted**. Logging is fixed: request-body logging off for payment routes, and a redaction processor that drops anything resembling a PAN, with a test that sends a test card number and asserts it never appears in logs.

> **Watch out!** Moving to hosted fields doesn't remove the checkout page from scope entirely. A script injected into the parent page can overlay or tamper with the iframe. PCI DSS v4.0.1 requirements 6.4.3 (managing payment-page scripts) and 11.6.1 (detecting unauthorised changes to payment pages) target exactly this, and the PCI Council adjusted SAQ A eligibility around them in 2025. Check the current SAQ and your QSA's view. CSP, Subresource Integrity and script inventory are the controls; the React track covers [CSP in practice](#react-security/h-how-it-works-in-plain-english).

**Step 3: segment what remains.** Some functions might still handle cardholder data (for example, if VaultPay acts as a service provider for merchants in ways that require it). Those go into a **CDE landing zone**: a dedicated subscription under its own management group with stricter Azure Policy, its own VNet with Azure Firewall rules allowing only defined flows, its own Key Vault with HSM-backed keys, separate PIM-eligible admin groups, a separate pipeline with its own federated identity, and no shared jump hosts.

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

**Step 4: prove it.** Segmentation must be validated by penetration testing (PCI DSS requires this at least annually, and more frequently for service providers; check the current requirement for your entity type). Provide the QSA with data-flow diagrams, network diagrams, the Azure Policy assignments and the test results. The governance angle (scope decisions, risk acceptance, evidence) is in the Enterprise Architecture track's [PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch).

**What great candidates add:**
- They clarify whether VaultPay is assessed as a **merchant**, a **service provider** or both, because it changes reporting level, testing frequency and who the QSA reports to.
- **Sensitive authentication data** (CVV, full track, PIN) must never be stored after authorisation, even encrypted.
- Scope reduction is also **cost** reduction: every system out of scope is a system the QSA doesn't sample.

**Red flags:**
- "We encrypt card numbers, so we're out of scope." Encryption doesn't remove scope if you hold the keys.
- "Tokenisation" by hashing PANs (low-entropy input; hashes are reversible by brute force over the card number space).
- Forgetting logs, backups, analytics exports and support tooling.

**Interviewer / CISO follow-up:** *A support engineer asks to see full card numbers to resolve disputes. Do you allow it?*

**Answer:** No. Disputes are resolved with the PSP reference, last four digits, expiry and the PSP's dispute tooling, which already holds the PAN in its own compliant environment. Granting PAN access to support would pull support tooling, their laptops and their identities into scope. The answer to "I need the card number" is almost always "you need a better reference".

**Interviewer / CISO follow-up:** *Five months is tight. If you can only do two things, which?*

**Answer:** Hosted fields on web and mobile (removes the biggest data flow) and the log redaction fix plus purge (removes the scariest stored copy). Together they take most systems out of scope. The card-on-file migration comes next; if it can't finish in time, that table and its service become the CDE for this assessment, tightly segmented, and the migration completes before the next one.

---

### Q56. A widely used library in VaultPay's .NET services is reported compromised at 09:00. You don't yet know if you're affected. Lead the response.

**Short answer:** Declare an incident and scope **with data**: query the SBOM index for the package and bad versions, map hits to running image digests and deployments. Contain in parallel: block the versions in the internal feed, pause pipelines that pulled them, preserve evidence. If hit, assume the payload ran with the build or runtime identity, list every credential it could reach, rotate them as one batch, rebuild from known-good lockfiles, redeploy by digest, hunt for misuse, and let legal decide on notifications. Communicate once, accurately, with VEX statements for customers.

**Full answer:**

This is the month-7 incident from [Chapter 9](#sec-devsecops), replayed with the controls VaultPay built afterwards. The difference is mostly **time**: 30 hours to scope became 20 minutes.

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

**Key judgement calls:**

- **Build-time versus runtime payload.** Was the malicious code in an install-time script (affects build agents) or in the library's runtime code (affects running services)? The answer decides which identities to treat as compromised. NuGet packages can't run arbitrary install scripts the way npm `postinstall` can, but MSBuild targets in a package can run during build, and runtime code runs with the service's identity. Assume both until analysis says otherwise.
- **Roll back or roll forward?** Rolling back to the previous signed digest is fast and safe if the previous version didn't contain the bad code. Admission control enforcing signatures means rollback can only deploy images VaultPay built.
- **Rotate as a batch, after listing.** Not one secret at a time.
- **Hunt.** For receipts-worker's managed identity: Entra sign-ins from unexpected IPs, Key Vault reads outside normal patterns, storage access volumes, outbound connections from the pods (Azure Firewall logs show attempted egress to unknown hosts, which the allow-list should have blocked).
- **Customers.** Enterprise customers will ask "are you affected?" within hours. The comms lead answers with a reviewed statement. When VaultPay contains a component but isn't exploitable (payouts-api in staging only), a **VEX** statement documents that precisely.

**If VaultPay is the publisher** (say, its mobile SDK that merchants embed), the job changes: revoke the compromised version, publish a fixed version, notify consumers through every channel, publish indicators of compromise, and coordinate with the registry. That's a supplier's duty, and it's in VaultPay's contracts.

**What great candidates add:**
- They distinguish **known-vulnerable** (CVE, patch it) from **known-malicious** (incident, assume execution).
- They mention the organisational muscle: the IC rota, the first-hour runbook and quarterly exercises are what made 20 minutes possible.
- They plan the post-incident review question "where did we get lucky?" in advance.

**Red flags:**
- "Run `dotnet list package` on every repo" as the scoping plan. Repos aren't what's running.
- Upgrading to the next version without checking it's clean.
- Telling customers "not affected" before the hunt is done.

**Interviewer / CISO follow-up:** *The SBOM says payouts-api in production doesn't contain the package, but a developer says they hot-patched it last week. What do you do?*

**Answer:** Trust the artefact, verify the claim. If admission control only runs signed images with SBOMs, a hot-patch outside the pipeline either went through the pipeline (and has an SBOM) or didn't run. If we find a running image without a valid signature, that's a second incident: a control bypass. Either way, I'd pull the running digest from the cluster, check its signature and SBOM directly, and not rely on anyone's memory.

**Interviewer / CISO follow-up:** *How do you know your SBOMs are complete?*

**Answer:** We generate them from the built image, not from manifests, and we test the generator: a canary package deliberately included in a test image must appear in its SBOM, or the build fails. We also compare SBOM component counts across builds and alert on sudden drops, which usually mean the generator missed a layer.

---

## Part E · Live architecture rounds

### Q57. Threat-model VaultPay's instant payouts feature, live, in 30 minutes. I'll play the product manager.

**Short answer:** Timebox it: 3 minutes on scope and assets, 7 minutes drawing the data-flow diagram with trust boundaries, 12 minutes of STRIDE per element focused on the money path, 5 minutes ranking by impact and likelihood, 3 minutes on mitigations, owners and what ships. The top threats for instant payouts are **account takeover followed by a bank-detail change and a payout**, **double payouts from retries and races**, **authorisation flaws on payout destinations**, and **spoofed bank callbacks**.

**Full answer:**

This is [Chapter 6](#sec-threat-modeling)'s method, done the way a strong candidate runs it in a room.

**Minutes 0 to 3: scope.** "Instant payouts let a merchant move their available balance to their bank account in seconds, for a fee. Assets: merchant balances, bank account details, the payout rail credentials. Actors: merchant admins, merchant staff, VaultPay ops, the bank partner, attackers with stolen merchant credentials, malicious insiders. Out of scope today: the bank's own systems."

**Minutes 3 to 10: data-flow diagram.**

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
| T1 | Merchant admin session | Spoofing | Account takeover by phishing, then payout to attacker's account | Phishing-resistant step-up for payouts (Q45), new-device notifications |
| T2 | Bank details store | Tampering | Attacker changes bank details then pays out immediately | **Cooling-off period** (for example 24 to 72 hours) on new destinations, confirmation to the old contact channels, step-up to change |
| T3 | Payouts API | Elevation | Staff user (not admin) initiates payouts (BFLA) | Authorisation check on the payout function, ReBAC role (Q51) |
| T4 | Payouts API | Tampering | Payout to a bank account ID belonging to another merchant (BOLA) | Destination looked up by ID within the merchant's scope only (Q50) |
| T5 | Payouts API to Ledger | Tampering | Double payout from client retries or concurrent requests | **Idempotency key** per payout, ledger constraint "balance cannot go negative", single-writer per merchant balance |
| T6 | Webhook receiver | Spoofing | Forged "payout failed" callback causes a re-credit and a second payout | mTLS or signature verification on callbacks, reconcile with the rail's API before acting |
| T7 | Payouts API | Repudiation | Merchant claims they never requested a payout | Signed audit record with step-up evidence (`acrs`, auth time, device) |
| T8 | Payout rail credentials | Information disclosure | Rail API key leaks from config | Key Vault, one managed identity, rotation (Q46, Q47) |
| T9 | Payouts API | Denial of service | Mass payout attempts exhaust partner rate limits | Per-merchant velocity limits in APIM and in code |
| T10 | Ops console | Elevation | Insider reroutes a payout | Two-person approval for manual payouts, PIM, alerts |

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

**Minutes 27 to 30: decide.** "Launch blockers: T1, T2, T4, T5. They're the ones where a single failure moves money to the wrong place. T6 and T10 must be done before we open to all merchants. T9 can ship with basic limits and tune later. Owners: Revati's team for T4 and T5, Aniket for T1 step-up, product for the T2 cooling-off UX."

When the "PM" pushes back ("cooling-off kills the instant in instant payouts"), the principal answer is a trade: cooling-off applies only to **new** destinations; existing verified destinations pay out instantly. Fraud follows the bank-detail change, so that's where the friction goes.

**What great candidates add:**
- They write threats as **attacker stories** ("an attacker who phished a merchant admin adds their own bank account and pays out the balance") because product people understand them.
- They name the **abuse cases** alongside the security threats: refund-then-payout schemes, mule accounts.
- They leave with a **living document**: the threat model goes into the repo next to the code and is updated when the feature changes.

**Red flags:**
- Spending 20 minutes on the diagram's notation.
- Treating every STRIDE cell as equal instead of ranking.
- Ignoring business-logic abuse because "it's fraud, not security".

**Interviewer / CISO follow-up:** *You have time for only one control before launch. Which?*

**Answer:** The cooling-off period on new payout destinations, with notification to existing contact channels. Most real-world payout fraud goes "take over the account, change where the money goes, withdraw". That control breaks the chain even when authentication fails, and it's cheap to build. Step-up is a close second, but it depends on users having enrolled strong methods.

**Interviewer / CISO follow-up:** *How do you keep this threat model from going stale?*

**Answer:** Tie it to change: a pull-request template question ("does this change a trust boundary, a data store or a money flow?") that links to the model, a security champion in the team who owns it, and a review whenever a new external integration or a new actor appears. Plus the incident feedback loop: every incident or pen-test finding in this feature becomes a row in the model.

---

### Q58. VaultPay is acquiring a 15-person startup that does AI receipt extraction. You have two weeks to review its security architecture before the deal closes and integration begins. How do you run it, and what do you deliver?

**Short answer:** Review **risk to VaultPay**, not perfection: what could the startup bring into VaultPay (compromised identities, leaked secrets, vulnerable code, data obligations) and what must be true before any network, identity or data integration. Run it in three passes: crown jewels and data, identity and secrets, cloud and code. Deliver a ranked findings list, **integration gates** that block connectivity until critical items are fixed, and a 30/60/90-day plan with owners.

**Full answer:**

**Days 1 to 2: frame.** Meet the startup's CTO. Inventory: cloud accounts and subscriptions, identity provider, source control, CI, third-party SaaS, data stores, customers and the contracts that come with them. Ask the three questions that find most problems fast: "Who has admin to everything?", "Where are your secrets?" and "What would you do if your laptop was stolen tonight?"

**Days 3 to 10: three passes.**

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
  GATES --> BOARD["Readout to Mukund<br/>and deal team"]
  PLAN --> BOARD
```

What VaultPay's review found (a typical mix):

| # | Finding | Severity for VaultPay | Why it matters |
|---|---|---|---|
| F1 | Founders' personal accounts are cloud owners; one has no MFA | Critical | One phished founder equals the whole environment, soon connected to VaultPay |
| F2 | 41 secrets in Git history, including a production storage key | Critical | Exposed receipts (personal data) and a live key |
| F3 | Receipt images include card numbers in plain text, stored unredacted | Critical | Pulls the startup into PCI scope, and VaultPay with it on integration |
| F4 | Model training uses customer receipts without clear contractual permission | High | Legal and privacy exposure, LLM supply-chain questions |
| F5 | Public storage container for "debug" uploads | High | Data exposure |
| F6 | No logging beyond 7 days | High | No forensic capability |
| F7 | Dependencies years out of date, no lockfiles | Medium | Supply-chain risk (Chapter 9) |
| F8 | Single production environment, developers deploy from laptops | Medium | No change control for SOC 2 |

**Days 11 to 12: integration gates.** The most valuable output. Nothing connects until these are true:

| Gate | Before... | Must be true |
|---|---|---|
| G1 | Any identity federation or guest access | F1 fixed: all admins on phishing-resistant MFA, no personal accounts with admin, break-glass in place |
| G2 | Any network connectivity to VaultPay | F2 and F5 fixed: secrets rotated, history scanned, public containers closed; posture scan clean of critical findings |
| G3 | Any VaultPay data flowing to the startup's systems | F3 fixed: card-number redaction before storage, existing data purged or tokenised; DPA and data-flow review done |
| G4 | Startup code running in VaultPay's estate | Rebuilt through VaultPay's pipeline: SBOM, signing, scanning, managed identities |

**Days 13 to 14: readout.** One page for the deal team (what this means for price, warranties and timeline), a detailed report for engineering, and the risk register entries for Mukund. Findings that affect deal terms (F3 and F4) go to legal immediately, not at the end.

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
- They treat the review as the start of a relationship: the startup's engineers are future colleagues, and a review that reads like an indictment produces hidden problems. Keep it blameless, like a post-incident review.
- They assume compromise is possible: check for signs of existing intrusion (unknown admin accounts, odd sign-in locations, unexplained resources) before connecting anything, because acquiring an already-breached company is a known way to import an attacker.
- They separate **must-fix-before-close** (deal-affecting) from **must-fix-before-integration** (technical) from **must-fix-within-90-days**.

**Red flags:**
- Running a generic 300-item checklist and delivering it unranked.
- Recommending immediate full network integration "to bring them under our controls".
- Reviewing only the code and ignoring identity, data and contracts.

**Interviewer / CISO follow-up:** *The deal team wants integration in week 3 for revenue reasons. Gate G3 won't be met by then. What do you do?*

**Answer:** Offer a safer path to the same revenue. The startup can process VaultPay receipts in a **new, clean environment** built in VaultPay's landing zone, through VaultPay's pipeline, with redaction from day one, while the old environment is wound down. That meets the deadline without importing the risk. If the business still wants to connect the old environment, that's a risk acceptance for Brijesh and Mukund to sign, in writing, with an expiry and compensating controls. My job is to make the trade-off clear, not to block silently or approve quietly.

**Interviewer / CISO follow-up:** *What would make you recommend walking away from the deal?*

**Answer:** Evidence of an active, unresolved compromise whose scope can't be established, data obligations VaultPay can't legally take on (for example, customer data used in ways contracts or law don't allow, with no path to remediate), or a core product that only works by doing something VaultPay can't do compliantly. Those are rare. Most findings are fixable and should affect price and timeline, not the decision.

---

## Questions to ask your interviewer

At principal level, your questions are part of the assessment. Good ones show you think about the job the way they do:

- "What's on the security risk register today that keeps the CISO up at night, and who owns each item?"
- "How do product teams engage security: gates, champions, office hours, or all of them? Where does it break down?"
- "What was the last significant security incident, and what changed afterwards?"
- "Who decides on risk acceptance, and how are exceptions tracked and expired?"
- "How is identity owned across workforce, customers and workloads? Is there one team or three?"
- "What evidence does the audit team still compile by hand?"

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
