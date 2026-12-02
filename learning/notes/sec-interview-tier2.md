---
title: Interview bank · Tier 2, PKCE, BFF, Entra, managed identity, BOLA and SSRF
track: Security and Identity
date: 2026-12-02
summary: Twenty-two applied security and identity questions, from PKCE mechanics, native-app sign-in and the BFF token handler to On-Behalf-Of, Entra External ID, multi-tenant tid validation, Conditional Access, managed identity, workload identity federation, Key Vault, BOLA, BFLA, mass assignment, SSRF to IMDS, JWT validation pitfalls, CSP, APIM rate limiting and STRIDE, each with a VaultPay answer and CISO follow-ups.
---

## In short

This is part 2 of the Security and Identity interview bank: **Q19–Q40**. Tier 1 asked "do you know what a token is and how the classic web attacks work?" Tier 2 asks the harder question: **can you design and defend a real system?** These are the questions where senior engineers either show they've shipped identity and API security in production or reveal they've only read about it.

The questions cover:

- browser and mobile clients: PKCE, native-app sign-in, token storage, the **BFF token handler** and refresh token rotation;
- service-to-service and Entra: On-Behalf-Of, Entra ID vs Entra External ID, multi-tenant `tid` validation, app roles vs groups, Conditional Access and CAE;
- zero-secret workloads: system-assigned vs user-assigned managed identity, `DefaultAzureCredential` pitfalls, workload identity federation, Key Vault RBAC;
- API attacks: BOLA, BFLA, mass assignment, SSRF to the Instance Metadata Service, and JWT validation pitfalls;
- edge and design defences: CSP, rate limiting at Azure API Management, and STRIDE.

> **Aha!** In Tier 2, every good answer names **a boundary** and **a failure**. The boundary is where trust changes: browser to BFF, BFF to Entra, service to service, tenant to tenant. The failure is what an attacker does at that boundary when you get it wrong. "We use PKCE" scores little. "PKCE binds the code to the instance that started the flow, so a malicious app that intercepts the redirect on Sonal's Android build can't redeem it" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Boundary thinking** | You say where trust changes and what crosses it: a code, a token, a cookie, an identity. |
| **Attack realism** | You describe the attacker's actual steps, at the level needed to justify the fix. |
| **Standards fluency** | You cite RFC 9700, RFC 10017, OWASP API Top 10 2023 correctly, and know OAuth 2.1 is still a draft. |
| **Platform depth** | You know the Entra, Azure.Identity, Key Vault and APIM settings, and hedge what changes often. |
| **Proportionality** | You don't reach for mTLS or a service mesh when a managed identity and a scoped role will do. |

### The answer framework

Same five beats as [Tier 1](#sec-interview-tier1), with a boundary and an attacker on every step:

```mermaid
flowchart TB
  B["1 · Boundary<br/>Where does trust change, and what crosses it?"]
  M["2 · Mechanism<br/>The exact requests, claims and checks"]
  A["3 · Attack<br/>What breaks when one check is missing"]
  C["4 · Control and cost<br/>The fix, the trade-off, the residual risk"]
  E["5 · Evidence<br/>How you would prove it to an auditor"]
  B --> M --> A --> C --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#sec-interview-tier1) | Q1–Q18 | Tokens, OAuth and OIDC basics, hashing and the classic OWASP web risks |
| **Tier 2 (this page)** | Q19–Q40 | PKCE, BFF, Entra, managed identity, BOLA, SSRF, JWT pitfalls, CSP, rate limiting and STRIDE |
| [Tier 3](#sec-interview-tier3) | Q41 onwards | Principal and architect scenarios, breach response and audit design |

```mermaid
quadrantChart
  title Where VaultPay's Tier 2 topics sat at the start of month 1
  x-axis Rare in practice --> Common in practice
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Monitor
  quadrant-4 Hygiene
  BOLA on invoices: [0.85, 0.92]
  Tokens in localStorage: [0.78, 0.70]
  Secrets in pipelines: [0.82, 0.86]
  SSRF to IMDS: [0.35, 0.88]
  Missing tid check: [0.30, 0.80]
  JWT alg confusion: [0.15, 0.75]
  Missing CSP: [0.70, 0.45]
  No rate limits: [0.65, 0.40]
```

Keep the [cheat sheet and OAuth flow decision matrix](#sec-cheatsheet) open. For the story behind every answer, start with [the VaultPay story](#sec-story).

> **Try this yourself:** for each question, answer the CISO follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Browser and mobile clients

### Q19. How does PKCE work, step by step, and what attack does it actually stop?

**Short answer:** PKCE (RFC 7636, "pixy") binds an authorization code to the client **instance** that started the flow. The client generates a random **`code_verifier`** (43–128 characters), sends its SHA-256 hash, the **`code_challenge`** (with `code_challenge_method=S256`), on the `/authorize` request, and later sends the plain verifier on the `/token` request. The authorization server hashes the verifier and checks it matches the stored challenge. An attacker who **intercepts the code** (a malicious app claiming the same redirect scheme, a leaked log, a referrer) can't redeem it without the verifier, which never left the legitimate client. RFC 9700 recommends PKCE for **all** clients, confidential ones included, because it also stops **code injection**.

**Full answer:**

The analogy: you hand in your coat and keep half of a torn ticket. The cloakroom keeps the other half's **fingerprint**. Someone who steals the claim number can't collect the coat without the matching half.

```mermaid
sequenceDiagram
  participant App as VaultPay Android app
  participant Br as System browser
  participant E as Entra External ID
  App->>App: code_verifier is 64 random URL safe characters
  App->>App: code_challenge is BASE64URL of SHA256 of code_verifier
  App->>Br: Open /authorize with response_type code, client_id, redirect_uri, scope, state, code_challenge, code_challenge_method S256
  Br->>E: GET /authorize
  E->>E: Store code_challenge with the code it will issue
  E-->>Br: Sign-in, MFA, then 302 to the redirect URI with code and state
  Br-->>App: App Link delivers code and state
  App->>E: POST /token with grant_type authorization_code, code, redirect_uri, client_id, code_verifier
  E->>E: BASE64URL of SHA256 of code_verifier equals stored challenge
  E-->>App: access_token, id_token, refresh_token
```

```mermaid
sequenceDiagram
  participant Mal as Malicious app on the same phone
  participant E as Entra External ID
  Note over Mal: It registered the same custom URL scheme and received the code
  Mal->>E: POST /token with the stolen code, no verifier or a guessed one
  E->>E: Hash does not match the stored challenge
  E-->>Mal: 400 invalid_grant
```

**Why S256, not `plain`?** With `plain`, the challenge **is** the verifier, so anyone who sees the `/authorize` request (it's in the browser URL) learns the verifier too. S256 sends only a hash; the verifier stays inside the app until the back-channel token request.

**The two attacks PKCE stops:**

| Attack | How it works | Why PKCE stops it |
|---|---|---|
| **Code interception** | A malicious app or a log captures the code on its way back to the client | The attacker doesn't have the verifier |
| **Code injection** | An attacker injects **their own** stolen code into a victim's client session, so the victim's client redeems it | The victim's client sends **its** verifier, which doesn't match the challenge bound to the injected code |

The second one is why RFC 9700 wants PKCE **even for confidential clients** like VaultPay's web BFF: client authentication proves the right *client* redeems the code, but not that the code came from the right *session*. (The OIDC `nonce` gives a similar protection; PKCE is the general one.)

```csharp
// Generating a verifier and challenge (MSAL and Microsoft.Identity.Web do this for you)
var verifier = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32)); // 43 chars
var challenge = Base64UrlEncoder.Encode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
```

> 🔗 **Deep dive:** [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows) shows PKCE in every flow, and the decision matrix is in the [cheat sheet](#sec-cheatsheet).

**What great candidates add:**
- **PKCE downgrade**: if an attacker strips the challenge from the `/authorize` request, a server that then accepts a token request *without* a verifier is vulnerable. A correct authorization server rejects a verifier when no challenge was sent and, ideally, requires PKCE for public clients.
- PKCE replaces the client secret for public clients; it does **not** make a public client confidential. The token endpoint still can't tell a genuine VaultPay app from a cloned one.
- MSAL (iOS, Android, JavaScript, .NET) always uses PKCE with S256. If you're writing verifier code yourself, ask why.

**Red flags:**
- "PKCE encrypts the code."
- "We use `plain` because it's simpler."
- "Our web app is confidential, so it doesn't need PKCE."

**Interviewer / CISO follow-up:** *Sonal asks: "We use PKCE, so can we keep using a custom URL scheme like `vaultpay://callback`?" What do you say?*

**Answer:** PKCE means a stolen code is useless, so a custom scheme is no longer catastrophic. But any app can register `vaultpay://`, and an attacker's app could still **phish** the user by showing a fake sign-in page from that scheme, and see `state` values and error messages. Prefer **claimed HTTPS redirects** (iOS Universal Links, Android App Links), which the OS only delivers to the app that proves it owns `vaultpay.example` through the associated-domains file. Keep PKCE either way.

**Interviewer / CISO follow-up:** *Why does the verifier need to be random and at least 43 characters?*

**Answer:** Because the challenge appears in the browser URL, so an attacker may see it. If the verifier were short or predictable, they could brute-force or guess a value whose hash matches. 32 random bytes (43 base64url characters) gives 256 bits of entropy, which can't be guessed. It must also be **one per flow**, never reused, or a verifier leaked from one flow works for another.

---

### Q20. VaultPay's mobile app used ROPC. How should a native mobile app sign users in?

**Short answer:** Use **authorization code with PKCE in the system browser** (RFC 8252, "OAuth 2.0 for Native Apps"): `ASWebAuthenticationSession` on iOS, Custom Tabs on Android, which MSAL handles for you. Use **claimed HTTPS redirect URIs** (Universal Links, App Links), keep tokens in the **Keychain** or **Android Keystore**-backed storage, and get refresh tokens that are rotated or bound to the device. Never ROPC (RFC 9700: **MUST NOT**), and never an embedded WebView for sign-in, because the app can read everything typed into it.

**Full answer:**

**VaultPay's week-2 crisis:** Sonal's apps had a native login screen that POSTed the merchant's email and password straight to the token endpoint with `grant_type=password`. It was quick to build and looked nice. It also meant:

- the app **saw every password**, and so would any cloned or tampered build;
- **MFA and passkeys couldn't work**, so merchants with high payout limits had a single factor on mobile;
- Conditional Access and risk-based policies saw a bare password grant with none of the browser's signals;
- users were trained to type their VaultPay password into native screens, which is what phishing apps look like.

```mermaid
flowchart LR
  subgraph Before ["Week 2, ROPC"]
    A1["Native login form<br/>app sees the password"] --> T1["POST token endpoint<br/>grant_type password"]
  end
  subgraph After ["Week 4, code plus PKCE"]
    A2["App starts sign-in"] --> SB["System browser sheet<br/>Entra External ID page"]
    SB --> PK["Passkey or password plus MFA"]
    PK --> RL["Code returned by App Link"]
    RL --> T2["POST token endpoint<br/>code plus code_verifier"]
  end
```

The target flow is Q19's sequence diagram. The pieces that make it secure on a phone:

| Piece | Why |
|---|---|
| **System browser** (`ASWebAuthenticationSession`, Custom Tabs) | The app can't read the page; users see the real address; the identity provider's session cookie gives SSO across apps |
| **PKCE S256** | A code intercepted by another app is useless |
| **Claimed HTTPS redirect** | Only the app that owns `vaultpay.example` receives the code |
| **Secure token storage** | iOS Keychain with an appropriate accessibility class; Android Keystore-backed storage. MSAL's cache does this. |
| **Refresh token protection** | Rotation with reuse detection, or device binding where the platform supports it |
| **No embedded WebViews** | A WebView is part of the app, so the app can inject script and read credentials |

```swift
// iOS, shape only: MSAL uses ASWebAuthenticationSession and PKCE under the hood
let config = MSALPublicClientApplicationConfig(
    clientId: "<vaultpay-ios-client-id>",
    redirectUri: "msauth.com.vaultpay.app://auth",   // MSAL's brokered redirect format; check the current docs
    authority: try MSALCIAMAuthority(url: URL(string: "https://vaultpay.ciamlogin.com/")!))
let app = try MSALPublicClientApplication(configuration: config)
let params = MSALInteractiveTokenParameters(
    scopes: ["api://vaultpay-merchant/invoices.read"],
    webviewParameters: MSALWebviewParameters(authPresentationViewController: self))
app.acquireToken(with: params) { result, error in /* store nothing yourself; MSAL caches in the Keychain */ }
```

> **Watch out!** Microsoft Entra External ID also offers **native authentication**, an API that lets the app render its own sign-in screens for supported methods. It's a supported product, not ROPC, but it gives up some of what the browser gives you: SSO with the web, the visible address bar, and some phishing resistance. Treat it as a deliberate UX trade-off with Mukund's sign-off, and check the current docs for which methods and protections it supports.

> 🔗 **Deep dive:** [Chapter 2](#sec-oauth-flows) covers native apps, device code and the full flow matrix.

**What great candidates add:**
- The mobile app's **API** must not trust anything the app asserts about itself. A rooted phone or a patched APK can call the API with a valid user token. App attestation (App Attest, Play Integrity) raises the bar but doesn't replace server-side authorisation.
- Workforce apps can use a **broker** (Microsoft Authenticator, Company Portal) for device-bound SSO and Conditional Access device compliance. Merchants on External ID don't have that, so risk controls sit server-side.
- Biometric unlock of the app is **local**: it gates access to the stored refresh token; it's not authentication to VaultPay.

**Red flags:**
- "We use a WebView so the login matches our brand."
- "ROPC is fine because it's our own first-party app."
- Storing tokens in `UserDefaults` or plain `SharedPreferences`.

**Interviewer / CISO follow-up:** *Brijesh says the system-browser sheet "looks unprofessional" and hurts conversion. How do you answer without losing the argument?*

**Answer:** With options, costs and data. Option 1: keep the browser but **brand** the External ID pages (logo, colours, custom domain where supported) so it looks like VaultPay, and enable **passkeys** so sign-in is one tap and faster than typing a password. Option 2: External ID **native authentication**, accepting the trade-offs above, with compensating controls. Option 3 (ROPC) isn't on the table: it's a MUST NOT in RFC 9700, it blocks MFA for merchants who move money, and it would be a PCI finding. Then measure: VaultPay's passkey pilot cut sign-in time and support tickets, which is the number Brijesh cares about.

**Interviewer / CISO follow-up:** *An attacker extracts the client ID from the APK and builds a fake app. What can they do?*

**Answer:** They can start a real sign-in flow with VaultPay's client ID, but the redirect goes to a claimed HTTPS link that only the genuine app receives, so the code never reaches them. If they use a custom scheme instead, Entra rejects it because only registered redirect URIs are allowed. What they **can** do is phish: show a fake login page. That's why passkeys (bound to the real domain, so they won't work on a fake page) and user education matter more than hiding the client ID, which was never secret.

**Interviewer / CISO follow-up:** *Where should the mobile app keep the refresh token, and what happens if the phone is stolen?*

**Answer:** In the Keychain or Keystore-backed storage, through MSAL's cache, with an accessibility class that excludes backups and requires the device to be unlocked. If the phone is stolen while unlocked, the attacker has a live session, so high-risk actions (new payee, payout above a threshold) require step-up with a passkey or biometric-backed key. The merchant can revoke sessions from the web console, which revokes refresh tokens; access tokens die within the hour.

---

### Q21. Compare the options for storing tokens in a browser app. Where should VaultPay's Angular app keep them?

**Short answer:** In order of preference: **don't store OAuth tokens in the browser at all**, use a BFF with an `HttpOnly`, `Secure`, `SameSite` session cookie. If tokens must be in the browser, keep the **access token in memory** (a JavaScript closure or a web worker), short-lived, and keep the **refresh token out of the browser** (token-mediating backend) or rotated with a short lifetime. `localStorage` and `sessionStorage` are readable by any script on the origin, so one XSS bug exfiltrates every token. Cookies holding raw JWTs need `HttpOnly` and CSRF defences. RFC 10017 ranks the architectures: BFF, then token-mediating backend, then browser-only.

**Full answer:**

| Option | XSS can steal it? | XSS can use it while the page is open? | Survives reload? | CSRF exposure | Verdict |
|---|---|---|---|---|---|
| `localStorage` | **Yes**, trivially | Yes | Yes | None | Avoid |
| `sessionStorage` | **Yes** | Yes | Per tab | None | Avoid |
| In-memory variable | Harder (needs to hook the app's code) | Yes | **No** | None | OK for short access tokens only |
| Web worker or service worker holding tokens | Harder still | Yes, through the worker | Service worker: partly | None | Browser-only fallback, complex |
| `HttpOnly` cookie with a JWT | No | Yes | Yes | **Yes**, needs defences | OK, but large cookies, no server revocation |
| **BFF session cookie** (`__Host-`, `HttpOnly`, opaque ID) | **No token in the browser** | Yes, through the BFF | Yes | Yes, needs defences | **Preferred** |

```mermaid
flowchart TB
  Q1{"Can you run a backend<br/>for the SPA?"} -->|"yes"| Q2{"Can every API call<br/>go through it?"}
  Q1 -->|"no"| BO["Browser-only client<br/>code plus PKCE, tokens in memory<br/>short refresh, rotation"]
  Q2 -->|"yes"| BFF["BFF<br/>cookie session, tokens server side"]
  Q2 -->|"no, direct calls needed"| TM["Token-mediating backend<br/>refresh token server side<br/>access token in memory"]
```

The key insight interviewers want: **"XSS can steal it" and "XSS can use it" are different.** A successful XSS can always act as the user while the tab is open, whatever you do. What storage changes is whether the attacker **walks away with a credential** that works from their own machine, for hours or months. A refresh token in `localStorage` is a months-long breach; an opaque session cookie the script can't read ends when the user closes the tab or the session is revoked.

**VaultPay's week-2 crisis:** the Angular app used a popular OIDC library configured to cache tokens in `localStorage`, including a refresh token. In month 5, the stored XSS in merchant notes (Tier 1, Q14) appeared in a merchant-facing view too. With the old set-up, the payload could have read and shipped every visiting merchant's refresh token. By then the app was on a BFF, so the payload found nothing worth stealing.

> 🔗 **Frontend implementation:** Angular's cookie and interceptor set-up is in [Angular: HTTP, interceptors and security](#ng-http/h-the-production-code); the React BFF and storage trade-offs are in [React security](#react-security/h-trade-offs-and-anti-patterns).

**What great candidates add:**
- **Entra treats SPA refresh tokens differently**: tokens issued to a "Single-page application" redirect URI have a fixed lifetime of **24 hours** (check the current docs), which limits the damage but also forces a full re-login daily.
- **Sender-constrained tokens** (DPoP, RFC 9449) make a stolen token useless from another machine, if the private key is non-extractable (WebCrypto with `extractable: false`). Support varies by provider; check what Entra supports before designing around it.
- Third-party-cookie blocking killed the old "silent renew in a hidden iframe" pattern, which is why reload behaviour (Q22's follow-up) matters so much.

**Red flags:**
- "`localStorage` is fine because we have a CSP." (CSP reduces XSS risk; it doesn't remove it.)
- "Encrypt the token in `localStorage`." (The decryption key is in the same JavaScript.)
- Not distinguishing "steal" from "use".

**Interviewer / CISO follow-up:** *Shobha asks why you don't just put the access token in an `HttpOnly` cookie and let the API read it. What are the trade-offs?*

**Answer:** It removes token theft by script, which is good. But now the **API** is cookie-authenticated, so it needs CSRF defences; the cookie is sent to every request on that domain, so it can bloat (Entra tokens with many claims run to kilobytes); the API must share a site with the SPA for `SameSite` to work; and you still have no server-side way to end the session except waiting for expiry. A BFF gets all the benefits with a tiny opaque cookie and server-side revocation, and keeps APIs on clean bearer tokens. That's why RFC 10017 ranks it first.

**Interviewer / CISO follow-up:** *Is a service worker that holds tokens and attaches them to fetches a good compromise?*

**Answer:** It's the strongest of the **browser-only** options: the main page's scripts never see the token, so a simple XSS can't read it. But XSS can still make requests that the worker decorates, so it doesn't stop "use"; service workers are complex to get right (registration, updates, scope, multiple tabs); and an attacker with script execution may be able to register or influence the worker in some set-ups. If you can run a backend, the BFF is simpler and stronger. VaultPay considered it for a static marketing calculator and decided it didn't need tokens at all.

---

### Q22. Explain the BFF token handler pattern. How does it work, and what does it cost?

**Short answer:** A **Backend for Frontend** is a small server-side component, on the **same site** as the SPA, that acts as a **confidential OAuth client**. It runs the authorization code flow (with PKCE), keeps access and refresh tokens **server-side** (in an encrypted cache keyed by session), and gives the browser only an **opaque, `HttpOnly`, `Secure`, `SameSite` session cookie**. The SPA calls the BFF (`/bff/api/...`); the BFF attaches the right access token, refreshes it when needed, and forwards the call. The browser never sees a token. The costs: a stateful component to run and scale, an extra network hop, and CSRF defences, because the browser now authenticates with a cookie.

**Full answer:**

```mermaid
sequenceDiagram
  participant SPA as Angular SPA on app.vaultpay.example
  participant BFF as Web BFF on app.vaultpay.example/bff
  participant R as Redis token cache
  participant E as Microsoft Entra External ID
  participant API as Invoices API
  SPA->>BFF: GET /bff/login
  BFF-->>SPA: 302 to /authorize with code, PKCE, state, nonce
  Note over SPA,E: User signs in at External ID, code comes back to /bff/signin-oidc
  BFF->>E: POST /token with code, code_verifier, client assertion
  E-->>BFF: id_token, access_token, refresh_token
  BFF->>R: Store tokens encrypted, keyed by session ID
  BFF-->>SPA: Set-Cookie __Host-vp-session with HttpOnly, Secure, SameSite Strict
  SPA->>BFF: GET /bff/api/invoices with the cookie and header X-CSRF 1
  BFF->>BFF: Check cookie, check X-CSRF header, check Origin
  BFF->>R: Load access token for this session
  BFF->>API: GET /invoices with Authorization Bearer access_token
  API-->>BFF: 200 invoices
  BFF-->>SPA: 200 invoices
```

**What lives where:**

| Thing | Where | Why |
|---|---|---|
| Access token | BFF cache | APIs keep using clean bearer tokens |
| Refresh token | BFF cache, encrypted | Never reachable by browser script |
| Session cookie | Browser, `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Strict` or `Lax` | Opaque; meaningless without the server-side session |
| Client credential | BFF, as a certificate in Key Vault or a federated credential | Makes the BFF a confidential client |
| CSRF defence | BFF: `SameSite`, plus a required custom header and an `Origin` check | Cookies are sent automatically |

**VaultPay's implementation** (Chapter 2): ASP.NET Core with `Microsoft.Identity.Web` for the OIDC flow and token acquisition, a distributed token cache in Azure Managed Redis, and YARP to forward `/bff/api/*` routes, adding the access token per route. The same BFF serves the Angular app's static files, so it's genuinely same-origin and no CORS is needed.

```csharp
builder.Services
    .AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("ExternalId"))
    .EnableTokenAcquisitionToCallDownstreamApi()
    .AddDistributedTokenCaches();

builder.Services.Configure<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme, o =>
{
    o.Cookie.Name = "__Host-vp-session";
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.SlidingExpiration = true;
    o.ExpireTimeSpan = TimeSpan.FromHours(8);
});

// Every /bff/api call must carry the custom header: a cross-site page can't add it without a CORS preflight we refuse
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/bff/api") && ctx.Request.Headers["X-CSRF"] != "1")
    { ctx.Response.StatusCode = 403; return; }
    await next();
});
```

> **Attacker's view:** against a BFF, XSS can still **ride** the session while the tab is open: script calls `/bff/api/...`, the browser adds the cookie, the BFF obliges. What the attacker can't do is leave with a refresh token and use it from their own laptop next week. The BFF shrinks the breach from "months, anywhere" to "while the victim's tab is open".

> 🔗 **Deep dive:** the pattern's architecture and ownership questions are in [Design Patterns: Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends) and [Services: Backend for Frontend](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest). The React implementation is in [React security](#react-security/h-the-production-code).

**What great candidates add:**
- **RFC 10017** (BCP 212, August 2026) is the current guidance for browser-based apps, and it ranks BFF first, then token-mediating backend, then browser-only.
- The BFF must be **thin**: authentication, token handling and forwarding. Business logic in it becomes a second, unreviewed API.
- Scale: the BFF is stateful only through the token cache, so any instance can serve any request. The token cache needs encryption at rest, eviction and a plan for Redis outages (users re-authenticate; never fail open).
- **Logout** must clear the server-side session and token cache, not just the cookie, and call the identity provider's end-session endpoint.

**Red flags:**
- "The BFF prevents XSS."
- A BFF on a different site from the SPA, so `SameSite` cookies don't flow and someone "fixes" it with `SameSite=None`.
- Proxying any URL the SPA asks for (an open proxy and an SSRF waiting to happen). Routes must be an explicit allow-list.

**Interviewer / CISO follow-up:** *Your SPA uses Authorization Code Flow with PKCE and stores the access token in memory, but users complain they get logged out every time they refresh the browser tab. How do you solve this without exposing refresh tokens to XSS attacks?*

**Answer:** First, say **why** it happens. Memory is wiped on reload, so the access token is gone. The SPA then needs a new one without user interaction. The traditional trick was a **hidden iframe** calling `/authorize` with `prompt=none`, relying on the identity provider's session cookie. Modern browsers block or partition **third-party cookies** in iframes, so the identity provider can't see its session from inside the iframe, the silent request fails with `login_required`, and the user is bounced to the login page. Persisting the refresh token in `localStorage` would "fix" it by handing every future XSS a long-lived credential, which is the thing we must not do.

The fix, in order of preference (this is the RFC 10017 ranking):

**1. Move to a BFF (VaultPay's choice).** The BFF is the confidential client and holds the refresh token in an encrypted server-side cache. The browser holds only an `HttpOnly`, `Secure`, `SameSite=Strict`, `__Host-` session cookie. On reload, nothing needs to be "restored" in JavaScript: the SPA boots and asks the BFF who the user is.

```mermaid
sequenceDiagram
  participant SPA as Angular SPA after F5
  participant BFF as Web BFF
  participant R as Token cache
  participant E as Microsoft Entra External ID
  SPA->>BFF: GET /bff/user with the session cookie and X-CSRF 1
  BFF->>R: Look up session
  R-->>BFF: Session found, access token expired
  BFF->>E: POST /token with grant_type refresh_token, client assertion
  E-->>BFF: New access token and rotated refresh token
  BFF->>R: Store new tokens
  BFF-->>SPA: 200 with display name, roles, session expiry
  SPA->>SPA: Render as signed in, no redirect, no token in JavaScript
```

The session survives reloads, new tabs and browser restarts (if you choose a persistent cookie), bounded by a sliding expiry and an absolute maximum lifetime that Mukund signs off on (VaultPay: 8 hours sliding, 24 hours absolute, re-authentication for payouts). XSS can still ride the session while the tab is open, which is why CSP, output encoding and step-up for high-value actions stay in place, but there's no refresh token to steal.

**2. If the SPA must call APIs directly (a token-mediating backend).** Keep a small backend that holds the refresh token server-side behind the same `HttpOnly` cookie and exposes `POST /token-mediator/access-token`. On reload, the SPA calls it (with the cookie and a CSRF header) and gets a fresh **short-lived access token** into memory. Access tokens are exposed to XSS for their short lifetime; refresh tokens never are.

**3. If there's truly no backend (browser-only, last resort).** Restore the session with a **top-level redirect** to `/authorize?prompt=none` (written in prose here: the `prompt` parameter set to `none`). A top-level navigation is first-party, so the identity provider sees its own session cookie and returns a code silently, at the cost of a brief page flash. MSAL.js handles this pattern. If you must hold a refresh token in the browser, keep it in memory or a worker, make it short-lived and rotating with reuse detection, and accept the residual risk in writing. Never `localStorage`.

What I'd say to close: "The root cause isn't the reload; it's that a public client in a browser has nowhere safe to keep a long-lived credential. The BFF moves that credential to a place XSS can't reach."

**Interviewer / CISO follow-up:** *The BFF is now a stateful bottleneck. How do you scale it, and what happens in a regional failover?*

**Answer:** The BFF instances are stateless; state lives in the distributed token cache, so you scale out horizontally behind Front Door. For failover, replicate the cache (Azure Managed Redis active geo-replication, where available; check the current docs) or accept that a regional failover means users sign in again, which, with SSO at External ID and passkeys, is usually a one-click event. Mukund accepted "re-authenticate on regional failover" as cheaper and safer than replicating refresh tokens across regions.

**Interviewer / CISO follow-up:** *How does logout work end to end with a BFF?*

**Answer:** The SPA POSTs to `/bff/logout` (POST, with the CSRF header, so a malicious page can't log users out). The BFF deletes the session and the cached tokens, revokes the refresh token where the provider supports it, clears the cookie, and redirects the browser to External ID's end-session endpoint with an `id_token_hint` and an allowed `post_logout_redirect_uri`, so the identity provider's SSO session ends too. "Log out everywhere" is a separate admin action that revokes all of the user's sessions at the identity provider and in the BFF cache.

---

### Q23. What is refresh token rotation, and how does reuse detection catch a stolen token?

**Short answer:** With **rotation**, every time a client redeems a refresh token, the authorization server issues a **new** refresh token and **invalidates the old one**. With **reuse detection**, if an already-used refresh token is presented again, the server assumes theft (two parties hold the same token family) and **revokes the whole family**, logging both the attacker and the legitimate user out. RFC 9700 requires refresh tokens for **public clients** to be either **sender-constrained** (DPoP or mTLS) or **rotated**. Confidential clients like a BFF authenticate when they redeem, which is already a strong binding.

**Full answer:**

```mermaid
sequenceDiagram
  participant U as Legitimate app
  participant A as Attacker with a copy of RT1
  participant AS as Authorization server
  U->>AS: Redeem RT1
  AS-->>U: AT2 and RT2, RT1 marked used
  A->>AS: Redeem RT1, the stolen copy
  AS->>AS: RT1 already used, so the token family is compromised
  AS->>AS: Revoke RT2 and every token in the family
  AS-->>A: 400 invalid_grant
  U->>AS: Redeem RT2 later
  AS-->>U: 400 invalid_grant, user must sign in again
  Note over U,AS: The theft is detected and contained, at the cost of one forced sign-in
```

The race matters: whoever redeems **second** triggers detection. If the attacker redeems first, the legitimate app's next refresh trips the alarm. Either way, the stolen token's useful life is now "until the next legitimate refresh", not "months".

```mermaid
stateDiagram-v2
  [*] --> Active: issued at sign-in
  Active --> Used: redeemed, successor issued
  Used --> FamilyRevoked: presented again, reuse detected
  Active --> Expired: idle or absolute lifetime reached
  Active --> Revoked: user signs out or admin revokes
  FamilyRevoked --> [*]
  Expired --> [*]
  Revoked --> [*]
```

**Engineering details that trip teams up:**

| Issue | Fix |
|---|---|
| **Network retries**: the app sends a refresh, the response is lost, it retries with the old token and gets logged out | A short grace window for the immediately previous token, or idempotent responses for the same token within seconds |
| **Multiple tabs or threads** refreshing at once | Serialise refresh in the client (a lock or a single refresher) |
| **Absolute lifetime**: rotation alone allows infinite sliding sessions | Cap the family's total age; force re-authentication |
| **Sender constraint** | DPoP (RFC 9449) binds tokens to a key the client holds; a stolen token without the private key is useless |

**At VaultPay:** the web app uses a **BFF**, so its refresh tokens never leave the server and are redeemed with a client assertion. The **mobile apps** are public clients: they rely on the identity provider's refresh-token handling (Entra issues a new refresh token on each redemption; check the current docs for how reuse of an older token is treated rather than assuming strict reuse detection), secure device storage, and server-side session revocation from the merchant console. Where you control the authorization server (for example, a partner API with its own issuer), implement family-based reuse detection yourself.

> **Aha!** Rotation turns a silent, long-lived theft into a **noisy** event. The forced sign-in that a legitimate user sees after reuse detection is also your detection signal: log it, and alert when many users hit it at once.

**What great candidates add:**
- Rotation protects the **refresh** token. Access tokens remain bearer tokens until they expire; keep them short.
- **DPoP** is the stronger answer for public clients when the platform supports non-extractable keys (Secure Enclave on iOS, StrongBox or TEE-backed Keystore on Android, WebCrypto non-extractable keys in browsers).
- Entra has its own device-binding features for workforce scenarios (such as Token Protection in Conditional Access); scope and platform support change, so check the current docs.

**Red flags:**
- "Rotation means stolen refresh tokens don't matter."
- No handling for concurrent refreshes, so users get logged out randomly and someone disables rotation.
- Refresh tokens with no absolute lifetime.

**Interviewer / CISO follow-up:** *Reuse-detection alerts spike for Android users after a release. Attack or bug?*

**Answer:** Probably a bug, until proven otherwise. A spike tied to one platform and one release suggests the new build refreshes concurrently (two coroutines on app resume) or retries after a timeout. Check: do the reused tokens come from the **same device and IP** as the legitimate redemption seconds earlier? That's a race. Tokens redeemed from a **different** network or country are theft. Fix the client's refresh lock, add a few seconds of grace, and keep the alert, because real theft looks the same at first glance.

**Interviewer / CISO follow-up:** *Why doesn't the BFF need rotation as much as the mobile app does?*

**Answer:** Because the BFF is a **confidential client**: redeeming its refresh token requires its client credential (a certificate in Key Vault or a federated credential), and the tokens sit in a server-side cache that browser script can't reach. A stolen BFF refresh token alone can't be redeemed. The mobile app is public, so anyone holding its refresh token can redeem it, which is why RFC 9700 insists on rotation or sender-constraint for public clients.

---

## Service-to-service identity and Microsoft Entra

### Q24. What is the On-Behalf-Of flow, and why is passing the user's token straight through to downstream services wrong?

**Short answer:** **On-Behalf-Of (OBO)** lets a middle-tier API that received a user's access token exchange it at Entra for a **new** access token for a **downstream** API, still representing the same user, with the downstream API as the audience and only the scopes the middle tier is allowed. Passing the original token through means the downstream API must accept a token whose `aud` is **someone else**, so every API in the chain accepts every other API's tokens. That breaks audience isolation, lets one compromised service replay users' tokens anywhere, and loses the record of which service acted. OBO keeps the user's identity **and** a correct audience at every hop.

**Full answer:**

**VaultPay's week-2 crisis:** the payouts API received a token with `aud: api://vaultpay-payouts`, and forwarded **the same token** to the ledger API and the notifications API. To make that work, Keshav had configured the ledger API to accept a list of audiences: its own, payouts', invoices' and three others. In effect, **any token for any VaultPay API worked on the ledger**, including tokens issued to a third-party integration that had only been consented for `invoices.read`.

```mermaid
sequenceDiagram
  participant BFF as Web BFF
  participant P as Payouts API
  participant E as Microsoft Entra ID
  participant L as Ledger API
  BFF->>P: POST /payouts with Bearer token, aud payouts, scp payouts.request, user Shobha
  P->>P: Validate token for its own audience
  P->>E: POST /token with grant_type jwt-bearer, assertion is the incoming token, requested_token_use on_behalf_of, scope api://vaultpay-ledger/ledger.write, client assertion
  E->>E: Check the incoming token, the payouts app's permission on ledger, Conditional Access for Shobha
  E-->>P: New access token, aud ledger, scp ledger.write, same user oid
  P->>L: POST /ledger/entries with the new token
  L->>L: Validate aud equals ledger, scp ledger.write, user oid, appid is payouts
  L-->>P: 201 Created
```

The OBO request, in full (the `grant_type` value is the JWT bearer URN from RFC 7523):

```http
POST /<tenant-id>/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Content-Type: application/x-www-form-urlencoded

grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer
&client_id=<payouts-api-client-id>
&client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer
&client_assertion=<signed-assertion-or-federated-token>
&assertion=<the-incoming-user-access-token>
&scope=api://vaultpay-ledger/ledger.write
&requested_token_use=on_behalf_of
```

With `Microsoft.Identity.Web`, the middle tier doesn't hand-roll any of this:

```csharp
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"))
    .EnableTokenAcquisitionToCallDownstreamApi()
    .AddDownstreamApi("Ledger", builder.Configuration.GetSection("Ledger"))
    .AddDistributedTokenCaches();

// In a handler: OBO happens under the hood, using the incoming user's token
var entry = await _downstream.PostForUserAsync<LedgerEntryRequest, LedgerEntry>(
    "Ledger", request, o => o.RelativePath = "ledger/entries");
```

| Approach | Downstream sees | Audience isolation | Audit trail | Verdict |
|---|---|---|---|---|
| **Pass-through** | The user, with the wrong `aud` | Broken | "Some API, some user" | Avoid |
| **Client credentials** | The service only | Kept | User lost: "payouts did it" | Only when no user is involved |
| **OBO** | The user **and** the calling app (`azp`/`appid`) | Kept | User and service | Default for user-initiated chains |
| **Token exchange** (RFC 8693) | Configurable subject and actor | Kept | Rich (actor claims) | Generic standard; Entra's equivalent is OBO |

> 🔗 **Deep dive:** [Chapter 2](#sec-oauth-flows) covers OBO and when to use it; [Services: tokens in every service](#services-gateways/h-tokens-in-every-service) shows the microservices view.

**What great candidates add:**
- OBO only works with a **delegated user token** whose audience is the middle tier. You can't OBO an app-only token.
- **Conditional Access is re-evaluated** at each OBO exchange. If the ledger requires MFA and the user's session didn't satisfy it, Entra returns an `interaction_required` error with a **claims challenge**, which the middle tier must **bubble back** to the client so the user can step up. Swallowing it produces mysterious 500s.
- Cache OBO tokens per user (Microsoft.Identity.Web does), or every request costs a round trip to Entra.
- Deep chains (A to B to C to D) are a design smell: each hop widens the trust graph. Consider events or a coarser API.

**Red flags:**
- "We forward the `Authorization` header to downstream services."
- Configuring APIs with multiple valid audiences "for convenience".
- Using client credentials for user-initiated actions, so the ledger can't tell who asked.

**Interviewer / CISO follow-up:** *The ledger API needs to know both that Shobha asked and that it came through payouts. Where does it get each fact?*

**Answer:** From the OBO token's claims: `oid` and `tid` identify Shobha; `azp` (v2) or `appid` (v1) identifies the **client that requested the token**, which is the payouts API. The ledger authorises on both: "the user must be a merchant admin for this merchant, **and** only the payouts app may create debit entries". Revati added an allow-list of client app IDs per ledger operation, which turned an implicit trust into an explicit, auditable one.

**Interviewer / CISO follow-up:** *An OBO call fails with `AADSTS50076`-style "MFA required" errors for some users. What's happening, and how should the system respond?*

**Answer:** A Conditional Access policy on the **ledger** requires MFA (or an authentication context such as "payouts") that the user's original sign-in didn't satisfy. Entra won't mint the downstream token and returns a claims challenge. The payouts API must return a `401` with a `WWW-Authenticate` header carrying that challenge (`insufficient_claims` and the claims value) up to the BFF, which re-runs the authorization request with the `claims` parameter so the user completes MFA, then retries. Microsoft.Identity.Web has helpers for this; the error codes are Entra-specific, so check the current docs.

**Interviewer / CISO follow-up:** *When is client credentials, not OBO, the right call from payouts to ledger?*

**Answer:** When **no user** is behind the action: the nightly settlement batch, a scheduled retry of failed payouts, an event handler processing a message long after the user left. Then the service acts as itself with an app role such as `Ledger.Settle`, granted only to that service, and the ledger logs the service identity. The rule: if a human's click caused it, carry the human (OBO); if a clock or a queue caused it, use the service's own identity, with the originating user ID carried as **data** in the message for audit, never as authority.

---

### Q25. Microsoft Entra ID vs Entra External ID: what's the difference, and how should VaultPay split staff, merchants and partners?

**Short answer:** **Entra ID (workforce tenant)** is for **your own employees** and the apps they use, with B2B collaboration for invited partners. **Entra External ID in an external tenant** is Microsoft's **CIAM** offering, for **customers**: self-service sign-up, social identity providers, branded pages, and consumer-scale user management. It's the successor to **Azure AD B2C**, which reached **end of sale on 1 May 2025** and is supported until **at least May 2030**, with no new features. VaultPay should run staff in the workforce tenant, merchants and their users in an **external tenant**, and partner engineers as B2B guests in the workforce tenant.

**Full answer:**

**VaultPay's month-1 crisis:** merchants and staff lived in **one tenant**. Merchant users were created as members of the workforce tenant. That meant:

- merchant users could, by default, read parts of the **staff directory** (member users can enumerate users and groups unless that's locked down);
- Conditional Access policies written for staff (compliant devices, named locations) collided with merchants signing in from anywhere;
- licences: each merchant user counted against workforce licensing;
- a mistaken group assignment could give a merchant access to an internal app.

```mermaid
flowchart TB
  subgraph WF ["Workforce tenant, Microsoft Entra ID"]
    ST["VaultPay staff<br/>Shobha, Revati, Aniket"]
    GU["B2B guests<br/>partner engineers, auditors"]
    IA["Internal apps<br/>React admin tools, Azure portal"]
  end
  subgraph EX ["External tenant, Microsoft Entra External ID"]
    MU["Merchant users<br/>self-service sign-up"]
    SO["Social and enterprise IdPs<br/>Google, Apple, OIDC"]
    MA["Merchant apps<br/>web BFF, iOS, Android"]
  end
  ST --> IA
  GU --> IA
  MU --> MA
  SO --> MU
  MA --> API["VaultPay APIs<br/>validate issuer per tenant"]
  IA --> API
```

| | Workforce tenant (Entra ID) | External tenant (Entra External ID) |
|---|---|---|
| **Who** | Employees, contractors, B2B guests | Customers and consumers |
| **Sign-up** | Admin-created or invited | Self-service, user flows |
| **Identity providers** | Entra accounts, federation, B2B | Email + password or one-time code, Google, Facebook, Apple, OIDC providers (check current list) |
| **Branding** | Limited | Full branding, custom domains (check current support) |
| **Directory visibility** | Members can see others by default | Consumers are isolated |
| **Extensibility** | Conditional Access, PIM, governance | User flows, custom authentication extensions, native authentication |
| **Billing** | Per-user licences | Monthly active users (check current pricing) |

**Migration notes:** VaultPay never used B2C, but many companies are on it. B2C still works (support to at least May 2030), but new customers can't buy it and it gets no new features. Moving to External ID means re-creating user flows, migrating users (password hashes can't be exported, so use just-in-time migration on first sign-in or a reset campaign), and updating every app's authority URL from `*.b2clogin.com` to the External ID authority (`*.ciamlogin.com`; check the current docs).

**B2B in the workforce tenant vs a separate external tenant:** partners who need **internal** tools (an outsourced support team using the admin tool, Usha's external auditors reading evidence) are **B2B guests** in the workforce tenant, governed by access reviews and cross-tenant access settings. **Customers** go to the external tenant. Mixing them is how VaultPay got here.

> 🔗 **Deep dive:** [Chapter 3 · Entra ID, Entra External ID and authorisation models](#sec-entra-authz). The general pattern is [Design Patterns: Federated Identity](#dp-ops-security/h-pattern-federated-identity).

**What great candidates add:**
- An API that serves **both** staff and merchants must validate **two issuers** and treat them differently: a staff token with `Staff.Support` must never be confused with a merchant token. VaultPay uses separate authentication schemes and policies per issuer.
- External ID **enterprise federation** lets large merchants sign in with their own corporate identity provider, without becoming guests in VaultPay's workforce tenant.
- **Entra Verified ID** can help with merchant onboarding checks, but some add-ons have conflicting preview/GA status across Microsoft pages; check before committing.

**Red flags:**
- "Put customers in the workforce tenant as members; it's simpler."
- "We'll start a new CIAM build on B2C." (End of sale for new customers since May 2025.)
- Assuming B2C is being switched off in 2025.

**Interviewer / CISO follow-up:** *Can a staff member who's also a merchant (Revati runs a side business on VaultPay) use the same account for both?*

**Answer:** No, and that's a feature. Her staff identity lives in the workforce tenant with staff roles; her merchant identity lives in the external tenant with merchant roles. Separate identities mean a compromised merchant account can never inherit staff privileges, and access reviews for staff stay clean. Separation of duties also matters: a staff member shouldn't be able to adjust limits on her own merchant account, so the admin tool blocks staff from acting on merchants linked to their own email domain or personal identifiers.

**Interviewer / CISO follow-up:** *What changes for API token validation when you add the external tenant?*

**Answer:** The APIs now accept tokens from **two issuers** with different signing keys and claims. In ASP.NET Core, register two JWT bearer schemes (one per authority), and build policies that name the scheme: merchant endpoints accept only the external-tenant scheme, admin endpoints only the workforce scheme, and a few shared endpoints accept both but map them to different authorisation rules. The worst outcome is a single scheme with "any of these issuers" and roles compared by name, so a merchant-created role called `Staff.Support` in the wrong tenant could ever mean anything.

---

### Q26. Your multi-tenant app accepts tokens from any Entra tenant. What must you validate, and what goes wrong if you don't check `tid`?

**Short answer:** A **multi-tenant** app registration (sign-in audience "accounts in any organisational directory") accepts sign-ins from **every Entra tenant in the world** by default. The token's signature is valid, its issuer is a real Microsoft issuer for the user's tenant, and its audience is your app. So you must also check the **tenant**: compare the `tid` claim (and the issuer, which embeds it) against an **allow-list of onboarded customer tenants**, and map `tid` to your internal customer ID before any data access. Without that, anyone who creates a free Entra tenant can sign in to your app and, if your authorisation trusts roles or emails from the token, may reach other customers' data.

**Full answer:**

**VaultPay's month-1 crisis:** enterprise merchants' finance teams sign in to the merchant console with their **own corporate Entra accounts**, through a multi-tenant app registration. The console checked the signature, issuer format and audience, then looked up the merchant by the **email domain** in the `email` claim. Aniket found the gap during a review: a tester created a fresh Entra tenant, added a user with an email on a domain matching a real merchant (unverified, in a tenant the tester controlled), signed in, and landed in that merchant's console.

```mermaid
sequenceDiagram
  participant X as Attacker tenant user
  participant C as Merchant console BFF
  participant E as Microsoft Entra ID common endpoint
  participant DB as Merchant directory
  X->>E: Sign in through /organizations authorize endpoint
  E-->>C: Valid id_token, tid is the attacker tenant, email claim set by the attacker
  C->>C: Signature valid, issuer format valid, aud valid
  C->>DB: Look up merchant by email domain
  DB-->>C: Real merchant found
  C-->>X: Session for the real merchant
  Note over C: Missing checks, tid allow list and a stable key of tid plus oid
```

The fix has three parts:

1. **Validate the tenant.** Maintain a table of onboarded customer tenants (`tid` → VaultPay merchant ID), populated when a merchant admin completes onboarding (admin consent, then VaultPay records the `tid`). Reject any token whose `tid` isn't in it.
2. **Key users on `tid` + `oid`**, never on `email`, `upn` or `preferred_username`. Those are mutable and, in some configurations, unverified. (This class of bug is sometimes called "nOAuth".)
3. **Validate the issuer properly.** For multi-tenant apps, the issuer differs per tenant (`https://login.microsoftonline.com/<tid>/v2.0`). `Microsoft.Identity.Web` checks the issuer **matches the token's own `tid`** (so it's a genuine Microsoft issuer), but it **doesn't** know which tenants are your customers. That part is yours.

```csharp
builder.Services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
{
    var previous = o.Events.OnTokenValidated;
    o.Events.OnTokenValidated = async ctx =>
    {
        await previous(ctx);
        var tid = ctx.Principal!.FindFirst("http://schemas.microsoft.com/identity/claims/tenantid")?.Value
                  ?? ctx.Principal.FindFirst("tid")?.Value;
        var tenants = ctx.HttpContext.RequestServices.GetRequiredService<ITenantRegistry>();
        var merchantId = tid is null ? null : await tenants.GetMerchantIdAsync(tid);
        if (merchantId is null) { ctx.Fail("Tenant not onboarded"); return; }
        ((ClaimsIdentity)ctx.Principal.Identity!).AddClaim(new Claim("vp_merchant", merchantId));
    };
});
```

```mermaid
erDiagram
  CUSTOMER_TENANT ||--|| MERCHANT : "onboarded as"
  MERCHANT ||--o{ MERCHANT_USER : "has"
  MERCHANT ||--o{ INVOICE : "owns"
  CUSTOMER_TENANT {
    string tid
    string displayName
    datetime consentedAt
  }
  MERCHANT {
    string merchantId
    string tier
  }
  MERCHANT_USER {
    string tid
    string oid
    string role
  }
  INVOICE {
    string invoiceId
    string merchantId
  }
```

> **Attacker's view:** creating an Entra tenant is free and takes minutes. Every multi-tenant app on the internet is reachable by someone who controls their own tenant, their own users and every claim those users can set. Treat claims from unknown tenants as attacker-controlled.

**What great candidates add:**
- **Admin consent** by the customer's admin is the natural onboarding step: it creates VaultPay's service principal in their tenant, and VaultPay records the `tid` at that moment.
- Some apps should accept only **specific** tenants; then make the app **single-tenant** per customer or use the allow-list. "Multi-tenant" in Entra means "can sign in from other tenants", not "should".
- Multi-tenant apps should require **assignment** in the customer tenant (the customer's admin decides which of their users may use VaultPay), which is a customer-side setting worth putting in the onboarding guide.

**Red flags:**
- "The token is signed by Microsoft, so it's trusted."
- Mapping users by email.
- Using the `common` authority's issuer placeholder without tenant validation.

**Interviewer / CISO follow-up:** *A merchant's tenant is compromised, and the attacker adds themselves as a user. What's VaultPay's exposure, and what can you do?*

**Answer:** Within that merchant's VaultPay account, the attacker is now a legitimate user of a legitimate tenant, so the `tid` check passes. Containment comes from VaultPay's own controls: requiring **user assignment** in the customer tenant (so a new user isn't automatically allowed), VaultPay-side roles that a merchant admin grants explicitly (a new user gets `Merchant.Viewer`, not admin), step-up and dual approval for payouts and bank-detail changes, and anomaly alerts (new user, new country, new payee within 24 hours). You can also suspend a tenant's mapping instantly, which blocks every token from it.

**Interviewer / CISO follow-up:** *Why check `tid` in the API if the BFF already checked it at sign-in?*

**Answer:** Defence in depth and independent deployability. The APIs accept tokens from more than one client (BFF, mobile, partner integrations), and any of them could be misconfigured. Each API that holds merchant data maps `tid` to merchant and scopes every query by it. It costs a cached dictionary lookup, and it turns a single-point bug into a two-point bug.

---

### Q27. App roles vs security groups in tokens: which should an API use for authorisation?

**Short answer:** Prefer **app roles**. They're defined **by the application**, appear in the `roles` claim only for that app, carry meaningful names (`Merchant.Admin`) and can be assigned to users, groups or apps. **Group claims** emit group **object IDs** (GUIDs) for every group the user belongs to, which is directory-wide, hard to read, and hits the **overage limit**: above **200 groups** in a JWT, Entra omits the groups and emits an overage indicator, so the app must call Microsoft Graph. Assign groups **to** app roles to get the best of both: groups for administration, roles in the token.

**Full answer:**

```mermaid
flowchart LR
  G1["Group<br/>sg-finance-approvers"] -->|"assigned to app role"| R1["App role<br/>Payouts.Approver"]
  G2["Group<br/>sg-support-tier2"] -->|"assigned to app role"| R2["App role<br/>Staff.Support"]
  U["User Shobha<br/>member of 240 groups"] --> G1
  R1 --> TK["Token for payouts API<br/>roles Payouts.Approver"]
  R2 --> TK2["Token for admin API<br/>roles Staff.Support"]
```

| | App roles | Group claims |
|---|---|---|
| **Defined by** | The app registration | The directory |
| **Claim** | `roles` (names you choose) | `groups` (object IDs) |
| **Scoped to the app?** | Yes | No: every group, or a filtered set |
| **Token size** | Only roles for this app | Grows with membership, overage above 200 (JWT) |
| **Works for daemons?** | Yes (application permissions) | No |
| **Readable in code** | `[Authorize(Roles = "Payouts.Approver")]` | `if (groups.Contains("6b2d..."))` |
| **Governance** | Assign groups to roles, access reviews on the groups | Access reviews on the groups |

**VaultPay's month-1 crisis** combined both problems. The admin API authorised on group object IDs hard-coded in `appsettings.json`. Two things broke: a new staging tenant had different group IDs, so nobody could log in to staging; and a senior engineer in 240 groups got a token **without** a `groups` claim (overage), which the code read as "no groups", so she was locked out of production during an incident.

The fix:

1. Define app roles on each API's registration (`Staff.Support`, `Staff.Admin`, `Payouts.Approver`).
2. Assign **groups** to those roles in the enterprise application (group assignment to app roles needs Entra ID P1 or above; check the current licensing).
3. Turn **off** group claims for apps that don't need them.
4. Code checks role names only.

```json
// App registration manifest, shape only: check the current manifest schema
"appRoles": [
  {
    "allowedMemberTypes": [ "User" ],
    "displayName": "Payouts approver",
    "id": "<new-guid>",
    "isEnabled": true,
    "value": "Payouts.Approver",
    "description": "Can approve payouts above the auto-approval limit"
  },
  {
    "allowedMemberTypes": [ "Application" ],
    "displayName": "Ledger settle",
    "id": "<new-guid>",
    "isEnabled": true,
    "value": "Ledger.Settle",
    "description": "Daemon permission for the settlement job"
  }
]
```

> **Watch out!** Nested groups don't count for app-role assignment: a user in a group **nested** inside the assigned group may not get the role (check the current docs). Assign the group users are directly in, or flatten.

**What great candidates add:**
- For merchants in the external tenant, VaultPay's **own** database holds merchant roles (who's admin of which merchant), because a merchant user can belong to several merchants. Entra app roles stay coarse (`Merchant.User`); the merchant-specific role is data (Q1, Q11, Chapter 3).
- Role changes appear only in **new** tokens. A removed role persists until the access token expires; for urgent removals, revoke sessions.
- **PIM for groups** gives just-in-time membership of privileged groups, so `Staff.Admin` is held for an hour when needed, not permanently.

**Red flags:**
- Hard-coded group GUIDs in code.
- Ignoring overage ("it works for me").
- Per-merchant app roles or groups.

**Interviewer / CISO follow-up:** *Mukund wants to know who could approve payouts on any given day last quarter. How do you answer with app roles and PIM?*

**Answer:** The approver role is assigned to `sg-finance-approvers`, which is **PIM-eligible**, not permanently assigned. Entra audit logs record every PIM activation (who, when, how long, justification, approver), and every app-role assignment change. Export those to Log Analytics (and Microsoft Sentinel), retain them for the audit period, and the query "members active in `sg-finance-approvers` on date X" answers it. Quarterly **access reviews** on the group show the eligible list was reviewed. That's exactly the evidence Usha's SOC 2 auditor samples.

**Interviewer / CISO follow-up:** *An app does need group membership, say for a document library that mirrors department groups. How do you avoid overage?*

**Answer:** Configure the group claim to emit only **groups assigned to the application** (a filter option on the token configuration), so the token carries the handful that matter. If membership can still exceed the limit, handle the overage claim: when `groups` is missing and an overage indicator is present, call Microsoft Graph (`/me/transitiveMemberOf` or `checkMemberGroups`) with the user's delegated token, cache the result briefly, and never treat "no groups claim" as "no groups".

---

### Q28. What is Conditional Access, and what does Continuous Access Evaluation add?

**Short answer:** **Conditional Access (CA)** is Entra's policy engine at **sign-in and token issuance**: "**if** this user, app, location, device state and risk, **then** block, or grant with MFA, a compliant device or a specific authentication strength, with session controls". It's evaluated when tokens are issued, so a one-hour access token carries yesterday's decision for up to an hour. **Continuous Access Evaluation (CAE)** closes that gap for supporting resource providers: Entra pushes **critical events** (user disabled or deleted, password change or reset, MFA enabled, refresh tokens revoked, high user risk) and resource providers also enforce **IP location** changes, rejecting tokens mid-life with a **claims challenge**. In exchange, CAE-aware sessions get **longer-lived tokens, up to 28 hours**.

**Full answer:**

```mermaid
flowchart LR
  SIG["Signals<br/>user, group, app, location<br/>device compliance, sign-in risk"] --> POL["Conditional Access<br/>policies"]
  POL --> BL["Block"]
  POL --> GR["Grant with controls<br/>MFA, authentication strength<br/>compliant device"]
  POL --> SE["Session controls<br/>sign-in frequency<br/>CAE"]
  GR --> TOK["Token issued"]
  SE --> TOK
```

**VaultPay's policy set** (Chapter 3, licensing hedged: CA needs Entra ID P1; risk-based policies need P2):

| Policy | Users | Target | Conditions | Controls |
|---|---|---|---|---|
| Baseline MFA | All staff | All apps | Any | Phishing-resistant authentication strength |
| Admin portals | Staff admins | Azure management, admin tool | Any | Phishing-resistant MFA + compliant device |
| Payouts step-up | Payout approvers | Authentication context "payouts" | Any | Phishing-resistant MFA, sign-in frequency set to every time |
| Block legacy auth | Everyone | All apps | Legacy clients | Block |
| Risky sign-ins | All staff | All apps | Sign-in risk medium or high | MFA, or block for high |
| Break-glass | Two emergency accounts | Excluded from all above | Monitored | Alerts on any sign-in |

**CAE in practice:** the gap CA alone leaves:

```mermaid
sequenceDiagram
  participant U as Leaving employee laptop
  participant E as Microsoft Entra ID
  participant G as Microsoft Graph
  U->>E: Sign in at 09.00, CA passes
  E-->>U: CAE-capable token, long lived
  Note over E: 10.15 HR disables the account
  E->>G: Critical event, user disabled
  U->>G: 10.20 GET /me/messages with the old token
  G->>G: Token's user is disabled, reject
  G-->>U: 401 with WWW-Authenticate claims challenge
  U->>E: Client tries to get a new token
  E-->>U: Blocked, account disabled
```

**The CAE facts interviewers probe** (from the Microsoft Learn page; check the current docs as they change):

| Fact | Detail |
|---|---|
| **Critical events** | User disabled or deleted, password changed or reset, MFA enabled, refresh tokens revoked, high user risk |
| **Resource providers** | Exchange Online, SharePoint Online and Teams; Microsoft Graph for CA policy sync |
| **Token lifetime** | Up to **28 hours** for CAE sessions |
| **Propagation** | Critical events up to **15 minutes**; IP-location enforcement is **instant** |
| **Locations** | Only **IP-based** named locations; above **5,000 IP ranges**, CAE falls back to 1-hour tokens |
| **Strict Location Enforcement** | Still **public preview** |
| **Guests** | Not supported |

**The crucial boundary for VaultPay's own APIs:** CAE's event-driven revocation is enforced by **resource providers that implement it**. VaultPay's invoices and payouts APIs don't receive those events from Entra. So the honest answer to Mukund's "how fast is a leaver locked out of our APIs?" is: refresh is blocked immediately; existing access tokens live until `exp` (about an hour); and for payouts, VaultPay adds its own check (a revocation timestamp fed from Entra audit events) plus **authentication context** step-up, which uses the same claims-challenge mechanism CAE uses.

> **Aha!** CAE flips the usual trade-off. Normally, short tokens buy faster revocation. With CAE, revocation comes from **events**, so tokens can be **longer** (28 hours) and more resilient to outages, while revocation gets **faster**.

> 🔗 **Deep dive:** [Chapter 3](#sec-entra-authz) for the policy design and [Chapter 5](#sec-zero-trust) for how CA fits Zero Trust. Governance of policy-as-code is in [Enterprise Architecture: governance as code](#ea-governance).

**What great candidates add:**
- Always keep **two break-glass accounts** excluded from CA, with phishing-resistant credentials stored offline and alerts on every use.
- Roll out policies in **report-only** mode first and read the sign-in logs before enforcing.
- Clients must declare they can handle claims challenges (the `cp1` client capability in MSAL) to get CAE tokens.
- **Entra Permissions Management** (CIEM) was **retired on 1 November 2025**; its capability moved towards Defender for Cloud. Don't propose it in a new design.

**Red flags:**
- "Conditional Access is checked on every API call."
- "CAE makes all tokens instantly revocable everywhere."
- No break-glass accounts, or break-glass accounts nobody monitors.

**Interviewer / CISO follow-up:** *How would you enforce "approving a payout above £10,000 requires MFA in the last 10 minutes" using Entra rather than custom code?*

**Answer:** Define a **Conditional Access authentication context** (say `c1`, labelled "High-value payout"), and a CA policy targeting that context that requires a phishing-resistant authentication strength with sign-in frequency set to "every time", so Entra demands fresh authentication whenever a token for that context is requested (sign-in frequency can't be set in minutes, so "every time" is the closest built-in match; the API can additionally reject approvals more than 10 minutes after the step-up token was issued). In the payouts API, when the amount exceeds £10,000, check the token's `acrs` claim for `c1`; if it's missing, return `401` with a `WWW-Authenticate` claims challenge naming `c1`. The BFF catches it, sends the user through `/authorize` with the `claims` parameter, Entra enforces the policy, and the retried call carries `acrs: c1`. Entra owns **how** the user proves it; the API owns **when** it's needed.

**Interviewer / CISO follow-up:** *Aniket accidentally blocks all staff with a new CA policy at 6 p.m. on a Friday. What saves you?*

**Answer:** Three things that should already be in place. The **break-glass accounts**, excluded from all policies, let an admin sign in and disable the policy. **Report-only** mode should have shown the impact before enforcement, so the process (CA changes via pull request, deployed by pipeline from a reviewed definition, with a report-only soak) is the real fix. And CA changes are in the **audit log**, so the incident review shows exactly what changed. VaultPay now manages CA policies as code with a mandatory 48-hour report-only period for anything targeting "all users".

---

## Zero-secret workloads

### Q29. System-assigned vs user-assigned managed identity: what's the difference, and which would you choose?

**Short answer:** A **system-assigned** managed identity is **created with and tied to one Azure resource**: delete the resource and the identity (and its role assignments) disappear; one resource, one identity. A **user-assigned** managed identity is a **standalone Azure resource** you create first, **attach to one or many** resources, and manage independently: it survives redeployments, can be granted roles **before** the compute exists, and is the identity type that supports **federated identity credentials**. Choose **user-assigned** for most production workloads deployed by IaC (stable identity, pre-provisioned permissions, blue-green friendly); choose **system-assigned** for simple, single-resource cases where the identity's life should match the resource's exactly.

**Full answer:**

Both give code running on Azure an identity in Entra **with no credential to manage**: the platform holds the key material and hands your code short-lived tokens through a local endpoint.

```mermaid
flowchart TB
  subgraph SA ["System-assigned"]
    R1["Container App<br/>payouts-api"] --- I1["Identity<br/>lives and dies with it"]
  end
  subgraph UA ["User-assigned"]
    I2["Managed Identity<br/>id-payouts-prod"] --- R2["Container App<br/>revision blue"]
    I2 --- R3["Container App<br/>revision green"]
    I2 --- R4["Container Apps job<br/>payout retries"]
  end
  I1 --> KV["Key Vault<br/>Secrets User"]
  I2 --> SQL["Azure SQL<br/>contained user"]
```

| | System-assigned | User-assigned |
|---|---|---|
| **Lifecycle** | Same as the resource | Independent resource |
| **Sharing** | One resource only | Many resources |
| **Pre-provisioning roles** | Only after the resource exists | Before: assign roles, then deploy compute |
| **Redeploy or recreate the resource** | New identity, new object ID; role assignments and SQL users must be recreated | Same identity |
| **Federated identity credentials** | No | **Yes** (AKS workload identity, GitHub, cross-tenant) |
| **Blast radius** | Smallest (one resource) | Grows with every resource sharing it |
| **Clean-up** | Automatic | Manual; orphaned identities with roles are a finding |

**VaultPay's month-2 decision** (Chapter 4): one **user-assigned identity per service per environment** (`id-payouts-prod`, `id-invoices-prod`), created by the platform's Bicep along with its role assignments, then attached to the service's Container App. Why per service, not one shared identity: a shared identity means the invoices API could read the payouts vault. Why user-assigned: Azure SQL contained users are created for a **specific** identity, and recreating a Container App with a system-assigned identity silently broke the database login twice in staging.

```bicep
resource payoutsId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-payouts-prod'
  location: location
}

resource kvSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(kv.id, payoutsId.id, 'secrets-user')
  scope: kv
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6') // Key Vault Secrets User
    principalId: payoutsId.properties.principalId
    principalType: 'ServicePrincipal'
  }
}
// API versions are illustrative; check the current ones.
```

> **Watch out!** Managed identity tokens are **cached** by the platform and your SDK, so role or group changes can take a while to take effect (Microsoft documents delays of up to hours in some cases; check the current docs). Don't design a "revoke immediately" control around removing a managed identity's role.

> 🔗 **Deep dive:** [Chapter 4 · Eliminating secrets](#sec-managed-identity); the per-service pattern is also in [Services: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What great candidates add:**
- Managed identities are **service principals** in Entra, so they show up in sign-in logs (service principal sign-ins) and can be targeted by **Conditional Access for workload identities** (licensing applies; check the current docs).
- A user-assigned identity shared by "everything in the subscription" is just a secret-less god account. Share only across **instances of the same workload**.
- Where a resource needs **several** identities (for example, one for Key Vault and a different one for a customer-managed key), user-assigned identities make that explicit.

**Red flags:**
- "Managed identity means no permissions management." (You still grant least-privilege roles.)
- One user-assigned identity for all 20 services.
- Contributor at subscription scope for an app identity.

**Interviewer / CISO follow-up:** *An auditor asks for proof that no service can read another service's secrets. How do you show it?*

**Answer:** Each service has its own identity and its own vault (or per-secret role assignments), and RBAC on Key Vault means the proof is a query: list role assignments on each vault (Azure Resource Graph or `az role assignment list --scope <vault-id>`) and show only the owning service's identity holds a data-plane role. An Azure Policy denies `Key Vault Secrets User` assignments at resource-group or subscription scope, so nobody can grant it broadly. Key Vault diagnostic logs (to Log Analytics) show which identity read which secret, every time.

**Interviewer / CISO follow-up:** *When would you still choose system-assigned?*

**Answer:** For infrastructure-level, single-resource needs where tying the identity to the resource is the point: an Azure SQL logical server's identity for reading its TDE key, a storage account's identity for customer-managed keys, a one-off Function that will never be recreated by blue-green deployment. When the resource goes, its permissions go too, which is the safest possible clean-up.

---

### Q30. What are the pitfalls of `DefaultAzureCredential` in production?

**Short answer:** `DefaultAzureCredential` tries a **chain** of credentials in order (environment variables, workload identity, managed identity, then developer tools such as Visual Studio, Azure CLI, Azure PowerShell and Azure Developer CLI; check the current order) and uses the first that works. That's great on a laptop and risky in production: it's **non-deterministic** (a leftover `AZURE_CLIENT_SECRET` silently wins over the managed identity), it can be **slow** while it probes credentials that aren't there, its failures are **hard to diagnose**, and it can pick the **wrong user-assigned identity** if you don't specify one. In production, use **`ManagedIdentityCredential`** explicitly (with the user-assigned client ID), or constrain the chain to production credentials.

**Full answer:**

```mermaid
flowchart TB
  S["DefaultAzureCredential<br/>GetToken"] --> E1["Environment variables<br/>client secret or certificate"]
  E1 -->|"not set"| W["Workload identity<br/>federated token file"]
  W -->|"not set"| M["Managed identity<br/>local token endpoint"]
  M -->|"not available"| D["Developer tools<br/>Visual Studio, Azure CLI,<br/>PowerShell, azd"]
  D -->|"none signed in"| F["CredentialUnavailable<br/>aggregate error"]
  E1 -->|"set"| T["Token for whoever<br/>the variables describe"]
  M -->|"available"| T2["Token for the managed identity"]
```

**VaultPay's month-2 incident inside the incident:** after removing Keshav's leaked connection string and moving the invoices API to a managed identity, someone left `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` in the Container App's environment from an old experiment. `DefaultAzureCredential` found the environment variables **first** and authenticated as the old app registration with its secret. Everything worked, the secret was still in use, and nobody knew until the secret expired three months later and the API went down at 2 a.m.

The pitfalls, and the fixes:

| Pitfall | Symptom | Fix |
|---|---|---|
| **Wrong credential wins** | Works, but as an unexpected identity (leftover env vars, a developer's CLI login baked into a container image) | Use `ManagedIdentityCredential` explicitly in production |
| **Wrong user-assigned identity** | `AZURE_CLIENT_ID` unset, multiple identities attached, token request fails or picks the system-assigned one | Pass the client ID explicitly |
| **Slow start-up** | Seconds of delay probing unavailable credentials, especially off-Azure | Exclude what you don't need, or use one credential type |
| **Opaque failures** | A long aggregate exception listing every credential's failure | Explicit credential gives one clear error |
| **Audit ambiguity** | Can't state which identity production uses | One explicit identity per service, in IaC |

```csharp
// Production: deterministic, explicit
TokenCredential credential = builder.Environment.IsProduction()
    ? new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!)) // check the current Azure.Identity docs
    : new DefaultAzureCredential(); // developer convenience only

builder.Services.AddAzureClients(c =>
{
    c.AddSecretClient(new Uri(builder.Configuration["KeyVault:Uri"]!));
    c.UseCredential(credential);
});
```

Newer `Azure.Identity` versions also let you restrict the chain with an environment variable (`AZURE_TOKEN_CREDENTIALS`, set to a value meaning "production credentials only" or to a specific credential). It's a useful guard when a library insists on `DefaultAzureCredential`; check the current docs for the accepted values and the version that introduced it.

> **Auditor's view:** "Which identity does the payouts service use in production?" should have a one-word answer that matches the Bicep. With `DefaultAzureCredential`, the honest answer is "whichever one it finds first", which is not an answer an auditor accepts.

**What great candidates add:**
- Create the credential **once** and reuse it (as a singleton). Each instance has its own token cache; creating one per request hammers the token endpoint and gets throttled.
- Developer credentials (Azure CLI, Visual Studio) are **user** identities. If they ever work in production, a person's access is being used by a service.
- The same pitfalls apply in Python, JavaScript and Java: the chain concept is shared across Azure SDKs.

**Red flags:**
- "`DefaultAzureCredential` everywhere, it just works."
- Creating a new credential per request.
- Shipping container images with a developer's `.azure` folder in them.

**Interviewer / CISO follow-up:** *How would you detect that a service is authenticating with a secret instead of its managed identity?*

**Answer:** Entra **service principal sign-in logs** distinguish managed identity sign-ins from service principal sign-ins with a client credential, and record the credential type. Send them to Log Analytics and alert on any client-secret sign-in by an app registration tagged as "production workload" (they should all be managed identities). Pair it with a periodic report of app registrations that still **have** secrets, their expiry and their last use; VaultPay deletes unused secrets and blocks new ones with an app management policy where possible (check the current Entra app management policy options).

**Interviewer / CISO follow-up:** *A team says, "We use `DefaultAzureCredential` because the same code runs locally and in Azure." How do you keep that convenience safely?*

**Answer:** Keep one code path that takes a `TokenCredential` from configuration: `ManagedIdentityCredential` with an explicit client ID when running in Azure (detected by an explicit setting, not by probing), `AzureCliCredential` or `VisualStudioCredential` locally. Or use `DefaultAzureCredential` with production restricted to managed identity via the environment variable. The code stays identical; only the composition root differs, and production is deterministic.

---

### Q31. What is workload identity federation, and how does it remove secrets from GitHub Actions and AKS?

**Short answer:** **Workload identity federation** lets a workload outside Entra (a GitHub Actions job, a Kubernetes pod, another cloud) exchange a **token from its own trusted issuer** for an Entra access token, **with no secret**. You add a **federated identity credential (FIC)** to an app registration or a **user-assigned managed identity**, naming the external **issuer**, the exact **subject** (for example `repo:vaultpay/payouts-api:environment:production`) and the **audience** (`api://AzureADTokenExchange`). At runtime, the workload presents its OIDC token as a client assertion; Entra checks issuer, subject and audience against the FIC and issues a token. The trust is **narrow, short-lived and nothing can leak**.

**Full answer:**

```mermaid
sequenceDiagram
  participant J as GitHub Actions job, environment production
  participant GH as GitHub OIDC issuer
  participant E as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  J->>GH: Request an OIDC token, audience api://AzureADTokenExchange
  GH-->>J: JWT with iss token.actions.githubusercontent.com, sub repo:vaultpay/payouts-api:environment:production
  J->>E: POST /token with grant_type client_credentials, client_id of id-deploy-payouts, client_assertion is the GitHub JWT
  E->>E: Fetch GitHub JWKS, verify signature, match iss, sub and aud to a federated credential
  E-->>J: Entra access token for Azure Resource Manager
  J->>ARM: Deploy with the access token
```

**VaultPay's month-2 crisis:** 140 secrets in pipelines, including service principal secrets with Contributor rights on production. The federation rollout replaced every deployment secret:

```bash
# Federated credential on the deployment identity (user-assigned managed identity)
az identity federated-credential create \
  --name gh-payouts-prod \
  --identity-name id-deploy-payouts-prod \
  --resource-group rg-identity-prod \
  --issuer "https://token.actions.githubusercontent.com" \
  --subject "repo:vaultpay/payouts-api:environment:production" \
  --audiences "api://AzureADTokenExchange"
```

```yaml
# .github/workflows/deploy.yml (excerpt)
permissions:
  id-token: write      # allow the job to request an OIDC token
  contents: read
jobs:
  deploy:
    environment: production   # the subject includes this, and the environment has required reviewers
    runs-on: ubuntu-latest
    steps:
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
```

**The same idea in AKS** (workload identity): the cluster's **OIDC issuer** signs service-account tokens; the FIC trusts `system:serviceaccount:payouts:payouts-api` from that issuer; the pod (labelled to use workload identity, with the service account annotated with the identity's client ID) gets a projected token file, and `Azure.Identity`'s `WorkloadIdentityCredential` exchanges it. Kubernetes itself is covered later in the Kubernetes track.

| Federation source | Issuer | Subject example |
|---|---|---|
| GitHub Actions | `https://token.actions.githubusercontent.com` | `repo:vaultpay/payouts-api:environment:production` |
| AKS workload identity | The cluster's OIDC issuer URL | `system:serviceaccount:payouts:payouts-api` |
| Another Entra tenant (managed identity as a credential) | Entra issuer of the source tenant | The source managed identity's object ID |
| Azure DevOps service connection | Azure DevOps' issuer (check the current format) | The service connection's identifier |

**Facts to have ready:** federated credentials work on **app registrations** and **user-assigned managed identities**; using a **managed identity as a federated credential** went **GA on 8 May 2025** for single-tenant and cross-tenant access without secrets. **Flexible FIC** (wildcard-style claim matching for GitHub, GitLab and Terraform Cloud) has conflicting status across Microsoft pages (a blog called it GA, the Learn page says preview), so check before relying on it. There's a per-identity limit on the number of FICs (check the current limit).

> **Attacker's view:** the subject is the security boundary. A FIC that trusts `repo:vaultpay/payouts-api:ref:refs/heads/*` lets **any branch**, including one opened from a contributor's pull request in some set-ups, deploy to production. Bind to a protected **environment** with required reviewers, not to "any branch".

> 🔗 **Deep dive:** [Chapter 4](#sec-managed-identity) and [Chapter 9 · Secure SDLC](#sec-devsecops). Pipeline federation from the infrastructure side is in [Azure: Bicep vs Terraform](#az-iac).

**What great candidates add:**
- Federation removes **secret leakage**, not **pipeline compromise**. A malicious step inside the trusted job gets the token. Pin actions to commit SHAs and keep deploy jobs minimal.
- Use **separate identities per environment**, each with a FIC bound to its environment, so a staging job can never get production rights.
- The resulting Entra token is short-lived (about an hour), so there's nothing worth stealing after the job ends.

**Red flags:**
- "We store the service principal secret in GitHub encrypted secrets, so it's safe."
- Wildcard or branch-wide subjects for production.
- One deployment identity with Owner on the subscription for every repo.

**Interviewer / CISO follow-up:** *A contractor's fork opens a pull request. Can its workflow get VaultPay's production token?*

**Answer:** Not if it's set up correctly. Workflows triggered from forks don't get an OIDC token with write permissions by default, the production FIC trusts only the `environment:production` subject, and that environment requires approval from Revati or Shobha and is limited to the `main` branch. The danger is `pull_request_target` workflows that check out fork code with elevated permissions; VaultPay's policy bans that trigger in deploy workflows, and a repository rule enforces it.

**Interviewer / CISO follow-up:** *Why put the FIC on a user-assigned managed identity rather than an app registration?*

**Answer:** Both work. A managed identity is an **Azure resource**, so it's created, tagged, locked and role-assigned in the same Bicep as everything else, it can't have a client secret added to it later (there's no secret option), and its lifecycle follows the infrastructure. An app registration can have secrets added by anyone with the right Entra role, which reopens the door you just closed. VaultPay uses managed identities for all deployment identities.

---

### Q32. Key Vault: Azure RBAC or access policies? What changed recently?

**Short answer:** Use **Azure RBAC**. Access policies are a legacy, vault-wide model: a policy grants, say, "get and list **all** secrets in this vault", there's no per-secret scope, no PIM, no deny or condition, and anyone who can **write the vault resource** (for example, a Contributor) can add an access policy granting themselves data-plane access, which is a privilege-escalation path. RBAC gives per-vault or **per-secret** role assignments, PIM, Azure Policy and one audit model. As of control-plane **API version 2026-02-01**, **new vaults default to RBAC** (`enableRbacAuthorization` defaults to true); existing vaults don't change, and **control-plane API versions before 2026-02-01 retire on 27 February 2027** (the data plane is unaffected).

**Full answer:**

```mermaid
flowchart LR
  subgraph AP ["Access policies, legacy"]
    C1["Contributor on the vault"] -->|"can write"| P1["Access policy<br/>get, list all secrets"]
    P1 --> S1["Every secret in the vault"]
  end
  subgraph RB ["Azure RBAC"]
    C2["Contributor on the vault"] -.->|"cannot grant data roles"| X["Blocked<br/>needs role assignment rights"]
    R2["Key Vault Secrets User<br/>on one secret"] --> S2["payouts-bank-api-key only"]
  end
```

| | Access policies | Azure RBAC |
|---|---|---|
| **Granularity** | Whole vault, per object type | Vault, or individual secret, key or certificate |
| **Who can grant data access** | Anyone with vault write permission | Only those with role-assignment rights (Owner, User Access Administrator, RBAC Administrator) |
| **PIM / just-in-time** | No | Yes |
| **Governance with Azure Policy** | Limited | Full |
| **Default for new vaults** | Only if you set it explicitly | Yes, from API 2026-02-01 |
| **Limits** | Max 1,024 policies per vault (check docs) | Standard Azure role assignment limits |

**The built-in roles you'll be asked about:**

| Role | Can do |
|---|---|
| **Key Vault Secrets User** | Read secret **values** |
| **Key Vault Secrets Officer** | Create, update, delete secrets |
| **Key Vault Crypto User** | Use keys: sign, verify, wrap, unwrap |
| **Key Vault Crypto Service Encryption User** | Wrap and unwrap for customer-managed keys (used by Azure services) |
| **Key Vault Certificates Officer** | Manage certificates |
| **Key Vault Reader** | Read metadata, **not** values |
| **Key Vault Administrator** | All data-plane operations |

**VaultPay's month-2 clean-up:** 11 vaults, all on access policies, most granting "all secret permissions" to a shared "devops" group. The migration (Chapter 4):

1. Inventory every access policy and map it to an RBAC role at the narrowest scope.
2. Create the **RBAC role assignments first**.
3. Switch the vault to RBAC (`enableRbacAuthorization: true`). Access policies stop being evaluated **immediately** on the switch, so step 2 must be complete, or apps break.
4. Add Azure Policy: deny vaults without RBAC, deny public network access, require purge protection.

```bicep
resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = { // check the current API version
  name: 'kv-payouts-prod'
  location: location
  properties: {
    tenantId: tenant().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true      // explicit, even though it's now the default
    enablePurgeProtection: true
    publicNetworkAccess: 'Disabled'    // reached through a Private Endpoint
  }
}
```

> **Watch out!** Old templates and scripts pinned to control-plane API versions **before 2026-02-01** stop working after **27 February 2027**. Grep your Bicep, ARM, Terraform provider versions and scripts now (Azure CLI 2.90+ and Az PowerShell 16.3+ support the new behaviour; check the current docs).

> 🔗 **Deep dive:** [Chapter 4](#sec-managed-identity) for the migration and rotation; [Services: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist); network isolation in [Azure: Private Endpoints and DNS](#az-private-endpoints-dns).

**What great candidates add:**
- **Fewer secrets beats better-stored secrets.** Most VaultPay secrets disappeared entirely (managed identity to SQL, Storage, Service Bus). Key Vault holds what remains: third-party API keys, certificates, signing keys.
- Prefer **one vault per application per environment**: vault-level isolation is the simplest least-privilege boundary.
- Use **keys** in Key Vault (sign, unwrap) rather than exporting key material; a Crypto User can use a key without ever seeing it.

**Red flags:**
- "Contributor can't read secrets, so we're fine." (Under access policies, they can grant themselves access.)
- Switching to RBAC before creating role assignments.
- A single shared vault for every service.

**Interviewer / CISO follow-up:** *Mukund asks: "Who could read the payout provider API key last quarter?" How do you answer under RBAC?*

**Answer:** Two lists. **Who could:** effective role assignments on that secret, its vault and every parent scope that carry a data-plane read (Secrets User, Secrets Officer, Administrator), including PIM-eligible assignments and group members, from Azure Resource Graph and PIM history. **Who did:** Key Vault diagnostic logs (`SecretGet` operations) in Log Analytics for the period, by caller identity. The first should show only `id-payouts-prod` and a PIM-eligible break-glass group; the second should show only `id-payouts-prod`. Any human read is an incident review.

**Interviewer / CISO follow-up:** *An app reads the same secret on every request and gets throttled. What do you change?*

**Answer:** Cache it. Key Vault has service limits per vault (check the current numbers), and reading a secret per request is both slow and fragile. Load secrets at start-up through the configuration provider (`AddAzureKeyVault`) with a periodic reload interval, or cache in memory with a TTL, and design rotation so the old and new values overlap (two active credentials at the third party) during the reload window. Better still, ask whether the secret needs to exist: if the third party supports OAuth client credentials with certificate auth or federation, there's no shared secret at all.

---

## API attacks

### Q33. What is BOLA? Walk me through VaultPay's invoice leak and the complete fix.

**Short answer:** **Broken Object Level Authorization** (**API1** in the OWASP API Security Top 10 2023) happens when an API takes an **object identifier from the client** and returns or modifies that object **without checking the caller may access it**. VaultPay's invoices API returned any invoice to any authenticated merchant who changed the ID. The fix is an **ownership check on every object access**, derived from the **validated token** (never from the request), ideally built into the data-access layer (tenant-scoped queries, global query filters, Row-Level Security), plus automated cross-tenant tests and detection of ID enumeration.

**Full answer:**

**The month-5 pen-test finding** (and the incident that started the masterclass): an external penetration tester logged in as test merchant A, opened an invoice, and changed the ID in `GET /v2/invoices/{id}` to one from a PDF shared by merchant B. The API returned merchant B's invoice: customer names, amounts, bank reference. Then the tester tried `PATCH /v2/invoices/{id}` with merchant B's invoice and could change its due date.

```mermaid
sequenceDiagram
  participant A as Merchant A, the attacker
  participant G as Azure API Management
  participant I as Invoices API
  participant DB as Azure SQL
  A->>G: GET /v2/invoices/b7c1 with merchant A token
  G->>G: validate-jwt passes, scope invoices.read present
  G->>I: Forward request
  I->>DB: SELECT invoice WHERE Id is b7c1
  DB-->>I: Invoice of merchant B
  I-->>A: 200 OK with merchant B data
  Note over G,I: The gateway cannot know ownership, and the service never asked
```

**Why it's so common:** the framework authenticates for you; nothing authorises **objects** for you. Every endpoint needs its own check, and the 20th endpoint written on a Friday forgets it. It's also invisible to scanners that don't understand your data model, and looks like normal traffic.

**The complete fix, in layers:**

```mermaid
flowchart TB
  T["Validated token<br/>tid and oid to merchant ID"] --> Q["Data access layer<br/>every query scoped by merchant"]
  Q --> GF["EF Core global query filter<br/>safety net for forgotten filters"]
  GF --> RLS["Azure SQL Row-Level Security<br/>session context merchant ID"]
  RLS --> R["Resource-based policy<br/>for complex rules"]
  R --> TST["CI cross-tenant tests<br/>every endpoint, every verb"]
  TST --> MON["Detection<br/>many 404s on foreign IDs"]
```

```csharp
// 1. Every entity that belongs to a merchant gets a global filter
public class InvoicesDbContext : DbContext
{
    private readonly string _merchantId;
    public InvoicesDbContext(DbContextOptions<InvoicesDbContext> o, ICurrentMerchant current) : base(o)
        => _merchantId = current.MerchantId; // from the validated token, set once per request

    protected override void OnModelCreating(ModelBuilder b)
        => b.Entity<Invoice>().HasQueryFilter(i => i.MerchantId == _merchantId);
}

// 2. Handlers stay simple and safe by default
app.MapPatch("/v2/invoices/{id:guid}", async (Guid id, InvoicePatch patch, InvoicesDbContext db) =>
{
    var invoice = await db.Invoices.SingleOrDefaultAsync(i => i.Id == id); // filtered by merchant
    if (invoice is null) return Results.NotFound();
    invoice.Apply(patch);                                                  // allow-listed fields only, see Q35
    await db.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization("Invoices.Write");
```

```sql
-- 3. Database backstop: Row-Level Security keyed on SESSION_CONTEXT
CREATE FUNCTION sec.fn_merchant_predicate(@MerchantId nvarchar(64))
RETURNS TABLE WITH SCHEMABINDING AS
RETURN SELECT 1 AS ok WHERE @MerchantId = CAST(SESSION_CONTEXT(N'merchant_id') AS nvarchar(64));

CREATE SECURITY POLICY sec.InvoiceIsolation
ADD FILTER PREDICATE sec.fn_merchant_predicate(MerchantId) ON dbo.Invoices,
ADD BLOCK PREDICATE sec.fn_merchant_predicate(MerchantId) ON dbo.Invoices
WITH (STATE = ON);
```

```csharp
// 4. CI: the cross-tenant test that would have caught it
[Theory, MemberData(nameof(AllObjectRoutes))]
public async Task Merchant_A_cannot_touch_merchant_B_objects(string method, string routeTemplate)
{
    var objectOfB = await Seed.ObjectFor(MerchantB, routeTemplate);
    var response = await ClientAs(MerchantA).SendAsync(method, routeTemplate.Fill(objectOfB));
    Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
}
```

> **Auditor's view:** Usha's evidence for the QSA and SOC 2 auditor: the incident record, the fix PRs, the RLS policy definition, the architecture test that fails the build if a merchant-owned entity lacks a query filter, the cross-tenant test suite running on every build, and the detection rule with its alert history.

> 🔗 **Deep dive:** [Chapter 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api) has the full BOLA story and the other pen-test findings. [Chapter 6](#sec-threat-modeling) shows how a threat model would have flagged it.

**What great candidates add:**
- **Return 404, not 403**, for objects the caller can't see, so you don't confirm existence.
- BOLA hides in **indirect references** too: `GET /exports/{jobId}`, file download URLs, websocket subscriptions, GraphQL node IDs, and **batch** endpoints that take a list of IDs.
- The merchant ID comes from the **token**, never from a header, query string or body. An `X-Merchant-Id` header the client controls is just BOLA with extra steps.

**Red flags:**
- "We use UUIDs, so nobody can guess IDs."
- "The gateway handles authorisation."
- Fixing only the reported endpoint.

**Interviewer / CISO follow-up:** *Staff support engineers legitimately need to see any merchant's invoices. How do you allow that without reopening BOLA?*

**Answer:** Make it a **separate, explicit path**, not a bypass of the filter. Staff use the admin API, authenticated by the **workforce** tenant, with the `Staff.Support` role, and access is **ticket-bound**: the engineer opens a support case for merchant B, which grants a time-boxed, audited "act on merchant B" context (a just-in-time grant, like PIM for data). The admin API sets the session's merchant ID from that grant, so the same filters and RLS apply, and every access is logged against the ticket. "Staff ignore the filter" is how insider incidents happen.

**Interviewer / CISO follow-up:** *How would you detect BOLA being exploited in production before a pen tester tells you?*

**Answer:** Log every object-level denial (the 404s from the filter) with caller merchant ID and object ID, and alert when one caller generates many distinct not-found object IDs in a short window, or touches IDs that exist but belong to other merchants (you can tell, server-side, without telling the caller). API Management analytics and Application Insights feed a Microsoft Sentinel rule. VaultPay's rule fired once in month 6: a merchant's buggy integration, not an attacker, but the signal worked.

---

### Q34. What is BFLA, and how is it different from BOLA?

**Short answer:** **Broken Function Level Authorization** (**API5** in the OWASP API Security Top 10 2023) is when a user can call a **function** (an endpoint or an HTTP method) they shouldn't have access to at all: a merchant calling an admin endpoint, a viewer calling `DELETE`, a user calling an internal-only route. **BOLA** is "right function, **wrong object**" (my invoice endpoint, your invoice); **BFLA** is "**wrong function**" (an admin-only operation). The fix is **deny-by-default** authorisation policies on every endpoint and verb, role checks derived from validated tokens, separate APIs or route groups for admin functions, and inventory so no endpoint is forgotten.

**Full answer:**

**VaultPay's month-5 example:** the merchant API exposed `GET /v2/merchants/{id}/limits` to merchants (read your own payout limit). The same controller had `PUT /v2/merchants/{id}/limits`, meant only for the risk team, with the authorisation attribute on the `GET` action but not the `PUT`. A merchant admin could raise their own instant-payout limit. It was also BOLA-free (they could only change **their own** merchant), which is why object checks alone don't save you.

```mermaid
flowchart LR
  subgraph BOLA_case ["BOLA, right function, wrong object"]
    A1["Merchant A"] -->|"GET invoice of merchant B"| F1["Read invoice<br/>allowed function"]
  end
  subgraph BFLA_case ["BFLA, wrong function"]
    A2["Merchant A"] -->|"PUT own payout limit"| F2["Change limit<br/>risk team only"]
  end
```

| | BOLA (API1) | BFLA (API5) |
|---|---|---|
| **Question failed** | "May this caller touch **this object**?" | "May this caller use **this function** at all?" |
| **Typical shape** | Changing an ID in the URL or body | Changing the method, path or adding `/admin` |
| **Fix lives in** | Data access, per object | Endpoint policies, per route and verb |
| **Test** | Cross-tenant object tests | Role-by-endpoint matrix tests |

**The fixes:**

```csharp
// Deny by default: every endpoint requires an authenticated user unless explicitly anonymous
builder.Services.AddAuthorization(o =>
{
    o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();
    o.AddPolicy("Risk.ManageLimits", p => p.RequireRole("Staff.Risk")
                                          .AddAuthenticationSchemes("Workforce")); // staff tenant only
});

// Admin functions live in a separate route group with their own policy
var admin = app.MapGroup("/admin").RequireAuthorization("Risk.ManageLimits");
admin.MapPut("/merchants/{id}/limits", SetLimits);

// The merchant API simply doesn't have a PUT for limits any more
app.MapGet("/v2/merchants/me/limits", GetMyLimits).RequireAuthorization("Merchant.Read");
```

And an **endpoint-role matrix test** that enumerates every registered endpoint (from `EndpointDataSource`), calls each with each role, and compares the result to an expected matrix checked into the repo. A new endpoint without an entry fails the build.

> **Attacker's view:** BFLA is found by reading the mobile app or the SPA's JavaScript bundle (which lists every route), by guessing (`/admin`, `/internal`, `/v1/` versions of `/v2/` routes) and by trying other HTTP methods on known paths. Assume your route list is public.

**What great candidates add:**
- **Separate admin surfaces**: different host, different issuer (workforce tenant), different APIM product, ideally reachable only through a private network path. Then a merchant token isn't even accepted by the admin API.
- **Old API versions** (API9, Improper Inventory Management) often lack newer authorisation checks. Retire them, or route them through the same policies.
- In APIM, operations not explicitly defined in the API aren't forwarded, which is an extra inventory guard; wildcard operations undo that.

**Red flags:**
- Authorisation attributes on some actions and not others in the same controller.
- "The admin endpoints aren't linked from the UI."
- Role checks based on a `role` value sent by the client.

**Interviewer / CISO follow-up:** *How do you make sure no new endpoint ships without an authorisation policy?*

**Answer:** Three guards. **Fallback policy** requiring authentication, so forgetting gives "any authenticated user", not "anonymous". An **architecture test** that fails if any endpoint lacks an explicit named policy (beyond the fallback) or an explicit `AllowAnonymous` with a justification comment. And the **endpoint-role matrix test** above. Together they turn "remember to add the attribute" into "the build won't pass until you decide".

**Interviewer / CISO follow-up:** *Is hiding admin endpoints behind an obscure path a valid control?*

**Answer:** No, it's obscurity, not authorisation. Paths leak through JavaScript bundles, mobile app binaries, logs, error messages and OpenAPI documents. A random path on top of a real policy is harmless; instead of a policy, it's a finding. Put admin functions behind a different identity boundary and network path, and authorise every call.

---

### Q35. What is mass assignment, and why does OWASP now group it under "Broken Object Property Level Authorization"?

**Short answer:** **Mass assignment** happens when an API binds a client's JSON **directly onto an internal object**, so the client can set properties it was never meant to: `kycStatus`, `payoutLimit`, `merchantId`, `isAdmin`. OWASP API Security Top 10 2023 merged it with **excessive data exposure** (returning properties the client shouldn't **see**) into **API3: Broken Object Property Level Authorization**, because both are the same failure: no authorisation at the **property** level. The fix is **explicit input and output DTOs** (allow-lists), never binding to entities, and property-level rules where some roles may set or see fields others can't.

**Full answer:**

**VaultPay's month-5 finding:** `PATCH /v2/merchants/me` let merchants update their display name and address. The handler deserialised the body into the `Merchant` **entity** and saved it.

```csharp
// VULNERABLE: the entity is the request model
app.MapPatch("/v2/merchants/me", async (Merchant changes, MerchantsDbContext db, ICurrentMerchant me) =>
{
    var merchant = await db.Merchants.FindAsync(me.MerchantId);
    db.Entry(merchant!).CurrentValues.SetValues(changes); // copies EVERY property the client sent
    await db.SaveChangesAsync();
});
```

The pen tester sent a body with the expected fields plus a couple of extras:

```json
{
  "displayName": "Test Merchant A",
  "kycStatus": "Verified",
  "instantPayoutLimit": 250000
}
```

Both extra fields stuck. The same entity was also **returned** by `GET /v2/merchants/me`, exposing `riskScore` and internal notes from the risk team: the "excessive data exposure" half of API3.

```mermaid
flowchart LR
  REQ["Client JSON"] --> IN["Input DTO<br/>displayName, address only"]
  IN --> MAP["Explicit mapping<br/>plus property rules by role"]
  MAP --> ENT["Merchant entity"]
  ENT --> OUT["Output DTO<br/>fields this caller may see"]
  OUT --> RES["Response"]
```

```csharp
// FIXED: explicit DTOs, explicit mapping
public sealed record UpdateMerchantProfile(
    [property: MaxLength(120)] string? DisplayName,
    AddressDto? Address);

public sealed record MerchantProfileView(string DisplayName, AddressDto Address, string Tier);

app.MapPatch("/v2/merchants/me", async (UpdateMerchantProfile body, MerchantsDbContext db, ICurrentMerchant me) =>
{
    var merchant = await db.Merchants.SingleAsync(m => m.Id == me.MerchantId);
    if (body.DisplayName is not null) merchant.Rename(body.DisplayName);
    if (body.Address is not null) merchant.MoveTo(body.Address.ToDomain());
    await db.SaveChangesAsync();
    return Results.Ok(MerchantProfileView.From(merchant));
}).RequireAuthorization("Merchant.Admin");
```

| Defence | What it does |
|---|---|
| **Input DTOs per operation** | Only allow-listed properties can be bound |
| **Reject unknown properties** | `JsonSerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow` (.NET 8+) turns silent extras into a 400, which also helps detection |
| **Output DTOs per audience** | Merchants never see `riskScore`; staff views are separate types |
| **Domain methods** | `merchant.Rename(...)` instead of setters: invariants live in one place |
| **Sensitive changes as separate operations** | KYC status and limits change through risk workflows with their own policies (BFLA, Q34) |
| **Schema validation at the gateway** | APIM's `validate-content` against the OpenAPI schema with additional properties disallowed (check the current policy options) |

> **Aha!** BOLA asks "which **object**?", BFLA asks "which **function**?", and BOPLA asks "which **property**?". Together they're three of OWASP's API top five, and all three are authorisation, at different granularities.

**What great candidates add:**
- GraphQL makes property-level authorisation even more important: clients choose fields, so the resolver for each sensitive field must check permissions.
- Logging and analytics pipelines leak "excessive data" too: an entity serialised into a log line exposes everything the output DTO hid.
- Auto-mappers configured to "map everything with matching names" reintroduce mass assignment quietly. Prefer explicit mapping for writes.

**Red flags:**
- "The UI doesn't send those fields."
- Using EF entities as API contracts.
- Filtering sensitive fields in the frontend.

**Interviewer / CISO follow-up:** *Risk analysts may set `instantPayoutLimit`, merchants may not. Same endpoint or different?*

**Answer:** Different. The merchant endpoint's DTO doesn't even contain the field. The risk team uses an admin operation (`PUT /admin/merchants/{id}/limits`) in the workforce-authenticated admin API, with its own policy, a reason code, maker-checker approval above a threshold, and an audit event. One endpoint with "if role then allow this field" logic works, but it's easier to get wrong and harder to test; separate operations make the authorisation visible in the route table.

**Interviewer / CISO follow-up:** *How would you find mass-assignment bugs across 20 services quickly?*

**Answer:** Statically, search for endpoints binding EF entity types or calling `SetValues`, `TryUpdateModelAsync` or broad auto-mapping on writes, and add an analyser that flags entity types in endpoint signatures. Dynamically, run a test that replays every write operation's example body with extra properties taken from the entity's own fields and asserts they're rejected or ignored. Turning on "disallow unmapped members" globally gives a quick, noisy but useful signal in staging logs.

---

### Q36. What is SSRF, and why is the Azure Instance Metadata Service the classic target?

**Short answer:** **Server-side request forgery** happens when an attacker makes **your server** send a request to a destination they choose, usually through a feature that fetches a URL (webhooks, image fetchers, PDF renderers, link previews). The server sits **inside** your network, so it can reach things the attacker can't: internal APIs, private endpoints, and the **Instance Metadata Service (IMDS)** at `169.254.169.254`, which hands out **managed identity tokens** at `/metadata/identity/oauth2/token`. IMDS requires the `Metadata: true` header and rejects requests carrying `X-Forwarded-For`, which stops naive SSRF, but a fetcher that lets the attacker set headers defeats that. SSRF is **API7** in the OWASP API Security Top 10 2023 and sits under **A01 Broken Access Control** in the OWASP Top 10:2025. Fixes: don't fetch arbitrary URLs (let users **upload** instead), strict allow-lists, block private and link-local ranges **after DNS resolution**, no redirects, an isolated egress path, and **no powerful identity** on the fetcher.

**Full answer:**

**VaultPay's month-5 finding:** merchants could attach a receipt by **URL**; the receipt service downloaded the image for OCR. To support merchants whose image hosts needed authentication, someone had added "custom request headers" to the feature. The pen tester submitted `http://169.254.169.254/metadata/identity/oauth2/token` with the resource parameter for Key Vault and a custom header `Metadata: true`. The receipt service ran on a node with a managed identity that could read the receipts vault.

```mermaid
sequenceDiagram
  participant A as Attacker merchant
  participant R as Receipt fetcher service
  participant IM as IMDS 169.254.169.254
  participant KV as Key Vault
  A->>R: POST /receipts/fetch with url pointing at the IMDS token path for Key Vault, header Metadata true
  R->>IM: GET /metadata/identity/oauth2/token with api-version and resource, header Metadata true
  IM-->>R: 200 with an access token for the node managed identity
  R-->>A: OCR failed, here is the raw response body for debugging
  A->>KV: GET secrets with the stolen token, from the internet
  KV-->>A: 403, public network access disabled
  Note over A,KV: Private Endpoint and firewall limited the damage, the token still leaked
```

Two things saved VaultPay from a full breach: Key Vault's public access was already **disabled** (month 3's Zero Trust work), so the stolen token couldn't be used from outside; and the token's lifetime was limited. Two things made it possible: the fetcher accepted **any URL and arbitrary headers**, and it **echoed the response body** in an error.

**IMDS's built-in anti-SSRF controls** (and why they're not enough):

| IMDS control | Stops | Doesn't stop |
|---|---|---|
| Link-local address, reachable only from inside the host | External attackers calling it directly | Your own server calling it for them |
| `Metadata: true` header required | Fetchers that can't set headers | Fetchers with custom headers, or proxies that forward them |
| Rejects requests with `X-Forwarded-For` | Many reverse proxies forwarding external requests | A plain server-side `HttpClient` call |

(App Service and Functions use a different local identity endpoint with a per-app secret header, which makes SSRF harder but not impossible; the same design rules apply.)

**The fix, in layers:**

```mermaid
flowchart TB
  U["Merchant wants to attach a receipt"] --> UP["Preferred, upload via valet key<br/>SAS URL straight to Blob"]
  U --> URL["If URL fetch is required"]
  URL --> AL["Allow list of schemes and hosts<br/>https only"]
  AL --> DNS["Resolve DNS, reject private,<br/>loopback and link local ranges"]
  DNS --> PIN["Connect to the vetted IP<br/>no redirects, short timeouts"]
  PIN --> EG["Egress via Azure Firewall<br/>FQDN rules, deny the rest"]
  EG --> NOID["Fetcher runs with no managed identity<br/>no response bodies echoed"]
```

```csharp
// Shape of a hardened fetcher: validate the resolved address, not the string
var handler = new SocketsHttpHandler
{
    AllowAutoRedirect = false,
    ConnectTimeout = TimeSpan.FromSeconds(3),
    ConnectCallback = async (ctx, ct) =>
    {
        var addresses = await Dns.GetHostAddressesAsync(ctx.DnsEndPoint.Host, ct);
        var ip = addresses.FirstOrDefault(a => !IsPrivateLoopbackOrLinkLocal(a)) // 10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, ::1, fc00::/7, fe80::/10
                 ?? throw new HttpRequestException("Destination not allowed");
        var socket = new Socket(ip.AddressFamily, SocketType.Stream, ProtocolType.Tcp);
        await socket.ConnectAsync(new IPEndPoint(ip, ctx.DnsEndPoint.Port), ct);   // connect to the IP we checked
        return new NetworkStream(socket, ownsSocket: true);
    }
};
// No caller-supplied headers. Size and content-type limits. Generic errors only.
```

VaultPay's final design used the **valet key** pattern (the merchant's browser uploads straight to Blob Storage with a short-lived, write-only SAS), kept URL import only for an allow-list of known receipt providers, moved the fetcher into an **isolated subnet** whose only egress is Azure Firewall with FQDN rules, and gave it **no managed identity at all**: a separate worker with its own identity picks the images up from a queue.

> **Attacker's view:** SSRF is how a "harmless" image fetcher becomes a cloud credential thief. Check every feature that takes a URL: webhooks (merchants register callback URLs), PDF generation from HTML, link unfurling, import-from-URL, XML parsers resolving external entities.

> 🔗 **Deep dive:** [Chapter 7](#sec-owasp-web-api) for the full pen-test write-up and [Chapter 5](#sec-zero-trust) for egress control. The valet key pattern is in [Design Patterns: claim check, async request-reply and valet key](#dp-claim-check-async).

**What great candidates add:**
- **DNS rebinding**: checking the host name's IP and then letting the HTTP client resolve it again lets an attacker return a public IP the first time and `169.254.169.254` the second. Connect to the IP you validated.
- **Redirects** turn an allow-listed URL into a disallowed one; disable them or re-validate every hop.
- Alternative IP encodings (decimal, octal, IPv6-mapped IPv4) defeat string checks; parse and check the resolved `IPAddress`.
- Outbound **webhooks** to merchant URLs are SSRF by design: send them from an isolated service with egress-only internet access and no route to internal networks.

**Red flags:**
- "We block URLs containing `169.254`." (String matching.)
- "IMDS needs a header, so SSRF can't reach it."
- Fetchers running with a broadly privileged identity.

**Interviewer / CISO follow-up:** *You've removed the fetcher's identity. Is there anything else on the network an SSRF could still reach?*

**Answer:** Possibly: internal APIs that trust network location ("internal services trusted by IP" was VaultPay's month-3 problem), private endpoints of other services in the same VNet, cluster-internal services, and the host's own IMDS for non-identity metadata. That's why the fetcher sits in its **own subnet** with NSG rules denying everything except the firewall, and why every internal API requires an Entra token rather than trusting its caller's IP. SSRF is far less dangerous in an architecture where **nothing trusts the network**.

**Interviewer / CISO follow-up:** *Mukund asks whether the leaked token must be treated as a breach. What's your answer?*

**Answer:** Treat it as a **security incident**, and investigate before deciding whether it's a reportable breach. Facts to establish: what the identity could access (the receipts vault), whether the token was **used** (Key Vault and Entra sign-in logs for that managed identity from unexpected IPs; with public access disabled, attempts show as denied), and the token's lifetime. Remove the identity's role assignments, then rotate any secrets it could read (role removal doesn't invalidate an issued token, so rotation is what closes the window). Usha records the decision trail for the auditors. Chapter 9 covers the full incident process.

---

### Q37. What are the classic JWT validation pitfalls? Explain `alg: none`, algorithm confusion and `kid` injection.

**Short answer:** Most JWT breaches come from **trusting the token to tell you how to validate it**. **`alg: none`**: a library that honours the header accepts an unsigned token. **Algorithm confusion**: switching RS256 to HS256 makes a naive library verify an HMAC using the **public key** as the secret, which the attacker also has. **`kid` injection**: the key ID is used unsafely to find a key (as a file path, a SQL lookup or a URL), so the attacker points it at a key they control or a predictable value. Related: honouring **`jku`/`x5u`/embedded `jwk`** headers that fetch keys from attacker URLs, skipping **`aud`/`iss`/`exp`** checks, and **decoding without validating**. The fix: **pin** algorithms and issuers in configuration, get keys only from the issuer's trusted JWKS by `kid` lookup, validate every standard claim, and use maintained libraries.

**Full answer:**

**VaultPay's week-1 crisis** was the simplest pitfall of all (decoding without validating, Tier 1 Q3). The month-5 pen test then probed the legacy partner API, which still used a home-grown HS256 issuer, for the rest of the list.

| Pitfall | Payload shape (illustrative) | Why it works on bad code | Fix |
|---|---|---|---|
| **`alg: none`** | Header `{"alg":"none"}`, empty signature | Library picks the algorithm from the token | Allow-list algorithms in config; reject `none` |
| **RS256 to HS256 confusion** | Header switched to `HS256`, HMAC computed with the public key | Library uses "the key" for whatever `alg` says | Bind each key to its algorithm; allow-list |
| **`kid` path or SQL injection** | `kid` set to a path traversal or a quoted SQL fragment | Code reads a key file or DB row using `kid` directly | Look `kid` up in a fixed dictionary from JWKS only |
| **`jku` / `x5u` / embedded `jwk`** | Header points at an attacker's key set, or embeds their key | Library fetches or trusts keys named in the token | Never honour these headers; keys come from configured metadata |
| **Missing `aud`** | A token for another API | Signature valid, issuer valid | Validate audience strictly |
| **Missing `iss` / any tenant** | A token from another Entra tenant | Multi-tenant metadata accepted blindly | Validate issuer and tenant allow-list (Q26) |
| **Lifetime off** | An expired token | `ValidateLifetime = false` left from a test | Never disable; small clock skew |
| **ID token as access token** | The client's ID token | Same issuer and keys | Validate `aud`, require `typ: at+jwt` where available |

```mermaid
flowchart TB
  T["Token arrives"] --> H{"Header alg in the<br/>configured allow list?"}
  H -->|"no"| R1["Reject"]
  H -->|"yes"| K{"kid found in the issuer's<br/>cached JWKS?"}
  K -->|"no, refresh JWKS once"| R2["Reject if still missing"]
  K -->|"yes"| S{"Signature valid with that key<br/>and that key's algorithm?"}
  S -->|"no"| R3["Reject"]
  S -->|"yes"| C{"iss, aud, exp, nbf,<br/>tenant all valid?"}
  C -->|"no"| R4["Reject"]
  C -->|"yes"| OK["Trust claims"]
```

What correct .NET configuration looks like when you're not using `Microsoft.Identity.Web` (for a partner issuer, say):

```csharp
builder.Services.AddAuthentication().AddJwtBearer("Partner", o =>
{
    o.Authority = "https://auth.partner.example";   // keys come only from its discovery document
    o.MapInboundClaims = false;
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidIssuer = "https://auth.partner.example",
        ValidAudience = "api://vaultpay-partner-gateway",
        ValidAlgorithms = new[] { SecurityAlgorithms.RsaSha256, SecurityAlgorithms.EcdsaSha256 },
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        RequireSignedTokens = true,
        RequireExpirationTime = true,
        ClockSkew = TimeSpan.FromMinutes(2)
    };
});
```

**At the gateway**, API Management's `validate-jwt` (or `validate-azure-ad-token` for Entra) policy does the same with explicit issuers, audiences and required claims:

```xml
<validate-jwt header-name="Authorization" failed-validation-httpcode="401" require-scheme="Bearer"
              output-token-variable-name="jwt">
  <openid-config url="https://login.microsoftonline.com/{tenant-id}/v2.0/.well-known/openid-configuration" />
  <audiences><audience>api://vaultpay-invoices</audience></audiences>
  <issuers><issuer>https://login.microsoftonline.com/{tenant-id}/v2.0</issuer></issuers>
  <required-claims>
    <claim name="scp" match="any" separator=" "><value>invoices.read</value></claim>
  </required-claims>
</validate-jwt>
```

> **Watch out!** Gateway validation is defence in depth, not a replacement. Services must still validate tokens themselves, because traffic can reach them by other paths (internal callers, a misrouted private endpoint, a future second gateway).

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) has the full validation checklist; [Design Patterns: the JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) covers gateway offloading.

**What great candidates add:**
- Modern maintained libraries (including the current `Microsoft.IdentityModel` stack) reject `none` and bind keys to algorithms by default. Most real-world JWT bugs today are in **home-grown** validation or **disabled** checks left over from debugging.
- Prefer **asymmetric** algorithms for any token crossing a trust boundary; HS256 means every verifier can mint tokens.
- Log validation failures with the reason (not the token) so an attack shows up as a burst of `IDX10511`-style errors rather than vanishing.

**Red flags:**
- "We validate the signature" with no mention of audience or issuer.
- Reading `alg` from the header to choose the algorithm.
- Copying `ValidateLifetime = false` from a Stack Overflow answer.

**Interviewer / CISO follow-up:** *The legacy partner API uses HS256 with a shared secret. What's the migration plan?*

**Answer:** Move the partner to **asymmetric** tokens: VaultPay becomes (or uses Entra as) the issuer with RS256 or ES256 keys in Key Vault, published via JWKS, and partners authenticate with client credentials using a **certificate** or federation. Run both validators side by side behind a feature flag, with HS256 tokens accepted only from the known partner client IDs and a hard cut-off date. Then rotate and delete the shared secret, which Keshav's month-2 leak may have exposed anyway.

**Interviewer / CISO follow-up:** *Your API logs show tokens with `kid` values you've never seen. Attack or rollover?*

**Answer:** Check whether the issuer's **current JWKS** contains that `kid`. If it does, it's a key rollover, and your configuration manager should have refreshed (Tier 1 Q3); if it didn't, your key caching is broken. If the JWKS doesn't contain it and the tokens claim your issuer, someone is forging or probing; they'll be rejected, but alert, correlate source IPs and client IDs, and check whether any validator in the estate (a legacy service, a gateway policy) might accept them.

---

## Browser, edge and design defences

### Q38. What does a good Content Security Policy look like for VaultPay's web apps, and how do you roll it out without breaking production?

**Short answer:** A **strict, nonce-based CSP**: `script-src 'nonce-{random}' 'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'` (or a specific allow-list), plus a reporting endpoint. Scripts run only if they carry the per-response **nonce** (or are loaded by one that did), so injected inline scripts and event handlers don't run. Add **Trusted Types** (`require-trusted-types-for 'script'`) to stop DOM XSS sinks. Roll it out with **`Content-Security-Policy-Report-Only`** first, collect and fix violations, then enforce. CSP is a **second line**: it limits the impact of XSS, it doesn't replace output encoding.

**Full answer:**

**The month-5 XSS** (Tier 1 Q14) ran an inline `onerror` handler in the admin tool. Under this policy, it wouldn't have executed:

```http
Content-Security-Policy:
  script-src 'nonce-r4nd0mPerResp0nse' 'strict-dynamic' https: 'unsafe-inline';
  object-src 'none';
  base-uri 'none';
  frame-ancestors 'none';
  form-action 'self';
  require-trusted-types-for 'script';
  report-to csp-endpoint
```

(The `https:` and `'unsafe-inline'` entries are **ignored** by browsers that understand nonces and `'strict-dynamic'`; they're a fallback for very old browsers. That's the standard "strict CSP" recipe from the CSP spec authors; check the current guidance.)

| Directive | What it stops |
|---|---|
| `script-src 'nonce-…' 'strict-dynamic'` | Injected `<script>` tags and inline event handlers; scripts loaded by trusted scripts still work |
| `object-src 'none'` | Plugin-based script execution |
| `base-uri 'none'` | Injected `<base>` tags that redirect relative script URLs |
| `frame-ancestors 'none'` | Clickjacking: VaultPay pages framed by another site |
| `form-action 'self'` | Injected forms posting credentials elsewhere |
| `require-trusted-types-for 'script'` | DOM XSS through `innerHTML` and similar sinks, unless values pass a reviewed policy |

**How the nonce gets there.** The nonce must be **unpredictable and different on every response**, so the HTML must be generated per request. VaultPay's BFF serves the Angular and React shells, which makes that easy: middleware generates a nonce, sets the header and injects it into the shell's script tags.

```mermaid
sequenceDiagram
  participant B as Browser
  participant BFF as Web BFF serving index.html
  B->>BFF: GET /
  BFF->>BFF: Generate 128-bit random nonce for this response
  BFF-->>B: index.html with nonce on each script tag, CSP header with the same nonce
  B->>B: Run scripts carrying the nonce and the scripts they load
  B->>B: Injected inline handler has no nonce, blocked
  B->>BFF: POST /csp-reports with the violation details
```

Angular supports a CSP nonce on the root element (the `ngCspNonce` attribute or the `CSP_NONCE` token) so its runtime styles carry it too; React apps served as static files can use **hash-based** CSP instead. Details are in the frontend tracks.

**The rollout VaultPay used:**

```mermaid
stateDiagram-v2
  [*] --> ReportOnly: deploy Report-Only header
  ReportOnly --> Triage: collect violations for two weeks
  Triage --> FixApp: remove inline handlers, add nonces, replace eval
  FixApp --> ReportOnly: redeploy, violations fall
  ReportOnly --> Enforced: near zero legitimate violations
  Enforced --> Enforced: keep reporting, alert on spikes
  Enforced --> [*]
```

> 🔗 **Frontend implementation:** [Angular: HTTP, interceptors and security](#ng-http/h-the-production-code) for the nonce set-up, and [React security](#react-security/h-the-production-code) for hash-based CSP and Trusted Types.

**What great candidates add:**
- **Allow-list CSPs** (`script-src 'self' cdn.example.com …`) are routinely bypassable through JSONP endpoints and script gadgets on allowed hosts. Nonce plus `'strict-dynamic'` is stronger and easier to maintain.
- A static nonce (the same on every response) is useless; so is a nonce in a cached HTML page served to many users.
- CSP reports are noisy (browser extensions inject scripts). Sample and aggregate them; Application Insights or a small Function behind APIM works.
- `frame-ancestors` replaces the old `X-Frame-Options` header.

**Red flags:**
- `script-src 'self' 'unsafe-inline' 'unsafe-eval'` described as "we have a CSP".
- Enforcing on day one without report-only.
- "We have CSP, so we don't need to encode output."

**Interviewer / CISO follow-up:** *A third-party payments widget needs inline scripts and breaks under your CSP. What do you do?*

**Answer:** Don't weaken the whole app's policy. Options, in order: use the provider's **CSP-compatible** integration (most payment providers document their required sources and support nonces); load the widget in a **sandboxed iframe** on its own origin with its own looser policy, so its needs don't leak into VaultPay's main page; or, as a last resort, add **hashes** for its specific inline scripts. For a payments page, PCI DSS v4.0.1 also expects you to inventory and authorise the scripts that run on it and detect unauthorised changes (requirements around payment-page scripts became effective with the future-dated set on 31 March 2025), and a strict CSP plus reporting is a big part of that evidence.

**Interviewer / CISO follow-up:** *Does a strict CSP protect the BFF session from XSS completely?*

**Answer:** No. It blocks the most common injection patterns, but script gadgets in trusted libraries, DOM XSS that reuses trusted scripts, and bugs in the app's own trusted code can still run as the user. CSP shrinks the attack surface; output encoding, sanitisation, Trusted Types and step-up for high-value actions do the rest.

---

### Q39. How would you design rate limiting for VaultPay's APIs at Azure API Management?

**Short answer:** Rate limit in **layers**, by the **right key**: **Azure Front Door WAF** rate-limit rules for crude per-IP floods at the edge; **Azure API Management** policies for per-**client**, per-**merchant** and per-**user** limits (`rate-limit-by-key` for short bursts, `quota-by-key` for daily or monthly volume, keyed on a claim from the **validated** token), returning **429** with `Retry-After`; and **in-service limits** for expensive or sensitive operations (payouts, OTP sends, login). Map to OWASP API **API4 Unrestricted Resource Consumption** and **API6 Unrestricted Access to Sensitive Business Flows**. Limits are a business decision as much as a technical one: they belong in the API product definition.

**Full answer:**

```mermaid
flowchart LR
  C["Clients"] --> FD["Azure Front Door<br/>WAF rate rule per IP"]
  FD --> APIM["Azure API Management<br/>validate-jwt, then rate-limit-by-key<br/>and quota-by-key per merchant"]
  APIM --> SVC["Payouts API<br/>business-flow limits<br/>per merchant per day"]
  SVC --> R["Azure Managed Redis<br/>shared counters"]
```

| Layer | Key | Protects against | VaultPay example |
|---|---|---|---|
| **Edge (Front Door WAF)** | Client IP, geo | Volumetric floods, scraping | 1,000 requests per minute per IP on the public API host |
| **Gateway (APIM)** | Validated `oid`, merchant ID, client app ID | A single tenant or integration hogging capacity; credential stuffing against token-protected APIs | 100 requests per 10 seconds per merchant; 50,000 per day per partner integration |
| **Service** | Merchant + operation | Abuse of sensitive flows (API6) | 10 instant payouts per merchant per hour; 5 OTP sends per user per hour |

The APIM policy, keyed on the **validated** token (never on an unvalidated header the client controls):

```xml
<inbound>
  <base />
  <validate-jwt header-name="Authorization" failed-validation-httpcode="401" output-token-variable-name="jwt">
    <openid-config url="https://vaultpay.ciamlogin.com/{tenant-id}/v2.0/.well-known/openid-configuration" />
    <audiences><audience>api://vaultpay-merchant</audience></audiences>
  </validate-jwt>
  <!-- Burst limit per merchant: key from a claim in the validated token -->
  <rate-limit-by-key calls="100" renewal-period="10"
      counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("vp_merchant", "unknown"))"
      increment-condition="@(context.Response.StatusCode != 429)"
      retry-after-header-name="Retry-After" />
  <!-- Daily volume per merchant -->
  <quota-by-key calls="200000" renewal-period="86400"
      counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("vp_merchant", "unknown"))" />
</inbound>
<!-- Shape only: check the current policy reference, tier support and how counters behave across units and regions. -->
```

**Engineering details interviewers like:**

- **Order matters**: validate the token **before** keying on its claims, or an attacker sets the claim. Limit by IP **before** validation only for crude flood protection.
- **Counter accuracy**: APIM rate-limit counters are approximate across scaled-out units and regions; treat limits as protective, not as billing-grade metering (check the current docs on synchronisation).
- **Tier support** varies (some policies aren't available on every tier); check before promising a design.
- **Return useful 429s**: `Retry-After`, a stable error body, and the limit headers clients can use to back off.
- **Sensitive business flows** (API6) need **business** limits, not just request rates: instant payouts per merchant per day, new payees per week, failed login attempts per account. Those live in the service, with shared counters in Redis, because they need domain knowledge.

> **Aha!** Rate limiting by IP alone fails twice: it punishes thousands of merchants behind one corporate NAT, and it misses an attacker rotating through a botnet. Key on **who** (the validated identity) wherever you can, and on **where** only at the edge.

> 🔗 **Deep dive:** algorithms and Redis implementations are in [System Design: rate limiting](#sd-resilience/h-part-a-rate-limiting) and [the APIM policies](#sd-resilience/h-gateway-api-management-policies); the throttling pattern is in [Design Patterns: Throttling](#dp-ops-security/h-pattern-throttling); [Services: rate limiting, the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer).

**What great candidates add:**
- **Login and token endpoints** are protected by the identity provider (Entra and External ID have their own throttling and smart lockout), but VaultPay's own OTP and password-reset flows need their own limits.
- **Cost-based limits** for expensive endpoints (report exports, AI features): weight requests by cost, not count. For LLM-backed endpoints, APIM has token-based limit policies (Chapter 8).
- Make limits part of the **API product** in APIM (free, standard, enterprise), so commercial and security limits are one conversation with Brijesh's sales team.

**Red flags:**
- Keying limits on a header like `X-Merchant-Id` that the client sets.
- One global limit for everyone.
- No limits on "cheap-looking" endpoints that trigger expensive work (PDF export, OTP SMS).

**Interviewer / CISO follow-up:** *An attacker with valid stolen credentials for 500 merchant accounts scrapes invoices slowly, under every limit. What catches them?*

**Answer:** Rate limits won't; they're built for volume, not intent. Catch it with **behavioural detection**: sign-ins from unusual locations or devices (External ID risk signals, where available), many accounts accessed from the same IP ranges or with the same client fingerprint, access patterns unlike the merchant's history (bulk export at 3 a.m.), and a spike in accounts with new sessions. APIM and application logs go to Microsoft Sentinel for those analytics. Then response: force re-authentication with MFA for the affected accounts and push merchants towards passkeys, which make credential stuffing pointless.

**Interviewer / CISO follow-up:** *Where should the instant-payout limit of 10 per merchant per hour live, APIM or the payouts service?*

**Answer:** The **payouts service**, because it's a **business rule** about a sensitive flow, not a capacity limit. It needs domain context (which merchant, which payout type, the merchant's tier and risk score), must be consistent across every entry point (web, mobile, partner API, admin tool acting for a merchant) and must be audited. APIM can add a coarse per-merchant ceiling on the payouts route as a backstop, but the authoritative check is in the service, backed by shared counters in Redis or the database.

---

### Q40. Explain STRIDE. How would you use it on VaultPay's new instant-payouts feature?

**Short answer:** **STRIDE** is Microsoft's threat-classification mnemonic, each letter the violation of a security property: **Spoofing** (authenticity), **Tampering** (integrity), **Repudiation** (non-repudiation), **Information disclosure** (confidentiality), **Denial of service** (availability), **Elevation of privilege** (authorisation). You draw a **data-flow diagram** of the feature with its **trust boundaries**, then walk each element and each flow that crosses a boundary asking "how could S, T, R, I, D or E happen here?", record threats, and assign mitigations, owners and tests. Use Adam Shostack's four questions to frame the session: **What are we working on? What can go wrong? What are we going to do about it? Did we do a good job?**

**Full answer:**

**VaultPay's month-4 crisis:** instant payouts, letting merchants withdraw balances to a bank account in seconds, was two weeks from launch with no threat model. Mukund refused to sign off. You ran a 60-minute STRIDE session with Revati, Aniket, Sonal and the payouts team (Chapter 6 walks through it in full).

First, the data-flow diagram, with trust boundaries:

```mermaid
flowchart LR
  subgraph Internet ["Trust boundary, internet"]
    M["Merchant user<br/>web or mobile"]
  end
  subgraph Edge ["Trust boundary, VaultPay edge"]
    FD["Azure Front Door<br/>WAF"]
    APIM["Azure API Management"]
  end
  subgraph Core ["Trust boundary, payouts spoke"]
    PO["Payouts API"]
    LG["Ledger API"]
    DB["Payouts database"]
  end
  BANK["Bank payment rail<br/>external partner"]
  M --> FD --> APIM --> PO
  PO --> LG
  PO --> DB
  PO --> BANK
```

Then the walk. A slice of the resulting table:

| Element or flow | STRIDE | Threat | Mitigation | Owner |
|---|---|---|---|---|
| Merchant to Payouts API | **S** | Stolen session or credentials request a payout | Phishing-resistant MFA via authentication context for payouts; new-device step-up | Aniket |
| Merchant to Payouts API | **E** | Merchant viewer role requests a payout (BFLA) | `Payouts.Request` policy, role matrix tests | Revati |
| Payout request body | **T** | Destination account or amount changed in transit or by mass assignment | TLS everywhere; explicit DTO; destination must be a **pre-verified payee** ID, not raw bank details | Revati |
| Payouts API | **R** | Merchant denies requesting a payout | Signed audit event with `oid`, `tid`, device, IP, authentication context, idempotency key; immutable log retention | Usha |
| Payouts database | **I** | Bank details exposed via another merchant's ID (BOLA) | Query filters, RLS, Always Encrypted for account numbers | Revati |
| Payouts API to bank rail | **S** | Attacker impersonates VaultPay to the bank, or the bank's callback is spoofed | mTLS with the bank (a real case for it), signed callbacks verified with HMAC and timestamp | Shobha |
| Payouts API | **D** | Flood of payout requests drains rail capacity or daily limits | APIM per-merchant limits; service-level business limits (Q39) | Revati |
| Payouts API | **E** | Compromised payouts identity used to write arbitrary ledger entries | OBO to ledger with `ledger.write` only for payouts; ledger checks caller app ID and per-merchant balance | Revati |
| New payee flow | **S/T** | Account takeover adds attacker's bank account, then pays out | 24-hour cooling-off on new payees for instant payouts; notification to the merchant's verified email and app | Sonal |

```mermaid
mindmap
  root((STRIDE))
    Spoofing
      Authenticity
      MFA, passkeys, mTLS with partners
    Tampering
      Integrity
      TLS, signatures, DTOs
    Repudiation
      Non repudiation
      Signed audit events
    Information disclosure
      Confidentiality
      Authorisation, encryption
    Denial of service
      Availability
      Rate limits, quotas
    Elevation of privilege
      Authorisation
      Least privilege, role checks
```

**Which threats apply to which element** (the classic "STRIDE per element" shortcut):

| Element | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity (merchant, bank) | ✓ | | ✓ | | | |
| Process (Payouts API) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Data store (payouts DB) | | ✓ | ✓ (logs) | ✓ | ✓ | |
| Data flow (request, bank call) | | ✓ | | ✓ | ✓ | |

**Outcome:** the session found 23 threats, 4 of them launch-blocking (the new-payee cooling-off, the bank callback signature, the BFLA test gap and the missing audit fields). Launch slipped one week; Brijesh signed the risk acceptance for two medium items with dates. Usha filed the threat model as SOC 2 change-management evidence.

> 🔗 **Deep dive:** [Chapter 6 · Practical threat modelling with STRIDE](#sec-threat-modeling) has the full template and the complete instant-payouts model; the template is repeated in the [cheat sheet](#sec-cheatsheet). The agent-specific version is in [Agentic SDLC: start with a threat model](#agentic-security/h-start-with-a-threat-model-not-a-settings-file).

**What great candidates add:**
- Threat modelling is most valuable **at design time** and when a feature **changes a trust boundary**; it's not a once-a-year document.
- STRIDE finds **threats**; you still need to **prioritise** them (likelihood and impact, or a risk matrix) and turn mitigations into **backlog items with tests**.
- The **Microsoft Threat Modeling Tool** generates STRIDE threats from a DFD; useful for structure, but the best findings come from people who know the business flow (the payee cooling-off came from a fraud analyst, not a tool).
- For AI features, add the OWASP Top 10 for LLM Applications 2025 lens (prompt injection, excessive agency), covered in Chapter 8.

**Red flags:**
- "We do a pen test instead of threat modelling." (Pen tests find bugs in what you built; threat models find flaws in what you designed.)
- A threat list with no owners, no dates and no tests.
- Treating STRIDE as a checklist to fill in rather than a prompt for thinking.

**Interviewer / CISO follow-up:** *You have 60 minutes and eight people. How do you run the session so it produces decisions, not a wall of sticky notes?*

**Answer:** Before the session, one person draws the DFD and circulates it. In the room: 10 minutes confirming the diagram and trust boundaries ("what are we working on?"); 30 minutes walking the boundary-crossing flows with STRIDE, capturing threats in a shared table, with a timekeeper moving on when discussion stalls; 15 minutes ranking (high, medium, low) and assigning an owner and a mitigation per high and medium; 5 minutes on "what did we miss?" and the date of the follow-up. Afterwards, threats become backlog items with acceptance tests, and launch is gated on the highs. "Did we do a good job?" is answered at the follow-up by checking the tests exist and pass.

**Interviewer / CISO follow-up:** *Which STRIDE category did VaultPay's three original incidents fall into?*

**Answer:** Keshav's leaked connection string is **Information disclosure** (a secret exposed) that enables **Spoofing** (anyone with it can act as the service). The BOLA invoice leak is **Information disclosure** caused by a missing authorisation check, which some teams also file under **Elevation of privilege** (acting beyond your rights). The chaotic identity set-up, merchants and staff in one tenant with no `tid` check, is primarily **Spoofing** and **Elevation of privilege**. The useful point for the interview: STRIDE categories overlap, and the value is in the mitigations they prompt, not in getting the label exactly right.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| PKCE method to use? | S256, never `plain`. |
| PKCE for confidential clients? | Yes: RFC 9700 recommends it for all clients (stops code injection). |
| Mobile sign-in? | Code + PKCE in the system browser, claimed HTTPS redirects (RFC 8252). |
| Best place for SPA tokens? | Nowhere in the browser: a BFF with an `HttpOnly` session cookie. |
| Browser-apps guidance? | RFC 10017 (BCP 212, August 2026): BFF, then token-mediating backend, then browser-only. |
| Refresh tokens for public clients? | Rotated or sender-constrained (RFC 9700). |
| User token to a downstream API? | On-Behalf-Of, never pass-through. |
| Azure AD B2C status? | End of sale 1 May 2025, supported to at least May 2030; successor is Entra External ID. |
| Multi-tenant app must check? | `tid` against an allow-list of onboarded tenants; key users on `tid` + `oid`. |
| Group overage threshold in a JWT? | 200 groups. |
| CAE token lifetime? | Up to 28 hours; critical events propagate in up to 15 minutes. |
| Entra Permissions Management? | Retired 1 November 2025. |
| Managed identity type that supports federated credentials? | User-assigned. |
| `DefaultAzureCredential` in production? | Prefer `ManagedIdentityCredential` with an explicit client ID. |
| Managed identity as a federated credential? | GA since 8 May 2025, single- and cross-tenant. |
| Key Vault default for new vaults? | Azure RBAC, from control-plane API 2026-02-01. |
| Old Key Vault control-plane APIs retire? | 27 February 2027. |
| BOLA, BFLA, BOPLA in OWASP API 2023? | API1, API5, API3. |
| SSRF in OWASP API 2023 and Top 10:2025? | API7; under A01 Broken Access Control. |
| IMDS anti-SSRF controls? | `Metadata: true` required, `X-Forwarded-For` rejected. |
| JWT `alg` from the header? | Never trust it; allow-list algorithms. |
| CSP recipe? | Nonce + `'strict-dynamic'`, `object-src 'none'`, `base-uri 'none'`, report-only first. |
| APIM rate-limit key? | A claim from the validated token, not a client-set header. |
| STRIDE's six? | Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege. |
| OAuth 2.1? | Still an Internet-Draft. |

## Where to go next

- [Tier 1](#sec-interview-tier1): authentication vs authorisation, JWT anatomy, OAuth roles and flows, OIDC, hashing, password storage, XSS, CSRF, SQL injection, CORS and TLS.
- [Tier 3](#sec-interview-tier3): principal and architect scenarios, breach response and audit design.
- [Cheat sheet and OAuth flow decision matrix](#sec-cheatsheet).
- Chapters: [tokens](#sec-tokens), [OAuth flows](#sec-oauth-flows), [Entra and authorisation](#sec-entra-authz), [eliminating secrets](#sec-managed-identity), [Zero Trust](#sec-zero-trust), [threat modelling](#sec-threat-modeling), [OWASP web and API](#sec-owasp-web-api), [OWASP for LLMs](#sec-owasp-llm), [secure SDLC](#sec-devsecops).
- Related tracks: [Services: security, secrets and governance](#services-security), [Services: gateways](#services-gateways), [Design Patterns: gatekeeper and federated identity](#dp-ops-security), [Azure: Policy and RBAC](#az-governance-policy), [Azure: hub-and-spoke](#az-hub-spoke), [Agentic SDLC: agent security](#agentic-security), [Azure AI: production-ready](#azure-production).

## Sources

- RFC 7636, Proof Key for Code Exchange: https://www.rfc-editor.org/rfc/rfc7636
- RFC 8252, OAuth 2.0 for Native Apps: https://datatracker.ietf.org/doc/html/rfc8252
- RFC 9700, OAuth 2.0 Security Best Current Practice (January 2025): https://www.rfc-editor.org/rfc/rfc9700
- RFC 10017, OAuth 2.0 for Browser-Based Applications (BCP 212, August 2026): https://www.rfc-editor.org/info/rfc10017
- RFC 9449, DPoP: https://www.rfc-editor.org/rfc/rfc9449
- RFC 8693, OAuth 2.0 Token Exchange: https://datatracker.ietf.org/doc/html/rfc8693
- RFC 7523, JWT profile for client authentication and authorization grants: https://datatracker.ietf.org/doc/html/rfc7523
- OAuth 2.1 Internet-Draft: https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/
- Microsoft identity platform, On-Behalf-Of flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-on-behalf-of-flow
- Microsoft Entra External ID overview and FAQ: https://learn.microsoft.com/entra/external-id/ and https://learn.microsoft.com/en-us/entra/external-id/customers/faq-customers
- Azure AD B2C FAQ (end of sale): https://learn.microsoft.com/azure/active-directory-b2c/faq
- Multi-tenant apps and issuer validation: https://learn.microsoft.com/entra/identity-platform/howto-convert-app-to-be-multi-tenant
- App roles and group claims: https://learn.microsoft.com/entra/identity-platform/howto-add-app-roles-in-apps and https://learn.microsoft.com/entra/identity-platform/optional-claims
- Continuous Access Evaluation: https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation
- Conditional Access authentication context: https://learn.microsoft.com/entra/identity-platform/developer-guide-conditional-access-authentication-context
- Entra Permissions Management retirement: https://learn.microsoft.com/en-us/entra/permissions-management/how-to-offboard-permissions-management
- Managed identities: https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/overview
- Azure Identity client library and credential chains: https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains
- Workload identity federation: https://learn.microsoft.com/entra/workload-id/workload-identity-federation and https://devblogs.microsoft.com/identity/access-cloud-resources-across-tenants-without-secrets-ga/
- Flexible federated identity credentials: https://learn.microsoft.com/entra/workload-id/workload-identities-flexible-federated-identity-credentials
- Key Vault access control default change: https://learn.microsoft.com/azure/key-vault/general/access-control-default
- Key Vault RBAC guide: https://learn.microsoft.com/azure/key-vault/general/rbac-guide
- Azure Instance Metadata Service: https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- OWASP API Security Top 10 2023: https://api-security.owasp.org/editions/2023/en/0x11-t10
- OWASP Top 10:2025: https://top10.owasp.org/2025/0x00_2025-Introduction
- OWASP SSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP JSON Web Token Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html
- OWASP Content Security Policy Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- API Management policies (validate-jwt, rate-limit-by-key, quota-by-key): https://learn.microsoft.com/azure/api-management/api-management-policies
- Azure Front Door WAF rate limiting and DRS: https://learn.microsoft.com/azure/web-application-firewall/afds/waf-front-door-rate-limit and https://learn.microsoft.com/en-us/azure/web-application-firewall/ruleset-support-policy
- PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- Microsoft Threat Modeling Tool: https://learn.microsoft.com/azure/security/develop/threat-modeling-tool
- MITRE ATT&CK, Cloud Instance Metadata API (T1552.005): https://attack.mitre.org/techniques/T1552/005/
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
