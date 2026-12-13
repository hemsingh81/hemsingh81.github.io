---
title: Chapter 2 · OAuth 2.0 and OIDC flows: which flow when
track: Security and Identity
date: 2026-12-02
summary: A mobile app that collects passwords, an SPA with tokens in localStorage and services that pass the user's token straight through; learn every OAuth 2.0 and OpenID Connect flow with the exact HTTP on the wire, Authorization Code with PKCE, the BFF token-handler pattern, client credentials with managed identity, On-Behalf-Of, device code, refresh-token rotation, why implicit and ROPC are gone, scopes, roles and consent, and how to keep an SPA signed in across a page refresh without exposing refresh tokens to XSS.
---

## In short

OAuth 2.0 is a way for one piece of software to get a **limited, revocable key** to an API, without ever seeing the user's password. OpenID Connect (OIDC) is a thin layer on top that also tells the app **who signed in**. Each "flow" is just a different way of handing over that key, suited to a different kind of client.

- **Authorization Code with PKCE** is the default for anything a human signs in to: SPAs, mobile apps, desktop apps and server-rendered web apps. PKCE stops a stolen authorisation code from being redeemed by anyone else.
- **Implicit is dead** and **ROPC is forbidden.** RFC 9700, the OAuth 2.0 Security Best Current Practice (January 2025), says the implicit grant SHOULD NOT be used and the resource owner password credentials grant MUST NOT be used.
- **Browsers are the hardest client.** RFC 10017 (BCP 212, August 2026), *OAuth 2.0 for Browser-Based Applications*, ranks the architectures: a **Backend for Frontend (BFF)** first, a token-mediating backend second, a browser-only client last. A BFF keeps every token on the server and gives the browser only an `HttpOnly` cookie.
- **Machines use client credentials**, and on Azure the best client credential is no secret at all: a **managed identity**, or a **federated identity credential** that trusts one.
- **APIs calling APIs on a user's behalf use On-Behalf-Of (OBO)**: swap the incoming token for a new, narrower one for the next API. Never forward the user's token.
- **Devices without a keyboard use the device code flow**, and you lock it down hard, because it's a favourite phishing trick.
- **Refresh tokens rotate.** Each use returns a new one, and a reused one is a signal of theft.
- **Scopes say what an app may do for a user. Roles say what a user or app is.** Consent is the user's or admin's record of agreeing to the scopes.

VaultPay's outcome in this chapter: the mobile app moves from ROPC to Authorization Code with PKCE through MSAL and the system browser; the Angular merchant SPA and the React admin tools move behind a BFF so no token reaches JavaScript; the invoices API uses OBO to call the ledger with a narrower token; and background workers use managed identities with no secrets at all.

## The breach or audit failure

### Week 2, Monday, 09:15: MFA breaks the mobile app

09:14. One click on **Save**, one green tick in the Entra admin centre, and the kettle goes on. By the time it clicks, the support dashboard on the wall has turned from a calm column of green to a wall of red.

Aniket Pawar, the identity engineer, turns on a Conditional Access policy requiring MFA for every merchant admin. It's the first item on Mukund Saran's audit plan, and it has been tested with the web portal all of last week.

At 09:15, the mobile support queue explodes. Every merchant admin on iOS and Android gets "Incorrect username or password". Sonal Gokhale, the mobile lead, pulls a failing request from the app's logs:

```http
POST /7d1e...-vaultpay-tenant/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Content-Type: application/x-www-form-urlencoded

client_id=a1b2c3d4-mobile-app&grant_type=password&username=owner%40corner-cafe.example&password=...&scope=api%3A%2F%2Fvaultpay-invoices%2F.default
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":"invalid_grant","error_description":"AADSTS50076: Due to a configuration change made by your administrator, or because you moved to a new location, you must use multi-factor authentication to access ..."}
```

The mobile app had been built three years ago with its own native sign-in screen. It took the username and password, posted them straight to the token endpoint with `grant_type=password`, and got tokens back. That's the **Resource Owner Password Credentials** grant, ROPC. It worked because nothing in the flow ever asked the user anything beyond a password. Now Entra ID wants a second factor, and ROPC has no way to show one.

Within an hour, someone suggests excluding the mobile app's client ID from the MFA policy "just until the next release". Mukund says no before Aniket can.

"An exclusion for one app is an MFA exemption for every attacker who finds it," Mukund says. "Fix the flow, not the policy." Sonal looks at the sprint board and starts counting.

> **Attacker's view:** "An app that collects passwords trains users to type their password into anything that looks like your app. It also gives me a token endpoint that accepts a password with no MFA, no risk check and no lockout UI. That's where I spray passwords."

### Tuesday, 11:40: one line in the console

The external penetration tester is back for a second pass. On the Angular merchant SPA, they open the browser's developer tools and type one line:

```js
Object.keys(localStorage).filter(k => k.includes('refreshtoken'))
```

The console prints a key. The value is the user's refresh token for VaultPay's tenant.

The SPA uses MSAL, and someone had set `cacheLocation: "localStorage"` a year earlier so that merchants "stayed signed in across tabs and after a refresh". That works. It also means that **any** script running on the page can read the refresh token and send it anywhere: a compromised analytics tag, a malicious browser extension, or the stored XSS in merchant notes that the tester will report in Month 5. A refresh token for an SPA in Entra ID lasts up to 24 hours. That's 24 hours of fresh access tokens for whoever took it, from any machine.

> **Watch out!** "We don't have XSS" is not a security control. It's a hope with an expiry date. Design so that when XSS happens, and over 20 services and two frontends it eventually will, the attacker can act only while the victim's tab is open, and can't walk away with a credential.

### Wednesday, 16:00: the token that went everywhere

Revati Dixit, the API team lead, is tracing a slow request for the tester. The invoices API, when it renders an invoice, calls the ledger API for payment status and the notifications API for delivery history. It does it like this:

```csharp
// VULNERABLE: forwards the user's token to downstream APIs.
var userToken = Request.Headers.Authorization.ToString();
_ledgerClient.DefaultRequestHeaders.Authorization = AuthenticationHeaderValue.Parse(userToken);
var status = await _ledgerClient.GetFromJsonAsync<PaymentStatus>($"/payments/{invoice.PaymentId}");
```

For this to work, the ledger API had been configured to accept tokens whose audience was the *invoices* API. And to make *that* work, the SPA asked Entra ID for a token with `Ledger.ReadWrite` scope, "in case we need it". So the browser held a token that could write to the ledger. The tester took it from `localStorage` and called the ledger API directly, skipping every check the invoices API makes.

Three problems in one design:

1. The ledger trusts tokens that weren't issued for it, so its `aud` check is meaningless.
2. The browser holds far more privilege than any screen needs.
3. Nobody can tell, in the ledger's logs, whether a call came from the invoices API or from a person with a stolen token.

### Thursday, 10:30: the quick fix that broke the demo

On Tuesday evening, a well-meaning engineer switched MSAL to `cacheLocation: "memoryStorage"`. No more tokens in `localStorage`. The tester's console trick now prints nothing.

On Thursday morning, Brijesh Talwar, the CEO, demos the merchant portal to an enterprise prospect. Every time he presses F5 or opens an invoice in a new tab, the portal sends him back to the Microsoft sign-in page. Five times in twenty minutes. The prospect asks, politely, whether the product is finished.

Brijesh's message to Shobha Venkat, the CTO, is short: "Fix it without undoing Tuesday's fix."

That is this chapter's central design problem. **An SPA using PKCE, keeping its access token in memory, loses the session on every refresh. How do you keep the user signed in without exposing a refresh token to XSS?** You'll answer it with the BFF pattern, and you'll also see the honest trade-offs of the browser-only alternative.

```mermaid
timeline
    title Week 2 at VaultPay
    Monday : MFA policy breaks the mobile app
           : ROPC cannot show a second factor
    Tuesday : Pen tester reads a refresh token from localStorage
            : Quick fix moves MSAL to memory storage
    Wednesday : Invoices API forwards user tokens to the ledger
              : Browser holds Ledger.ReadWrite
    Thursday : CEO demo signs out on every page refresh
    Friday : Flow-by-flow redesign agreed
```

### Friday: the whiteboard

| Client or call | Today | Problem | Target flow |
|---|---|---|---|
| iOS and Android apps | ROPC | No MFA, password collected by the app, forbidden by RFC 9700 | Authorization Code + PKCE via MSAL and the system browser, with broker |
| Angular merchant SPA | Auth code + PKCE, tokens in `localStorage` | Refresh token readable by any script | BFF: tokens on the server, `HttpOnly` cookie in the browser |
| React admin tools | Same as the SPA | Same, with higher privilege | BFF |
| Invoices API to ledger API | Forwards the user's token | Ledger accepts tokens not meant for it | On-Behalf-Of with a narrow ledger scope |
| Nightly export job | Client secret in `appsettings.json` | A secret to leak and rotate | Client credentials with a managed identity |
| Support CLI for engineers | Copies tokens from the browser | Tokens in tickets, as in Chapter 1 | Device code flow, restricted by Conditional Access |

## The protocol and mechanism, step by step

### OAuth in one picture: four roles and two kinds of client

**In plain English:** OAuth lets an app act for you with a limited key, instead of borrowing your password. The identity provider hands out the key, the API checks it, and you can take it back at any time.

Imagine a hotel valet key. You give the valet a key that starts the car and opens the driver's door, but not the boot or the glovebox. The valet never gets your house keys. That's OAuth: **delegated, limited access**, instead of handing over your master key, your password. Where the analogy breaks: a valet key is the same piece of metal for every valet, but an OAuth token is minted for one app, one API and one user, and it expires on its own within the hour.

OAuth has four roles:

- **Resource owner**: the user, say a café owner using VaultPay.
- **Client**: the app acting for the user, such as the mobile app, the SPA or the BFF.
- **Authorisation server**: Microsoft Entra ID, which authenticates the user and issues tokens.
- **Resource server**: the API, such as VaultPay's invoices API.

And two kinds of client, which decide most of the design:

- A **confidential client** runs where it can keep a secret: a server you control, such as a BFF, a web API or a worker. It authenticates to the token endpoint with a certificate, a federated credential or a managed identity.
- A **public client** runs on the user's device: an SPA, a mobile app or a CLI. Anything shipped to a device can be extracted, so it has no secret. PKCE and exact redirect URIs protect it instead.

The authorisation server exposes two main endpoints. Entra ID's are:

- `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize`, visited by the **browser**: the front channel.
- `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/token`, called by the **client directly**: the back channel.

Tokens should only ever travel on the back channel. The front channel carries a short-lived, one-time **code**.

```mermaid
flowchart TD
    S["Who or what is signing in?"] --> H{"A human<br/>is present?"}
    H -->|"no"| M{"Runs where a managed<br/>identity exists?"}
    M -->|"yes"| MI["Client credentials<br/>with managed identity"]
    M -->|"no, other cloud or CI"| FIC["Client credentials<br/>with workload identity federation"]
    H -->|"yes"| K{"Device has a browser<br/>and keyboard?"}
    K -->|"no"| DC["Device code flow,<br/>restricted by policy"]
    K -->|"yes"| B{"What kind<br/>of app?"}
    B -->|"browser SPA"| BFF["BFF: auth code plus PKCE<br/>on the server, cookie to browser"]
    B -->|"mobile or desktop"| PK["Auth code plus PKCE<br/>with the system browser"]
    B -->|"server-rendered web"| WC["Auth code plus PKCE,<br/>confidential client"]
    BFF --> API{"Does the API call<br/>another API for the user?"}
    PK --> API
    API -->|"yes"| OBO["On-Behalf-Of<br/>with narrower scope"]
```

> **Aha!** Notice what's missing from the diagram: implicit and password. RFC 9700 retired them. Every human sign-in now goes through the authorisation server's own pages, where MFA, Conditional Access and passkeys live. Your app never touches the password.

**A real-life example: one café owner, four roles.** At 08:30 the Corner Café owner opens VaultPay on her laptop to check last week's invoices. Here's who plays which part:

| Role | Who it is in this request | What it holds |
|---|---|---|
| Resource owner | The café owner | Her password, her passkey, her right to see her café's invoices |
| Client | The merchant BFF, acting for her | A session for her, and tokens it will never show her browser |
| Authorisation server | Microsoft Entra ID | Her account, MFA, Conditional Access, the record of consent |
| Resource server | The invoices API | Invoices for 18,000 merchants, of which she may see one café's |

One box can play two roles: when the invoices API calls the ledger for her, it's a resource server to the BFF and a client to the ledger. Assign roles per request, not per box.

> **Boundary check:** OAuth answers "may this app call this API for this user?" It doesn't answer "may this user see invoice 10442?" That's your API's own authorisation code, and it's where the worst bugs live ([Chapter 7](#sec-owasp-web-api)). OAuth also doesn't tell you who the user is; that's OpenID Connect, later in this section.

**Edge cases and exceptions:**

- **A "confidential" client shipped to a device is public.** A client secret baked into a mobile app or an Electron build can be pulled out in minutes. Register it as a public client and use PKCE.
- **A server can still be a public client.** A CLI running on a shared jump box has nowhere safe to keep a secret either. Treat "can keep a secret" as a property of where the code runs, not of what language it's written in.

> **Mini-challenge:** Classify each of VaultPay's clients as public or confidential: the `vpctl` support CLI, the nightly export job, the merchant BFF and the iOS app.

<details><summary>Answer</summary>

Public: the `vpctl` CLI and the iOS app, which run on devices VaultPay doesn't control. Confidential: the export job and the merchant BFF, which run on VaultPay's Azure compute and prove who they are with a managed identity.

</details>

### Authorization Code with PKCE, step by step

**In plain English:** the app sends you to the identity provider to sign in, and gets back a one-time code. It swaps the code for tokens in a separate, direct call. PKCE makes sure only the app that started the sign-in can do that swap.

**The everyday analogy:** a parcel collection slip comes through your letterbox, where a nosy neighbour could photograph it. But when you booked the delivery, you gave the counter a sealed fingerprint of a secret phrase, and at the counter you must say the phrase itself. The neighbour has the slip, not the phrase. Where the analogy breaks: the counter only ever holds the SHA-256 fingerprint, which can't be turned back into the phrase.

This is the flow you'll use most. Here it is for a browser-only SPA, as RFC 10017 calls it, with every HTTP message. Later sections move the same flow into a BFF.

**Step 0: make a PKCE pair.** Before redirecting, the client makes a random **code verifier**: 43 to 128 characters of high-entropy text. It hashes it with SHA-256 and base64url-encodes the result to get the **code challenge**. It keeps the verifier secret, in memory or session storage, and sends only the challenge. PKCE is RFC 7636.

```ts
// PKCE in the browser, as MSAL does it internally
const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));          // 43 chars
const challenge = base64url(new Uint8Array(
  await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
```

**Step 1: send the browser to the authorise endpoint.** The front channel carries no secrets, only the challenge:

```http
GET /7d1e...-vaultpay-tenant/oauth2/v2.0/authorize
    ?client_id=c0ffee00-angular-spa
    &response_type=code
    &redirect_uri=https%3A%2F%2Fapp.vaultpay.example%2Fauth%2Fcallback
    &response_mode=query
    &scope=openid%20profile%20offline_access%20api%3A%2F%2Fvaultpay-invoices%2FInvoices.Read
    &state=Zq3nX8...                     (random, ties the response to this browser tab)
    &nonce=k9Lr2w...                     (random, goes into the ID token)
    &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
    &code_challenge_method=S256 HTTP/1.1
Host: login.microsoftonline.com
```

**Step 2: the user signs in at Entra ID**, with whatever Conditional Access demands: MFA, a passkey, a compliant device. The app sees none of it.

**Step 3: Entra ID redirects back with a one-time code:**

```http
HTTP/1.1 302 Found
Location: https://app.vaultpay.example/auth/callback?code=0.AVYA...&state=Zq3nX8...
```

The client checks that `state` matches what it sent. If it doesn't, it stops: that's a CSRF or mix-up attempt.

**Step 4: redeem the code on the back channel, with the verifier:**

```http
POST /7d1e...-vaultpay-tenant/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Origin: https://app.vaultpay.example
Content-Type: application/x-www-form-urlencoded

client_id=c0ffee00-angular-spa
&grant_type=authorization_code
&code=0.AVYA...
&redirect_uri=https%3A%2F%2Fapp.vaultpay.example%2Fauth%2Fcallback
&code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
&scope=openid%20profile%20offline_access%20api%3A%2F%2Fvaultpay-invoices%2FInvoices.Read
```

Entra ID hashes the verifier, compares it with the challenge from step 1, and only then issues tokens:

```http
HTTP/1.1 200 OK
Content-Type: application/json
Access-Control-Allow-Origin: https://app.vaultpay.example

{
  "token_type": "Bearer",
  "scope": "api://vaultpay-invoices/Invoices.Read",
  "expires_in": 4385,
  "access_token": "eyJ0eXAiOiJKV1Qi...",
  "refresh_token": "1.AVYA...",
  "id_token": "eyJ0eXAiOiJKV1Qi..."
}
```

The `Origin` header and the CORS response header matter: Entra ID only allows a browser to redeem codes at the token endpoint for redirect URIs registered under the **SPA** platform. It also caps refresh tokens for SPAs at 24 hours.

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant
    participant SPA as Angular SPA
    participant E as Microsoft Entra ID
    participant API as Invoices API
    SPA->>SPA: create code_verifier, code_challenge = BASE64URL of SHA256 of verifier
    SPA->>U: redirect the browser
    U->>E: GET /tenant/oauth2/v2.0/authorize with response_type code, client_id, redirect_uri, scope, state, nonce, code_challenge, method S256
    E->>U: sign-in page, MFA, Conditional Access
    U->>E: credentials and second factor
    E-->>U: 302 Location app callback with code and state
    U->>SPA: GET /auth/callback with code and state
    SPA->>SPA: check state matches
    SPA->>E: POST /tenant/oauth2/v2.0/token with grant_type authorization_code, code, redirect_uri, code_verifier
    E->>E: SHA256 of verifier equals stored challenge, redirect_uri exact match
    E-->>SPA: 200 JSON access_token, id_token, refresh_token, expires_in
    SPA->>SPA: validate id_token nonce, keep tokens in memory
    SPA->>API: GET /invoices with Authorization Bearer access_token
    API-->>SPA: 200 invoices
```

**Why PKCE matters.** Without PKCE, anyone who intercepts the code in step 3 can redeem it. On mobile, a malicious app registered for the same custom URL scheme can receive the redirect. In the browser, the code can leak through logs, browser history or a `Referer` header. With PKCE, the code is useless without the verifier, which never left the client. RFC 9700 recommends PKCE for **all** clients, confidential ones included, because it also defends against code injection.

**Exact redirect URI matching.** RFC 9700 also requires the authorisation server to compare redirect URIs exactly, with no wildcards. Open redirects and wildcard subdomains have been the cause of many real account takeovers, because they let an attacker steer the code to a page they control. In Entra ID, register exact URIs and audit them, as [Chapter 3](#sec-entra-authz) shows.

**A real-life example: the stolen code that bought nothing.** In the pen test's second week, the tester plants a harmless "analytics" browser extension on a test laptop. It logs every URL the browser visits, including the callback `https://app.vaultpay.example/auth/callback?code=0.AVYA...&state=Zq3nX8...`. Here's what each party can do with what it holds:

| Who | Holds | Calls the token endpoint with | Result |
|---|---|---|---|
| The SPA in the café owner's tab | Code and verifier | `code` and `code_verifier=dBjft...` | 200, tokens issued |
| The extension, 20 seconds later | Code only | `code`, no verifier | 400 `invalid_grant`: PKCE verification failed |
| The extension, guessing | Code and a made-up verifier | `code` and a random string | 400 `invalid_grant`: hash doesn't match the challenge |
| The extension, replaying | The code, after the SPA used it | `code` again | 400 `invalid_grant`: code already redeemed |

The verifier is 32 random bytes: a 256-bit guess. The code also expires within minutes and works once; check the current docs for Entra ID's exact lifetime.

> **Boundary check:** PKCE protects the **code on its way back**. It does nothing for the tokens once they're issued. If an attacker's script runs inside the SPA's own page, it doesn't need to steal the code: it can call the token endpoint itself, or read tokens from memory. That's why the BFF section exists.

**Edge cases and exceptions:**

- **`code_challenge_method=plain`.** It sends the verifier itself as the challenge, so anyone who sees the front channel sees the secret. Always use `S256`.
- **Two tabs signing in at once.** If the verifier sits under one fixed storage key, the second tab overwrites the first, and the first tab's redemption fails. Key the stored verifier by `state`. MSAL does this for you.
- **A slow user, or another browser.** The code expires, or the callback opens in a browser profile that doesn't hold the verifier. Treat `invalid_grant` on redemption as "start again", never as "retry the same code".

> **Mini-challenge:** A developer writes the SPA's own PKCE helper and stores the verifier in `localStorage` under the key `pkce_verifier`, "so it survives the redirect". Name two things wrong with that.

<details><summary>Answer</summary>

First, it's persisted in `localStorage`, where any script on the page can read it for as long as it stays there, and nothing cleans it up after use. `sessionStorage`, keyed by `state` and deleted on redemption, is the minimum. Second, a single fixed key means two tabs signing in at the same time overwrite each other's verifier, so one of them always fails. The real fix is not to write your own: MSAL, or a BFF where the verifier never reaches the browser at all.

</details>

### Why the implicit grant is dead

**In plain English:** the implicit grant handed the access token straight back in the browser's address bar. It was a workaround for old browsers, and it leaks tokens to anything that can see a URL.

**The everyday analogy:** it's like a locksmith posting your new front-door key through the letterbox in a clear envelope, instead of asking you to collect it at the counter with ID. Quick, and it usually arrives. But everyone who passes the door can see it, and nobody checks who picks it up.

The implicit grant (`response_type=token`) was designed in 2012 for browsers that couldn't make cross-origin `POST` requests. It skipped the code and returned the access token directly in the URL fragment:

```http
HTTP/1.1 302 Found
Location: https://app.vaultpay.example/callback#access_token=eyJ0eXAi...&token_type=Bearer&expires_in=3599&state=Zq3nX8...
```

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant E as Authorisation server
    participant Ext as Script, extension or log
    B->>E: GET /authorize with response_type token
    E-->>B: 302 to callback with access_token in the URL fragment
    B->>B: token now in history and visible to every script on the page
    Ext->>B: read location.hash or history
    Ext-->>Ext: token exfiltrated, valid until exp
    Note over B,E: No PKCE, no client authentication, no refresh token, no way to sender-constrain the token
```

RFC 9700 says clients SHOULD NOT use it, and the reasons are all in that diagram:

- The **access token travels through the front channel**, where history, extensions, proxies and logs can see it.
- There's **no way to bind** the response to the client: no PKCE, no client authentication. Token injection is easy.
- There's **no refresh token**, so apps renewed silently with hidden iframes, which third-party cookie blocking now breaks.
- Since 2015, CORS has let browsers redeem codes on the back channel, so the original reason has gone.

In Entra ID, implicit grant is a per-app checkbox. VaultPay's audit found it ticked on four app registrations that no longer needed it. Aniket unticks them in week 2, and an Azure Policy-style check in the identity pipeline keeps them unticked.

**A real-life example: unticking four boxes safely.** Aniket checks which library each app ships before unticking. Three use MSAL.js 2 or later, which uses the code flow, so the boxes go. The fourth is a legacy server-rendered page using `response_type=code id_token` with `form_post`: it loses the access token box at once, and keeps the ID token box on the risk register, with an owner and a date, until its sign-in moves to the plain code flow.

> **Boundary check:** "Implicit is dead" is about **access tokens in the URL**. An ID token returned by `form_post` in a hybrid flow travels in a form body, not a fragment, and some older server-side libraries still rely on it. Migrate those deliberately; don't break them by surprise.

**Edge cases and exceptions:**

- **MSAL.js 1.x uses implicit.** If an SPA still ships it, unticking the box breaks sign-in. Upgrade the library first, then untick.

### Mobile apps: the system browser, claimed links and the broker

**In plain English:** a mobile app shouldn't draw its own sign-in page. It should open the phone's real browser, or Microsoft's broker app, let the user sign in there, and get a one-time code back through a link only it can receive.

**The everyday analogy:** paying in a restaurant. An embedded web view is the waiter taking your card into the back room. The system browser is the card machine brought to your table, with the bank's name on the screen and your hand over the keypad. Where the analogy breaks: users don't always read the domain on the system sheet, so the protection is technical (the app truly can't see the page), not just a reassuring look.

Native apps follow RFC 8252, *OAuth 2.0 for Native Apps*. The rules are simple:

1. **Use the system browser**, never an embedded web view. On iOS that's `ASWebAuthenticationSession`. On Android it's Custom Tabs. The app can't read what the user types, and the user's existing session and passkeys work.
2. **Use PKCE**, always.
3. **Prefer claimed HTTPS redirects** (Universal Links on iOS, App Links on Android) over custom URL schemes such as `vaultpay://`. Only the app that proves ownership of `vaultpay.example` can receive the redirect.
4. **Use a broker where available.** On iOS and Android, MSAL can hand sign-in to Microsoft Authenticator or the Company Portal. The broker gives single sign-on across apps, supports device-based Conditional Access, and can bind tokens to the device.

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant
    participant App as VaultPay iOS app with MSAL
    participant Br as Broker or system browser
    participant E as Microsoft Entra ID
    participant API as Invoices API
    App->>App: create PKCE verifier and challenge
    App->>Br: open authorize URL with code_challenge, redirect_uri https app link
    Br->>E: GET /tenant/oauth2/v2.0/authorize with response_type code, PKCE, state
    E->>U: sign-in with passkey or MFA
    U->>E: approve
    E-->>Br: 302 to the claimed https redirect with code and state
    Br-->>App: OS delivers the link only to the verified app
    App->>E: POST /tenant/oauth2/v2.0/token with code and code_verifier, no secret
    E-->>App: 200 access_token, refresh_token, id_token
    App->>App: store refresh token in the Keychain via MSAL
    App->>API: GET /invoices with Bearer token
    API-->>App: 200
```

Sonal's team rebuilds sign-in in two sprints. The native username and password screen goes. In its place: a "Sign in with VaultPay" button that opens the system sheet, Entra ID's own page, then back to the app. MFA works on day one, and so do passkeys, which merchants turn out to prefer.

**A real-life example: one tap, traced.** A merchant admin on Android taps **Sign in with VaultPay** in version 5.0 of the app:

1. MSAL makes a PKCE pair and checks for a broker. Authenticator is installed, so the broker handles the sign-in.
2. The broker already has her work session, so she approves with a fingerprint. No password is typed anywhere.
3. Entra ID evaluates Conditional Access, including MFA, and returns a code to the broker.
4. The broker hands the code back to the VaultPay app, which redeems it with the verifier and stores the refresh token through MSAL in the Android Keystore.
5. On a second phone with no broker installed, step 1 falls back to Custom Tabs, and the code comes back through the verified App Link instead.

> **Boundary check:** the system browser stops the **app** from seeing credentials. It doesn't make a malicious app safe: a fake "VaultPay" app can still open the real sign-in page and ask for its own tokens.

**Edge cases and exceptions:**

- **MSAL's broker redirect URIs are custom schemes.** MSAL's own `msauth...` redirect URIs aren't HTTPS links. The broker protects them by checking the app's signing certificate hash on Android and its bundle ID on iOS. Follow the MSAL docs for these exactly; check the current docs for the format.
- **The App Link file disappears.** Claimed links need `apple-app-site-association` or `assetlinks.json` under `/.well-known/` on the domain. A website redeploy that drops it silently sends redirects to the browser instead of the app. Check it in the web pipeline.
- **No broker, but a device-based policy.** A policy requiring a compliant device can only be satisfied through the broker. Without it, sign-in fails. Tell users to install Authenticator or the Company Portal, or scope the policy deliberately.

> **Mini-challenge:** To keep the "native feel", a developer proposes showing Entra ID's real sign-in page inside a styled embedded web view. "It's Microsoft's page, so it's safe." Is it?

<details><summary>Answer</summary>

No. An embedded web view runs inside the app's process, so the app can read every keystroke and inject script into the page, which is exactly what RFC 8252 forbids. It also loses the system browser's session and saved passkeys, so single sign-on breaks. Use the system browser or the broker.

</details>

> **Try this yourself:** On your phone, sign in to any app that uses `ASWebAuthenticationSession`. Notice the system sheet saying the app "wants to use" a domain to sign in. That prompt is the OS telling the user the app *can't* see the page. An embedded web view gives no such promise.

### OpenID Connect: who signed in

**In plain English:** OpenID Connect adds a signed note to the OAuth exchange that says who signed in, when and how. The app reads the note; the API never should.

**The everyday analogy:** at a hotel, reception checks your passport and hands you two things: a **receipt** saying "Guest: the Corner Café owner, checked in 09:02, passport verified" and a **keycard**. The receipt is for you (the client). The keycard is for the door (the API). Showing the receipt at the door is pointless, and a door that accepted receipts would let in anyone who ever stayed at any hotel.

OAuth answers "may this app call this API?". It says nothing about *who* the user is. OIDC adds that, with four pieces.

1. **The `openid` scope.** Asking for it turns an OAuth request into an OIDC request. `profile` and `email` add claims, and `offline_access` asks for a refresh token.
2. **The ID token.** A JWT whose audience is the **client**, carrying `sub`, `oid`, `tid`, `name`, `preferred_username`, `auth_time` and `amr` (how the user authenticated). The client validates it the same way Chapter 1 described, with the client's own ID as the audience.
3. **The `nonce`.** The client sends a random `nonce` in the authorise request and checks that the ID token carries the same value. This binds the ID token to *this* sign-in attempt, so a token captured from another session can't be replayed into this one.
4. **Discovery and userinfo.** `.well-known/openid-configuration` tells clients every endpoint and key location. The `userinfo` endpoint returns claims for an access token. In Entra ID it's `https://graph.microsoft.com/oidc/userinfo`, and the ID token usually already has what you need.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client or BFF
    participant E as Microsoft Entra ID
    participant G as Microsoft Graph userinfo
    C->>E: GET /tenant/v2.0/.well-known/openid-configuration
    E-->>C: 200 JSON issuer, authorization_endpoint, token_endpoint, jwks_uri, userinfo_endpoint
    C->>E: GET /tenant/discovery/v2.0/keys
    E-->>C: 200 JWKS
    Note over C,E: authorize with scope openid profile email and a fresh nonce, then redeem the code
    E-->>C: 200 id_token with aud client_id, nonce, auth_time, amr
    C->>C: verify signature, iss, aud equals own client_id, exp, nonce equals the one sent
    C->>G: GET /oidc/userinfo with Bearer access token for Graph
    G-->>C: 200 JSON sub, name, email
```

**A real-life example: what the BFF reads, and what it ignores.** The café owner signs in at 09:02 with a passkey. The BFF receives an ID token and keeps the user key and the sign-in facts, nothing more:

| Claim | Value (illustrative) | What the BFF does with it |
|---|---|---|
| `aud` | The BFF's own client ID | Rejects the token if it's anything else |
| `nonce` | The value it sent at 09:01 | Rejects a token from any other sign-in attempt |
| `tid` and `oid` | The tenant and the user's object ID | Uses the pair as the session's user key |
| `amr` | `["fido"]` | Shows "signed in with a passkey" on the security page |
| `email` | `owner@corner-cafe.example` | Displays it; never uses it as a key |

> **Boundary check:** an ID token describes **one sign-in event**. It isn't a session, and it isn't kept fresh. If an admin disables the user at 10:00, the ID token from 09:02 still validates. Session revocation is the BFF's job, through short sessions, refresh failures and Entra ID's sign-out signals.

**Edge cases and exceptions:**

- **`email` and `preferred_username` can change**, and they're not verified for every account type. Key users on `oid` with `tid`, or on `sub`. In Entra ID, `sub` is pairwise per application, so the same user has a different `sub` in each app; `oid` is the same across apps in a tenant.
- **No `nonce` after a refresh.** ID tokens returned from a refresh token grant may not carry the nonce. The libraries know this; a hand-written validator that always demands it will log users out.

> **Watch out!** The ID token proves who signed in *to the client*. It is never a credential for an API. If VaultPay's SPA sends the ID token to the invoices API "because it has the user's name in it", every app the user ever signed in to has a token the API would accept. Chapter 1 covers why.

### The BFF and token-handler pattern: tokens never reach the browser

**In plain English:** a small server next to the web app does the signing in and keeps the tokens. The browser only gets a cookie that scripts can't read.

Here's the core idea. The browser is the most hostile place your code runs: it executes third-party scripts, extensions and whatever an XSS bug injects. So don't keep credentials there. Put a small server, the **Backend for Frontend**, on the same site as the SPA. The BFF is a **confidential client**. It runs the Authorization Code + PKCE flow, keeps the tokens in a server-side cache, and gives the browser only a session cookie that JavaScript can't read. When the SPA calls `/api/invoices`, the BFF looks up the session, attaches the right access token and forwards the call. That forwarding part is the **token handler**.

RFC 10017 (BCP 212, August 2026) ranks the three browser architectures in this order:

1. **Backend for Frontend.** Tokens stay on the server. The browser has a cookie. The strongest option.
2. **Token-mediating backend.** The backend runs the flow and keeps the refresh token, but hands *access tokens* to the browser, which calls APIs directly. Better than browser-only, because the long-lived credential stays on the server, but an XSS attacker can still steal short-lived access tokens.
3. **Browser-based OAuth client.** The SPA does everything itself, as in the previous section. Acceptable only when the risk is low, and with every mitigation turned on.

The analogy: the BFF is a cloakroom. You hand over your coat, which is your tokens, and get a numbered ticket, which is the cookie. The ticket is useless outside this cloakroom, and nobody can pick your pocket for the coat, because you're not carrying it. Where the analogy breaks: a cloakroom ticket gets your coat back. The BFF's cookie never returns the tokens to you; it only lets the attendant use them for you, on this site, while you're standing at the counter.

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant browser
    participant BFF as VaultPay BFF on app.vaultpay.example
    participant Cache as Token cache, encrypted
    participant E as Microsoft Entra ID
    participant API as Invoices API
    U->>BFF: GET /bff/login
    BFF->>BFF: create state, nonce, PKCE verifier in a short-lived encrypted cookie
    BFF-->>U: 302 to Entra authorize with response_type code, code_challenge, response_mode form_post
    U->>E: GET /tenant/oauth2/v2.0/authorize
    E->>U: sign in with MFA
    E-->>U: auto-submitting form POST to /signin-oidc with code, state
    U->>BFF: POST /signin-oidc with code and state
    BFF->>E: POST /token with code, code_verifier, client_assertion from managed identity
    E-->>BFF: 200 access_token, refresh_token, id_token
    BFF->>Cache: store tokens under session key
    BFF-->>U: 302 to / with Set-Cookie __Host-vp-session, HttpOnly, Secure, SameSite=Strict, Path=/
    U->>BFF: GET /api/invoices with Cookie __Host-vp-session and header X-CSRF 1
    BFF->>BFF: check X-CSRF header and Origin, load session
    BFF->>Cache: get access token for Invoices.Read, refresh silently if expired
    BFF->>API: GET /invoices with Authorization Bearer access_token, no cookie forwarded
    API-->>BFF: 200 invoices
    BFF-->>U: 200 invoices
```

#### The cookie: four attributes and a prefix

The session cookie is now the user's credential, so it gets every protection the browser offers:

```http
Set-Cookie: __Host-vp-session=CfDJ8N...; Path=/; Secure; HttpOnly; SameSite=Strict
```

| Attribute | What it does | What it stops |
|---|---|---|
| `HttpOnly` | JavaScript can't read the cookie | XSS stealing the session |
| `Secure` | Sent only over HTTPS | Network sniffing, downgrade |
| `SameSite=Strict` | Not sent on any cross-site request | Most CSRF, cross-site leaks |
| `Path=/` | Valid for the whole app | Required by the `__Host-` prefix |
| `__Host-` prefix | Browser enforces `Secure`, `Path=/` and *no* `Domain` attribute | A sibling subdomain overwriting or reading the cookie |

**`Strict` or `Lax`?** With `Strict`, the cookie isn't sent when the user arrives from another site, for example by clicking a link in an email. For an SPA, that's usually fine: the HTML page doesn't need the cookie, and the SPA's own `fetch` calls are same-site, so they carry it. If your BFF also server-renders pages that need the session on first arrival, use `Lax`, which sends the cookie on top-level `GET` navigations only.

The OIDC handler's own short-lived **correlation and nonce cookies** are a special case. With `response_mode=form_post`, Entra ID's page *posts* the code back to your site, cross-site. Those cookies must be `SameSite=None; Secure`, or the callback fails. ASP.NET Core sets them correctly. Don't "harden" them to `Strict`.

#### CSRF: the price of cookies

Cookies are sent automatically, so a malicious site could try to make the user's browser call `POST /api/payouts`. Three layers stop it:

1. `SameSite=Strict` (or `Lax`) means the browser won't attach the cookie to cross-site requests.
2. The BFF requires a **custom header**, such as `X-CSRF: 1`, on every `/api` call. A cross-site form can't set custom headers, and a cross-site `fetch` with one triggers a CORS preflight the BFF never approves.
3. The BFF checks the `Origin` header against its own origin on state-changing requests.

Angular's `HttpClient` XSRF support and the Angular interceptor that adds the header are in the Angular track.

> 🔗 **Frontend implementation:** Angular's interceptor chain, the `withXsrfConfiguration` setup and the BFF calls are in [HTTP, interceptors and security](#ng-http/h-the-production-code). React's version, including where tokens live and a BFF session flow in Next.js route handlers, is in [frontend security](#react-security/h-the-production-code).

#### What the BFF must and mustn't do

- **Must** be a confidential client, authenticated with a certificate or, better, a federated credential backed by a managed identity.
- **Must** keep tokens in a server-side cache: in memory for a single instance, or a distributed cache such as Azure Managed Redis, **encrypted**, for many instances.
- **Must** strip the browser's `Cookie` header before forwarding to APIs, and attach only the access token for *that* API's scopes.
- **Must not** become a second business-logic layer. It's a security and shaping layer. [The BFF pattern](#dp-gateway-bff/h-pattern-backends-for-frontends) explains what belongs in it.
- **Must not** expose a generic "proxy anything" route. Each route maps to one downstream API with one set of scopes.

```mermaid
flowchart LR
    U["Merchant browser<br/>Angular SPA"] -->|"cookie only"| FD["Azure Front Door<br/>WAF"]
    FD --> BFF["Merchant BFF<br/>App Service"]
    BFF -->|"OIDC code flow"| ENTRA["Microsoft Entra ID"]
    BFF --> REDIS["Azure Managed Redis<br/>encrypted token cache"]
    BFF -->|"Bearer token"| APIM["Azure API Management"]
    APIM --> INV["Invoices API"]
    INV -->|"OBO token"| LED["Ledger API"]
    MI["Managed Identity"] -.->|"client assertion"| BFF
```

**A real-life example: three clicks, one hour apart.** The café owner signs in at 09:00 and gets an access token that lasts about an hour (illustrative).

| Time | Browser sends | BFF does | Calls to Entra ID |
|---|---|---|---|
| 09:01 | `GET /api/invoices` with the cookie and `X-CSRF: 1` | Finds the session, token in cache, forwards | 0 |
| 09:40 | `GET /api/invoices/10442` | Same token, 20 minutes left | 0 |
| 10:05 | `POST /api/payouts/approve` | Token expired: redeems the refresh token once, caches the new pair, asks for `Payouts.Approve` | 1 |

> **Boundary check:** the BFF only works when the SPA and the BFF are on the **same site**. Put the SPA on a CDN domain and the BFF on another, and the session cookie becomes third-party, which browsers increasingly block. And the BFF doesn't stop an attacker's script in an open tab from using the session; it stops them from taking it away.

**Edge cases and exceptions:**

- **The cookie is valid but the cache is empty.** Redis was flushed or an entry was evicted. The session looks signed in, but token acquisition throws. Catch it and return `401` so the SPA sends the user to `/bff/login`, rather than a `500`.
- **Scaling out signs everyone out.** The cookie is encrypted with ASP.NET Core Data Protection keys. If each instance has its own keys, a cookie made by one is rubbish to another. Store the key ring centrally and protect it with Key Vault.
- **Downloads and the CSRF header.** A plain `<a href="/api/invoices/10442/pdf">` can't send `X-CSRF: 1`, so the guard returns `403`. Download with `fetch` and a blob, or give safe, read-only downloads their own route with an `Origin` and `Sec-Fetch-Site` check.
- **A compromised sibling subdomain is same-site.** `SameSite` works on the registrable domain, so `blog.vaultpay.example` is the same site as `app.vaultpay.example`. The `__Host-` prefix and the exact `Origin` check keep a hacked marketing site out.

> **Mini-challenge:** Brijesh clicks a link in an email to `https://app.vaultpay.example/invoices/10442`. The cookie is `SameSite=Strict`. Does he land signed in?

<details><summary>Answer</summary>

Yes. The top-level navigation from the email is cross-site, so that one request arrives without the cookie, but it only fetches `index.html`, which needs no session. The SPA then calls `GET /bff/user` from the page itself, which is a same-site request, so the browser attaches the cookie and the BFF returns his name and roles. `Strict` only bites when the first request needs the session, such as a server-rendered page; that's when you choose `Lax`.

</details>

#### The BFF session lifecycle

```mermaid
stateDiagram-v2
    [*] --> Anonymous
    Anonymous --> SigningIn: GET /bff/login
    SigningIn --> Active: code redeemed, cookie set
    SigningIn --> Anonymous: state or nonce mismatch
    Active --> Active: API call, access token served from cache
    Active --> Refreshing: access token near expiry
    Refreshing --> Active: refresh token redeemed and rotated
    Refreshing --> Reauth: invalid_grant or claims challenge
    Reauth --> SigningIn: redirect to Entra
    Active --> SignedOut: user signs out or idle timeout
    Active --> SignedOut: sessions revoked by admin
    SignedOut --> [*]
```

### The follow-up: an SPA that forgets you on refresh

Back to Thursday's demo. The SPA uses PKCE correctly, and keeps the access token in memory, because Tuesday's fix took it out of `localStorage`. But memory is wiped on every page load. On F5, the SPA starts with nothing, so MSAL sends Brijesh to sign in again. A new tab is a new page, with new, empty memory.

There are really only four ways out, and each has a cost.

**In plain English:** a token kept only in the page's memory vanishes on every reload. Each option below either moves it somewhere that survives, or fetches a new one quickly.

**The everyday analogy:** memory storage is writing the door code on your hand in washable ink. Nobody can read it from your coat pocket, but every time you wash your hands (press F5), it's gone and you have to ask reception again.

**Option A: the BFF.** Move the tokens to the server. The `HttpOnly` cookie survives refreshes and new tabs, because the browser stores it, and JavaScript still can't read it. On F5, the SPA calls `GET /bff/user`, gets the user's name and roles from the session, and carries on. Nothing about the user's tokens is in the browser at all. This is RFC 10017's first choice, and it's what VaultPay ships for the merchant portal and the admin tools.

**Option B: MSAL with memory storage plus silent renew.** Keep the browser-only architecture. On load, with an empty cache, call MSAL's `ssoSilent`. MSAL opens a **hidden iframe** to Entra ID's authorise endpoint with `prompt=none`. If the user still has a session cookie at `login.microsoftonline.com`, Entra ID returns a code to the iframe, and MSAL redeems it for fresh tokens. No visible redirect. The refresh token lives only in memory for that page's lifetime.

The catch: from inside your page, `login.microsoftonline.com` is a **third-party** context. Safari and Firefox block third-party cookies by default, and Chrome's plans have changed several times; check the current state. When the cookie is blocked, the iframe gets "login required", and the silent renew fails.

**Option B2: memory storage plus a redirect bounce.** When the iframe fails, do the same `prompt=none` request as a top-level redirect. First-party cookies work there, so the user is bounced to Entra ID and straight back, signed in, in about a second, with a visible flash. It works everywhere, but every F5 is a round trip, and deep links need care to restore state.

**Option C: MSAL with `sessionStorage`.** Tokens survive F5 in the same tab, but not new tabs. Any XSS can read them, the same as `localStorage`, just scoped to one tab. It's MSAL's default, and it's what most browser-only apps actually run with. It's a trade-off, not a fix.

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant
    participant SPA as SPA with MSAL memory cache
    participant IF as Hidden iframe
    participant E as Microsoft Entra ID
    participant BFF as BFF alternative
    U->>SPA: presses F5, memory cleared
    SPA->>SPA: cache empty, no tokens
    SPA->>IF: ssoSilent with login_hint
    IF->>E: GET /authorize with prompt none, PKCE, in a third-party context
    alt third-party cookies allowed
        E-->>IF: 302 with code
        IF-->>SPA: code
        SPA->>E: POST /token with code and verifier
        E-->>SPA: new tokens, user stays signed in
    else third-party cookies blocked, Safari and Firefox defaults
        E-->>IF: error login_required
        IF-->>SPA: silent renew failed
        SPA->>E: top-level redirect GET /authorize with prompt none
        E-->>SPA: 302 back with code, visible bounce
    end
    Note over U,BFF: With a BFF the same F5 is one request
    U->>BFF: GET /bff/user with HttpOnly session cookie
    BFF-->>U: 200 user name and roles, no tokens
```

| | A. BFF | B. Memory + iframe renew | B2. Memory + redirect bounce | C. `sessionStorage` |
|---|---|---|---|---|
| Survives F5 | Yes | Only if third-party cookies allowed | Yes, with a visible bounce | Yes, same tab only |
| Survives a new tab | Yes | Same as F5 | Yes, with a bounce | No |
| Refresh token reachable by XSS | **No** | Yes, while the page is open | Yes, while the page is open | **Yes, and persisted** |
| Access token reachable by XSS | **No** | Yes | Yes | Yes |
| What XSS can do | Act through the BFF while the tab is open | Steal tokens and use them anywhere | Steal tokens and use them anywhere | Steal tokens and use them anywhere |
| Extra infrastructure | A BFF and a token cache | None | None | None |
| CSRF to handle | Yes: `SameSite`, custom header, `Origin` | No | No | No |
| RFC 10017 ranking | First | Third, browser-based client | Third | Third, with storage risk |

```mermaid
quadrantChart
    title Keeping an SPA signed in, security against user experience
    x-axis Worse experience --> Better experience
    y-axis Weaker token protection --> Stronger token protection
    quadrant-1 Aim here
    quadrant-2 Safe but annoying
    quadrant-3 Avoid
    quadrant-4 Pleasant but exposed
    BFF with HttpOnly cookie: [0.85, 0.9]
    Memory plus redirect bounce: [0.45, 0.6]
    Memory plus iframe renew: [0.6, 0.55]
    Memory only, sign in every F5: [0.1, 0.65]
    sessionStorage: [0.7, 0.3]
    localStorage: [0.9, 0.1]
```

**VaultPay's decision.** The merchant portal moves payments and the admin tools issue refunds, so both go behind a BFF (option A). One read-only internal dashboard, used only on managed devices, keeps MSAL in memory with redirect-bounce renewal (option B2), with a written exception in the risk register, reviewed every six months. Nothing uses `localStorage` any more, and a lint rule fails the build if `cacheLocation` is set to it.

> **Aha!** The BFF doesn't make XSS harmless. An attacker with script on your page can still call `/api/payouts` through the BFF while the victim's tab is open. What it removes is *exfiltration*: nothing the attacker steals works anywhere else, or after the tab closes. That turns "rotate every merchant's session" into "fix the XSS bug". Pair it with CSP and output encoding from [Chapter 7](#sec-owasp-web-api).

> **Mini-challenge:** Shobha asks: "If the BFF holds tokens, isn't the BFF now the juiciest target? What stops an attacker who compromises it from using every merchant's tokens?" What do you answer?

<details><summary>Answer</summary>

Yes, the BFF concentrates risk, so you defend it like the credential store it is. The token cache is encrypted at rest, keyed per session, and lives in a private Redis instance reachable only over a Private Endpoint. The BFF authenticates to Entra ID with a managed-identity-backed federated credential, so there's no client secret to steal. It requests only the scopes each route needs, so a compromise yields narrow tokens. Access tokens are short-lived, and session revocation kills refresh. And a server you patch, monitor and deploy through a pipeline is a far smaller and more defensible attack surface than tens of thousands of browsers running third-party scripts. Concentrating risk where you can defend it is the point.

</details>

> **Boundary check:** every browser-only option (B, B2 and C) leaves access tokens readable by an attacker's script, and all of them ride on Entra ID's own session cookie. When that session ends, or Conditional Access sign-in frequency demands a fresh sign-in, every option, the BFF included, sends the user back to sign in. That's policy working, not a bug.

**Edge cases and exceptions:**

- **Deep links on a bounce.** Option B2 leaves the page. Save the intended route (in MSAL's `state`, or `sessionStorage`) before redirecting, or users land on the home page every time.

### Refresh tokens: rotation and reuse detection

**In plain English:** a refresh token is a longer-lived ticket that buys new access tokens. Each time you use it, you get a fresh one back, and the old one should never be seen again.

**The everyday analogy:** a library card that's swapped at every visit. You hand in the old card and walk out with a new one. If someone turns up with a card already handed in, the library knows a copy exists and cancels every card in that chain, yours included. Where the analogy breaks: the library can't tell which of the two people is the real member, so both are sent back to the desk.

Access tokens are short-lived on purpose. A **refresh token** lets the client get new ones without asking the user again:

```http
POST /7d1e...-vaultpay-tenant/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Content-Type: application/x-www-form-urlencoded

client_id=7e57bff0-merchant-bff
&grant_type=refresh_token
&refresh_token=1.AVYA...RT1
&scope=api%3A%2F%2Fvaultpay-invoices%2FInvoices.Read
&client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer
&client_assertion=eyJhbGciOiJSUzI1NiIs...
```

**Rotation** means every refresh returns a *new* refresh token, and the client must use the new one next time. **Reuse detection** means that if an old one ever comes back, the authorisation server assumes it was stolen. It can't tell the thief from the real client, so it revokes the whole token family, and both must sign in again. RFC 9700 requires refresh tokens for public clients to be either **sender-constrained** or **rotated**.

```mermaid
sequenceDiagram
    autonumber
    participant C as Legitimate client
    participant X as Attacker with a copy of RT1
    participant AS as Authorisation server
    C->>AS: POST /token with grant_type refresh_token, RT1
    AS-->>C: 200 new access token and RT2, RT1 marked used
    X->>AS: POST /token with grant_type refresh_token, RT1
    AS->>AS: RT1 already used, reuse detected
    AS->>AS: revoke the whole family, RT2 included
    AS-->>X: 400 invalid_grant
    C->>AS: POST /token with RT2
    AS-->>C: 400 invalid_grant, user must sign in again
    Note over C,AS: The user sees one extra sign-in, and the stolen token is worthless
```

Entra ID issues a new refresh token on every redemption. How strictly it detects reuse, and how it treats old tokens, is Entra ID's internal behaviour, so check the current docs rather than relying on it as your only control. For your own clients, the rules that matter are:

- **Single-flight refresh.** When 14 requests hit a 401 together, only *one* should refresh. The others wait for its result. Without that, a rotating authorisation server sees 13 "reuses" and revokes the session. The Angular track shows the interceptor that does this in [how it works in plain English](#ng-http/h-how-it-works-in-plain-english). In a BFF, MSAL's token cache handles it.
- **Store the newest token atomically.** In a distributed cache, a race between two BFF instances can write the older token last.
- **Never log refresh tokens**, and never send them anywhere except the token endpoint.

**A real-life example: two BFF instances, one session.** At 10:05 two requests from the café owner's tab land on two BFF instances, A and B, at the same moment. Both see an expired access token, and both hold refresh token RT5.

| Without coordination | With a per-session lock |
|---|---|
| A redeems RT5, gets RT6, writes it to Redis | A takes the lock for her session and redeems RT5 |
| B redeems RT5 a few milliseconds later | B waits for the lock |
| A strict server sees RT5 reused and revokes the family | A writes RT6 and releases the lock |
| Even without reuse detection, B may write its result last and overwrite the newer token | B reads RT6's access token from the cache: no second call |
| She's signed out at 10:05 | She never notices |

> **Boundary check:** rotation only detects theft when **both** the thief and the real client use the chain. If the thief refreshes first while her laptop is closed for the weekend, the thief has access until she comes back on Monday and trips reuse detection. Rotation limits how long a stolen token lives; sender-constrained tokens ([DPoP and mTLS](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls)) stop it working on another machine at all.

**Edge cases and exceptions:**

- **The response that never arrived.** A phone in a tunnel sends RT1, the server rotates it, and the reply is lost. The app still holds RT1, so its retry looks exactly like reuse. Some servers allow a short grace window for this; check your provider's behaviour and handle `invalid_grant` by signing the user in again.

> **Mini-challenge:** The admin tools, before the BFF, open a dashboard that fires 14 API calls at once just after the access token expired. Rotation with reuse detection is on. Predict what happens with and without single-flight refresh.

<details><summary>Answer</summary>

Without single-flight, all 14 calls refresh with the same token. The first rotates it; the other 13 look like replays, and the server may revoke the whole family, signing the user out mid-click. With single-flight, one call refreshes while the other 13 wait on its promise and retry with the new token: one token-endpoint call, no sign-out.

</details>

### Client credentials: when there's no user

**In plain English:** when no person is involved, the app signs in as itself. On Azure, the platform can vouch for the app, so there's no password for it to keep.

**The everyday analogy:** a company van whose engine only starts inside the company's own depot. There's no key to copy, lose or leave in a drawer. Where the analogy breaks: anyone who gets into the depot, meaning anyone who can run code on that VM, can drive the van. A managed identity is only as safe as the compute it's attached to.

The nightly export job, the payout scheduler and the reconciliation worker run with nobody signed in. They use the **client credentials** grant: the app authenticates as itself and gets an **app-only** token. That token carries `roles` (application permissions), no `scp`, and no user.

What changes is *how the app proves who it is*. In order of preference on Azure:

1. **Managed identity.** The Azure platform gives the compute resource an identity and hands it tokens through a local endpoint. There's no secret anywhere: not in config, not in Key Vault, not in a pipeline.
2. **Federated identity credential (workload identity federation).** An app registration trusts tokens from another issuer: a GitHub Actions OIDC token, an AKS service account token, or a managed identity. It's used where a managed identity can't be used directly, for example across tenants, from another cloud or from CI.
3. **Certificate.** A private key in Key Vault, used to sign a client assertion. Workable, but it's still a credential to rotate.
4. **Client secret.** A password for an app. Avoid it. It's what Keshav Nanda's leaked connection string will teach VaultPay in [Chapter 4](#sec-managed-identity).

With a secret or certificate, the token request looks like this:

```http
POST /7d1e...-vaultpay-tenant/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Content-Type: application/x-www-form-urlencoded

client_id=5ca1ab1e-export-job
&grant_type=client_credentials
&scope=api%3A%2F%2Fvaultpay-invoices%2F.default
&client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer
&client_assertion=eyJhbGciOiJSUzI1NiIsIng1dCI6...    (JWT signed with the app's certificate key)
```

The `/.default` scope means "every application permission an admin has granted this app for this API". App-only flows can't ask for individual scopes, because there's no user to consent.

With a managed identity, the workload doesn't call Entra ID's token endpoint at all. It asks the platform. On a VM, that's the Instance Metadata Service (IMDS) at `169.254.169.254`, which only answers requests carrying `Metadata: true` and without `X-Forwarded-For`, an anti-SSRF control. App Service, Functions and Container Apps expose a local identity endpoint through environment variables instead. `Azure.Identity` hides the difference.

```mermaid
sequenceDiagram
    autonumber
    participant W as Export job on a VM
    participant IM as IMDS 169.254.169.254
    participant E as Microsoft Entra ID
    participant API as Invoices API
    W->>IM: GET /metadata/identity/oauth2/token with api-version, resource api vaultpay-invoices, header Metadata true
    IM->>E: platform requests a token for the VM's managed identity
    E-->>IM: app-only token, roles Invoices.Export.All
    IM-->>W: 200 JSON access_token, expires_on
    W->>API: GET /exports/invoices with Bearer token
    API->>API: validate, idtyp app, roles has Invoices.Export.All
    API-->>W: 200 stream
```

For a managed identity to receive `roles` for *your* API, an admin assigns the app role to the managed identity's service principal. There's no portal button for this at the time of writing, so it's a Microsoft Graph call, shown later in the implementation section.

> **Boundary check:** `.default` gives the token **every** application permission granted to the app, so you can't narrow it per call; narrow it by granting less. And app-only tokens bypass every user check: if the export job's role is `Invoices.Export.All`, a bug in the job exports every merchant's invoices.

**Edge cases and exceptions:**

- **System-assigned identities die with their resource.** Rebuild the VM and you get a new principal with no role assignments. Use a user-assigned identity when the identity must outlive the box.
- **SSRF turns into identity theft.** Any bug that makes the VM fetch a URL of the attacker's choosing can be pointed at the token endpoint. The `Metadata: true` header check helps, and [Chapter 7](#sec-owasp-web-api) shows the rest of the defence.

> **Mini-challenge:** To save admin, someone proposes that the export job and the payout scheduler share one user-assigned identity. What do you say?

<details><summary>Answer</summary>

No. Shared identity means shared permissions: the export job could schedule payouts, and the scheduler could export every invoice. And the logs show one principal for two jobs, so you can't tell which acted. One identity per workload costs almost nothing.

</details>

> 🔗 **Deep dive:** Managed identities, workload identity federation and Key Vault get the full treatment in [Chapter 4](#sec-managed-identity). SwiftBite's version is in [a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service) and [services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other). The federation pattern itself is in [Federated Identity](#dp-ops-security/h-pattern-federated-identity).

### On-Behalf-Of: APIs calling APIs for a user

Wednesday's problem: the invoices API needs the ledger API's data *for this user*, and the ledger must still be able to check the user's permissions. Forwarding the token forces the ledger to accept tokens meant for someone else. Using client credentials would lose the user: the ledger would see "the invoices API" and nothing more.

**In plain English:** the middle API hands the user's token to Entra ID and gets a new one for the next API, still naming the user, but with a narrower permission and the next API as its audience.

**The everyday analogy:** a solicitor handling your house sale goes to the land registry with your signed letter of authority. The registry doesn't let the solicitor use your passport. It issues a pass in the solicitor's name, marked "acting for" you, valid only at that counter.

**On-Behalf-Of** (OBO) solves it. The invoices API sends the user's incoming token to Entra ID as an **assertion** and asks for a *new* token, issued to the invoices API, for the **ledger's** audience, with the ledger scope it needs, still carrying the user's identity.

```http
POST /7d1e...-vaultpay-tenant/oauth2/v2.0/token HTTP/1.1
Host: login.microsoftonline.com
Content-Type: application/x-www-form-urlencoded

grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer
&client_id=6f3c1a2e-invoices-api
&client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer
&client_assertion=eyJhbGciOiJSUzI1NiIs...        (from the invoices API's managed identity)
&assertion=eyJ0eXAiOiJKV1Qi...                   (the user's token, aud = invoices API)
&scope=api%3A%2F%2Fvaultpay-ledger%2FLedger.Read
&requested_token_use=on_behalf_of
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "token_type": "Bearer", "scope": "api://vaultpay-ledger/Ledger.Read", "expires_in": 3920,
  "access_token": "eyJ0eXAiOiJKV1Qi...  (aud = ledger API, azp = invoices API, oid = the user)" }
```

```mermaid
sequenceDiagram
    autonumber
    participant BFF as Merchant BFF
    participant INV as Invoices API
    participant E as Microsoft Entra ID
    participant LED as Ledger API
    BFF->>INV: GET /invoices/10442 with Bearer token T1, aud invoices, scp Invoices.Read
    INV->>INV: validate T1, check the user owns invoice 10442
    INV->>E: POST /token with grant_type jwt-bearer, assertion T1, scope Ledger.Read, requested_token_use on_behalf_of, client_assertion
    E->>E: T1 valid, invoices API has delegated Ledger.Read, consent granted
    E-->>INV: 200 T2 with aud ledger, azp invoices API, oid same user, scp Ledger.Read
    INV->>LED: GET /payments/p-4471 with Bearer T2
    LED->>LED: validate T2, aud is ledger, caller app is invoices API, user may read p-4471
    LED-->>INV: 200 payment status
    INV-->>BFF: 200 invoice with status
```

Now each token has the right audience, each API checks its own audience, and the ledger's logs show both the user (`oid`) and the calling app (`azp`). The browser no longer needs `Ledger.ReadWrite` at all. It asks only for `Invoices.Read`, and the invoices API asks for exactly `Ledger.Read`, nothing more.

The rules for OBO:

- **Narrow at every hop.** The downstream scope should be the minimum the middle API needs, not "whatever the user has".
- **OBO is for delegated tokens only.** You can't OBO an app-only token. For a job with no user, use client credentials.
- **Consent must exist** for the middle API's delegated permission to the downstream API. If it doesn't, Entra ID returns `interaction_required` or `invalid_grant`, and the middle API must pass the challenge back to the client so the user, or an admin, can consent. For first-party chains, grant admin consent up front, or list the client in the middle API's `knownClientApplications` so one consent covers both.
- **Cache OBO tokens per user and per scope**, keyed on the incoming token, so you don't call Entra ID on every request. `Microsoft.Identity.Web` does this.
- **Watch chain depth.** Every hop adds latency and a failure mode. Two OBO hops is common. Four suggests the services are cut along the wrong lines.

> **Auditor's view:** "Show me that a payout approval can be traced to a person." With pass-through tokens, the ledger log says "user X" but can't prove which service sent it. With OBO, every hop's token names the user (`oid`) and the immediate caller (`azp`), and each hop's log records both. That's the evidence chain a SOC 2 auditor samples.

**A real-life example: the two tokens side by side.**

| Claim | T1, arriving at the invoices API | T2, sent to the ledger |
|---|---|---|
| `aud` | Invoices API | Ledger API |
| `azp` | Merchant BFF | Invoices API |
| `oid` | The café owner | The café owner |
| `scp` | `Invoices.Read` | `Ledger.Read` |
| Lifetime | About an hour (illustrative) | About an hour, cached per user |

> **Boundary check:** OBO carries the user's **identity**, not the user's **authorisation**. The ledger must still check that this user may read payment `p-4471`. And OBO needs a live incoming token, so it only works while a request is in flight.

**Edge cases and exceptions:**

- **Queued work.** The invoices API puts a "regenerate PDF" message on Service Bus, and a worker picks it up two hours later. The user's token has expired, and putting tokens in messages leaks them anyway. Carry the user's `oid` and `tid` as data, act with the worker's own app permission, and re-check the user's rights in code.
- **Claims challenges downstream.** If the ledger's resource demands a stronger sign-in, the exchange fails with a challenge that must travel back to the client unchanged, or the user is stuck in a loop.

> **Mini-challenge:** A developer proposes that the ledger simply accept tokens with `aud` = invoices API, "as long as we also check `azp`". Why is OBO still better?

<details><summary>Answer</summary>

Because then any invoices-API token, including one stolen from a browser, works at the ledger, carrying invoice scopes the ledger can't interpret. With OBO, the ledger accepts only tokens minted for the ledger, with ledger scopes, which only Entra ID can mint after checking consent.

</details>

> 🔗 **Deep dive:** How SwiftBite propagates identity through its gateway is in [who are you, and what may you do](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services).

### Device code: sign in on another device

**In plain English:** the device shows a short code, you type it into a browser on your phone or laptop and sign in there, and the device collects the tokens once you're done.

**The everyday analogy:** pairing a TV streaming app: the screen shows a code, and you enter it on your phone. Now picture a stranger handing you a code with the words "pop this in for me, would you?". The streaming app can't tell the difference, and neither can the identity provider.

Some clients have no browser, or no keyboard: a CLI on a jump box, a counter display in a shop, a smart TV. The **device authorisation grant** (RFC 8628) lets the user finish sign-in on their phone or laptop instead.

```mermaid
sequenceDiagram
    autonumber
    participant D as vpctl support CLI
    participant E as Microsoft Entra ID
    actor U as Support engineer on a laptop
    D->>E: POST /tenant/oauth2/v2.0/devicecode with client_id, scope
    E-->>D: 200 device_code, user_code WDJB-MJHT, verification_uri microsoft.com/devicelogin, interval 5, expires_in 900
    D->>U: show "go to microsoft.com/devicelogin and enter WDJB-MJHT"
    loop every interval seconds
        D->>E: POST /token with grant_type device_code, device_code
        E-->>D: 400 authorization_pending
    end
    U->>E: open verification_uri, enter code, sign in with MFA
    D->>E: POST /token with grant_type device_code, device_code
    E-->>D: 200 access_token, refresh_token
```

The polling client must respect `interval`, and back off further on `slow_down`. It stops on `authorization_declined` or `expired_token`.

The weakness is obvious once you see it: **the user signs in on a different device from the one that gets the tokens**. An attacker can start a device code flow, send the victim a convincing message ("enter this code to join the meeting"), and receive tokens when the victim signs in. Microsoft has publicly reported real device code phishing campaigns. So:

- Use device code only where no browser-based flow is possible.
- Block it everywhere else. Conditional Access has an **authentication flows** condition that can block device code flow for all but named users, apps or locations; check the current docs for its status and options.
- Keep the scopes requested by device-code clients small.

VaultPay allows device code for exactly one app, the `vpctl` support CLI, only for the support group, and only from managed devices. That replaces Chapter 1's habit of copying tokens out of browser developer tools into tickets.

**A real-life example: one `vpctl login`, timed.** At 14:00 a support engineer runs `vpctl login` in an SSH session on the jump box. The code expires in 900 seconds and the CLI polls every 5, so at most 180 polls. She signs in on her laptop at 14:01; Conditional Access checks the support group and a managed device, and the next poll gets a narrow support-only token.

> **Boundary check:** Conditional Access evaluates the sign-in on the device where the user **types the code**. The device that receives the tokens is never asked to prove anything; check the current docs for how your policies treat device code sign-ins. That's why the flow itself must be restricted, not just the sign-in.

**Edge cases and exceptions:**

- **Device code in CI pipelines.** A pipeline can't type a code. Use workload identity federation for pipelines ([Chapter 4](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else)).

> **Mini-challenge:** Shobha notices `vpctl` also runs on engineers' laptops, which have a browser. Should it still use device code there?

<details><summary>Answer</summary>

No. When the CLI runs where a browser exists, the better flow is Authorization Code with PKCE and a loopback redirect to `http://localhost` on a random port, as RFC 8252 describes. That keeps sign-in on the same device as the tokens. Device code should be the fallback for SSH sessions on the jump box, where there is no browser, and the Conditional Access exception can then be narrowed to that use.

</details>

### Why ROPC is forbidden

**In plain English:** the password grant makes the app collect your password and pass it on. That's the one thing OAuth was invented to avoid.

**The everyday analogy:** giving the window cleaner your house keys so he can let himself into the back garden. It works, until you add an alarm or wonder who else has copied them.

Back to Monday's mobile app. The ROPC grant sends the user's actual password to the client, which forwards it to the token endpoint:

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant
    participant App as Mobile app with its own login form
    participant E as Microsoft Entra ID
    U->>App: types username and password into the app
    App->>E: POST /token with grant_type password, username, password, client_id, scope
    alt account has no MFA and no Conditional Access
        E-->>App: 200 tokens
    else MFA or Conditional Access required
        E-->>App: 400 invalid_grant AADSTS50076, cannot prompt for a second factor
    end
    Note over U,E: The app saw the password, the user learnt to type it into apps, and MFA cannot work
```

RFC 9700 says the password grant MUST NOT be used. The reasons:

- **The client sees the password.** Every app that uses ROPC is a place the password can leak from, and every user is trained to type it into things that aren't the identity provider.
- **No MFA, no passkeys, no Conditional Access prompts, no federation.** ROPC can only carry a password, so every modern defence is either bypassed or broken.
- **It's a password-spraying endpoint.** An attacker can test passwords against the token endpoint without ever loading a sign-in page.
- **Consent can't happen.** There's no screen to show it on.

Microsoft's own documentation discourages ROPC with Entra ID for the same reasons, and it doesn't work for accounts with MFA, personal accounts or federated accounts. The answer for a native app is always Authorization Code + PKCE through the system browser or a broker, as Sonal's team now does.

**A real-life example: switching ROPC off without stranding users.** Version 4.x of the app still posts passwords. Sonal ships a minimum-version check; Aniket watches ROPC sign-ins fall in the sign-in logs, and switches off public client flows on the old registration only when they reach zero.

> **Boundary check:** ROPC still "works" in Entra ID for accounts with no MFA and no federation, which is exactly why it's dangerous: it works best for your weakest accounts. "MUST NOT" in RFC 9700 has no exception for internal apps.

> **Watch out!** "We'll use ROPC just for automated tests" is how ROPC survives. Test accounts with ROPC need MFA disabled, so they become the weakest accounts in the tenant. For tests, use a test-only tenant, or drive the real sign-in page with a browser automation tool and a test account protected by Conditional Access to the CI network.

### Scopes, roles and consent

**In plain English:** a scope is what an app may do for you. A role is what you, or an app, are allowed to be. Consent is the signed record that someone agreed to the scope.

**The everyday analogy:** a power of attorney that lets your accountant file one tax return for you (scope), the "finance manager" badge on your lanyard (role), and the signed form in the office filing cabinet (consent). The accountant's power never exceeds yours: if you can't sign for the company, neither can they.

Three ideas that get confused constantly.

**Scopes (delegated permissions)** describe what an **app** may do **for a signed-in user**. `Invoices.Read` on VaultPay's invoices API means "this app may read invoices, as the user, within what the user can see". They appear in `scp`. The *effective* permission is the intersection: the app's scope **and** the user's own rights. A scope never lets an app see more than the user could.

**App roles** describe what a **user** or an **app** *is*. Assigned to a user, `Merchant.Admin` says the user may administer their merchant. Assigned to an app (an **application permission**), `Invoices.Export.All` says the app may export every invoice, with no user involved. Both appear in `roles`.

**Consent** is the recorded agreement that an app may have a set of delegated scopes. A user can consent for themselves to low-risk scopes, if tenant settings allow it. An admin can consent for the whole tenant. Application permissions always need admin consent. In Entra ID, consent becomes an `oauth2PermissionGrant` (delegated) or an `appRoleAssignment` (application) on the client's service principal.

```mermaid
erDiagram
    APP_REGISTRATION ||--|| SERVICE_PRINCIPAL : "instantiated in a tenant as"
    API_APP ||--o{ SCOPE : "exposes delegated"
    API_APP ||--o{ APP_ROLE : "defines"
    SERVICE_PRINCIPAL ||--o{ OAUTH2_PERMISSION_GRANT : "holds consent for"
    OAUTH2_PERMISSION_GRANT }o--|| SCOPE : "grants"
    SERVICE_PRINCIPAL ||--o{ APP_ROLE_ASSIGNMENT : "is assigned"
    USER ||--o{ APP_ROLE_ASSIGNMENT : "is assigned"
    APP_ROLE_ASSIGNMENT }o--|| APP_ROLE : "of"
    ACCESS_TOKEN }o--|| SCOPE : "carries in scp"
    ACCESS_TOKEN }o--|| APP_ROLE : "carries in roles"
```

| | Scope (`scp`) | App role assigned to a user (`roles`) | App role as application permission (`roles`) |
|---|---|---|---|
| Answers | What may this app do for this user? | What is this user allowed to be? | What may this app do on its own? |
| Needs a user | Yes | Yes | No |
| Consent | User or admin | Assignment by an admin | Admin consent always |
| VaultPay example | `Invoices.Read` | `Merchant.Admin` | `Invoices.Export.All` |
| Granularity | Per capability | Per job function | Per capability, tenant-wide |

**Incremental consent.** Ask for scopes when the feature needs them, not all at sign-in. VaultPay's SPA used to ask for `Ledger.ReadWrite` at sign-in "in case". Now the BFF asks only for `Invoices.Read` at sign-in, and asks for `Payouts.Approve` only when a merchant admin opens the payouts screen.

**`.default`.** Requesting `api://vaultpay-invoices/.default` means "all permissions already consented for this API". It's required for client credentials, and useful for OBO and for apps whose permissions are pre-consented by an admin.

**Consent phishing.** An attacker registers a multi-tenant app called "VaultPay Invoice Helper", requests `Mail.Read` and `offline_access`, and sends merchants a link. One click on "Accept" gives the attacker a long-lived refresh token for the user's mailbox, with no password stolen and MFA passed. Defences: restrict user consent to verified publishers and low-risk permissions, turn on the **admin consent workflow** so users can request rather than grant, and review grants regularly. [Chapter 3](#sec-entra-authz) sets these tenant-wide.

**A real-life example: the intersection in action.** The café's part-time bookkeeper has no `Merchant.Admin` role. She opens the admin screens, whose app has admin consent for `Payouts.Approve`, and presses **Approve**:

| Check | Bookkeeper | Café owner |
|---|---|---|
| Token has `scp` `Payouts.Approve` | Yes | Yes |
| Token has `roles` `Merchant.Admin` | No | Yes |
| The payouts API's decision | `403` | Approved |

The scope lets the app act **for** a user; only the role says this user may approve at all.

> **Boundary check:** scopes are coarse. `Invoices.Read` says nothing about **which** invoices, so object-level checks stay in your API. And roles in a token are a snapshot from when it was issued: remove a role and it lingers until the next token.

**Edge cases and exceptions:**

- **A new scope after admin consent.** Admin consent covers the permissions that existed when it was granted. Add one later and users hit a consent prompt, or a failure if user consent is off. Re-grant as part of the release.
- **The API forgets to check the role.** If the payouts API only checks the scope, the bookkeeper's approval goes through. Check both.

> 🔗 **Deep dive:** Fine-grained "can this user see this invoice?" logic, app roles at scale, and multi-tenant `tid` validation are [Chapter 3](#sec-entra-authz). The OWASP view of broken object-level authorisation is [Chapter 7](#sec-owasp-web-api).

## Boundaries, trade-offs and traps

### When to use it

| Flow | Client type | Trust boundary | Typical compliance trigger |
|---|---|---|---|
| Auth code + PKCE via a **BFF** | Browser apps that move money or data | Tokens stay inside VaultPay's servers | PCI DSS and SOC 2 for any screen touching payments or personal data |
| Auth code + PKCE, **browser-only** | Low-risk SPAs where a BFF is impossible | Tokens in the browser, in memory | A written risk acceptance |
| Auth code + PKCE, **native** | iOS, Android, desktop | System browser or broker; refresh token in the OS keystore | MFA for all users |
| Auth code + PKCE, **confidential web app** | Server-rendered sites | Tokens on the server | Same as BFF |
| **Client credentials** with managed identity | Jobs, workers, daemons on Azure | Platform-issued identity, no secret | "No shared or embedded credentials" |
| **Client credentials** with federation | CI, other clouds, cross-tenant | Trust in an external issuer, scoped by subject | Same, plus supply-chain controls |
| **OBO** | A web API calling another API for a user | Each hop narrows audience and scope | Traceability of user actions across services |
| **Device code** | No browser or keyboard on the device | Sign-in on a second device | Only with Conditional Access restrictions |

### When NOT to use it

- **Implicit grant.** RFC 9700: SHOULD NOT. Untick it in every app registration.
- **ROPC.** RFC 9700: MUST NOT. Not for mobile, not for legacy, not "just for tests".
- **Pass-through tokens between services.** Use OBO for user context or client credentials for app context.
- **Device code where a browser exists.** It's phishable by design.
- **Client secrets on Azure compute.** A managed identity removes the secret. A federated credential removes it everywhere else.
- **mTLS between your own Azure services "for zero trust"** when managed identity tokens and private networking already prove identity. You'd be running a certificate authority to solve a solved problem. Keep mTLS for partners and regulators that require it.
- **A BFF for a public, read-only site with no user data.** No tokens, no need.
- **OBO for app-only work.** It doesn't work, and it shouldn't: there's no user.

### Hard boundaries and security traps

**Token replay.** Bearer tokens work for whoever holds them. Keep them out of the browser (BFF), out of logs, and out of URLs: no tokens in query strings, ever. Short lifetimes and refresh rotation limit the damage when one escapes.

**XSS vs CSRF.** Moving tokens from `localStorage` to an `HttpOnly` cookie trades XSS token theft for CSRF exposure. CSRF has strong, standard fixes: `SameSite`, a custom header and `Origin` checks. XSS token theft doesn't. Make the trade, then close CSRF properly.

**Redirect URI sloppiness.** Wildcards, `localhost` redirects left in production registrations, and open redirects on your own site all let codes reach an attacker. Exact matching only, and audit the list.

**Mix-up and code injection.** A client that talks to several authorisation servers can be tricked into sending a code from one to another. PKCE, `state`, and checking the `iss` parameter in the authorisation response (RFC 9207) defend against it. MSAL and the ASP.NET Core OIDC handler do the first two; check your library for the third.

**Broad RBAC and broad scopes.** `.default` in an SPA, `Ledger.ReadWrite` "in case", or a single `Admin` role make every token a master key. Ask for the narrowest scope a screen needs, at the moment it needs it.

**Token bloat.** Every scope, role and group rides in every request. A BFF helps here too: the browser's cookie stays small, and only the BFF-to-API hop carries the token.

**Consent fatigue and consent phishing.** If users see consent prompts constantly, they click "Accept" on anything. Pre-consent first-party apps as an admin, restrict user consent, and turn on the admin consent workflow.

**Refresh races.** Rotation without single-flight refresh looks like theft to the authorisation server, and logs users out in bursts.

### How to choose

> **One rule:** If a human is present, use Authorization Code with PKCE through the identity provider's own pages, and keep the tokens on a server you control unless you've written down why you can't. If no human is present, let the platform prove the workload's identity with a managed identity or federation. When an API needs another API, exchange the token with OBO; never forward it.

## Templates, policies and threat models

### Template 1: the OAuth flow decision matrix

Fill one row per client. VaultPay's, after week 2:

| Client | Human present? | Runs where? | Flow | Credential | Token storage | Owner |
|---|---|---|---|---|---|---|
| Angular merchant SPA | Yes | Browser | Auth code + PKCE in the merchant BFF | Federated credential from the BFF's managed identity | Encrypted Redis, server-side | Revati Dixit |
| React admin tools | Yes | Browser | Auth code + PKCE in the admin BFF | Same | Same | Aniket Pawar |
| iOS and Android apps | Yes | Device | Auth code + PKCE, MSAL with broker | None, public client | Keychain or Keystore via MSAL | Sonal Gokhale |
| Invoices API to ledger API | Yes, upstream | Container Apps | OBO, `Ledger.Read` | Federated credential from managed identity | MSAL token cache | Revati Dixit |
| Nightly export job | No | Azure VM | Client credentials | Managed identity | In memory | Revati Dixit |
| `vpctl` support CLI | Yes | Engineer laptop | Device code, CA-restricted | None, public client | OS keychain via MSAL | Aniket Pawar |
| Read-only ops dashboard | Yes | Browser | Browser-only auth code + PKCE, memory cache, redirect renew | None, public client | Memory only | Exception owner: Mukund Saran |

### Template 2: app registration review checklist

Run it on every app registration, every quarter, and on every new one before it reaches production:

- [ ] Implicit grant (access and ID tokens) unticked.
- [ ] Public client flows ("Allow public client flows") off unless the app is a native or device-code client.
- [ ] Redirect URIs exact, HTTPS, no wildcards, no `localhost` in production apps.
- [ ] SPA redirect URIs registered under the SPA platform only for genuinely browser-only clients.
- [ ] No client secrets. Certificates only where federation or managed identity is impossible, with expiry alerts.
- [ ] Requested permissions are the minimum. No `Directory.ReadWrite.All` "for convenience".
- [ ] Owners listed: at least two named people.
- [ ] Access token version 2. `idtyp` optional claim on APIs that accept both user and app tokens.
- [ ] Assignment required ("Assignment required?" set to yes) for staff-only apps, so only assigned users can sign in.

### Template 3: cookie and session policy for BFFs

| Setting | VaultPay value | Why |
|---|---|---|
| Cookie name | `__Host-vp-session` | Prefix forces `Secure`, `Path=/`, no `Domain` |
| `HttpOnly` | Always | XSS can't read it |
| `Secure` | Always | HTTPS only |
| `SameSite` | `Strict` (SPA BFFs), `Lax` if server-rendered pages need the session on arrival | Cross-site requests carry no cookie |
| Idle timeout | 30 minutes for admin tools, 8 hours for merchants, sliding | Risk-based |
| Absolute timeout | 12 hours | Forces fresh MFA daily |
| CSRF | `X-CSRF: 1` header required on `/api/*`, `Origin` check on writes | Belt and braces with `SameSite` |
| Token cache | Encrypted, per session, Redis over a Private Endpoint | The BFF is a credential store |
| Sign-out | Clears cookie, removes cache entry, calls Entra ID's `end_session_endpoint` | No orphaned tokens |

### Template 4: STRIDE for the merchant BFF

| STRIDE | Threat | Control | Residual risk |
|---|---|---|---|
| **S**poofing | Attacker replays a stolen session cookie | `HttpOnly`, `Secure`, `__Host-`, short idle timeout, sign-in risk policies | Cookie theft via malware on the device |
| **T**ampering | Attacker edits the cookie to change the user | Cookie encrypted and signed by ASP.NET Core Data Protection, keys in Key Vault | Low |
| **R**epudiation | Merchant disputes a payout approval | BFF logs `oid`, `tid`, route and correlation ID; OBO preserves the user downstream | Low |
| **I**nformation disclosure | Token cache dump exposes every session's tokens | Encryption at rest, Private Endpoint, managed identity access, narrow scopes | Accepted, monitored |
| **D**enial of service | Login storms exhaust token-endpoint calls | Token cache, single-flight refresh, rate limits at Front Door | Low |
| **E**levation of privilege | Cross-site request triggers a payout | `SameSite=Strict`, `X-CSRF` header, `Origin` check, step-up for payouts | Low |
| **E**levation of privilege | Generic proxy route reaches internal admin APIs | One route per downstream API with fixed scopes; no catch-all | Low |

The full method is in [Chapter 6](#sec-threat-modeling).

## Microsoft Entra and Azure implementation

### 1. MSAL Angular, for a browser-only client

The read-only ops dashboard keeps a browser-only client, so here's its configuration with memory storage. Package versions and initialisation details change; check the current MSAL Angular docs before copying.

```ts
// app.config.ts - MSAL Angular with standalone providers (shape only, check the docs)
import { ApplicationConfig } from '@angular/core';
import { provideRouter } from '@angular/router';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import {
  BrowserCacheLocation, InteractionType, IPublicClientApplication, LogLevel, PublicClientApplication,
} from '@azure/msal-browser';
import {
  MSAL_GUARD_CONFIG, MSAL_INSTANCE, MSAL_INTERCEPTOR_CONFIG, MsalBroadcastService, MsalGuard,
  MsalGuardConfiguration, MsalInterceptor, MsalInterceptorConfiguration, MsalService,
} from '@azure/msal-angular';
import { routes } from './app.routes';

export function msalInstanceFactory(): IPublicClientApplication {
  return new PublicClientApplication({
    auth: {
      clientId: 'd45h0000-ops-dashboard',
      authority: 'https://login.microsoftonline.com/7d1e...-vaultpay-tenant',
      redirectUri: '/auth/callback',
      postLogoutRedirectUri: '/',
    },
    cache: { cacheLocation: BrowserCacheLocation.MemoryStorage },   // never LocalStorage
    system: { loggerOptions: { logLevel: LogLevel.Warning, piiLoggingEnabled: false } },
  });
}

export function msalGuardConfigFactory(): MsalGuardConfiguration {
  return { interactionType: InteractionType.Redirect, authRequest: { scopes: ['openid', 'profile'] } };
}

export function msalInterceptorConfigFactory(): MsalInterceptorConfiguration {
  return {
    interactionType: InteractionType.Redirect,
    protectedResourceMap: new Map<string, string[]>([
      ['https://api.vaultpay.example/ops/*', ['api://vaultpay-ops/Ops.Read']],   // one API, one narrow scope
    ]),
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptorsFromDi()),
    { provide: HTTP_INTERCEPTORS, useClass: MsalInterceptor, multi: true },
    { provide: MSAL_INSTANCE, useFactory: msalInstanceFactory },
    { provide: MSAL_GUARD_CONFIG, useFactory: msalGuardConfigFactory },
    { provide: MSAL_INTERCEPTOR_CONFIG, useFactory: msalInterceptorConfigFactory },
    MsalService, MsalGuard, MsalBroadcastService,
  ],
};
```

With memory storage, add renewal on start-up: try `ssoSilent` with a `loginHint` you kept in `sessionStorage` (a username is not a credential), and fall back to a redirect with `prompt: 'none'` when the iframe is blocked. The interceptor attaches tokens only to URLs in `protectedResourceMap`, so a call to a third-party URL never gets a VaultPay token.

> 🔗 **Frontend implementation:** For the merchant portal, which uses the BFF rather than MSAL, the Angular side is plain `HttpClient` with the XSRF header and no tokens at all: see [HTTP, interceptors and security](#ng-http/h-the-production-code). The single-flight refresh idea is in [how it works in plain English](#ng-http/h-how-it-works-in-plain-english).

### 2. MSAL React, for a browser-only client

The same idea in React, for teams that need it. Shape only; check the current MSAL React docs.

```tsx
// main.tsx
import { PublicClientApplication, BrowserCacheLocation, InteractionRequiredAuthError } from '@azure/msal-browser';
import { MsalProvider } from '@azure/msal-react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const pca = new PublicClientApplication({
  auth: {
    clientId: 'd45h0000-ops-dashboard',
    authority: 'https://login.microsoftonline.com/7d1e...-vaultpay-tenant',
    redirectUri: '/auth/callback',
  },
  cache: { cacheLocation: BrowserCacheLocation.MemoryStorage },
});

await pca.initialize();
await pca.handleRedirectPromise();                      // completes a redirect sign-in or bounce

// Silent renew after F5: memory is empty, so try the iframe, then a top-level bounce.
if (pca.getAllAccounts().length === 0) {
  const loginHint = sessionStorage.getItem('vp.loginHint') ?? undefined;   // not a secret
  try {
    if (loginHint) await pca.ssoSilent({ scopes: ['api://vaultpay-ops/Ops.Read'], loginHint });
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError && loginHint) {
      await pca.acquireTokenRedirect({ scopes: ['api://vaultpay-ops/Ops.Read'], loginHint, prompt: 'none' });
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <MsalProvider instance={pca}><App /></MsalProvider>,
);
```

```ts
// api.ts - get a token for each call, never store it yourself
import type { IPublicClientApplication } from '@azure/msal-browser';

export async function getOpsSummary(instance: IPublicClientApplication) {
  const account = instance.getAllAccounts()[0];
  const { accessToken } = await instance.acquireTokenSilent({ scopes: ['api://vaultpay-ops/Ops.Read'], account });
  const res = await fetch('https://api.vaultpay.example/ops/summary', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.json();
}
```

> 🔗 **Frontend implementation:** Where tokens live in React, the trade-off table, and a BFF session flow in Next.js route handlers are in [frontend security](#react-security/h-trade-offs-and-anti-patterns) and [its production code](#react-security/h-the-production-code).

### 3. The ASP.NET Core BFF: cookie, OIDC and a YARP token handler

This is what VaultPay ships for the merchant portal and admin tools. The SPA's static files are served by the same app, so everything is same-origin. `appsettings.json`:

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "7d1e0000-0000-0000-0000-vaultpaytenant",
    "ClientId": "7e57bff0-0000-0000-0000-merchantbff",
    "CallbackPath": "/signin-oidc",
    "SignedOutCallbackPath": "/signout-callback-oidc",
    "ClientCredentials": [
      {
        "SourceType": "SignedAssertionFromManagedIdentity",
        "ManagedIdentityClientId": "0b1d0000-0000-0000-0000-bffmanagedid"
      }
    ]
  },
  "ReverseProxy": {
    "Routes": {
      "invoices": {
        "ClusterId": "invoices",
        "Match": { "Path": "/api/invoices/{**rest}" },
        "Transforms": [ { "PathPattern": "/invoices/{**rest}" } ],
        "Metadata": { "Scopes": "api://vaultpay-invoices/Invoices.Read api://vaultpay-invoices/Invoices.Write" }
      },
      "payouts": {
        "ClusterId": "payouts",
        "Match": { "Path": "/api/payouts/{**rest}" },
        "Transforms": [ { "PathPattern": "/payouts/{**rest}" } ],
        "Metadata": { "Scopes": "api://vaultpay-payouts/Payouts.Approve" }
      }
    },
    "Clusters": {
      "invoices": { "Destinations": { "d1": { "Address": "https://apim.internal.vaultpay.example/" } } },
      "payouts":  { "Destinations": { "d1": { "Address": "https://apim.internal.vaultpay.example/" } } }
    }
  }
}
```

The `SignedAssertionFromManagedIdentity` credential means the BFF has **no client secret**: it gets a token from its managed identity and presents it as a client assertion to Entra ID, through a federated identity credential on the app registration. [Chapter 4](#sec-managed-identity) sets that trust up.

`Program.cs` (shape only for the YARP and Microsoft.Identity.Web APIs; check the current docs for your versions):

```csharp
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.Identity.Web;
using Yarp.ReverseProxy.Transforms;

var builder = WebApplication.CreateBuilder(args);

// 1. OIDC sign-in as a confidential client, tokens kept server-side in an encrypted distributed cache.
builder.Services
    .AddAuthentication(OpenIdConnectDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApp(builder.Configuration.GetSection("AzureAd"))
    .EnableTokenAcquisitionToCallDownstreamApi(new[] { "api://vaultpay-invoices/Invoices.Read" })
    .AddDistributedTokenCaches();

builder.Services.AddStackExchangeRedisCache(o =>
    o.Configuration = builder.Configuration["Redis:ConnectionString"]);   // Entra auth to Redis: see Chapter 4
builder.Services.Configure<MsalDistributedTokenCacheAdapterOptions>(o => o.Encrypt = true);

// 2. The session cookie: the only credential the browser ever holds.
builder.Services.Configure<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme, o =>
{
    o.Cookie.Name = "__Host-vp-session";
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.Path = "/";
    o.ExpireTimeSpan = TimeSpan.FromHours(8);
    o.SlidingExpiration = true;
});

// API calls without a session get 401, not a 302 to Entra ID that fetch() can't follow.
builder.Services.Configure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme, o =>
{
    var previous = o.Events.OnRedirectToIdentityProvider;
    o.Events.OnRedirectToIdentityProvider = async ctx =>
    {
        if (ctx.Request.Path.StartsWithSegments("/api"))
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            ctx.HandleResponse();
            return;
        }
        if (previous is not null) await previous(ctx);
    };
});

// 3. YARP with a token-handler transform: swap the cookie for the right access token per route.
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"))
    .AddTransforms(ctx =>
    {
        ctx.AddRequestHeaderRemove("Cookie");                                 // never forward the session, on any route
        if (ctx.Route.Metadata is null || !ctx.Route.Metadata.TryGetValue("Scopes", out var scopeList)) return;
        var scopes = scopeList.Split(' ', StringSplitOptions.RemoveEmptyEntries);

        ctx.AddRequestTransform(async t =>
        {
            var tokens = t.HttpContext.RequestServices.GetRequiredService<ITokenAcquisition>();
            var accessToken = await tokens.GetAccessTokenForUserAsync(scopes, user: t.HttpContext.User);
            t.ProxyRequest.Headers.Authorization = new("Bearer", accessToken);
        });
    });

builder.Services.AddAuthorization();
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();                    // the Angular build output
app.UseAuthentication();
app.UseAuthorization();

// 4. CSRF guard for every API call: custom header plus Origin check on writes.
app.Use(async (ctx, next) =>
{
    if (ctx.Request.Path.StartsWithSegments("/api"))
    {
        var hasHeader = ctx.Request.Headers.TryGetValue("X-CSRF", out var v) && v == "1";
        var origin = ctx.Request.Headers.Origin.ToString();
        var isWrite = !HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method);
        if (!hasHeader || (isWrite && origin != "https://app.vaultpay.example"))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            return;
        }
    }
    await next();
});

// 5. BFF endpoints.
app.MapGet("/bff/login", (string? returnUrl) =>
    Results.Challenge(new AuthenticationProperties { RedirectUri = SafeLocal(returnUrl) },
        new[] { OpenIdConnectDefaults.AuthenticationScheme }));

app.MapPost("/bff/logout", () =>
    Results.SignOut(new AuthenticationProperties { RedirectUri = "/" },
        new[] { CookieAuthenticationDefaults.AuthenticationScheme, OpenIdConnectDefaults.AuthenticationScheme }))
   .RequireAuthorization();

app.MapGet("/bff/user", (HttpContext ctx) => ctx.User.Identity?.IsAuthenticated == true
    ? Results.Ok(new { name = ctx.User.FindFirst("name")?.Value, roles = ctx.User.FindAll(c => c.Type is "roles" or ClaimTypes.Role).Select(c => c.Value) })
    : Results.Unauthorized());

app.MapReverseProxy().RequireAuthorization();
app.MapFallbackToFile("index.html");
app.Run();

// Only allow local return URLs, so /bff/login can't become an open redirect.
static string SafeLocal(string? url) =>
    !string.IsNullOrEmpty(url) && url.StartsWith('/') && !url.StartsWith("//") && !url.StartsWith("/\\") ? url : "/";
```

What each block buys you:

1. The BFF is a **confidential client** with no secret, and the tokens live in an **encrypted** distributed cache.
2. The browser holds a `__Host-` cookie that JavaScript can't read.
3. Each route gets an access token for **its own scopes only**, and the browser's cookie never leaves the BFF.
4. CSRF is blocked by a custom header and an `Origin` check, on top of `SameSite=Strict`.
5. `/bff/user` answers "who am I?" after F5, which solves Thursday's demo problem without a single token in the browser.

> **Boundary check:** notice that the `Cookie` header is removed **before** the early return. YARP forwards request headers by default, so a route added later without `Scopes` metadata would otherwise send the merchant's session cookie to a downstream API. Strip it on every route, then attach a token only where one is configured.

If you'd rather not build this yourself, commercial and open-source BFF frameworks exist, Duende's BFF library being a well-known one. Evaluate the licence and support model as you would any security dependency.

> 🔗 **Deep dive:** SwiftBite's mobile BFF uses YARP for aggregation rather than tokens: see [the Mobile BFF in code](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation). Gateway, BFF and mesh boundaries are compared in [Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends).

### 4. On-Behalf-Of in Microsoft.Identity.Web

The invoices API, calling the ledger as the user. Configuration:

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "7d1e0000-0000-0000-0000-vaultpaytenant",
    "ClientId": "6f3c1a2e-0000-4bde-9a51-invoicesapiid",
    "Audience": "6f3c1a2e-0000-4bde-9a51-invoicesapiid",
    "ClientCredentials": [
      { "SourceType": "SignedAssertionFromManagedIdentity", "ManagedIdentityClientId": "1c0d0000-invoices-mi" }
    ]
  },
  "Ledger": {
    "BaseUrl": "https://apim.internal.vaultpay.example/ledger/",
    "Scopes": [ "api://vaultpay-ledger/Ledger.Read" ]
  }
}
```

```csharp
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(options =>
    {
        builder.Configuration.Bind("AzureAd", options);
        options.MapInboundClaims = false;   // keep "scp" and "roles" as-is, so the checks below match
    },
    options => builder.Configuration.Bind("AzureAd", options))
    .EnableTokenAcquisitionToCallDownstreamApi()                         // enables OBO
    .AddDownstreamApi("Ledger", builder.Configuration.GetSection("Ledger"))
    .AddDistributedTokenCaches();                                         // OBO tokens cached per user

// ...

app.MapGet("/invoices/{id:guid}", async (Guid id, ClaimsPrincipal user, InvoiceStore store,
                                         IDownstreamApi downstream) =>
{
    var invoice = await store.FindForUserAsync(id, user.FindFirst("tid")!.Value, user.FindFirst("oid")!.Value);
    if (invoice is null) return Results.NotFound();

    // OBO happens here: the incoming token is exchanged for a ledger token, then cached.
    var status = await downstream.GetForUserAsync<PaymentStatus>("Ledger",
        o => o.RelativePath = $"payments/{invoice.PaymentId}");

    return Results.Ok(invoice with { PaymentStatus = status?.State });
}).RequireAuthorization("Invoices.Read.User");
```

If the ledger needs consent or a stronger sign-in (a Conditional Access claims challenge), the OBO call throws, and the API must return a `401` with a `WWW-Authenticate` header carrying the challenge, so the BFF can send the user back to Entra ID. `Microsoft.Identity.Web` has helpers for building that response; check the current docs for their names in 4.x.

On the ledger side, the ledger API's validation now checks two things it couldn't before: `aud` is the ledger, and `azp` is one of the apps allowed to call it on a user's behalf.

```csharp
o.AddPolicy("Ledger.Read.ViaInvoices", p => p.RequireAssertion(ctx =>
    ctx.User.HasClaim(c => c.Type == "scp" && c.Value.Split(' ').Contains("Ledger.Read")) &&
    ctx.User.FindFirst("azp")?.Value is "6f3c1a2e-0000-4bde-9a51-invoicesapiid"));
```

### 5. Client credentials with a managed identity

The nightly export job, on an Azure VM with a user-assigned managed identity:

```csharp
using Azure.Core;
using Azure.Identity;

// In production, name the exact credential. DefaultAzureCredential is for local dev convenience.
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId("2e7f0000-export-job-mi"));   // check the docs for your Azure.Identity version

var token = await credential.GetTokenAsync(
    new TokenRequestContext(new[] { "api://vaultpay-invoices/.default" }), ct);

using var http = new HttpClient { BaseAddress = new Uri("https://apim.internal.vaultpay.example/") };
http.DefaultRequestHeaders.Authorization = new("Bearer", token.Token);
await using var stream = await http.GetStreamAsync("invoices/exports/invoices", ct);
```

`Azure.Identity` caches the token and refreshes it before expiry, so call `GetTokenAsync` per operation rather than holding the string. Then grant the managed identity the app role on the invoices API, through Microsoft Graph:

```bash
MI_SP_ID=$(az identity show -g rg-vaultpay-jobs -n id-export-job --query principalId -o tsv)
API_SP_ID=$(az ad sp list --filter "appId eq '6f3c1a2e-0000-4bde-9a51-invoicesapiid'" --query "[0].id" -o tsv)
ROLE_ID=$(az ad sp show --id "$API_SP_ID" --query "appRoles[?value=='Invoices.Export.All'].id | [0]" -o tsv)

az rest --method POST \
  --url "https://graph.microsoft.com/v1.0/servicePrincipals/$MI_SP_ID/appRoleAssignments" \
  --headers "Content-Type=application/json" \
  --body "{\"principalId\":\"$MI_SP_ID\",\"resourceId\":\"$API_SP_ID\",\"appRoleId\":\"$ROLE_ID\"}"
```

> **Watch out!** App role assignments are baked into tokens at issue time, and managed identity tokens are cached by the platform for a long time, often around 24 hours. Remove a role and the workload may keep it until its cached token expires. Plan role removals for incidents accordingly; check the current docs for managed identity token caching.

### 6. Client credentials with a federated credential trusting a managed identity

Some calls can't use a managed identity directly. VaultPay's customer accounts will move to an **Entra External ID** tenant in [Chapter 3](#sec-entra-authz), and a worker in the workforce subscription needs to call Microsoft Graph in that *other* tenant. A managed identity belongs to one tenant. The answer: a multi-tenant app registration with a **federated identity credential that trusts the managed identity**. The worker gets a managed identity token and presents it as a client assertion. No secret exists anywhere. Using a managed identity as a federated credential is generally available, for single-tenant and cross-tenant use.

```bash
# Trust the worker's managed identity as a credential for the app registration (shape only, check the docs)
az ad app federated-credential create --id "$APP_OBJECT_ID" --parameters '{
  "name": "external-sync-worker-mi",
  "issuer": "https://login.microsoftonline.com/7d1e0000-0000-0000-0000-vaultpaytenant/v2.0",
  "subject": "<managed-identity-principal-id>",
  "audiences": ["api://AzureADTokenExchange"]
}'
```

```csharp
// The worker: managed identity token in, app token for the other tenant out
var mi = new ManagedIdentityCredential(ManagedIdentityId.FromUserAssignedClientId("3a9e0000-sync-worker-mi"));

var appCredential = new ClientAssertionCredential(
    tenantId: "<external-tenant-id>",
    clientId: "<multi-tenant-app-client-id>",
    assertionCallback: async ct =>
        (await mi.GetTokenAsync(new TokenRequestContext(new[] { "api://AzureADTokenExchange/.default" }), ct)).Token);

var graphToken = await appCredential.GetTokenAsync(
    new TokenRequestContext(new[] { "https://graph.microsoft.com/.default" }), ct);
```

### 7. Lock down device code and implicit with policy and scripts

```bash
# Find app registrations that still allow implicit grant
az ad app list --all --query "[?web.implicitGrantSettings.enableAccessTokenIssuance || web.implicitGrantSettings.enableIdTokenIssuance].{name:displayName, appId:appId}" -o table

# Find apps that allow public client flows (ROPC and device code need this on)
az ad app list --all --query "[?isFallbackPublicClient].{name:displayName, appId:appId}" -o table
```

Then add a Conditional Access policy that blocks the device code flow for everyone except the support group using `vpctl`, using the authentication flows condition. Policy property names for that condition are newer than most; check the current docs and build it in report-only mode first.

### Security checklist

- [ ] No app uses ROPC. `isFallbackPublicClient` is off for every app that isn't native or device-code.
- [ ] Implicit grant unticked on every app registration; a scheduled script reports any regression.
- [ ] Every human sign-in is Authorization Code + PKCE through Entra ID's own pages.
- [ ] Browser apps that touch money or personal data use a BFF; no tokens in `localStorage` or `sessionStorage`.
- [ ] BFF cookie: `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite=Strict` or `Lax`, idle and absolute timeouts.
- [ ] BFF CSRF: custom header and `Origin` check on `/api`; `returnUrl` restricted to local paths.
- [ ] BFF token cache encrypted, behind a Private Endpoint, accessed with a managed identity.
- [ ] Mobile apps use the system browser or broker, claimed HTTPS redirects and PKCE.
- [ ] No service forwards a user's token. User context crosses services through OBO with narrower scopes.
- [ ] Downstream APIs check `aud` and an allow list of `azp` callers.
- [ ] Workloads on Azure use managed identities; elsewhere, federated credentials. Zero client secrets.
- [ ] Device code flow blocked by Conditional Access except for named apps and groups.
- [ ] Single-flight refresh in every client that refreshes tokens.
- [ ] User consent restricted; admin consent workflow on; grants reviewed quarterly.
- [ ] Redirect URIs exact and reviewed; no `localhost` in production registrations.

## War stories

> **War story:** *The MFA exclusion that never ended.* An organisation turned on MFA and found its field-sales app broke, because it used ROPC. The fix was "exclude the app's client ID from the policy until the next release". Two years later, the exclusion was still there, and a password-spraying campaign found it: one endpoint in the tenant where a password alone still produced a token. **Lesson:** an MFA exclusion for an app is an MFA exemption for every attacker. Fix the flow, and if you must have an exception, give it an owner and an expiry date in the risk register. VaultPay rebuilt its mobile sign-in in two sprints instead.

> **War story:** *Fourteen refreshes and a logout storm.* A retailer enabled refresh-token rotation with reuse detection, which is good practice, and its SPA logged out hundreds of shoppers within an hour. Every API call that got a 401 started its own refresh, the first one rotated the token, and the other thirteen looked exactly like replayed stolen tokens. **Lesson:** rotation needs single-flight refresh in the client. Move tokens to a BFF and let one server-side cache do the refreshing. The Angular track tells this story in full in [HTTP, interceptors and security](#ng-http/h-how-it-works-in-plain-english).

> **War story:** *VaultPay's token that could write the ledger.* Back to Wednesday. The tester didn't need XSS to cause damage: the SPA's own token, readable in `localStorage`, carried `Ledger.ReadWrite` because the invoices API forwarded it. With it, the tester could post ledger adjustments directly, past every rule in the invoices API. **Lesson:** a token's power should match the screen that requested it. OBO lets each API ask for exactly what *it* needs, so the browser never holds a key to a system it doesn't call. Revati's team shipped OBO in four days; the ledger now rejects any token whose `azp` isn't on its allow list.

## Interview corner

**Q1. Why do we need PKCE if we already have `state`?**
`state` protects the *client* from CSRF: it ties the authorisation response to the browser session that started it. PKCE protects the *code*: it ties the code to the client instance that requested it, so an intercepted code can't be redeemed without the verifier. They defend different attacks, and RFC 9700 recommends PKCE for every client, including confidential ones, because it also stops code injection. More in [Interview bank tier 1](#sec-interview-tier1).

**Q2. Our SPA keeps access tokens in memory and users lose their session on refresh. What do you recommend?**
Prefer a BFF: the server runs the code flow as a confidential client, keeps tokens in an encrypted cache, and gives the browser an `HttpOnly`, `Secure`, `SameSite` cookie, which survives refreshes and can't be read by XSS. Add a custom-header CSRF check. If a BFF is truly impossible, keep MSAL's cache in memory and renew silently on load: try `ssoSilent` in a hidden iframe and fall back to a top-level `prompt=none` redirect, because third-party cookie blocking breaks the iframe in Safari and Firefox. Don't fall back to `localStorage`. RFC 10017 ranks BFF first. More in [Interview bank tier 2](#sec-interview-tier2).

**Q3. When do you use On-Behalf-Of instead of client credentials?**
Use OBO when a web API calls another API *as the user*, so the downstream API can enforce the user's permissions and log who acted; the token is re-issued for the downstream audience with a narrower scope. Use client credentials when there's no user, or the action is genuinely the service's own, such as a nightly job. Never forward the incoming token instead of either.

**Q4. Why is ROPC forbidden, and what do you tell a team that says it needs it for a native login screen?**
RFC 9700 says MUST NOT: the client sees the password, it can't do MFA, passkeys, federation or Conditional Access prompts, and it gives attackers a password-spraying endpoint. A native app should use Authorization Code + PKCE through the system browser or a broker, with a claimed HTTPS redirect. The "native feel" argument is weaker than it was: system sign-in sheets and passkeys are now familiar and fast.

**Q5. What are the risks of the device code flow, and how do you contain them?**
The user signs in on one device and the tokens go to another, so an attacker can start a flow and phish the victim into entering the code. Contain it by allowing it only for clients with no browser, blocking it elsewhere with Conditional Access's authentication flows condition, limiting the scopes those clients request, and restricting it to managed devices or named locations where possible.

## Check your understanding

1. An intercepted authorisation code reaches an attacker 10 seconds after the redirect. With PKCE on, what stops them redeeming it?

<details><summary>Answer</summary>

They don't have the code verifier. The token endpoint hashes whatever verifier is presented and compares it with the challenge from the authorise request. Without the original verifier, the redemption fails with `invalid_grant`.

</details>

2. What happens if the merchant SPA sends its ID token to the invoices API as a bearer token?

<details><summary>Answer</summary>

A correctly configured API rejects it, because the ID token's audience is the client, not the API. If the API accepts it anyway, any app the user ever signed in to holds a token the API would trust.

</details>

3. The BFF scales from one instance to three, and merchants start being signed out at random. What's the most likely cause?

<details><summary>Answer</summary>

The instances don't share ASP.NET Core Data Protection keys, so a cookie encrypted by one can't be read by the others. Store the key ring centrally, protected by Key Vault.

</details>

4. A report worker needs to act for a user two hours after the request arrived. OBO or client credentials?

<details><summary>Answer</summary>

Client credentials. OBO needs a live incoming user token, which has expired by then. Carry the user's `oid` and `tid` as data, use the worker's own narrow app permission, and check the user's rights in code.

</details>

5. Which is the stronger protection against a stolen refresh token: rotation or sender-constraining?

<details><summary>Answer</summary>

Sender-constraining. Rotation only detects theft once both the thief and the real client have used the chain. A sender-constrained token (DPoP or mTLS) doesn't work from the thief's machine at all.

</details>

6. A team wants device code for a CLI that only ever runs on developers' laptops. What do you recommend?

<details><summary>Answer</summary>

Authorization Code with PKCE and a loopback redirect, because a browser is available. Device code is for devices without one, and it should stay blocked by Conditional Access everywhere else.

</details>

## Key takeaways

- **Authorization Code with PKCE is the default** for every human sign-in: SPAs, mobile, desktop and server-rendered apps.
- **Implicit SHOULD NOT and ROPC MUST NOT be used** (RFC 9700). Remove them from every app registration, and don't keep MFA exclusions alive for them.
- **For browsers, the BFF is first choice** (RFC 10017): tokens on the server, an `HttpOnly`, `Secure`, `SameSite`, `__Host-` cookie in the browser, and a CSRF header check.
- **The "signed out on F5" problem is solved by moving tokens to a BFF,** not by moving them back to `localStorage`. Browser-only renewal works, with iframe and redirect trade-offs.
- **Rotate refresh tokens and refresh single-flight**, or rotation logs your users out.
- **Never forward a user's token.** Use OBO to get a narrower token for each downstream API, and check `aud` and `azp` at every hop.
- **Machines don't need secrets on Azure.** Managed identity first, federated credentials across tenants, clouds and CI.
- **Device code is for devices without browsers,** and policy should keep it there.
- **Scopes are what an app may do for a user; roles are what a user or app is.** Ask for the narrowest scope at the moment it's needed, and lock down consent.

Next, [Chapter 3](#sec-entra-authz) separates merchants from staff into the right tenants, validates `tid` in multi-tenant apps, and builds fine-grained "can this user see this invoice?" authorisation. The flow decision matrix also lives in [the cheat sheet](#sec-cheatsheet).

## Sources

- IETF, RFC 6749, The OAuth 2.0 Authorization Framework: https://datatracker.ietf.org/doc/html/rfc6749
- IETF, RFC 6750, OAuth 2.0 Bearer Token Usage: https://datatracker.ietf.org/doc/html/rfc6750
- IETF, RFC 7636, Proof Key for Code Exchange (PKCE): https://datatracker.ietf.org/doc/html/rfc7636
- IETF, RFC 8252, OAuth 2.0 for Native Apps: https://datatracker.ietf.org/doc/html/rfc8252
- IETF, RFC 8628, OAuth 2.0 Device Authorization Grant: https://datatracker.ietf.org/doc/html/rfc8628
- IETF, RFC 8693, OAuth 2.0 Token Exchange: https://datatracker.ietf.org/doc/html/rfc8693
- IETF, RFC 9207, OAuth 2.0 Authorization Server Issuer Identification: https://datatracker.ietf.org/doc/html/rfc9207
- IETF, RFC 9449, OAuth 2.0 Demonstrating Proof of Possession (DPoP): https://datatracker.ietf.org/doc/html/rfc9449
- IETF, RFC 9700, Best Current Practice for OAuth 2.0 Security: https://www.rfc-editor.org/rfc/rfc9700
- IETF, RFC 10017, OAuth 2.0 for Browser-Based Applications (BCP 212): https://www.rfc-editor.org/info/rfc10017
- IETF, The OAuth 2.1 Authorization Framework (Internet-Draft, not yet an RFC): https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/
- OpenID Foundation, OpenID Connect Core 1.0 and Discovery 1.0: https://openid.net/developers/specs/
- Microsoft Learn, Microsoft identity platform and OAuth 2.0 authorization code flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-auth-code-flow
- Microsoft Learn, On-Behalf-Of flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-on-behalf-of-flow
- Microsoft Learn, client credentials flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-client-creds-grant-flow
- Microsoft Learn, device authorization grant flow: https://learn.microsoft.com/entra/identity-platform/v2-oauth2-device-code
- Microsoft Learn, resource owner password credentials flow (and why not to use it): https://learn.microsoft.com/entra/identity-platform/v2-oauth-ropc
- Microsoft Learn, single-page apps and MSAL.js: https://learn.microsoft.com/entra/identity-platform/scenario-spa-overview
- Microsoft Learn, permissions and consent: https://learn.microsoft.com/entra/identity-platform/permissions-consent-overview
- Microsoft Learn, configure user consent and the admin consent workflow: https://learn.microsoft.com/entra/identity/enterprise-apps/configure-user-consent
- Microsoft Learn, Conditional Access authentication flows: https://learn.microsoft.com/entra/identity/conditional-access/concept-authentication-flows
- Microsoft Learn, workload identity federation with a managed identity: https://learn.microsoft.com/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity
- Microsoft Learn, Azure Instance Metadata Service: https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- Microsoft Learn, Microsoft.Identity.Web: https://learn.microsoft.com/entra/msal/dotnet/microsoft-identity-web/
- Microsoft Learn, YARP reverse proxy: https://learn.microsoft.com/aspnet/core/fundamentals/servers/yarp/yarp-overview
- OWASP, Cross-Site Request Forgery Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP, OAuth 2.0 Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/OAuth2_Cheat_Sheet.html
- MITRE ATT&CK, T1528 Steal Application Access Token: https://attack.mitre.org/techniques/T1528/
- MITRE ATT&CK, T1110.003 Password Spraying: https://attack.mitre.org/techniques/T1110/003/
- Adam Shostack, *Threat Modeling: Designing for Security*, Wiley, 2014.
