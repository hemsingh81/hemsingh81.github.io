---
title: Security and identity cheat sheet and OAuth flow decision matrix
track: Security and Identity
date: 2026-12-02
summary: One page to keep open in design reviews and interviews, with the OAuth flow decision matrix, token lifetimes, the JWT validation checklist, authorisation and identity choosers, Zero Trust mapped to Azure, a STRIDE template, the three OWASP lists, password storage settings, security headers and rules of thumb.
---

It's ten minutes before the design review, or before your interview. Somebody will ask which flow the new app needs, and you don't have time for a chapter. You need one row. Find it here, say it in one sentence, and follow its link when somebody asks "why?".

## Learning objectives

After reading this page, you'll be able to:

- Choose the right OAuth flow for a type of app
- Check a JWT against the validation checklist
- Choose an authorisation model and a kind of managed identity
- Match Zero Trust principles to Azure controls
- Look up STRIDE, the OWASP lists, password settings and security headers

## In short

VaultPay's engineers keep this page open all the time. It does not teach. The chapters do the teaching. This page **helps you decide**: which OAuth flow, which token lifetime, which identity type, which authorisation model, which header. Every row links to the chapter that explains why.

Three things on this page settle most arguments:

1. **The flow table.** Find your type of client (app). Ask if a user is present, and if the client can keep a secret. Then the right flow is clear. Implicit and password grants are no longer options: RFC 9700 says implicit SHOULD NOT and the password grant MUST NOT be used.
2. **The JWT validation checklist.** JWT means JSON Web Token. Most token bugs happen because one line of this list is missing.
3. **The rules of thumb.** More than thirty short sentences. VaultPay's design reviews now repeat them to each other.

Standards change:

- RFC 9700 (OAuth 2.0 Security Best Current Practice) was published in January 2025.
- The browser-based apps guidance became RFC 10017 (BCP 212) in August 2026.
- OAuth 2.1 is still an Internet-Draft (not final).

Entra limits and defaults change too. So treat the values here as a starting point, and check the current docs before you build.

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
| "We release in three weeks. What could go wrong?" | [STRIDE threat-model template](#sec-cheatsheet/h-stride-threat-model-template) |
| "What's on the OWASP lists, and what's the fix?" | [The OWASP lists](#sec-cheatsheet/h-the-owasp-lists-one-line-each) |
| "How do we store passwords?" | [Password storage settings](#sec-cheatsheet/h-password-storage-settings) |
| "Which headers should every response carry?" | [Security headers checklist](#sec-cheatsheet/h-security-headers-checklist) |

## The OAuth flow decision matrix

Three questions choose the flow:

1. **What type of client is it?** A web app that runs on a server, a browser app, a native (installed) app, a device with no keyboard, or a service.
2. **Is a user present?** If yes, the user signs in and the token carries their identity. If no, the client acts as itself.
3. **Can the client keep a secret?** A server can (a *confidential* client). Code sent to a browser or a phone cannot (a *public* client). On Azure, the best "secret" is no secret at all: a managed identity or a federated credential.

### The matrix

Start with the first two columns. For example, the nightly payout job runs on Azure, and no user is there. So it's the row "Daemon or job", and the answer is a managed identity.

| Client type | User present? | Confidential? | Use this flow | Entra and Azure way | Never |
|---|---|---|---|---|---|
| **Server-rendered web app** (ASP.NET Core MVC, Razor) | Yes | Yes | Authorisation code with PKCE, as a confidential client, plus OIDC for sign-in | `Microsoft.Identity.Web` 4.x; authenticate the client with a certificate or federated credential, not a secret | Implicit; tokens in the front channel |
| **SPA with a backend you control** (VaultPay's Angular app) | Yes | The BFF is | **BFF**: the backend runs auth code with PKCE and keeps tokens; the browser gets an `HttpOnly` session cookie | Confidential app registration for the BFF; web redirect URI on the BFF | Tokens in `localStorage`; implicit |
| **SPA with no backend** (static site calling third-party APIs) | Yes | No | Authorisation code with PKCE in the browser, tokens in memory, refresh-token rotation | MSAL.js with the SPA redirect URI type; SPA refresh tokens are short-lived in Entra | Implicit; long-lived tokens in storage |
| **Native mobile or desktop app** (Pooja's iOS and Android apps) | Yes | No | Authorisation code with PKCE through the **system browser** (RFC 8252) | MSAL for iOS and Android, with the broker app where available | ROPC; embedded web views that see the password |
| **Device with no browser or keyboard** (TV, CLI, kiosk) | Yes, on a second device | No | Device authorisation grant (RFC 8628) | Entra device code flow. Where you do not need it, block or limit it with Conditional Access | Typing a password into the device |
| **Daemon or job running on Azure** | No | Yes | Client credentials, with a **managed identity** | `ManagedIdentityCredential` in production | Client secrets in config |
| **Workload outside Azure** (GitHub Actions, another cloud, a Kubernetes cluster) | No | It holds an IdP token | Client credentials with a federated assertion: **workload identity federation** | Federated identity credential on an app registration or user-assigned managed identity | Secrets stored in the pipeline |
| **API calling another API for the user** | Yes, upstream | Yes | **On-behalf-of** (Entra), or token exchange (RFC 8693) elsewhere | `Microsoft.Identity.Web` downstream API support | Forwarding the user's token unchanged |
| **API calling another API as itself** | No | Yes | Client credentials with a managed identity; app roles on the target | App roles in the `roles` claim | Reusing a user's token for background work |
| **Old app that only knows passwords** | Yes | Either | Move to authorisation code with PKCE. There is no safe temporary flow. | Plan the move. Block old authentication methods with Conditional Access | ROPC (RFC 9700: MUST NOT) |
| **API that needs very strong security** (open banking, partner payouts) | Either | Yes | Auth code or client credentials with `private_key_jwt` or mutual TLS, PAR and sender-constrained tokens (tied to a key). See FAPI 2.0 | Certificates or federated credentials. Check current Entra support for DPoP and PAR | Shared secrets. Plain bearer tokens (anyone holding one can use it) between organisations |

> **Aha!** Notice that "is it internal?" is not a column. Internal apps use the same flows. "It is only on the VPN" was the reason given for VaultPay's ROPC admin tool. The same reason is behind most token theft.

### Flows and practices to retire, per RFC 9700

Look for these in your own systems. For example, an app with its own password screen is probably in the second row.

| Flow or practice | Status | Why | Replace with |
|---|---|---|---|
| **Implicit grant** (`response_type=token`) | RFC 9700: **SHOULD NOT** be used | Tokens travel in the URL fragment (the part after `#`). They leak through history, logs and referrers. You cannot sender-constrain them | Auth code with PKCE. In Entra, turn off the implicit-grant token settings on the app registration |
| **Resource Owner Password Credentials (ROPC)** | RFC 9700: **MUST NOT** be used | The app sees the password. MFA, passkeys and Conditional Access cannot work properly. It teaches users to type passwords into apps | Auth code with PKCE in the system browser |
| **Auth code without PKCE** | RFC 9700 recommends PKCE for all clients | Someone else can use a stolen or injected code | Add PKCE with `S256` everywhere, also for confidential clients |
| **PKCE with `plain`** | Avoid | The challenge equals the verifier, so reading it is enough to attack | `code_challenge_method=S256` |
| **Pattern or wildcard redirect URIs** | RFC 9700 requires exact matching | An open redirect (a link that sends users anywhere) becomes code and token theft | Register exact URIs, one for each environment |
| **Access tokens in query strings** | RFC 6750 and RFC 9700 advise against it | URLs are written to logs everywhere | `Authorization: Bearer` header |
| **Tokens in browser storage** | RFC 10017 ranks the browser-only client last | Any XSS (injected script) can read them | BFF, or tokens in memory with strict CSP |
| **Long-life client secrets** | No RFC has deprecated them, but they are the main cause of VaultPay's leaks | People copy them, commit them and forget them | Managed identity, federation, certificates or `private_key_jwt` |

OAuth 2.1, still a draft, puts most of these rules into the main standard: no implicit, no password grant, PKCE for everyone, exact redirect URIs. Design this way now, and you will not need to change later.

### Browser apps: the RFC 10017 ranking

RFC 10017 (BCP 212, August 2026) ranks three designs for browser-based apps. For example, VaultPay's merchant app moves money, so it takes the first one. The most secure is first:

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
| **BFF** (Backend for Frontend) | On the server | Make requests through the BFF while the page is open, but not steal tokens | You own a backend on the same site. VaultPay's default. |
| **Token-mediating backend** | On the server | Steal the current access token | You cannot send every call through your backend, for example when APIs are on other domains |
| **Browser-based client** | In the browser, if one is issued at all | Steal tokens and use them somewhere else | There is really no backend, and the data is low-risk |

> 🔗 **Frontend implementation:** The BFF from the browser's side is in [Angular Ch 9 · Where tokens should live, and the BFF](#ng-http/h-where-tokens-should-live-and-the-bff) and [React Ch 15 · The BFF pattern: tokens never reach the browser](#react-security/h-the-bff-pattern-tokens-never-reach-the-browser).

### The decision tree

This is the same table as one tree. Keep it next to the architecture diagram in every design review.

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

Sometimes an API needs to call another API for the same user. Then add **on-behalf-of** at that step. If you reach "the client needs the user's password", go back to the top. That path does not exist any more.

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
  BFF-->>B: 302 to / with Set-Cookie __Host-vp-session, HttpOnly, Secure, SameSite Strict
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

> **Watch out!** On-behalf-of carries the *user* to the next service. So it is only right when the next service's decision depends on the user. A nightly job that matches records has no user. Use client credentials and app roles for it. Then the audit log says "the reconciliation service did this", which is true.

## Token types and lifetimes

Read the column about revoking first. For example, somebody loses a laptop at noon. You can stop the refresh token at once. But an access token from noon may work until about 13:30, if the API doesn't support CAE.

| Token | Who reads it | Typical lifetime | Can you revoke it? | VaultPay rule |
|---|---|---|---|---|
| **Authorisation code** | The authorisation server only | Minutes, one use only | Not needed: after one use it is dead | Always tied to PKCE |
| **ID token** | The client only | About an hour in Entra | No. It is not a credential for APIs | Never sent to an API. Never used as a session after sign-in |
| **Access token** (Entra) | The API named in `aud` (audience) | Entra gives a default of about 60 to 90 minutes. Check the docs for current values and for lifetime policies you can set | Not directly. It is valid until `exp` (expiry time), unless the API supports CAE | Keep it short. Never log it. Validate it everywhere |
| **Access token** (client and API that support CAE) | The API | Up to 28 hours | Yes, almost at once. Serious events arrive within about 15 minutes. IP-location changes apply immediately | Only for APIs that support CAE. Your own APIs need extra work to join |
| **Refresh token** | The authorisation server only | Entra: up to 90 days without use for most clients. 24 hours for SPA redirect URIs. Check the docs | Yes: revoke the user's sessions, reset the password or disable the account | Kept on the server in the BFF. Replaced on every use where supported |
| **Managed identity token** | The target Azure resource | Longer than user tokens, and the platform caches it. Check the current docs | If you remove the role assignment, the change can take time because of caching | Ask for one per resource. In your own code, never cache it longer than `expires_on` |
| **Federated assertion** (GitHub OIDC token) | Entra, once | Minutes | Not needed | Subject fixed to one repository, branch or environment |
| **BFF session cookie** | The BFF only | VaultPay's choice: 12 hours at most. Without use: 8 hours for merchants, 30 minutes for admin tools | Yes: delete the session on the server | `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Strict` (`Lax` for server-rendered pages) |

This is the life of an access and refresh token pair at VaultPay:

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

> **Attacker's view:** A stolen *access* token is a short problem. A stolen *refresh* token is a long problem. That is why the BFF exists. The refresh token never reaches the browser, so XSS cannot steal it.

## JWT validation checklist

Every service that accepts a JWT runs every line of this list, in this order. Use a library that does the checks for you. Then compare its settings with the list. For example, a token for Microsoft Graph is real and correctly signed, and it must still fail at point 6.

1. **Reject anything that is not a correct JWS** (signed token). It has three base64url parts. Reject `alg: none` and anything not signed.
2. **Allow only the algorithms you list.** Entra signs with RS256. Never let the token's header choose the type of algorithm. That is how the HS256 and RS256 key confusion attack happens.
3. **Get keys from the issuer's metadata (published settings), never from the token.** Fetch `jwks_uri` from `/.well-known/openid-configuration`. Match `kid` (key ID). Cache the keys, and refresh once if the `kid` is unknown. Ignore `jku`, `x5u` and `jwk` headers inside the token.
4. **Verify the signature.**
5. **Check `iss` (issuer) exactly.** For a single-tenant app it is one value. For multi-tenant, validate the issuer *pattern*. Then check `tid` (tenant ID) against your list of allowed customer tenants.
6. **Check `aud`.** It must be *your* API's client ID or application ID URI. A valid token for another API is not valid for yours.
7. **Check `exp` and `nbf` (not before),** and allow a small clock difference (five minutes at most; VaultPay allows two).
8. **Check that it is an access token, not an ID token.** ID tokens have your *client* as their audience. They must never allow an API call. RFC 9068 tokens have `typ: at+jwt`. Entra uses its own claims for this, so check the docs.
9. **Keep delegated tokens and app-only tokens separate.** Delegated (for a user) tokens have `scp` (scopes). App-only tokens have `roles` and no user. An endpoint usually accepts one type, not both.
10. **Check scopes or app roles** for the action.
11. **If only known clients may call, you can also check the calling client** (`azp` or `appid`).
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

This is the .NET code shape that VaultPay's services share. `Microsoft.Identity.Web` 4.x does steps 1 to 8 when you set it up correctly. You must do 9 to 13 yourself:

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

> **Watch out!** We return `404`, not `403`, for an object that the caller does not own. This is on purpose: it does not confirm that invoice 10442 exists. Do it the same way everywhere. If not, the difference tells an attacker which objects exist.

## Entra ID vs External ID quick table

Ask who pays their salary. For example, Rekha works for VaultPay, so she signs in on the left. The owner of a café is a customer, and signs in at the external tenant.

| Question | Workforce tenant (Microsoft Entra ID) | External tenant (Microsoft Entra External ID) | Azure AD B2C |
|---|---|---|---|
| **Who signs in** | Employees, plus partners as B2B guests | Customers and business customers: VaultPay's merchants | Customers, on existing B2C tenants |
| **Status** | Current | Current. It is the CIAM (customer identity) product that replaces B2C | Not sold to new customers since 1 May 2025. Supported until at least May 2030, with no new features |
| **Typical apps** | Admin tools, internal APIs, Microsoft 365 | Merchant web app, mobile apps, the public API | Existing consumer apps that have not moved yet |
| **Branding** | Company sign-in page | Fully branded sign-up and sign-in for your product | Fully customisable through custom policies |
| **Self-service sign-up** | Not the default | Yes, through user flows | Yes, through user flows or custom policies |
| **Social and other identity providers** | B2B federation | Social and enterprise providers; check the docs for the current list | Many, through custom policies |
| **Conditional Access** | Full feature set, with the right licence | Supported; check the docs for which conditions apply | Limited |
| **Pricing model** | Per-user licences | Monthly active users; check current pricing | Monthly active users |
| **VaultPay uses it for** | 400 staff, React admin tools. Auditors are guests for a limited time, with access reviews | 95,000 merchant staff, Angular app, mobile apps | Nothing: VaultPay never used it |

Two related retirements are useful to know for interviews:

- **Entra Permissions Management** (the CIEM product, which manages cloud permissions) was retired on 1 November 2025. Its features move to Defender for Cloud.
- B2C's ID Protection tier may stop earlier than B2C itself. No official page confirms this, so check the docs.

> 🔗 **Deep dive:** [Design Patterns Ch 12 · Pattern: Federated Identity](#dp-ops-security/h-pattern-federated-identity) explains the pattern of trusting partner and customer identity providers. [Chapter 3](#sec-entra-authz) covers tenant design, multi-tenant validation and VaultPay's split.

## RBAC, ABAC or ReBAC: the chooser

Listen to the words of the rule. For example, "approvers may approve" is a role. "Up to their limit" is an attribute. "The invoices that you shared with me" is a relationship.

| Model | The question it answers | VaultPay example | Where it lives on Azure | Breaks down when |
|---|---|---|---|---|
| **RBAC** (role-based) | "What type of user are you?" | `Finance.Approver` may approve invoices | App roles in the `roles` claim. Azure RBAC for resources. Entra roles for the directory | You need new roles for every merchant, region and amount: role explosion (far too many roles) |
| **ABAC** (attribute-based) | "Do your facts, the object's facts and the situation pass a rule?" | Approve if `user.region == invoice.region` and `amount < user.approvalLimit` | Rules in code or a policy engine. Azure ABAC conditions on role assignments for some storage data actions. Conditional Access for sign-in context | Rules become hard to read, or you cannot trust the attributes |
| **ReBAC** (relationship-based) | "How are you related to this object?" | A merchant's accountant may view invoices that the merchant has shared with them | A relationship store in your app, or a Zanzibar-style engine such as OpenFGA or SpiceDB | You have no real sharing or hierarchy, so you built a graph that you do not need |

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

VaultPay's answer is the box at the bottom right:

- App roles decide *which endpoints* you may call.
- A merchant-ownership check decides *which rows* you see. It works like ReBAC and stays inside the query.
- Approval limits are ABAC rules in the payouts service.

Details are in [Chapter 3](#sec-entra-authz).

This is a filled-in VaultPay role table. Copy this shape:

| App role | Invoices: read | Invoices: approve | Payouts: create | Payouts: instant | Refunds | Scope rule |
|---|---|---|---|---|---|---|
| `Merchant.Viewer` | Yes | No | No | No | No | Own merchant only |
| `Merchant.Finance` | Yes | Up to their limit | Yes | No | No | Own merchant; limit attribute |
| `Merchant.Owner` | Yes | Yes | Yes | Yes | Request only | Own merchant |
| `Staff.Support` | Yes, with a ticket ID | No | No | No | No | Any merchant, logged and time-boxed |
| `Staff.Risk` | Yes | No | Block only | Block only | Approve | Any merchant, through PIM |

## Managed identity: system-assigned or user-assigned

You see the difference when you delete something. For example, delete a virtual machine, and its system-assigned identity goes too. A user-assigned one stays until somebody cleans up.

| Question | System-assigned | User-assigned |
|---|---|---|
| **Lifecycle** | Created and deleted with the resource | A separate Azure resource. It can live longer than the things that use it |
| **Sharing** | One resource only | Can be attached to many resources |
| **Role assignments before deployment** | No: the identity does not exist until the resource exists | Yes: give roles first, deploy second, so there is no problem at first start |
| **Federated identity credentials** | Not supported | Supported: trust GitHub, Kubernetes or another tenant |
| **Blast radius** (how far damage spreads) | Smallest: one resource | Larger if many resources share it |
| **Clean-up** | Automatic | You must do it. If not, unused identities with active roles pile up |
| **Good for** | A single resource with its own permissions | Systems built with IaC (infrastructure as code), scale-out, blue-green, workload identity |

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

VaultPay's rule: **one user-assigned managed identity per service**. Create it in the same Bicep deployment as its role assignments. Never share it between services. In production code, use `ManagedIdentityCredential` with the identity's client ID, not `DefaultAzureCredential`. Then a wrongly configured app fails with a clear error. It does not silently try another credential.

```csharp
// Production: explicit, predictable, no fallback chain (shape only — check the Azure.Identity docs)
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]));
var secrets = new SecretClient(new Uri("https://vaultpay-payouts-kv.vault.azure.net/"), credential);
```

New key vaults made with control-plane API version 2026-02-01 or later use **Azure RBAC** by default, not access policies. So the normal permission is now `Key Vault Secrets User` on the vault or on one secret. Existing vaults do not change. Details are in [Chapter 4](#sec-managed-identity).

## Zero Trust principles mapped to Azure controls

Microsoft's Zero Trust model has three principles. Each one becomes real controls that you can show to an auditor. For example, "assume breach" asks: if somebody takes over the receipts service tonight, can they reach the payouts?

| Principle | What it means at VaultPay | Azure and Entra controls | Evidence an auditor can test |
|---|---|---|---|
| **Verify explicitly** | Every request proves who is calling, from what, and in what situation: user, device, workload, location, risk | Conditional Access with MFA and phishing-resistant methods for staff. CAE where supported. Token validation in Azure API Management (`validate-jwt`) and in every service. Managed identities for workloads | Conditional Access policies and sign-in logs. APIM policy kept in source control. Numbers for failed validations |
| **Use least privilege** | Only the access needed, only when needed, only for this object | PIM (temporary admin roles) for Entra and Azure roles. Limited Azure RBAC. App roles. Key Vault RBAC on single secrets. Access reviews for guests. Object-level checks in code | PIM activation logs. Access review results. Exports of role assignments |
| **Assume breach** | Design so that a stolen credential or a hacked service reaches as little as possible, and you find out quickly | Private Endpoints. Azure Firewall rules for outgoing traffic. NSGs and segmentation. WAF on Azure Front Door. Encryption. Defender for Cloud. Microsoft Sentinel. Logs that cannot be changed | Network diagrams that match policy. History of the Defender for Cloud secure score. Incident guides and records of practice runs |

Microsoft's guidance applies these principles to six areas. Here is VaultPay's main control in each:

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
| No service trusts another because of its IP address or subnet | Month 3's flat network: a hacked pod could call the ledger API, and the API would trust it |
| Every PaaS data service has public network access disabled and a private endpoint | Month 3's public SQL endpoint was protected by a firewall rule and a password |
| All traffic going out of a workload must match an allow-list | An SSRF attack then becomes a blocked request, not a breach |
| Every human admin role is eligible (can be switched on), not always active | Attackers most want to phish permanent access |
| Every service has its own identity and its own audience | One hacked service must not be able to pretend to be twenty services |

> 🔗 **Deep dive:** The network side is built in these chapters: [Azure Infrastructure Ch 3 · NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke).

> Also in [Ch 3 · Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) and [Ch 5 · WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). [Chapter 5](#sec-zero-trust) puts the layers together.

## STRIDE threat-model template

STRIDE names six types of threat. Each one breaks a security property that you want.

| Letter | Threat | Violates | Typical question | Typical mitigation |
|---|---|---|---|---|
| **S** | Spoofing | Authentication | Can someone pretend to be a user, a service or a webhook sender? | Strong authentication, token validation, signed webhooks, managed identities |
| **T** | Tampering | Integrity | Can someone change data in transit, at rest or in a request body? | TLS, signatures, server-side recalculation, immutable storage |
| **R** | Repudiation | Non-repudiation | Can someone deny doing something, and can we prove otherwise? | Audit logs with user and client IDs, append-only storage, signed records |
| **I** | Information disclosure | Confidentiality | Can someone read what they should not? | Object-level authorisation, encryption, small responses, careful error messages |
| **D** | Denial of service | Availability | Can someone use up a resource or a business process? | Rate limits, quotas, timeouts, WAF, autoscale limits |
| **E** | Elevation of privilege | Authorisation | Can someone do something their role shouldn't allow? | Least privilege, function-level checks, no admin by default, PIM |

Go through your data flow diagram (DFD) part by part. A process can have all six problems, a user or a partner only two:

| DFD element | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity (user, partner) | Yes | | Yes | | | |
| Process (service, function) | Yes | Yes | Yes | Yes | Yes | Yes |
| Data store (database, blob, queue) | | Yes | Yes, for logs | Yes | Yes | |
| Data flow (HTTP call, message) | | Yes | | Yes | Yes | |

### Blank template

Copy this into the design document for every high-risk change. Chapter 6 shows how to run the 60-minute session that fills it in.

**Feature:** ___ **Owner:** ___ **Date:** ___ **Reviewers:** ___

**Scope and assets:** What are we protecting? Money, personal data, card data, availability, reputation.

**Data flow diagram:** Draw it. Mark every trust boundary with a dashed box.

| # | Element | STRIDE | Threat (attacker, action, impact) | Likelihood (1–3) | Impact (1–3) | Mitigation | Owner | Status | Test or evidence |
|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |

**Accepted risks:** what, why, who accepted it, and until when.

**Open questions:** what we do not know yet, and who will find out.

### VaultPay example: instant payouts (short version)

Month 4. Instant payouts lets a merchant move settled (cleared) money to their bank account in seconds, through a partner bank's API. Here is the data flow diagram that the session drew:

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
| 1 | Merchant owner | S | A phished merchant password is used to send funds to a new bank account | 3 | 3 | Step-up MFA for instant payouts; new payee held for 24 hours | Vivek |
| 2 | Payouts service | E | A `Merchant.Finance` user calls the instant endpoint reserved for owners | 2 | 3 | App-role check plus approval-limit attribute; tests for every role | Anjali |
| 3 | `POST /payouts/instant` | I | BOLA: payout to merchant 311's account using merchant 587's balance ID | 2 | 3 | Balance and payee looked up by caller's merchant ID, never from the body | Anjali |
| 4 | `POST /payouts/instant` | T | The amount in the request differs from the amount approved | 2 | 3 | Server recalculates from the ledger; request carries an idempotency key | Anjali |
| 5 | Status webhook | S | A forged "payout failed" webhook triggers a second payout | 2 | 3 | Verify the partner's signature; reconcile with the ledger before retrying | Amit |
| 6 | Payouts service | R | A merchant disputes requesting a payout | 2 | 2 | Append-only audit log with user, client, device and IP | Rekha |
| 7 | `POST /payouts/instant` | D | Scripted payouts drain balances or hit partner limits | 2 | 2 | Per-merchant rate limit and daily cap in APIM and in code | Anjali |
| 8 | Key Vault | I | The partner signing key is exported by a compromised build | 1 | 3 | Non-exportable key in Key Vault, signing done by the vault; managed identity only | Vivek |

> **Auditor's view:** The SOC 2 auditor does not judge how well the threat model is written. They choose a row and ask for the evidence in the last column (the test, the policy, the log query). Then they check that it ran during the observation window. A threat model without a "test or evidence" column is only a list of ideas.

## The OWASP lists, one line each

The three lists answer three different questions:

- **Top 10:2025:** what goes wrong in web applications?
- **API Security Top 10 2023:** what goes wrong when the client is a program that ignores your screens?
- **Top 10 for LLM Applications 2025:** what goes wrong when part of your app takes instructions from text?

### OWASP Top 10:2025 (web applications)

The release candidate (near-final version) was shown in November 2025. Check owasp.org for the final release date. Two categories are new: A03 and A10.

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| A01 | Broken Access Control | Users do things outside their permissions. This now includes SSRF | Deny by default. Check every object and function on the server. Allow-lists for outgoing traffic | [Ch 7](#sec-owasp-web-api) |
| A02 | Security Misconfiguration | Unsafe defaults, detailed error messages, open storage, missing headers | Secure base settings as code. Azure Policy. Headers checklist | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| A03 | Software Supply Chain Failures | Hacked or weak dependencies, builds and pipelines | SBOM, fixed versions, signing, provenance (proof of origin), dependency review | [Ch 9](#sec-devsecops) |
| A04 | Cryptographic Failures | Weak or missing encryption, weak hashing, bad key handling | TLS everywhere; Argon2id for passwords; keys in Key Vault | [Ch 4](#sec-managed-identity), [Ch 7](#sec-owasp-web-api) |
| A05 | Injection | SQL, command, LDAP and XSS: data treated as code | Parameterised queries; output encoding; CSP | [Ch 7](#sec-owasp-web-api) |
| A06 | Insecure Design | The mistake is in the design, so no code can fix it | Threat modelling before you build. Misuse cases | [Ch 6](#sec-threat-modeling) |
| A07 | Authentication Failures | Weak sign-in, session and credential handling | Use the identity provider; MFA; short sessions; no ROPC | [Ch 1](#sec-tokens), [Ch 2](#sec-oauth-flows) |
| A08 | Software or Data Integrity Failures | Trusting unsigned updates, data or serialised objects | Signatures. Safe deserialisation (reading objects back). Protected pipelines | [Ch 9](#sec-devsecops) |
| A09 | Security Logging and Alerting Failures | Attacks happen and nobody sees them, or nobody can work out what happened | Log security events in one place. Alert on them. Test the alerts | [Ch 9](#sec-devsecops) |
| A10 | Mishandling of Exceptional Conditions | After an error, the system allows access, leaks details or leaves data half-changed | Fail closed (deny on error). General error messages to users. Change data in transactions | [Ch 7](#sec-owasp-web-api) |

### OWASP API Security Top 10 2023

VaultPay met the first row in week 1, with the invoice of the dental practice.

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| API1 | Broken Object Level Authorization (BOLA) | Change the ID and get another person's object: VaultPay's week-1 invoice leak | Limit every query by the caller's tenant or ownership. IDs that are hard to guess, as a second layer | [Ch 7](#sec-owasp-web-api) |
| API2 | Broken Authentication | Weak tokens, missing validation, credential stuffing (trying leaked passwords) | The JWT checklist. Rate limits on sign-in. MFA | [Ch 1](#sec-tokens) |
| API3 | Broken Object Property Level Authorization | Reading or writing fields you should not: mass assignment (saving any field sent) and returning too much data | Separate request and response DTOs (data objects). Allow-list of fields that can be written | [Ch 7](#sec-owasp-web-api) |
| API4 | Unrestricted Resource Consumption | No limits on requests, sizes or costly operations | Rate limits, quotas, size limits, timeouts | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| API5 | Broken Function Level Authorization (BFLA) | A normal user calls an admin function | Role checks on every function; separate admin APIs | [Ch 3](#sec-entra-authz), [Ch 7](#sec-owasp-web-api) |
| API6 | Unrestricted Access to Sensitive Business Flows | A script runs a business process so often that it hurts the business | Limits per account, extra checks, detection of bots on that process | [Ch 6](#sec-threat-modeling), [Ch 7](#sec-owasp-web-api) |
| API7 | Server-Side Request Forgery (SSRF) | The server fetches an attacker's URL: the receipt fetcher reaching IMDS | URL allow-lists; block link-local and private ranges; egress firewall | [Ch 7](#sec-owasp-web-api) |
| API8 | Security Misconfiguration | CORS wildcards, detailed error messages, missing TLS settings | Secure defaults as code. A clear list of CORS origins | [Ch 5](#sec-zero-trust), [Ch 7](#sec-owasp-web-api) |
| API9 | Improper Inventory Management | Old versions and unknown APIs that nobody patches | A list of all APIs in APIM. Remove old versions on a schedule | [Ch 5](#sec-zero-trust), [Ch 9](#sec-devsecops) |
| API10 | Unsafe Consumption of APIs | Trusting answers from other companies' APIs more than user input | Validate partner responses and limit their size. TLS. Timeouts | [Ch 7](#sec-owasp-web-api) |

### OWASP Top 10 for LLM Applications 2025

The OWASP GenAI project has also published newer LLM and agent lists. Check genai.owasp.org for their status before you quote them.

| # | Category | One line | The fix | Chapter |
|---|---|---|---|---|
| LLM01 | Prompt Injection | Instructions arrive in user input or in data, such as text hidden in a receipt image | Treat all content as data. Keep tools separate. Prompt Shields. Human approval for actions | [Ch 8](#sec-owasp-llm) |
| LLM02 | Sensitive Information Disclosure | The model shows personal data, secrets or other tenants' data | Fetch only what the caller may see. Remove sensitive parts. Never put secrets in prompts | [Ch 8](#sec-owasp-llm) |
| LLM03 | Supply Chain | Hacked models, datasets, plugins or MCP servers | Keep a list of models and tools and fix their versions. Check their origin. Review them | [Ch 8](#sec-owasp-llm), [Ch 9](#sec-devsecops) |
| LLM04 | Data and Model Poisoning | Someone changes the training data or the search data | Control data sources. Check data when you load it. Evaluate the results | [Ch 8](#sec-owasp-llm) |
| LLM05 | Improper Output Handling | Model output is used as code, HTML, SQL or a URL without checks | Encode, validate and isolate output, like any input you do not trust | [Ch 8](#sec-owasp-llm) |
| LLM06 | Excessive Agency | The assistant has more tools and permissions than its task needs: VaultPay's refund assistant | As few tools as possible. A limited identity for each tool. Human approval before money moves | [Ch 8](#sec-owasp-llm) |
| LLM07 | System Prompt Leakage | Someone gets secrets or rules out of the system prompt | Assume the prompt is public. Enforce rules in code | [Ch 8](#sec-owasp-llm) |
| LLM08 | Vector and Embedding Weaknesses | Search shows one tenant's data to another, or the search data is poisoned | Apply tenant filters in the query, not in the prompt | [Ch 8](#sec-owasp-llm) |
| LLM09 | Misinformation | The model gives wrong answers that sound sure, and users act on them | Base answers on real sources, show citations, check the evidence, state the limits | [Ch 8](#sec-owasp-llm) |
| LLM10 | Unbounded Consumption | Unlimited tokens, calls or cost | Quotas and token limits at the gateway; per-user budgets | [Ch 8](#sec-owasp-llm) |

> 🔗 **Deep dive:** The guards, built for an Azure AI app, are in [Azure AI Playbook Ch 6 · Guard 4: Prompt Shields, the injection bouncer](#azure-production/h-guard-4-prompt-shields-the-injection-bouncer) and [Agentic SDLC Ch 11 · Excessive agency](#agentic-security/h-excessive-agency).

These are the month-5 pen-test findings, shown the way Sanjay presented them to the board:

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

The best way to store passwords is to **not store them**: VaultPay's merchants and staff sign in through Entra and External ID. But the month-5 pen test found MD5 hashes in an old table for a reporting portal. So here are the rules. Take the first row that you're allowed to use. For example, if a contract asks for FIPS-140, you land at PBKDF2.

| Algorithm | Minimum settings (OWASP Password Storage Cheat Sheet) | Use it when |
|---|---|---|
| **Argon2id** | m = 19 MiB, t = 2, p = 1. Equivalent trade-offs: m = 46 MiB with t = 1; 12 MiB with t = 3; 9 MiB with t = 4; 7 MiB with t = 5 (all p = 1) | The default for new systems |
| **scrypt** | N = 2^17, r = 8, p = 1 | Argon2id is not available |
| **bcrypt** | Cost of at least 10. Input longer than 72 bytes is cut off | Old systems that already use bcrypt |
| **PBKDF2-HMAC-SHA256** | 600,000 iterations | FIPS-140 validation is required |
| **PBKDF2-HMAC-SHA512** | 220,000 iterations | FIPS, with SHA-512 |
| **PBKDF2-HMAC-SHA1** | 1,400,000 iterations | Legacy only |
| **MD5, SHA-1, SHA-256 without salt or with one round** | Never | Never: they are fast, and that is the problem |

To move VaultPay's MD5 table without resetting everyone's password:

1. Wrap every existing hash now. Store `Argon2id(MD5(password))` with a salt (random value) for each user, and mark the row as "wrapped". The weak hashes are gone today.
2. On each successful sign-in, compute plain `Argon2id(password)` and replace the wrapped hash.
3. After a deadline, force a password reset for accounts that never signed in, and delete the column.

**NIST SP 800-63B-4 password rules** (final in 2025; check the NIST site for the exact date):

| Rule | NIST SP 800-63B-4 |
|---|---|
| Minimum length, password used alone | **15** characters |
| Minimum length, password as part of MFA | **8** characters |
| Maximum length | Allow at least 64 characters |
| Composition rules (one upper, one digit, one symbol) | **Shall not** be imposed |
| Forced password change at regular times | **Shall not** be required. Force a change only if there is evidence that the password is exposed |
| Blocklist | Check new passwords against known leaked passwords, common words and words from your own context |
| Characters | Accept ASCII printable characters including spaces, and Unicode |
| Failed attempts | Limit them (rate limiting or lockout) |

> **Auditor's view:** An auditor will compare your password policy with your own written standard, and more and more often with NIST. A policy that forces a change every 90 days and three types of character is now a problem to report, not a good control.

## Security headers checklist

Set these at the edge or in shared middleware, so that no service can forget them. Test with a scanner in CI. For example, `no-store` matters on a shared computer: the next person can't press Back and read an invoice.

| Header | VaultPay value | Why |
|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` (add `preload` once every subdomain uses HTTPS) | Forces HTTPS. Stops TLS stripping (an attacker removing encryption) |
| `Content-Security-Policy` | `default-src 'self'; script-src 'nonce-RANDOM' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` plus a reporting endpoint | Limits what injected HTML can load or run. Blocks framing |
| `X-Content-Type-Options` | `nosniff` | Stops the browser guessing content types |
| `Referrer-Policy` | `strict-origin-when-cross-origin` or `no-referrer` | Keeps paths and IDs out of other sites' logs |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()`, except pages that need them | Turns off powerful features by default |
| `X-Frame-Options` | `DENY` | Protects old browsers from clickjacking. `frame-ancestors` replaces it |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolates your window from cross-origin pop-ups |
| `Cross-Origin-Resource-Policy` | `same-origin` on API responses | Stops other sites embedding your responses |
| `Cache-Control` | `no-store` on signed-in responses | Keeps invoices out of shared caches and the back button |
| `Set-Cookie` (session) | `__Host-vp-session=...; Path=/; Secure; HttpOnly; SameSite=Strict` | No JavaScript access, HTTPS only, bound to the host, limited cross-site sending |
| `Access-Control-Allow-Origin` | An explicit list of VaultPay origins; never `*` on credentialed endpoints | The month-5 CORS wildcard finding |
| `X-XSS-Protection` | `0`, or leave it out | Modern browsers removed this old filter, and it could be abused. CSP replaces it |
| `Server`, `X-Powered-By` | Removed | They give attackers free information about your system |

> 🔗 **Frontend implementation:** [React Ch 15 · CSP: the bouncer at the door](#react-security/h-csp-the-bouncer-at-the-door) and [Angular Ch 9 · Content Security Policy and Trusted Types](#ng-http/h-content-security-policy-and-trusted-types) show how to add CSP without breaking the app. Start in `Content-Security-Policy-Report-Only` mode and read the reports for a week.

## Rules of thumb

**Tokens and flows**

1. Authentication proves who you are. Authorisation decides what you may do, to which object. Most breaches are authorisation bugs, while authentication works perfectly.
2. ID tokens are for the client. Access tokens are for the API. Never swap them.
3. Decoding a JWT is not validating it. jwt.io shows you claims. Only a signature check makes them true.
4. The audience check is the one most often missing. It stops a token for one API from working on another.
5. Every new client gets auth code with PKCE (S256). The only exceptions are workloads with no user and devices without a browser.
6. Implicit grant: SHOULD NOT. Password grant: MUST NOT. Both come from RFC 9700. Write it in your standards.
7. Browser apps: BFF first, token-mediating backend second, browser-only last (RFC 10017).
8. If you move tokens into cookies, XSS can no longer steal them, but CSRF becomes a risk. Add `SameSite` and an anti-CSRF header, and keep both.
9. Do not pass a user's token on to another service. The next service can be tricked into misusing it (the "confused deputy" problem). Use on-behalf-of or client credentials with the right audience.
10. Use short access tokens, rotated refresh tokens, and server sessions that you can delete. Design revocation from the start. Do not add it later.
11. Match redirect URIs exactly. One URI for each environment. No wildcards.

**Identity and authorisation**

12. Use separate tenants for staff and customers. Merchants never belong in the staff directory.
13. A multi-tenant app that does not check `tid` against an allow-list trusts every Entra tenant in the world.
14. App roles decide which endpoints. Data decides which rows. You need both.
15. When roles start to multiply by customer, region or amount, RBAC is no longer enough. Add attributes or relationships, not more roles.
16. Return 404 for objects that the caller cannot see, the same way everywhere.
17. Every guest account has an owner, a reason and an expiry date.
18. Admin roles are turned on through PIM when needed, not permanent. Break-glass (emergency) accounts are the only exception, and you monitor them.

**Secrets and workloads**

19. If a human can read a credential, assume it will leak. Choose managed identities and federation over anything with a secret value.
20. Use `ManagedIdentityCredential` in production. Keep `DefaultAzureCredential` for local development.
21. One user-assigned managed identity per service. Never share one between services to save work.
22. Secrets that must exist stay in Key Vault, with an owner, an expiry date and a rotation plan.
23. Deleting a secret from Git does not remove it. Rotate it first, then clean the history.
24. Push protection is better than scanning: it blocks the secret before it leaves the laptop.

**Network and Zero Trust**

25. No trust by IP address. "Internal" is a location, not an identity.
26. Every PaaS data service: public access off, private endpoint on.
27. With allow-lists for outgoing traffic, an SSRF attack is only a line in a log, not a breach.
28. A WAF stops known attack patterns. It cannot see BOLA, because a BOLA request looks exactly like a normal one.
29. Use mutual TLS where a partner or regulator requires it, or where there is no identity provider. Inside Azure, managed identity and token validation usually do the job, with less to operate.

**Threats, OWASP and response**

30. Threat-model anything that moves money, changes identity or crosses a trust boundary, before you build it.
31. Every threat model row needs an owner and a test. Without them it is only a wish list.
32. Treat everything an LLM reads as data, never as instructions. Do not give it a tool that you would not give to the least trusted user who can reach it.
33. When an AI assistant moves money, a human must approve it. Always.
34. Hash passwords with Argon2id (m = 19 MiB, t = 2, p = 1 minimum). Better still, do not store them at all.
35. Log security events, alert on them and test the alerts. A log that nobody reads is an A09 finding.
36. The first hour of an incident needs one named leader, not more engineers.
37. Every control should produce evidence by itself. If you need a spreadsheet before the audit, it is not a control yet.

## Sources

- IETF, RFC 9700 / BCP 240, "Best Current Practice for OAuth 2.0 Security", January 2025 (rfc-editor.org/rfc/rfc9700).
- IETF, RFC 10017 / BCP 212, "OAuth 2.0 for Browser-Based Applications", August 2026 (rfc-editor.org/info/rfc10017).
- IETF, draft-ietf-oauth-v2-1, "The OAuth 2.1 Authorization Framework", Internet-Draft (datatracker.ietf.org/doc/draft-ietf-oauth-v2-1).
- IETF, RFC 6749 (OAuth 2.0), RFC 6750 (Bearer tokens), RFC 7636 (PKCE), RFC 8252 (native apps).
  RFC 8628 (device authorisation grant), RFC 8693 (token exchange), RFC 7519 (JWT), RFC 8725 (JWT best current practices).
  RFC 9068 (JWT access token profile), RFC 9126 (PAR) and RFC 9449 (DPoP) (datatracker.ietf.org).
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
