---
title: Interview bank · Tier 1, OAuth, JWTs, hashing and OWASP basics
track: Security and Identity
date: 2026-12-02
summary: Eighteen foundation security and identity questions, from authentication vs authorisation and JWT anatomy to OAuth roles, the authorization code flow, password storage, XSS, CSRF, SQL injection, CORS and TLS, each with a short answer, a full VaultPay answer, red flags and CISO-style follow-ups.
---

## In short

This is part 1 of the Security and Identity interview bank: **Q1–Q18, the foundations**. These are the questions that open almost every security architect, identity engineer and senior backend loop: what's the difference between authentication and authorisation, what's actually inside a JWT, why "the token decoded fine in jwt.io" proves nothing, which OAuth flow a given client should use, why the implicit flow is dead, how to store a password in 2026, and how XSS, CSRF, SQL injection, CORS and TLS really work.

Every answer is anchored in **VaultPay**, the fintech you joined as principal security and identity architect. It sells payments and expense management to SMEs, runs an Angular web app, React admin tools, iOS and Android apps and 20 .NET microservices on Azure, and it's heading into **SOC 2 Type II** and **PCI DSS** audits after three bad incidents: Keshav's connection string in Git, a BOLA leak in Revati's invoices API, and an identity setup nobody could draw on a whiteboard. Each question shows how a strong candidate would explain the mechanism, the trap and the fix.

> **Aha!** Tier 1 questions are not "easy" questions. They're *floor* questions. A security interviewer who hears "the JWT is encrypted, so it's safe to put the merchant's bank details in it" or "we use CORS to stop attackers calling our API" will quietly downgrade every later answer, because your floor now has a hole in it.

## How to use this bank

### How answers are scored

At this level, interviewers aren't checking whether you can recite an RFC. They're listening for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | You use the words exactly: "signed, not encrypted", "the audience is the API, not the client", "encoding is not security". |
| **Mechanism** | You can walk the HTTP requests and responses, step by step, not just name the flow. |
| **Attacker's view** | You say what an attacker would do with the weakness before you describe the fix. |
| **Trade-offs** | You know when a control is overkill and when it's the minimum. |
| **Platform mapping** | You name the real Entra, ASP.NET Core or Azure setting you'd use, and hedge what changes often. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  D["1 · Define<br/>One precise sentence, no buzzwords"]
  M["2 · Mechanism<br/>The requests, keys and checks underneath"]
  A["3 · Attack<br/>What an attacker does when it is wrong"]
  F["4 · Fix and trade-off<br/>The control, and what it costs"]
  P["5 · Platform<br/>The Entra, .NET or Azure setting you would use"]
  D --> M --> A --> F --> P
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Tokens, OAuth and OIDC basics, hashing and the classic OWASP web risks |
| [Tier 2](#sec-interview-tier2) | Q19–Q40 | PKCE, BFF, token storage, Entra, managed identity, BOLA, SSRF and JWT validation pitfalls |
| [Tier 3](#sec-interview-tier3) | Q41 onwards | Principal and architect scenarios, breach response and audit design |

Keep the [security and identity cheat sheet](#sec-cheatsheet) open beside this page: its OAuth flow decision matrix answers half of the OAuth questions here in one table. For the story behind every answer, start with [the VaultPay story](#sec-story).

```mermaid
mindmap
  root((Tier 1 foundations))
    Identity basics
      Authn vs authz
      Sessions vs tokens
      JWT anatomy
      Signing vs encryption
      Token types
    OAuth and OIDC
      Roles
      Authorization code flow
      Implicit is dead
      Client credentials
      OIDC on top
      Scopes vs roles
    Crypto and passwords
      Hash vs encrypt vs encode
      Password storage
    Classic web risks
      XSS
      CSRF
      SQL injection
      CORS
      TLS
```

> **Try this yourself:** cover the full answer, read only the question, and answer out loud with a timer. Aim for 30 seconds on the short answer and 3 minutes on the full one. Then answer the CISO follow-ups before you read them. That's what the real interview sounds like.

---

## Identity and token basics

### Q1. What's the difference between authentication and authorisation? Give an example where getting them confused caused a breach.

**Short answer:** **Authentication (authn)** answers "who are you?" and proves it: a password plus MFA, a passkey, a certificate, a signed token. **Authorisation (authz)** answers "what are you allowed to do, to *which* thing, right now?" Authentication happens once per session or token; authorisation must happen on **every request and every object**. The classic breach is an API that authenticates perfectly and then forgets to authorise: VaultPay's BOLA leak, where any logged-in merchant could read any other merchant's invoice by changing an ID.

**Full answer:**

Think of a hotel. The front desk checks your passport and gives you a key card: that's **authentication**. The key card opening room 412 but not room 413, and the gym but not the kitchen: that's **authorisation**. A hotel that checks passports beautifully but issues key cards that open every door is "secure" in exactly the way VaultPay's invoices API was.

Here's what Revati's team shipped:

```csharp
// VULNERABLE: authenticated, never authorised for this object
[Authorize] // proves "some valid VaultPay user"
[HttpGet("/invoices/{invoiceId}")]
public async Task<IActionResult> Get(Guid invoiceId)
{
    var invoice = await _db.Invoices.FindAsync(invoiceId);
    return invoice is null ? NotFound() : Ok(invoice);
}
```

The `[Authorize]` attribute was doing its job: it rejected anonymous callers and expired tokens. But nothing asked "does the caller's merchant **own** this invoice?" So a merchant who changed `invoiceId` in the URL got another merchant's invoice. Authentication passed; authorisation never ran.

```mermaid
sequenceDiagram
  participant M as Merchant A browser
  participant API as Invoices API
  participant DB as Invoices database
  M->>API: GET /invoices/7f3a with Authorization Bearer token for merchant A
  API->>API: Authentication, token signature, issuer, audience, expiry all valid
  API->>DB: SELECT invoice by id 7f3a
  DB-->>API: Invoice owned by merchant B
  API-->>M: 200 OK with merchant B invoice
  Note over API: Missing step, is merchant A the owner of invoice 7f3a
```

The fix puts the ownership check in the query itself, so the wrong data never leaves the database:

```csharp
// FIXED: the merchant comes from the validated token, never from the client
[Authorize(Policy = "Invoices.Read")]
[HttpGet("/invoices/{invoiceId}")]
public async Task<IActionResult> Get(Guid invoiceId)
{
    var merchantId = User.GetMerchantId(); // from a validated claim
    var invoice = await _db.Invoices
        .Where(i => i.Id == invoiceId && i.MerchantId == merchantId)
        .SingleOrDefaultAsync();
    return invoice is null ? NotFound() : Ok(invoice); // 404, not 403: don't confirm it exists
}
```

The layers of authorisation, from coarse to fine:

| Layer | Question it answers | VaultPay example |
|---|---|---|
| **Coarse (scope)** | Is this client allowed to call this API at all, on the user's behalf? | `invoices.read` scope in the token |
| **Role or function** | Is this *kind* of user allowed to perform this action? | Only `Merchant.Admin` can approve payouts |
| **Object** | Is this user allowed to touch *this specific* record? | Invoice `7f3a` belongs to the caller's merchant |
| **Field** | Can they see or change this property? | Only staff see `riskScore`; nobody can PATCH `kycStatus` |
| **Context** | Is it allowed *now, from here*? | Payout above £10,000 needs a fresh MFA and a compliant device |

> **Attacker's view:** authentication bugs are hard to find and get patched fast. Authorisation bugs are everywhere, because every endpoint needs its own check and the framework can't write it for you. An attacker with one legitimate account just walks the IDs.

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) for the token side, [Chapter 3](#sec-entra-authz) for RBAC, ABAC and ReBAC models, and [Chapter 7](#sec-owasp-web-api) for the full BOLA story.

**What great candidates add:**
- Authentication is a **solved, buy-don't-build** problem (Entra ID, Entra External ID). Authorisation is **your** problem, because only your code knows who owns an invoice.
- **401 vs 403**: 401 means "I don't know who you are" (authn failed); 403 means "I know who you are and the answer is no" (authz failed). For object-level denials, many teams return **404** so they don't confirm the object exists.
- OAuth is an authorisation-delegation protocol, not an authentication protocol; OpenID Connect adds authentication on top (Q10).

**Red flags:**
- "We use OAuth, so authorisation is handled."
- "The user can only see their own invoice IDs in the UI, so they can't request others."
- Treating `[Authorize]` as an authorisation check rather than an authentication gate.

**Interviewer / CISO follow-up:** *Where should the object-level authorisation check live: in the API gateway, in the controller, or in the database?*

**Answer:** Not in the gateway: Azure API Management can validate the token, the scope and coarse roles, but it doesn't know that invoice `7f3a` belongs to merchant B, and you don't want it to. The check belongs **in the service that owns the data**, as close to the data as possible: a tenant filter in the query (EF Core global query filters keyed on `MerchantId` are a good safety net), plus resource-based authorisation (`IAuthorizationService.AuthorizeAsync(User, invoice, "InvoiceOwner")`) for richer rules. Defence in depth adds Row-Level Security in Azure SQL keyed on a session context value, so a forgotten `Where` clause still can't leak across merchants. Gateway for coarse, service for object, database as a backstop.

**Interviewer / CISO follow-up:** *Would switching invoice IDs from sequential integers to GUIDs have fixed the BOLA bug?*

**Answer:** No. It makes **guessing** harder, but IDs leak constantly: in emails, URLs, logs, support tickets, browser history and other API responses. An unguessable ID is a speed bump, not an authorisation check. Keep GUIDs (they're good hygiene and stop enumeration), but the ownership check is what actually fixes it. The pen tester who found Revati's bug used an invoice ID copied from a shared PDF.

**Interviewer / CISO follow-up:** *How would you prove to the PCI QSA that this class of bug is fixed everywhere, not just on one endpoint?*

**Answer:** Three pieces of evidence. First, a **pattern**: every data-owning service uses the shared tenant-scoped repository and the global query filter, enforced by an architecture test that fails the build if a `DbContext` entity lacks one. Second, **automated authorisation tests** in CI: for every endpoint, call it as merchant A with merchant B's object IDs and assert 404. Third, **runtime detection**: log every 403 and 404 on object routes with the caller's merchant ID, and alert on a single caller hitting many distinct foreign IDs. Usha keeps the test reports and alert history as audit evidence for the period.

---

### Q2. Sessions vs tokens: what's the difference, and when would you choose each?

**Short answer:** A **session** is server-side state: the server stores "session 8c1e belongs to Shobha, logged in at 09:02" and gives the browser only an opaque, random **session ID** in a cookie. A **self-contained token** (usually a JWT) carries the claims itself, signed by the issuer, so any service holding the public key can validate it **without a lookup**. Sessions are easy to revoke and keep secrets off the client; tokens scale across services and domains but are hard to revoke before they expire. Browsers talking to their own backend should use **sessions in secure cookies**; APIs called by other services and native apps use **tokens**.

**Full answer:**

The difference is where the truth lives.

```mermaid
flowchart LR
  subgraph S1 ["Session model"]
    B1["Browser<br/>holds random session ID in a cookie"] --> SV1["Web server"]
    SV1 --> ST["Session store<br/>Redis or database"]
  end
  subgraph S2 ["Token model"]
    C2["Client<br/>holds a signed JWT"] --> API2["API"]
    API2 --> K["Cached signing keys<br/>no per-request lookup"]
  end
```

| | Session (opaque ID + server state) | Self-contained token (JWT) |
|---|---|---|
| **Where state lives** | Server | Inside the token |
| **Validation** | Look up the ID on every request | Verify signature and claims locally |
| **Revocation** | Delete the session row: instant | Hard: valid until `exp` unless you add a denylist or check state |
| **Size** | Tiny cookie | Hundreds of bytes to a few KB |
| **Cross-service, cross-domain** | Awkward: every service needs the store | Natural: any service with the issuer's keys can validate |
| **What leaks if stolen** | A session ID that the server can kill | A bearer credential valid until it expires |
| **Typical client** | Browser to its own backend | Native app, service-to-service, third-party API callers |

**VaultPay's week-1 crisis** is the textbook trade-off going wrong. The old admin tool issued its own JWTs with a **30-day** lifetime. When a support engineer left, Mukund asked Aniket to "log her out everywhere". There was nothing to delete: the token was valid, signed and self-contained, and every service would accept it for another three weeks. Disabling the account didn't help, because nothing checked the account on each request.

The fixes, in the order you'd apply them:

1. **Short access tokens** (Entra issues them with a default lifetime of roughly an hour, varied randomly; check the current docs) so the damage window is small.
2. **Refresh tokens** held server-side or rotated (Q5, and Tier 2), because they **are** checked against account state when redeemed: a disabled user can't refresh.
3. **Continuous Access Evaluation** where supported, so critical events such as "user disabled" reach resource providers quickly (Tier 2).
4. For the browser: a **BFF with a server-side session**, so the browser never holds a token at all.

```mermaid
stateDiagram-v2
  [*] --> Issued: user signs in
  Issued --> Valid: signature and claims check out
  Valid --> Expired: exp reached
  Valid --> StillValid: account disabled, but nobody checks
  StillValid --> Expired: exp reached, 30 days later
  Expired --> [*]
```

> **Aha!** "Stateless JWTs" are only stateless until your auditor asks "how do you revoke access within 15 minutes of termination?" At that point you need either short lifetimes plus a stateful refresh, or a revocation check, and you've reinvented a session. That's fine. Just do it deliberately.

> 🔗 **Frontend implementation:** cookie-based sessions with Angular's HTTP client are in [Angular: HTTP, interceptors and security](#ng-http/h-how-it-works-in-plain-english); the React BFF variant is in [React security](#react-security/h-how-it-works-in-plain-english).

**What great candidates add:**
- Cookies are a **transport**, not a model: you can put a JWT in a cookie, and you can put an opaque reference token in an `Authorization` header. The real question is "self-contained or reference?"
- **Reference (opaque) tokens** with introspection (RFC 7662) are the middle ground: tokens that look like sessions to the resource server.
- Session cookies must be `HttpOnly`, `Secure`, `SameSite=Lax` or `Strict`, and ideally use the `__Host-` prefix so they're bound to one host and path `/`.

**Red flags:**
- "JWTs are more secure than sessions." (They're differently secure.)
- Storing a long-lived JWT in `localStorage` for a first-party web app "because sessions don't scale". Redis session stores scale to millions of users.
- No answer to "how do you revoke it?"

**Interviewer / CISO follow-up:** *Shobha says, "Let's just add a token denylist checked on every request." Good idea?*

**Answer:** It works, but understand what you're buying: a distributed lookup on every request (Redis, a few hundred microseconds), a new single point of failure (fail open or fail closed?) and a list you must replicate to every region. For VaultPay, a better default is short access tokens (around an hour or less) plus revocable refresh tokens, with a denylist **only** for high-value actions such as payouts, keyed on the token's `jti` or the user's `oid` plus a "revoked after" timestamp. That's a small, targeted state check where the risk justifies it, not a tax on every call.

**Interviewer / CISO follow-up:** *Your sessions live in Redis. What happens when Redis is down?*

**Answer:** Everyone is logged out, or the app fails open if someone coded it badly. Use Azure Managed Redis (or Azure Cache for Redis) with zone redundancy, treat a session-store failure as "unauthenticated", never as "authenticated", and keep session data small so a restore is quick. Alternatively, ASP.NET Core can keep the session ticket in an **encrypted, signed cookie** (the default cookie authentication handler), which needs no store at all; you then lose server-side revocation unless you add a security stamp check. Pick one deliberately and test the outage.

---

### Q3. Walk me through the anatomy of a JWT. What's in each part, and how is it validated?

**Short answer:** A JWT (RFC 7519) is three **base64url-encoded** parts joined by dots: a **header** (the algorithm, `alg`, and key ID, `kid`), a **payload** of claims (`iss`, `sub`, `aud`, `exp`, `nbf`, `iat` and app claims such as `scp`, `roles`, `tid`, `oid`) and a **signature** over the first two parts. Validating means: check the algorithm is one you expect, fetch the issuer's public key by `kid` from its JWKS endpoint, **verify the signature**, then check `iss`, `aud`, `exp` and `nbf`, and only then trust the claims. Decoding is not validating.

**Full answer:**

Here's a (shortened) Entra v2 access token for VaultPay's invoices API, decoded:

```json
// Header
{ "typ": "JWT", "alg": "RS256", "kid": "kX9a...Q" }

// Payload (illustrative values)
{
  "iss": "https://login.microsoftonline.com/<vaultpay-tenant-id>/v2.0",
  "aud": "api://vaultpay-invoices",
  "sub": "f1Qx...",            // stable per user per app
  "oid": "6b2d...",            // the user's object ID in the tenant
  "tid": "<vaultpay-tenant-id>",
  "azp": "<angular-spa-client-id>",
  "scp": "invoices.read invoices.write",
  "roles": ["Merchant.Admin"],
  "iat": 1764662400, "nbf": 1764662400, "exp": 1764666000,
  "ver": "2.0"
}

// Signature: RS256 over base64url(header) + "." + base64url(payload)
```

| Claim | Meaning | Why it matters |
|---|---|---|
| `iss` | Who issued it | Reject tokens from any other issuer (or tenant) |
| `aud` | Who it's **for** | An API must reject tokens meant for someone else |
| `sub` / `oid` | Who it's about | Use `oid` (plus `tid`) as the stable user key in Entra |
| `exp`, `nbf`, `iat` | Time window | Reject expired or not-yet-valid tokens (allow a few minutes of clock skew) |
| `scp` | Delegated scopes | What the **client app** may do for the user |
| `roles` | App roles | What the **user or app** is allowed to do |
| `tid` | Tenant ID | Critical for multi-tenant apps (Tier 2) |
| `azp` / `appid` | The client app that asked | Lets you restrict which clients may call you |

The validation pipeline, in order:

```mermaid
flowchart TB
  T["Incoming bearer token"] --> P["Parse three parts"]
  P --> A["Check alg is in the allow list<br/>RS256 or ES256, never none"]
  A --> K["Find key by kid in cached JWKS<br/>from the issuer discovery document"]
  K --> S["Verify signature"]
  S --> I["Check iss equals expected issuer"]
  I --> AU["Check aud equals this API"]
  AU --> TM["Check exp and nbf with small skew"]
  TM --> C["Now read scp, roles, tid, oid"]
  C --> Z["Authorisation decisions"]
```

Where do the keys come from? The issuer publishes an **OpenID discovery document** that points at its **JWKS** (JSON Web Key Set):

```mermaid
sequenceDiagram
  participant API as Invoices API
  participant E as Microsoft Entra ID
  API->>E: GET /tenant-id/v2.0/.well-known/openid-configuration
  E-->>API: issuer, jwks_uri, supported algorithms
  API->>E: GET jwks_uri, the discovery keys endpoint
  E-->>API: JSON Web Key Set with several public keys, each with a kid
  Note over API: Cache keys, refresh on an unknown kid or every few hours
  API->>API: Validate each token locally with the cached key
```

**VaultPay's week-1 crisis:** a developer pasted a token into jwt.io, saw nicely formatted claims and wrote a middleware that **decoded** the payload and read `roles`. No signature check. Anyone could have edited the payload, changed `"roles": ["Merchant.Viewer"]` to `["Staff.Admin"]`, re-encoded it and been an admin. jwt.io decodes anything; that's the point of base64url.

In ASP.NET Core, the fix is one well-understood library call rather than hand-rolled parsing. With `Microsoft.Identity.Web` (currently 4.x):

```csharp
// Program.cs: validates signature, issuer, audience and lifetime for you
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorization(o =>
{
    o.AddPolicy("Invoices.Read", p => p.RequireScopeOrAppPermission(
        allowedScopeValues: new[] { "invoices.read" },
        allowedAppPermissionValues: new[] { "Invoices.Read.All" }));
});
```

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "<vaultpay-tenant-id>",
    "ClientId": "<invoices-api-client-id>",
    "Audience": "api://vaultpay-invoices"
  }
}
```

> **Watch out!** Access tokens issued **for Microsoft Graph** are not meant to be validated by your code; Microsoft may change their format. Your API only validates tokens whose `aud` is your API. If you find yourself validating a Graph token, the client asked for the wrong audience.

> 🔗 **Deep dive:** [Chapter 1 · Tokens under the hood](#sec-tokens) walks the full validation checklist and the revocation problem. The gateway variant (`validate-jwt` in API Management) is in [Design Patterns: the JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root).

**What great candidates add:**
- **base64url** is not base64: it uses `-` and `_` instead of `+` and `/` and drops padding, so it's safe in URLs.
- **`sub` is pairwise in Entra**: it differs per application for the same user. Use `oid` + `tid` to identify a user across your apps.
- RFC 9068 defines a standard JWT access-token profile (`typ: at+jwt`), which helps APIs tell access tokens from ID tokens.
- Access tokens are meant for the **API**, not the client. A client should treat its access token as **opaque** and never parse it for decisions.

**Red flags:**
- "We decode the JWT and read the roles." (Decode is not validate.)
- Validating the signature but not `aud`, so a token minted for another API is accepted.
- Hard-coding the public key instead of reading the JWKS, which breaks on the next key rollover.

**Interviewer / CISO follow-up:** *Entra rolls its signing keys. What breaks, and how do you make your API immune?*

**Answer:** Anything that hard-coded a key or cached the JWKS forever starts rejecting every token after the rollover, usually at 3 a.m. Immunity comes from reading keys through the discovery document and refreshing them: the `Microsoft.IdentityModel` configuration manager caches the JWKS, refreshes periodically and **refreshes immediately on an unknown `kid`** (rate-limited). Don't pin keys, don't copy them into config, and test by letting your staging API run for weeks against the real issuer.

**Interviewer / CISO follow-up:** *How much clock skew would you allow, and why not zero?*

**Answer:** The default in the .NET handlers is five minutes; VaultPay tightened it to two. Zero breaks honest users whenever a server's clock drifts a few seconds, because a freshly issued token's `nbf` looks like it's in the future. A large skew (say 30 minutes) silently extends every token's life. Keep it small, keep clocks synced (Azure hosts use NTP-synced time), and alert on skew-related failures.

**Interviewer / CISO follow-up:** *Can you put a merchant's IBAN in a custom claim so the payouts service doesn't need a lookup?*

**Answer:** No. A JWS payload is readable by anyone who holds the token: the browser, a proxy log, a crash dump. Tokens should carry **identifiers and permissions**, not sensitive data. The payouts service looks up the IBAN from its own store by merchant ID. Also, tokens live for an hour; an IBAN change would be invisible until the token expired. If you truly needed confidential claims, that's JWE (Q4), and the need is usually a design smell.

---

### Q4. What's the difference between signing and encryption? Is a JWT encrypted?

**Short answer:** **Signing** proves **integrity and origin**: anyone can read the content, but nobody can change it without breaking the signature, and the signature proves who created it. **Encryption** provides **confidentiality**: only holders of the right key can read it. A normal JWT is a **JWS**, signed, not encrypted: its payload is just base64url and anyone can read it. An encrypted JWT is a **JWE** (RFC 7516), and it's rare. With asymmetric keys, you **sign with the private key and verify with the public key**, but you **encrypt with the recipient's public key and decrypt with their private key**.

**Full answer:**

The analogy: a signed document is a postcard with a wax seal. The postman can read it, but can't change a word without breaking the seal, and the seal shows who sent it. An encrypted message is a locked box: the postman can't read it, but unless it's *also* sealed, you can't be sure who locked it or that the box wasn't swapped.

```mermaid
flowchart LR
  subgraph SG ["Signing, integrity and origin"]
    P1["Payload"] --> SK["Sign with issuer<br/>private key"]
    SK --> J1["Token anyone can read"]
    J1 --> V1["Anyone verifies with<br/>issuer public key"]
  end
  subgraph EN ["Encryption, confidentiality"]
    P2["Payload"] --> EK["Encrypt with recipient<br/>public key"]
    EK --> J2["Ciphertext"]
    J2 --> D2["Only recipient decrypts<br/>with private key"]
  end
```

| | Signing (JWS) | Encryption (JWE) |
|---|---|---|
| **Protects** | Integrity, authenticity | Confidentiality |
| **Asymmetric key use** | Sign with **private**, verify with **public** | Encrypt with **public**, decrypt with **private** |
| **Symmetric variant** | HMAC (HS256): same secret signs and verifies | AES-GCM with a shared key |
| **Who can read the payload?** | Anyone | Only the key holder |
| **Typical use** | Access and ID tokens | Rare: tokens that must carry confidential claims through untrusted hops |

**Symmetric vs asymmetric signing matters a lot for tokens.** With **HS256**, the same secret signs and verifies, so every API that validates tokens can also **mint** them. With **RS256 or ES256**, only Entra holds the private key; your 20 microservices hold only public keys and can never forge a token. That's why identity providers sign with asymmetric keys.

**At VaultPay** the confusion showed up twice in week 1:

1. Keshav's team wanted to "encrypt the JWT so users can't see their roles". There's no need: users seeing their own roles is harmless. What matters is that they **can't change** them, which the signature already guarantees, *if you verify it*.
2. A legacy internal service signed its own tokens with **HS256** using a secret copied into nine services' config. Any of those nine services (or anyone who read the config, or Keshav's leaked connection-string commit) could mint an admin token. The fix was to retire the home-grown issuer and use Entra-issued tokens, validated with public keys.

In TLS (Q18) you see both at once: certificates and handshake messages are **signed** (to prove the server's identity), and the session data is **encrypted** with keys agreed during the handshake.

**What great candidates add:**
- Encryption without integrity is dangerous: modern ciphers are **authenticated encryption** (AES-GCM, ChaCha20-Poly1305), which give confidentiality *and* integrity together.
- A signature proves the issuer **created** the token, not that the **presenter** is the rightful owner. That's the bearer-token problem, addressed by sender-constrained tokens (DPoP, RFC 9449, or mTLS-bound tokens), covered in Tier 2.
- In Azure, keys for signing and encryption belong in **Key Vault** (or Managed HSM), where the private key can sign or decrypt **without ever leaving the vault**.

**Red flags:**
- "The JWT is encrypted with base64."
- "We use HS256 with a strong secret shared across our services." (Every holder can forge tokens.)
- Mixing up which key signs and which verifies.

**Interviewer / CISO follow-up:** *An attacker changes the header of an RS256 token to HS256 and signs it with your public key as the HMAC secret. Why might that work, and how do you stop it?*

**Answer:** It works against libraries that pick the algorithm **from the token header** and use "the key" for whatever algorithm it says. The public key is public, so the attacker can compute a valid HMAC with it, and a naive library verifies the HMAC with the same bytes. That's **algorithm confusion**. Stop it by pinning the allowed algorithms in configuration (`ValidAlgorithms = { "RS256" }`), binding each key to its algorithm (the JWKS `kty` and `alg`), and using maintained libraries, which now refuse this by default. The full set of JWT validation pitfalls is Tier 2, Q37.

**Interviewer / CISO follow-up:** *When would you actually use JWE?*

**Answer:** When a token must pass through parties that shouldn't read it: for example, a token carrying a customer's national ID number through a partner's gateway. Even then, the better design is usually a **reference**: put an opaque ID in the token and let the recipient look up the sensitive data over a protected channel. VaultPay uses no JWE at all; its tokens carry IDs and permissions only.

**Interviewer / CISO follow-up:** *Usha asks whether signed tokens satisfy the PCI requirement to protect cardholder data in transit. What do you tell her?*

**Answer:** No, and they shouldn't contain cardholder data in the first place. Signing gives integrity, not confidentiality. Data in transit is protected by **TLS 1.2 or later** on every hop (PCI DSS v4.0.1 requires strong cryptography in transit), and cardholder data shouldn't appear in tokens, URLs or logs at all. VaultPay keeps PANs inside the tokenised payment provider's scope; its own tokens carry a payment-method **reference**.

---

### Q5. What's the difference between an access token, an ID token and a refresh token?

**Short answer:** An **access token** is for the **API** (its `aud` is the API); the client sends it as a bearer credential to call that API, and it's short-lived. An **ID token** (from OpenID Connect) is for the **client app** (its `aud` is the client ID); it tells the app who signed in and is never sent to an API. A **refresh token** is for the **authorization server**; the client uses it to get new access tokens without the user signing in again, it's long-lived and powerful, and it must be protected like a password.

**Full answer:**

| | Access token | ID token | Refresh token |
|---|---|---|---|
| **Audience** | The resource API (`api://vaultpay-invoices`) | The client app (its client ID) | The authorization server |
| **Purpose** | Call the API | Tell the app who signed in | Get new access tokens |
| **Format** | Often a JWT (Entra v2), but clients should treat it as opaque | Always a JWT | Opaque to the client |
| **Lifetime (Entra, typical)** | About an hour, varied randomly | About an hour | Days to months for confidential clients, 24 hours for SPAs (check the current docs) |
| **Sent to** | The API, in `Authorization: Bearer` | Nobody; consumed by the client | Only the token endpoint |
| **If stolen** | Call the API until it expires | Mostly harmless, unless an API wrongly accepts it | Mint access tokens until revoked |

The flow that produces all three:

```mermaid
sequenceDiagram
  participant App as Angular web app via its BFF
  participant E as Microsoft Entra ID
  participant API as Invoices API
  App->>E: POST /oauth2/v2.0/token with grant_type authorization_code, code, code_verifier, client credential
  E-->>App: access_token for invoices API, id_token for the app, refresh_token
  App->>App: Read id_token, show Shobha as signed in
  App->>API: GET /invoices with Authorization Bearer access_token
  API-->>App: 200 OK
  Note over App: 55 minutes later the access token is near expiry
  App->>E: POST /oauth2/v2.0/token with grant_type refresh_token and refresh_token
  E->>E: Check user still enabled, policies still satisfied
  E-->>App: new access_token and a new refresh_token
```

Two mistakes VaultPay found in week 1:

1. **An API accepting ID tokens.** The old merchant portal sent its **ID token** to the reports API, and the API accepted it because the signature was valid and the issuer was right. It never checked `aud`. ID tokens aren't designed as API credentials: they have the wrong audience, no scopes and different revocation semantics. The fix: the API checks `aud` equals its own App ID URI, and the client requests a proper access token for the API's scope.
2. **A refresh token in `localStorage`.** The SPA held a refresh token where any injected script could read it. A stolen access token is a one-hour problem; a stolen refresh token is a **days-or-months** problem. Chapter 2 tells how VaultPay moved to a BFF so refresh tokens never reach the browser; Tier 2 (Q21 to Q23) covers the options.

> **Aha!** Each token has exactly one legitimate reader. Access token: the API. ID token: the client. Refresh token: the authorization server. When a token turns up anywhere else, something is wrong.

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) covers the token lifecycle and revocation; [Chapter 2](#sec-oauth-flows) shows where each token travels in every flow.

**What great candidates add:**
- Refresh tokens are where **account state is re-checked**: a disabled user, a revoked session or a failed Conditional Access policy stops the refresh. That's why short access tokens plus refresh tokens give you revocation "eventually".
- Public clients (SPAs, mobile apps) should get **rotating** or **sender-constrained** refresh tokens; RFC 9700 requires one or the other.
- **Offline access**: in Entra you request the `offline_access` scope to get a refresh token.

**Red flags:**
- "The ID token proves the user can access the API."
- Sending the refresh token to resource APIs.
- "Refresh tokens never expire, so users stay logged in forever." Entra refresh tokens can be revoked and have inactivity and maximum lifetimes.

**Interviewer / CISO follow-up:** *A user is disabled in Entra. How long until each of their tokens stops working?*

**Answer:** The **refresh token** stops working at the next redemption, because Entra checks account state then. Already-issued **access tokens** keep working until `exp`, typically within about an hour, unless the resource supports **Continuous Access Evaluation**, in which case critical events such as "user disabled" propagate in up to 15 minutes. **ID tokens** don't matter for API access. For VaultPay's own APIs, which don't consume CAE events themselves, Mukund's answer to the auditor is "within about an hour, and immediately for payouts", because the payouts service checks a revocation timestamp on every high-value request.

**Interviewer / CISO follow-up:** *Why not just make access tokens last a day and skip refresh tokens?*

**Answer:** Because the access token is the thing most likely to leak (it's sent on every request, through proxies and into logs), and it can't be revoked. A day-long bearer token turns every leak into a day-long incident. Short access tokens keep the blast radius small, and the refresh token, which travels only to Entra, carries the long-lived session where account state is re-checked.

---

## OAuth and OpenID Connect basics

### Q6. Name the four OAuth 2.0 roles, and map them to a real system.

**Short answer:** **Resource owner** (the user who owns the data), **client** (the application that wants access), **authorization server** (issues tokens after authenticating the user and getting consent) and **resource server** (the API that holds the data and accepts tokens). At VaultPay: Shobha the merchant admin is the resource owner, the Angular web app (through its BFF) is the client, **Microsoft Entra ID** is the authorization server, and the invoices API is the resource server.

**Full answer:**

OAuth 2.0 (RFC 6749) exists to solve one problem: letting an application act on a user's behalf **without the user giving it their password**. Before OAuth, a budgeting app that wanted your bank transactions asked for your bank password. OAuth replaces that with a **valet key**: a limited, revocable token for a specific purpose.

```mermaid
flowchart LR
  RO["Resource owner<br/>Shobha, a merchant admin"] -->|"uses"| CL["Client<br/>VaultPay web app via BFF"]
  CL -->|"asks for a token"| AS["Authorization server<br/>Microsoft Entra ID"]
  RO -->|"authenticates and consents"| AS
  AS -->|"issues access token"| CL
  CL -->|"calls with token"| RS["Resource server<br/>Invoices API"]
  RS -->|"trusts tokens signed by"| AS
```

| Role | VaultPay example | What it must protect |
|---|---|---|
| **Resource owner** | Shobha, or a merchant's finance clerk | Their credentials and MFA |
| **Client** | Web BFF, iOS app, Android app, React admin tool, the nightly reconciliation job | Its client credential (if confidential) and the tokens it holds |
| **Authorization server** | Microsoft Entra ID (staff), Entra External ID (merchants) | Signing keys, user directory, policies |
| **Resource server** | Invoices API, Payouts API, Ledger API | Validating every token and authorising every object |

**Clients come in two kinds**, and this matters for every later question:

- **Confidential clients** can keep a secret: they run on a server you control (the BFF, a background job). They authenticate to the token endpoint with a certificate, a federated credential or (least preferred) a client secret.
- **Public clients** can't: SPAs and mobile apps ship their code to the user's device, so any "secret" inside them isn't secret. They rely on **PKCE** and exact redirect URIs instead.

Sonal's iOS and Android apps are public clients. The React admin tools, once they moved behind a BFF, became confidential clients. The nightly reconciliation job is a confidential client with **no user at all** (Q9).

> **Aha!** One service can play two roles. VaultPay's payouts API is a **resource server** when the web app calls it, and a **client** when it calls the ledger API on the user's behalf. That's where On-Behalf-Of comes in (Tier 2).

**What great candidates add:**
- The resource server never sees the user's password. It trusts the authorization server's **signature**.
- **Consent** is a first-class concept: the user (or an admin for the whole tenant) approves which scopes a client gets. In Entra, admin consent for internal apps is normal; for third-party apps, it's a governance decision.
- The authorization server can be **separate** from the identity provider: Entra External ID can federate to Google or Apple for login while still being the authorization server that issues VaultPay's tokens.

**Red flags:**
- Calling the API "the client".
- "Our mobile app has a client secret embedded, so it's a confidential client."
- Not knowing the difference between public and confidential clients.

**Interviewer / CISO follow-up:** *Which of VaultPay's apps are public clients, and what changes for them?*

**Answer:** The iOS app, the Android app, and the Angular SPA *if* it talks to Entra directly. Public clients can't authenticate to the token endpoint, so they must use **authorization code with PKCE**, exact redirect URIs (claimed HTTPS links on mobile), and refresh tokens that are rotated or sender-constrained. VaultPay went further for the web: the Angular app talks only to a **BFF**, which is a confidential client, so no OAuth tokens reach the browser at all.

**Interviewer / CISO follow-up:** *Why not let the resource server also be the authorization server, like the old admin tool did?*

**Answer:** Because then every API owns password storage, MFA, lockout, token signing keys and revocation, which is exactly how VaultPay ended up with MD5 hashes in a legacy table and a home-grown HS256 issuer. Centralising on Entra gives one place for Conditional Access, MFA, sign-in logs and key rotation, which is what SOC 2 auditors want to see. APIs then do one job well: validate and authorise.

---

### Q7. Walk me through the authorization code flow, request by request.

**Short answer:** The client redirects the browser to the authorization server's `/authorize` endpoint with `response_type=code`, the `client_id`, an exact `redirect_uri`, the `scope`, a random `state` and a PKCE `code_challenge`. The user signs in and consents. The authorization server redirects back to the `redirect_uri` with a short-lived, one-time **authorization code** and the same `state`. The client checks `state`, then **POSTs the code to the `/token` endpoint** in a back-channel request with the `code_verifier` (and its client credential if confidential) and receives the tokens. The tokens never travel through the browser's address bar.

**Full answer:**

Here is VaultPay's web BFF signing Shobha in, against Entra, with every parameter:

```mermaid
sequenceDiagram
  participant U as Shobha browser
  participant B as VaultPay web BFF
  participant E as Microsoft Entra ID
  U->>B: GET /login
  B->>B: Create state, nonce and PKCE code_verifier, store them server side
  B-->>U: 302 to Entra /oauth2/v2.0/authorize with response_type code, client_id, redirect_uri, scope openid offline_access api scopes, state, nonce, code_challenge, code_challenge_method S256
  U->>E: GET /authorize with those parameters
  E->>U: Sign-in page, MFA, consent if needed
  U->>E: Credentials and MFA
  E-->>U: 302 to https://app.vaultpay.example/signin-oidc with code and state
  U->>B: GET /signin-oidc with code and state
  B->>B: Check state matches the stored value
  B->>E: POST /oauth2/v2.0/token with grant_type authorization_code, code, redirect_uri, code_verifier, client assertion
  E->>E: Check code unused, redirect_uri exact match, SHA256 of verifier equals challenge, client authenticated
  E-->>B: id_token, access_token, refresh_token
  B->>B: Validate id_token signature, iss, aud, nonce, then create a session
  B-->>U: 302 to the app with Set-Cookie __Host-vp-session, HttpOnly, Secure, SameSite Lax
```

Why each piece exists:

| Parameter | What it defends against |
|---|---|
| `response_type=code` | Tokens never appear in the browser URL, history or `Referer` headers |
| Exact `redirect_uri` | An attacker can't redirect the code to their own site (RFC 9700 requires exact matching) |
| `state` | CSRF on the callback: an attacker can't make you complete *their* login |
| `nonce` | ID token replay: the ID token must contain the nonce you generated |
| `code_challenge` / `code_verifier` (PKCE) | A stolen authorization code is useless without the verifier |
| Back-channel `POST /token` | The code is swapped for tokens server to server, with client authentication |
| One-time, short-lived code | A leaked code expires in minutes and can't be redeemed twice |

The code is like a **cloakroom ticket**: on its own it's worthless, because you also need to be the person who handed in the coat (the client credential, or the PKCE verifier) to collect it.

In ASP.NET Core, `Microsoft.Identity.Web` does all of this for a confidential web client:

```csharp
builder.Services
    .AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("AzureAd"))
    .EnableTokenAcquisitionToCallDownstreamApi(new[] { "api://vaultpay-invoices/invoices.read" })
    .AddDistributedTokenCaches(); // refresh tokens stay server side, in Redis
```

> **Watch out!** "We use the authorization code flow" isn't enough on its own any more. RFC 9700 (the OAuth 2.0 Security BCP, January 2025) recommends **PKCE for all clients**, including confidential ones, because PKCE also stops authorization-code injection attacks that client authentication alone doesn't.

> 🔗 **Deep dive:** [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows) has every flow as a sequence diagram plus the decision matrix. The frontend side is in [Angular: HTTP and security](#ng-http/h-the-production-code) and [React security](#react-security/h-the-production-code).

**What great candidates add:**
- The `state` and `nonce` must be **bound to the user's browser session** (stored server-side or in an encrypted cookie), or they defend nothing.
- `response_mode=form_post` sends the code in a POST body instead of the query string, which keeps it out of server access logs.
- The code is redeemed with the **same** `redirect_uri` it was issued for; Entra rejects a mismatch.

**Red flags:**
- Skipping `state` "because PKCE handles it". PKCE protects the code; `state` (or PKCE used correctly with per-session binding) protects the callback. Keep both.
- Redirect URIs with wildcards.
- Putting the client secret in the SPA's JavaScript.

**Interviewer / CISO follow-up:** *An attacker tricks Shobha into completing a login that drops the attacker's authorization code into her session. What happens, and which parameter stops it?*

**Answer:** That's **login CSRF / code injection**: Shobha ends up signed in as the attacker, and anything she uploads (say, a bank statement) lands in the attacker's account. The BFF stops it by checking that the `state` on the callback matches the value it stored for **her** session; the attacker's callback carries a `state` the BFF never issued to her. PKCE adds a second lock: the attacker's code was bound to the attacker's `code_challenge`, and the BFF will redeem it with Shobha's `code_verifier`, which won't match.

**Interviewer / CISO follow-up:** *Why is the token exchange a POST in the back channel rather than a redirect?*

**Answer:** Three reasons. Tokens in redirects land in browser history, logs and `Referer` headers. A back-channel POST lets a confidential client **authenticate** (with a certificate or client assertion) so a stolen code alone is useless. And it's a direct TLS connection between two servers, so nothing in the browser (extensions, injected scripts) ever sees the tokens.

---

### Q8. Why is the implicit flow deprecated? What replaced it?

**Short answer:** The implicit flow (`response_type=token`) returned the **access token directly in the URL fragment** of the redirect. That exposed tokens to browser history, injected scripts and referrer leaks, offered no way to authenticate the client or bind the token to it, and couldn't safely issue refresh tokens. **RFC 9700 (January 2025) says the implicit grant SHOULD NOT be used.** It was a 2012 workaround for browsers that couldn't make cross-origin POSTs; CORS fixed that years ago. The replacement is **authorization code with PKCE**, ideally run by a **BFF** so tokens never reach the browser.

**Full answer:**

Here's the flow VaultPay's old React admin tool used:

```mermaid
sequenceDiagram
  participant U as Admin browser
  participant E as Microsoft Entra ID
  participant JS as React admin app
  U->>E: GET /authorize with response_type token, client_id, redirect_uri, scope
  E-->>U: 302 to https://admin.vaultpay.example/callback with the access_token in the URL fragment
  U->>JS: Page loads, script reads the access_token from the fragment
  JS->>JS: Store token in localStorage
  Note over U,JS: The token is now visible to every script on the page, and lived in the address bar
```

What was wrong with it:

| Weakness | What it means in practice |
|---|---|
| **Token in the URL fragment** | Visible to every script on the page, to browser extensions, and in history on shared machines |
| **No client authentication** | Anyone who knows the client ID can request tokens for it |
| **Token injection** | An attacker can swap in a token obtained elsewhere; the app can't tell |
| **No safe refresh** | Implicit can't issue refresh tokens, so apps used hidden iframes and third-party cookies for "silent renew", which modern browsers now block |
| **No sender binding** | The token is a pure bearer credential |

The history matters, because interviewers like it. In 2012, a browser app couldn't POST to another origin's token endpoint (no CORS), so the spec gave browsers a shortcut: skip the code, return the token directly. Once CORS was everywhere and **PKCE** (RFC 7636, 2015) gave public clients a way to protect the code, the shortcut had no reason to exist.

```mermaid
timeline
  title From implicit to BFF
  2012 : RFC 6749 defines the implicit grant for browsers without CORS
  2015 : RFC 7636 PKCE protects the code for public clients
  2019 to 2020 : Safari and Firefox block third party cookies, iframe silent renew breaks
  January 2025 : RFC 9700 Security BCP, implicit SHOULD NOT be used, ROPC MUST NOT
  August 2026 : RFC 10017 browser based apps BCP ranks BFF first
```

**VaultPay's migration** (Chapter 2): Aniket turned off "Access tokens" and "ID tokens" under the implicit grant settings on the React admin app's registration, changed its platform from "Web" to a BFF-backed confidential web app, and the admin tool now gets a cookie session from its BFF. The Angular app followed in week 3.

**What great candidates add:**
- The current guidance for browser apps is **RFC 10017** (BCP 212, August 2026), which ranks the options: **BFF** first, a **token-mediating backend** second, and a **browser-only** client (code + PKCE, tokens in the browser) last.
- **OAuth 2.1** consolidates these rules (no implicit, no ROPC, PKCE required) but is still an **Internet-Draft**, not an RFC. Cite RFC 9700 as the normative source today.
- In Entra, the implicit grant is a per-app-registration setting. Turning it off is a quick win to find in an audit.

**Red flags:**
- "Implicit is fine because the tokens are short-lived."
- "We use implicit for our SPA because SPAs can't keep secrets." (That's the reason for PKCE, not for implicit.)
- Not knowing that `response_type=id_token token` is the implicit flow.

**Interviewer / CISO follow-up:** *The ROPC grant is also discouraged. What is it, and why does RFC 9700 say MUST NOT rather than SHOULD NOT?*

**Answer:** **Resource Owner Password Credentials**: the app collects the user's username and password itself and POSTs them to the token endpoint. Sonal's first mobile app did exactly that. It's worse than implicit because the app **sees the password**, which trains users to type passwords into anything; it can't do MFA, passkeys, Conditional Access prompts or federation; and it gives a phished or malicious app the crown jewels. RFC 9700 says it **MUST NOT** be used. The fix for mobile is authorization code with PKCE in the **system browser** (Tier 2, Q20).

**Interviewer / CISO follow-up:** *Your auditor finds three app registrations with implicit grant still enabled. How do you find and fix them all?*

**Answer:** Query Microsoft Graph for applications whose `web.implicitGrantSettings` has `enableAccessTokenIssuance` or `enableIdTokenIssuance` set to true, check sign-in logs to see whether any client still uses them, migrate those clients to code + PKCE, then turn the settings off. Make it stick with a recurring check in the identity governance pipeline that fails if a new registration enables it. (Property names are from the Graph application resource; check the current docs.)

---

### Q9. What is the client credentials flow, and when should you use it?

**Short answer:** **Client credentials** is OAuth for **machines with no user**: the client authenticates as itself to the token endpoint (`grant_type=client_credentials`) and gets an access token carrying **application permissions** (`roles` in Entra), not delegated scopes. Use it for daemons, background jobs and service-to-service calls where no user is involved, such as VaultPay's nightly reconciliation job. On Azure, prefer a **managed identity** or a **federated credential** over a client secret, so there's no secret to leak.

**Full answer:**

```mermaid
sequenceDiagram
  participant J as Nightly reconciliation job
  participant E as Microsoft Entra ID
  participant L as Ledger API
  J->>E: POST /tenant-id/oauth2/v2.0/token with grant_type client_credentials, client_id, scope api://vaultpay-ledger/.default, client_assertion signed with a certificate
  E->>E: Authenticate the client, look up granted application permissions
  E-->>J: access_token with roles Ledger.Read.All, no scp, no user claims
  J->>L: GET /ledger/entries with Authorization Bearer token
  L->>L: Validate token, require role Ledger.Read.All, check caller appid is allowed
  L-->>J: 200 OK
```

Things to notice:

- **The `.default` scope.** In Entra, client credentials requests always use `<resource>/.default`, meaning "all application permissions an admin has granted this app for that resource". You can't ask for a subset at request time.
- **No user.** The token's `roles` are **application permissions** (app roles with `allowedMemberTypes` of `Application`), granted by an admin. There's no `scp` and no user `oid` beyond the app's own service principal.
- **Credential options, from best to worst:**

| Credential | Secret to manage? | When |
|---|---|---|
| **Managed identity** | None | Code running on Azure compute |
| **Federated identity credential** (workload identity federation) | None | GitHub Actions, AKS pods, other clouds |
| **Certificate** (client assertion) | A private key, ideally in Key Vault | Running outside Azure with no federation option |
| **Client secret** | A password, which will leak | Last resort, short expiry, alerting on expiry |

**VaultPay's month-2 crisis** was a client secret: Keshav committed a connection string, and the follow-up audit found **140 secrets** across pipelines. The reconciliation job had a client secret with a two-year expiry, stored in a pipeline variable that 40 people could read. It moved to a **user-assigned managed identity** on its Container Apps job; there's no secret left to rotate or leak.

```csharp
// With a managed identity, there is no secret in code or config
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(config["ReconJob:IdentityClientId"])); // check the current Azure.Identity docs
var token = await credential.GetTokenAsync(
    new TokenRequestContext(new[] { "api://vaultpay-ledger/.default" }));
```

> 🔗 **Deep dive:** [Chapter 4 · Eliminating secrets](#sec-managed-identity) covers managed identities, workload identity federation and Key Vault. The microservices view is in [Services: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What great candidates add:**
- **Don't use client credentials when there's a user.** If a call happens because Shobha clicked something, the downstream API should know it's Shobha: use On-Behalf-Of or a delegated token, not the service's own all-powerful app permissions. Otherwise every service is a confused deputy.
- The resource API should **check which app is calling** (the `azp` or `appid` claim, or require an app role only specific apps are granted), not just that the token is valid.
- Application permissions like `Files.Read.All` on Microsoft Graph are **tenant-wide**. Treat granting them like granting a domain admin role.

**Red flags:**
- "We use the client credentials flow in the mobile app." (A mobile app can't hold a secret.)
- Using client credentials for user-initiated actions, so audit logs show "payouts-service did it" instead of who.
- Secrets with multi-year expiry and no owner.

**Interviewer / CISO follow-up:** *The ledger API accepts any token with the `Ledger.Read.All` role. Revati asks why the payouts service can read the whole ledger. What went wrong?*

**Answer:** App permissions were granted too broadly: payouts needed to read **its own merchant's** ledger entries for a user's request, so it should call with an **On-Behalf-Of** token (delegated, scoped to the user) rather than the tenant-wide app role. Fix the grant (remove `Ledger.Read.All` from payouts), introduce narrower app roles if a daemon genuinely needs them (for example `Ledger.Reconcile`), and have the ledger API check the caller's `appid` against an allow-list per role. Least privilege applies to apps exactly as it does to people.

**Interviewer / CISO follow-up:** *Why is a certificate better than a client secret, if both can be stolen?*

**Answer:** With a certificate, the private key can live in **Key Vault** or an HSM and sign the client assertion **without ever leaving it**, so there's nothing to copy into a pipeline variable. The token request carries a short-lived signed assertion, not a reusable password. A secret, by contrast, is sent to Entra on every request and has to exist in plaintext wherever the app runs. Better still is no credential at all: managed identity or federation.

---

### Q10. What's the difference between OAuth 2.0 and OpenID Connect?

**Short answer:** **OAuth 2.0 is for authorisation delegation**: it gives a client an access token to call an API, and says nothing standard about *who the user is*. **OpenID Connect (OIDC)** is an **identity layer on top of OAuth 2.0**: request the `openid` scope and you also get an **ID token**, a signed JWT that tells the client who authenticated, when and how, plus a standard **UserInfo** endpoint and **discovery** document. Use OIDC to sign users in; use OAuth access tokens to call APIs.

**Full answer:**

The analogy: OAuth is a **valet key** (it lets the valet drive your car, but says nothing about who you are). OIDC adds an **ID card** stapled to the key, signed by the issuer, saying "this is Shobha, she proved it with a passkey at 09:02".

```mermaid
sequenceDiagram
  participant C as VaultPay web BFF
  participant E as Microsoft Entra ID
  C->>E: GET /authorize with scope openid profile email offline_access and nonce
  E-->>C: authorization code, via the browser redirect
  C->>E: POST /token with the code and code_verifier
  E-->>C: id_token for identity, access_token for APIs, refresh_token
  C->>C: Validate id_token, iss, aud equals our client_id, nonce, exp
  C->>C: Create a session for oid and tid from the id_token
```

| | OAuth 2.0 | OpenID Connect |
|---|---|---|
| **Question it answers** | "May this app call this API for the user?" | "Who is the user, and how did they sign in?" |
| **Key artefact** | Access token | ID token (always a JWT) |
| **Audience** | The API | The client |
| **Standard user claims** | None | `sub`, `name`, `email`, `auth_time`, `amr`, `acr` |
| **Discovery** | RFC 8414 metadata | `/.well-known/openid-configuration` |
| **Spec** | RFC 6749 and friends | OpenID Connect Core 1.0 (openid.net) |

**Why "OAuth for login" was dangerous before OIDC.** Apps used to "log in with OAuth" by calling a profile API with the access token and trusting whatever came back. The trap: an access token issued to **a different app** works just as well. An attacker builds a harmless quiz app, collects users' access tokens, and presents one to your app's "login with OAuth" endpoint; your app happily logs the attacker in as the victim. The ID token's `aud` (your client ID) and `nonce` close that hole: an ID token minted for the quiz app has the wrong audience.

**VaultPay's set-up:** staff sign in with OIDC to the Entra workforce tenant; merchants sign in with OIDC to Entra External ID; both give the BFF an ID token for the session and access tokens for the APIs.

**What great candidates add:**
- `amr` and `acr` claims tell the app **how** the user authenticated (for example, MFA), which lets you require step-up for payouts. In Entra, **Conditional Access authentication strengths** and authentication context are the usual way to enforce it.
- OIDC defines **hybrid** and **implicit** response types too; the only one to use today is `code`.
- SAML 2.0 is the older enterprise alternative to OIDC for sign-in. Entra supports both; new apps should use OIDC.

**Red flags:**
- "OAuth is for authentication."
- Using the access token's claims to build the user's profile in the client.
- Not validating the ID token's `nonce` and `aud`.

**Interviewer / CISO follow-up:** *Your API receives an ID token instead of an access token. How does it notice and reject it?*

**Answer:** The `aud` is the **client's** ID, not the API's App ID URI, so audience validation fails. Belt and braces: ID tokens have no `scp` or `roles` for your API, so your scope policy fails too, and RFC 9068-style access tokens carry `typ: at+jwt` in the header, which you can require. The real fix is on the client: request an access token for `api://vaultpay-invoices/invoices.read`.

**Interviewer / CISO follow-up:** *Brijesh wants "Sign in with Google" for merchants. Where does that fit?*

**Answer:** Configure Google (and Apple, for iOS users) as an **identity provider in Entra External ID**. Google authenticates the merchant, External ID federates the result, and **External ID remains VaultPay's authorization server**, issuing VaultPay's own tokens with VaultPay's claims. The apps only ever trust External ID. That keeps one token format, one set of Conditional Access and fraud controls, and one place to block a merchant.

---

### Q11. What's the difference between scopes and roles? Which one should an API check?

**Short answer:** A **scope** (`scp` claim, a **delegated permission**) says what the **client application** may do **on the user's behalf**: "this web app may read invoices for Shobha". A **role** (`roles` claim, an **app role**) says what the **user or app** is: "Shobha is a `Merchant.Admin`", or "the reconciliation job holds `Ledger.Read.All`". The effective permission of a delegated call is the **intersection**: the client must have the scope *and* the user must have the right. An API should check **both** where relevant, and then still do object-level checks, because neither says *which* invoice.

**Full answer:**

```mermaid
flowchart TB
  Q["What can this request do?"] --> S["Scope in scp<br/>what the client app may do for the user"]
  Q --> R["Role in roles<br/>what the user or app is allowed to do"]
  S --> I["Effective permission<br/>scope AND role"]
  R --> I
  I --> O["Object check<br/>does this merchant own this invoice"]
  O --> D["Allow or deny"]
```

| | Scope (delegated permission) | App role |
|---|---|---|
| **Claim** | `scp` (space-separated string) | `roles` (array) |
| **Granted to** | A **client app**, by user or admin consent | A **user, group or app**, by assignment |
| **Answers** | "May this app act for the user here?" | "Is this principal allowed to do this function?" |
| **Present in client credentials tokens?** | No | Yes, as application permissions |
| **VaultPay example** | `invoices.read`, `payouts.request` | `Merchant.Admin`, `Merchant.Viewer`, `Staff.Support` |

An example of why you need both. The **expense-receipt scanner** is a third-party integration a merchant can connect. It gets the `invoices.read` scope only. Shobha is a `Merchant.Admin`, so she can approve payouts in VaultPay's own app. When she uses the scanner, its token carries `scp: invoices.read` and `roles: ["Merchant.Admin"]`. If the payouts API checked only roles, the scanner could approve payouts as Shobha. Checking the scope too stops it: the scanner was never granted `payouts.approve`.

```csharp
[Authorize]
[RequiredScope("payouts.approve")]          // the client was granted this
[HttpPost("/payouts/{id}/approve")]
public async Task<IActionResult> Approve(Guid id)
{
    if (!User.IsInRole("Merchant.Admin")) return Forbid();          // the user may do this
    var payout = await _payouts.GetForMerchantAsync(id, User.GetMerchantId()); // this object
    if (payout is null) return NotFound();
    // ...
}
```

**VaultPay's month-1 crisis** was the other direction: roles exploding. The team had created `Invoices.Read.Merchant123`-style roles per merchant, 212 of them, and tokens were bloating. Roles should describe **functions** (`Merchant.Admin`), not **objects** (merchant 123). Object access is data, checked in the service (Q1, and Chapter 3's RBAC, ABAC and ReBAC discussion).

> 🔗 **Deep dive:** [Chapter 3 · Entra ID, Entra External ID and authorisation models](#sec-entra-authz) covers app roles vs groups, token bloat and fine-grained authorisation.

**What great candidates add:**
- Scope names are coarse on purpose. Don't encode tenants or objects in them.
- Entra puts app permissions for daemons in `roles` as well, so a policy like "`invoices.read` scope **or** `Invoices.Read.All` app role" covers both user and daemon callers (`RequireScopeOrAppPermission` in Microsoft.Identity.Web).
- **Groups** are a directory concept; **app roles** are an application concept. Prefer app roles in tokens (Tier 2, Q27).

**Red flags:**
- "Scopes and roles are the same thing."
- Checking only the scope, so any user of a consented app can perform admin functions.
- Per-customer or per-object roles.

**Interviewer / CISO follow-up:** *A daemon calls the invoices API. Its token has no `scp`. Your API requires the `invoices.read` scope and returns 403. Is that a bug?*

**Answer:** It's a policy gap, not an API bug. Daemon tokens from client credentials carry **application permissions** in `roles`, never `scp`. If daemons legitimately need access, define an app role such as `Invoices.Read.All` with member type `Application`, grant it only to the specific daemon, and make the policy accept "scope or app permission". If they don't, the 403 is correct.

**Interviewer / CISO follow-up:** *Where should role-to-permission mapping live: in Entra or in the application?*

**Answer:** Keep Entra **coarse** (a handful of app roles describing job functions) and the application **fine** (what each role may do to which objects, and attribute rules such as "payout limit by merchant tier"). Putting fine-grained permissions in Entra bloats tokens and makes every change an identity change; putting roles only in the app loses Entra's assignment, access reviews and audit trail. VaultPay keeps 7 app roles in Entra and a policy table in the payouts service.

---

## Hashing, encryption and passwords

### Q12. What's the difference between hashing, encryption and encoding?

**Short answer:** **Encoding** (base64, URL encoding, UTF-8) changes the **representation** of data so it travels safely; it uses no key and anyone can reverse it, so it's **not security**. **Encryption** (AES-GCM, RSA-OAEP) makes data **unreadable without a key** and is **reversible** by the key holder; use it for data you need back. **Hashing** (SHA-256, or Argon2id for passwords) is a **one-way** fingerprint: you can't get the input back, the same input always gives the same output, and it's used for integrity checks and password verification. A **MAC** (HMAC-SHA256) is a keyed hash that also proves who made it.

**Full answer:**

```mermaid
flowchart LR
  IN["Input data"] --> EC["Encoding<br/>base64, no key"]
  IN --> EN["Encryption<br/>AES-GCM, needs a key"]
  IN --> HS["Hashing<br/>SHA-256, one way"]
  EC --> ECo["Anyone can decode"]
  EN --> ENo["Only key holders decrypt"]
  HS --> HSo["Nobody reverses it<br/>compare by re-hashing"]
```

| | Encoding | Encryption | Hashing | MAC / HMAC |
|---|---|---|---|---|
| **Goal** | Safe transport or storage format | Confidentiality | Integrity fingerprint, password verification | Integrity **and** authenticity |
| **Key?** | No | Yes | No (passwords add a salt) | Yes, a shared secret |
| **Reversible?** | Yes, by anyone | Yes, with the key | No | No |
| **Examples** | base64url in JWTs, URL encoding | AES-256-GCM, RSA-OAEP | SHA-256, SHA-3; Argon2id, bcrypt for passwords | HMAC-SHA256 for webhook signatures |
| **VaultPay use** | JWT segments, binary in JSON | Azure SQL TDE, Always Encrypted for bank details | File integrity, password storage | Signing outbound webhooks to merchants |

**Three VaultPay mix-ups from the month-5 pen test:**

1. **"Encrypted" API keys that were base64.** A legacy partner integration stored API keys "encrypted" in a config table. They were base64. The pen tester decoded them in a second.
2. **MD5 password hashes.** The legacy merchant table hashed passwords with **unsalted MD5**. MD5 is fast (billions per second on a GPU) and broken for collisions; unsalted means identical passwords share a hash and precomputed tables crack them instantly. Q13 covers the fix.
3. **SHA-256 for webhook signatures.** VaultPay signed webhooks as `SHA256(payload)`. Anyone can compute that; it proves nothing. The fix was **HMAC-SHA256** with a per-merchant secret, plus a timestamp in the signed content to stop replays.

```csharp
// Webhook signing: HMAC with a per-merchant secret, over timestamp + body
using var hmac = new HMACSHA256(merchantWebhookSecret);
var signed = Encoding.UTF8.GetBytes($"{timestamp}.{body}");
var signature = Convert.ToHexString(hmac.ComputeHash(signed));
// Receiver recomputes and compares with CryptographicOperations.FixedTimeEquals
```

> **Watch out!** Compare MACs and hashes with a **constant-time** comparison (`CryptographicOperations.FixedTimeEquals` in .NET). A normal string comparison returns early at the first different byte, and the timing difference can leak the correct value.

**What great candidates add:**
- General-purpose hashes (SHA-256) are designed to be **fast**; password hashes (Argon2id, bcrypt, scrypt, PBKDF2) are designed to be **slow and memory-hard**. Never use a fast hash for passwords.
- Encryption keys belong in **Key Vault** or Managed HSM, with **envelope encryption**: a data key encrypts the data, and a key-encryption key in the vault wraps the data key.
- "Hashing" a low-entropy value like a card number or phone number is not anonymisation; there are only so many possible inputs, so they can be brute-forced. Use tokenisation or keyed hashing.

**Red flags:**
- "We encrypt passwords so we can email them to users who forget."
- "Base64 encoded" used to mean "secured".
- Using MD5 or SHA-1 for anything security-relevant.

**Interviewer / CISO follow-up:** *Should passwords be encrypted or hashed? What about the merchant's bank account numbers?*

**Answer:** Passwords are **hashed** with a slow password-hashing function: you never need them back, only to verify them. Bank account numbers must be **encrypted**, because payouts need the real value. VaultPay uses Azure SQL **Always Encrypted** for the account-number column, with the column master key in Key Vault, so even a DBA with full database access sees ciphertext. For searching ("has this IBAN been used by another merchant?"), it stores an **HMAC** of the normalised IBAN alongside, keyed with a secret in Key Vault.

**Interviewer / CISO follow-up:** *What's a salt, and what's a pepper?*

**Answer:** A **salt** is a random value, unique per password, stored next to the hash. It makes identical passwords produce different hashes and makes precomputed (rainbow) tables useless. It's not secret. A **pepper** is a secret value shared across all hashes and stored **outside the database** (for VaultPay, in Key Vault), typically applied as an HMAC before or after hashing. If an attacker steals only the database, the pepper means they can't even start cracking. It's defence in depth, not a replacement for a slow hash.

---

### Q13. How should you store passwords in 2026? What do NIST and OWASP say?

**Short answer:** Ideally, **don't store them at all**: use Entra ID for staff and Entra External ID for customers, and move towards passkeys. If you must store them, use a slow, memory-hard, salted password hash: **Argon2id** first (OWASP minimum m = 19 MiB, t = 2, p = 1), with **scrypt**, **bcrypt** (cost at least 10, 72-byte input limit) or **PBKDF2-HMAC-SHA256** at 600,000 iterations (for FIPS) as alternatives. Follow **NIST SP 800-63B rev 4**: at least **15 characters** for a password used on its own (8 when it's part of MFA), allow at least 64, **no composition rules**, **no forced periodic changes**, and check every new password against a **blocklist** of known-compromised passwords.

**Full answer:**

**Why slow?** An attacker who steals the hash table can make guesses offline as fast as their hardware allows. MD5 runs at billions of guesses per second on one GPU. Argon2id at OWASP's minimum takes milliseconds per guess **and** 19 MiB of memory, which is what makes GPU and ASIC cracking expensive. You're making each guess cost the attacker what it costs you once at login.

| Algorithm | OWASP minimum (check the cheat sheet for current values) | Notes |
|---|---|---|
| **Argon2id** | m = 19 MiB, t = 2, p = 1 (or equivalents such as m = 46 MiB, t = 1) | First choice; memory-hard |
| **scrypt** | N = 2^17, r = 8, p = 1 | Memory-hard |
| **bcrypt** | Cost 10 or more | Truncates input at **72 bytes**; legacy systems only |
| **PBKDF2-HMAC-SHA256** | 600,000 iterations | When FIPS-140 compliance is required |
| MD5, SHA-1, SHA-256 alone | Never | Fast hashes; trivially cracked |

**NIST SP 800-63B rev 4** rules that surprise people:

| Rule | Why |
|---|---|
| Minimum **15** characters if the password is the only factor; **8** if it's used as part of MFA | Length beats complexity |
| Allow at least **64** characters, spaces and Unicode | Let people use passphrases |
| **No composition rules** ("one upper, one symbol") | They produce `Password1!` |
| **No periodic rotation**; force a change only on evidence of compromise | Forced rotation produces `Summer2026!` → `Autumn2026!` |
| **Blocklist check** against breached and common passwords | Stops the passwords attackers try first |

**VaultPay's month-5 finding:** a legacy merchant-portal table held **unsalted MD5** hashes for about 30,000 merchants who'd never migrated to Entra External ID. You can't re-hash an MD5 into Argon2id without the original password, so the migration had two parts:

```mermaid
sequenceDiagram
  participant M as Legacy merchant
  participant P as Legacy portal
  participant DB as Legacy users table
  participant X as Entra External ID
  Note over DB: Step 1, offline, wrap every MD5 hash, store Argon2id of the MD5 value and mark it wrapped
  M->>P: POST /login with email and password
  P->>DB: Load wrapped hash, salt and parameters
  P->>P: Argon2id of MD5 of password, constant time compare
  P->>X: Step 2, create the user in External ID via Graph, then delete the local record
  P-->>M: Redirect to External ID sign-in and passkey enrolment
  Note over DB: Step 3, after 90 days, force reset for the remainder, then drop the table
```

1. **Immediately**, wrap every MD5 hash: store `Argon2id(MD5(password), salt)`. Now a stolen table is as hard to crack as Argon2id, even before anyone logs in. (The MD5 inside is a pre-hash, not a weakness at this point.)
2. **On each login**, verify against the wrapped hash, then migrate the merchant into **Entra External ID** (a just-in-time migration; check the current External ID migration options), so VaultPay stops storing the password at all.
3. **After a deadline**, force a reset for anyone who didn't log in, and drop the table.

```csharp
// Shape only: Argon2id via a maintained library (for example Konscious.Security.Cryptography or libsodium bindings)
var argon2 = new Argon2id(Encoding.UTF8.GetBytes(password))
{
    Salt = RandomNumberGenerator.GetBytes(16),
    MemorySize = 19 * 1024,   // KiB, so 19 MiB
    Iterations = 2,
    DegreeOfParallelism = 1
};
byte[] hash = argon2.GetBytes(32);
// Store algorithm, parameters, salt and hash together, for example in PHC string format,
// so you can raise parameters later and re-hash on the next successful login.
```

> **Auditor's view:** PCI DSS v4.0.1 expects passwords to be rendered unreadable with strong cryptography, and its future-dated requirements (effective 31 March 2025) tightened authentication further. The QSA's first question on finding MD5 was not "which algorithm now?" but "how many accounts, and when will the old table be gone?" Have the number and the date.

**What great candidates add:**
- Store the **parameters with the hash** (PHC string format) so you can raise the cost over time and re-hash transparently at login.
- **bcrypt's 72-byte limit** means long passphrases are silently truncated; some teams pre-hash, but that has its own pitfalls (null bytes, encoding). Argon2id avoids the problem.
- Login endpoints need **rate limiting and credential-stuffing defences** too; a perfect hash doesn't stop online guessing.
- **Passkeys** (FIDO2/WebAuthn) remove the shared secret entirely and are phishing-resistant. Entra and Entra External ID support them; check the current docs for External ID passkey availability.

**Red flags:**
- "SHA-256 with a salt is fine."
- "We require passwords to change every 90 days and contain a symbol." (That's the old guidance NIST explicitly dropped.)
- Building your own password storage when an identity provider is available.

**Interviewer / CISO follow-up:** *Mukund asks: "Can we just force-reset all 30,000 merchants tonight?" What do you advise?*

**Answer:** Wrap the hashes tonight; that removes most of the risk immediately at zero user cost. A mass forced reset tomorrow triggers 30,000 reset emails, a support queue Brijesh will hear about, and a perfect phishing pretext ("VaultPay password reset required, click here"). Better: wrap now, migrate on login for 90 days with clear in-app messaging, then force-reset the tail. If there's evidence the table was **exfiltrated**, that changes: reset and notify immediately, because the risk is now active.

**Interviewer / CISO follow-up:** *How would you implement the NIST blocklist check without sending passwords to a third party?*

**Answer:** Use a **k-anonymity** range query: hash the candidate password with SHA-1, send only the first five hex characters to a breached-password service, get back all suffixes in that range, and compare locally. The service never sees the password or the full hash. For VaultPay's staff and merchants, **Entra Password Protection** in the workforce tenant does this for you, and External ID applies its own password policies (check the current docs for what it offers), which is another reason not to own password storage.

**Interviewer / CISO follow-up:** *Why does NIST now say 15 characters for single-factor but 8 with MFA?*

**Answer:** Because the password's job differs. Alone, it's the **only** barrier, so it must resist offline and online guessing on its own, and length is the cheapest way to get there. As one factor of MFA, a stolen or guessed password still doesn't get the attacker in, so a shorter minimum is acceptable. It's a nice interview point: the requirement depends on the **authentication context**, not just the password.

---

## Classic web risks

### Q14. What is XSS? Explain stored, reflected and DOM-based XSS, and how you prevent each.

**Short answer:** **Cross-site scripting** is when attacker-controlled data is interpreted as **code** in another user's browser, so the attacker's script runs with that user's session on your origin. **Stored** XSS is saved on the server and served to others (VaultPay's merchant notes). **Reflected** XSS bounces off a request parameter into the response. **DOM-based** XSS happens entirely in client-side JavaScript that writes untrusted data into a dangerous sink. Prevention: **context-aware output encoding** (which Angular and React do by default), never bypassing the framework's sanitiser, **sanitising** any HTML you must render, a strict **Content Security Policy**, and `HttpOnly` cookies so scripts can't read session tokens.

**Full answer:**

**VaultPay's month-5 finding:** merchants could add free-text **notes** to invoices, and support staff viewed them in the React admin tool. A component rendered notes with `dangerouslySetInnerHTML` "so merchants could use bold text". The pen tester saved a note containing a payload shaped like `<img src=x onerror="...">`. When a support engineer opened the invoice, the script ran **inside the admin tool's origin**, with the engineer's session.

```mermaid
sequenceDiagram
  participant A as Attacker merchant
  participant API as Invoices API
  participant DB as Notes table
  participant S as Support engineer browser
  A->>API: POST /invoices/7f3a/notes with a note containing an img tag and an onerror handler
  API->>DB: Store the note as is
  S->>API: GET /invoices/7f3a, admin tool loads the notes
  API-->>S: Note HTML returned
  S->>S: React renders it with dangerouslySetInnerHTML, the onerror script runs
  S->>API: Script calls admin APIs with the engineer's session cookie
  Note over S,API: Even with HttpOnly cookies, the script acts as the engineer
```

| Type | Where the payload lives | Typical sink | Main defence |
|---|---|---|---|
| **Stored** | Server database (notes, names, comments) | Server-rendered HTML or `innerHTML` in the SPA | Encode on output; sanitise allowed HTML |
| **Reflected** | The request (a query parameter, a form field) | Server template echoing the value | Encode on output; validate input |
| **DOM-based** | Client-side only (`location.hash`, `postMessage`) | `innerHTML`, `eval`, `document.write`, `setTimeout(string)` | Safe DOM APIs (`textContent`), Trusted Types |

**The fixes, in layers:**

1. **Let the framework encode.** React's `{note}` and Angular's `{{ note }}` encode by default. The bug lived in the one place someone opted out (`dangerouslySetInnerHTML` in React, `bypassSecurityTrustHtml` in Angular). Ban those in lint rules except in a reviewed wrapper.
2. **Sanitise if you must allow formatting.** Store notes as Markdown or plain text, and render through a vetted sanitiser (DOMPurify on the client, or a server-side HTML sanitiser with an allow-list of tags).
3. **Content Security Policy.** A nonce-based CSP with `'strict-dynamic'` and no `'unsafe-inline'` would have blocked the inline `onerror` handler. Tier 2, Q38.
4. **Limit what a successful XSS can steal.** Session cookies `HttpOnly` and no tokens in `localStorage`. This doesn't stop XSS from **acting** as the user, but it stops it from **exfiltrating** a long-lived credential.

```tsx
// VULNERABLE
<div dangerouslySetInnerHTML={{ __html: note.body }} />

// FIXED: plain text by default
<div className="note">{note.body}</div>

// Or, if formatting is a real requirement: sanitise with an allow-list
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(renderMarkdown(note.body)) }} />
```

> **Attacker's view:** support and admin tools are the best XSS targets in any company. They render customer-supplied data, their users have powerful sessions, and they're often built quickly by internal teams. VaultPay's admin tool could issue refunds.

> 🔗 **Frontend implementation:** framework-specific defences are in [React security](#react-security/h-how-it-works-in-plain-english) and [Angular: HTTP and security](#ng-http/h-how-it-works-in-plain-english). The OWASP context is in [Chapter 7](#sec-owasp-web-api).

**What great candidates add:**
- Encoding is **context-specific**: HTML body, HTML attribute, JavaScript string, URL and CSS each need different encoding. That's why you let the template engine do it rather than calling one "escape" function everywhere.
- `javascript:` URLs in `href` attributes are a classic bypass; validate URL schemes (Angular sanitises these; React warns).
- **Input validation** helps but isn't the defence: the same data may be safe in one context and dangerous in another.

**Red flags:**
- "We strip `<script>` tags from input." (Hundreds of other vectors exist.)
- "`HttpOnly` cookies prevent XSS." (They limit theft; they don't prevent execution.)
- Relying on a WAF alone.

**Interviewer / CISO follow-up:** *If the admin tool used a BFF with `HttpOnly` cookies, what could the XSS still do?*

**Answer:** Everything the engineer could do, **while the page is open**: the script calls the BFF from the same origin, the browser attaches the cookie, and the BFF can't tell the difference. That's why the BFF pattern is about **not leaking long-lived tokens**, not about preventing XSS. You still need encoding, sanitising, CSP, and for high-impact actions like refunds, step-up re-authentication or a second approver, which a script can't complete silently.

**Interviewer / CISO follow-up:** *Where should you encode: when data comes in, or when it goes out?*

**Answer:** **On output**, for the specific context it's being rendered into. Encoding on input corrupts data (the note shows up as `&lt;b&gt;` in the PDF export and the mobile app), double-encodes in some paths and misses others. Validate on input (length, type, allowed characters for structured fields), encode on output, and sanitise only where you deliberately allow HTML.

---

### Q15. What is CSRF, why does it work, and how do you prevent it?

**Short answer:** **Cross-site request forgery** tricks a user's browser into sending a state-changing request to a site where they're logged in; it works because browsers **automatically attach cookies** to requests to that site, even when the request comes from another site. Defences: **SameSite cookies** (`Lax` or `Strict`), **anti-forgery tokens** (synchroniser token or double-submit), checking the **`Origin`** header, requiring a **custom header** that forces a CORS preflight, and never changing state on `GET`. APIs that take bearer tokens only from the `Authorization` header aren't vulnerable to classic CSRF, because browsers don't add that header automatically.

**Full answer:**

**VaultPay's month-5 finding:** the legacy merchant portal had a cookie session and an endpoint `POST /settings/payout-account` that changed the bank account for payouts. The session cookie had no `SameSite` attribute set explicitly, the endpoint accepted form posts, and there was no anti-forgery token. A malicious page could auto-submit a hidden form to it.

```mermaid
sequenceDiagram
  participant V as Merchant browser, logged in to VaultPay
  participant EV as Attacker web page
  participant P as Legacy merchant portal
  V->>EV: Visit the attacker page from a phishing email
  EV-->>V: Page with a hidden auto-submitting form
  V->>P: POST /settings/payout-account with attacker IBAN, browser attaches the session cookie
  P->>P: Cookie valid, no anti-forgery token check
  P-->>V: 200 OK, payout account changed
  Note over V,P: The attacker never saw the cookie, the browser sent it for them
```

The pieces, and how each defence breaks the attack:

| Defence | How it works | Limits |
|---|---|---|
| **`SameSite=Lax`** (Chromium browsers treat an unset attribute as Lax; set it explicitly) | Cookie not sent on cross-site POSTs | Sent on top-level `GET` navigations; "same-site" includes sibling subdomains |
| **`SameSite=Strict`** | Cookie never sent cross-site | Users following a link from email arrive logged out |
| **Anti-forgery token** | A secret value in the form or a header that the attacker's page can't read | Must be on every state-changing request |
| **`Origin` / `Referer` check** | Reject state changes whose `Origin` isn't yours | Some proxies strip headers; use as an extra layer |
| **Custom header** (for example `X-CSRF: 1`) | Cross-site JavaScript can't add custom headers without a CORS preflight your server refuses | Works for XHR/fetch APIs, not HTML forms |
| **No state change on `GET`** | Removes the easiest vector | Basic hygiene |

In ASP.NET Core, antiforgery is built in:

```csharp
builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-XSRF-TOKEN";             // Angular's HttpClient sends this header
    o.Cookie.Name = "__Host-vp-xsrf";
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.Cookie.SameSite = SameSiteMode.Strict;
});

app.MapPost("/settings/payout-account", ChangePayoutAccount)
   .RequireAuthorization("Merchant.Admin");   // minimal APIs with form binding validate antiforgery by default in .NET 8+; check your binding
```

Plus the business control that would have saved the day anyway: changing the payout bank account requires **step-up MFA** and sends a confirmation to the merchant's registered email, with a 24-hour hold on payouts to a new account.

> **Aha!** CSRF and XSS are opposites in one way. CSRF abuses the fact that the browser sends your cookies **for** you. XSS runs code **inside** your origin, where same-origin protections don't help. Anti-CSRF tokens do nothing against XSS, because a script on your origin can read the token.

> 🔗 **Frontend implementation:** Angular's built-in XSRF support is in [Angular: HTTP and security](#ng-http/h-the-production-code).

**What great candidates add:**
- A **BFF with cookies** reintroduces CSRF risk that pure bearer-token APIs didn't have, so a BFF needs `SameSite` **and** a custom-header or anti-forgery check (Tier 2, Q22).
- `SameSite` is about **site** (registrable domain), not **origin**. `evil.vaultpay.example` (say, a forgotten marketing subdomain) is same-site with `app.vaultpay.example`. That's one reason the `__Host-` prefix and subdomain hygiene matter.
- The OAuth `state` parameter is CSRF protection for the login callback (Q7).

**Red flags:**
- "We use HTTPS, so CSRF isn't possible."
- "CORS blocks CSRF." (A simple form POST doesn't trigger CORS at all.)
- "We use POST, so we're fine."

**Interviewer / CISO follow-up:** *Your SPA sends a bearer token in the `Authorization` header. Do you need CSRF protection?*

**Answer:** Not for those API calls: a cross-site page can't make the browser attach your `Authorization` header, and reading the token would need XSS, which is a different problem. You still need it for any **cookie-authenticated** endpoint, including the BFF, the login callback (`state`) and any legacy form. Note what the trade really is: moving from cookies to bearer tokens in JavaScript swaps CSRF risk for **token-theft-by-XSS** risk. RFC 10017 prefers cookies plus a BFF, with CSRF defences.

**Interviewer / CISO follow-up:** *Why isn't `SameSite=Lax` alone enough?*

**Answer:** Three gaps. It allows cookies on top-level **GET** navigations, so any state-changing GET is still exposed. It treats all subdomains of the same registrable domain as same-site, so a compromised or taken-over subdomain can forge requests. And older clients or embedded webviews may not enforce it consistently. Keep `SameSite`, add a token or custom-header check on state changes, and check `Origin`.

---

### Q16. What is SQL injection, and how do you prevent it in .NET?

**Short answer:** **SQL injection** happens when untrusted input is concatenated into a SQL statement, so the input changes the **structure** of the query instead of being treated as data. The fix is **parameterised queries** everywhere (EF Core LINQ, `FromSqlInterpolated`, Dapper parameters, `SqlParameter`), allow-lists for things that can't be parameters (column names, sort order), a database identity with **least privilege**, and a WAF as defence in depth, never as the fix.

**Full answer:**

**VaultPay's finding** was in an old reporting endpoint that let merchants sort invoices:

```csharp
// VULNERABLE: input becomes SQL
var sql = $"SELECT * FROM Invoices WHERE MerchantId = '{merchantId}' ORDER BY {sortColumn}";
var rows = await connection.QueryAsync<Invoice>(sql);
```

A `sortColumn` value shaped like `Amount; DROP TABLE ...` or a `UNION SELECT` would change the statement. The pen tester used a harmless time-delay payload to prove it.

```mermaid
flowchart TB
  IN["User input<br/>sortColumn"] --> C{"Concatenated into SQL?"}
  C -->|"yes"| P["Parser sees attacker text as SQL"]
  P --> X["Query structure changed<br/>data read or modified"]
  C -->|"no, parameter"| PR["Parser compiles query first"]
  PR --> D["Input bound as data only"]
  D --> OK["Structure cannot change"]
```

The fixes:

```csharp
// FIXED: parameters for values, an allow-list for identifiers
var allowed = new Dictionary<string, string>
{
    ["date"] = "IssuedAt", ["amount"] = "Amount", ["status"] = "Status"
};
if (!allowed.TryGetValue(sortKey, out var column)) return BadRequest();

var sql = $"SELECT Id, Amount, Status, IssuedAt FROM Invoices WHERE MerchantId = @merchantId ORDER BY {column}";
var rows = await connection.QueryAsync<Invoice>(sql, new { merchantId });

// EF Core: LINQ is parameterised. FromSqlInterpolated turns {merchantId} into a parameter.
var invoices = await db.Invoices
    .FromSqlInterpolated($"SELECT * FROM Invoices WHERE MerchantId = {merchantId}")
    .ToListAsync();
// DANGER: FromSqlRaw with string concatenation is exactly as unsafe as the first example.
```

Defence in depth for the blast radius:

| Layer | VaultPay control |
|---|---|
| **Code** | Parameterised queries, allow-listed identifiers, a Roslyn analyser and code-review rule banning `FromSqlRaw` with concatenation |
| **Identity** | The reporting service connects with its **managed identity** (Microsoft Entra authentication to Azure SQL) as a contained user with `SELECT` on the reporting views only |
| **Database** | Row-Level Security by `MerchantId`; no `db_owner` for apps |
| **Edge** | Azure Front Door WAF with the Default Rule Set (DRS 2.2) to catch obvious payloads |
| **Detection** | Defender for SQL alerts on injection-like patterns |

**What great candidates add:**
- Stored procedures **aren't automatically safe**: one that builds dynamic SQL with `EXEC(@sql)` from parameters is still injectable. Use `sp_executesql` with parameters.
- The same class of bug exists in **NoSQL** (operator injection in Mongo-style queries), **LDAP**, **OS commands** and **LLM prompts**. The principle, "keep data out of the code channel", is general. Chapter 8 covers prompt injection.
- Errors that echo SQL messages to the client make exploitation easier; return a generic error with a correlation ID.

**Red flags:**
- "We escape single quotes."
- "Our ORM makes injection impossible." (Until someone uses a raw-SQL API.)
- "The WAF blocks SQL injection."

**Interviewer / CISO follow-up:** *A team says "we validate input with a regex, so we don't need parameters". What do you say?*

**Answer:** Validation is useful (reject a `sortKey` that isn't one of three words), but it's not a substitute, because it's easy to get wrong, it has to be correct in every place forever, and attackers are better at encodings than regexes are. Parameters make injection **structurally** impossible for values; allow-lists do the same for identifiers. Keep validation as an extra layer.

**Interviewer / CISO follow-up:** *Why does the database identity matter if the code is fixed?*

**Answer:** Because the code won't stay fixed forever: the next endpoint, the next contractor, the next raw query. If the reporting service's identity can only `SELECT` from reporting views, and RLS limits rows by merchant, an injection bug becomes a nuisance instead of a breach. And with a managed identity there's no SQL password in a connection string to leak, which also closes Keshav's month-2 class of incident.

---

### Q17. What is CORS? Does it protect your API?

**Short answer:** **CORS (Cross-Origin Resource Sharing)** is a browser mechanism that lets a server **relax** the **same-origin policy** for specific origins: it decides whether JavaScript on `https://app.vaultpay.example` may **read** responses from `https://api.vaultpay.example`. It's not an access-control mechanism for your API: it doesn't stop `curl`, scripts, servers or attackers from calling you, and simple requests are still **sent** even when the browser blocks reading the response. The dangerous misconfiguration is **reflecting any `Origin` with `Access-Control-Allow-Credentials: true`**, which lets any website read authenticated responses as the user.

**Full answer:**

**Same-origin policy** first: by default, a script from one origin (scheme + host + port) can send many requests to another origin, but can't **read** the responses. CORS lets a server say "these origins may read my responses".

For "non-simple" requests (custom headers like `Authorization`, JSON bodies, methods other than GET/POST/HEAD), the browser first sends a **preflight**:

```mermaid
sequenceDiagram
  participant B as Browser on app.vaultpay.example
  participant API as api.vaultpay.example
  B->>API: OPTIONS /invoices with Origin app.vaultpay.example, Access-Control-Request-Method GET, Access-Control-Request-Headers authorization
  API-->>B: 204 with Access-Control-Allow-Origin https://app.vaultpay.example, Allow-Methods GET, Allow-Headers authorization, Max-Age 600
  B->>API: GET /invoices with Origin and Authorization headers
  API-->>B: 200 with Access-Control-Allow-Origin https://app.vaultpay.example
  B->>B: Origin allowed, let the script read the response
```

**VaultPay's month-5 finding:** the merchant API's CORS middleware was configured to **reflect** whatever `Origin` the request sent, with credentials allowed, "because the wildcard `*` didn't work with cookies". Browsers refuse `Access-Control-Allow-Origin: *` together with credentials, so a developer "fixed" it by echoing the origin back. Net effect: any website a logged-in merchant visited could read that merchant's invoices through the browser.

```csharp
// VULNERABLE: reflects any origin, with credentials
policy.SetIsOriginAllowed(_ => true).AllowCredentials().AllowAnyHeader().AllowAnyMethod();

// FIXED: explicit allow-list
builder.Services.AddCors(o => o.AddPolicy("web", p => p
    .WithOrigins("https://app.vaultpay.example", "https://admin.vaultpay.example")
    .WithMethods("GET", "POST", "PATCH")
    .WithHeaders("authorization", "content-type", "x-csrf")
    .AllowCredentials()));
```

| Misconception | Reality |
|---|---|
| "CORS protects our API from attackers" | Only browsers enforce it. `curl` ignores it. Your API still needs authentication and authorisation. |
| "CORS prevents CSRF" | A simple form POST is sent without preflight; CORS only blocks **reading** the response. |
| "`*` is fine for a public API" | It is, **without credentials**, for genuinely public data. |
| "Reflecting the Origin is the same as an allow-list" | It's the same as `*` with credentials, which browsers deliberately forbid. |

> **Attacker's view:** a reflected-origin CORS policy with credentials turns every authenticated GET into a data-exfiltration endpoint. All the attacker needs is for a logged-in user to visit one page.

**What great candidates add:**
- With a **BFF on the same origin** as the SPA, you often don't need CORS at all: the browser calls `app.vaultpay.example/api/...`, and the BFF calls the APIs server-side.
- Watch for `null` origin allowances (sandboxed iframes and some redirects send `Origin: null`) and sloppy suffix matching (`endsWith("vaultpay.example")` also matches `evilvaultpay.example`).
- CORS can be set in two places on Azure (App Service platform CORS and your app's middleware); configure one, or they'll fight.

**Red flags:**
- "We enabled CORS for security."
- Allowing all origins with credentials.
- Thinking a blocked CORS response means the request didn't reach the server.

**Interviewer / CISO follow-up:** *The browser blocked a cross-origin POST because of CORS. Did the server process it?*

**Answer:** Possibly yes. For a **simple** request (form-encoded POST, no custom headers), there's no preflight: the browser sends it, the server processes it, and only **reading** the response is blocked. That's why CSRF defences are separate. For a **preflighted** request, the actual request isn't sent if the preflight fails. Never rely on CORS to stop state changes.

**Interviewer / CISO follow-up:** *Where would you configure CORS in VaultPay's stack: Front Door, API Management or the app?*

**Answer:** In **one** place, as close to the API's owner as makes sense. VaultPay uses the `cors` policy in **Azure API Management** for the public merchant API (one allow-list, version-controlled with the API definitions) and none at all for the web app, which goes through its same-origin BFF. Front Door passes headers through; duplicating CORS rules in several layers produces conflicting headers that browsers reject.

---

### Q18. What happens during an HTTPS connection? What does TLS actually protect?

**Short answer:** TLS gives you three things: **confidentiality** (encryption), **integrity** (tampering is detected) and **server authentication** (the certificate proves you're talking to `api.vaultpay.example`). In a **TLS 1.3** handshake, the client sends supported cipher suites and a key share, the server replies with its key share and its **certificate**, signed by a trusted CA, plus a signature proving it holds the private key; both derive session keys with **ephemeral Diffie-Hellman** (so past sessions stay safe if the key later leaks: forward secrecy), and application data flows after one round trip. TLS protects data **in transit** only; it says nothing about who the **user** is or what they may do.

**Full answer:**

```mermaid
sequenceDiagram
  participant C as Merchant browser
  participant FD as Azure Front Door edge
  C->>FD: ClientHello with TLS 1.3, cipher suites, key share, SNI api.vaultpay.example, ALPN h2
  FD-->>C: ServerHello with key share
  FD-->>C: Encrypted, certificate chain for api.vaultpay.example
  FD-->>C: CertificateVerify, signature with the certificate private key
  FD-->>C: Finished
  C->>C: Validate chain to a trusted root, host name, expiry, revocation, then check the signature
  C->>FD: Finished
  C->>FD: GET /invoices, encrypted with the derived session keys
  FD-->>C: 200 OK, encrypted
```

What each part does:

| Step | Purpose |
|---|---|
| **SNI** (Server Name Indication) | Tells the server which host's certificate to present (one IP, many domains) |
| **Key share / ECDHE** | Both sides derive the same secret without ever sending it; new keys every session, hence **forward secrecy** |
| **Certificate chain** | Binds the public key to the host name, vouched for by a CA the client trusts |
| **CertificateVerify** | Proves the server holds the matching **private key** (a stolen certificate alone is useless) |
| **Finished** | Both sides confirm the handshake wasn't tampered with |
| **AEAD ciphers** (AES-GCM, ChaCha20-Poly1305) | Encrypt and integrity-protect every record |

**What TLS doesn't protect:** the data at either end (a compromised server reads everything), the **metadata** (the IP addresses, and the host name in SNI unless Encrypted Client Hello is used), what the authenticated **user** may do, or traffic after TLS is **terminated**. That last one matters at VaultPay.

**VaultPay's month-3 crisis** (Chapter 5): TLS terminated at the old Application Gateway, and traffic to the backends ran as **plain HTTP** across a flat VNet, "because it's internal". The fix was end-to-end encryption: Front Door terminates the client TLS, **re-encrypts** to the origin over Private Link (Front Door Premium; check which origin types support it), and services talk HTTPS internally, with HSTS on every public host.

```mermaid
flowchart LR
  C["Merchant browser"] -->|"TLS 1.3"| FD["Azure Front Door<br/>WAF DRS 2.2"]
  FD -->|"TLS again, Private Link"| AG["Application Gateway"]
  AG -->|"TLS"| API["Invoices API"]
  API -->|"TLS, Entra auth"| SQL["Azure SQL<br/>Private Endpoint"]
```

```http
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
```

> **Auditor's view:** PCI DSS v4.0.1 requires strong cryptography for cardholder data over open, public networks and an inventory of trusted keys and certificates. Usha's evidence pack includes the TLS policy on Front Door and APIM (TLS 1.2 minimum, 1.3 preferred), the certificate inventory in Key Vault with expiry alerts, and the HSTS configuration.

> 🔗 **Deep dive:** [Chapter 5 · Zero Trust network and application architecture](#sec-zero-trust) covers private endpoints, WAF and mTLS. The edge options are in [Azure: global and regional load balancing](#az-load-balancing), and the request path from DNS to TLS is in [System Design Q1](#sd-interview-tier1).

**What great candidates add:**
- **HSTS** stops the first-request downgrade (`http://` to an attacker's proxy); **preload** protects even the first visit.
- **mTLS** adds **client** certificates, so the server authenticates the client too. Useful for partner B2B APIs; often overkill between your own services when managed identity and Entra tokens already authenticate them.
- Certificate **lifetimes are shrinking** across the public CA ecosystem, so automate renewal (Front Door managed certificates, Key Vault auto-renewal with an integrated CA). Check the current CA/Browser Forum timeline.
- TLS 1.0 and 1.1 are retired across Azure services; set minimum TLS 1.2 explicitly on every resource that has the setting (check the current docs per service).

**Red flags:**
- "HTTPS means the site is safe." (It means the connection is private and you reached the right host.)
- "We terminate TLS at the load balancer, so internal traffic doesn't need it."
- Disabling certificate validation in an `HttpClient` to "fix" a dev error and shipping it.

**Interviewer / CISO follow-up:** *A developer's `HttpClient` throws a certificate error calling a partner, and they set `ServerCertificateCustomValidationCallback` to return true. Why is that a critical finding?*

**Answer:** It turns TLS into encryption **to whoever answers**: any attacker in the network path can present any certificate and read or modify everything, including bearer tokens and payout instructions. Integrity and server authentication are gone. Fix the actual cause (a missing intermediate, a private CA that needs to be trusted explicitly, or a wrong host name), add a CI rule that flags that callback, and treat any token that crossed that connection as potentially exposed.

**Interviewer / CISO follow-up:** *What's forward secrecy, and why does it matter for a breach?*

**Answer:** Session keys come from **ephemeral** Diffie-Hellman exchanges, so they're never derivable from the server's long-term private key. If an attacker records encrypted traffic today and steals the certificate key next year, they still can't decrypt the recording. TLS 1.3 makes forward secrecy mandatory. For a payments company, it means a future key compromise doesn't retroactively expose years of transactions.

**Interviewer / CISO follow-up:** *When would you choose mTLS between VaultPay's services over Entra tokens?*

**Answer:** Rarely. Inside Azure, **managed identities and Entra tokens** already give each service a verifiable identity, with per-API authorisation and no certificates to rotate; mTLS adds a certificate lifecycle for little extra value. Choose mTLS for **external partners** whose systems can't do OAuth well, for regulatory requirements that explicitly name it, or as a transport-layer control in a service mesh (covered later in the Kubernetes track). Even then, keep tokens for authorisation: mTLS tells you **which service** is calling, not **which user** it's acting for.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Authn or authz: checking the invoice belongs to the merchant? | Authz, object level. |
| Is a JWT encrypted? | Usually not: it's signed (JWS). Anyone can read it. |
| Which key verifies an RS256 signature? | The issuer's **public** key, from its JWKS. |
| Who is the audience of an ID token? | The client app. |
| Who is the audience of an access token? | The API. |
| Which grant for a daemon? | Client credentials, with a managed identity or federated credential. |
| Implicit grant status? | RFC 9700: SHOULD NOT be used. |
| ROPC status? | RFC 9700: MUST NOT be used. |
| Is OAuth 2.1 an RFC? | No, still an Internet-Draft. |
| Current browser-apps guidance? | RFC 10017 (BCP 212, August 2026): BFF first. |
| `scp` vs `roles`? | Delegated scopes for the client vs app roles for the user or app. |
| Base64 is…? | Encoding. Not security. |
| First-choice password hash? | Argon2id, m = 19 MiB, t = 2, p = 1 minimum. |
| NIST minimum for a single-factor password? | 15 characters (8 as part of MFA); no composition rules. |
| Does `HttpOnly` prevent XSS? | No. It stops scripts reading the cookie. |
| Does CORS stop CSRF? | No. |
| What does Chrome assume when `SameSite` is unset? | `Lax`, but other browsers may not, so always set it explicitly. |
| Does CORS stop `curl`? | No. Only browsers enforce it. |
| What gives TLS forward secrecy? | Ephemeral (EC)DHE key exchange. |
| 401 or 403 for "valid token, wrong role"? | 403. |

## Where to go next

- [Tier 2](#sec-interview-tier2): PKCE, native apps, token storage, the BFF token handler, refresh token rotation, On-Behalf-Of, Entra and External ID, multi-tenant `tid` validation, Conditional Access and CAE, managed identity, workload identity federation, Key Vault, BOLA, BFLA, SSRF, JWT validation pitfalls, CSP, rate limiting and STRIDE.
- [Tier 3](#sec-interview-tier3): principal and architect scenarios.
- [Cheat sheet and OAuth flow decision matrix](#sec-cheatsheet).
- Chapters: [tokens](#sec-tokens), [OAuth flows](#sec-oauth-flows), [Entra and authorisation](#sec-entra-authz), [eliminating secrets](#sec-managed-identity), [Zero Trust](#sec-zero-trust), [threat modelling](#sec-threat-modeling), [OWASP web and API](#sec-owasp-web-api), [OWASP for LLMs](#sec-owasp-llm), [secure SDLC](#sec-devsecops).
- Related tracks: [Services: security, secrets and governance](#services-security), [Services: gateways](#services-gateways), [Design Patterns: gatekeeper and federated identity](#dp-ops-security).

## Sources

- RFC 6749, The OAuth 2.0 Authorization Framework: https://datatracker.ietf.org/doc/html/rfc6749
- RFC 9700, OAuth 2.0 Security Best Current Practice (January 2025): https://www.rfc-editor.org/rfc/rfc9700
- RFC 10017, OAuth 2.0 for Browser-Based Applications (BCP 212, August 2026): https://www.rfc-editor.org/info/rfc10017
- OAuth 2.1 Internet-Draft (not an RFC): https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/
- RFC 7636, PKCE: https://www.rfc-editor.org/rfc/rfc7636
- RFC 7519 (JWT), RFC 7515 (JWS), RFC 7516 (JWE): https://datatracker.ietf.org/doc/html/rfc7519
- RFC 9068, JWT profile for OAuth 2.0 access tokens: https://www.rfc-editor.org/rfc/rfc9068
- RFC 7662, Token introspection: https://datatracker.ietf.org/doc/html/rfc7662
- OpenID Connect Core 1.0: https://openid.net/specs/openid-connect-core-1_0.html
- Microsoft identity platform, access tokens, ID tokens and refresh tokens: https://learn.microsoft.com/entra/identity-platform/access-tokens
- Microsoft identity platform, client credentials flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-client-creds-grant-flow
- Microsoft.Identity.Web: https://learn.microsoft.com/entra/msal/dotnet/microsoft-identity-web/ and https://www.nuget.org/packages/Microsoft.Identity.Web
- NIST SP 800-63B rev 4: https://pages.nist.gov/800-63-4/sp800-63b.html
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP Cross Site Scripting Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- OWASP CSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP SQL Injection Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP Top 10:2025: https://top10.owasp.org/2025/0x00_2025-Introduction
- MDN, Cross-Origin Resource Sharing: https://developer.mozilla.org/docs/Web/HTTP/CORS
- RFC 8446, TLS 1.3: https://www.rfc-editor.org/rfc/rfc8446
- PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- ASP.NET Core antiforgery and CORS: https://learn.microsoft.com/aspnet/core/security/anti-request-forgery and https://learn.microsoft.com/aspnet/core/security/cors
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
