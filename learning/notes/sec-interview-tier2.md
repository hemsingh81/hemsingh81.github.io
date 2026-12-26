---
title: Interview bank · Tier 2, PKCE, BFF, Entra, managed identity, BOLA and SSRF
track: Security and Identity
date: 2026-12-02
summary: Twenty-two applied security and identity questions, from PKCE mechanics, native-app sign-in and the BFF token handler to On-Behalf-Of, Entra External ID, multi-tenant tid validation, Conditional Access, managed identity, workload identity federation, Key Vault, BOLA, BFLA, mass assignment, SSRF to IMDS, JWT validation pitfalls, CSP, APIM rate limiting and STRIDE, each with a VaultPay answer and CISO follow-ups.
---

BOLA and BFLA. Say both of them quickly, and you hear almost the same word. Mix them up in an interview, and the next question gets much harder. After this page, you can answer twenty-two practical questions about sign-in, Microsoft Entra, managed identity and API bugs. You can also say exactly where similar words differ.

## Learning objectives

After reading this page, you'll be able to:

- Choose safe sign-in and token storage for web and mobile apps
- Explain Entra tenants, roles and Conditional Access
- Use managed identity and federation in place of secrets
- Explain and fix common API authorisation and validation bugs
- Describe how you would limit requests and model threats

## In short

This is part 2 of the Security and Identity interview bank: **Q19–Q40**. Tier 1 asked "do you know what a token is and how the classic web attacks work?" Tier 2 asks a harder question: **can you design and defend a real system?**
These questions test senior engineers. They show if you have built identity and API security in production, or only read about it.

The questions cover:

- browser and mobile clients: PKCE, sign-in for native (installed) apps, token storage, the **BFF token handler** and refresh token rotation;
- service-to-service and Entra: On-Behalf-Of, Entra ID and Entra External ID, checking `tid` for many tenants, app roles and groups, Conditional Access and CAE;
- workloads with no secrets: system-assigned and user-assigned managed identity, `DefaultAzureCredential` traps, workload identity federation, Key Vault RBAC;
- API attacks: BOLA, BFLA, mass assignment, SSRF to the Instance Metadata Service, and JWT checking mistakes;
- defences at the edge and in design: CSP, rate limiting at Azure API Management, and STRIDE.

> **Aha!** In Tier 2, every good answer names **a boundary** and **a failure**. The boundary is where trust changes: browser to BFF, BFF to Entra, service to service, tenant to tenant. The failure is what an attacker does at that boundary when you get it wrong. "We use PKCE" scores little. A better answer: "PKCE ties the code to the app copy that started the sign-in. So a harmful app that catches the redirect on Pooja's Android app cannot use it."

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Boundary thinking** | You say where trust changes and what crosses it: a code, a token, a cookie, an identity. |
| **Attack realism** | You describe the attacker's real steps, in enough detail to explain the fix. |
| **Standards knowledge** | You quote RFC 9700, RFC 10017 and OWASP API Top 10 2023 correctly, and know OAuth 2.1 is still a draft. |
| **Platform depth** | You know the Entra, Azure.Identity, Key Vault and APIM settings, and say which ones change often. |
| **Right size** | You do not reach for mTLS or a service mesh when a managed identity and a narrow role are enough. |

For example, "we'd put a gateway in front" is a product. "The gateway can't know whose invoice it is" is a boundary. The second sentence scores.

### The answer framework

The same five steps as [Tier 1](#sec-interview-tier1), with a boundary and an attacker at every step:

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

> **Try this yourself:** for each question, answer the CISO follow-ups first, before you read the full answer. If you can handle the follow-ups, you know the topic well. If you cannot, the full answer shows which part you were missing.

---

## Browser and mobile clients

### Q19. How does PKCE work, step by step, and what attack does it actually stop?

> **The idea:** PKCE links the code to the app that asked for it. A code stolen on its own is then not enough to get tokens.

**Short answer:** PKCE (RFC 7636, said "pixy") ties an authorization code to the client **instance** (the exact app copy) that started the sign-in.

1. The client makes a random **`code_verifier`** (43–128 characters).
2. It sends a SHA-256 hash of it, the **`code_challenge`** (with `code_challenge_method=S256`), on the `/authorize` request.
3. Later it sends the plain verifier on the `/token` request.
4. The authorization server hashes the verifier and checks that it matches the stored challenge.

An attacker may **catch the code** (a harmful app using the same redirect address type, a leaked log, a referrer). They still cannot use it without the verifier, which never left the real client. RFC 9700 recommends PKCE for **all** clients, confidential ones too, because it also stops **code injection**.

**Full answer:**

The analogy: you hand in your coat and keep half of a torn ticket. The cloakroom keeps a **fingerprint** of your half. Someone who steals the ticket number cannot collect the coat without the matching half.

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

**Why S256, not `plain`?** With `plain`, the challenge **is** the verifier. So anyone who sees the `/authorize` request (it is in the browser URL) learns the verifier too. S256 sends only a hash. The verifier stays inside the app until the direct server token request.

**The two attacks PKCE stops:**

| Attack | How it works | Why PKCE stops it |
|---|---|---|
| **Code interception** | A harmful app or a log catches the code on its way back to the client | The attacker does not have the verifier |
| **Code injection** | An attacker puts **their own** stolen code into a victim's client session, so the victim's client uses it | The victim's client sends **its** verifier, which does not match the challenge tied to that code |

The second attack is why RFC 9700 wants PKCE **even for confidential clients** like VaultPay's web BFF. Client authentication proves that the right *client* uses the code. It does not prove that the code came from the right *session*. (The OIDC `nonce` gives similar protection. PKCE is the general one.)

```csharp
// Generating a verifier and challenge (MSAL and Microsoft.Identity.Web do this for you)
var verifier = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32)); // 43 chars
var challenge = Base64UrlEncoder.Encode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
```

> 🔗 **Deep dive:** [Chapter 2 · OAuth 2.0 and OIDC flows](#sec-oauth-flows) shows PKCE in every flow. The decision table is in the [cheat sheet](#sec-cheatsheet).

**What great candidates add:**
- **PKCE downgrade**: an attacker removes the challenge from the `/authorize` request. A server that then accepts a token request *without* a verifier is open to attack. A correct server rejects a verifier when no challenge was sent. Ideally, it requires PKCE for public clients.
- For public clients, PKCE takes the place of a client secret. It does **not** make a public client confidential. The token endpoint still cannot tell a real VaultPay app from a copy.
- MSAL (Microsoft's sign-in library for iOS, Android, JavaScript and .NET) always uses PKCE with S256. If you are writing verifier code yourself, ask why.

**Red flags:**
- "PKCE encrypts the code."
- "We use `plain` because it's simpler."
- "Our web app is confidential, so it doesn't need PKCE."

**Interviewer / CISO follow-up:** *Pooja asks: "We use PKCE, so can we keep using a custom URL scheme like `vaultpay://callback`?" What do you say?*

**Answer:** PKCE makes a stolen code useless, so a custom scheme is no longer a disaster. But any app can register `vaultpay://`. An attacker's app could still **phish** the user with a fake sign-in page, and see `state` values and error messages.

Better: use **claimed HTTPS redirects** (iOS Universal Links, Android App Links). The phone only delivers these to an app that proves it owns `vaultpay.example`, through the associated-domains file. Keep PKCE either way.

**Interviewer / CISO follow-up:** *Why does the verifier need to be random and at least 43 characters?*

**Answer:** Because the challenge appears in the browser URL, an attacker may see it. If the verifier were short or easy to predict, they could guess or try values until the hash matches. 32 random bytes (43 base64url characters) give 256 bits of randomness, which cannot be guessed.

Use **one per sign-in** and never reuse it. Otherwise a verifier leaked from one sign-in works for another.

---

### Q20. VaultPay's mobile app used ROPC. How should a native mobile app sign users in?

> **The idea:** An app should never handle the user's password itself. The system browser does the sign-in, and the app gets tokens back.

**Short answer:** Use **authorization code with PKCE in the system browser** (RFC 8252, "OAuth 2.0 for Native Apps"): `ASWebAuthenticationSession` on iOS, Custom Tabs on Android. MSAL handles this for you. Use **claimed HTTPS redirect URIs** (Universal Links, App Links).

Keep tokens in the **Keychain** or storage backed by the **Android Keystore** (the phone's secure store). Use refresh tokens that are rotated or tied to the device. Never use ROPC (RFC 9700: **MUST NOT**).

Never use a WebView (a browser inside the app) for sign-in, because the app can read everything typed into it.

**Full answer:**

**VaultPay's week-2 crisis:** Pooja's apps had their own sign-in screen. It sent the merchant's email and password straight to the token endpoint with `grant_type=password`. It was quick to build and looked nice. It also meant:

- the app **saw every password**, and so would any copied or changed version of it;
- **MFA and passkeys could not work**, so merchants with high payout limits had only a password on mobile;
- Conditional Access and risk-based rules saw only a password request, with none of the browser's signals;
- users learned to type their VaultPay password into app screens, which is exactly what fake apps look like.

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

The target flow is the sequence diagram in Q19. These parts make it safe on a phone:

| Piece | Why |
|---|---|
| **System browser** (`ASWebAuthenticationSession`, Custom Tabs) | The app cannot read the page. Users see the real web address. The identity provider's session cookie gives single sign-on across apps. |
| **PKCE S256** | A code caught by another app is useless |
| **Claimed HTTPS redirect** | Only the app that owns `vaultpay.example` receives the code |
| **Secure token storage** | iOS Keychain with a suitable access level; storage backed by the Android Keystore. MSAL's cache does this. |
| **Refresh token protection** | Rotation with reuse detection, or tying to the device where the platform supports it |
| **No embedded WebViews** | A WebView is part of the app, so the app can add scripts and read passwords |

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

> **Watch out!** Microsoft Entra External ID also offers **native authentication**. This is an API that lets the app draw its own sign-in screens for the supported sign-in methods. It is a supported product, not ROPC. But you lose some things the browser gives you: single sign-on with the web, the visible address bar and some protection against fake pages. Treat it as a deliberate user experience trade-off that needs Sanjay's approval. Check the current docs for the methods and protections it supports.

> 🔗 **Deep dive:** [Chapter 2](#sec-oauth-flows) covers native apps, device code (sign-in on a second device) and the full table of flows.

**What great candidates add:**
- The mobile app's **API** must not trust anything the app says about itself. A rooted phone (one with its protections removed) or a changed app file can call the API with a valid user token. App attestation (App Attest, Play Integrity: the phone vouches for the app) makes this harder but does not replace permission checks on the server.
- Staff apps can use a **broker** (Microsoft Authenticator, Company Portal) for device-tied single sign-on and device compliance checks in Conditional Access. Merchants on External ID do not have that, so risk controls are on the server.
- Fingerprint or face unlock of the app is **local**. It only opens the stored refresh token. It is not a sign-in to VaultPay.

**Red flags:**
- "We use a WebView so the login matches our brand."
- "ROPC is fine because it's our own first-party app."
- Storing tokens in `UserDefaults` or plain `SharedPreferences`.

**Interviewer / CISO follow-up:** *Rajesh says the system-browser sheet "looks unprofessional" and reduces sign-ups. How do you answer without losing the argument?*

**Answer:** Offer options, with costs and data.

- Option 1: keep the browser but **brand** the External ID pages (logo, colours, your own domain where supported), so it looks like VaultPay. Turn on **passkeys**, so sign-in is one tap and faster than typing a password.
- Option 2: External ID **native authentication**, accepting the trade-offs above, with extra controls to make up for them.
- Option 3 (ROPC) is not offered. RFC 9700 says MUST NOT, it blocks MFA for merchants who move money, and it would be a PCI finding.

Then measure. VaultPay's passkey test cut sign-in time and support tickets, and that is the number Rajesh cares about.

**Interviewer / CISO follow-up:** *An attacker extracts the client ID from the APK and builds a fake app. What can they do?*

**Answer:** They can start a real sign-in with VaultPay's client ID. But the redirect goes to a claimed HTTPS link that only the real app receives, so the code never reaches them. If they use a custom scheme instead, Entra rejects it, because only registered redirect addresses are allowed.

What they **can** do is phish: show a fake sign-in page. That is why passkeys (tied to the real domain, so they do not work on a fake page) and user education matter most. They matter more than hiding the client ID, which was never secret.

**Interviewer / CISO follow-up:** *Where should the mobile app keep the refresh token, and what happens if the phone is stolen?*

**Answer:** In the Keychain or Keystore-backed storage, through MSAL's cache. Use a setting that leaves it out of backups and needs the phone to be unlocked. If the phone is stolen while unlocked, the attacker has a live session.

So high-risk actions (a new person to pay, a payout above a limit) need a step-up check with a passkey or fingerprint-protected key. The merchant can cancel sessions from the web console, which cancels refresh tokens. Access tokens expire within the hour.

---

### Q21. Compare the options for storing tokens in a browser app. Where should VaultPay's Angular app keep them?

> **The idea:** Any script on a page can reach what the page can reach. So the safest choice is to keep tokens out of the browser.

**Short answer:** In order of preference:

1. **Do not store OAuth tokens in the browser at all.** Use a BFF with an `HttpOnly`, `Secure`, `SameSite` session cookie.
2. If tokens must be in the browser, keep the **access token in memory** (inside a JavaScript function or a web worker, a background script). Keep it short-lived. Keep the **refresh token out of the browser** (token-mediating backend), or rotate it and keep it short.

Any script on your site can read `localStorage` and `sessionStorage`. So one XSS bug steals every token. Cookies that hold raw JWTs need `HttpOnly` and CSRF defences. RFC 10017 ranks the designs: BFF, then token-mediating backend, then browser-only.

**Full answer:**

| Option | XSS can steal it? | XSS can use it while the page is open? | Survives reload? | CSRF exposure | Verdict |
|---|---|---|---|---|---|
| `localStorage` | **Yes**, easily | Yes | Yes | None | Avoid |
| `sessionStorage` | **Yes** | Yes | Per tab | None | Avoid |
| In-memory variable | Harder (the attacker must hook into the app's code) | Yes | **No** | None | OK for short access tokens only |
| Web worker or service worker holding tokens | Harder still | Yes, through the worker | Service worker: partly | None | A browser-only fallback; complex |
| `HttpOnly` cookie with a JWT | No | Yes | Yes | **Yes**, needs defences | OK, but large cookies and no server cancel |
| **BFF session cookie** (`__Host-`, `HttpOnly`, random ID) | **No token in the browser** | Yes, through the BFF | Yes | Yes, needs defences | **Preferred** |

```mermaid
flowchart TB
  Q1{"Can you run a backend<br/>for the SPA?"} -->|"yes"| Q2{"Can every API call<br/>go through it?"}
  Q1 -->|"no"| BO["Browser-only client<br/>code plus PKCE, tokens in memory<br/>short refresh, rotation"]
  Q2 -->|"yes"| BFF["BFF<br/>cookie session, tokens server side"]
  Q2 -->|"no, direct calls needed"| TM["Token-mediating backend<br/>refresh token server side<br/>access token in memory"]
```

The key point interviewers want: **"XSS can steal it" and "XSS can use it" are different.** A successful XSS can always act as the user while the tab is open. You cannot stop that.
Storage decides one thing. Can the attacker **leave with a credential** that works from their own computer for hours or months?

A stolen refresh token from `localStorage` is a breach that lasts months. A random session cookie that scripts cannot read stops working when the user closes the tab or the session is cancelled.

**VaultPay's week-2 crisis:** the Angular app used a popular OIDC library set to keep tokens in `localStorage`, including a refresh token. In month 5, the stored XSS in merchant notes (Tier 1, Q14) also appeared in a screen merchants see.

With the old setup, the attack script could have read and sent away every visiting merchant's refresh token. By then the app used a BFF, so the script found nothing worth stealing.

> 🔗 **Frontend implementation:** Angular's cookie and interceptor setup is in [Angular: HTTP, interceptors and security](#ng-http/h-the-production-code). The React BFF and storage trade-offs are in [React security](#react-security/h-trade-offs-and-anti-patterns).

**What great candidates add:**
- **Entra treats SPA refresh tokens differently.** Tokens issued to a "Single-page application" redirect address last a fixed **24 hours** (check the current docs). This limits damage but also forces a full sign-in every day.
- **Sender-constrained tokens** (DPoP, RFC 9449) make a stolen token useless on another computer, if the private key cannot be exported (WebCrypto with `extractable: false`). Support differs between providers. Check what Entra supports before you design around it.
- Browsers blocking third-party cookies ended the old "silent renew in a hidden frame" trick. That is why page reload behaviour (Q22's follow-up) matters so much.

**Red flags:**
- "`localStorage` is fine because we have a CSP." (CSP lowers XSS risk. It does not remove it.)
- "Encrypt the token in `localStorage`." (The key to decrypt it is in the same JavaScript.)
- Not distinguishing "steal" from "use".

**Interviewer / CISO follow-up:** *Meera asks why you don't just put the access token in an `HttpOnly` cookie and let the API read it. What are the trade-offs?*

**Answer:** It stops scripts stealing the token, which is good. But there are costs:

- now the **API** signs in by cookie, so it needs CSRF defences;
- the cookie goes with every request to that domain and can be big (Entra tokens with many claims are several kilobytes);
- the API must be on the same site as the app for `SameSite` to work;
- you still cannot end the session from the server; you must wait for expiry.

A BFF gets all the benefits with a tiny random cookie and server-side cancelling, and keeps APIs on clean bearer tokens. That is why RFC 10017 ranks it first.

**Interviewer / CISO follow-up:** *Is a service worker that holds tokens and attaches them to fetches a good compromise?*

**Answer:** It is the strongest of the **browser-only** choices. The main page's scripts never see the token, so a simple XSS cannot read it. But:

- XSS can still make requests that the worker adds the token to, so it does not stop "use";
- service workers are hard to get right (registration, updates, scope, several tabs);
- in some setups, an attacker who can run scripts may be able to register or change the worker.

If you can run a backend, the BFF is simpler and stronger. VaultPay thought about it for a static marketing calculator, then decided it needed no tokens at all.

---

### Q22. Explain the BFF token handler pattern. How does it work, and what does it cost?

> **The idea:** A small server holds the tokens for your web app. The browser keeps only a cookie, which scripts can't read.

**Short answer:** A **Backend for Frontend** is a small server component on the **same site** as the app. It acts as a **confidential OAuth client**.

- It runs the authorization code flow (with PKCE).
- It keeps access and refresh tokens **on the server** (in an encrypted cache, one entry per session).
- It gives the browser only a **random, `HttpOnly`, `Secure`, `SameSite` session cookie**.
- The app calls the BFF (`/bff/api/...`). The BFF adds the right access token, refreshes it when needed and passes the call on.

The browser never sees a token. The costs: a component with state to run and scale, one more network step, and CSRF defences, because the browser now signs in with a cookie.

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

**What is kept where:**

| Thing | Where | Why |
|---|---|---|
| Access token | BFF cache | APIs keep using clean bearer tokens |
| Refresh token | BFF cache, encrypted | Browser scripts can never reach it |
| Session cookie | Browser, `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Strict` or `Lax` | A random value; useless without the session on the server |
| Client credential | BFF, as a certificate in Key Vault or a federated credential | Makes the BFF a confidential client |
| CSRF defence | BFF: `SameSite`, plus a required custom header and an `Origin` check | Browsers send cookies automatically |

**VaultPay's version** (Chapter 2): ASP.NET Core with `Microsoft.Identity.Web` for sign-in and getting tokens. A shared token cache in Azure Managed Redis, and YARP (a .NET reverse proxy) to forward `/bff/api/*` routes. It adds the access token for each route.

The same BFF serves the Angular app's files. So it really is one origin, and no CORS is needed.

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

> **Attacker's view:** against a BFF, XSS can still **ride** the session while the tab is open. The script calls `/bff/api/...`, the browser adds the cookie, and the BFF does it. What the attacker cannot do is leave with a refresh token and use it from their own laptop next week. The BFF shrinks the breach from "months, anywhere" to "while the victim's tab is open".

> 🔗 **Deep dive:** the design and ownership questions are in [Design Patterns: Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends) and [Services: Backend for Frontend](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest). The React version is in [React security](#react-security/h-the-production-code).

**What great candidates add:**
- **RFC 10017** (BCP 212, August 2026) is the current guidance for browser apps. It ranks BFF first, then token-mediating backend, then browser-only.
- The BFF must be **thin**: sign-in, token handling and forwarding. Business logic in it becomes a second API that nobody reviews.
- Scale: the only state in the BFF is the token cache, so any instance can handle any request. The cache needs encryption, removal of old entries and a plan for Redis outages (users sign in again; never let requests through).
- **Sign-out** must clear the server session and token cache, not only the cookie, and call the identity provider's sign-out address.

**Red flags:**
- "The BFF prevents XSS."
- A BFF on a different site from the app, so `SameSite` cookies do not travel, and someone "fixes" it with `SameSite=None`.
- Forwarding any URL the app asks for (an open proxy, and an SSRF risk). Routes must be a fixed list of allowed ones.

**Interviewer / CISO follow-up:** *Your SPA uses Authorization Code Flow with PKCE and stores the access token in memory. But users complain they get logged out every time they refresh the browser tab. How do you solve this without exposing refresh tokens to XSS attacks?*

**Answer:** First, say **why** it happens. A reload wipes memory, so the access token is gone. The app then needs a new one without asking the user.

The old trick was a **hidden iframe** (a page inside a page) calling `/authorize` with `prompt=none` (no screen). It relied on the identity provider's session cookie. Modern browsers block or separate **third-party cookies** in iframes.

So the identity provider cannot see its session inside the frame. The silent request fails with `login_required`, and the user is sent to the sign-in page. Saving the refresh token in `localStorage` would "fix" it by giving every future XSS a long-lived credential. We must not do that.

The fixes, best first (this is the RFC 10017 order):

**1. Move to a BFF (VaultPay's choice).** The BFF is the confidential client and keeps the refresh token in an encrypted cache on the server. The browser holds only an `HttpOnly`, `Secure`, `SameSite=Strict`, `__Host-` session cookie. After a reload, JavaScript has nothing to "restore". The app starts and asks the BFF who the user is.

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

The session survives reloads, new tabs and browser restarts (if you choose a saved cookie). It has limits that Sanjay approves: a sliding expiry (renewed by activity) and a fixed maximum life. VaultPay uses 8 hours sliding and 24 hours maximum, with a new sign-in for payouts.

XSS can still ride the session while the tab is open, so CSP, output encoding and step-up for high-value actions stay. But there is no refresh token to steal.

**2. If the app must call APIs directly (a token-mediating backend).** Keep a small backend that holds the refresh token on the server, behind the same `HttpOnly` cookie. It offers `POST /token-mediator/access-token`.

After a reload, the app calls it (with the cookie and a CSRF header) and gets a new **short-lived access token** into memory. XSS can reach access tokens during their short life, but never refresh tokens.

**3. If there is really no backend (browser only, last choice).** Restore the session with a **full-page redirect** to `/authorize?prompt=none` (in words: the `prompt` parameter set to `none`). A full-page visit counts as first-party, so the identity provider sees its own session cookie and returns a code silently.

The cost is a short flash of the page. MSAL.js handles this pattern. If you must keep a refresh token in the browser, keep it in memory or a worker, make it short-lived and rotating with reuse detection.

Then accept the remaining risk in writing. Never use `localStorage`.

I would end with: "The real cause is not the reload. A public client in a browser has no safe place to keep a long-lived credential. The BFF moves that credential to a place XSS cannot reach."

**Interviewer / CISO follow-up:** *The BFF is now a stateful bottleneck. How do you scale it, and what happens in a regional failover?*

**Answer:** The BFF instances keep no state of their own. State is in the shared token cache, so you add more instances behind Front Door. For a regional failover, either copy the cache between regions (Azure Managed Redis active geo-replication, where available; check the current docs) or accept that users sign in again.

With single sign-on at External ID and passkeys, that is usually one click. Sanjay chose "sign in again on regional failover" as cheaper and safer than copying refresh tokens between regions.

**Interviewer / CISO follow-up:** *How does logout work end to end with a BFF?*

**Answer:** The app POSTs to `/bff/logout` (POST, with the CSRF header, so a harmful page cannot sign users out). Then the BFF:

1. deletes the session and the cached tokens;
2. cancels the refresh token where the provider supports it;
3. clears the cookie;
4. sends the browser to External ID's sign-out address with an `id_token_hint` and an allowed `post_logout_redirect_uri`, so the single sign-on session ends too.

"Sign out everywhere" is a separate admin action. It cancels all of the user's sessions at the identity provider and in the BFF cache.

---

### Q23. What is refresh token rotation, and how does reuse detection catch a stolen token?

> **The idea:** Each refresh token works once. If an old one comes back, two parties hold the chain, so the whole chain is cancelled.

**Short answer:** With **rotation**, every time a client uses a refresh token, the server gives a **new** one and **cancels the old one**. With **reuse detection**, if an old, used token is shown again, the server assumes theft, because two parties hold the same token chain (family).

It **cancels the whole family**, which signs out both the attacker and the real user, and logs it. RFC 9700 requires refresh tokens for **public clients** to be **sender-constrained** (tied to the client: DPoP or mTLS) or **rotated**.

Confidential clients like a BFF prove their identity when they use the token, which is already a strong tie.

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

The order matters: whoever uses it **second** sets off the alarm. If the attacker goes first, the real app's next refresh sets it off. Either way, the stolen token now works only "until the next real refresh", not for months.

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

**Engineering details that catch teams out:**

| Issue | Fix |
|---|---|
| **Network retries**: the app sends a refresh, the reply is lost, it retries with the old token and is signed out | A short grace period for the token just before, or the same reply for the same token within a few seconds |
| **Several tabs or threads** refreshing at once | Allow only one refresh at a time in the client (a lock or one refresher) |
| **Maximum life**: rotation alone allows a session that never ends | Limit the total age of the family; force a new sign-in |
| **Sender constraint** | DPoP (RFC 9449) ties tokens to a key the client holds. A stolen token without the private key is useless. |

**At VaultPay:** the web app uses a **BFF**. So its refresh tokens never leave the server, and are used with a client assertion (signed proof). The **mobile apps** are public clients. They rely on:

- how the identity provider handles refresh tokens. Entra issues a new refresh token each time one is used. Check the current docs for what happens when an older one is reused. Do not assume strict reuse detection;
- secure storage on the device;
- cancelling sessions on the server, from the merchant console.

Where you control the authorization server (for example, a partner API with its own issuer), build family-based reuse detection yourself.

> **Aha!** Rotation turns a silent, long theft into a **noisy** event. When a real user is forced to sign in again after reuse detection, that is also your warning sign. Log it, and alert when many users have it at once.

**What great candidates add:**
- Rotation protects the **refresh** token. Access tokens are still bearer tokens until they expire, so keep them short.
- **DPoP** is the stronger answer for public clients when the platform supports keys that cannot be exported. Examples: Secure Enclave on iOS, StrongBox or hardware-backed Keystore on Android, non-exportable WebCrypto keys in browsers.
- Entra has its own device-tying features for staff (such as Token Protection in Conditional Access). What they cover and which platforms change, so check the current docs.

**Red flags:**
- "Rotation means stolen refresh tokens don't matter."
- No handling for two refreshes at the same time, so users are signed out at random and someone turns rotation off.
- Refresh tokens with no absolute lifetime.

**Interviewer / CISO follow-up:** *Reuse alerts jump for Android users after a release. Attack or bug?*

**Answer:** Probably a bug, until you prove otherwise. A jump tied to one platform and one release suggests the new version refreshes twice at once (two tasks when the app opens again). Or it retries after a timeout.

Check: do the reused tokens come from the **same device and IP** as the real use a few seconds earlier? That is a timing clash. Tokens used from a **different** network or country are theft.

Fix the client's refresh lock, add a few seconds of grace, and keep the alert, because real theft looks the same at first.

**Interviewer / CISO follow-up:** *Why doesn't the BFF need rotation as much as the mobile app does?*

**Answer:** Because the BFF is a **confidential client**. To use its refresh token you also need its client credential (a certificate in Key Vault or a federated credential). The tokens sit in a server cache that browser scripts cannot reach.

A stolen BFF refresh token alone cannot be used. The mobile app is public, so anyone holding its refresh token can use it. That is why RFC 9700 requires rotation or sender-constraint for public clients.

---

## Service-to-service identity and Microsoft Entra

### Q24. What is the On-Behalf-Of flow, and why is passing the user's token straight through to downstream services wrong?

> **The idea:** A token is meant for one API. Each next step should get its own token, with only the rights it needs.

**Short answer:** **On-Behalf-Of (OBO)** works like this. A middle API receives a user's access token. It swaps it at Entra for a **new** token for the **next** API (downstream). The new token is still for the same user, names the next API as its audience. It has only the scopes the middle API is allowed.

Passing the original token through means the next API must accept a token whose `aud` is **someone else**. Then every API in the chain accepts every other API's tokens. That breaks separation between APIs, lets one hacked service reuse users' tokens anywhere, and loses the record of which service acted.

OBO keeps the user's identity **and** the correct audience at every step.

**Full answer:**

**VaultPay's week-2 crisis:** the payouts API received a token with `aud: api://vaultpay-payouts` and passed **the same token** to the ledger API and the notifications API. To make that work, Amit had set the ledger API to accept a list of audiences: its own, payouts', invoices' and three others.

So in effect, **any token for any VaultPay API worked on the ledger**. That included tokens given to an outside integration that only had consent for `invoices.read`.

```mermaid
sequenceDiagram
  participant BFF as Web BFF
  participant P as Payouts API
  participant E as Microsoft Entra ID
  participant L as Ledger API
  BFF->>P: POST /payouts with Bearer token, aud payouts, scp payouts.request, user Meera
  P->>P: Validate token for its own audience
  P->>E: POST /token with grant_type jwt-bearer, assertion is the incoming token, requested_token_use on_behalf_of, scope api://vaultpay-ledger/ledger.write, client assertion
  E->>E: Check the incoming token, the payouts app's permission on ledger, Conditional Access for Meera
  E-->>P: New access token, aud ledger, scp ledger.write, same user oid
  P->>L: POST /ledger/entries with the new token
  L->>L: Validate aud equals ledger, scp ledger.write, user oid, appid is payouts
  L-->>P: 201 Created
```

The full OBO request (the `grant_type` value is the JWT bearer name from RFC 7523):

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

With `Microsoft.Identity.Web`, the middle API does not write any of this itself:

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
| **OBO** | The user **and** the calling app (`azp`/`appid`) | Kept | User and service | Default for chains a user started |
| **Token exchange** (RFC 8693) | You choose the subject and actor | Kept | Rich (actor claims) | General standard. Entra's version is OBO. |

> 🔗 **Deep dive:** [Chapter 2](#sec-oauth-flows) covers OBO and when to use it. [Services: tokens in every service](#services-gateways/h-tokens-in-every-service) shows the microservices view.

**What great candidates add:**
- OBO only works with a **delegated user token** whose audience is the middle API. You cannot do OBO with an app-only token.
- **Conditional Access is checked again** at each OBO swap. The ledger may require MFA that the user's session does not have. Then Entra returns an `interaction_required` error with a **claims challenge** (a note saying what is missing). The middle API must **pass it back** to the client so the user can complete the extra check. Hiding it causes strange 500 errors.
- Cache OBO tokens per user (Microsoft.Identity.Web does this). Otherwise every request needs a trip to Entra.
- Long chains (A to B to C to D) are a warning sign: each step widens who trusts whom. Think about events or a broader API.

**Red flags:**
- "We forward the `Authorization` header to downstream services."
- Configuring APIs with multiple valid audiences "for convenience".
- Using client credentials for user-initiated actions, so the ledger can't tell who asked.

**Interviewer / CISO follow-up:** *The ledger API needs to know that Meera asked and that the request came through payouts. Where does it get each fact?*

**Answer:** From the claims in the OBO token. `oid` and `tid` identify Meera. `azp` (v2) or `appid` (v1) identifies the **client that asked for the token**, which is the payouts API.

The ledger checks both: "the user must be a merchant admin for this merchant, **and** only the payouts app may create debit entries". Anjali added a list of allowed client app IDs for each ledger action.

That turned hidden trust into trust you can see and audit.

**Interviewer / CISO follow-up:** *An OBO call fails with `AADSTS50076`-style "MFA required" errors for some users. What is happening, and how should the system respond?*

**Answer:** A Conditional Access rule on the **ledger** requires MFA (or an authentication context such as "payouts") that the user's first sign-in did not meet. Entra will not create the next token and returns a claims challenge.

The payouts API must pass it back to the BFF as a `401` with a `WWW-Authenticate` header containing that challenge (`insufficient_claims` and the claims value). The BFF then runs the authorization request again with the `claims` parameter, the user completes MFA, and it retries.

Microsoft.Identity.Web has helpers for this. The error codes are specific to Entra, so check the current docs.

**Interviewer / CISO follow-up:** *When is client credentials, not OBO, the right choice from payouts to ledger?*

**Answer:** When **no user** is behind the action. Examples are the nightly settlement batch (paying out what is owed) and a planned retry of failed payouts. Another is a handler that processes a queue message long after the user left.

Then the service acts as itself with an app role such as `Ledger.Settle`, given only to that service, and the ledger logs the service identity. The rule: if a person's click caused it, carry the person (OBO).

If a timer or a queue caused it, use the service's own identity. Carry the original user ID as **data** in the message for audit, never as permission.

---

### Q25. Microsoft Entra ID vs Entra External ID: what's the difference, and how should VaultPay split staff, merchants and partners?

> **The idea:** Staff and customers need different sign-up, rules and control. So keep them in separate tenants.

**Short answer:**

- **Entra ID (workforce tenant)** is for **your own employees** and their apps. Invited partners use B2B collaboration (guest accounts).
- **Entra External ID in an external tenant** is Microsoft's **CIAM** (customer identity) product. It is for **customers**: self-service sign-up, social sign-in providers, branded pages and very large numbers of users.
  It replaces **Azure AD B2C**, which stopped being sold on **1 May 2025**. B2C is supported until **at least May 2030**, with no new features.

VaultPay should keep staff in the workforce tenant, put merchants and their users in an **external tenant**. It should add partner engineers as B2B guests in the workforce tenant.

**Full answer:**

**VaultPay's month-1 crisis:** merchants and staff were in **one tenant**. Merchant users were created as members of the staff (workforce) tenant. That meant:

- by default, merchant users could read parts of the **staff directory** (members can list users and groups unless you lock that down);
- Conditional Access rules written for staff (company devices, known locations) clashed with merchants signing in from anywhere;
- licences: each merchant user counted as a paid staff licence;
- one wrong group assignment could give a merchant access to an internal app.

```mermaid
flowchart TB
  subgraph WF ["Workforce tenant, Microsoft Entra ID"]
    ST["VaultPay staff<br/>Meera, Anjali, Vivek"]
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
| **Sign-up** | Created by an admin or invited | Self-service, user flows |
| **Identity providers** | Entra accounts, federation, B2B | Email + password or one-time code, Google, Facebook, Apple, OIDC providers (check current list) |
| **Branding** | Limited | Full branding, custom domains (check current support) |
| **Directory visibility** | Members can see others by default | Consumers cannot see each other |
| **Extensions** | Conditional Access, PIM, governance | User flows, custom authentication extensions, native authentication |
| **Billing** | Per-user licences | Monthly active users (check current pricing) |

**Notes on moving:** VaultPay never used B2C, but many companies do. B2C still works (supported until at least May 2030), but new customers cannot buy it and it gets no new features. Moving to External ID means:

- building the user flows again;
- moving users (password hashes cannot be exported, so move each user at their first sign-in, or ask everyone to reset);
- changing every app's authority address from `*.b2clogin.com` to the External ID one (`*.ciamlogin.com`; check the current docs).

**B2B in the staff tenant, or a separate external tenant?** Some partners need **internal** tools. They are **B2B guests** in the staff tenant. Access reviews and cross-tenant access settings control them. Examples are an outsourced support team that uses the admin tool, or Rekha's outside auditors reading evidence.

**Customers** go to the external tenant. Mixing them is how VaultPay got into this.

> 🔗 **Deep dive:** [Chapter 3 · Entra ID, Entra External ID and authorisation models](#sec-entra-authz). The general pattern is [Design Patterns: Federated Identity](#dp-ops-security/h-pattern-federated-identity).

**What great candidates add:**
- An API that serves **both** staff and merchants must check **two issuers** and treat them differently. A staff token with `Staff.Support` must never be mistaken for a merchant token. VaultPay uses separate authentication schemes and policies for each issuer.
- External ID **enterprise federation** lets large merchants sign in with their own company identity system, without becoming guests in VaultPay's staff tenant.
- **Entra Verified ID** can help check merchants when they join. But Microsoft pages disagree on whether some add-ons are preview or generally available, so check before you commit.

**Red flags:**
- "Put customers in the workforce tenant as members; it's simpler."
- "We'll start a new customer identity build on B2C." (Not sold to new customers since May 2025.)
- Assuming B2C is being switched off in 2025.

**Interviewer / CISO follow-up:** *Can a staff member who is also a merchant (Anjali runs a side business on VaultPay) use one account for both?*

**Answer:** No, and that is good. Her staff identity is in the staff tenant with staff roles. Her merchant identity is in the external tenant with merchant roles.

With separate identities, a hacked merchant account can never gain staff rights, and staff access reviews stay clean. Separation of duties also matters: a staff member should not change limits on her own merchant account.

So the admin tool stops staff acting on merchants linked to their own email domain or personal details.

**Interviewer / CISO follow-up:** *What changes for API token validation when you add the external tenant?*

**Answer:** The APIs now accept tokens from **two issuers** with different signing keys and claims. In ASP.NET Core, register two JWT bearer schemes (one per authority) and write policies that name the scheme:

- merchant endpoints accept only the external tenant scheme;
- admin endpoints accept only the staff scheme;
- a few shared endpoints accept both, with different permission rules for each.

The worst result would be one scheme that accepts "any of these issuers" and compares roles by name. Then a role called `Staff.Support` created on the merchant side could be treated as real staff.

---

### Q26. Your multi-tenant app accepts tokens from any Entra tenant. What must you validate, and what goes wrong if you don't check `tid`?

> **The idea:** A valid signature shows that Entra issued the token, not that the sender is your customer. You must check the tenant too.

**Short answer:** A **multi-tenant** app registration ("accounts in any organisational directory") accepts sign-ins from **every Entra tenant in the world** by default. The token's signature is valid, its issuer is a real Microsoft issuer for the user's tenant, and its audience is your app.

So you must also check the **tenant**. Compare the `tid` claim (and the issuer, which contains it) with a **list of customer tenants that have joined**. Map `tid` to your own customer ID before any data access.

Without this, anyone who creates a free Entra tenant can sign in to your app. If your permission checks trust roles or emails from the token, they may reach other customers' data.

**Full answer:**

*"The token is signed by Microsoft. Do we trust it?"* asks the interviewer.

*"I trust that it's real,"* says the candidate. *"I don't know yet if it's from one of our customers."*

**VaultPay's month-1 crisis:** finance teams at large merchants sign in to the merchant console with their **own company Entra accounts**, through a multi-tenant app registration. The console checked the signature, issuer format and audience. Then it found the merchant by the **email domain** in the `email` claim.

Vivek found the gap in a review. A tester created a new Entra tenant and added a user with an email domain that matched a real merchant. (It was not verified, in the tester's own tenant.) The tester signed in and landed in that merchant's console.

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

1. **Check the tenant.** Keep a table of customer tenants that have joined (`tid` → VaultPay merchant ID). It is filled when a merchant admin finishes joining (admin consent, then VaultPay records the `tid`). Reject any token whose `tid` is not in it.
2. **Identify users by `tid` + `oid`**, never by `email`, `upn` or `preferred_username`. Those can change and, in some setups, are not verified. (This kind of bug is sometimes called "nOAuth".)
3. **Check the issuer properly.** For multi-tenant apps, each tenant has a different issuer (`https://login.microsoftonline.com/<tid>/v2.0`). `Microsoft.Identity.Web` checks that the issuer **matches the token's own `tid`** (so it is a real Microsoft issuer). But it **does not** know which tenants are your customers. That part is yours.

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

> **Attacker's view:** creating an Entra tenant is free and takes minutes. Anyone with their own tenant, their own users and control of every claim those users have can try every multi-tenant app on the internet. Treat claims from unknown tenants as if the attacker wrote them.

**What great candidates add:**
- **Admin consent** by the customer's admin is the natural joining step. It creates VaultPay's service principal in their tenant, and VaultPay records the `tid` then.
- Some apps should accept only **certain** tenants. Then make the app **single-tenant** per customer or use the allowed list. "Multi-tenant" in Entra means "can sign in from other tenants", not "should".
- Multi-tenant apps should require **assignment** in the customer tenant (the customer's admin chooses which users may use VaultPay). This is a setting on the customer side, worth putting in the joining guide.

**Red flags:**
- "The token is signed by Microsoft, so it's trusted."
- Mapping users by email.
- Using the `common` authority's issuer placeholder without tenant validation.

**Interviewer / CISO follow-up:** *A merchant's tenant is hacked, and the attacker adds themselves as a user. What is VaultPay's risk, and what can you do?*

**Answer:** Inside that merchant's VaultPay account, the attacker is now a real user of a real tenant, so the `tid` check passes. VaultPay's own controls limit the damage:

- require **user assignment** in the customer tenant, so a new user is not allowed automatically;
- roles kept by VaultPay that a merchant admin must give (a new user gets `Merchant.Viewer`, not admin);
- step-up checks and two approvals for payouts and bank detail changes;
- alerts on unusual events (new user, new country, new person to pay within 24 hours).

You can also switch off a tenant's mapping at once, which blocks every token from it.

**Interviewer / CISO follow-up:** *Why check `tid` in the API if the BFF already checked it at sign-in?*

**Answer:** For an extra layer of safety, and because services are released separately. The APIs accept tokens from more than one client (BFF, mobile, partner integrations), and any of them could be set up wrongly.

Each API that holds merchant data maps `tid` to a merchant and limits every query by it. It costs one cached lookup. It means two bugs are needed instead of one.

---

### Q27. App roles vs security groups in tokens: which should an API use for authorisation?

> **The idea:** App roles are meaningful inside your app. Group IDs describe the whole company directory and are harder to manage.

**Short answer:** Prefer **app roles**. The **application** defines them. They appear in the `roles` claim only for that app, have clear names (`Merchant.Admin`) and can be given to users, groups or apps.

**Group claims** put group **object IDs** (long random IDs) in the token. There is one for every group the user is in. That covers the whole directory and is hard to read.
It also hits the **overage limit**. Above **200 groups** in a JWT, Entra leaves the groups out and adds an overage marker. Then the app must ask Microsoft Graph.

Give groups **the** app roles to get both benefits: groups for management, roles in the token.

**Full answer:**

```mermaid
flowchart LR
  G1["Group<br/>sg-finance-approvers"] -->|"assigned to app role"| R1["App role<br/>Payouts.Approver"]
  G2["Group<br/>sg-support-tier2"] -->|"assigned to app role"| R2["App role<br/>Staff.Support"]
  U["User Meera<br/>member of 240 groups"] --> G1
  R1 --> TK["Token for payouts API<br/>roles Payouts.Approver"]
  R2 --> TK2["Token for admin API<br/>roles Staff.Support"]
```

| | App roles | Group claims |
|---|---|---|
| **Defined by** | The app registration | The directory |
| **Claim** | `roles` (names you choose) | `groups` (object IDs) |
| **Limited to the app?** | Yes | No: every group, or a filtered set |
| **Token size** | Only roles for this app | Grows with group count, overage above 200 (JWT) |
| **Works for background services?** | Yes (application permissions) | No |
| **Readable in code** | `[Authorize(Roles = "Payouts.Approver")]` | `if (groups.Contains("6b2d..."))` |
| **Governance** | Give groups the roles, review access to the groups | Review access to the groups |

**VaultPay's month-1 crisis** had both problems. The admin API checked group object IDs written into `appsettings.json`. Two things broke.

A new test (staging) tenant had different group IDs, so nobody could sign in to staging. And a senior engineer in 240 groups got a token **with no** `groups` claim (overage). The code read that as "no groups", so she was locked out of production during an incident.

The fix:

1. Define app roles on each API's registration (`Staff.Support`, `Staff.Admin`, `Payouts.Approver`).
2. Give those roles to **groups** in the enterprise application (this needs Entra ID P1 or above; check the current licensing).
3. Turn group claims **off** for apps that do not need them.
4. The code checks role names only.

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

> **Watch out!** Groups inside groups do not count for app role assignment. A user in a group **inside** the assigned group may not get the role (check the current docs). Assign the group the users are directly in, or remove the nesting.

**What great candidates add:**
- For merchants in the external tenant, VaultPay's **own** database holds merchant roles (who is admin of which merchant). That is because one merchant user can belong to several merchants. Entra app roles stay broad (`Merchant.User`). The role for a specific merchant is data (Q1, Q11, Chapter 3).
- Role changes only appear in **new** tokens. A removed role stays until the access token expires. For urgent removals, cancel sessions.
- **PIM for groups** (Privileged Identity Management) gives short-term membership of powerful groups. So `Staff.Admin` is held for an hour when needed, not all the time.

**Red flags:**
- Hard-coded group GUIDs in code.
- Ignoring overage ("it works for me").
- Per-merchant app roles or groups.

**Interviewer / CISO follow-up:** *Sanjay wants to know who could approve payouts on any day last quarter. How do you answer with app roles and PIM?*

**Answer:** The approver role is given to `sg-finance-approvers`, which is **PIM-eligible** (people can turn it on when needed), not always active. Entra audit logs record every PIM activation (who, when, how long, reason, approver) and every app role change.

Export those to Log Analytics (and Microsoft Sentinel) and keep them for the audit period. Then a query "members active in `sg-finance-approvers` on date X" answers the question. Quarterly **access reviews** on the group show that the eligible list was checked.

That is exactly the evidence Rekha's SOC 2 auditor samples.

**Interviewer / CISO follow-up:** *An app does need group membership, for example a document library that matches department groups. How do you avoid overage?*

**Answer:** Set the group claim to include only **groups assigned to the application** (a filter option in the token settings). Then the token carries the few that matter. If the number can still go over the limit, handle the overage marker.

When `groups` is missing and the marker is there, call Microsoft Graph (`/me/transitiveMemberOf` or `checkMemberGroups`) with the user's delegated token. Then cache the result for a short time. Never treat "no groups claim" as "no groups".

---

### Q28. What is Conditional Access, and what does Continuous Access Evaluation add?

> **The idea:** One checks rules when a token is issued. The other lets some services react to changes before that token expires.

**Short answer:** **Conditional Access (CA)** is Entra's rules engine at **sign-in and token issue**. It says: "**if** this user, app, location, device state and risk, **then** block, or allow with conditions". Conditions can be MFA, a company-approved device, a sign-in strength or session limits.

It runs when tokens are issued. So a one-hour access token carries the old decision for up to an hour.

**Continuous Access Evaluation (CAE)** closes that gap for APIs that support it. Entra sends them **important events** (user disabled or deleted, password change or reset, MFA turned on, refresh tokens cancelled, high user risk). These APIs also check **IP location** changes.

They reject tokens during their life with a **claims challenge**. In return, CAE sessions get **longer-lived tokens, up to 28 hours**.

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

**VaultPay's rules** (Chapter 3; check the licensing: CA needs Entra ID P1, and risk-based rules need P2):

| Policy | Users | Target | Conditions | Controls |
|---|---|---|---|---|
| Basic MFA | All staff | All apps | Any | Sign-in strength that resists phishing |
| Admin portals | Staff admins | Azure management, admin tool | Any | Phishing-resistant MFA + company-approved device |
| Payouts step-up | Payout approvers | Authentication context "payouts" | Any | Phishing-resistant MFA, check every time |
| Block old sign-in methods | Everyone | All apps | Old clients | Block |
| Risky sign-ins | All staff | All apps | Sign-in risk medium or high | MFA, or block for high |
| Break-glass | Two emergency accounts | Left out of all rules above | Watched | Alert on any sign-in |

**CAE in real use:** the gap that CA alone leaves:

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

**The CAE facts interviewers ask about** (from the Microsoft Learn page; check the current docs, because they change):

| Fact | Detail |
|---|---|
| **Important events** | User disabled or deleted, password changed or reset, MFA turned on, refresh tokens cancelled, high user risk |
| **APIs that support it** | Exchange Online, SharePoint Online and Teams; Microsoft Graph for CA rule updates |
| **Token lifetime** | Up to **28 hours** for CAE sessions |
| **Delay** | Important events up to **15 minutes**; IP location checks are **instant** |
| **Locations** | Only **IP-based** named locations. Above **5,000 IP ranges**, CAE goes back to 1-hour tokens. |
| **Strict Location Enforcement** | Still **public preview** |
| **Guests** | Not supported |

**The key limit for VaultPay's own APIs:** CAE's fast cancelling is done by **APIs that build it in**. VaultPay's invoices and payouts APIs do not receive those events from Entra. So the honest answer to Sanjay's question "how fast is someone who left locked out of our APIs?" is:

- refresh is blocked at once;
- existing access tokens work until `exp` (about an hour);
- for payouts, VaultPay adds its own check (a "cancelled after" time fed from Entra audit events). It also adds step-up with **authentication context**. That uses the same claims challenge method as CAE.

> **Aha!** CAE changes the usual trade-off. Normally, you use short tokens to cancel access faster. With CAE, cancelling comes from **events**. So tokens can be **longer** (28 hours) and survive outages better, while cancelling gets **faster**.

> 🔗 **Deep dive:** [Chapter 3](#sec-entra-authz) for the rule design and [Chapter 5](#sec-zero-trust) for how CA fits Zero Trust (never trust by default). Managing rules as code is in [Enterprise Architecture: governance as code](#ea-governance).

**What great candidates add:**
- Always keep **two break-glass (emergency) accounts** outside CA, with phishing-resistant sign-in keys stored offline and alerts on every use.
- Release rules in **report-only** mode first and read the sign-in logs before you enforce them.
- Clients must say they can handle claims challenges (the `cp1` client capability in MSAL) to get CAE tokens.
- **Entra Permissions Management** (CIEM, cloud rights management) was **retired on 1 November 2025**. Its features moved towards Defender for Cloud. Do not suggest it in a new design.

**Red flags:**
- "Conditional Access is checked on every API call."
- "CAE makes all tokens instantly revocable everywhere."
- No break-glass accounts, or break-glass accounts nobody monitors.

**Interviewer / CISO follow-up:** *How would you use Entra, not custom code, to enforce one rule? The rule is "approving a payout above £10,000 needs MFA in the last 10 minutes".*

**Answer:**

1. Define a **Conditional Access authentication context** (say `c1`, labelled "High-value payout").
2. Add a CA rule for that context. It requires a phishing-resistant sign-in strength with sign-in frequency set to "every time". So Entra asks for a new sign-in check whenever a token for that context is requested. Frequency cannot be set in minutes, so "every time" is the closest built-in choice. The API can also reject approvals more than 10 minutes after the step-up token was issued.
3. In the payouts API, when the amount is over £10,000, check the token's `acrs` claim for `c1`. If it is missing, return `401` with a `WWW-Authenticate` claims challenge naming `c1`.
4. The BFF catches it and sends the user through `/authorize` with the `claims` parameter. Entra applies the rule, and the repeated call carries `acrs: c1`.

Entra owns **how** the user proves it. The API owns **when** it is needed.

**Interviewer / CISO follow-up:** *Vivek blocks all staff by mistake with a new CA rule at 6 p.m. on a Friday. What saves you?*

**Answer:** Three things that should already exist. The **break-glass accounts**, left out of all rules, let an admin sign in and turn the rule off. **Report-only** mode should have shown the effect before the rule was enforced.

So the real fix is the process: CA changes go through a pull request, a pipeline deploys them from a reviewed definition, and they run in report-only first. And CA changes are in the **audit log**, so the incident review shows exactly what changed.

VaultPay now keeps CA rules as code, with a required 48 hours of report-only for anything that targets "all users".

---

## Zero-secret workloads

### Q29. System-assigned vs user-assigned managed identity: what's the difference, and which would you choose?

> **The idea:** The choice is about lifetime and sharing. One kind lives and dies with a resource, and the other is managed on its own.

**Short answer:** A **system-assigned** managed identity is **created with one Azure resource and tied to it**. Delete the resource and the identity (and its role assignments) disappear. One resource, one identity.

A **user-assigned** managed identity is a **separate Azure resource**. You create it first and **attach it to one or many** resources. It survives redeployments, can get roles **before** the compute exists, and is the type that supports **federated identity credentials**.

Choose **user-assigned** for most production workloads deployed with IaC (stable identity, permissions set in advance, works well with blue-green releases). Choose **system-assigned** for simple, single-resource cases where the identity should live exactly as long as the resource.

**Full answer:**

Both give code on Azure an identity in Entra **with no password or key to manage**. The platform holds the key and gives your code short-lived tokens through a local address.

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
| **Lifetime** | Same as the resource | Separate resource |
| **Sharing** | One resource only | Many resources |
| **Setting roles in advance** | Only after the resource exists | Before: give roles, then deploy compute |
| **Recreating the resource** | New identity, new object ID; role assignments and SQL users must be created again | Same identity |
| **Federated identity credentials** | No | **Yes** (AKS workload identity, GitHub, cross-tenant) |
| **Damage if misused** | Smallest (one resource) | Grows with every resource that shares it |
| **Clean-up** | Automatic | Manual; unused identities with roles are an audit finding |

**VaultPay's month-2 decision** (Chapter 4): one **user-assigned identity per service per environment** (`id-payouts-prod`, `id-invoices-prod`). The platform's Bicep (Azure's infrastructure code) creates it with its role assignments, then attaches it to the service's Container App. Why one per service: with a shared identity, the invoices API could read the payouts vault.

Why user-assigned: Azure SQL database users are created for one **specific** identity. Recreating a Container App with a system-assigned identity silently broke the database sign-in twice in staging.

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

> **Watch out!** The platform and your SDK **cache** (keep) managed identity tokens. So role or group changes can take a while to work (Microsoft documents delays of up to hours in some cases; check the current docs). Do not build an "access removed at once" control on removing a managed identity's role.

> 🔗 **Deep dive:** [Chapter 4 · Eliminating secrets](#sec-managed-identity). The one-identity-per-service pattern is also in [Services: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What great candidates add:**
- Managed identities are **service principals** (app accounts) in Entra. So they appear in sign-in logs (service principal sign-ins) and can be covered by **Conditional Access for workload identities** (needs a licence; check the current docs).
- A user-assigned identity shared by "everything in the subscription" is just an all-powerful account without a password. Share only between **copies of the same workload**.
- Where one resource needs **several** identities (for example, one for Key Vault and another for a customer-managed key), user-assigned identities make that clear.

**Red flags:**
- "Managed identity means no permission management." (You still give least-privilege roles.)
- One user-assigned identity for all 20 services.
- Contributor at subscription scope for an app identity.

**Interviewer / CISO follow-up:** *An auditor asks for proof that no service can read another service's secrets. How do you show it?*

**Answer:** Each service has its own identity and its own vault (or role assignments per secret). With RBAC on Key Vault, the proof is a query. List the role assignments on each vault (Azure Resource Graph or `az role assignment list --scope <vault-id>`). Show that only the owning service's identity has a role that reads data. An Azure Policy blocks `Key Vault Secrets User` assignments at resource group or subscription level, so nobody can give it widely. Key Vault logs (sent to Log Analytics) show which identity read which secret, every time.

**Interviewer / CISO follow-up:** *When would you still choose system-assigned?*

**Answer:** For infrastructure needs of one resource, where tying the identity to the resource is the point. Examples:
an Azure SQL server's identity for reading its TDE key (database encryption key). A storage account's identity for customer-managed keys. A one-off Function that blue-green releases will never recreate.

When the resource goes, its permissions go too, which is the safest clean-up.

---

### Q30. What are the pitfalls of `DefaultAzureCredential` in production?

> **The idea:** It tries several ways to sign in, which is handy on a laptop. In production you want to know exactly which identity is used.

**Short answer:** `DefaultAzureCredential` tries a **chain** of sign-in methods in order and uses the first that works. The order is environment variables, workload identity, managed identity, then developer tools (Visual Studio, Azure CLI, Azure PowerShell and Azure Developer CLI). Check the current order. That is great on a laptop and risky in production:

- you **cannot predict** which one wins (a forgotten `AZURE_CLIENT_SECRET` silently beats the managed identity);
- it can be **slow** while it tries methods that are not there;
- its errors are **hard to understand**;
- it can pick the **wrong user-assigned identity** if you do not name one.

In production, use **`ManagedIdentityCredential`** directly (with the user-assigned client ID), or limit the chain to production methods.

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

**VaultPay's month-2 incident inside the incident:** the team removed Amit's leaked connection string and moved the invoices API to a managed identity. But someone had left `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` in the Container App's settings from an old experiment.

`DefaultAzureCredential` found those variables **first** and signed in as the old app with its secret. Everything worked, the secret was still in use, and nobody knew. Three months later the secret expired, and the API went down at 2 a.m.

The traps, and the fixes:

| Pitfall | Symptom | Fix |
|---|---|---|
| **Wrong credential wins** | It works, but as an identity you did not expect (old environment variables, a developer's CLI sign-in copied into a container image) | Use `ManagedIdentityCredential` directly in production |
| **Wrong user-assigned identity** | `AZURE_CLIENT_ID` not set, several identities attached; the token request fails or picks the system-assigned one | Pass the client ID yourself |
| **Slow start** | Seconds of delay while trying missing methods, especially outside Azure | Remove the ones you do not need, or use one credential type |
| **Unclear errors** | A long combined error listing every method's failure | A single chosen credential gives one clear error |
| **Unclear for audit** | You cannot say which identity production uses | One named identity per service, written in IaC |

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

Newer `Azure.Identity` versions also let you limit the chain with an environment variable (`AZURE_TOKEN_CREDENTIALS`, set to "production credentials only" or to one credential). It is a useful guard when a library insists on `DefaultAzureCredential`. Check the current docs for the accepted values and the version that added it.

> **Auditor's view:** "Which identity does the payouts service use in production?" should have a one-word answer that matches the Bicep. With `DefaultAzureCredential`, the honest answer is "whichever it finds first". An auditor will not accept that.

**What great candidates add:**
- Create the credential **once** and reuse it (one shared object). Each object has its own token cache. Creating one per request overloads the token service, which then limits you.
- Developer credentials (Azure CLI, Visual Studio) are **user** identities. If they ever work in production, a service is using a person's access.
- The same traps exist in Python, JavaScript and Java. All Azure SDKs share the chain idea.

**Red flags:**
- "`DefaultAzureCredential` everywhere, it just works."
- Creating a new credential per request.
- Releasing container images with a developer's `.azure` sign-in folder inside.

**Interviewer / CISO follow-up:** *How would you detect that a service is authenticating with a secret instead of its managed identity?*

**Answer:** Entra **service principal sign-in logs** show the difference between managed identity sign-ins and sign-ins with a client secret or certificate, and record the type. Send them to Log Analytics. Alert on any client-secret sign-in by an app tagged "production workload" (all should be managed identities).

Also run a regular report of apps that still **have** secrets, with expiry and last use. VaultPay deletes unused secrets and blocks new ones with an app management policy where possible (check the current Entra app management policy options).

**Interviewer / CISO follow-up:** *A team says, "We use `DefaultAzureCredential` because the same code runs locally and in Azure." How do you keep that convenience safely?*

**Answer:** Keep one code path that takes a `TokenCredential` from configuration. In Azure, use `ManagedIdentityCredential` with a named client ID (decided by a clear setting, not by trying things). On a laptop, use `AzureCliCredential` or `VisualStudioCredential`.

Or use `DefaultAzureCredential` and limit production to managed identity with the environment variable. The code stays the same. Only the setup at start differs, and production is predictable.

---

### Q31. What is workload identity federation, and how does it remove secrets from GitHub Actions and AKS?

> **The idea:** A platform you trust already knows the workload's identity. Entra accepts its token in exchange, so no secret is stored.

**Short answer:** **Workload identity federation** lets a program outside Entra (a GitHub Actions job, a Kubernetes pod, another cloud) swap tokens. It gives a **token from its own trusted issuer** and gets an Entra access token, **with no secret**.

- You add a **federated identity credential (FIC)** to an app registration or a **user-assigned managed identity**.
- It names the outside **issuer**, the exact **subject** (for example `repo:vaultpay/payouts-api:environment:production`) and the **audience** (`api://AzureADTokenExchange`).
- When running, the workload shows its OIDC token as proof. Entra checks issuer, subject and audience against the FIC and issues a token.

The trust is **narrow and short-lived, and there is nothing to leak**.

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

**VaultPay's month-2 crisis:** 140 secrets in pipelines, including service principal secrets with Contributor rights on production. Federation replaced every deployment secret:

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

**The same idea in AKS** (workload identity): the cluster's **OIDC issuer** signs service account tokens. The FIC trusts `system:serviceaccount:payouts:payouts-api` from that issuer. The pod (labelled to use workload identity, with the service account marked with the identity's client ID) gets a token file.

`Azure.Identity`'s `WorkloadIdentityCredential` swaps it for an Entra token. Kubernetes itself is covered later in the Kubernetes track.

| Federation source | Issuer | Subject example |
|---|---|---|
| GitHub Actions | `https://token.actions.githubusercontent.com` | `repo:vaultpay/payouts-api:environment:production` |
| AKS workload identity | The cluster's OIDC issuer URL | `system:serviceaccount:payouts:payouts-api` |
| Another Entra tenant (managed identity as a credential) | Entra issuer of the source tenant | The source managed identity's object ID |
| Azure DevOps service connection | Azure DevOps' issuer (check the current format) | The service connection's identifier |

**Facts to have ready:**

- Federated credentials work on **app registrations** and **user-assigned managed identities**.
- Using a **managed identity as a federated credential** became **GA on 8 May 2025**. It works for access within one tenant or across tenants, with no secrets.
- **Flexible FIC** (pattern matching of claims for GitHub, GitLab and Terraform Cloud) has conflicting status across Microsoft pages. A blog called it GA, and the Learn page says preview. So check before you rely on it.
- There is a limit on the number of FICs per identity (check the current limit).

> **Attacker's view:** the subject is the security boundary. A FIC that trusts `repo:vaultpay/payouts-api:ref:refs/heads/*` lets **any branch** deploy to production, including, in some setups, one opened from a contributor's pull request. Tie it to a protected **environment** with required reviewers, not to "any branch".

> 🔗 **Deep dive:** [Chapter 4](#sec-managed-identity) and [Chapter 9 · Secure SDLC](#sec-devsecops). Pipeline federation from the infrastructure side is in [Azure: Bicep vs Terraform](#az-iac).

**What great candidates add:**
- Federation removes **leaking secrets**, not **a hacked pipeline**. A harmful step inside the trusted job gets the token. Pin actions to commit SHAs and keep deploy jobs small.
- Use a **separate identity per environment**, each with a FIC tied to that environment. Then a staging job can never get production rights.
- The resulting Entra token lasts about an hour, so nothing is worth stealing after the job ends.

**Red flags:**
- "We store the service principal secret in GitHub encrypted secrets, so it's safe."
- Wildcard or branch-wide subjects for production.
- One deployment identity with Owner on the subscription for every repo.

**Interviewer / CISO follow-up:** *A contractor's fork opens a pull request. Can its workflow get VaultPay's production token?*

**Answer:** Not if it is set up correctly. Workflows started from forks do not get an OIDC token with write rights by default. The production FIC trusts only the `environment:production` subject.

That environment needs approval from Anjali or Meera and is limited to the `main` branch. The danger is `pull_request_target` workflows that run fork code with higher rights. VaultPay bans that trigger in deploy workflows, and a repository rule enforces the ban.

**Interviewer / CISO follow-up:** *Why put the FIC on a user-assigned managed identity rather than an app registration?*

**Answer:** Both work. A managed identity is an **Azure resource**. So the same Bicep creates it, tags it, locks it and gives it roles, like everything else.

Nobody can add a client secret to it later (there is no secret option). And it lives and dies with the infrastructure. Anyone with the right Entra role can add secrets to an app registration, which opens the door you just closed. VaultPay uses managed identities for all deployment identities.

---

### Q32. Key Vault: Azure RBAC or access policies? What changed recently?

> **The idea:** The question is how finely you can give access and who can change it. Role-based access gives you more control than old vault-wide policies.

**Short answer:** Use **Azure RBAC** (role-based access). Access policies are an old model for the whole vault. A policy allows, say, "get and list **all** secrets in this vault".

It cannot target one secret, has no PIM and no deny or conditions. Also, anyone who can **change the vault resource** (for example a Contributor) can add a policy that gives themselves access to the data. That is a way to gain extra rights.

RBAC gives role assignments per vault or **per secret**, PIM, Azure Policy and one audit model. From management API **version 2026-02-01**, **new vaults use RBAC by default** (`enableRbacAuthorization` defaults to true). Existing vaults do not change. Preview versions of this API retire from **28 February 2027**. For the stable versions before 2026-02-01, Microsoft put the date off until further notice (reading and writing the data is not affected).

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
| **Level of detail** | Whole vault, per type of item | Vault, or one secret, key or certificate |
| **Who can give data access** | Anyone who can change the vault | Only people who can assign roles (Owner, User Access Administrator, RBAC Administrator) |
| **PIM / short-term access** | No | Yes |
| **Control with Azure Policy** | Limited | Full |
| **Default for new vaults** | Only if you set it | Yes, from API 2026-02-01 |
| **Limits** | At most 1,024 policies per vault (check docs) | Normal Azure role assignment limits |

**The built-in roles interviewers ask about:**

| Role | Can do |
|---|---|
| **Key Vault Secrets User** | Read secret **values** |
| **Key Vault Secrets Officer** | Create, update, delete secrets |
| **Key Vault Crypto User** | Use keys: sign, verify, wrap, unwrap |
| **Key Vault Crypto Service Encryption User** | Wrap and unwrap for customer-managed keys (used by Azure services) |
| **Key Vault Certificates Officer** | Manage certificates |
| **Key Vault Reader** | Read metadata, **not** values |
| **Key Vault Administrator** | All data operations |

**VaultPay's month-2 clean-up:** 11 vaults, all on access policies, most giving "all secret permissions" to a shared "devops" group. The move (Chapter 4):

1. List every access policy and match it to an RBAC role at the smallest scope.
2. Create the **RBAC role assignments first**.
3. Switch the vault to RBAC (`enableRbacAuthorization: true`). Access policies stop working **at once** when you switch. So step 2 must be finished, or apps break.
4. Add Azure Policy: deny vaults without RBAC, deny public network access, require purge protection (deleted items cannot be erased early).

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

> **Watch out!** Old templates and scripts can be fixed to a management API version that retires. Preview versions go from **28 February 2027**. The date for the stable versions before 2026-02-01 was put off, but it can come back. Search your Bicep, ARM, Terraform provider versions and scripts now (Azure CLI 2.90+ and Az PowerShell 16.3+ support the new behaviour; check the current docs).

> 🔗 **Deep dive:** [Chapter 4](#sec-managed-identity) for the move and for rotation. See also [Services: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). Network separation is in [Azure: Private Endpoints and DNS](#az-private-endpoints-dns).

**What great candidates add:**
- **Fewer secrets is better than well-stored secrets.** Most VaultPay secrets disappeared completely (managed identity to SQL, Storage, Service Bus). Key Vault holds what is left: outside API keys, certificates, signing keys.
- Prefer **one vault per application per environment**. Separation by vault is the simplest least-privilege boundary.
- Use **keys** inside Key Vault (sign, unwrap) instead of exporting them. A Crypto User can use a key without ever seeing it.

**Red flags:**
- "Contributor can't read secrets, so we're fine." (With access policies, they can give themselves access.)
- Switching to RBAC before creating role assignments.
- A single shared vault for every service.

**Interviewer / CISO follow-up:** *Sanjay asks: "Who could read the payout provider API key last quarter?" How do you answer under RBAC?*

**Answer:** Make two lists.

- **Who could:** the role assignments that allow reading, on that secret, its vault and every level above (Secrets User, Secrets Officer, Administrator). Include PIM-eligible assignments and group members, from Azure Resource Graph and PIM history.
- **Who did:** Key Vault logs (`SecretGet` operations) in Log Analytics for the period, by caller identity.

The first should show only `id-payouts-prod` and a PIM-eligible emergency group. The second should show only `id-payouts-prod`. Any read by a person triggers an incident review.

**Interviewer / CISO follow-up:** *An app reads the same secret on every request and gets throttled. What do you change?*

**Answer:** Cache it. Key Vault has limits per vault (check the current numbers), and reading a secret on every request is slow and fragile. Load secrets at start through the configuration provider (`AddAzureKeyVault`) and reload them from time to time.

Or keep them in memory with a time limit (TTL). Design rotation so the old and new values both work (two active credentials at the outside service) during the reload. Better still, ask if the secret needs to exist.

If the outside service supports OAuth client credentials with certificates or federation, there is no shared secret at all.

---

## API attacks

### Q33. What is BOLA? Walk me through VaultPay's invoice leak and the complete fix.

> **The idea:** The API trusted an ID from the client. It must also check that this caller may use that particular object.

**Short answer:** **Broken Object Level Authorization** (**API1** in the OWASP API Security Top 10 2023). It happens when an API takes an **object ID from the client**. The API then returns or changes that object **without checking that the caller may use it**.

VaultPay's invoices API returned any invoice to any signed-in merchant who changed the ID. The fix is an **ownership check on every object access**, based on the **checked token** (never on the request). Best is to build it into the data layer (tenant-limited queries, global query filters, Row-Level Security).

Add automatic cross-tenant tests and detection of someone trying many IDs.

**Full answer:**

**The month-5 pen test finding** (and the incident that started the masterclass): an outside tester signed in as test merchant A, and opened an invoice. They changed the ID in `GET /v2/invoices/{id}` to one from a PDF that merchant B had shared.

The API returned merchant B's invoice: customer names, amounts, bank reference. Then the tester tried `PATCH /v2/invoices/{id}` on merchant B's invoice and could change its due date.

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

**Why it is so common:** the framework checks sign-in for you, but nothing checks **each record** for you. Every endpoint needs its own check, and the 20th endpoint, written on a Friday, forgets it. Scanners that do not understand your data cannot see it, and the traffic looks normal.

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

> **Auditor's view:** Rekha's evidence for the QSA and SOC 2 auditor:

- the incident record;
- the fix pull requests;
- the RLS (row-level security) policy definition;
- the architecture test that fails the build if a merchant-owned table class has no query filter;
- the cross-tenant tests that run on every build;
- the detection rule with its alert history.

> 🔗 **Deep dive:** [Chapter 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api) has the full BOLA story and the other pen test findings. [Chapter 6](#sec-threat-modeling) shows how a threat model would have found it.

**What great candidates add:**
- **Return 404, not 403**, for objects the caller may not see, so you do not confirm they exist.
- BOLA also hides in **indirect references**: `GET /exports/{jobId}`, file download links, websocket subscriptions, GraphQL node IDs, and **batch** endpoints that take a list of IDs.
- The merchant ID comes from the **token**, never from a header, query string or body. An `X-Merchant-Id` header that the client controls is just BOLA with extra steps.

**Red flags:**
- "We use UUIDs, so nobody can guess IDs."
- "The gateway handles authorisation."
- Fixing only the reported endpoint.

**Interviewer / CISO follow-up:** *Staff support engineers really need to see any merchant's invoices. How do you allow that without bringing BOLA back?*

**Answer:** Make it a **separate, clear path**, not a way around the filter. Staff use the admin API, signed in through the **staff** tenant, with the `Staff.Support` role, and access is **tied to a ticket**.

The engineer opens a support case for merchant B. That gives a time-limited, logged "act for merchant B" permission (like PIM, but for data). The admin API sets the session's merchant ID from that permission.

So the same filters and RLS apply, and every access is logged against the ticket. "Staff ignore the filter" is how insider incidents happen.

**Interviewer / CISO follow-up:** *How would you detect BOLA being exploited in production before a pen tester tells you?*

**Answer:** Log every denied record access (the 404s from the filter) with the caller's merchant ID and the object ID. Alert when one caller produces many different not-found IDs in a short time. Also alert when a caller tries IDs that exist but belong to other merchants (the server can tell, without telling the caller).

API Management analytics and Application Insights feed a Microsoft Sentinel rule. VaultPay's rule fired once in month 6. It was a merchant's buggy integration, not an attacker, but the alert worked.

---

### Q34. What is BFLA, and how is it different from BOLA?

> **The idea:** One is about which object you touch, and the other is about which action you may call at all.

**Short answer:** **Broken Function Level Authorization** (**API5** in the OWASP API Security Top 10 2023). It is when a user can call a **function** they should not have. A function means an endpoint or HTTP method.

They should not have at all. Examples: a merchant calls an admin endpoint, a viewer calls `DELETE`, a user calls an internal-only route.

- **BOLA** is "right function, **wrong object**" (my invoice endpoint, your invoice).
- **BFLA** is "**wrong function**" (an admin-only action).

The fix is **deny by default** on every endpoint and HTTP method. Check roles based on checked tokens. Use separate APIs or route groups for admin functions. Keep a list of all endpoints so none is forgotten.

**Full answer:**

*"The merchant only changed their own limit. So is that BOLA?"* asks the interviewer.

*"No, the object is right,"* says the candidate. *"The action is wrong. A merchant should never set a limit. That's BFLA."*

**VaultPay's month-5 example:** the merchant API had `GET /v2/merchants/{id}/limits` for merchants (read your own payout limit). The same controller had `PUT /v2/merchants/{id}/limits`, meant only for the risk team. The permission attribute was on the `GET` method but not on the `PUT`.

A merchant admin could raise their own instant payout limit. It was not BOLA (they could only change **their own** merchant), which is why record checks alone do not protect you.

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
| **Question that failed** | "May this caller touch **this object**?" | "May this caller use **this function** at all?" |
| **Typical form** | Changing an ID in the URL or body | Changing the method or path, or adding `/admin` |
| **Where the fix lives** | Data access, per object | Endpoint policies, per route and HTTP method |
| **Test** | Tests across tenants on objects | Table of roles against endpoints, tested |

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

Also add an **endpoint and role table test**. It lists every registered endpoint (from `EndpointDataSource`), calls each with each role, and compares the result with an expected table saved in the repo. A new endpoint with no entry in the table fails the build.

> **Attacker's view:** BFLA is found by reading the mobile app or the web app's JavaScript (which lists every route). It is also found by guessing (`/admin`, `/internal`, `/v1/` versions of `/v2/` routes) and by trying other HTTP methods on known paths. Assume your list of routes is public.

**What great candidates add:**
- **Separate admin entry points**: a different host, a different issuer (staff tenant), a different APIM product, best reachable only over a private network. Then the admin API does not even accept a merchant token.
- **Old API versions** (API9, Improper Inventory Management: not knowing what you run) often lack newer permission checks. Retire them, or send them through the same rules.
- In APIM, operations that are not clearly defined in the API are not forwarded. That is an extra guard. Wildcard (match-all) operations remove it.

**Red flags:**
- Authorisation attributes on some actions and not others in the same controller.
- "The admin endpoints aren't linked from the screens."
- Role checks based on a `role` value that the client sends.

**Interviewer / CISO follow-up:** *How do you make sure no new endpoint is released without a permission policy?*

**Answer:** Three guards.

1. A **fallback policy** that requires sign-in. So if someone forgets, the result is "any signed-in user", not "anonymous".
2. An **architecture test** that fails if any endpoint lacks both of these. One is a clearly named policy (beyond the fallback). The other is an explicit `AllowAnonymous` with a comment giving the reason.
3. The **endpoint and role table test** above.

Together, "remember to add the attribute" becomes "the build will not pass until you decide".

**Interviewer / CISO follow-up:** *Is hiding admin endpoints behind an obscure path a valid control?*

**Answer:** No. That is hiding, not permission checking. Paths leak through JavaScript files, mobile app files, logs, error messages and OpenAPI (API description) documents.

A random path on top of a real policy does no harm. Used instead of a policy, it is an audit finding. Put admin functions behind a different identity boundary and network path, and check permission on every call.

---

### Q35. What is mass assignment, and why does OWASP now group it under "Broken Object Property Level Authorization"?

> **The idea:** Accepting a whole object from the client lets them change fields you never meant to offer. Take only the fields you expect.

**Short answer:** **Mass assignment** happens when an API copies the client's JSON **straight onto an internal object**. Then the client can set properties it was never meant to set: `kycStatus`, `payoutLimit`, `merchantId`, `isAdmin`.

OWASP API Security Top 10 2023 joined it with **excessive data exposure** (returning properties the client should not **see**) into **API3: Broken Object Property Level Authorization**. Both are the same failure: no permission check for each **property**.

The fix is **separate input and output DTOs** (data transfer objects: classes with only the allowed fields). Never bind to database entities. Add rules so some roles can set or see fields that others cannot.

**Full answer:**

**VaultPay's month-5 finding:** `PATCH /v2/merchants/me` let merchants update their display name and address. The code turned the request body into the `Merchant` **database entity** and saved it.

```csharp
// VULNERABLE: the entity is the request model
app.MapPatch("/v2/merchants/me", async (Merchant changes, MerchantsDbContext db, ICurrentMerchant me) =>
{
    var merchant = await db.Merchants.FindAsync(me.MerchantId);
    db.Entry(merchant!).CurrentValues.SetValues(changes); // copies EVERY property the client sent
    await db.SaveChangesAsync();
});
```

The pen tester sent a body with the expected fields plus a few extra ones:

```json
{
  "displayName": "Test Merchant A",
  "kycStatus": "Verified",
  "instantPayoutLimit": 250000
}
```

Both extra fields were saved. The same entity was also **returned** by `GET /v2/merchants/me`. It showed `riskScore` and the risk team's internal notes. That is the "excessive data exposure" half of API3.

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
| **Input DTOs for each operation** | Only allowed properties can be set |
| **Reject unknown properties** | `JsonSerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow` (.NET 8+) turns silent extra fields into a 400 error, which also helps detection |
| **Output DTOs for each audience** | Merchants never see `riskScore`; staff views are separate classes |
| **Domain methods** | `merchant.Rename(...)` instead of setters: the business rules live in one place |
| **Sensitive changes as separate operations** | KYC (know your customer) status and limits change through risk team processes with their own policies (BFLA, Q34) |
| **Schema check at the gateway** | APIM's `validate-content` against the OpenAPI schema, with extra properties not allowed (check the current policy options) |

> **Aha!** BOLA asks "which **object**?", BFLA asks "which **function**?", and BOPLA (the property level version) asks "which **property**?". Together they are three of OWASP's API top five. All three are permission checks, at different levels of detail.

**What great candidates add:**
- GraphQL makes property checks even more important. The client chooses the fields, so the code behind each sensitive field must check permission.
- Logs and analytics can leak "too much data" too. An entity written into a log line shows everything the output DTO hid.
- Auto-mapping tools set to "copy everything with the same name" bring mass assignment back without anyone noticing. Map fields by hand for writes.

**Red flags:**
- "The UI doesn't send those fields."
- Using EF entities as API contracts.
- Filtering sensitive fields in the frontend.

**Interviewer / CISO follow-up:** *Risk analysts may set `instantPayoutLimit`, merchants may not. Same endpoint or different ones?*

**Answer:** Different. The merchant endpoint's DTO does not even contain the field. The risk team uses an admin operation (`PUT /admin/merchants/{id}/limits`) in the staff-only admin API.

It has its own policy, a reason code, a second approver above a limit (maker-checker) and an audit event. One endpoint with "if this role, allow this field" also works. But it is easier to get wrong and harder to test.

Separate operations make the permission visible in the list of routes.

**Interviewer / CISO follow-up:** *How would you quickly find mass assignment bugs across 20 services?*

**Answer:**

- In the code: search for endpoints that bind EF (Entity Framework) entity types, call `SetValues` or `TryUpdateModelAsync`, or use broad auto-mapping on writes. Add an analyser that flags entity types in endpoint definitions.
- In testing: replay every write operation's example body with extra properties taken from the entity's own fields, and check they are rejected or ignored.
- Turning on "disallow unmapped members" everywhere gives a quick, noisy but useful signal in staging logs.

---

### Q36. What is SSRF, and why is the Azure Instance Metadata Service the classic target?

> **The idea:** An attacker who makes your server fetch an address borrows the server's network position. Limit where it can go and what identity it has.

**Short answer:** **Server-side request forgery** happens when an attacker makes **your server** send a request to an address they choose. It usually uses a feature that downloads a URL (webhooks, image downloads, PDF makers, link previews).

The server is **inside** your network. So it can reach things the attacker cannot: internal APIs, private endpoints, and the **Instance Metadata Service (IMDS)** at `169.254.169.254`. IMDS gives out **managed identity tokens** at `/metadata/identity/oauth2/token`.

IMDS requires the `Metadata: true` header and rejects requests with `X-Forwarded-For`. That stops simple SSRF. But a download feature that lets the attacker set headers gets past it. SSRF is **API7** in the OWASP API Security Top 10 2023, and is part of **A01 Broken Access Control** in the OWASP Top 10:2025.

The fixes: do not download any URL a user gives. Let them **upload** instead. Use strict allowed lists. Block private and link-local (local-only) addresses **after the DNS name is looked up**.
Allow no redirects. Use a separate outgoing path. Give **no powerful identity** to the download service.

**Full answer:**

**VaultPay's month-5 finding:** merchants could attach a receipt by **URL**. The receipt service downloaded the image for OCR (reading text from images). Some merchants' image servers needed sign-in, so someone had added "custom request headers" to the feature.

The pen tester sent `http://169.254.169.254/metadata/identity/oauth2/token`, asking for a Key Vault token, with a custom header `Metadata: true`. The receipt service ran on a machine whose managed identity could read the receipts vault.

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

Two things saved VaultPay from a full breach. Key Vault's public access was already **turned off** (the Zero Trust work in month 3), so the stolen token could not be used from outside. And the token only lasted a limited time.

Two things made it possible. The download feature accepted **any URL and any headers**, and it **sent the response back** inside an error message.

**IMDS's built-in protections against SSRF** (and why they are not enough):

| IMDS control | Stops | Doesn't stop |
|---|---|---|
| Local-only address, reachable only from inside the machine | Outside attackers calling it directly | Your own server calling it for them |
| `Metadata: true` header required | Download features that cannot set headers | Features with custom headers, or proxies that pass them on |
| Rejects requests with `X-Forwarded-For` | Many reverse proxies passing on outside requests | A plain `HttpClient` call from your server |

(App Service and Functions use a different local identity address with a secret header per app. That makes SSRF harder but not impossible. The same design rules apply.)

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

VaultPay's final design has four parts:

- The **valet key** pattern: the merchant's browser uploads straight to Blob Storage with a short-lived, write-only SAS (a limited access link).
- URL import kept only for an allowed list of known receipt providers.
- The download service moved to a **separate subnet**, whose only way out is Azure Firewall with rules by domain name (FQDN).
- The download service has **no managed identity at all**. A separate worker with its own identity picks up the images from a queue.

> **Attacker's view:** SSRF is how a "harmless" image downloader becomes a thief of cloud credentials. Check every feature that takes a URL: webhooks (merchants register callback addresses), PDF creation from HTML, link previews, import from URL, and XML readers that follow outside references.

> 🔗 **Deep dive:** [Chapter 7](#sec-owasp-web-api) for the full pen test write-up and [Chapter 5](#sec-zero-trust) for control of outgoing traffic. The valet key pattern is in [Design Patterns: claim check, async request-reply and valet key](#dp-claim-check-async).

**What great candidates add:**
- **DNS rebinding**: your code checks the host name's IP address, then the HTTP client looks it up again. The attacker returns a public IP the first time and `169.254.169.254` the second. Connect to the IP you checked.
- **Redirects** turn an allowed URL into a forbidden one. Turn them off or check every step again.
- Other ways of writing an IP address (decimal, octal, IPv4 written inside IPv6) get past text checks. Parse it and check the resolved `IPAddress`.
- Outgoing **webhooks** to merchant URLs are SSRF by design. Send them from a separate service that can only reach the internet and has no route to internal networks.

**Red flags:**
- "We block URLs containing `169.254`." (Only matching text.)
- "IMDS needs a header, so SSRF can't reach it."
- Fetchers running with a broadly privileged identity.

**Interviewer / CISO follow-up:** *You've removed the fetcher's identity. Is there anything else on the network an SSRF could still reach?*

**Answer:** Possibly. It could reach internal APIs that trust callers by network location ("internal services trusted by IP" was VaultPay's month-3 problem). It could also reach private endpoints of other services in the same virtual network, services inside the cluster.

It could reach the machine's own IMDS for data that is not identity. That is why the download service sits in its **own subnet**, with firewall rules (NSG) that deny everything except the Azure Firewall.

It is also why every internal API requires an Entra token instead of trusting the caller's IP. SSRF is much less dangerous where **nothing trusts the network**.

**Interviewer / CISO follow-up:** *Sanjay asks whether the leaked token must be treated as a breach. What is your answer?*

**Answer:** Treat it as a **security incident**, and investigate before you decide if it is a breach you must report. Find these facts:

- what the identity could access (the receipts vault);
- whether the token was **used** (Key Vault and Entra sign-in logs for that identity from unexpected IPs; with public access off, attempts show as denied);
- how long the token lasts.

Remove the identity's role assignments. Then change any secrets it could read. Removing a role does not cancel a token already issued, so changing the secrets is what really closes the gap. Rekha records the decisions for the auditors. Chapter 9 covers the full incident process.

---

### Q37. What are the classic JWT validation pitfalls? Explain `alg: none`, algorithm confusion and `kid` injection.

> **The idea:** These bugs happen when the token decides how it is checked. The server must choose the algorithm and keys.

**Short answer:** Most JWT breaches come from **letting the token tell you how to check it**.

- **`alg: none`**: a library that obeys the header accepts an unsigned token.
- **Algorithm confusion**: changing RS256 to HS256 makes a careless library check an HMAC using the **public key** as the secret, which the attacker also has.
- **`kid` injection**: the key ID is used unsafely to find a key (as a file path, a SQL query or a URL). So the attacker points it at a key they control or a value they can predict.
- Related: obeying **`jku`/`x5u`/embedded `jwk`** headers that fetch keys from attacker addresses, skipping **`aud`/`iss`/`exp`** checks, and **decoding without validating**.

The fix: **fix** the allowed algorithms and issuers in configuration, take keys only from the issuer's trusted JWKS by `kid`; check every standard claim, and use maintained libraries.

**Full answer:**

**VaultPay's week-1 crisis** was the simplest trap of all (decoding without validating, Tier 1 Q3). The month-5 pen test then checked the old partner API, which still used a home-made HS256 issuer, for the rest of the list.

| Pitfall | Payload shape (illustrative) | Why it works on bad code | Fix |
|---|---|---|---|
| **`alg: none`** | Header `{"alg":"none"}`, empty signature | The library takes the algorithm from the token | List allowed algorithms in config; reject `none` |
| **RS256 to HS256 confusion** | Header changed to `HS256`, HMAC made with the public key | The library uses "the key" for whatever `alg` says | Tie each key to its algorithm; allowed list |
| **`kid` path or SQL injection** | `kid` set to a path that climbs folders, or a piece of SQL | Code reads a key file or database row using `kid` directly | Only look `kid` up in a fixed list built from the JWKS |
| **`jku` / `x5u` / embedded `jwk`** | Header points to the attacker's key set, or contains their key | The library fetches or trusts keys named in the token | Never obey these headers; keys come from configured settings |
| **Missing `aud`** | A token for another API | Valid signature, valid issuer | Check the audience strictly |
| **Missing `iss` / any tenant** | A token from another Entra tenant | Multi-tenant settings accepted without checks | Check issuer and allowed tenant list (Q26) |
| **Expiry check off** | An expired token | `ValidateLifetime = false` left over from a test | Never turn it off; small clock skew |
| **ID token as access token** | The client's ID token | Same issuer and keys | Check `aud`; require `typ: at+jwt` where available |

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

This is what correct .NET setup looks like when you are not using `Microsoft.Identity.Web` (for a partner issuer, for example):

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

**At the gateway**, API Management's `validate-jwt` policy (or `validate-azure-ad-token` for Entra) does the same, with named issuers, audiences and required claims:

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

> **Watch out!** Checking at the gateway is an extra layer, not a replacement. Services must still check tokens themselves, because traffic can reach them by other paths too. (Examples: internal callers, a wrongly routed private endpoint, a second gateway added later.)

> 🔗 **Deep dive:** [Chapter 1](#sec-tokens) has the full checklist. [Design Patterns: the JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) covers moving checks to the gateway.

**What great candidates add:**
- Modern maintained libraries (including the current `Microsoft.IdentityModel` set) reject `none` and tie keys to algorithms by default. Most real JWT bugs today are in **home-made** checking code or checks **turned off** during debugging and left off.
- Use **public/private key** algorithms for any token that crosses a trust boundary. With HS256, every checker can also create tokens.
- Log failed checks with the reason (not the token). Then an attack shows as a burst of `IDX10511`-style errors instead of being invisible.

**Red flags:**
- "We validate the signature" with no mention of audience or issuer.
- Reading `alg` from the header to choose the algorithm.
- Copying `ValidateLifetime = false` from a Stack Overflow answer.

**Interviewer / CISO follow-up:** *The old partner API uses HS256 with a shared secret. What is the plan to move off it?*

**Answer:** Move the partner to **public/private key** tokens. VaultPay becomes the issuer (or uses Entra) with RS256 or ES256 keys in Key Vault, published through JWKS. Partners prove identity with client credentials using a **certificate** or federation.

Run both checkers side by side behind a feature switch. Accept HS256 tokens only from the known partner client IDs, with a firm end date. Then change and delete the shared secret, which Amit's month-2 leak may have exposed anyway.

**Interviewer / CISO follow-up:** *Your API logs show tokens with `kid` values you've never seen. Attack or rollover?*

**Answer:** Check if the issuer's **current JWKS** contains that `kid`. If it does, the keys were changed, and your configuration manager should have refreshed (Tier 1 Q3). If it did not refresh, your key caching is broken.

If the JWKS does not contain it and the tokens claim to be from your issuer, someone is faking tokens or testing you. They will be rejected. But raise an alert, compare source IPs and client IDs, and check if any checker anywhere (an old service, a gateway policy) might accept them.

---

## Browser, edge and design defences

### Q38. What does a good Content Security Policy look like for VaultPay's web apps, and how do you roll it out without breaking production?

> **The idea:** A Content Security Policy tells the browser which scripts may run. Test it in report-only mode before you enforce it.

**Short answer:** A **strict CSP based on a nonce** (a one-time random value). It has `script-src 'nonce-{random}' 'strict-dynamic'`, `object-src 'none'` and `base-uri 'none'`. It also has `frame-ancestors 'none'` (or a named allowed list). Add an address that receives violation reports.

A script only runs if it carries this response's **nonce** (or is loaded by a script that did). So injected inline scripts and event handlers do not run. Add **Trusted Types** (`require-trusted-types-for 'script'`) to block dangerous places for DOM XSS.

Release with **`Content-Security-Policy-Report-Only`** first, collect and fix violations, then enforce. CSP is a **second line** of defence: it limits XSS damage and does not replace output encoding.

**Full answer:**

**The month-5 XSS** (Tier 1 Q14) ran code in an `onerror` handler in the admin tool. With this policy, it would not have run:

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

(Browsers that understand nonces and `'strict-dynamic'` **ignore** the `https:` and `'unsafe-inline'` entries. They are a fallback for very old browsers. This is the standard "strict CSP" recipe from the CSP specification authors. Check the current guidance.)

| Directive | What it stops |
|---|---|
| `script-src 'nonce-…' 'strict-dynamic'` | Injected `<script>` tags and inline event handlers. Scripts loaded by trusted scripts still work. |
| `object-src 'none'` | Scripts run through plugins |
| `base-uri 'none'` | Injected `<base>` tags that redirect relative script addresses |
| `frame-ancestors 'none'` | Clickjacking: another site showing VaultPay pages in a hidden frame to steal clicks |
| `form-action 'self'` | Injected forms that send passwords somewhere else |
| `require-trusted-types-for 'script'` | DOM XSS through `innerHTML` and similar, unless values pass a reviewed rule |

**How the nonce gets there.** The nonce must be **impossible to guess and different in every response**, so the HTML must be created for each request. VaultPay's BFF serves the Angular and React start pages, which makes this easy. Server code makes a nonce, sets the header and adds it to the page's script tags.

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

Angular supports a CSP nonce on the root element (the `ngCspNonce` attribute or the `CSP_NONCE` token). So the styles it adds while running carry it too. React apps served as static files can use a **hash-based** CSP instead. Details are in the web app tracks.

**The release plan VaultPay used:**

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

> 🔗 **Frontend implementation:** [Angular: HTTP, interceptors and security](#ng-http/h-the-production-code) for the nonce setup, and [React security](#react-security/h-the-production-code) for hash-based CSP and Trusted Types.

**What great candidates add:**
- **CSPs based on allowed hosts** (`script-src 'self' cdn.example.com …`) can often be bypassed. Attackers use JSONP endpoints (an old data trick) and reusable script pieces on allowed hosts. A nonce plus `'strict-dynamic'` is stronger and easier to maintain.
- A nonce that never changes is useless. So is a nonce in a cached HTML page shown to many users.
- CSP reports are noisy (browser extensions add scripts). Take samples and group them. Application Insights or a small Function behind APIM works.
- `frame-ancestors` replaces the old `X-Frame-Options` header.

**Red flags:**
- `script-src 'self' 'unsafe-inline' 'unsafe-eval'` described as "we have a CSP".
- Enforcing on day one without report-only.
- "We have CSP, so we don't need to encode output."

**Interviewer / CISO follow-up:** *A payments widget from another company needs inline scripts and breaks under your CSP. What do you do?*

**Answer:** Do not weaken the policy for the whole app. Options, in order:

1. Use the provider's **CSP-compatible** setup (most payment providers list the sources they need and support nonces).
2. Load the widget in a **sandboxed iframe** (a locked-down frame) on its own origin with its own looser policy. Then its needs do not affect VaultPay's main page.
3. As a last choice, add **hashes** for its specific inline scripts.

For a payments page, PCI DSS v4.0.1 also expects you to list and approve the scripts that run on it and detect unapproved changes. These payment page script requirements became effective with the later-dated set on 31 March 2025. A strict CSP with reporting is a big part of that evidence.

**Interviewer / CISO follow-up:** *Does a strict CSP protect the BFF session from XSS completely?*

**Answer:** No. It blocks the most common injection methods. But reusable script pieces in trusted libraries can still run as the user.

So can DOM XSS that reuses trusted scripts, and bugs in the app's own trusted code. CSP makes the attack surface smaller. Output encoding, cleaning, Trusted Types and step-up for high-value actions do the rest.

---

### Q39. How would you design rate limiting for VaultPay's APIs at Azure API Management?

> **The idea:** Different layers can see different things. Count limits by the key that fits the abuse you want to stop.

**Short answer:** Limit requests in **layers**, counting by the **right key**:

- **Azure Front Door WAF** rate rules for rough per-IP floods at the edge.
- **Azure API Management** policies for limits per **client**, per **merchant** and per **user**. Use `rate-limit-by-key` for short bursts and `quota-by-key` for daily or monthly totals. Key them on a claim from the **checked** token. Return **429** with `Retry-After` (when to try again).
- **Limits inside the service** for costly or sensitive operations (payouts, sending one-time codes, sign-in).

This covers OWASP API **API4 Unrestricted Resource Consumption** and **API6 Unrestricted Access to Sensitive Business Flows**. Limits are a business decision as much as a technical one. For example, a merchant who pays 300 people on the last day of the month isn't an attack. They belong in the API product definition.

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
| **Edge (Front Door WAF)** | Client IP, country | Very large floods, scraping (bulk copying) | 1,000 requests per minute per IP on the public API host |
| **Gateway (APIM)** | Checked `oid`, merchant ID, client app ID | One tenant or integration using all the capacity; trying stolen passwords against token-protected APIs | 100 requests per 10 seconds per merchant; 50,000 per day per partner integration |
| **Service** | Merchant + operation | Misuse of sensitive business steps (API6) | 10 instant payouts per merchant per hour; 5 one-time codes per user per hour |

The APIM policy, keyed on the **checked** token (never on an unchecked header that the client controls):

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

- **Order matters**: check the token **before** counting by its claims, or an attacker chooses the claim. Limit by IP **before** checking only as rough flood protection.
- **Count accuracy**: APIM rate limit counts are approximate across several units and regions. Treat limits as protection, not as billing-quality measuring (check the current docs on syncing).
- **Tier support** differs (some policies are not on every tier). Check before you promise a design.
- **Return useful 429s**: `Retry-After`, a fixed error body, and limit headers that clients can use to slow down.
- **Sensitive business flows** (API6) need **business** limits, not only request rates: instant payouts per merchant per day, new payees per week, failed sign-ins per account. These live in the service, with shared counters in Redis, because they need business knowledge.

> **Aha!** Limiting only by IP fails twice. It punishes thousands of merchants who share one company network address. And it misses an attacker who switches between many infected computers (a botnet). Count by **who** (the checked identity) wherever you can, and by **where** only at the edge.

> 🔗 **Deep dive:** methods and Redis code are in [System Design: rate limiting](#sd-resilience/h-part-a-rate-limiting) and [the APIM policies](#sd-resilience/h-gateway-api-management-policies). The pattern is in [Design Patterns: Throttling](#dp-ops-security/h-pattern-throttling) and [Services: rate limiting, the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer).

**What great candidates add:**
- **Sign-in and token endpoints** are protected by the identity provider (Entra and External ID have their own limits and smart lockout). VaultPay's own one-time code and password reset flows need their own limits.
- **Limits based on cost** for costly endpoints (report exports, AI features): count each request by its cost, not as one. For LLM-based endpoints, APIM has token-based limit policies (Chapter 8).
- Make limits part of the **API product** in APIM (free, standard, enterprise). Then business limits and security limits are one conversation with Rajesh's sales team.

**Red flags:**
- Keying limits on a header like `X-Merchant-Id` that the client sets.
- One global limit for everyone.
- No limits on "cheap-looking" endpoints that start expensive work (PDF export, one-time code text messages).

**Interviewer / CISO follow-up:** *An attacker with stolen passwords for 500 merchant accounts copies invoices slowly, under every limit. What catches them?*

**Answer:** Rate limits will not. They are built for volume, not intent. Catch it by **watching behaviour**:

- sign-ins from unusual places or devices (External ID risk signals, where available);
- many accounts used from the same IP ranges or with the same client fingerprint;
- use that does not match the merchant's history (bulk export at 3 a.m.);
- a sudden rise in accounts with new sessions.

APIM and application logs go to Microsoft Sentinel for this analysis. Then respond: force the affected accounts to sign in again with MFA, and encourage merchants to use passkeys, which make stolen passwords useless.

**Interviewer / CISO follow-up:** *Where should the instant-payout limit of 10 per merchant per hour live, APIM or the payouts service?*

**Answer:** In the **payouts service**, because it is a **business rule** about a sensitive step, not a capacity limit. It needs business knowledge (which merchant, which payout type, the merchant's level and risk score). It must be the same from every entry point (web, mobile, partner API, admin tool acting for a merchant) and must be logged for audit.

APIM can add a rough per-merchant maximum on the payouts route as a backup. But the real check is in the service, using shared counters in Redis or the database.

---

### Q40. Explain STRIDE. How would you use it on VaultPay's new instant-payouts feature?

> **The idea:** STRIDE gives you six kinds of threat to ask about. Apply them to each part of the design, starting with the money path.

**Short answer:** **STRIDE** is Microsoft's memory word for types of threat. Each letter breaks a security property:

- **Spoofing** (pretending to be someone): authenticity.
- **Tampering** (changing data): integrity.
- **Repudiation** (denying you did something): non-repudiation.
- **Information disclosure** (leaking): confidentiality.
- **Denial of service** (stopping service): availability.
- **Elevation of privilege** (gaining rights): authorisation.

You draw a **data flow diagram** of the feature with its **trust boundaries**. Then you take each part and each flow that crosses a boundary and ask "how could S, T, R, I, D or E happen here?".

Record the threats and give each a fix, an owner and a test. Run the session around Adam Shostack's four questions: **What are we working on? What can go wrong? What are we going to do about it? Did we do a good job?**

**Full answer:**

**VaultPay's month-4 crisis:** instant payouts (merchants move balances to a bank account in seconds) were two weeks from launch with no threat model. Sanjay refused to approve. You ran a 60-minute STRIDE session with Anjali, Vivek, Pooja and the payouts team (Chapter 6 shows it in full).

First, the data flow diagram, with trust boundaries:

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

Then go through it. Part of the result table:

| Element or flow | STRIDE | Threat | Mitigation | Owner |
|---|---|---|---|---|
| Merchant to Payouts API | **S** | A stolen session or password requests a payout | Phishing-resistant MFA through authentication context for payouts; extra check for a new device | Vivek |
| Merchant to Payouts API | **E** | A merchant with the viewer role requests a payout (BFLA) | `Payouts.Request` policy, role table tests | Anjali |
| Payout request body | **T** | Target account or amount changed on the way or by mass assignment | TLS everywhere; separate DTO; the target must be the ID of a **payee checked in advance**, not raw bank details | Anjali |
| Payouts API | **R** | Merchant denies asking for a payout | Signed audit event with `oid`, `tid`, device, IP, authentication context, idempotency key; logs that cannot be changed | Rekha |
| Payouts database | **I** | Bank details shown through another merchant's ID (BOLA) | Query filters, RLS, Always Encrypted for account numbers | Anjali |
| Payouts API to bank system | **S** | Attacker pretends to be VaultPay to the bank, or fakes the bank's callback | mTLS with the bank (a real use for it), signed callbacks checked with HMAC and timestamp | Meera |
| Payouts API | **D** | A flood of payout requests uses up bank system capacity or daily limits | APIM per-merchant limits; business limits in the service (Q39) | Anjali |
| Payouts API | **E** | A hacked payouts identity is used to write any ledger entry | OBO to the ledger with `ledger.write` only for payouts; ledger checks the caller's app ID and the merchant's balance | Anjali |
| New payee flow | **S/T** | Attacker takes over an account, adds their bank account, then pays out | 24-hour waiting period for new payees for instant payouts; notice to the merchant's verified email and app | Pooja |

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

**Which threats apply to which kind of part** (the classic "STRIDE per element" shortcut):

| Element | S | T | R | I | D | E |
|---|---|---|---|---|---|---|
| External entity (merchant, bank) | ✓ | | ✓ | | | |
| Process (Payouts API) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Data store (payouts DB) | | ✓ | ✓ (logs) | ✓ | ✓ | |
| Data flow (request, bank call) | | ✓ | | ✓ | ✓ | |

**Outcome:** the session found 23 threats. 4 of them blocked the launch: the new payee waiting period, the bank callback signature, the BFLA test gap and the missing audit fields. The launch moved by one week.

Rajesh signed to accept the risk for two medium items, with dates. Rekha filed the threat model as SOC 2 change management evidence.

> 🔗 **Deep dive:** [Chapter 6 · Practical threat modelling with STRIDE](#sec-threat-modeling) has the full template and the complete instant payouts model. The template is repeated in the [cheat sheet](#sec-cheatsheet). The version for AI agents is in [Agentic SDLC: start with a threat model](#agentic-security/h-start-with-a-threat-model-not-a-settings-file).

**What great candidates add:**
- Threat modelling helps most **at design time** and when a feature **changes a trust boundary**. It is not a once-a-year document.
- STRIDE finds **threats**. You still need to **rank** them (likelihood and impact, or a risk table) and turn the fixes into **tasks with tests**.
- The **Microsoft Threat Modeling Tool** creates STRIDE threats from a data flow diagram (DFD). It helps with structure, but the best findings come from people who know the business process. (The payee waiting period came from a fraud analyst, not a tool.)
- For AI features, also check the OWASP Top 10 for LLM Applications 2025 (prompt injection, excessive agency), covered in Chapter 8.

**Red flags:**
- "We do a pen test instead of threat modelling." (Pen tests find bugs in what you built. Threat models find flaws in what you designed.)
- A list of threats with no owners, dates or tests.
- Treating STRIDE as a form to fill in instead of a way to start thinking.

**Interviewer / CISO follow-up:** *You have 60 minutes and eight people. How do you run the session so you get decisions, not a wall of sticky notes?*

**Answer:** Before the session, one person draws the data flow diagram and sends it round. In the room:

- 10 minutes: confirm the diagram and trust boundaries ("what are we working on?").
- 30 minutes: go through the flows that cross boundaries with STRIDE, writing threats into a shared table. A timekeeper moves things on when talk gets stuck.
- 15 minutes: rank (high, medium, low), and give each high and medium an owner and a fix.
- 5 minutes: "what did we miss?" and set the follow-up date.

Afterwards, threats become tasks with acceptance tests, and launch waits for the high ones. At the follow-up, answer "did we do a good job?" by checking that the tests exist and pass.

**Interviewer / CISO follow-up:** *Which STRIDE type did VaultPay's three first incidents belong to?*

**Answer:**

- Amit's leaked connection string is **Information disclosure** (a secret exposed). It leads to **Spoofing**, because anyone with it can act as the service.
- The BOLA invoice leak is **Information disclosure** caused by a missing permission check. Some teams also call it **Elevation of privilege** (doing more than your rights).
- The messy identity setup (merchants and staff in one tenant with no `tid` check) is mainly **Spoofing** and **Elevation of privilege**.

The useful point for the interview: STRIDE types overlap. The value is in the fixes they make you think of, not in getting the label exactly right.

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
| Old Key Vault control-plane APIs retire? | Preview versions from 28 February 2027. Stable versions: put off, no date now. |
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
- Related tracks: [Services: security, secrets and governance](#services-security), [Services: gateways](#services-gateways),
  [Design Patterns: gatekeeper and federated identity](#dp-ops-security), [Azure: Policy and RBAC](#az-governance-policy), [Azure: hub-and-spoke](#az-hub-spoke),
  [Agentic SDLC: agent security](#agentic-security), [Azure AI: production-ready](#azure-production).

## Summary

- Keep OAuth tokens out of the browser where you can, with a BFF.
- In multi-tenant apps, check the tenant as well as the signature.
- Use managed identity and federation instead of stored secrets.
- Check the object, the function and the fields on each API call.
- The server, not the token, decides how a token is checked.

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
