---
title: Security and identity cheat sheet and OAuth flow decision matrix
track: Security and Identity
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with the OAuth flow decision matrix, token lifetimes, the JWT validation checklist, authorisation and identity choosers, Zero Trust mapped to Azure, a STRIDE template, the three OWASP lists, password storage settings, security headers and rules of thumb.
---

## In short

This is the page VaultPay's engineers keep pinned. It doesn't teach. The chapters do that. It **decides**: which OAuth flow, which token lifetime, which identity type, which authorisation model, which header. Every row links to the chapter that explains why.

Three things on this page settle most arguments:

1. **The flow matrix.** Find your client type, ask whether a user is present and whether the client can keep a secret, and the flow falls out. Implicit and password grants are no longer options: RFC 9700 says implicit SHOULD NOT and the password grant MUST NOT be used.
2. **The JWT validation checklist.** Most token bugs are a missing line from it.
3. **The rules of thumb.** Thirty-odd sentences VaultPay's design reviews now quote back at each other.

Standards move. RFC 9700 (OAuth 2.0 Security Best Current Practice) was published in January 2025. The browser-based apps guidance became RFC 10017 (BCP 212) in August 2026. OAuth 2.1 is still an Internet-Draft. Entra limits and defaults change too, so the values here are a starting point: check the current docs before you build.

## How to use this page

| You're asking | Go to |
|---|---|
| "Which OAuth flow should this client use?" | [The OAuth flow decision matrix](#sec-cheatsheet/h-the-oauth-flow-decision-matrix) |
| "How long should this token live, and can I revoke it?" | [Token types and lifetimes](#sec-cheatsheet/h-token-types-and-lifetimes) |
| "Is our API validating tokens properly?" | [JWT validation checklist](#sec-cheatsheet/h-jwt-validation-checklist) |
| "Where do merchants sign in?" | [Entra ID vs External ID](#sec-cheatsheet/h-entra-id-vs-external-id-quick-table) |
| "Roles, attributes or relationships?" | [RBAC, ABAC or ReBAC](#sec-cheatsheet/h-rbac-abac-or-rebac-the-chooser) |
| "System-assigned or user-assigned?" | [Managed identity chooser](#sec-cheatsheet/h-managed-identity-system-assigned-or-user-assigned) |
| "What does Zero Trust mean in Azure terms?" | [Zero Trust principles mapped to Azure controls](#sec-cheatsheet/h-zero-trust-principles-mapped-to-azure-controls) |
| "We ship in three weeks. What could go wrong?" | [STRIDE threat-model template](#sec-cheatsheet/h-stride-threat-model-template) |
| "What's on the OWASP lists, and what's the fix?" | [The OWASP lists](#sec-cheatsheet/h-the-owasp-lists-one-line-each) |
| "How do we store passwords?" | [Password storage settings](#sec-cheatsheet/h-password-storage-settings) |
| "Which headers should every response carry?" | [Security headers checklist](#sec-cheatsheet/h-security-headers-checklist) |

## The OAuth flow decision matrix

Three questions pick the flow:

1. **What kind of client is it?** A server-side web app, a browser app, a native app, a device with no keyboard, a service.
2. **Is a user present?** If yes, the user signs in and the token carries their identity. If no, the client acts as itself.
3. **Can the client keep a secret?** A server can (a *confidential* client). Code shipped to a browser or a phone can't (a *public* client). And on Azure, the best "secret" is no secret at all: a managed identity or a federated credential.

### The matrix

| Client type | User present? | Confidential? | Use this flow | Entra and Azure way | Never |
|---|---|---|---|---|---|
| **Server-rendered web app** (ASP.NET Core MVC, Razor) | Yes | Yes | Authorisation code with PKCE, as a confidential client, plus OIDC for sign-in | `Microsoft.Identity.Web` 4.x; authenticate the client with a certificate or federated credential, not a secret | Implicit; tokens in the front channel |
| **SPA with a backend you control** (VaultPay's Angular app) | Yes | The BFF is | **BFF**: the backend runs auth code with PKCE and keeps tokens; the browser gets an `HttpOnly` session cookie | Confidential app registration for the BFF; web redirect URI on the BFF | Tokens in `localStorage`; implicit |
| **SPA with no backend** (static site calling third-party APIs) | Yes | No | Authorisation code with PKCE in the browser, tokens in memory, refresh-token rotation | MSAL.js with the SPA redirect URI type; SPA refresh tokens are short-lived in Entra | Implicit; long-lived tokens in storage |
| **Native mobile or desktop app** (Sonal's iOS and Android apps) | Yes | No | Authorisation code with PKCE through the **system browser** (RFC 8252) | MSAL for iOS and Android, with the broker app where available | ROPC; embedded web views that see the password |
| **Device with no browser or keyboard** (TV, CLI, kiosk) | Yes, on a second device | No | Device authorisation grant (RFC 8628) | Entra device code flow; restrict it with Conditional Access where you don't need it | Typing a password into the device |
| **Daemon or job running on Azure** | No | Yes | Client credentials, with a **managed identity** | `ManagedIdentityCredential` in production | Client secrets in config |
| **Workload outside Azure** (GitHub Actions, another cloud, a Kubernetes cluster) | No | It holds an IdP token | Client credentials with a federated assertion: **workload identity federation** | Federated identity credential on an app registration or user-assigned managed identity | Secrets stored in the pipeline |
| **API calling another API for the user** | Yes, upstream | Yes | **On-behalf-of** (Entra), or token exchange (RFC 8693) elsewhere | `Microsoft.Identity.Web` downstream API support | Forwarding the user's token unchanged |
| **API calling another API as itself** | No | Yes | Client credentials with a managed identity; app roles on the target | App roles in the `roles` claim | Reusing a user's token for background work |
| **Legacy app that only knows passwords** | Yes | Either | Migrate to authorisation code with PKCE. There's no safe interim flow. | Plan the migration; block legacy authentication with Conditional Access | ROPC (RFC 9700: MUST NOT) |
| **High-assurance API** (open banking, partner payouts) | Either | Yes | Auth code or client credentials with `private_key_jwt` or mutual TLS, PAR and sender-constrained tokens; see FAPI 2.0 | Certificates or federated credentials; check current Entra support for DPoP and PAR | Shared secrets; plain bearer tokens across organisations |

> **Aha!** Notice what isn't a column: "is it internal?". Internal apps get the same flows. "It's only on the VPN" was the reasoning behind VaultPay's ROPC admin tool, and it's the reasoning behind most token theft.

### Flows and practices to retire, per RFC 9700

| Flow or practice | Status | Why | Replace with |
|---|---|---|---|
| **Implicit grant** (`response_type=token`) | RFC 9700: **SHOULD NOT** be used | Tokens travel in the URL fragment, leak through history, logs and referrers, and can't be sender-constrained | Auth code with PKCE; in Entra, turn off the implicit-grant token settings on the app registration |
| **Resource Owner Password Credentials (ROPC)** | RFC 9700: **MUST NOT** be used | The app sees the password; MFA, passkeys and Conditional Access can't work properly; it trains users to type passwords into apps | Auth code with PKCE in the system browser |
| **Auth code without PKCE** | RFC 9700 recommends PKCE for all clients | A stolen or injected code can be redeemed by someone else | Add PKCE with `S256` everywhere, confidential clients included |
| **PKCE with `plain`** | Avoid | The challenge equals the verifier, so intercepting it is enough | `code_challenge_method=S256` |
| **Pattern or wildcard redirect URIs** | RFC 9700 requires exact matching | Open redirects turn into code and token theft | Register exact URIs; one per environment |
| **Access tokens in query strings** | Discouraged by RFC 6750 and RFC 9700 | URLs are logged everywhere | `Authorization: Bearer` header |
| **Tokens in browser storage** | RFC 10017 ranks the browser-only client last | Any XSS reads them | BFF, or tokens in memory with strict CSP |
| **Long-lived client secrets** | Not deprecated by an RFC, but the leading cause of VaultPay's leaks | They get copied, committed and forgotten | Managed identity, federation, certificates or `private_key_jwt` |

OAuth 2.1, still a draft, folds most of these rules into the core framework: no implicit, no password grant, PKCE for everyone, exact redirect URIs. Design to it now and you won't have to migrate later.

### Browser apps: the RFC 10017 ranking

RFC 10017 (BCP 212, August 2026) ranks three architectures for browser-based apps, most secure first:

```mermaid
flowchart TB
  q{"Can you run a backend<br/>on the same site as the app?"}
  bff["1 · Backend for Frontend<br/>tokens stay server-side,<br/>browser gets a session cookie"]
  tmb["2 · Token-mediating backend<br/>backend gets tokens,<br/>hands access tokens to the browser"]
  bo["3 · Browser-based OAuth client<br/>PKCE in the browser,<br/>tokens in memory"]
  q -->|"yes, and it can proxy API calls"| bff
  q -->|"yes, but it can't proxy calls"| tmb
  q -->|"no backend at all"| bo
  bff -.->|"still needs"| csrf["CSRF defence and<br/>SameSite cookies"]
  bo -.->|"still needs"| csp["Strict CSP,<br/>short token lifetimes"]
```

| Architecture | Where the refresh token lives | What XSS can do | Choose it when |
|---|---|---|---|
| **BFF** | On the server | Make requests through the BFF while the page is open, but not steal tokens | You own a backend on the same site. VaultPay's default. |
| **Token-mediating backend** | On the server | Steal the current access token | You can't proxy every call, for example when APIs are on other domains |
| **Browser-based client** | In the browser, if issued at all | Steal tokens and use them elsewhere | There's genuinely no backend, and the data is low-risk |

> 🔗 **Frontend implementation:** The BFF from the browser's side is in [Angular Ch 9 · Where tokens should live, and the BFF](#ng-http/h-where-tokens-should-live-and-the-bff) and [React Ch 15 · The BFF pattern: tokens never reach the browser](#react-security/h-the-bff-pattern-tokens-never-reach-the-browser).

### The decision tree

The matrix as one tree. Keep it next to the architecture diagram in every design review.

```mermaid
flowchart TD
  a{"Is a user present?"}
  b{"Does it run on Azure?"}
  c{"Can it keep a secret?"}
  d{"Is it a browser app?"}
  e{"Does it have a browser?"}
  mi["Client credentials<br/>with a managed identity"]
  wif["Client credentials<br/>with workload identity federation"]
  web["Auth code with PKCE<br/>confidential client"]
  bff["BFF running<br/>auth code with PKCE"]
  nat["Auth code with PKCE<br/>in the system browser"]
  dev["Device authorisation grant"]
  a -->|"no"| b
  b -->|"yes"| mi
  b -->|"no"| wif
  a -->|"yes"| c
  c -->|"yes, server-side"| web
  c -->|"no"| d
  d -->|"yes"| bff
  d -->|"no"| e
  e -->|"yes"| nat
  e -->|"no"| dev
```

If an API needs to call another API for the same user, add **on-behalf-of** at that hop. If you land on "the client needs the user's password", go back to the top: that branch doesn't exist any more.

### The three flows you'll use most, on the wire

**1. Authorisation code with PKCE through a BFF** (the Angular app after month 2):

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant BFF as Web BFF
  participant AS as Entra External ID
  participant API as Invoices API
  B->>BFF: GET /bff/login
  BFF-->>B: 302 to /oauth2/v2.0/authorize with response_type code, client_id, redirect_uri, scope openid offline_access invoices.read, state, nonce, code_challenge, code_challenge_method S256
  B->>AS: GET /oauth2/v2.0/authorize with the same parameters
  AS-->>B: Sign-in page, then MFA
  AS-->>B: 302 to /bff/callback with code and state
  B->>BFF: GET /bff/callback with code and state
  BFF->>BFF: Check state matches the value stored for this browser
  BFF->>AS: POST /oauth2/v2.0/token with grant_type authorization_code, code, redirect_uri, code_verifier, client_assertion
  AS-->>BFF: 200 OK with id_token, access_token, refresh_token
  BFF->>BFF: Validate id_token signature, iss, aud and nonce, store tokens server-side
  BFF-->>B: 302 to / with Set-Cookie __Host-session, HttpOnly, Secure, SameSite Lax
  B->>BFF: GET /bff/api/invoices with the session cookie and an anti-CSRF header
  BFF->>API: GET /api/v1/invoices with Authorization Bearer access_token
  API-->>BFF: 200 OK, only this merchant's invoices
  BFF-->>B: 200 OK
```

**2. Client credentials with a managed identity** (the payouts service reading a partner key from Key Vault on Container Apps):

```mermaid
sequenceDiagram
  autonumber
  participant P as Payouts service
  participant ID as Local identity endpoint
  participant KV as Key Vault
  P->>ID: GET IDENTITY_ENDPOINT with resource https://vault.azure.net and api-version, header X-IDENTITY-HEADER
  Note over P,ID: On a VM the same request goes to IMDS at 169.254.169.254 with header Metadata true
  ID-->>P: 200 OK with access_token, expires_on, resource
  P->>KV: GET /secrets/partner-bank-key with Authorization Bearer access_token
  KV->>KV: Check Azure RBAC, Key Vault Secrets User on this secret
  KV-->>P: 200 OK with the secret value
  Note over P,KV: No secret was stored anywhere to get this secret
```

**3. On-behalf-of** (the invoices API asking the ledger service about a payment, for the same user):

```mermaid
sequenceDiagram
  autonumber
  participant BFF as Web BFF
  participant INV as Invoices API
  participant AS as Microsoft Entra ID
  participant LED as Ledger API
  BFF->>INV: GET /api/v1/invoices/10442/payments with Bearer token, aud invoices-api
  INV->>INV: Validate token, check invoice 10442 belongs to the caller's merchant
  INV->>AS: POST /oauth2/v2.0/token with grant_type jwt-bearer, assertion the incoming token, requested_token_use on_behalf_of, scope ledger-api/.default, client_assertion
  AS-->>INV: 200 OK with access_token, aud ledger-api, same user
  INV->>LED: GET /entries with invoice 10442 and Authorization Bearer the new token
  LED->>LED: Validate aud ledger-api and the user's scopes
  LED-->>INV: 200 OK
```

> **Watch out!** On-behalf-of carries the *user* to the next hop, so it's only right when the downstream decision depends on the user. For a nightly reconciliation job, there's no user. Use client credentials and app roles, and the audit trail says "the reconciliation service did this", which is the truth.

## Token types and lifetimes

| Token | Who reads it | Typical lifetime | Can you revoke it? | VaultPay rule |
|---|---|---|---|---|
| **Authorisation code** | The authorisation server only | Minutes, single use | Not needed: one use, then dead | Always bound to PKCE |
| **ID token** | The client only | About an hour in Entra | No; it isn't a credential for APIs | Never sent to an API, never used as a session after sign-in |
| **Access token** (Entra) | The resource server named in `aud` | Entra assigns a default of roughly 60 to 90 minutes; check the docs for current values and for configurable lifetime policies | Not directly. It's valid until `exp`, unless the resource supports CAE | Keep short; never log; validate everywhere |
| **Access token** (CAE-capable client and resource) | The resource server | Up to 28 hours | Yes, in near real time: critical events propagate within about 15 minutes, IP-location changes apply instantly | Only for resources that support CAE; your own APIs need extra work to participate |
| **Refresh token** | The authorisation server only | Entra: up to 90 days of inactivity for most clients; 24 hours for SPA redirect URIs; check the docs | Yes: revoke the user's sessions, reset the password or disable the account | Server-side in the BFF; rotated on every use where supported |
| **Managed identity token** | The target Azure resource | Longer than user tokens and cached by the platform; check the current docs | Removing the role assignment may take time to bite because of caching | Request per resource; never cache in your own code longer than `expires_on` |
| **Federated assertion** (GitHub OIDC token) | Entra, once | Minutes | Not needed | Subject pinned to repository, branch or environment |
| **BFF session cookie** | The BFF only | VaultPay's choice: 8 hours absolute, 30 minutes idle | Yes: delete the server-side session | `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Lax` |

The lifecycle of an access and refresh token pair at VaultPay:

```mermaid
stateDiagram-v2
  [*] --> Issued: token endpoint returns access and refresh tokens
  Issued --> InUse: API calls with the access token
  InUse --> Refreshing: access token near exp
  Refreshing --> InUse: new access token and new refresh token, old refresh token invalid
  Refreshing --> FamilyRevoked: an old refresh token is reused
  InUse --> Revoked: user disabled, password reset or sessions revoked
  InUse --> Expired: refresh token idle too long
  FamilyRevoked --> [*]
  Revoked --> [*]
  Expired --> [*]
```

> **Attacker's view:** A stolen *access* token is a short-lived problem. A stolen *refresh* token is a long-lived one. That's why the BFF exists: the refresh token never reaches the browser, so XSS can't take it home.

## JWT validation checklist

Every service that accepts a JWT runs every line of this, in this order. Use a library that does it for you, then check its configuration against the list.

1. **Reject what isn't a well-formed JWS.** Three base64url parts. Reject `alg: none` and anything unsigned.
2. **Allow-list the algorithm.** Entra signs with RS256. Never let the token's header choose the algorithm family: that's how HS256 and RS256 key confusion happens.
3. **Get keys from the issuer's metadata, never from the token.** Fetch `jwks_uri` from `/.well-known/openid-configuration`; match `kid`; cache the keys and refresh once on an unknown `kid`. Ignore `jku`, `x5u` and embedded `jwk` headers.
4. **Verify the signature.**
5. **Check `iss` exactly.** For a single-tenant app it's one value. For multi-tenant, validate the issuer *pattern* and then check `tid` against your allow-list of customer tenants.
6. **Check `aud`.** It must be *your* API's client ID or application ID URI. A valid token for another API is an invalid token for yours.
7. **Check `exp` and `nbf`,** with a small clock skew (five minutes at most).
8. **Check it's an access token, not an ID token.** ID tokens have your *client* as their audience; they must never authorise an API call. RFC 9068 tokens carry `typ: at+jwt`; Entra has its own claims for this, so check the docs.
9. **Separate delegated from app-only tokens.** Delegated tokens carry `scp` (scopes); app-only tokens carry `roles` and no user. Endpoints usually accept one kind, not both.
10. **Check scopes or app roles** for the operation.
11. **Optionally pin the calling client** (`azp` or `appid`) when only known clients may call.
12. **Then authorise the object.** Does invoice 10442 belong to this caller's merchant? No library does this for you.
13. **Never log the token,** and never put it in a URL.

```mermaid
flowchart TD
  t["Bearer token arrives"]
  a{"Signed with an<br/>allowed algorithm?"}
  k{"kid in the cached<br/>issuer keys?"}
  s{"Signature valid?"}
  c{"iss, aud, exp, nbf<br/>all match?"}
  ty{"Access token with the<br/>right scope or role?"}
  o{"Does this caller own<br/>or share the object?"}
  ok["200 OK"]
  r401["401 Unauthorized"]
  r403["403 Forbidden or 404"]
  t --> a
  a -->|"no"| r401
  a -->|"yes"| k
  k -->|"no, after one refresh"| r401
  k -->|"yes"| s
  s -->|"no"| r401
  s -->|"yes"| c
  c -->|"no"| r401
  c -->|"yes"| ty
  ty -->|"no"| r403
  ty -->|"yes"| o
  o -->|"no"| r403
  o -->|"yes"| ok
```

The .NET shape VaultPay's services share (`Microsoft.Identity.Web` 4.x does steps 1 to 8 when it's configured correctly; you own 9 to 13):

```csharp
// Program.cs (shape only — check the docs for your version)
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("Invoices.Read", p => p.RequireScope("invoices.read"));
    options.AddPolicy("Reconciliation", p => p.RequireRole("Ledger.Reconcile"));
});

// Step 12 lives in the query, not in middleware:
app.MapGet("/api/v1/invoices/{id}", async (string id, ClaimsPrincipal user, InvoiceDb db) =>
{
    var merchantId = user.FindFirstValue("merchant_id");   // custom claim, issued by External ID
    var invoice = await db.Invoices
        .SingleOrDefaultAsync(i => i.Id == id && i.MerchantId == merchantId);
    return invoice is null ? Results.NotFound() : Results.Ok(invoice);
}).RequireAuthorization("Invoices.Read");
```

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "<workforce-or-external-tenant-id>",
    "ClientId": "<invoices-api-client-id>",
    "Audience": "api://invoices-api"
  }
}
```

> **Watch out!** Returning `404` rather than `403` for an object the caller doesn't own is deliberate: it doesn't confirm that invoice 10442 exists. Do it consistently, or the difference becomes an oracle.

## Entra ID vs External ID quick table

| Question | Workforce tenant (Microsoft Entra ID) | External tenant (Microsoft Entra External ID) | Azure AD B2C |
|---|---|---|---|
| **Who signs in** | Employees, plus partners as B2B guests | Customers and business customers: VaultPay's merchants | Customers, on existing B2C tenants |
| **Status** | Current | Current; the CIAM successor to B2C | End of sale for new customers on 1 May 2025; supported until at least May 2030, with no new features |
| **Typical apps** | Admin tools, internal APIs, Microsoft 365 | Merchant web app, mobile apps, the public API | Existing consumer apps not yet migrated |
| **Branding** | Company sign-in page | Fully branded sign-up and sign-in for your product | Fully customisable through custom policies |
| **Self-service sign-up** | Not the default | Yes, through user flows | Yes, through user flows or custom policies |
| **Social and other identity providers** | B2B federation | Social and enterprise providers; check the docs for the current list | Many, through custom policies |
| **Conditional Access** | Full feature set, with the right licence | Supported; check the docs for which conditions apply | Limited |
| **Pricing model** | Per-user licences | Monthly active users; check current pricing | Monthly active users |
| **VaultPay uses it for** | 400 staff, React admin tools, auditors as time-boxed guests with access reviews | 95,000 merchant staff, Angular app, mobile apps | Nothing: VaultPay never adopted it |

Two related retirements worth knowing for interviews: **Entra Permissions Management** (the CIEM product) was retired on 1 November 2025, and its capability moves to Defender for Cloud. And B2C's ID Protection tier may be discontinued earlier than B2C itself, but that's not confirmed on an official page, so check the docs.

> 🔗 **Deep dive:** Federating with partner and customer identity providers as a pattern is in [Design Patterns Ch 12 · Pattern: Federated Identity](#dp-ops-security/h-pattern-federated-identity). [Chapter 3](#sec-entra-authz) covers tenant design, multi-tenant validation and VaultPay's split.

## RBAC, ABAC or ReBAC: the chooser

| Model | The question it answers | VaultPay example | Where it lives on Azure | Breaks down when |
|---|---|---|---|---|
| **RBAC** (role-based) | "What kind of user are you?" | `Finance.Approver` may approve invoices | App roles in the `roles` claim; Azure RBAC for resources; Entra roles for the directory | Roles multiply per merchant, region and amount: role explosion |
| **ABAC** (attribute-based) | "Do your attributes, the resource's attributes and the context satisfy a rule?" | Approve if `user.region == invoice.region` and `amount < user.approvalLimit` | Rules in code or a policy engine; Azure ABAC role-assignment conditions for some storage data actions; Conditional Access for sign-in context | Rules become unreadable, or the attributes aren't trustworthy |
| **ReBAC** (relationship-based) | "How are you related to this object?" | A merchant's accountant may view invoices the merchant has shared with them | A relationship store in your app, or a Zanzibar-style engine such as OpenFGA or SpiceDB | You don't actually have sharing or hierarchy, and you've built a graph you don't need |

```mermaid
flowchart TD
  q1{"Does access depend on<br/>which specific object?"}
  q2{"Is it decided by ownership,<br/>sharing or hierarchy?"}
  q3{"Is it decided by attributes<br/>like region, amount or time?"}
  q4{"Fewer than about 20<br/>stable roles?"}
  rbac["RBAC<br/>app roles"]
  rebac["ReBAC<br/>relationship checks in the data layer"]
  abac["ABAC<br/>policy rules on attributes"]
  mix["RBAC for the coarse gate,<br/>plus ABAC or ReBAC per object"]
  q1 -->|"no"| q4
  q4 -->|"yes"| rbac
  q4 -->|"no, roles keep multiplying"| abac
  q1 -->|"yes"| q2
  q2 -->|"yes"| rebac
  q2 -->|"no"| q3
  q3 -->|"yes"| abac
  q3 -->|"both"| mix
```

VaultPay's answer is the bottom-right box. App roles decide *which endpoints* you may call. A merchant-ownership check (ReBAC-shaped, kept in the query) decides *which rows*. Approval limits are ABAC rules in the payouts service. Details in [Chapter 3](#sec-entra-authz).

A filled-in VaultPay role matrix, the shape to copy:

| App role | Invoices: read | Invoices: approve | Payouts: create | Payouts: instant | Refunds | Scope rule |
|---|---|---|---|---|---|---|
| `Merchant.Viewer` | Yes | No | No | No | No | Own merchant only |
| `Merchant.Finance` | Yes | Up to their limit | Yes | No | No | Own merchant; limit attribute |
| `Merchant.Owner` | Yes | Yes | Yes | Yes | Request only | Own merchant |
| `Staff.Support` | Yes, with a ticket ID | No | No | No | No | Any merchant, logged and time-boxed |
| `Staff.Risk` | Yes | No | Block only | Block only | Approve | Any merchant, through PIM |

## Managed identity: system-assigned or user-assigned

| Question | System-assigned | User-assigned |
|---|---|---|
| **Lifecycle** | Created and deleted with the resource | Independent Azure resource; outlives what uses it |
| **Sharing** | One resource only | Can be attached to many resources |
| **Role assignments before deployment** | No: the identity doesn't exist until the resource does | Yes: grant roles first, deploy second, no first-start race |
| **Federated identity credentials** | Not supported | Supported: trust GitHub, Kubernetes or another tenant |
| **Blast radius** | Smallest: one resource | Larger if shared widely |
| **Clean-up** | Automatic | Yours, or orphaned identities with live roles pile up |
| **Good for** | A single resource with its own permissions | IaC-driven estates, scale-out, blue-green, workload identity |

```mermaid
flowchart TD
  a{"Must it trust an external<br/>token, such as GitHub or Kubernetes?"}
  b{"Must roles exist before<br/>the resource is created?"}
  c{"Do several instances need<br/>the same identity?"}
  d{"Would sharing it widen<br/>the blast radius too far?"}
  ua["User-assigned<br/>managed identity"]
  sa["System-assigned<br/>managed identity"]
  per["User-assigned,<br/>one per workload"]
  a -->|"yes"| ua
  a -->|"no"| b
  b -->|"yes"| ua
  b -->|"no"| c
  c -->|"no"| sa
  c -->|"yes"| d
  d -->|"no"| ua
  d -->|"yes"| per
```

VaultPay's rule: **one user-assigned managed identity per service**, created in the same Bicep deployment as its role assignments, never shared between services. In production code, use `ManagedIdentityCredential` with the identity's client ID, not `DefaultAzureCredential`, so a misconfigured app fails loudly instead of quietly trying another credential.

```csharp
// Production: explicit, predictable, no fallback chain (shape only — check the Azure.Identity docs)
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]));
var secrets = new SecretClient(new Uri("https://vaultpay-payouts-kv.vault.azure.net/"), credential);
```

New key vaults created with control-plane API version 2026-02-01 or later default to **Azure RBAC** rather than access policies, so `Key Vault Secrets User` on the vault or a single secret is now the normal grant. Existing vaults are unchanged. Details in [Chapter 4](#sec-managed-identity).

## Zero Trust principles mapped to Azure controls

Microsoft's Zero Trust model has three principles. Each one becomes concrete controls you can point an auditor at.

| Principle | What it means at VaultPay | Azure and Entra controls | Evidence an auditor can test |
|---|---|---|---|
| **Verify explicitly** | Every request proves who is calling, from what, and in what context: user, device, workload, location, risk | Conditional Access with MFA and phishing-resistant methods for staff; CAE where supported; token validation in Azure API Management (`validate-jwt`) and in every service; managed identities for workloads | Conditional Access policies and sign-in logs; APIM policy in source control; failed-validation metrics |
| **Use least privilege** | Just enough access, just in time, for just this object | PIM for Entra and Azure roles; scoped Azure RBAC; app roles; Key Vault RBAC on single secrets; access reviews for guests; object-level checks in code | PIM activation logs; access review results; role assignment exports |
| **Assume breach** | Design so a stolen credential or a compromised service reaches as little as possible, and you find out fast | Private Endpoints; Azure Firewall egress rules; NSGs and segmentation; WAF on Azure Front Door; encryption; Defender for Cloud; Microsoft Sentinel; immutable logs | Network diagrams that match policy; Defender for Cloud secure score history; incident runbooks and exercise records |

The six areas Microsoft's guidance applies those principles to, with VaultPay's main control in each:

```mermaid
mindmap
  root((Zero Trust at VaultPay))
    Identities
      Conditional Access
      Phishing-resistant MFA for staff
      PIM for admin roles
    Endpoints
      Managed devices for staff
      Device compliance in sign-in policy
    Applications
      Token validation in every service
      Object-level authorisation
      APIM in front of every API
    Data
      Private endpoints
      Encryption at rest and in transit
      Card data tokenised
    Infrastructure
      Managed identities
      Azure Policy guardrails
      Defender for Cloud
    Network
      WAF at the edge
      Firewall egress allow-list
      No trust by IP alone
```

| Zero Trust rule | Why |
|---|---|
| No service trusts another because of its IP address or subnet | Month 3's flat network: a compromised pod could call the ledger API as if it were trusted |
| Every PaaS data service has public network access disabled and a private endpoint | Month 3's public SQL endpoint was protected by a firewall rule and a password |
| Every egress from a workload goes through an allow-list | It turns SSRF into a blocked request instead of a breach |
| Every human admin role is eligible, not active | Standing access is the prize attackers phish for |
| Every service has its own identity and its own audience | One compromised service shouldn't be able to impersonate twenty |

> 🔗 **Deep dive:** The network side is built in [Azure Infrastructure Ch 3 · NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke), [Ch 3 · Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) and [Ch 5 · WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). [Chapter 5](#sec-zero-trust) puts the layers together.

## STRIDE threat-model template

STRIDE names six kinds of threat. Each one is the opposite of a security property you want.

| Letter | Threat | Violates | Typical question | Typical mitigation |
|---|---|---|---|---|
| **S** | Spoofing | Authentication | Can someone pretend to be a user, a service or a webhook sender? | Strong authentication, token validation, signed webhooks, managed identities |
| **T** | Tampering | Integrity | Can someone change data in transit, at rest or in a request body? | TLS, signatures, server-side recalculation, immutable storage |
| **R** | Repudiation | Non-repudiation | Can someone deny doing something, and can we prove otherwise? | Audit logs with user and client IDs, append-only storage, signed records |
| **I** | Information disclosure | Confidentiality | Can someone read what they shouldn't? | Object-level authorisation, encryption, minimal responses, error hygiene |
| **D** | Denial of service | Availability | Can someone exhaust a resource or a business flow? | Rate limits, quotas, timeouts, WAF, autoscale limits |
| **E** | Elevation of privilege | Authorisation | Can someone do something their role shouldn't allow? | Least privilege, function-level checks, no admin by default, PIM |

Which threats apply to which element of a data flow diagram:

| DFD element | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity (user, partner) | Yes | | Yes | | | |
| Process (service, function) | Yes | Yes | Yes | Yes | Yes | Yes |
| Data store (database, blob, queue) | | Yes | Yes, for logs | Yes | Yes | |
| Data flow (HTTP call, message) | | Yes | | Yes | Yes | |

### Blank template

Copy this into the design doc for every high-risk change. Chapter 6 shows how to run the 60-minute session that fills it in.

**Feature:** ___ **Owner:** ___ **Date:** ___ **Reviewers:** ___

**Scope and assets:** What are we protecting? Money, personal data, card data, availability, reputation.

**Data flow diagram:** Draw it. Mark every trust boundary with a dashed box.

| # | Element | STRIDE | Threat (attacker, action, impact) | Likelihood (1–3) | Impact (1–3) | Mitigation | Owner | Status | Test or evidence |
|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |

**Accepted risks:** what, why, who accepted it, until when.

**Open questions:** what we don't know yet, and who will find out.

### VaultPay example: instant payouts (short version)

Month 4. Instant payouts lets a merchant move settled funds to their bank account in seconds, through a partner bank's API. Here's the data flow diagram the session drew:

```mermaid
flowchart LR
  subgraph internet["Trust boundary: internet"]
    u["Users<br/>merchant owner"]
  end
  subgraph edge["Trust boundary: VaultPay edge"]
    fd["Azure Front Door<br/>WAF"]
    apim["Azure API Management"]
  end
  subgraph core["Trust boundary: VaultPay services"]
    pay["Payouts service"]
    led["Ledger service"]
    sql["Azure SQL<br/>via Private Endpoint"]
    kv["Key Vault<br/>partner signing key"]
  end
  subgraph partner["Trust boundary: partner bank"]
    bank["Partner payouts API"]
  end
  u -->|"POST /payouts/instant"| fd
  fd --> apim
  apim --> pay
  pay --> led
  pay --> sql
  pay -->|"managed identity"| kv
  pay -->|"signed request, mutual TLS"| bank
  bank -.->|"status webhook"| pay
```

| # | Element | STRIDE | Threat | L | I | Mitigation | Owner |
|---|---|---|---|---|---|---|---|
| 1 | Merchant owner | S | A phished merchant password is used to send funds to a new bank account | 3 | 3 | Step-up MFA for instant payouts; new payee held for 24 hours | Aniket |
| 2 | Payouts service | E | A `Merchant.Finance` user calls the instant endpoint reserved for owners | 2 | 3 | App-role check plus approval-limit attribute; tests for every role | Revati |
| 3 | `POST /payouts/instant` | I | BOLA: payout to merchant 311's account using merchant 587's balance ID | 2 | 3 | Balance and payee looked up by caller's merchant ID, never from the body | Revati |
| 4 | `POST /payouts/instant` | T | The amount in the request differs from the amount approved | 2 | 3 | Server recalculates from the ledger; request carries an idempotency key | Revati |
| 5 | Status webhook | S | A forged "payout failed" webhook triggers a second payout | 2 | 3 | Verify the partner's signature; reconcile with the ledger before retrying | Keshav |
| 6 | Payouts service | R | A merchant disputes requesting a payout | 2 | 2 | Append-only audit log with user, client, device and IP | Usha |
| 7 | `POST /payouts/instant` | D | Scripted payouts drain balances or hit partner limits | 2 | 2 | Per-merchant rate limit and daily cap in APIM and in code | Revati |
| 8 | Key Vault | I | The partner signing key is exported by a compromised build | 1 | 3 | Non-exportable key in Key Vault, signing done by the vault; managed identity only | Aniket |

> **Auditor's view:** The SOC 2 auditor doesn't grade the threat model's prose. They pick a row, ask for the evidence in the last column (the test, the policy, the log query) and check it ran during the observation window. A threat model without a "test or evidence" column is a brainstorm.

## The OWASP lists, one line each

Three lists, three different questions. **Top 10:2025** asks what goes wrong in web applications. **API Security Top 10 2023** asks what goes wrong when the client is a program that ignores your UI. **Top 10 for LLM Applications 2025** asks what goes wrong when part of your app takes instructions from text.

### OWASP Top 10:2025 (web applications)

The release candidate was presented in November 2025; check owasp.org for the final release date. Two categories are new: A03 and A10.

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| A01 | Broken Access Control | Users act outside their permissions; now includes SSRF | Deny by default; check every object and function server-side; egress allow-lists | [Ch 7](#sec-owasp-web-api) |
| A02 | Security Misconfiguration | Defaults, verbose errors, open storage, missing headers | Hardened baselines as code; Azure Policy; headers checklist | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| A03 | Software Supply Chain Failures | Compromised or vulnerable dependencies, builds and pipelines | SBOM, pinning, signing, provenance, dependency review | [Ch 9](#sec-devsecops) |
| A04 | Cryptographic Failures | Weak or missing encryption, weak hashing, bad key handling | TLS everywhere; Argon2id for passwords; keys in Key Vault | [Ch 4](#sec-managed-identity), [Ch 7](#sec-owasp-web-api) |
| A05 | Injection | SQL, command, LDAP and XSS: data treated as code | Parameterised queries; output encoding; CSP | [Ch 7](#sec-owasp-web-api) |
| A06 | Insecure Design | The flaw is in the design, so no implementation fixes it | Threat modelling before build; abuse cases | [Ch 6](#sec-threat-modeling) |
| A07 | Authentication Failures | Weak sign-in, session and credential handling | Use the identity provider; MFA; short sessions; no ROPC | [Ch 1](#sec-tokens), [Ch 2](#sec-oauth-flows) |
| A08 | Software or Data Integrity Failures | Trusting unsigned updates, data or serialised objects | Signatures; safe deserialisation; protected pipelines | [Ch 9](#sec-devsecops) |
| A09 | Security Logging and Alerting Failures | Attacks happen and nobody notices or can reconstruct them | Log security events centrally; alert on them; test the alerts | [Ch 9](#sec-devsecops) |
| A10 | Mishandling of Exceptional Conditions | Errors fail open, leak detail or leave state half-changed | Fail closed; generic errors outward; transactional state changes | [Ch 7](#sec-owasp-web-api) |

### OWASP API Security Top 10 2023

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| API1 | Broken Object Level Authorization (BOLA) | Change the ID, get someone else's object: VaultPay's week-1 invoice leak | Scope every query by the caller's tenant or ownership; non-guessable IDs as a second layer | [Ch 7](#sec-owasp-web-api) |
| API2 | Broken Authentication | Weak tokens, missing validation, credential stuffing | The JWT checklist; rate-limit sign-in; MFA | [Ch 1](#sec-tokens) |
| API3 | Broken Object Property Level Authorization | Reading or writing fields you shouldn't: mass assignment and over-exposure | Explicit request and response DTOs; allow-list writable fields | [Ch 7](#sec-owasp-web-api) |
| API4 | Unrestricted Resource Consumption | No limits on requests, sizes or costly operations | Rate limits, quotas, size limits, timeouts | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| API5 | Broken Function Level Authorization (BFLA) | A normal user calls an admin function | Role checks on every function; separate admin APIs | [Ch 3](#sec-entra-authz), [Ch 7](#sec-owasp-web-api) |
| API6 | Unrestricted Access to Sensitive Business Flows | Automating a flow at a scale that hurts the business | Per-account caps, step-up checks, bot detection on the flow | [Ch 6](#sec-threat-modeling), [Ch 7](#sec-owasp-web-api) |
| API7 | Server-Side Request Forgery (SSRF) | The server fetches an attacker's URL: the receipt fetcher reaching IMDS | URL allow-lists; block link-local and private ranges; egress firewall | [Ch 7](#sec-owasp-web-api) |
| API8 | Security Misconfiguration | CORS wildcards, verbose errors, missing TLS settings | Hardened defaults as code; explicit CORS origins | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| API9 | Improper Inventory Management | Forgotten versions and shadow APIs nobody patches | API inventory in APIM; retire old versions on a schedule | [Ch 5](#sec-zero-trust), [Ch 9](#sec-devsecops) |
| API10 | Unsafe Consumption of APIs | Trusting third-party API responses more than user input | Validate and bound partner responses; TLS; timeouts | [Ch 7](#sec-owasp-web-api) |

### OWASP Top 10 for LLM Applications 2025

The OWASP GenAI project has also published newer LLM and agentic lists; check genai.owasp.org for their status before quoting them.

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| LLM01 | Prompt Injection | Instructions arrive in user input or in data, such as text hidden in a receipt image | Treat all content as data; isolate tools; Prompt Shields; human approval for actions | [Ch 8](#sec-owasp-llm) |
| LLM02 | Sensitive Information Disclosure | The model reveals personal data, secrets or other tenants' data | Retrieve only what the caller may see; redact; never put secrets in prompts | [Ch 8](#sec-owasp-llm) |
| LLM03 | Supply Chain | Compromised models, datasets, plugins or MCP servers | Inventory and pin models and tools; provenance; review | [Ch 8](#sec-owasp-llm), [Ch 9](#sec-devsecops) |
| LLM04 | Data and Model Poisoning | Training or retrieval data is manipulated | Control data sources; validate ingestion; evaluate | [Ch 8](#sec-owasp-llm) |
| LLM05 | Improper Output Handling | Model output is used as code, HTML, SQL or a URL without checks | Encode, validate and sandbox output like any untrusted input | [Ch 8](#sec-owasp-llm) |
| LLM06 | Excessive Agency | The assistant has tools and permissions beyond its task: VaultPay's refunding assistant | Minimal tools; scoped identity per tool; human approval for money movement | [Ch 8](#sec-owasp-llm) |
| LLM07 | System Prompt Leakage | Secrets or rules in the system prompt are extracted | Assume the prompt is public; enforce rules in code | [Ch 8](#sec-owasp-llm) |
| LLM08 | Vector and Embedding Weaknesses | Retrieval leaks across tenants or is poisoned | Tenant filters enforced in the query, not in the prompt | [Ch 8](#sec-owasp-llm) |
| LLM09 | Misinformation | Confident, wrong answers that users act on | Grounding, citations, evidence checks, clear limits | [Ch 8](#sec-owasp-llm) |
| LLM10 | Unbounded Consumption | Unlimited tokens, calls or cost | Quotas and token limits at the gateway; per-user budgets | [Ch 8](#sec-owasp-llm) |

> 🔗 **Deep dive:** The guards themselves, built for an Azure AI app, are in [Azure AI Playbook Ch 6 · Guard 4: Prompt Shields, the injection bouncer](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer) and [Agentic SDLC Ch 11 · Excessive agency](#agentic-security/h-excessive-agency).

The month-5 pen-test findings, plotted the way Mukund presented them to the board:

```mermaid
quadrantChart
  title Month 5 pen-test findings, illustrative
  x-axis Hard to exploit --> Easy to exploit
  y-axis Low impact --> High impact
  quadrant-1 Fix this sprint
  quadrant-2 Fix this quarter
  quadrant-3 Track
  quadrant-4 Fix cheaply now
  BOLA on invoices: [0.9, 0.9]
  SSRF to IMDS in receipt fetcher: [0.6, 0.92]
  Stored XSS in merchant notes: [0.7, 0.7]
  CSRF on payee change: [0.55, 0.75]
  CORS wildcard: [0.75, 0.45]
  MD5 hashes in legacy table: [0.25, 0.68]
  Verbose error pages: [0.8, 0.2]
```

## Password storage settings

The best password storage is **not storing passwords**: VaultPay's merchants and staff sign in through Entra and External ID. But the month-5 pen test found MD5 hashes in a legacy table for a reporting portal, so here's the rule set.

| Algorithm | Minimum settings (OWASP Password Storage Cheat Sheet) | Use it when |
|---|---|---|
| **Argon2id** | m = 19 MiB, t = 2, p = 1. Equivalent trade-offs: m = 46 MiB with t = 1; 12 MiB with t = 3; 9 MiB with t = 4; 7 MiB with t = 5 (all p = 1) | The default for new systems |
| **scrypt** | N = 2^17, r = 8, p = 1 | Argon2id isn't available |
| **bcrypt** | Cost of at least 10; inputs over 72 bytes are truncated | Legacy systems already on bcrypt |
| **PBKDF2-HMAC-SHA256** | 600,000 iterations | FIPS-140 validation is required |
| **PBKDF2-HMAC-SHA512** | 220,000 iterations | FIPS, with SHA-512 |
| **PBKDF2-HMAC-SHA1** | 1,400,000 iterations | Legacy only |
| **MD5, SHA-1, SHA-256 unsalted or single-round** | Never | Never: they're fast, which is the problem |

Migrating VaultPay's MD5 table without a mass reset:

1. Wrap every existing hash now: store `Argon2id(MD5(password))` with a per-user salt and mark the row as "wrapped". The weak hashes are gone today.
2. On each successful sign-in, compute plain `Argon2id(password)` and replace the wrapped hash.
3. After a deadline, force a reset for accounts that never signed in, and delete the column.

**NIST SP 800-63B-4 password rules** (final in 2025; check the NIST site for the exact date):

| Rule | NIST SP 800-63B-4 |
|---|---|
| Minimum length, password used alone | **15** characters |
| Minimum length, password as part of MFA | **8** characters |
| Maximum length | Allow at least 64 characters |
| Composition rules (one upper, one digit, one symbol) | **Shall not** be imposed |
| Periodic forced rotation | **Shall not** be required; force a change only on evidence of compromise |
| Blocklist | Check new passwords against known-breached, common and context-specific values |
| Characters | Accept ASCII printable characters including spaces, and Unicode |
| Failed attempts | Limit them (rate limiting or lockout) |

> **Auditor's view:** An auditor will compare your password policy with your own written standard, and increasingly with NIST. A policy that forces 90-day rotation and three character classes is now the finding, not the control.

## Security headers checklist

Set these at the edge or in shared middleware so no service can forget them. Test with a scanner in CI.

| Header | VaultPay value | Why |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` (add `preload` once every subdomain is HTTPS) | Forces HTTPS; stops TLS stripping |
| `Content-Security-Policy` | `default-src 'self'; script-src 'nonce-RANDOM' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` plus a reporting endpoint | Limits what injected markup can load or run; blocks framing |
| `X-Content-Type-Options` | `nosniff` | Stops the browser guessing content types |
| `Referrer-Policy` | `strict-origin-when-cross-origin` or `no-referrer` | Keeps paths and IDs out of other sites' logs |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()`, except pages that need them | Turns off powerful features by default |
| `X-Frame-Options` | `DENY` | Legacy clickjacking defence; `frame-ancestors` supersedes it |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolates your window from cross-origin pop-ups |
| `Cross-Origin-Resource-Policy` | `same-origin` on API responses | Stops other sites embedding your responses |
| `Cache-Control` | `no-store` on authenticated responses | Keeps invoices out of shared caches and the back button |
| `Set-Cookie` (session) | `__Host-session=...; Path=/; Secure; HttpOnly; SameSite=Lax` | No JavaScript access, HTTPS only, bound to the host, limited cross-site sending |
| `Access-Control-Allow-Origin` | An explicit list of VaultPay origins; never `*` on credentialed endpoints | The month-5 CORS wildcard finding |
| `X-XSS-Protection` | `0`, or leave it out | The legacy filter is gone from modern browsers and could be abused; CSP replaces it |
| `Server`, `X-Powered-By` | Removed | Free reconnaissance for attackers |

> 🔗 **Frontend implementation:** Rolling out CSP without breaking the app is in [React Ch 15 · CSP: the bouncer at the door](#react-security/h-csp-the-bouncer-at-the-door) and [Angular Ch 9 · Content Security Policy and Trusted Types](#ng-http/h-content-security-policy-and-trusted-types). Start in `Content-Security-Policy-Report-Only` mode and read the reports for a week.

## Rules of thumb

**Tokens and flows**

1. Authentication proves who; authorisation decides what, to which object. Most breaches are authorisation bugs behind perfect authentication.
2. ID tokens are for the client. Access tokens are for the API. Never swap them.
3. Decoding a JWT isn't validating it. jwt.io shows you claims; only a signature check makes them true.
4. The audience check is the one most often missing, and the one that stops a token for one API working on another.
5. Every new client gets auth code with PKCE (S256). The only exceptions are no-user workloads and devices without a browser.
6. Implicit grant: SHOULD NOT. Password grant: MUST NOT. Both per RFC 9700. Write it in your standards.
7. Browser apps: BFF first, token-mediating backend second, browser-only last (RFC 10017).
8. Moving tokens into cookies trades XSS token theft for CSRF. Add `SameSite` and an anti-CSRF header, and keep both.
9. Forwarding a user's token to another service is a confused deputy waiting to happen. Use on-behalf-of or client credentials with the right audience.
10. Short access tokens, rotated refresh tokens, server-side sessions you can delete. Revocation is a design property, not a feature you add later.
11. Exact redirect URI matching. One URI per environment. No wildcards.

**Identity and authorisation**

12. Separate tenants for staff and customers. Merchants never belong in the workforce directory.
13. A multi-tenant app that doesn't check `tid` against an allow-list trusts every Entra tenant in the world.
14. App roles decide which endpoints. Data decides which rows. You need both.
15. When roles start multiplying by customer, region or amount, you've outgrown RBAC. Add attributes or relationships, not more roles.
16. Return 404 for objects the caller can't see, consistently.
17. Every guest account has an owner, a reason and an expiry date.
18. Admin roles are eligible through PIM, not standing. Break-glass accounts are the only exception, and they're monitored.

**Secrets and workloads**

19. If a human can read a credential, assume it will leak. Prefer managed identities and federation to anything with a value.
20. Use `ManagedIdentityCredential` in production; keep `DefaultAzureCredential` for local development.
21. One user-assigned managed identity per service. Never share one across services to save effort.
22. Secrets that must exist live in Key Vault, with an owner, an expiry and a rotation plan.
23. Deleting a secret from Git doesn't remove it. Rotate first, then clean history.
24. Push protection beats scanning: block the secret before it leaves the laptop.

**Network and Zero Trust**

25. No trust by IP address. "Internal" is a location, not an identity.
26. Every PaaS data service: public access off, private endpoint on.
27. Egress allow-lists turn SSRF from a breach into a log line.
28. A WAF stops known patterns. It can't see BOLA, because a BOLA request looks exactly like a legitimate one.
29. Use mutual TLS where a partner or regulator requires it, or where there's no identity provider. Inside Azure, managed identity and token validation usually do the job with less to run.

**Threats, OWASP and response**

30. Threat-model anything that moves money, changes identity or crosses a trust boundary, before it's built.
31. Every threat model row needs an owner and a test. Otherwise it's a wish list.
32. Treat everything an LLM reads as data, never as instructions, and give it no tool you wouldn't give the least trusted user who can reach it.
33. Money movement by an AI assistant needs a human approval. Always.
34. Hash passwords with Argon2id (m = 19 MiB, t = 2, p = 1 minimum), or better, don't store them at all.
35. Log security events, alert on them and test the alerts. A log nobody reads is an A09 finding.
36. The first hour of an incident needs a named commander, not more engineers.
37. Every control should produce evidence on its own. If it needs a spreadsheet before the audit, it isn't a control yet.

## Sources

- IETF, RFC 9700 / BCP 240, "Best Current Practice for OAuth 2.0 Security", January 2025 (rfc-editor.org/rfc/rfc9700).
- IETF, RFC 10017 / BCP 212, "OAuth 2.0 for Browser-Based Applications", August 2026 (rfc-editor.org/info/rfc10017).
- IETF, draft-ietf-oauth-v2-1, "The OAuth 2.1 Authorization Framework", Internet-Draft (datatracker.ietf.org/doc/draft-ietf-oauth-v2-1).
- IETF, RFC 6749 (OAuth 2.0), RFC 6750 (Bearer tokens), RFC 7636 (PKCE), RFC 8252 (native apps), RFC 8628 (device authorisation grant), RFC 8693 (token exchange), RFC 7519 (JWT), RFC 8725 (JWT best current practices), RFC 9068 (JWT access token profile), RFC 9126 (PAR) and RFC 9449 (DPoP) (datatracker.ietf.org).
- OpenID Foundation, "OpenID Connect Core 1.0" and FAPI 2.0 (openid.net).
- Microsoft Learn: Microsoft identity platform token reference, access token and refresh token lifetimes, on-behalf-of flow, Microsoft.Identity.Web (learn.microsoft.com/entra/identity-platform).
- Microsoft Learn: Continuous Access Evaluation (learn.microsoft.com/entra/identity/conditional-access/concept-continuous-access-evaluation).
- Microsoft Learn: Entra External ID and the Azure AD B2C FAQ (learn.microsoft.com/entra/external-id, learn.microsoft.com/azure/active-directory-b2c/faq).
- Microsoft Learn: managed identities, workload identity federation and the Azure Instance Metadata Service (learn.microsoft.com/entra/identity/managed-identities-azure-resources, learn.microsoft.com/entra/workload-id, learn.microsoft.com/azure/virtual-machines/instance-metadata-service).
- Microsoft Learn: Key Vault access control default (learn.microsoft.com/azure/key-vault/general/access-control-default).
- Microsoft Learn: Azure API Management `validate-jwt` policy and Azure Web Application Firewall rule set support (learn.microsoft.com/azure/api-management, learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy).
- Microsoft Zero Trust guidance centre (learn.microsoft.com/security/zero-trust).
- OWASP Top 10:2025 (top10.owasp.org/2025), OWASP API Security Top 10 2023 (api-security.owasp.org), OWASP Top 10 for LLM Applications 2025 (genai.owasp.org/llm-top-10).
- OWASP Cheat Sheet Series: Password Storage, HTTP Headers, Content Security Policy, CSRF Prevention and SSRF Prevention (cheatsheetseries.owasp.org).
- NIST SP 800-63B-4 (pages.nist.gov/800-63-4/sp800-63b.html).
- PCI Security Standards Council, PCI DSS v4.0.1 (pcisecuritystandards.org).
- MITRE ATT&CK (attack.mitre.org).
- Microsoft Threat Modeling Tool (learn.microsoft.com/azure/security/develop/threat-modeling-tool).
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014).
