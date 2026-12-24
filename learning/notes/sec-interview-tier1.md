---
title: Interview bank · Tier 1, OAuth, JWTs, hashing and OWASP basics
track: Security and Identity
date: 2026-12-02
summary: Eighteen foundation security and identity questions, from authentication vs authorisation and JWT anatomy to OAuth roles, the authorization code flow, password storage, XSS, CSRF, SQL injection, CORS and TLS, each with a short answer, a full VaultPay answer, red flags and CISO-style follow-ups.
---

"What's a token?" You use one a hundred times a day. Now say it in one sentence, while somebody looks at you and waits. After this page, you can give a short, exact answer to eighteen basic questions about security and identity. And you're ready for the question that comes after it.

## Learning objectives

After reading this page, you'll be able to:

- Explain authentication, authorisation, sessions and tokens
- Describe how a JWT is built and checked
- Explain the main OAuth 2.0 and OpenID Connect ideas
- Store passwords safely
- Explain and prevent XSS, CSRF and SQL injection

## In short

This is part 1 of the Security and Identity interview bank: **Q1–Q18, the basics**. Almost every interview for a security architect, identity engineer or senior backend role starts with these:

- What is the difference between authentication and authorisation?
- What is inside a JWT (a signed token)?
- Why does "the token decoded fine in jwt.io" prove nothing?
- Which OAuth flow should a client use?
- Why should nobody use the implicit flow any more?
- How should you store a password in 2026?
- How do XSS, CSRF, SQL injection, CORS and TLS really work?

Every answer uses **VaultPay** as the example. It is the fintech (financial technology company) that you joined as principal (most senior) security and identity architect. It sells payments and expense management to SMEs (small and medium businesses).

It runs an Angular web app, React admin tools, iOS and Android apps and 20 .NET microservices on Azure. It is preparing for **SOC 2 Type II** and **PCI DSS** audits after three bad incidents:

- Amit put a connection string (a database password line) into Git.
- Anjali's invoices API had a BOLA leak (users could read other users' records).
- Nobody could draw the identity setup on a whiteboard.

Each question shows how a strong candidate explains how it works, where the trap is and how to fix it.

> **Aha!** Tier 1 questions are not "easy" questions. They are the *minimum* you must know. An interviewer may hear "the JWT is encrypted, so it's safe to put the merchant's bank details in it". Or they may hear "we use CORS to stop attackers calling our API". Then they will trust all your later answers less.

## How to use this bank

### How answers are scored

At this level, interviewers do not check whether you can repeat an RFC (an internet standard document). They listen for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | You use exact words: "signed, not encrypted", "the audience is the API, not the client", "encoding is not security". |
| **Mechanism** | You can describe the HTTP requests and responses step by step, not only name the flow. |
| **Attacker's view** | You say what an attacker would do with the weak point before you describe the fix. |
| **Trade-offs** | You know when a control is too much and when it is the minimum. |
| **Platform mapping** | You name the real Entra, ASP.NET Core or Azure setting you would use, and say when things often change. |

For example, "we encrypt passwords" and "we hash passwords" sound almost alike. The second one is right, and the first one starts a long talk that you don't want.

### The answer framework

Use the same five steps for almost every question:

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

Keep the [security and identity cheat sheet](#sec-cheatsheet) open next to this page. Its table of OAuth flow choices answers half of the OAuth questions here. For the story behind every answer, start with [the VaultPay story](#sec-story).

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

> **Try this yourself:** cover the full answer, read only the question, and answer aloud with a timer. Aim for 30 seconds for the short answer and 3 minutes for the full one. Then answer the CISO (head of security) follow-up questions before you read their answers. That is how the real interview sounds.

---

## Identity and token basics

### Q1. What's the difference between authentication and authorisation? Give an example where getting them confused caused a breach.

> **The idea:** One question is who you are, and the other is what you may do. Passing the first says nothing about the second, so check access on every request and object.

**Short answer:** **Authentication (authn)** answers "who are you?" and proves it, with a password plus MFA, a passkey, a certificate or a signed token. **Authorisation (authz)** answers "what are you allowed to do, to *which* thing, right now?" Authentication happens once per session or token.

Authorisation must happen on **every request and every object**. The classic breach is an API that checks identity perfectly and then forgets to check permission. VaultPay's BOLA leak was like this: any signed-in merchant could read any other merchant's invoice by changing an ID.

**Full answer:**

*"So a signed-in merchant is safe to serve?"* asks the interviewer.

*"I know who they are,"* says the candidate. *"I don't know yet if this invoice is theirs."*

Think of a hotel. The front desk checks your passport and gives you a key card. That is **authentication**.

The key card opens room 412 but not room 413, and the gym but not the kitchen. That is **authorisation**. A hotel may check passports very well but give key cards that open every door.

It is only "secure" in the way VaultPay's invoices API was.

Here is what Anjali's team released:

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

The `[Authorize]` attribute did its job: it rejected callers with no sign-in and expired tokens. But nothing asked "does the caller's merchant **own** this invoice?" So a merchant who changed `invoiceId` in the URL got another merchant's invoice. Authentication passed. Authorisation never ran.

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

The fix puts the ownership check inside the database query. So the wrong data never leaves the database:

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

The levels of authorisation, from broad to detailed:

| Layer | Question it answers | VaultPay example |
|---|---|---|
| **Coarse (scope)** | May this client call this API at all, for the user? | `invoices.read` scope in the token |
| **Role or function** | May this *kind* of user do this action? | Only `Merchant.Admin` can approve payouts |
| **Object** | May this user touch *this exact* record? | Invoice `7f3a` belongs to the caller's merchant |
| **Field** | Can they see or change this property? | Only staff see `riskScore`; nobody can PATCH (partly update) `kycStatus` |
| **Context** | Is it allowed *now, from here*? | A payout above £10,000 needs a new MFA and a company-approved device |

> **Attacker's view:** authentication bugs are hard to find and get fixed quickly. Authorisation bugs are everywhere, because every endpoint needs its own check and the framework cannot write it for you. An attacker with one real account just tries one ID after another.

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) for the token side. See [Chapter 3](#sec-entra-authz) for RBAC, ABAC and ReBAC models (permission by role, attributes or relationship), and [Chapter 7](#sec-owasp-web-api) for the full BOLA story.

**What great candidates add:**
- Authentication is a **solved problem that you should buy, not build** (Entra ID, Entra External ID). Authorisation is **your** problem, because only your code knows who owns an invoice.
- **401 vs 403**: 401 means "I don't know who you are" (authentication failed). 403 means "I know who you are and the answer is no" (authorisation failed). When access to one record is denied, many teams return **404** (not found), so they do not confirm that the record exists.
- OAuth is a protocol for passing on permission, not for proving identity. OpenID Connect adds identity on top (Q10).

**Red flags:**
- "We use OAuth, so authorisation is handled."
- "The user can only see their own invoice IDs in the UI, so they can't request others."
- Treating `[Authorize]` as a permission check, when it is only a sign-in gate.

**Interviewer / CISO follow-up:** *Where should the object-level authorisation check live: in the API gateway, in the controller, or in the database?*

**Answer:** Not in the gateway (the front door service). Azure API Management can check the token, the scope and broad roles. But it does not know that invoice `7f3a` belongs to merchant B, and you do not want it to.

The check belongs **in the service that owns the data**, as close to the data as possible:

- a tenant filter in the query (EF Core global query filters on `MerchantId` are a good safety net);
- resource-based authorisation (`IAuthorizationService.AuthorizeAsync(User, invoice, "InvoiceOwner")`) for more detailed rules.

For extra depth, add Row-Level Security (the database hides other tenants' rows) in Azure SQL, using a session context value. Then a forgotten `Where` clause still cannot leak across merchants. So: gateway for broad checks, service for each record, database as a safety net.

**Interviewer / CISO follow-up:** *Would switching invoice IDs from sequential integers to GUIDs have fixed the BOLA bug?*

**Answer:** No. It makes **guessing** harder, but IDs leak all the time: in emails, URLs, logs, support tickets, browser history and other API answers. An ID that is hard to guess only slows an attacker.

It is not a permission check. Keep GUIDs (they are good practice and stop someone listing records one by one), but the ownership check is what really fixes it. The pen tester (hired attacker) who found Anjali's bug used an invoice ID copied from a shared PDF.

**Interviewer / CISO follow-up:** *How would you prove to the PCI QSA that this class of bug is fixed everywhere, not just on one endpoint?*

**Answer:** Three pieces of evidence.

1. A **pattern**: every service that owns data uses the shared tenant-limited repository and the global query filter. An architecture test fails the build if a `DbContext` entity has no filter.
2. **Automatic permission tests** in CI: for every endpoint, call it as merchant A with merchant B's object IDs and expect 404.
3. **Detection while running**: log every 403 and 404 on record addresses with the caller's merchant ID. Raise an alert when one caller tries many different IDs that are not theirs.

Rekha keeps the test reports and alert history as audit evidence for the period.

---

### Q2. Sessions vs tokens: what's the difference, and when would you choose each?

> **The idea:** The difference is where the facts live. A session keeps them on the server, while a self-contained token carries them with it.

**Short answer:** A **session** is data kept on the server. The server stores "session 8c1e belongs to Meera, signed in at 09:02". It gives the browser only a random **session ID** with no meaning, in a cookie.

A **self-contained token** (usually a JWT) carries the claims (facts about the user) itself, signed by the issuer. Any service with the public key can check it **without looking anything up**.

Sessions are easy to cancel and keep secrets off the client. Tokens work across many services and domains, but are hard to cancel before they expire. Browsers talking to their own backend should use **sessions in secure cookies**. APIs called by other services and native apps (installed apps) use **tokens**.

**Full answer:**

The difference is where the true state is kept.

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
| **Validation** | Look up the ID on every request | Check signature and claims locally |
| **Revocation** (cancelling) | Delete the session row: at once | Hard: valid until `exp` (expiry time) unless you add a block list or check state |
| **Size** | Tiny cookie | Hundreds of bytes to a few KB |
| **Across services and domains** | Awkward: every service needs the session store | Natural: any service with the issuer's keys can check it |
| **What leaks if stolen** | A session ID that the server can cancel | A bearer token (whoever holds it can use it), valid until it expires |
| **Typical client** | Browser to its own backend | Native app, service to service, outside API callers |

**VaultPay's week-1 crisis** shows this choice going wrong. The old admin tool made its own JWTs that lasted **30 days**. A support engineer left, and Sanjay asked Vivek to "log her out everywhere".

There was nothing to delete. The token was valid, signed and self-contained. Every service would accept it for three more weeks.

Turning off the account did not help, because nothing checked the account on each request.

The fixes, in the order you would apply them:

1. **Short access tokens** so the time for damage is small. Entra gives them a default lifetime of about an hour, changed randomly (check the current docs).
2. **Refresh tokens** (used to get new access tokens) kept on the server or rotated (replaced on each use; Q5, and Tier 2). The account **is** checked when they are used: a disabled user cannot refresh.
3. **Continuous Access Evaluation** where supported. Important events such as "user disabled" then reach the APIs quickly (Tier 2).
4. For the browser: a **BFF (backend for frontend) with a server-side session**, so the browser never holds a token at all.

```mermaid
stateDiagram-v2
  [*] --> Issued: user signs in
  Issued --> Valid: signature and claims check out
  Valid --> Expired: exp reached
  Valid --> StillValid: account disabled, but nobody checks
  StillValid --> Expired: exp reached, 30 days later
  Expired --> [*]
```

> **Aha!** "Stateless JWTs" (no server data) are stateless only for a while. Then your auditor asks "how do you remove access within 15 minutes of someone leaving?" Now you need one of two things. Short lifetimes plus a refresh that keeps state, or a cancellation check. You have built a session again. That is fine. Just do it on purpose.

> 🔗 **Frontend implementation:** cookie sessions with Angular's HTTP client are in [Angular: HTTP, interceptors and security](#ng-http/h-how-it-works-in-plain-english). The React BFF version is in [React security](#react-security/h-how-it-works-in-plain-english).

**What great candidates add:**
- A cookie is only a way to **carry** something. You can put a JWT in a cookie, and you can put a random reference token in an `Authorization` header. The real question is "self-contained or reference?"
- **Reference (opaque) tokens** with introspection (the API asks the issuer about the token, RFC 7662) are a middle choice. To the API, they behave like sessions.
- Session cookies must be `HttpOnly` (scripts cannot read them), `Secure` (HTTPS only), and `SameSite=Lax` or `Strict` (limits sending from other sites). Ideally they use the `__Host-` prefix, so they are tied to one host and path `/`.

**Red flags:**
- "JWTs are more secure than sessions." (They're differently secure.)
- Storing a long-lived JWT in `localStorage` (browser storage that scripts can read) for your own web app "because sessions don't scale". Redis session stores handle millions of users.
- No answer to "how do you cancel it?"

**Interviewer / CISO follow-up:** *Meera says, "Let's just add a token block list checked on every request." Good idea?*

**Answer:** It works, but understand what you pay:

- a lookup over the network on every request (Redis, a few hundred microseconds);
- a new single point of failure (if it is down, do you allow or block?);
- a list you must copy to every region.

For VaultPay, a better default is short access tokens (about an hour or less) plus refresh tokens you can cancel. Use a block list **only** for high-value actions such as payouts. Key it on the token's `jti` (token ID), or on the user's `oid` plus a "cancelled after" time.

That is a small, targeted check where the risk needs it, not a cost on every call.

**Interviewer / CISO follow-up:** *Your sessions live in Redis. What happens when Redis is down?*

**Answer:** Everyone is signed out. Or, if the code is badly written, the app lets everyone in. Use Azure Managed Redis (or Azure Cache for Redis) with zone redundancy (copies in several data centres). Treat a session store failure as "not signed in", never as "signed in". Keep session data small so restoring is quick.

Another option: ASP.NET Core can keep the session in an **encrypted, signed cookie** (the default cookie authentication handler), which needs no store at all. Then you cannot cancel sessions from the server, unless you add a security stamp check. Choose one on purpose and test what happens in an outage.

---

### Q3. Walk me through the anatomy of a JWT. What's in each part, and how is it validated?

> **The idea:** A JWT has a header, a payload and a signature. You can read the first two easily, so trust them only after the checks pass.

**Short answer:** A JWT (JSON Web Token, RFC 7519) has three parts joined by dots, each **base64url-encoded** (turned into URL-safe text):

- a **header**: the algorithm (`alg`) and key ID (`kid`);
- a **payload** of claims: `iss`, `sub`, `aud`, `exp`, `nbf`, `iat`, and app claims such as `scp`, `roles`, `tid`, `oid`;
- a **signature** over the first two parts.

To validate it: check the algorithm is one you expect. Get the issuer's public key by `kid` from its JWKS (public key list) address. **Check the signature.** Then check `iss`, `aud`, `exp` and `nbf`. Only then trust the claims. Decoding is not validating.

**Full answer:**

Here is a (shortened) Entra v2 access token for VaultPay's invoices API, decoded:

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
| `aud` | Who it is **for** (audience) | An API must reject tokens made for someone else |
| `sub` / `oid` | Who it is about | In Entra, use `oid` (plus `tid`) as the fixed user key |
| `exp`, `nbf`, `iat` | Expiry, not-before and issue times | Reject expired or too-early tokens (allow a few minutes of clock difference) |
| `scp` | Delegated scopes | What the **client app** may do for the user |
| `roles` | App roles | What the **user or app** is allowed to do |
| `tid` | Tenant ID | Very important for apps with many customer companies (Tier 2) |
| `azp` / `appid` | The client app that asked | Lets you limit which clients may call you |

The checking steps, in order:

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

Where do the keys come from? The issuer publishes an **OpenID discovery document** (a settings page) that points to its **JWKS** (JSON Web Key Set):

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

**VaultPay's week-1 crisis:** a developer pasted a token into jwt.io and saw neat claims. Then they wrote middleware (request-handling code) that **decoded** the payload and read `roles`. There was no signature check.

Anyone could edit the payload, change `"roles": ["Merchant.Viewer"]` to `["Staff.Admin"]`, encode it again and be an admin. jwt.io decodes anything. That is how base64url works.

In ASP.NET Core, the fix is one well-known library call instead of your own parsing code. With `Microsoft.Identity.Web` (currently 4.x):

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

> **Watch out!** Your code is not meant to validate access tokens issued **for Microsoft Graph** (Microsoft's main API). Microsoft may change their format. Your API only validates tokens whose `aud` is your API. If you are validating a Graph token, the client asked for the wrong audience.

> 🔗 **Deep dive:** [Chapter 1 · Tokens under the hood](#sec-tokens) goes through the full checklist and the cancellation problem. The gateway version (`validate-jwt` in API Management) is in [Design Patterns: the JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root).

**What great candidates add:**
- **base64url** is not base64. It uses `-` and `_` instead of `+` and `/` and drops padding, so it is safe in URLs.
- **`sub` is pairwise in Entra**: the same user gets a different `sub` in each application. Use `oid` + `tid` to identify a user across your apps.
- RFC 9068 defines a standard shape for JWT access tokens (`typ: at+jwt`). It helps APIs tell access tokens from ID tokens.
- Access tokens are for the **API**, not the client. A client should treat its access token as **opaque** (not to be read) and never use its contents to decide anything.

**Red flags:**
- "We decode the JWT and read the roles." (Decode is not validate.)
- Validating the signature but not `aud`, so a token minted for another API is accepted.
- Writing the public key into the code instead of reading the JWKS. It breaks at the next key change.

**Interviewer / CISO follow-up:** *Entra rolls its signing keys. What breaks, and how do you make your API immune?*

**Answer:** Anything with a fixed key in code, or that cached the key list for ever, starts rejecting every token after the change. This usually happens at 3 a.m. To be safe, read keys through the discovery document and refresh them.

The `Microsoft.IdentityModel` configuration manager caches the JWKS, refreshes it from time to time and **refreshes at once on an unknown `kid`** (with a rate limit). Do not pin keys or copy them into config. Test by running your staging API for weeks against the real issuer.

**Interviewer / CISO follow-up:** *How much clock skew would you allow, and why not zero?*

**Answer:** Clock skew is the allowed time difference between servers. The .NET default is five minutes. VaultPay lowered it to two.

Zero breaks honest users when a server's clock is wrong by a few seconds. That is because a new token's `nbf` looks like it is in the future. A large value (say 30 minutes) quietly makes every token live longer.

Keep it small, keep clocks in step (Azure hosts use NTP-synced time, a network time service), and alert on failures caused by skew.

**Interviewer / CISO follow-up:** *Can you put a merchant's IBAN in a custom claim so the payouts service doesn't need a lookup?*

**Answer:** No. Anyone who holds the token can read a JWS (signed token) payload: the browser, a proxy log, a crash dump. Tokens should carry **IDs and permissions**, not sensitive data.

The payouts service looks up the IBAN (bank account number) in its own store by merchant ID. Also, tokens live for an hour, so an IBAN change would not be seen until the token expired.

If you really needed secret claims, that is JWE (Q4). Usually the need shows a design problem.

---

### Q4. What's the difference between signing and encryption? Is a JWT encrypted?

> **The idea:** Signing stops others changing data without you noticing. Encryption stops others reading it, and these are separate jobs.

**Short answer:** **Signing** proves **integrity and origin**. Anyone can read the content, but nobody can change it without breaking the signature, and the signature proves who made it. **Encryption** gives **confidentiality** (secrecy): only holders of the right key can read it.

A normal JWT is a **JWS**: signed, not encrypted. Its payload is only base64url, and anyone can read it. An encrypted JWT is a **JWE** (RFC 7516), and it is rare. With public and private key pairs:

- you **sign with the private key and check with the public key**;
- you **encrypt with the receiver's public key, and they decrypt with their private key**.

**Full answer:**

An analogy: a signed document is a postcard with a wax seal. The postman can read it but cannot change a word without breaking the seal, and the seal shows who sent it. For example, a merchant's bank details don't belong on this postcard, however good the seal is. An encrypted message is a locked box.

The postman cannot read it. But unless it is *also* sealed, you cannot be sure who locked it, or that the box was not swapped.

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
| **Protects** | Integrity, proof of sender | Secrecy |
| **Public/private key use** | Sign with **private**, check with **public** | Encrypt with **public**, decrypt with **private** |
| **Shared-key version** | HMAC (HS256): the same secret signs and checks | AES-GCM with a shared key |
| **Who can read the payload?** | Anyone | Only the key holder |
| **Typical use** | Access and ID tokens | Rare: tokens that must carry secret claims through untrusted steps |

**Shared-key or key-pair signing matters a lot for tokens.** With **HS256**, the same secret signs and checks. So every API that checks tokens can also **create** them. With **RS256 or ES256**, only Entra holds the private key.

Your 20 microservices hold only public keys and can never fake a token. That is why identity providers sign with key pairs.

**At VaultPay** this confusion appeared twice in week 1:

1. Amit's team wanted to "encrypt the JWT so users can't see their roles". There is no need. It does no harm if users see their own roles. What matters is that they **cannot change** them. The signature already makes sure of this, *if you check it*.
2. An old internal service signed its own tokens with **HS256**. The secret was copied into the config of nine services. Any of those nine, or anyone who read the config or Amit's leaked connection-string commit, could create an admin token. The fix was to remove the home-made issuer and use tokens from Entra, checked with public keys.

In TLS (the protocol behind HTTPS, Q18) you see both together. Certificates and handshake (setup) messages are **signed** to prove the server's identity. The session data is **encrypted** with keys agreed during the handshake.

**What great candidates add:**
- Encryption without integrity is dangerous. Modern ciphers use **authenticated encryption** (AES-GCM, ChaCha20-Poly1305), which gives secrecy *and* integrity together.
- A signature proves the issuer **made** the token. It does not prove that the person **showing** it is the right owner. That is the bearer-token problem. Sender-constrained tokens (tied to one client: DPoP, RFC 9449, or mTLS-bound tokens) solve it, covered in Tier 2.
- In Azure, keys for signing and encryption belong in **Key Vault** (or Managed HSM, a dedicated key hardware service). The private key can sign or decrypt **without ever leaving the vault**.

**Red flags:**
- "The JWT is encrypted with base64."
- "We use HS256 with a strong secret shared across our services." (Every holder can forge tokens.)
- Mixing up which key signs and which checks.

**Interviewer / CISO follow-up:** *An attacker changes the header of an RS256 token to HS256. Then they sign it with your public key as the HMAC secret. Why might that work, and how do you stop it?*

**Answer:** It works against libraries that choose the algorithm **from the token header** and then use "the key" with whatever algorithm the header says. The public key is public, so the attacker can make a valid HMAC with it.

A careless library checks the HMAC with the same bytes. This is called **algorithm confusion**. To stop it:

- fix the allowed algorithms in configuration (`ValidAlgorithms = { "RS256" }`);
- tie each key to its algorithm (the JWKS `kty` and `alg`);
- use maintained libraries, which now refuse this by default.

The full list of JWT checking mistakes is Tier 2, Q37.

**Interviewer / CISO follow-up:** *When would you actually use JWE?*

**Answer:** When a token must pass through parties that should not read it. An example is a token that carries a customer's national ID number through a partner's gateway. Even then, a **reference** is usually the better design.

Put a random ID in the token, and let the receiver look up the sensitive data over a protected channel. VaultPay uses no JWE at all. Its tokens carry only IDs and permissions.

**Interviewer / CISO follow-up:** *Rekha asks whether signed tokens satisfy the PCI requirement to protect cardholder data in transit. What do you tell her?*

**Answer:** No, and tokens should not contain card data at all. Signing gives integrity, not secrecy. Data in transit is protected by **TLS 1.2 or later** on every step (PCI DSS v4.0.1 requires strong cryptography in transit).

Card data should not appear in tokens, URLs or logs at all. VaultPay keeps PANs (full card numbers) inside the payment provider that replaces them with tokens. VaultPay's own tokens carry only a **reference** to the payment method.

---

### Q5. What's the difference between an access token, an ID token and a refresh token?

> **The idea:** Each token has one reader and one job. Ask who it is for: the API, the client app or the server that issues new tokens.

**Short answer:**

- An **access token** is for the **API** (its `aud` is the API). The client sends it to call that API. Whoever holds it can use it, and it lives a short time.
- An **ID token** (from OpenID Connect) is for the **client app** (its `aud` is the client ID). It tells the app who signed in, and is never sent to an API.
- A **refresh token** is for the **authorization server** (the service that issues tokens). The client uses it to get new access tokens without a new sign-in. It lives long, is powerful and must be protected like a password.

**Full answer:**

| | Access token | ID token | Refresh token |
|---|---|---|---|
| **Audience** | The resource API (`api://vaultpay-invoices`) | The client app (its client ID) | The authorization server |
| **Purpose** | Call the API | Tell the app who signed in | Get new access tokens |
| **Format** | Often a JWT (Entra v2), but clients should not read it | Always a JWT | Not readable by the client |
| **Lifetime (Entra, typical)** | About an hour, changed randomly | About an hour | Days to months for confidential clients (apps that can keep a secret), 24 hours for SPAs (single-page apps) (check the current docs) |
| **Sent to** | The API, in `Authorization: Bearer` | Nobody. The client uses it. | Only the token endpoint |
| **If stolen** | Can call the API until it expires | Mostly harmless, unless an API wrongly accepts it | Can create access tokens until cancelled |

The flow that creates all three:

```mermaid
sequenceDiagram
  participant App as Angular web app via its BFF
  participant E as Microsoft Entra ID
  participant API as Invoices API
  App->>E: POST /oauth2/v2.0/token with grant_type authorization_code, code, code_verifier, client credential
  E-->>App: access_token for invoices API, id_token for the app, refresh_token
  App->>App: Read id_token, show Meera as signed in
  App->>API: GET /invoices with Authorization Bearer access_token
  API-->>App: 200 OK
  Note over App: 55 minutes later the access token is near expiry
  App->>E: POST /oauth2/v2.0/token with grant_type refresh_token and refresh_token
  E->>E: Check user still enabled, policies still satisfied
  E-->>App: new access_token and a new refresh_token
```

Two mistakes VaultPay found in week 1:

1. **An API accepting ID tokens.** The old merchant portal sent its **ID token** to the reports API. The API accepted it because the signature was valid and the issuer was correct. It never checked `aud`. ID tokens are not meant to be API passes: wrong audience, no scopes and different cancellation rules. The fix: the API checks that `aud` equals its own App ID URI (its identifier). And the client asks for a proper access token for the API's scope.
2. **A refresh token in `localStorage`.** The SPA kept a refresh token where any injected script could read it. A stolen access token is a problem for one hour. A stolen refresh token is a problem for **days or months**. Chapter 2 tells how VaultPay moved to a BFF, so refresh tokens never reach the browser. Tier 2 (Q21 to Q23) covers the options.

> **Aha!** Each token has exactly one proper reader. Access token: the API. ID token: the client. Refresh token: the authorization server. If a token appears anywhere else, something is wrong.

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) covers the token life cycle and cancellation. [Chapter 2](#sec-oauth-flows) shows where each token travels in every flow.

**What great candidates add:**
- With refresh tokens, **the account is checked again**. A disabled user, a cancelled session or a failed Conditional Access policy (Entra sign-in rules) stops the refresh. So short access tokens plus refresh tokens cancel access "after a short delay".
- Public clients (SPAs, mobile apps) should get **rotating** or **sender-constrained** refresh tokens. RFC 9700 requires one or the other.
- **Offline access**: in Entra, you ask for the `offline_access` scope to get a refresh token.

**Red flags:**
- "The ID token proves the user can access the API."
- Sending the refresh token to resource APIs.
- "Refresh tokens never expire, so users stay signed in for ever." Entra refresh tokens can be cancelled and have limits for inactivity and maximum life.

**Interviewer / CISO follow-up:** *A user is disabled in Entra. How long until each of their tokens stops working?*

**Answer:** The **refresh token** stops working the next time it is used, because Entra checks the account then. **Access tokens** already issued keep working until `exp`, usually within about an hour. The exception is an API that supports **Continuous Access Evaluation**.

Then important events such as "user disabled" arrive within 15 minutes. **ID tokens** do not matter for API access.

VaultPay's own APIs do not read CAE events. So Sanjay's answer to the auditor is "within about an hour, and at once for payouts". The payouts service checks a "cancelled after" time on every high-value request.

**Interviewer / CISO follow-up:** *Why not just make access tokens last a day and skip refresh tokens?*

**Answer:** The access token is the one most likely to leak. It is sent on every request, through proxies and into logs, and it cannot be cancelled. A token that lasts a day turns every leak into a day-long incident.

Short access tokens keep the damage small. The refresh token travels only to Entra. It holds the long session, where the account is checked again.

---

## OAuth and OpenID Connect basics

### Q6. Name the four OAuth 2.0 roles, and map them to a real system.

> **The idea:** OAuth splits the work between the user, the app, the server that issues tokens and the API. Naming them helps you follow any flow.

**Short answer:**

- **Resource owner:** the user who owns the data.
- **Client:** the application that wants access.
- **Authorization server:** issues tokens after it checks the user's identity and gets consent.
- **Resource server:** the API that holds the data and accepts tokens.

At VaultPay: Meera, the merchant admin, is the resource owner. The Angular web app (through its BFF) is the client. **Microsoft Entra ID** is the authorization server. The invoices API is the resource server.

**Full answer:**

OAuth 2.0 (RFC 6749) solves one problem: letting an application act for a user **without the user giving it their password**. Before OAuth, a budgeting app that wanted your bank records asked for your bank password.

OAuth gives a **valet key** instead (a car key with limited use): a limited token for one purpose that you can cancel.

```mermaid
flowchart LR
  RO["Resource owner<br/>Meera, a merchant admin"] -->|"uses"| CL["Client<br/>VaultPay web app via BFF"]
  CL -->|"asks for a token"| AS["Authorization server<br/>Microsoft Entra ID"]
  RO -->|"authenticates and consents"| AS
  AS -->|"issues access token"| CL
  CL -->|"calls with token"| RS["Resource server<br/>Invoices API"]
  RS -->|"trusts tokens signed by"| AS
```

| Role | VaultPay example | What it must protect |
|---|---|---|
| **Resource owner** | Meera, or a merchant's finance clerk | Their password and MFA |
| **Client** | Web BFF, iOS app, Android app, React admin tool, the nightly reconciliation job | Its own client secret or key (if it can keep one) and the tokens it holds |
| **Authorization server** | Microsoft Entra ID (staff), Entra External ID (merchants) | Signing keys, user directory, policies |
| **Resource server** | Invoices API, Payouts API, Ledger API | Checking every token and permission for every record |

**There are two kinds of client**, and this matters for every later question:

- **Confidential clients** can keep a secret. They run on a server you control (the BFF, a background job). They prove their identity to the token endpoint with a certificate, a federated credential (a trusted token from another system). The least preferred choice is a client secret.
- **Public clients** cannot. SPAs and mobile apps send their code to the user's device, so any "secret" inside them is not secret. They rely on **PKCE** (a one-time proof for each sign-in) and exact redirect addresses instead.

Pooja's iOS and Android apps are public clients. The React admin tools became confidential clients when they moved behind a BFF. The nightly reconciliation job is a confidential client with **no user at all** (Q9).

> **Aha!** One service can play two roles. VaultPay's payouts API is a **resource server** when the web app calls it. It is a **client** when it calls the ledger API for the user. That is where On-Behalf-Of comes in (Tier 2).

**What great candidates add:**
- The resource server never sees the user's password. It trusts the authorization server's **signature**.
- **Consent** matters: the user (or an admin for the whole tenant) approves which scopes a client gets. In Entra, admin consent for internal apps is normal. For outside apps, it is a governance (rules and control) decision.
- The authorization server can be **separate** from the identity provider. Entra External ID can let users sign in with Google or Apple and still be the authorization server that issues VaultPay's tokens.

**Red flags:**
- Calling the API "the client".
- "Our mobile app has a client secret embedded, so it's a confidential client."
- Not knowing the difference between public and confidential clients.

**Interviewer / CISO follow-up:** *Which of VaultPay's apps are public clients, and what changes for them?*

**Answer:** The iOS app, the Android app, and the Angular SPA *if* it talks to Entra directly. Public clients cannot prove their identity to the token endpoint. So they must use **authorization code with PKCE**, exact redirect addresses (claimed HTTPS links on mobile), and refresh tokens that are rotated or sender-constrained.

VaultPay went further for the web. The Angular app talks only to a **BFF**, which is a confidential client, so no OAuth tokens reach the browser at all.

**Interviewer / CISO follow-up:** *Why not let the resource server also be the authorization server, like the old admin tool did?*

**Answer:** Then every API must handle password storage, MFA, lockout, signing keys and cancellation. That is exactly how VaultPay ended up with MD5 hashes (a weak password fingerprint) in an old table and a home-made HS256 token issuer.

Using Entra gives one place for Conditional Access, MFA, sign-in logs and key changes, which SOC 2 auditors want to see. APIs then do one job well: check the token and check permission.

---

### Q7. Walk me through the authorization code flow, request by request.

> **The idea:** The app gets a short-lived code through the browser first, then swaps it for tokens in a direct call. This keeps tokens out of the redirect.

**Short answer:**

1. The client sends the browser to the authorization server's `/authorize` address. It includes `response_type=code`, the `client_id`, an exact `redirect_uri`, the `scope`, a random `state` and a PKCE `code_challenge`.
2. The user signs in and consents.
3. The authorization server sends the browser back to the `redirect_uri` with a short-lived, one-time **authorization code** and the same `state`.
4. The client checks `state`. Then it **POSTs the code to the `/token` address** directly from server to server (the back channel). It sends the `code_verifier` (and its client credential if confidential).
5. It receives the tokens. The tokens never appear in the browser's address bar.

**Full answer:**

Here is VaultPay's web BFF signing Meera in with Entra, with every parameter:

```mermaid
sequenceDiagram
  participant U as Meera browser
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
  B-->>U: 302 to the app with Set-Cookie __Host-vp-session, HttpOnly, Secure, SameSite Strict
```

Why each part exists:

| Parameter | What it defends against |
|---|---|
| `response_type=code` | Tokens never appear in the browser URL, history or `Referer` headers |
| Exact `redirect_uri` | An attacker cannot send the code to their own site (RFC 9700 requires exact matching) |
| `state` | CSRF (forged request) on the return step: an attacker cannot make you finish *their* sign-in |
| `nonce` | Reuse of an old ID token: the ID token must contain the random value you made |
| `code_challenge` / `code_verifier` (PKCE) | A stolen code is useless without the verifier |
| Back-channel `POST /token` | The code is swapped for tokens server to server, and the client proves its identity |
| One-time, short-lived code | A leaked code expires in minutes and cannot be used twice |

The code is like a **cloakroom ticket**. Alone it is worthless. To collect the coat, you must also prove you are the one who handed it in (with the client credential or the PKCE verifier).

In ASP.NET Core, `Microsoft.Identity.Web` does all of this for a confidential web client:

```csharp
builder.Services
    .AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("AzureAd"))
    .EnableTokenAcquisitionToCallDownstreamApi(new[] { "api://vaultpay-invoices/invoices.read" })
    .AddDistributedTokenCaches(); // refresh tokens stay server side, in Redis
```

> **Watch out!** Saying "we use the authorization code flow" is no longer enough on its own. RFC 9700 (the OAuth 2.0 Security BCP, or best practice document, January 2025) recommends **PKCE for all clients**, including confidential ones. PKCE also stops code injection attacks (slipping a stolen code into another session), which client authentication alone does not stop.

> 🔗 **Deep dive:** [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows) shows every flow as a sequence diagram, plus the decision table. The web app side is in [Angular: HTTP and security](#ng-http/h-the-production-code) and [React security](#react-security/h-the-production-code).

**What great candidates add:**
- The `state` and `nonce` must be **tied to the user's browser session** (kept on the server or in an encrypted cookie). Otherwise they protect nothing.
- `response_mode=form_post` sends the code in a POST body, not in the URL. That keeps it out of server access logs.
- The code is used with the **same** `redirect_uri` it was issued for. Entra rejects a different one.

**Red flags:**
- Leaving out `state` "because PKCE handles it". PKCE protects the code. `state` (or PKCE tied correctly to each session) protects the return step. Keep both.
- Redirect URIs with wildcards.
- Putting the client secret in the SPA's JavaScript.

**Interviewer / CISO follow-up:** *An attacker tricks Meera into completing a login that drops the attacker's authorization code into her session. What happens, and which parameter stops it?*

**Answer:** This is **login CSRF / code injection**. Meera ends up signed in as the attacker. Anything she uploads (for example a bank statement) goes into the attacker's account.

The BFF stops it: it checks that the `state` on return matches the value it saved for **her** session. The attacker's return carries a `state` the BFF never gave her. PKCE adds a second lock.

The attacker's code is tied to the attacker's `code_challenge`. The BFF uses Meera's `code_verifier`, which does not match.

**Interviewer / CISO follow-up:** *Why is the token exchange a POST in the back channel rather than a redirect?*

**Answer:** Three reasons.

1. Tokens in redirects end up in browser history, logs and `Referer` headers.
2. A back-channel POST lets a confidential client **prove its identity** (with a certificate or client assertion, a signed proof). So a stolen code alone is useless.
3. It is a direct TLS connection between two servers. So nothing in the browser (extensions, injected scripts) ever sees the tokens.

---

### Q8. Why is the implicit flow deprecated? What replaced it?

> **The idea:** A token placed in a web address can be seen in too many places. The replacement returns only a code there, protected by PKCE.

**Short answer:** The implicit flow (`response_type=token`) returned the **access token directly in the URL fragment** (the part after `#`) of the redirect. That showed tokens to browser history, injected scripts and referrer leaks. It could not prove the client's identity or tie the token to it, and could not safely issue refresh tokens.

**RFC 9700 (January 2025) says the implicit grant SHOULD NOT be used.** It was a 2012 workaround for browsers that could not send POSTs to another origin (site). CORS (the browser's cross-site rules) fixed that years ago.

The replacement is **authorization code with PKCE**, best run by a **BFF** so tokens never reach the browser.

**Full answer:**

Here is the flow VaultPay's old React admin tool used:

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
| **Token in the URL fragment** | Every script on the page and browser extensions can see it. It stays in history on shared computers. |
| **No client authentication** | Anyone who knows the client ID can request tokens for it |
| **Token injection** | An attacker can swap in a token from somewhere else, and the app cannot tell |
| **No safe refresh** | Implicit cannot issue refresh tokens. So apps used hidden frames and third-party cookies for "silent renew", which modern browsers now block. |
| **No sender binding** | Whoever holds the token can use it |

Interviewers like the history. In 2012, a browser app could not POST to another origin's token endpoint (there was no CORS). So the specification gave browsers a shortcut: skip the code and return the token directly.

Later, CORS was everywhere, and **PKCE** (RFC 7636, 2015) let public clients protect the code. Then the shortcut had no reason to exist.

```mermaid
timeline
  title From implicit to BFF
  2012 : RFC 6749 defines the implicit grant for browsers without CORS
  2015 : RFC 7636 PKCE protects the code for public clients
  2019 to 2020 : Safari and Firefox block third party cookies, iframe silent renew breaks
  January 2025 : RFC 9700 Security BCP, implicit SHOULD NOT be used, ROPC MUST NOT
  August 2026 : RFC 10017 browser based apps BCP ranks BFF first
```

**VaultPay's move** (Chapter 2): on the React admin app's registration, Vivek turned off "Access tokens" and "ID tokens" under the implicit grant settings. He changed its platform from "Web" to a confidential web app backed by a BFF.

The admin tool now gets a cookie session from its BFF. The Angular app followed in week 3.

**What great candidates add:**
- The current guidance for browser apps is **RFC 10017** (BCP 212, August 2026). It ranks the options: **BFF** first, a **token-mediating backend** (a server gets the tokens and passes the access token to the browser) second. A **browser-only** client (code + PKCE, tokens in the browser) last.
- **OAuth 2.1** collects these rules (no implicit, no ROPC, PKCE required), but it is still an **Internet-Draft** (not final), not an RFC. Quote RFC 9700 as the official source today.
- In Entra, implicit grant is a setting on each app registration. In an audit, turning it off is a quick win.

**Red flags:**
- "Implicit is fine because the tokens are short-lived."
- "We use implicit for our SPA because SPAs can't keep secrets." (That is the reason for PKCE, not for implicit.)
- Not knowing that `response_type=id_token token` is the implicit flow.

**Interviewer / CISO follow-up:** *The ROPC grant is also discouraged. What is it, and why does RFC 9700 say MUST NOT rather than SHOULD NOT?*

**Answer:** It means **Resource Owner Password Credentials**: the app collects the username and password itself and sends them to the token endpoint. Pooja's first mobile app did exactly that. It is worse than implicit:

- the app **sees the password**, which teaches users to type passwords into anything;
- it cannot do MFA, passkeys, Conditional Access prompts or federation (sign-in through another provider);
- a fake or harmful app gets the most valuable thing of all.

RFC 9700 says it **MUST NOT** be used. The fix for mobile is authorization code with PKCE in the **system browser** (the phone's real browser, Tier 2, Q20).

**Interviewer / CISO follow-up:** *Your auditor finds three app registrations with implicit grant still enabled. How do you find and fix them all?*

**Answer:** Ask Microsoft Graph for applications whose `web.implicitGrantSettings` has `enableAccessTokenIssuance` or `enableIdTokenIssuance` set to true. Check the sign-in logs to see if any client still uses them. Move those clients to code + PKCE, then turn the settings off.

To keep it fixed, add a regular check in the identity governance process that fails if a new registration turns it on. (The property names come from the Graph application resource. Check the current docs.)

---

### Q9. What is the client credentials flow, and when should you use it?

> **The idea:** Some programs act with no user present. They prove their own identity and get permissions given to the application itself.

**Short answer:** **Client credentials** is OAuth for **machines with no user**. The client proves its own identity to the token endpoint (`grant_type=client_credentials`). It gets an access token with **application permissions** (`roles` in Entra), not delegated scopes (rights used for a user).

Use it for background services, background jobs and service-to-service calls with no user, such as VaultPay's nightly reconciliation job (matching the accounts). On Azure, prefer a **managed identity** or a **federated credential** over a client secret, so there is no secret to leak.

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

- **The `.default` scope.** In Entra, client credentials requests always use `<resource>/.default`. It means "all application permissions an admin has given this app for that resource". You cannot ask for only some of them.
- **No user.** The token's `roles` are **application permissions** (app roles with `allowedMemberTypes` of `Application`), given by an admin. There is no `scp`, and no user `oid`, only the app's own service principal.
- **Ways to prove identity, from best to worst:**

| Credential | Secret to manage? | When |
|---|---|---|
| **Managed identity** (Azure manages it) | None | Code running on Azure compute |
| **Federated identity credential** (workload identity federation) | None | GitHub Actions, AKS pods, other clouds |
| **Certificate** (client assertion) | A private key, best kept in Key Vault | Running outside Azure with no federation option |
| **Client secret** | A password, which will leak | Last choice, short expiry, alerts on expiry |

**VaultPay's month-2 crisis** was a client secret. Amit committed a connection string, and the audit that followed found **140 secrets** across pipelines. The reconciliation job had a client secret that lasted two years.

It was stored in a pipeline variable that 40 people could read. The job moved to a **user-assigned managed identity** on its Container Apps job. There is no secret left to change or leak.

```csharp
// With a managed identity, there is no secret in code or config
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(config["ReconJob:IdentityClientId"])); // check the current Azure.Identity docs
var token = await credential.GetTokenAsync(
    new TokenRequestContext(new[] { "api://vaultpay-ledger/.default" }));
```

> 🔗 **Deep dive:** [Chapter 4 · Eliminating secrets](#sec-managed-identity) covers managed identities, workload identity federation and Key Vault. The microservices view is in [Services: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What great candidates add:**
- **Do not use client credentials when there is a user.** If a call happens because Meera clicked something, the next API should know it is Meera. Use On-Behalf-Of or a delegated token, not the service's own powerful app permissions. Otherwise every service is a confused deputy (a helper tricked into using its own power).
- The API should **check which app is calling** (the `azp` or `appid` claim, or require an app role that only certain apps have). Checking only that the token is valid.
- Application permissions like `Files.Read.All` on Microsoft Graph cover the **whole tenant**. Treat giving them like giving a domain admin role.

**Red flags:**
- "We use the client credentials flow in the mobile app." (A mobile app can't hold a secret.)
- Using client credentials for actions a user started, so audit logs show "payouts-service did it" instead of who did it.
- Secrets with multi-year expiry and no owner.

**Interviewer / CISO follow-up:** *The ledger API accepts any token with the `Ledger.Read.All` role. Anjali asks why the payouts service can read the whole ledger. What went wrong?*

**Answer:** The app permissions were too wide. Payouts only needed to read **its own merchant's** ledger entries, for a user's request. So it should call with an **On-Behalf-Of** token (delegated, limited to the user), not a tenant-wide app role. The fix:

- remove `Ledger.Read.All` from payouts;
- add narrower app roles if a background service really needs them (for example `Ledger.Reconcile`);
- have the ledger API check the caller's `appid` against an allowed list for each role.

Least privilege applies to apps exactly as to people.

**Interviewer / CISO follow-up:** *Why is a certificate better than a client secret, if both can be stolen?*

**Answer:** With a certificate, the private key can stay in **Key Vault** or an HSM and sign the client assertion **without ever leaving it**. So there is nothing to copy into a pipeline variable. The token request carries a short-lived signed proof, not a password you can reuse.

A secret is sent to Entra on every request and must exist in readable form wherever the app runs. Even better is no credential at all: managed identity or federation.

---

### Q10. What's the difference between OAuth 2.0 and OpenID Connect?

> **The idea:** OAuth gives an app permission to call an API. OpenID Connect adds a standard way to learn who signed in.

**Short answer:** **OAuth 2.0 is for passing on permission.** It gives a client an access token to call an API. It says nothing standard about *who the user is*. **OpenID Connect (OIDC)** is an **identity layer on top of OAuth 2.0**.

Ask for the `openid` scope and you also get an **ID token**, a signed JWT that tells the client who signed in, when and how. It also gives a standard **UserInfo** endpoint and a **discovery** document.

Use OIDC to sign users in. Use OAuth access tokens to call APIs.

**Full answer:**

The analogy: OAuth is a **valet key**. It lets the valet drive your car, but says nothing about who you are. OIDC adds an **ID card** tied to the key, signed by the issuer: "this is Meera, she proved it with a passkey at 09:02".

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
| **Main item** | Access token | ID token (always a JWT) |
| **Audience** | The API | The client |
| **Standard user claims** | None | `sub`, `name`, `email`, `auth_time`, `amr`, `acr` |
| **Discovery** | RFC 8414 metadata | `/.well-known/openid-configuration` |
| **Spec** | RFC 6749 and friends | OpenID Connect Core 1.0 (openid.net) |

**Why using OAuth for sign-in was dangerous before OIDC.** Apps used to "log in with OAuth" like this. They called a profile API with the access token and trusted the answer. The trap: an access token issued to **a different app** works just as well.

An attacker builds a harmless-looking quiz app, collects users' access tokens, and shows one to your app's sign-in endpoint. Your app signs the attacker in as the victim. The ID token's `aud` (your client ID) and `nonce` close this hole.

An ID token made for the quiz app has the wrong audience.

**VaultPay's setup:** staff sign in with OIDC to the Entra workforce tenant (for employees). Merchants sign in with OIDC to Entra External ID (for customers). Both give the BFF an ID token for the session and access tokens for the APIs.

**What great candidates add:**
- The `amr` and `acr` claims tell the app **how** the user signed in (for example, with MFA). This lets you require step-up (a stronger check) for payouts. In Entra, you usually enforce it with **Conditional Access authentication strengths** and authentication context.
- OIDC also defines **hybrid** and **implicit** response types. The only one to use today is `code`.
- SAML 2.0 is the older business sign-in standard, an alternative to OIDC. Entra supports both. New apps should use OIDC.

**Red flags:**
- "OAuth is for authentication."
- Using the access token's claims to build the user's profile in the client.
- Not validating the ID token's `nonce` and `aud`.

**Interviewer / CISO follow-up:** *Your API receives an ID token instead of an access token. How does it notice and reject it?*

**Answer:** The `aud` is the **client's** ID, not the API's App ID URI, so the audience check fails. As a second layer: ID tokens have no `scp` or `roles` for your API, so your scope rule fails too.

Also, RFC 9068 access tokens carry `typ: at+jwt` in the header, which you can require. The real fix is in the client: ask for an access token for `api://vaultpay-invoices/invoices.read`.

**Interviewer / CISO follow-up:** *Rajesh wants "Sign in with Google" for merchants. Where does that fit?*

**Answer:** Set up Google (and Apple, for iOS users) as an **identity provider in Entra External ID**. Google checks the merchant's identity, External ID accepts the result, and **External ID stays VaultPay's authorization server**. It issues VaultPay's own tokens with VaultPay's claims.

The apps only ever trust External ID. That keeps one token format, one set of Conditional Access and fraud controls, and one place to block a merchant.

---

### Q11. What's the difference between scopes and roles? Which one should an API check?

> **The idea:** One describes what an app may do for a user, and the other what a user or app is. An API may need to check both, plus ownership.

**Short answer:**

- A **scope** (`scp` claim, a **delegated permission**) says what the **client application** may do **for the user**: "this web app may read invoices for Meera".
- A **role** (`roles` claim, an **app role**) says what the **user or app** is: "Meera is a `Merchant.Admin`", or "the reconciliation job holds `Ledger.Read.All`".

In a delegated call, the real permission is where the two **overlap**: the client must have the scope *and* the user must have the right. An API should check **both** where needed, and then still check the record itself, because neither says *which* invoice.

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
| **Given to** | A **client app**, by user or admin consent | A **user, group or app**, by assignment |
| **Answers** | "May this app act for the user here?" | "May this user or app do this function?" |
| **Present in client credentials tokens?** | No | Yes, as application permissions |
| **VaultPay example** | `invoices.read`, `payouts.request` | `Merchant.Admin`, `Merchant.Viewer`, `Staff.Support` |

Here is why you need both. The **expense-receipt scanner** is an outside tool that a merchant can connect. It gets only the `invoices.read` scope.

Meera is a `Merchant.Admin`, so she can approve payouts in VaultPay's own app. When she uses the scanner, its token carries `scp: invoices.read` and `roles: ["Merchant.Admin"]`. If the payouts API checked only roles, the scanner could approve payouts as Meera.

Checking the scope too stops it: the scanner never got `payouts.approve`.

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

**VaultPay's month-1 crisis** was the other problem: far too many roles. The team had made per-merchant roles like `Invoices.Read.Merchant123`, 212 of them, and tokens grew too big. Roles should describe **functions** (`Merchant.Admin`), not **objects** (merchant 123). Access to objects is data, checked in the service (Q1, and Chapter 3's discussion of RBAC, ABAC and ReBAC).

> 🔗 **Deep dive:** [Chapter 3 · Entra ID, Entra External ID and authorisation models](#sec-entra-authz) covers app roles and groups. It also covers tokens growing too big and detailed authorisation.

**What great candidates add:**
- Scope names are broad on purpose. Do not put tenants or objects into them.
- Entra also puts app permissions for background services in `roles`. So a rule like "`invoices.read` scope **or** `Invoices.Read.All` app role" covers both user callers and service callers (`RequireScopeOrAppPermission` in Microsoft.Identity.Web).
- **Groups** belong to the directory. **App roles** belong to an application. Prefer app roles in tokens (Tier 2, Q27).

**Red flags:**
- "Scopes and roles are the same thing."
- Checking only the scope, so any user of a consented app can perform admin functions.
- Per-customer or per-object roles.

**Interviewer / CISO follow-up:** *A daemon calls the invoices API. Its token has no `scp`. Your API requires the `invoices.read` scope and returns 403. Is that a bug?*

**Answer:** It is a gap in the rule, not an API bug. Service tokens from client credentials carry **application permissions** in `roles`, never `scp`. If services really need access, define an app role such as `Invoices.Read.All` with member type `Application`.

Give it only to that one service, and make the rule accept "scope or app permission". If they do not need access, the 403 is correct.

**Interviewer / CISO follow-up:** *Where should role-to-permission mapping live: in Entra or in the application?*

**Answer:** Keep Entra **broad** (a few app roles that describe job functions) and the application **detailed**. The application holds what each role may do to which objects, and rules based on attributes, such as "payout limit by merchant level".

Detailed permissions in Entra make tokens too big, and every change becomes an identity change. Roles only in the app lose Entra's role assignment, access reviews and audit record. VaultPay keeps 7 app roles in Entra and a rules table in the payouts service.

---

## Hashing, encryption and passwords

### Q12. What's the difference between hashing, encryption and encoding?

> **The idea:** Ask two questions: does it need a key, and can it be reversed? The answers separate the three.

**Short answer:**

- **Encoding** (base64, URL encoding, UTF-8) changes how data is **written**, so it travels safely. It uses no key, and anyone can reverse it. So it is **not security**.
- **Encryption** (AES-GCM, RSA-OAEP) makes data **unreadable without a key**. The key holder can **reverse** it. Use it for data you need back.
- **Hashing** (SHA-256, or Argon2id for passwords) makes a **one-way** fingerprint. You cannot get the input back, and the same input always gives the same result. It is used to check that data did not change and to check passwords.
- A **MAC** (HMAC-SHA256) is a hash with a key, which also proves who made it.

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
| **Goal** | Safe format for sending or storing | Secrecy | Fingerprint to check changes, password checks | Proof of no change **and** of sender |
| **Key?** | No | Yes | No (passwords add a salt, a random value) | Yes, a shared secret |
| **Reversible?** | Yes, by anyone | Yes, with the key | No | No |
| **Examples** | base64url in JWTs, URL encoding | AES-256-GCM, RSA-OAEP | SHA-256, SHA-3; Argon2id, bcrypt for passwords | HMAC-SHA256 for webhook signatures |
| **VaultPay use** | JWT parts, binary data in JSON | Azure SQL TDE (database file encryption), Always Encrypted for bank details | File checks, password storage | Signing outgoing webhooks (event messages) to merchants |

**Three VaultPay mix-ups from the month-5 pen test** (a hired security test):

1. **"Encrypted" API keys that were base64.** An old partner integration stored API keys "encrypted" in a config table. They were only base64. The tester decoded them in a second.
2. **MD5 password hashes.** The old merchant table hashed passwords with **MD5 and no salt**. MD5 is fast (billions per second on a graphics card) and broken for collisions (two inputs with the same hash). Without salt, identical passwords have the same hash, and ready-made tables crack them at once. Q13 covers the fix.
3. **SHA-256 for webhook signatures.** VaultPay signed webhooks as `SHA256(payload)`. Anyone can calculate that, so it proves nothing. The fix was **HMAC-SHA256** with a secret for each merchant, plus a timestamp inside the signed content to stop replays (sending an old message again).

```csharp
// Webhook signing: HMAC with a per-merchant secret, over timestamp + body
using var hmac = new HMACSHA256(merchantWebhookSecret);
var signed = Encoding.UTF8.GetBytes($"{timestamp}.{body}");
var signature = Convert.ToHexString(hmac.ComputeHash(signed));
// Receiver recomputes and compares with CryptographicOperations.FixedTimeEquals
```

> **Watch out!** Compare MACs and hashes with a **constant-time** comparison (`CryptographicOperations.FixedTimeEquals` in .NET). A normal text comparison stops at the first different byte. The difference in time can reveal the correct value.

**What great candidates add:**
- General hashes (SHA-256) are built to be **fast**. Password hashes (Argon2id, bcrypt, scrypt, PBKDF2) are built to be **slow and use a lot of memory**. Never use a fast hash for passwords.
- Encryption keys belong in **Key Vault** or Managed HSM, with **envelope encryption**. A data key encrypts the data. A second key in the vault encrypts the data key.
- "Hashing" a value with few possibilities, such as a card number or phone number, does not make it anonymous. An attacker can try every possible input. Use tokenisation (replace it with a random stand-in) or a hash with a key.

**Red flags:**
- "We encrypt passwords so we can email them to users who forget."
- "Base64 encoded" used to mean "secured".
- Using MD5 or SHA-1 for anything security-relevant.

**Interviewer / CISO follow-up:** *Should passwords be encrypted or hashed? What about the merchant's bank account numbers?*

**Answer:** Passwords are **hashed** with a slow password-hashing function. You never need them back, only to check them. Bank account numbers must be **encrypted**, because payouts need the real value.

VaultPay uses Azure SQL **Always Encrypted** for the account number column, with the main key in Key Vault. So even a database administrator with full access sees only scrambled text. For searching ("has this IBAN been used by another merchant?"), it also stores an **HMAC** of the cleaned-up IBAN, using a secret in Key Vault.

**Interviewer / CISO follow-up:** *What's a salt, and what's a pepper?*

**Answer:** A **salt** is a random value, different for each password, stored next to the hash. It makes identical passwords give different hashes and makes ready-made (rainbow) tables useless. It is not secret.

A **pepper** is a secret value used for all hashes and stored **outside the database** (at VaultPay, in Key Vault). It is usually applied as an HMAC before or after hashing. If an attacker steals only the database, they cannot even start cracking.

It is an extra layer, not a replacement for a slow hash.

---

### Q13. How should you store passwords in 2026? What do NIST and OWASP say?

> **The idea:** The safest password store is none. If you must keep passwords, make each guess slow and costly for an attacker.

**Short answer:** Best of all, **do not store them at all**. Use Entra ID for staff and Entra External ID for customers, and move towards passkeys (sign-in with a device key instead of a password). If you must store them, use a slow, memory-heavy, salted password hash:

- **Argon2id** first (OWASP minimum m = 19 MiB, t = 2, p = 1);
- other choices: **scrypt**, **bcrypt** (cost at least 10, 72-byte input limit) or **PBKDF2-HMAC-SHA256** with 600,000 rounds (for FIPS, a US government standard).

Follow **NIST SP 800-63B rev 4**: at least **15 characters** for a password used alone (8 when it is part of MFA), allow at least 64. Use **no rules on character types**, **no forced regular changes**, and check every new password against a **block list** of known stolen passwords.

**Full answer:**

*"SHA-256 is strong. Why not use it for passwords?"* asks the interviewer.

*"Because it's fast,"* says the candidate. *"Fast is good for a file. For a password, it helps the wrong person."*

**Why slow?** An attacker who steals the table of hashes can guess offline as fast as their computers allow. MD5 allows billions of guesses per second on one graphics card (GPU). Argon2id at OWASP's minimum takes milliseconds per guess **and** 19 MiB of memory.

The memory need makes cracking with GPUs and special chips expensive. Each guess costs the attacker what one sign-in costs you.

| Algorithm | OWASP minimum (check the cheat sheet for current values) | Notes |
|---|---|---|
| **Argon2id** | m = 19 MiB, t = 2, p = 1 (or equals such as m = 46 MiB, t = 1) | First choice. Uses a lot of memory. |
| **scrypt** | N = 2^17, r = 8, p = 1 | Uses a lot of memory |
| **bcrypt** | Cost 10 or more | Cuts off input after **72 bytes**. Old systems only. |
| **PBKDF2-HMAC-SHA256** | 600,000 rounds | When FIPS-140 compliance is required |
| MD5, SHA-1, SHA-256 alone | Never | Fast hashes, easy to crack |

**NIST SP 800-63B rev 4** rules that surprise people:

| Rule | Why |
|---|---|
| At least **15** characters if the password is the only check; **8** if it is part of MFA | Length matters more than complexity |
| Allow at least **64** characters, spaces and Unicode | Let people use passphrases (several words) |
| **No character-type rules** ("one capital, one symbol") | They produce `Password1!` |
| **No regular forced changes**; force a change only when there is proof of theft | Forced changes produce `Summer2026!` → `Autumn2026!` |
| **Block list check** against stolen and common passwords | Stops the passwords attackers try first |

**VaultPay's month-5 finding:** an old merchant portal table held **MD5 hashes with no salt**. They were for about 30,000 merchants who had never moved to Entra External ID. You cannot turn an MD5 hash into Argon2id without the original password. So the move had two parts:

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

1. **At once**, wrap every MD5 hash: store `Argon2id(MD5(password), salt)`. Now a stolen table is as hard to crack as Argon2id, even before anyone signs in. (The MD5 inside is only a first step, not a weakness here.)
2. **At each sign-in**, check against the wrapped hash. Then move the merchant into **Entra External ID** (a move at sign-in time, called just-in-time migration; check the current External ID options). Then VaultPay stops storing the password at all.
3. **After a deadline**, force a password reset for anyone who did not sign in, and delete the table.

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

> **Auditor's view:** PCI DSS v4.0.1 expects stored passwords to be made unreadable with strong cryptography. It has requirements with a later start date (31 March 2025). These made sign-in rules stricter.
> The QSA (the PCI assessor) found MD5. The first question was not "which algorithm now?" It was "how many accounts, and when will the old table be gone?" Have the number and the date.

**What great candidates add:**
- Store the **settings together with the hash** (PHC string format). Then you can raise the cost over time and re-hash at sign-in without the user noticing.
- **bcrypt's 72-byte limit** means long passphrases are silently cut off. Some teams hash before bcrypt, but that has its own traps (null bytes, encoding). Argon2id avoids the problem.
- Sign-in pages also need **rate limits and defences against credential stuffing** (trying leaked passwords from other sites). A perfect hash does not stop guessing online.
- **Passkeys** (FIDO2/WebAuthn) remove the shared secret completely and resist phishing (fake sign-in pages). Entra and Entra External ID support them. Check the current docs for passkey availability in External ID.

**Red flags:**
- "SHA-256 with a salt is fine."
- "We require passwords to change every 90 days and contain a symbol." (NIST clearly dropped that old advice.)
- Building your own password storage when an identity provider is available.

**Interviewer / CISO follow-up:** *Sanjay asks: "Can we just force-reset all 30,000 merchants tonight?" What do you advise?*

**Answer:** Wrap the hashes tonight. That removes most of the risk at once, with no cost to users. A forced reset for everyone tomorrow means 30,000 reset emails and a support queue that Rajesh will hear about.

It is also a perfect cover story for phishing ("VaultPay password reset required, click here"). Better: wrap now, move users at sign-in for 90 days with clear messages in the app, then force-reset the rest.

If there is proof the table was **stolen**, that changes: reset and tell people at once, because the risk is now active.

**Interviewer / CISO follow-up:** *How would you implement the NIST blocklist check without sending passwords to a third party?*

**Answer:** Use a **k-anonymity** range query (you reveal only a small part of the hash). Hash the new password with SHA-1, send only the first five characters to a stolen-password service, and get back all endings in that group.

Then compare on your side. The service never sees the password or the full hash. For VaultPay's staff, **Entra Password Protection** in the workforce tenant does this for you.

External ID has its own password rules (check the current docs for what it offers). That is another reason not to store passwords yourself.

**Interviewer / CISO follow-up:** *Why does NIST now say 15 characters for single-factor but 8 with MFA?*

**Answer:** Because the password has a different job. Alone, it is the **only** barrier, so it must resist offline and online guessing by itself, and length is the cheapest way. As one part of MFA, a stolen or guessed password still does not let the attacker in, so a shorter minimum is acceptable.

It is a good interview point: the requirement depends on **how the whole sign-in works**, not only on the password.

---

## Classic web risks

### Q14. What is XSS? Explain stored, reflected and DOM-based XSS, and how you prevent each.

> **The idea:** The bug happens when data is treated as code in a browser. Prevent it by keeping data as data when you show it.

**Short answer:** **Cross-site scripting** means data from an attacker is run as **code** in another user's browser. So the attacker's script runs with that user's session on your site. There are three types:

- **Stored:** saved on the server and shown to others (VaultPay's merchant notes).
- **Reflected:** comes back from a request value into the response.
- **DOM-based:** happens only in browser JavaScript that writes untrusted data into a dangerous place (a "sink").

To prevent it: **encode output for the place it goes** (Angular and React do this by default). Never skip the framework's cleaner. **Sanitise** (clean) any HTML you must show. Use a strict **Content Security Policy**. Use `HttpOnly` cookies, so scripts cannot read session tokens.

**Full answer:**

**VaultPay's month-5 finding:** merchants could add free-text **notes** to invoices, and support staff read them in the React admin tool. One component showed notes with `dangerouslySetInnerHTML` "so merchants could use bold text". The pen tester saved a note containing something like `<img src=x onerror="...">`. When a support engineer opened the invoice, the script ran **inside the admin tool's site**, with the engineer's session.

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
| **Stored** | Server database (notes, names, comments) | Server-made HTML or `innerHTML` in the app | Encode on output; clean allowed HTML |
| **Reflected** | The request (a query value, a form field) | Server template that repeats the value | Encode on output; validate input |
| **DOM-based** | Browser only (`location.hash`, `postMessage`) | `innerHTML`, `eval`, `document.write`, `setTimeout(string)` | Safe browser functions (`textContent`), Trusted Types (a browser rule against raw strings) |

**The fixes, in layers:**

1. **Let the framework encode.** React's `{note}` and Angular's `{{ note }}` encode by default. The bug was in the one place where someone turned it off (`dangerouslySetInnerHTML` in React, `bypassSecurityTrustHtml` in Angular). Block these with lint rules (automatic code checks), except inside a reviewed wrapper.
2. **Clean the HTML if you must allow formatting.** Store notes as Markdown or plain text. Show them through a trusted sanitiser (DOMPurify in the browser, or a server HTML cleaner with a list of allowed tags).
3. **Content Security Policy.** A CSP based on a nonce (a one-time value) with `'strict-dynamic'` and no `'unsafe-inline'` would have blocked the `onerror` code. Tier 2, Q38.
4. **Limit what a successful XSS can steal.** Session cookies `HttpOnly` and no tokens in `localStorage`. This does not stop XSS from **acting** as the user. But it stops it from **taking away** a long-lived credential.

```tsx
// VULNERABLE
<div dangerouslySetInnerHTML={{ __html: note.body }} />

// FIXED: plain text by default
<div className="note">{note.body}</div>

// Or, if formatting is a real requirement: sanitise with an allow-list
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(renderMarkdown(note.body)) }} />
```

> **Attacker's view:** support and admin tools are the best XSS targets in any company. They show data that customers typed. Their users have powerful sessions. Internal teams often build them quickly. VaultPay's admin tool could send refunds.

> 🔗 **Frontend implementation:** framework-specific defences are in [React security](#react-security/h-how-it-works-in-plain-english) and [Angular: HTTP and security](#ng-http/h-how-it-works-in-plain-english). The OWASP context is in [Chapter 7](#sec-owasp-web-api).

**What great candidates add:**
- Encoding **depends on the place**: HTML body, HTML attribute, JavaScript string, URL and CSS each need a different kind. So let the template engine do it, instead of one "escape" function everywhere.
- `javascript:` URLs in `href` attributes are a classic way around. Check URL types (Angular cleans these; React warns).
- **Checking input** helps but is not the main defence: the same data may be safe in one place and dangerous in another.

**Red flags:**
- "We strip `<script>` tags from input." (Hundreds of other methods exist.)
- "`HttpOnly` cookies prevent XSS." (They limit theft. They do not stop the code running.)
- Relying on a WAF alone.

**Interviewer / CISO follow-up:** *If the admin tool used a BFF with `HttpOnly` cookies, what could the XSS still do?*

**Answer:** Everything the engineer could do, **while the page is open**. The script calls the BFF from the same site, the browser adds the cookie, and the BFF cannot tell the difference. So the BFF pattern is about **not leaking long-lived tokens**, not about preventing XSS.

You still need encoding, cleaning and CSP. For high-impact actions like refunds, you also need a new sign-in check (step-up) or a second approver, which a script cannot complete on its own.

**Interviewer / CISO follow-up:** *Where should you encode: when data comes in, or when it goes out?*

**Answer:** **On output**, for the exact place it is shown. Encoding on input damages the data (the note shows as `&lt;b&gt;` in the PDF export and the mobile app). It also encodes twice on some paths and misses others.

Check input (length, type, allowed characters for fixed-format fields). Encode on output. Clean HTML only where you allow HTML on purpose.

---

### Q15. What is CSRF, why does it work, and how do you prevent it?

> **The idea:** A browser sends cookies by itself, so another site can try to use your sign-in. You need proof that your own app meant to send the request.

**Short answer:** **Cross-site request forgery** tricks a user's browser into sending a request that changes data to a site where they are signed in. It works because browsers **add cookies automatically** to requests to that site, even when the request starts on another site. Defences:

- **SameSite cookies** (`Lax` or `Strict`);
- **anti-forgery tokens** (synchroniser token or double-submit);
- checking the **`Origin`** header (which site sent it);
- requiring a **custom header**, which forces a CORS preflight (a permission check first);
- never changing data on `GET`.

APIs that accept bearer tokens only from the `Authorization` header are not open to classic CSRF, because browsers do not add that header automatically.

**Full answer:**

**VaultPay's month-5 finding:** the old merchant portal used a cookie session. It had an endpoint `POST /settings/payout-account` that changed the bank account for payouts. The session cookie had no `SameSite` setting, the endpoint accepted form posts, and there was no anti-forgery token. A harmful page could submit a hidden form to it automatically.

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

The parts, and how each defence stops the attack:

| Defence | How it works | Limits |
|---|---|---|
| **`SameSite=Lax`** (Chromium browsers treat a missing setting as Lax; set it yourself) | Cookie not sent on POSTs from other sites | Sent when the user navigates with `GET`; "same site" includes sister subdomains |
| **`SameSite=Strict`** | Cookie never sent from other sites | Users who follow a link from email arrive signed out |
| **Anti-forgery token** | A secret value in the form or a header that the attacker's page cannot read | Must be on every request that changes data |
| **`Origin` / `Referer` check** | Reject changes whose `Origin` is not yours | Some proxies remove headers; use as an extra layer |
| **Custom header** (for example `X-CSRF: 1`) | Another site's JavaScript cannot add custom headers without a CORS preflight, which your server refuses | Works for script API calls, not HTML forms |
| **No data change on `GET`** | Removes the easiest way in | Basic good practice |

ASP.NET Core has anti-forgery built in:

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

There is also a business control that would have saved the day anyway. Changing the payout bank account needs **step-up MFA** and sends a confirmation to the merchant's registered email. Payouts to a new account are held for 24 hours.

> **Aha!** CSRF and XSS are opposites in one way. CSRF uses the fact that the browser sends your cookies **for** you. XSS runs code **inside** your site, where same-origin protections do not help. Anti-CSRF tokens do nothing against XSS, because a script on your site can read the token.

> 🔗 **Frontend implementation:** Angular's built-in XSRF support is in [Angular: HTTP and security](#ng-http/h-the-production-code).

**What great candidates add:**
- A **BFF with cookies** brings back CSRF risk that pure bearer-token APIs did not have. So a BFF needs `SameSite` **and** a custom header or anti-forgery check (Tier 2, Q22).
- `SameSite` is about the **site** (the registered domain), not the **origin**. `evil.vaultpay.example` (say, a forgotten marketing subdomain) counts as the same site as `app.vaultpay.example`. That is one reason the `__Host-` prefix and care with subdomains matter.
- The OAuth `state` parameter is CSRF protection for the sign-in return step (Q7).

**Red flags:**
- "We use HTTPS, so CSRF isn't possible."
- "CORS blocks CSRF." (A simple form POST does not use CORS at all.)
- "We use POST, so we're fine."

**Interviewer / CISO follow-up:** *Your SPA sends a bearer token in the `Authorization` header. Do you need CSRF protection?*

**Answer:** Not for those API calls. A page on another site cannot make the browser add your `Authorization` header. Reading the token would need XSS, which is a different problem.

You still need CSRF protection for any endpoint that signs in by **cookie**: the BFF, the sign-in return step (`state`) and any old form. Understand the real trade. Moving from cookies to bearer tokens in JavaScript swaps CSRF risk for the risk of **XSS stealing the token**.

RFC 10017 prefers cookies plus a BFF, with CSRF defences.

**Interviewer / CISO follow-up:** *Why isn't `SameSite=Lax` alone enough?*

**Answer:** Three gaps.

1. It allows cookies on **GET** navigations, so any GET that changes data is still open.
2. It treats all subdomains of one registered domain as the same site. So a hacked or taken-over subdomain can forge requests.
3. Older clients or web views inside apps may not apply it the same way.

Keep `SameSite`, add a token or custom-header check for changes, and check `Origin`.

---

### Q16. What is SQL injection, and how do you prevent it in .NET?

> **The idea:** The problem is mixing input into the query text. Send values separately as parameters, so they can't change what the query does.

**Short answer:** **SQL injection** happens when untrusted input is joined into a SQL statement as text. Then the input changes the **shape** of the query instead of being treated as data. The fix is **parameterised queries** everywhere (EF Core LINQ, `FromSqlInterpolated`, Dapper parameters, `SqlParameter`).

For things that cannot be parameters (column names, sort order), use a list of allowed values. Give the database account **least privilege**. Add a WAF (web application firewall) as an extra layer, never as the fix.

**Full answer:**

**VaultPay's finding** was in an old report endpoint that let merchants sort invoices:

```csharp
// VULNERABLE: input becomes SQL
var sql = $"SELECT * FROM Invoices WHERE MerchantId = '{merchantId}' ORDER BY {sortColumn}";
var rows = await connection.QueryAsync<Invoice>(sql);
```

A `sortColumn` value such as `Amount; DROP TABLE ...` or a `UNION SELECT` would change the statement. The pen tester proved it with a harmless delay command.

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

Extra layers to limit the damage:

| Layer | VaultPay control |
|---|---|
| **Code** | Parameterised queries, allowed lists for names, a Roslyn analyser (C# code checker) and a review rule that bans `FromSqlRaw` with joined strings |
| **Identity** | The report service connects with its **managed identity** (Microsoft Entra sign-in to Azure SQL) as a database user with `SELECT` on the report views only |
| **Database** | Row-Level Security by `MerchantId`; no `db_owner` (full control) for apps |
| **Edge** | Azure Front Door WAF with the Default Rule Set (DRS 2.2) to catch obvious attacks |
| **Detection** | Defender for SQL alerts on patterns that look like injection |

**What great candidates add:**
- Stored procedures (queries saved in the database) **are not safe automatically**. One that builds SQL text and runs it with `EXEC(@sql)` can still be injected. Use `sp_executesql` with parameters.
- The same kind of bug exists in **NoSQL** (operator injection in Mongo-style queries), **LDAP** (directory queries), **operating system commands** and **LLM prompts**. The rule "keep data out of the code channel" applies to all. Chapter 8 covers prompt injection.
- Errors that show SQL messages to the client help the attacker. Return a general error with a correlation ID.

**Red flags:**
- "We escape single quotes."
- "Our ORM makes injection impossible." (Until someone uses a raw-SQL API.)
- "The WAF blocks SQL injection."

**Interviewer / CISO follow-up:** *A team says "we validate input with a regex, so we don't need parameters". What do you say?*

**Answer:** Checking input is useful (reject a `sortKey` that is not one of three words). But it is not a replacement. It is easy to get wrong, must be right everywhere for ever, and attackers know more tricks with text than your regex does.

Parameters make injection of values **impossible by design**. Allowed lists do the same for names. Keep the checks as an extra layer.

**Interviewer / CISO follow-up:** *Why does the database identity matter if the code is fixed?*

**Answer:** Because the code will not stay fixed for ever: the next endpoint, the next contractor, the next raw query. If the report service's account can only `SELECT` from report views, and RLS (row-level security) limits rows by merchant, things change.

An injection bug becomes a small problem instead of a breach. And with a managed identity, there is no SQL password in a connection string to leak. That also stops the kind of incident Amit had in month 2.

---

### Q17. What is CORS? Does it protect your API?

> **The idea:** CORS is a rule that browsers follow about which sites may read a response. It doesn't stop other programs calling your API.

**Short answer:** **CORS (Cross-Origin Resource Sharing)** is a browser feature that lets a server **loosen** the **same-origin policy** for certain sites. It decides whether JavaScript on `https://app.vaultpay.example` may **read** responses from `https://api.vaultpay.example`. It does not control access to your API.

It does not stop `curl`, scripts, servers or attackers from calling you. Simple requests are still **sent**, even when the browser blocks reading the answer. The dangerous setup is **echoing back any `Origin` with `Access-Control-Allow-Credentials: true`**.

Then any website can read signed-in responses as the user.

**Full answer:**

*"So CORS protects our API?"* asks the interviewer, with a friendly face.

*"No,"* says the candidate. *"It's a rule for browsers. A program without a browser doesn't ask."*

**Same-origin policy** first. By default, a script from one origin (scheme + host + port) can send many requests to another origin, but cannot **read** the answers. CORS lets a server say "these origins may read my answers".

For requests that are not "simple" (custom headers like `Authorization`, JSON bodies, methods other than GET/POST/HEAD), there is one more step. The browser first sends a **preflight** (a question asking for permission):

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

**VaultPay's month-5 finding:** the merchant API's CORS code **echoed back** whatever `Origin` the request sent, with credentials allowed. The reason was "because the wildcard `*` didn't work with cookies". Browsers refuse `Access-Control-Allow-Origin: *` together with credentials.

So a developer "fixed" it by sending the origin back. The result: any website a signed-in merchant visited could read that merchant's invoices through the browser.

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
| "CORS protects our API from attackers" | Only browsers apply it. `curl` ignores it. Your API still needs authentication and authorisation. |
| "CORS prevents CSRF" | A simple form POST is sent with no preflight. CORS only blocks **reading** the answer. |
| "`*` is fine for a public API" | It is, **without credentials**, for data that is really public. |
| "Echoing the Origin is the same as a list of allowed sites" | It is the same as `*` with credentials, which browsers forbid on purpose. |

> **Attacker's view:** a CORS rule that echoes any origin, with credentials, turns every signed-in GET into a way to steal data. The attacker only needs a signed-in user to visit one page.

**What great candidates add:**
- With a **BFF on the same origin** as the app, you often need no CORS at all. The browser calls `app.vaultpay.example/api/...`, and the BFF calls the APIs from the server.
- Watch for allowing the `null` origin (sandboxed frames and some redirects send `Origin: null`) and careless ending checks (`endsWith("vaultpay.example")` also matches `evilvaultpay.example`).
- CORS can be set in two places on Azure (App Service platform CORS and your app's code). Set only one, or they will conflict.

**Red flags:**
- "We enabled CORS for security."
- Allowing all origins with credentials.
- Thinking a blocked CORS response means the request didn't reach the server.

**Interviewer / CISO follow-up:** *The browser blocked a cross-origin POST because of CORS. Did the server process it?*

**Answer:** Possibly yes. A **simple** request (a form-style POST with no custom headers) has no preflight. The browser sends it, the server processes it, and only **reading** the response is blocked.

That is why CSRF defences are separate. For a request **with preflight**, the real request is not sent if the preflight fails. Never rely on CORS to stop data changes.

**Interviewer / CISO follow-up:** *Where would you configure CORS in VaultPay's stack: Front Door, API Management or the app?*

**Answer:** In **one** place, as close to the API's owner as makes sense. VaultPay uses the `cors` policy in **Azure API Management** for the public merchant API (one allowed list, kept in version control with the API definitions).

The web app needs none, because it goes through its BFF on the same origin. Front Door passes headers through. Copying CORS rules into several layers creates conflicting headers, which browsers reject.

---

### Q18. What happens during an HTTPS connection? What does TLS actually protect?

> **The idea:** TLS protects data while it travels and proves which server you reached. It doesn't fix bugs in what happens at either end.

**Short answer:** TLS gives you three things:

- **confidentiality** (encryption);
- **integrity** (changes are detected);
- **server authentication** (the certificate proves you are talking to `api.vaultpay.example`).

In a **TLS 1.3** handshake (setup), the client sends the cipher suites (encryption methods) it supports and a key share. The server replies with its key share and its **certificate**, signed by a trusted CA, plus a signature that proves it holds the private key.

Both sides make session keys with **temporary Diffie-Hellman** (a way to agree a secret). So old sessions stay safe if the server key leaks later (forward secrecy). Data flows after one round trip.

TLS protects data **in transit** (on the way) only. It says nothing about who the **user** is or what they may do.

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
| **SNI** (Server Name Indication) | Tells the server which host's certificate to show (one IP address, many domains) |
| **Key share / ECDHE** | Both sides work out the same secret without ever sending it. New keys every session, so there is **forward secrecy**. |
| **Certificate chain** | Ties the public key to the host name, confirmed by a CA the client trusts |
| **CertificateVerify** | Proves the server holds the matching **private key** (a stolen certificate alone is useless) |
| **Finished** | Both sides confirm nobody changed the handshake |
| **AEAD ciphers** (AES-GCM, ChaCha20-Poly1305) | Encrypt every record and detect changes to it |

**What TLS does not protect:**

- data at either end (a hacked server reads everything);
- **metadata** (IP addresses, and the host name in SNI unless Encrypted Client Hello is used);
- what the signed-in **user** may do;
- traffic after TLS has **ended** (been decrypted).

The last one matters at VaultPay.

**VaultPay's month-3 crisis** (Chapter 5): TLS ended at the old Application Gateway (a web load balancer). Traffic to the backends then ran as **plain HTTP** across one open virtual network, "because it's internal". The fix was encryption all the way.

Front Door ends the client's TLS connection. It then **encrypts again** to the backend over Private Link. This is a private network path. It needs Front Door Premium, and check which backend types support it.
Services talk HTTPS to each other. Every public host uses HSTS (a rule that the browser must use HTTPS).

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

> **Auditor's view:** PCI DSS v4.0.1 requires strong cryptography for card data over open, public networks. It also requires a list of trusted keys and certificates.
> Rekha's evidence includes the TLS policy on Front Door and APIM (TLS 1.2 minimum, 1.3 preferred). It also includes the certificate list in Key Vault with expiry alerts, and the HSTS setup.

> 🔗 **Deep dive:** [Chapter 5 · Zero Trust network and application architecture](#sec-zero-trust) covers private endpoints, WAF and mTLS. The front-door choices are in [Azure: global and regional load balancing](#az-load-balancing). The path of a request from DNS to TLS is in [System Design Q1](#sd-interview-tier1).

**What great candidates add:**
- **HSTS** stops the first request being downgraded (`http://` to an attacker's proxy). **Preload** (the browser ships knowing your site) protects even the first visit.
- **mTLS** adds **client** certificates, so the server also checks the client's identity. It is useful for partner business-to-business APIs. It is often too much between your own services, when managed identity and Entra tokens already identify them.
- Certificates are becoming **shorter-lived** across public certificate authorities. So automate renewal (Front Door managed certificates, Key Vault auto-renewal with a connected CA). Check the current CA/Browser Forum timeline.
- TLS 1.0 and 1.1 are retired across Azure services. Set minimum TLS 1.2 on every resource that has the setting (check the current docs for each service).

**Red flags:**
- "HTTPS means the site is safe." (It means the connection is private and you reached the right host.)
- "We terminate TLS at the load balancer, so internal traffic doesn't need it."
- Turning off certificate checking in an `HttpClient` to "fix" a development error, and releasing it.

**Interviewer / CISO follow-up:** *A developer's `HttpClient` throws a certificate error calling a partner, and they set `ServerCertificateCustomValidationCallback` to return true. Why is that a critical finding?*

**Answer:** It turns TLS into encryption **to whoever answers**. Any attacker on the network path can show any certificate and read or change everything, including bearer tokens and payout instructions. Integrity and server identity checking are gone.

Fix the real cause (a missing middle certificate, a private CA you need to trust on purpose, or a wrong host name). Add a CI rule that flags that callback. Treat any token that crossed that connection as possibly exposed.

**Interviewer / CISO follow-up:** *What's forward secrecy, and why does it matter for a breach?*

**Answer:** Forward secrecy means session keys come from **temporary** Diffie-Hellman exchanges. So they can never be worked out from the server's long-term private key. An attacker may record encrypted traffic today and steal the certificate key next year.

They still cannot decrypt the recording. TLS 1.3 requires forward secrecy. For a payments company, a key stolen later does not expose years of past transactions.

**Interviewer / CISO follow-up:** *When would you choose mTLS between VaultPay's services over Entra tokens?*

**Answer:** Rarely. Inside Azure, **managed identities and Entra tokens** already give each service an identity you can check, with permissions for each API. There are no certificates to renew. mTLS adds certificate management for little extra value.

Choose mTLS for **outside partners** whose systems cannot do OAuth well, for rules that name it. Or use it as a network control in a service mesh (a layer for service traffic). The Kubernetes track covers it later.

Even then, keep tokens for permissions. mTLS tells you **which service** is calling, not **which user** it acts for.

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

- [Tier 2](#sec-interview-tier2), on these topics:
  - PKCE, native apps, token storage, the BFF token handler, refresh token rotation.
  - On-Behalf-Of, Entra and External ID, multi-tenant `tid` validation, Conditional Access and CAE.
  - Managed identity, workload identity federation, Key Vault.
  - BOLA, BFLA (calling functions you should not), SSRF (making a server call addresses for you).
  - JWT validation pitfalls, CSP, rate limiting and STRIDE.
- [Tier 3](#sec-interview-tier3): principal and architect scenarios.
- [Cheat sheet and OAuth flow decision matrix](#sec-cheatsheet).
- Chapters: [tokens](#sec-tokens), [OAuth flows](#sec-oauth-flows), [Entra and authorisation](#sec-entra-authz), [eliminating secrets](#sec-managed-identity), [Zero Trust](#sec-zero-trust), [threat modelling](#sec-threat-modeling), [OWASP web and API](#sec-owasp-web-api), [OWASP for LLMs](#sec-owasp-llm), [secure SDLC](#sec-devsecops).
- Related tracks: [Services: security, secrets and governance](#services-security), [Services: gateways](#services-gateways), [Design Patterns: gatekeeper and federated identity](#dp-ops-security).

## Summary

- Authentication proves identity. Authorisation decides access to each object.
- Decoding a JWT is not validating it.
- Use authorisation code with PKCE for user sign-in.
- Store passwords only if you must, with a slow salted hash.
- Keep data separate from code to stop XSS and SQL injection.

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
