---
title: Chapter 2 · OAuth 2.0 and OIDC flows: which flow when
track: Security and Identity
date: 2026-12-02
summary: A mobile app that collects passwords, an SPA with tokens in localStorage and services that pass the user's token straight through; learn every OAuth 2.0 and OpenID Connect flow with the exact HTTP on the wire, Authorization Code with PKCE, the BFF token-handler pattern, client credentials with managed identity, On-Behalf-Of, device code, refresh-token rotation, why implicit and ROPC are gone, scopes, roles and consent, and how to keep an SPA signed in across a page refresh without exposing refresh tokens to XSS.
---

At 09:14, VaultPay makes its sign-in safer. At 09:15, the merchants with the mobile app can't get in any more. The passwords are right, and nothing is broken. After this page, you know why. You can also choose the right **flow** for each kind of app, and name the old flows that must go. A flow is the set of steps an app follows to get a token.

## Learning objectives

After reading this page, you'll be able to:

- Name the four roles in OAuth and the two kinds of client
- Explain Authorization Code with PKCE step by step
- Choose a flow for a web app, mobile app, device or background service
- Explain why the implicit grant and ROPC must go
- Keep a browser app signed in without exposing tokens

## In short

OAuth 2.0 lets one piece of software get a **limited key** to an API, which can be cancelled, without ever seeing the user's password. OpenID Connect (OIDC) is a thin layer on top that also tells the app **who signed in**.

Each "flow" is just a different way to hand over that key. Each way suits a different type of client (app).

- **Authorization Code with PKCE** is the default for anything that a person signs in to: SPAs, mobile apps, desktop apps and server-rendered web apps. PKCE stops anyone else from using a stolen authorisation code.
- **Implicit is dead** and **ROPC is forbidden.** See RFC 9700, the OAuth 2.0 Security Best Current Practice (January 2025). It says the implicit grant SHOULD NOT be used. The resource owner password credentials grant MUST NOT be used.
- **Browsers are the hardest client.** RFC 10017 (BCP 212, August 2026), *OAuth 2.0 for Browser-Based Applications*, ranks the designs. A **Backend for Frontend (BFF)** is first, a token-mediating backend second, a browser-only client last.
  A BFF keeps every token on the server. It gives the browser only an `HttpOnly` cookie.
- **Machines use client credentials.** On Azure, the best credential is no secret at all: a **managed identity**, or a **federated identity credential** that trusts one.
- **APIs that call other APIs for a user use On-Behalf-Of (OBO)**: swap the incoming token for a new, more limited one for the next API. Never pass on the user's token.
- **Devices without a keyboard use the device code flow.** You restrict it strictly, because attackers like to use it for phishing.
- **Refresh tokens rotate.** Each use returns a new one. If an old one is used again, that is a sign of theft.
- **Scopes say what an app may do for a user. Roles say what a user or app is.** Consent is the record that the user or admin agreed to the scopes.

What VaultPay gets in this chapter:

- The mobile app moves from ROPC to Authorization Code with PKCE, using MSAL and the system browser.
- The Angular merchant SPA and the React admin tools move behind a BFF, so JavaScript never gets a token.
- The invoices API uses OBO to call the ledger with a more limited token.
- Background workers use managed identities with no secrets at all.

## Words you need

| Word | Simple meaning |
|---|---|
| Client | The app that asks for access |
| Authorisation server | The service that signs you in and gives out tokens |
| Token | A signed piece of data that gives access |
| Access token | The token an app sends to an API |
| Refresh token | A longer-life token used to get new access tokens |
| ID token | A token that tells the app who signed in |
| Flow | The steps used to get a token |
| PKCE | Proof that the app using a code is the app that asked for it |
| SPA | Single-page app that runs in the browser |
| BFF | A small server that holds tokens for the web app |
| Scope | A permission an app has on behalf of a user |
| Role | What a user or app is allowed to be |
| MFA | Sign-in with more than one proof |
| XSS | An attacker's script runs inside your page |

## The breach or audit failure

This story shows several weak sign-in choices in one company. Each one gives an attacker an easier way in.

### Week 2, Monday, 09:15: MFA breaks the mobile app

09:14. One click on **Save**, one green tick in the Entra admin centre, and you put the kettle on. By the time it has boiled, the support screen on the wall has changed from a calm green column to a wall of red.

Vivek, the identity engineer, turns on a Conditional Access policy (a sign-in rule) that requires MFA for every merchant admin. It is the first item on Sanjay's audit plan. The team tested it with the web portal all last week.

At 09:15, the mobile support queue fills up very fast. Every merchant admin on iOS and Android gets "Incorrect username or password". Pooja, the mobile lead, takes a failing request from the app's logs:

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

The team built the mobile app three years ago with its own sign-in screen. It took the username and password, sent them straight to the token endpoint with `grant_type=password`, and got tokens back. That is the **Resource Owner Password Credentials** grant, ROPC.

It worked because the flow never asked the user for anything except a password. Now Entra ID wants a second factor, and ROPC has no way to show that request.

Within an hour, someone suggests removing the mobile app's client ID from the MFA policy "just until the next release". Sanjay says no before Vivek can.

"If one app is excluded, every attacker who finds it can skip MFA," Sanjay says. "Fix the flow, not the policy." Pooja looks at the sprint board and starts counting.

> **Attacker's view:** "An app that collects passwords teaches users to type their password into anything that looks like your app. It also gives me a token endpoint that accepts a password with no MFA, no risk check and no lockout screen. I try many passwords there (password spraying)."

### Tuesday, 11:40: one line in the console

The external penetration tester returns for a second round. On the Angular merchant SPA, they open the browser's developer tools and type one line:

```js
Object.keys(localStorage).filter(k => k.includes('refreshtoken'))
```

The console prints a key. Its value is the user's refresh token for VaultPay's tenant.

The SPA uses MSAL. A year earlier, someone had set `cacheLocation: "localStorage"` so that merchants "stayed signed in across tabs and after a refresh". That works.

It also means that **any** script on the page can read the refresh token and send it anywhere. That could be a hacked analytics tag, a bad browser extension, or the stored XSS in merchant notes that the tester will report in Month 5.

An SPA refresh token in Entra ID lasts up to 24 hours. So whoever takes it gets new access tokens for 24 hours, from any machine.

> **Watch out!** "We do not have XSS" is not a security control. It is only a hope, and one day it will be wrong. With 20 services and two frontends, XSS will happen at some point. Design so that the attacker can then act only while the victim's tab is open, and cannot take a credential away.

### Wednesday, 16:00: the token that went everywhere

Anjali, the API team lead, is finding the cause of a slow request for the tester. When the invoices API shows an invoice, it calls the ledger API for payment status and the notifications API for delivery history. It does it like this:

```csharp
// VULNERABLE: forwards the user's token to downstream APIs.
var userToken = Request.Headers.Authorization.ToString();
_ledgerClient.DefaultRequestHeaders.Authorization = AuthenticationHeaderValue.Parse(userToken);
var status = await _ledgerClient.GetFromJsonAsync<PaymentStatus>($"/payments/{invoice.PaymentId}");
```

To make this work, someone had set up the ledger API to accept tokens whose audience was the *invoices* API. And to make *that* work, the SPA asked Entra ID for a token with the `Ledger.ReadWrite` scope, "in case we need it".

So the browser held a token that could write to the ledger. The tester took it from `localStorage` and called the ledger API directly. This skipped every check in the invoices API.

This one design has three problems:

1. The ledger trusts tokens that were not created for it, so its `aud` check means nothing.
2. The browser has far more power than any screen needs.
3. In the ledger's logs, nobody can tell if a call came from the invoices API or from a person with a stolen token.

### Thursday, 10:30: the quick fix that broke the demo

On Tuesday evening, an engineer who wanted to help changed MSAL to `cacheLocation: "memoryStorage"`. There were no more tokens in `localStorage`. The tester's console trick now prints nothing.

On Thursday morning, Rajesh, the CEO, shows the merchant portal to a possible enterprise customer. Every time he presses F5 (reload) or opens an invoice in a new tab, the portal sends him back to the Microsoft sign-in page.

This happens five times in twenty minutes. The customer politely asks if the product is finished.

Rajesh sends a short message to Meera, the CTO: "Fix it without undoing Tuesday's fix."

That is the main design problem of this chapter. **An SPA that uses PKCE and keeps its access token in memory loses the session on every refresh. How do you keep the user signed in without letting XSS reach a refresh token?** You will answer it with the BFF pattern.

You will also see the real costs of the browser-only choice.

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

Pooja reads the first row twice. "So our own sign-in screen goes. It was the nicest screen of the app."

"The nicest one," Vivek says, "and it saw every password."

Now look down the last column. It has six rows, and in none of them does an app ask for a password:

| Client or call | Today | Problem | Target flow |
|---|---|---|---|
| iOS and Android apps | ROPC | No MFA, the app collects the password, forbidden by RFC 9700 | Authorization Code + PKCE using MSAL and the system browser, with broker (a Microsoft sign-in helper app) |
| Angular merchant SPA | Auth code + PKCE, tokens in `localStorage` | Refresh token readable by any script | BFF: tokens on the server, `HttpOnly` cookie in the browser |
| React admin tools | Same as the SPA | Same, with higher privilege | BFF |
| Invoices API to ledger API | Forwards the user's token | Ledger accepts tokens not meant for it | On-Behalf-Of with a narrow ledger scope |
| Nightly export job | Client secret in `appsettings.json` | A secret to leak and rotate | Client credentials with a managed identity |
| Support CLI for engineers | Copies tokens from the browser | Tokens in tickets, as in Chapter 1 | Device code flow, restricted by Conditional Access |

## The protocol and mechanism, step by step

This section shows each flow and the messages it sends. Start with the roles, then pick the flows you need.

> [!IMPORTANT]
> Use Authorization Code with PKCE when a person signs in. It is the default for browser, mobile, desktop and web apps.

### OAuth in one picture: four roles and two kinds of client

**In plain English:** OAuth lets an app act for you with a limited key, so it does not need your password. The identity provider gives out the key, the API checks it, and you can take it back at any time.

Think of a hotel valet key (a car key for parking staff). The key starts the car and opens the driver's door, but not the boot or the glovebox. The valet never gets your house keys.

OAuth is the same: **delegated (handed over), limited access**, instead of your main key, your password. The comparison stops working in one place. A valet key is the same piece of metal for every valet.

An OAuth token is made for one app, one API and one user, and it expires by itself within about an hour.

OAuth has four roles:

- **Resource owner**: the user, say a café owner using VaultPay.
- **Client**: the app acting for the user, such as the mobile app, the SPA or the BFF.
- **Authorisation server**: Microsoft Entra ID, which authenticates the user and issues tokens.
- **Resource server**: the API, such as VaultPay's invoices API.

And two kinds of client, which decide most of the design:

- A **confidential client** runs where it can keep a secret: a server that you control, such as a BFF, a web API or a worker. It proves itself to the token endpoint with a certificate, a federated credential or a managed identity.
- A **public client** runs on the user's device: an SPA, a mobile app or a CLI (command-line tool). Anything sent to a device can be taken out, so it has no secret. PKCE and exact redirect URIs protect it instead.

The authorisation server has two main endpoints (web addresses). Entra ID's are:

- `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize`, which the **browser** visits: the front channel.
- `https://login.microsoftonline.com/<tenant>/oauth2/v2.0/token`, which the **client calls directly**: the back channel.

Tokens should travel only on the back channel. The front channel carries a short-life, one-time **code**.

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

> **Aha!** Notice what is not in the diagram: implicit and password. RFC 9700 retired them. Every sign-in by a person now goes through the authorisation server's own pages. That is where MFA, Conditional Access and passkeys work. Your app never touches the password.

**A real-life example: one café owner, four roles.** At 08:30 the Corner Café owner opens VaultPay on her laptop to check last week's invoices. This is who plays each part:

| Role | Who it is in this request | What it holds |
|---|---|---|
| Resource owner | The café owner | Her password, her passkey, her right to see her café's invoices |
| Client | The merchant BFF, acting for her | A session for her, and tokens it will never show her browser |
| Authorisation server | Microsoft Entra ID | Her account, MFA, Conditional Access, the record of consent |
| Resource server | The invoices API | Invoices for 18,000 merchants, of which she may see one café's |

One box can play two roles. When the invoices API calls the ledger for her, it is a resource server for the BFF and a client of the ledger. Give roles to each request, not to each box.

> **Boundary check:** OAuth answers "may this app call this API for this user?" It does not answer "may this user see invoice 10442?" That is your API's own authorisation code, and the worst bugs are there ([Chapter 7](#sec-owasp-web-api)).
> OAuth also does not tell you who the user is. OpenID Connect does that, later in this section.

**Edge cases and exceptions:**

- **A "confidential" client sent to a device is public.** A client secret built into a mobile app or an Electron app can be taken out in minutes. Register it as a public client and use PKCE.
- **A server can still be a public client.** Think of a CLI on a shared jump box (a server used to reach other servers). It has no safe place for a secret either. "Can keep a secret" depends on where the code runs, not on its programming language.

> **Mini-challenge:** Classify each of VaultPay's clients as public or confidential: the `vpctl` support CLI, the nightly export job, the merchant BFF and the iOS app.

<details><summary>Answer</summary>

Public: the `vpctl` CLI and the iOS app, which run on devices VaultPay doesn't control. Confidential: the export job and the merchant BFF, which run on VaultPay's Azure compute and prove who they are with a managed identity.

</details>

### Authorization Code with PKCE, step by step

**In plain English:** the app sends you to the identity provider to sign in, and gets back a one-time code. It swaps the code for tokens in a separate, direct call. PKCE makes sure that only the app that started the sign-in can make that swap.

**The everyday analogy:** a slip for collecting a parcel comes through your letterbox, where a neighbour could take a photo of it. But when you ordered the delivery, you gave the shop counter a sealed fingerprint of a secret phrase. At the counter you must say the phrase itself. The neighbour has the slip, not the phrase. The comparison stops working in one place: the counter only holds the SHA-256 fingerprint, and nobody can turn it back into the phrase.

You will use this flow more than any other. Here it is for a browser-only SPA, as RFC 10017 calls it, with every HTTP message. Later sections move the same flow into a BFF.

**Step 0: make a PKCE pair.** Before the redirect, the client creates a random **code verifier**: 43 to 128 characters of hard-to-guess text. It hashes the verifier with SHA-256 and base64url-encodes the result to get the **code challenge**.

It keeps the verifier secret, in memory or session storage, and sends only the challenge. PKCE is RFC 7636.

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

**Step 2: the user signs in at Entra ID**, with whatever Conditional Access requires: MFA, a passkey, a compliant device. The app sees none of this.

**Step 3: Entra ID redirects back with a one-time code:**

```http
HTTP/1.1 302 Found
Location: https://app.vaultpay.example/auth/callback?code=0.AVYA...&state=Zq3nX8...
```

The client checks that `state` matches what it sent. If it does not, the client stops: it is a CSRF or mix-up attack attempt.

**Step 4: swap (redeem) the code on the back channel, with the verifier:**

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

Entra ID hashes the verifier and compares it with the challenge from step 1. Only then does it give out tokens:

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

The `Origin` header and the CORS response header matter. Entra ID lets a browser redeem codes at the token endpoint only for redirect URIs registered as the **SPA** platform. It also limits SPA refresh tokens to 24 hours.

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

**Why PKCE matters.** Without PKCE, anyone who catches the code in step 3 can redeem it. On mobile, a bad app that registers the same custom URL scheme can receive the redirect. In the browser, the code can leak through logs, browser history or a `Referer` header.

With PKCE, the code is useless without the verifier, which never left the client. RFC 9700 recommends PKCE for **all** clients, also confidential ones, because it also protects against code injection.

**Exact redirect URI matching.** RFC 9700 also requires the authorisation server to compare redirect URIs exactly, with no wildcards. Open redirects and wildcard subdomains have caused many real account takeovers, because they let an attacker send the code to a page that they control.

In Entra ID, register exact URIs and check them regularly, as [Chapter 3](#sec-entra-authz) shows.

**A real-life example: the stolen code that was useless.** It is the second week of the pen test. The tester puts a harmless "analytics" browser extension on a test laptop. It records every URL that the browser visits.
This includes the callback `https://app.vaultpay.example/auth/callback?code=0.AVYA...&state=Zq3nX8...`. This is what each party can do with what it has:

| Who | Holds | Calls the token endpoint with | Result |
|---|---|---|---|
| The SPA in the café owner's tab | Code and verifier | `code` and `code_verifier=dBjft...` | 200, tokens issued |
| The extension, 20 seconds later | Code only | `code`, no verifier | 400 `invalid_grant`: PKCE verification failed |
| The extension, guessing | Code and a made-up verifier | `code` and a random string | 400 `invalid_grant`: hash doesn't match the challenge |
| The extension, using it again | The code, after the SPA used it | `code` again | 400 `invalid_grant`: code already redeemed |

The verifier is 32 random bytes, so an attacker would have to guess 256 bits. The code also expires within minutes and works only once. Check the current docs for Entra ID's exact lifetime.

> **Boundary check:** PKCE protects the **code on its way back**. It does nothing for the tokens after they are given out. If an attacker's script runs inside the SPA's own page, it does not need to steal the code. It can call the token endpoint itself, or read tokens from memory. That is why the BFF section exists.

**Edge cases and exceptions:**

- **`code_challenge_method=plain`.** It sends the verifier itself as the challenge, so anyone who sees the front channel sees the secret. Always use `S256`.
- **Two tabs signing in at the same time.** Say the verifier is stored under one fixed key. The second tab overwrites the first, and the first tab's redemption fails. Store the verifier by `state`. MSAL does this for you.
- **A slow user, or another browser.** The code expires, or the callback opens in a browser profile that does not have the verifier. If redemption returns `invalid_grant`, "start again". Never "retry the same code".

> **Mini-challenge:** A developer writes the SPA's own PKCE helper and stores the verifier in `localStorage` under the key `pkce_verifier`, "so it survives the redirect". Name two things that are wrong with that.

<details><summary>Answer</summary>

First, it is saved in `localStorage`. There any script on the page can read it for as long as it stays, and nothing removes it after use. The minimum is `sessionStorage`, with `state` as the key, deleted after redemption.

Second, with one fixed key, two tabs that sign in at the same time overwrite each other's verifier, so one of them always fails. The real fix is not to write your own. Use MSAL, or a BFF where the verifier never reaches the browser.

</details>

### Why the implicit grant is dead

**In plain English:** the implicit grant put the access token straight into the browser's address bar. It was a workaround for old browsers, and it leaks tokens to anything that can see a URL.

**The everyday analogy:** a locksmith posts your new front-door key through the letterbox in a clear envelope. He does not ask you to collect it at the counter with ID. It is quick, and it usually arrives. But everyone who passes the door can see it, and nobody checks who picks it up.

The implicit grant (`response_type=token`) was designed in 2012 for browsers that could not make cross-origin `POST` requests (requests to another website). It skipped the code and returned the access token directly in the URL fragment:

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

RFC 9700 says clients SHOULD NOT use it. Follow the token through the diagram, and count who can see it:

- The **access token travels through the front channel**, where history, extensions, proxies and logs can see it.
- There is **no way to tie** the response to the client: no PKCE, no client authentication. Putting in a stolen token (token injection) is easy.
- There is **no refresh token**. So apps renewed silently with hidden iframes, and blocking of third-party cookies now breaks this.
- Since 2015, CORS has let browsers redeem codes on the back channel, so the first reason for implicit no longer exists.

In Entra ID, implicit grant is a checkbox on each app. VaultPay's audit found it ticked on four app registrations that did not need it any more. Vivek unticks them in week 2. A check in the identity pipeline, in the style of Azure Policy, keeps them unticked.

**A real-life example: unticking four boxes safely.** Before unticking, Vivek checks which library each app uses. Three use MSAL.js 2 or later, which uses the code flow, so he unticks them. The fourth is an old server-rendered page that uses `response_type=code id_token` with `form_post`. It loses the access token box immediately. The ID token box stays, on the risk register with an owner and a date, until its sign-in moves to the plain code flow.

> **Boundary check:** "Implicit is dead" is about **access tokens in the URL**. In a hybrid flow, an ID token returned by `form_post` travels in a form body, not in the URL fragment. Some old server libraries still need it. Move those apps on purpose. Do not break them by surprise.

**Edge cases and exceptions:**

- **MSAL.js 1.x uses implicit.** If an SPA still uses it, unticking the box breaks sign-in. Upgrade the library first, then untick.

### Mobile apps: the system browser, claimed links and the broker

**In plain English:** a mobile app should not make its own sign-in page. It should open the phone's real browser, or Microsoft's broker app. The user signs in there, and the app gets a one-time code back through a link that only it can receive.

**The everyday analogy:** paying in a restaurant. An embedded web view (a browser window inside the app) is like the waiter taking your card into the back room. The system browser is like the card machine brought to your table, with the bank's name on the screen and your hand over the keys. The comparison stops working in one place. Users do not always read the web address on the system screen. So the protection is technical (the app really cannot see the page), not only a look that feels safe.

Native (installed) apps follow RFC 8252, *OAuth 2.0 for Native Apps*. The rules are simple:

1. **Use the system browser**, never an embedded web view. On iOS that is `ASWebAuthenticationSession`. On Android it is Custom Tabs. The app cannot read what the user types, and the user's existing session and passkeys work.
2. **Always use PKCE.**
3. **Prefer claimed HTTPS redirects** (Universal Links on iOS, App Links on Android), not custom URL schemes such as `vaultpay://`. Only the app that proves it owns `vaultpay.example` can receive the redirect.
4. **Use a broker where available.** On iOS and Android, MSAL can pass sign-in to Microsoft Authenticator or the Company Portal. The broker gives one sign-in for several apps, supports Conditional Access based on the device, and can tie tokens to the device.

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

Pooja's team rebuilds sign-in in two sprints. The app's own username and password screen is removed. In its place is a "Sign in with VaultPay" button.

It opens the system screen with Entra ID's own page, then returns to the app. MFA works on day one. Passkeys work too, and merchants turn out to prefer them.

**A real-life example: one tap, step by step.** A merchant admin on Android taps **Sign in with VaultPay** in version 5.0 of the app:

1. MSAL makes a PKCE pair and looks for a broker. Authenticator is installed, so the broker handles the sign-in.
2. The broker already has her work session, so she approves with a fingerprint. Nobody types a password anywhere.
3. Entra ID checks Conditional Access, including MFA, and returns a code to the broker.
4. The broker gives the code back to the VaultPay app. The app redeems it with the verifier and stores the refresh token in the Android Keystore through MSAL.
5. On a second phone with no broker, step 1 uses Custom Tabs instead, and the code comes back through the verified App Link.

> **Boundary check:** the system browser stops the **app** from seeing credentials. It does not make a bad app safe. A fake "VaultPay" app can still open the real sign-in page and ask for its own tokens.

**Edge cases and exceptions:**

- **MSAL's broker redirect URIs are custom schemes.** MSAL's own `msauth...` redirect URIs are not HTTPS links. The broker protects them by checking the app's signing certificate hash on Android and its bundle ID on iOS. Follow the MSAL docs exactly for these, and check the current docs for the format.
- **The App Link file disappears.** Claimed links need `apple-app-site-association` or `assetlinks.json` under `/.well-known/` on the domain. If a website deployment removes the file, redirects silently go to the browser instead of the app. Check it in the web pipeline.
- **No broker, but a policy based on the device.** A policy that requires a compliant device works only through the broker. Without it, sign-in fails. Tell users to install Authenticator or the Company Portal, or choose carefully whom the policy covers.

> **Mini-challenge:** To keep the "native feel", a developer suggests showing Entra ID's real sign-in page inside a styled embedded web view. "It is Microsoft's page, so it is safe." Is it?

<details><summary>Answer</summary>

No. An embedded web view runs inside the app's process. So the app can read every key press and put script into the page. RFC 8252 forbids exactly this. It also loses the system browser's session and saved passkeys, so single sign-on breaks. Use the system browser or the broker.

</details>

> **Try this yourself:** On your phone, sign in to any app that uses `ASWebAuthenticationSession`. Notice the system message that says the app "wants to use" a domain to sign in. With that message, the operating system tells you that the app *cannot* see the page. An embedded web view gives no such promise.

### OpenID Connect: who signed in

**In plain English:** OpenID Connect adds a signed note to the OAuth steps. The note says who signed in, when and how. The app reads the note. The API never should.

**The everyday analogy:** at a hotel, reception checks your passport and gives you two things. A **receipt** says "Guest: the Corner Café owner, checked in 09:02, passport verified". There is also a **key card**. The receipt is for you (the client). The key card is for the door (the API). Showing the receipt to the door is useless. A door that accepted receipts would let in anyone who ever stayed at any hotel.

OAuth answers "may this app call this API?". It says nothing about *who* the user is. OIDC adds that, with four parts.

1. **The `openid` scope.** When you ask for it, an OAuth request becomes an OIDC request. `profile` and `email` add claims, and `offline_access` asks for a refresh token.
2. **The ID token.** A JWT whose audience is the **client**. It carries `sub`, `oid`, `tid`, `name`, `preferred_username`, `auth_time` and `amr` (how the user signed in). The client validates it in the way Chapter 1 described, with its own ID as the audience.
3. **The `nonce`.** The client sends a random `nonce` in the authorise request and checks that the ID token has the same value. This ties the ID token to *this* sign-in attempt. So nobody can use a token taken from another session in this one.
4. **Discovery and userinfo.** `.well-known/openid-configuration` tells clients every endpoint and where the keys are. The `userinfo` endpoint returns claims for an access token. In Entra ID it is `https://graph.microsoft.com/oidc/userinfo`, and the ID token usually already has what you need.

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

**A real-life example: what the BFF reads, and what it ignores.** The café owner signs in at 09:02 with a passkey. The BFF gets an ID token and keeps only the user key and the sign-in facts:

| Claim | Value (illustrative) | What the BFF does with it |
|---|---|---|
| `aud` | The BFF's own client ID | Rejects the token if it's anything else |
| `nonce` | The value it sent at 09:01 | Rejects a token from any other sign-in attempt |
| `tid` and `oid` | The tenant and the user's object ID | Uses the pair as the session's user key |
| `amr` | `["fido"]` | Shows "signed in with a passkey" on the security page |
| `email` | `owner@corner-cafe.example` | Displays it; never uses it as a key |

> **Boundary check:** an ID token describes **one sign-in event**. It is not a session, and nothing keeps it up to date. If an admin disables the user at 10:00, the ID token from 09:02 still validates. Revoking the session is the BFF's job, through short sessions, failed refreshes and Entra ID's sign-out signals.

**Edge cases and exceptions:**

- **`email` and `preferred_username` can change**, and they are not verified for every account type. Identify users by `oid` with `tid`, or by `sub`. In Entra ID, `sub` is pairwise per application, so the same user has a different `sub` in each app. `oid` is the same in all apps in a tenant.
- **No `nonce` after a refresh.** ID tokens returned from a refresh token grant may have no nonce. The libraries know this. A validator written by hand that always requires it will sign users out.

> **Watch out!** The ID token proves who signed in *to the client*. It is never a credential for an API. Suppose VaultPay's SPA sends the ID token to the invoices API "because it has the user's name in it". Then every app the user ever signed in to has a token that the API would accept. Chapter 1 explains why.

### The BFF and token-handler pattern: tokens never reach the browser

**In plain English:** a small server next to the web app does the sign-in and keeps the tokens. The browser gets only a cookie that scripts cannot read.

This is the main idea. The browser is the most dangerous place where your code runs. It runs other companies' scripts, extensions and anything that an XSS bug injects.

So do not keep credentials there. Put a small server, the **Backend for Frontend**, on the same site as the SPA. The BFF is a **confidential client**.

It runs the Authorization Code + PKCE flow and keeps the tokens in a cache on the server. It gives the browser only a session cookie that JavaScript cannot read. When the SPA calls `/api/invoices`, the BFF finds the session, adds the right access token and passes the call on. That passing part is the **token handler**.

RFC 10017 (BCP 212, August 2026) ranks the three browser designs in this order:

1. **Backend for Frontend.** Tokens stay on the server. The browser has a cookie. This is the strongest choice.
2. **Token-mediating backend.** The backend runs the flow and keeps the refresh token, but gives *access tokens* to the browser, which calls APIs directly. It is better than browser-only, because the long-life credential stays on the server. But an XSS attacker can still steal short-life access tokens.
3. **Browser-based OAuth client.** The SPA does everything itself, as in the previous section. It is acceptable only when the risk is low, and with every protection turned on.

The comparison: the BFF is a cloakroom. You give it your coat (your tokens) and get a numbered ticket (the cookie). The ticket is useless outside this cloakroom.

Nobody can steal the coat from you, because you are not carrying it. The comparison stops working in one place. A cloakroom ticket gets your coat back.

The BFF's cookie never returns the tokens to you. It only lets the attendant use them for you, on this site, while you are at the counter.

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

The session cookie is now the user's credential, so it gets every protection that the browser offers:

```http
Set-Cookie: __Host-vp-session=CfDJ8N...; Path=/; Secure; HttpOnly; SameSite=Strict
```

| Attribute | What it does | What it stops |
|---|---|---|
| `HttpOnly` | JavaScript cannot read the cookie | XSS stealing the session |
| `Secure` | Sent only over HTTPS | Reading network traffic, forcing plain HTTP |
| `SameSite=Strict` | Not sent on any request from another site | Most CSRF, cross-site leaks |
| `Path=/` | Valid for the whole app | Required by the `__Host-` prefix |
| `__Host-` prefix | The browser requires `Secure`, `Path=/` and *no* `Domain` attribute | A sister subdomain overwriting or reading the cookie |

**`Strict` or `Lax`?** With `Strict`, the browser does not send the cookie when the user arrives from another site, for example by clicking a link in an email. For an SPA, that is usually fine.

The HTML page does not need the cookie, and the SPA's own `fetch` calls are same-site, so they carry it. If your BFF also renders pages on the server that need the session on first arrival, use `Lax`. It sends the cookie on top-level `GET` navigations only.

The OIDC handler's own short-life **correlation and nonce cookies** are a special case. With `response_mode=form_post`, Entra ID's page *posts* the code back to your site, from another site. Those cookies must be `SameSite=None; Secure`, or the callback fails. ASP.NET Core sets them correctly. Do not change them to `Strict` to make them "safer".

#### CSRF: the price of cookies

The browser sends cookies automatically. So a bad website could try to make the user's browser call `POST /api/payouts`. Three layers stop it:

1. `SameSite=Strict` (or `Lax`) means the browser does not attach the cookie to requests from other sites.
2. The BFF requires a **custom header**, such as `X-CSRF: 1`, on every `/api` call. A form on another site cannot set custom headers. A `fetch` from another site with such a header causes a CORS preflight (a permission check), which the BFF never approves.
3. The BFF checks that the `Origin` header matches its own origin on requests that change data.

The Angular track covers Angular's `HttpClient` XSRF support and the Angular interceptor that adds the header.

> 🔗 **Frontend implementation:** Angular's interceptor chain, the `withXsrfConfiguration` setup and the BFF calls are in [HTTP, interceptors and security](#ng-http/h-the-production-code). [Frontend security](#react-security/h-the-production-code) has React's version, including where tokens are kept and a BFF session flow in Next.js route handlers.

#### What the BFF must and mustn't do

- **Must** be a confidential client. It proves itself with a certificate or, better, a federated credential backed by a managed identity.
- **Must** keep tokens in a cache on the server: in memory for one instance, or for many instances a shared cache such as Azure Managed Redis, **encrypted**.
- **Must** remove the browser's `Cookie` header before it passes the call to APIs. It attaches only the access token for *that* API's scopes.
- **Must not** become a second layer of business logic. It is a layer for security and shaping data. [The BFF pattern](#dp-gateway-bff/h-pattern-backends-for-frontends) explains what belongs in it.
- **Must not** offer a general "pass anything through" route. Each route goes to one downstream API with one set of scopes.

> **Why Redis for the token cache, and not Cosmos DB?** Every call through the BFF needs the token, so the store must be fast. Cosmos DB saves each write with several copies first. Redis copies later and can lose the last seconds. For tokens, that's fine: the merchant gets a `401` and signs in again. **I'd change when** a lost entry costs more than a new sign-in, for example a half-filled payout form. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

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

> **Boundary check:** the BFF works only when the SPA and the BFF are on the **same site**. If the SPA is on a CDN domain and the BFF on another, the session cookie becomes a third-party cookie, which browsers block more and more. Also, the BFF does not stop an attacker's script in an open tab from using the session. It stops the script from taking the session away.

**Edge cases and exceptions:**

- **The cookie is valid but the cache is empty.** Redis was cleared, or an entry was removed. The session looks signed in, but getting a token fails with an error. Catch it and return `401`, not `500`, so the SPA sends the user to `/bff/login`.
- **Adding instances signs everyone out.** The cookie is encrypted with ASP.NET Core Data Protection keys. If each instance has its own keys, one instance cannot read a cookie made by another. Store the keys in one central place and protect them with Key Vault.
- **Downloads and the CSRF header.** A plain `<a href="/api/invoices/10442/pdf">` cannot send `X-CSRF: 1`, so the check returns `403`. Download with `fetch` and a blob. Or give safe, read-only downloads their own route with an `Origin` and `Sec-Fetch-Site` check.
- **A hacked sister subdomain is the same site.** `SameSite` works on the registrable domain (the main domain you own). So `blog.vaultpay.example` is the same site as `app.vaultpay.example`. The `__Host-` prefix and the exact `Origin` check keep a hacked marketing site out.

> **Mini-challenge:** Rajesh clicks a link in an email to `https://app.vaultpay.example/invoices/10442`. The cookie is `SameSite=Strict`. Is he signed in when the page opens?

<details><summary>Answer</summary>

Yes. The click from the email comes from another site, so that one request arrives without the cookie. But it only gets `index.html`, which needs no session.

The SPA then calls `GET /bff/user` from the page itself. That is a same-site request, so the browser attaches the cookie, and the BFF returns his name and roles. `Strict` causes a problem only when the first request needs the session, such as a server-rendered page. In that case you choose `Lax`.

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

Back to Thursday's demo. The SPA uses PKCE correctly. It keeps the access token in memory, because Tuesday's fix took it out of `localStorage`.

But memory is cleared on every page load. On F5, the SPA starts with nothing, so MSAL sends Rajesh to sign in again. A new tab is a new page, with new, empty memory.

There are only four ways to solve this, and each one has a cost.

**In plain English:** a token kept only in the page's memory disappears on every reload. Each choice below either keeps it in a place that survives, or gets a new one quickly.

**The everyday analogy:** memory storage is like writing the door code on your hand in ink that washes off. Nobody can read it from your coat pocket. But every time you wash your hands (press F5), it is gone and you must ask reception again.

**Option A: the BFF.** Move the tokens to the server. The `HttpOnly` cookie survives reloads and new tabs, because the browser stores it, and JavaScript still cannot read it. On F5, the SPA calls `GET /bff/user`, gets the user's name and roles from the session, and continues.

None of the user's tokens are in the browser at all. This is RFC 10017's first choice, and VaultPay uses it for the merchant portal and the admin tools.

**Option B: MSAL with memory storage plus silent renew.** Keep the browser-only design. On load, when the cache is empty, call MSAL's `ssoSilent`. MSAL opens a **hidden iframe** (an invisible inner page) to Entra ID's authorise endpoint with `prompt=none`.

If the user still has a session cookie at `login.microsoftonline.com`, Entra ID returns a code to the iframe, and MSAL swaps it for new tokens. There is no visible redirect. The refresh token is only in memory while the page is open.

The problem: seen from inside your page, `login.microsoftonline.com` is a **third-party** context. Safari and Firefox block third-party cookies by default. Chrome's plans have changed several times, so check the current state. When the cookie is blocked, the iframe gets "login required", and the silent renew fails.

**Option B2: memory storage plus a redirect bounce.** When the iframe fails, make the same `prompt=none` request as a full-page redirect. First-party cookies work there. So the user goes to Entra ID and straight back, signed in, in about a second, with a visible flash.

It works everywhere. But every F5 is a round trip, and links to inner pages need care to restore the state.

**Option C: MSAL with `sessionStorage`.** Tokens survive F5 in the same tab, but not in new tabs. Any XSS can read them, the same as with `localStorage`, only limited to one tab. It is MSAL's default, and most browser-only apps really use it. It is a trade-off, not a fix.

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

**VaultPay's decision.** The merchant portal moves money and the admin tools give refunds, so both go behind a BFF (option A). One read-only internal dashboard is used only on managed devices. It keeps MSAL in memory and renews with a redirect bounce (option B2).

This is a written exception in the risk register, reviewed every six months. Nothing uses `localStorage` any more, and a lint rule (an automatic code check) fails the build if `cacheLocation` is set to it.

> **Aha!** The BFF does not make XSS harmless. An attacker with a script on your page can still call `/api/payouts` through the BFF while the victim's tab is open. What the BFF removes is *taking data away*. Nothing that the attacker steals works anywhere else, or after the tab closes. So instead of "rotate every merchant's session", your task is only "fix the XSS bug". Use it together with CSP and output encoding from [Chapter 7](#sec-owasp-web-api).

> **Mini-challenge:** Meera asks: "If the BFF holds tokens, is the BFF now the most attractive target? What stops an attacker who hacks it from using every merchant's tokens?" What do you answer?

<details><summary>Answer</summary>

Yes, the BFF puts the risk in one place, so you defend it like a store of credentials:

- The token cache is encrypted when stored, separated by session, and kept in a private Redis instance that only a Private Endpoint can reach.
- The BFF signs in to Entra ID with a federated credential backed by a managed identity, so there is no client secret to steal.
- It asks only for the scopes that each route needs, so a hack gives only narrow tokens.
- Access tokens are short-lived, and revoking the session stops refresh.

You patch, monitor and deploy a server through a pipeline. It is a much smaller target, and easier to defend, than tens of thousands of browsers running other companies' scripts. The point is to put the risk where you can defend it.

</details>

> **Boundary check:** every browser-only option (B, B2 and C) lets an attacker's script read access tokens, and all of them depend on Entra ID's own session cookie. Sometimes that session ends, or the sign-in frequency rule in Conditional Access requires a new sign-in. Then every option, also the BFF, sends the user back to sign in. That is the policy working, not a bug.

**Edge cases and exceptions:**

- **Deep links with a bounce.** Option B2 leaves the page. Before the redirect, save the page the user wanted (in MSAL's `state`, or `sessionStorage`). If not, users land on the home page every time.

### Refresh tokens: rotation and reuse detection

**In plain English:** a refresh token is a longer-life ticket that buys new access tokens. Each time you use it, you get a new one back, and the old one should never be seen again.

**The everyday analogy:** a library card that is replaced at every visit. You give in the old card and leave with a new one. If someone arrives with a card that was already given in, the library knows that a copy exists. It cancels every card in that chain, also yours. The comparison stops working in one place: the library cannot tell which of the two people is the real member, so both must come to the desk again.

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

**Rotation** means every refresh returns a *new* refresh token, and the client must use the new one next time. **Reuse detection** works like this: if an old token ever comes back, the authorisation server assumes that someone stole it.

So it cancels the whole token family (all tokens in the chain).

"So the honest user is thrown out too?" Pooja asks.

"Yes," Vivek says. "The server sees one ticket twice, and it can't tell who the thief is. So both must sign in again. Only one of them can."

RFC 9700 requires refresh tokens for public clients to be either **sender-constrained** or **rotated**.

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

Entra ID gives a new refresh token every time you use one. How strictly it detects reuse, and how it treats old tokens, is Entra ID's own internal behaviour. Check the current docs, and do not make it your only control. For your own clients, these rules matter:

- **Single-flight refresh.** When 14 requests get a 401 at the same time, only *one* should refresh. The others wait for its result. Without this, a rotating authorisation server sees 13 "reuses" and cancels the session. The Angular track shows the interceptor that does this in [how it works in plain English](#ng-http/h-how-it-works-in-plain-english). In a BFF, MSAL's token cache does it.
- **Save the newest token safely, in one step (atomically).** In a shared cache, two BFF instances can race, and the older token may be written last.
- **Never log refresh tokens**, and never send them anywhere except to the token endpoint.

**A real-life example: two BFF instances, one session.** At 10:05 two requests from the café owner's tab arrive at the same moment. They reach two BFF instances, A and B. Both see an expired access token, and both hold refresh token RT5.

| Without coordination | With a lock for each session |
|---|---|
| A redeems RT5, gets RT6, writes it to Redis | A takes the lock for her session and redeems RT5 |
| B redeems RT5 a few milliseconds later | B waits for the lock |
| A strict server sees RT5 used twice and cancels the family | A writes RT6 and releases the lock |
| Even without reuse detection, B may write its result last and overwrite the newer token | B reads RT6's access token from the cache: no second call |
| She is signed out at 10:05 | She never notices |

> **Boundary check:** rotation detects theft only when **both** the thief and the real client use the chain. Suppose her laptop is closed for the weekend and the thief refreshes first. Then the thief has access until she returns on Monday and triggers reuse detection. Rotation limits how long a stolen token lives. Sender-constrained tokens ([DPoP and mTLS](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls)) stop it from working on another machine at all.

**Edge cases and exceptions:**

- **The reply that never arrived.** A phone in a tunnel sends RT1, the server rotates it, and the reply is lost. The app still has RT1, so its retry looks exactly like reuse. Some servers allow a short grace period for this. Check how your provider behaves, and on `invalid_grant` sign the user in again.

> **Mini-challenge:** Before the BFF, the admin tools open a dashboard that sends 14 API calls at once, just after the access token expired. Rotation with reuse detection is on. What happens with single-flight refresh, and without it?

<details><summary>Answer</summary>

Without single-flight, all 14 calls refresh with the same token. The first call rotates it. The other 13 look like replays, and the server may cancel the whole family, so the user is signed out in the middle of a click.

With single-flight, one call refreshes. The other 13 wait for it and retry with the new token. There is one token-endpoint call and no sign-out.

</details>

### Session lists, remote sign-out and fresh proof

A **session** is the record that one device is signed in. Customers want to see their sessions, end one, and feel sure it has ended. A self-contained access token can't give you that alone, because it stays valid until it expires and nobody keeps a list.

So keep your own **session inventory**: a table with one row for each sign-in on each device. For VaultPay it could hold these values:

- the user and a session ID;
- the kind of device and a friendly name;
- when and how the person signed in, and when the device was last seen;
- a link to the refresh token or server-side cookie behind it.

**Ending one session** means marking the row as revoked and deleting its server-side cookie or refresh token. A web session held by a BFF ends at the next request. A mobile app loses access when its short access token expires and the refresh is refused. So keep access tokens short, or check the session ID on sensitive calls. **Sign out everywhere** revokes all the rows and also revokes refresh tokens at the identity provider.

**Fresh proof for risky actions.** A live session is not enough to send money. Ask for **step-up**, which is a new, stronger sign-in check, just before the action. The API must check this itself, from the claims in the token, such as when and how the person authenticated. A hidden button in the browser protects nothing.

**How you see it works:** sign in on two test devices, end one, and call an API from both. The ended one must fail within the time you promised, and the other must still work. Log every revocation with who did it. Tell the user when a new device signs in, so they can spot one they don't know.

### Client credentials: when there's no user

**In plain English:** when no person is involved, the app signs in as itself. On Azure, the platform can confirm who the app is, so the app has no password to keep.

**The everyday analogy:** a company van whose engine starts only inside the company's own yard. There is no key to copy, lose or leave in a drawer. The comparison stops working in one place: anyone who gets into the yard, meaning anyone who can run code on that VM, can drive the van. A managed identity is only as safe as the machine it is attached to.

The nightly export job, the payout scheduler and the reconciliation worker (which matches records) run with nobody signed in. They use the **client credentials** grant: the app signs in as itself and gets an **app-only** token. That token has `roles` (application permissions), no `scp`, and no user.

What changes is *how the app proves who it is*. On Azure, in order of preference:

1. **Managed identity.** Azure gives the compute resource (the machine or service) an identity and gives it tokens through a local endpoint. There is no secret anywhere: not in config, not in Key Vault, not in a pipeline.
2. **Federated identity credential (workload identity federation).** An app registration trusts tokens from another issuer: a GitHub Actions OIDC token, an AKS service account token, or a managed identity. Use it where you cannot use a managed identity directly, for example across tenants, from another cloud or from CI.
3. **Certificate.** A private key in Key Vault signs a client assertion (a signed proof of identity). It works, but it is still a credential that you must rotate.
4. **Client secret.** A password for an app. Avoid it. In [Chapter 4](#sec-managed-identity), Amit's leaked connection string teaches VaultPay why.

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

The `/.default` scope means "every application permission that an admin has given this app for this API". App-only flows cannot ask for single scopes, because there is no user to consent (agree).

With a managed identity, the workload does not call Entra ID's token endpoint at all. It asks the platform. On a VM, that is the Instance Metadata Service (IMDS) at `169.254.169.254`.

It answers only requests that have `Metadata: true` and do not have `X-Forwarded-For`. This protects against SSRF. App Service, Functions and Container Apps have a local identity endpoint instead, given by environment variables. `Azure.Identity` hides the difference.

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

For a managed identity to get `roles` for *your* API, an admin assigns the app role to the managed identity's service principal. At the time of writing there is no portal button for this. You use a Microsoft Graph call, shown later in the implementation section.

> **Boundary check:** `.default` gives the token **every** application permission of the app. You cannot narrow it for one call, so narrow it by giving fewer permissions. Also, app-only tokens skip every user check. If the export job's role is `Invoices.Export.All`, a bug in the job can export every merchant's invoices.

**Edge cases and exceptions:**

- **System-assigned identities are deleted with their resource.** If you rebuild the VM, you get a new principal with no role assignments. Use a user-assigned identity when the identity must live longer than the machine.
- **SSRF can become identity theft.** A bug may let an attacker make the VM fetch a URL that they choose. They can point it at the token endpoint. The `Metadata: true` header check helps, and [Chapter 7](#sec-owasp-web-api) shows the rest of the defence.

> **Mini-challenge:** To save work, someone suggests that the export job and the payout scheduler share one user-assigned identity. What do you say?

<details><summary>Answer</summary>

No. A shared identity means shared permissions. The export job could schedule payouts, and the scheduler could export every invoice. Also, the logs show one principal for two jobs, so you cannot tell which job acted. One identity per workload costs almost nothing.

</details>

> 🔗 **Deep dive:** [Chapter 4](#sec-managed-identity) covers managed identities, workload identity federation and Key Vault in full. SwiftBite's version is in [a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service) and [services prove who they are to each other](#services-security/h-step-5-services-prove-who-they-are-to-each-other). The federation pattern itself is in [Federated Identity](#dp-ops-security/h-pattern-federated-identity).

### On-Behalf-Of: APIs calling APIs for a user

Wednesday's problem: the invoices API needs data from the ledger API *for this user*, and the ledger must still be able to check the user's permissions. If you pass the token on, the ledger must accept tokens made for someone else.

If you use client credentials, you lose the user: the ledger sees only "the invoices API".

**In plain English:** the middle API gives the user's token to Entra ID and gets a new one for the next API. The new token still names the user, but has a narrower permission and the next API as its audience.

**The everyday analogy:** your solicitor (lawyer) goes to the land registry with your signed letter of permission. The registry does not let the solicitor use your passport. It gives a pass in the solicitor's name, marked "acting for" you, valid only at that counter.

**On-Behalf-Of** (OBO) solves this. The invoices API sends the user's incoming token to Entra ID as an **assertion** (proof). It asks for a *new* token, given to the invoices API, for the **ledger** as audience, with the ledger scope it needs, and still carrying the user's identity.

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

Now each token has the right audience and each API checks its own audience. The ledger's logs show both the user (`oid`) and the calling app (`azp`). The browser does not need `Ledger.ReadWrite` any more. It asks only for `Invoices.Read`, and the invoices API asks for exactly `Ledger.Read`, nothing more.

The rules for OBO:

- **Narrow at every step.** The downstream scope should be the minimum that the middle API needs, not "everything the user has".
- **OBO works only for delegated tokens.** You cannot use OBO with an app-only token. For a job with no user, use client credentials.
- **Consent must exist** for the middle API's delegated permission to the downstream API. If not, Entra ID returns `interaction_required` or `invalid_grant`. The middle API must then send the challenge back to the client, so the user or an admin can consent.
  For chains of your own apps, give admin consent early. Or list the client in the middle API's `knownClientApplications`, so that one consent covers both.
- **Save (cache) OBO tokens per user and per scope**, with the incoming token as the key, so you do not call Entra ID on every request. `Microsoft.Identity.Web` does this.
- **Watch the length of the chain.** Every step adds delay and a new way to fail. Two OBO steps is common. Four suggests that the services are split in the wrong places.

> **Auditor's view:** "Show me that you can trace a payout approval to a person." Say tokens are passed through. The ledger log says "user X" but cannot prove which service sent it.
> With OBO, the token at every step names the user (`oid`) and the direct caller (`azp`). Each log records both. A SOC 2 auditor samples this chain of evidence.

**A real-life example: the two tokens side by side.**

| Claim | T1, arriving at the invoices API | T2, sent to the ledger |
|---|---|---|
| `aud` | Invoices API | Ledger API |
| `azp` | Merchant BFF | Invoices API |
| `oid` | The café owner | The café owner |
| `scp` | `Invoices.Read` | `Ledger.Read` |
| Lifetime | About an hour (illustrative) | About an hour, cached per user |

> **Boundary check:** OBO carries the user's **identity**, not the user's **authorisation**. The ledger must still check that this user may read payment `p-4471`. OBO also needs a live incoming token, so it works only while a request is running.

**Edge cases and exceptions:**

- **Work in a queue.** The invoices API puts a "regenerate PDF" message on Service Bus, and a worker reads it two hours later. The user's token has expired, and putting tokens in messages leaks them anyway. Send the user's `oid` and `tid` as data, act with the worker's own app permission, and check the user's rights again in code.
- **Claims challenges from downstream.** The ledger's resource may require a stronger sign-in. Then the swap fails with a challenge. It must go back to the client unchanged, or the user is stuck in a loop.

> **Mini-challenge:** A developer suggests that the ledger just accepts tokens with `aud` = invoices API, "as long as we also check `azp`". Why is OBO still better?

<details><summary>Answer</summary>

Because then any token for the invoices API also works at the ledger, including one stolen from a browser. It carries invoice scopes that the ledger cannot understand. With OBO, the ledger accepts only tokens made for the ledger, with ledger scopes. Only Entra ID can make these, after it checks consent.

</details>

> 🔗 **Deep dive:** [Who are you, and what may you do](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services) shows how SwiftBite passes identity through its gateway.

### When a later API demands a stronger sign-in

Sometimes the API in the middle of a chain can't get the next token. Say VaultPay's invoices API uses On-Behalf-Of to reach the ledger, and a new Conditional Access rule requires MFA for the ledger. The user signed in without it.

The middle API has no screen, so it can't ask the user for anything. Entra returns an error such as `interaction_required`, with a **claims challenge**: a small description of what the new token must prove. In MSAL.NET this arrives as `MsalUiRequiredException`, and its `Claims` property holds the challenge.

The mistake is a general error handler that turns this into "500, something went wrong". The client then retries for ever and the user never learns that one more step would fix it.

The right path passes the challenge back to whoever can show a prompt.

```mermaid
sequenceDiagram
  participant W as Web client
  participant A as Invoices API
  participant E as Entra ID
  W->>A: call with token
  A->>E: On-Behalf-Of for ledger
  E-->>A: interaction_required and claims
  A-->>W: 401 with claims challenge
  W->>E: sign in again with claims
  E-->>W: new token
  W->>A: retry
```

The API answers `401` with a `WWW-Authenticate: Bearer` header that carries `error="insufficient_claims"` and the encoded claims. The client asks for a new token with those claims, skipping its cached one, and then retries once. Each link in a longer chain passes the challenge on, unchanged.

**How you see it works:** in a test tenant, require MFA only for the last API. Sign in without it and call the first one. You should see one prompt and then success, with no 500 in the logs.

### Single sign-on all the way into the database

Many tools reach a database through one shared service account. That is simple, but the database then sees only that account. Row rules such as "each region sees its own merchants" can't work, and the audit log can't name a person.

**External OAuth** means the database trusts access tokens from your identity provider instead of holding its own passwords. The user signs in to the tool with Entra. The tool gets a token whose **audience** is the database, and sends it with the query. The database checks the issuer, signature, audience and lifetime. Then it maps a claim, such as the sign-in name, to one of its own users.

For VaultPay's analytics warehouse, the setup has four parts:

1. Create the users and roles in the database, ideally synced automatically from your directory.
2. Register the trust: the token issuer, the address of the signing keys, the expected audience and the claim that names the user.
3. Give each user a default role with the least access they need. Keep admin roles out of this sign-in path.
4. Write the row rules against the signed-in user or role.

Check how the tool runs queries. A live query can use the reader's identity. A scheduled copy of the data usually runs under one stored login, so the database's row rules don't protect the copy. Secure it in the reporting tool too, or keep that data live.

**How you see it works:** run the same report as two users with different regions and compare the rows. Then read the database's query history. It should show their names, not the shared account. Finally remove the shared account's access.

### Device code: sign in on another device

**In plain English:** the device shows a short code. You type it into a browser on your phone or laptop and sign in there. When you finish, the device gets the tokens.

**The everyday analogy:** linking a TV streaming app: the screen shows a code, and you type it on your phone. Now imagine a stranger gives you a code and says "type this in for me, please". The streaming app cannot tell the difference, and neither can the identity provider.

Some clients have no browser or no keyboard: a CLI on a jump box, a counter screen in a shop, a smart TV. With the **device authorisation grant** (RFC 8628), the user finishes the sign-in on a phone or laptop instead.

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

The client that keeps asking (polling) must wait for the `interval`, and wait longer on `slow_down`. It stops on `authorization_declined` or `expired_token`.

The weak point is clear: **the user signs in on one device, and a different device gets the tokens**. An attacker can start a device code flow and send the victim a believable message ("enter this code to join the meeting").

When the victim signs in, the attacker gets tokens. Microsoft has publicly reported real device code phishing campaigns. So:

- Use device code only where no browser-based flow is possible.
- Block it everywhere else. Conditional Access has an **authentication flows** condition. It can block device code flow for everyone except named users, apps or locations. Check the current docs for its status and options.
- Keep the scopes that device-code clients ask for small.

VaultPay allows device code for exactly one app, the `vpctl` support CLI, only for the support group, and only from managed devices. This replaces Chapter 1's habit of copying tokens out of browser developer tools into tickets.

**A real-life example: one `vpctl login`, with times.** At 14:00 a support engineer runs `vpctl login` in an SSH session on the jump box. The code expires in 900 seconds and the CLI asks every 5, so at most 180 times. She signs in on her laptop at 14:01. Conditional Access checks the support group and a managed device, and the next request gets a narrow token just for support.

> **Boundary check:** Conditional Access checks the sign-in on the device where the user **types the code**. It never asks the device that receives the tokens to prove anything. Check the current docs for how your policies treat device code sign-ins. That is why you must restrict the flow itself, not only the sign-in.

**Edge cases and exceptions:**

- **Device code in CI pipelines.** A pipeline cannot type a code. Use workload identity federation for pipelines ([Chapter 4](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else)).

> **Mini-challenge:** Meera notices that `vpctl` also runs on engineers' laptops, which have a browser. Should it still use device code there?

<details><summary>Answer</summary>

No. Sometimes the CLI runs where there is a browser. Then the better flow is Authorization Code with PKCE and a loopback redirect to `http://localhost` on a random port. RFC 8252 describes this. The sign-in and the tokens then stay on the same device.

Device code should be the backup for SSH sessions on the jump box, where there is no browser. Then you can narrow the Conditional Access exception to that use.

</details>

### Why ROPC is forbidden

**In plain English:** with the password grant, the app collects your password and passes it on. OAuth was invented to avoid exactly that.

**The everyday analogy:** you give the window cleaner your house keys so that he can get into the back garden. It works, until you add an alarm or wonder who else has copied them.

Back to Monday's mobile app. With the ROPC grant, the user's real password goes to the client, which sends it to the token endpoint:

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

- **The client sees the password.** Every app that uses ROPC is a place where the password can leak. Every user learns to type it into things that are not the identity provider.
- **No MFA, no passkeys, no Conditional Access prompts, no federation** (sign-in through another provider). ROPC can carry only a password, so every modern defence is skipped or broken.
- **It is an endpoint for password spraying.** An attacker can test passwords against the token endpoint without ever opening a sign-in page.
- **Consent cannot happen.** There is no screen to show it on.

Microsoft's own documentation advises against ROPC with Entra ID for the same reasons. It also does not work for accounts with MFA, personal accounts or federated accounts. For a native app, the answer is always Authorization Code + PKCE through the system browser or a broker, as Pooja's team now does.

**A real-life example: turning ROPC off without leaving users stuck.** Version 4.x of the app still sends passwords. Pooja releases a check for the minimum app version. Vivek watches ROPC sign-ins go down in the sign-in logs. He turns off public client flows on the old registration only when they reach zero.

> **Boundary check:** ROPC still "works" in Entra ID for accounts with no MFA and no federation. That is exactly why it is dangerous: it works best for your weakest accounts. "MUST NOT" in RFC 9700 has no exception for internal apps.

> **Watch out!** "We will use ROPC only for automated tests" is how ROPC stays alive. Test accounts with ROPC need MFA turned off, so they become the weakest accounts in the tenant. For tests, use a test-only tenant. Or control the real sign-in page with a browser automation tool, with a test account that Conditional Access limits to the CI network.

### Scopes, roles and consent

**In plain English:** a scope is what an app may do for you. A role is what you, or an app, are allowed to be. Consent is the signed record that someone agreed to the scope.

**The everyday analogy:** think of three things. A power of attorney lets your accountant send one tax return for you (scope). The "finance manager" badge you wear is your role. The signed form in the office cabinet is consent. The accountant's power is never more than yours: if you cannot sign for the company, neither can they.

People often confuse these three ideas.

**Scopes (delegated permissions)** describe what an **app** may do **for a signed-in user**. `Invoices.Read` on VaultPay's invoices API means "this app may read invoices, as the user, within what the user can see". They appear in `scp`.

The *real* permission is where both overlap: the app's scope **and** the user's own rights. A scope never lets an app see more than the user could.

**App roles** describe what a **user** or an **app** *is*. Given to a user, `Merchant.Admin` says the user may manage their merchant. Given to an app (an **application permission**), `Invoices.Export.All` says the app may export every invoice, with no user involved. Both appear in `roles`.

**Consent** is the saved agreement that an app may have a set of delegated scopes. A user can consent for themselves to low-risk scopes, if the tenant settings allow it. An admin can consent for the whole tenant.

Application permissions always need admin consent. In Entra ID, consent becomes an `oauth2PermissionGrant` (delegated) or an `appRoleAssignment` (application) on the client's service principal.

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

**Incremental (step-by-step) consent.** Ask for scopes when the feature needs them, not all at sign-in. VaultPay's SPA used to ask for `Ledger.ReadWrite` at sign-in "in case". Now the BFF asks only for `Invoices.Read` at sign-in. It asks for `Payouts.Approve` only when a merchant admin opens the payouts screen.

**`.default`.** Asking for `api://vaultpay-invoices/.default` means "all permissions already agreed for this API". Client credentials require it. It is also useful for OBO and for apps whose permissions an admin has agreed in advance.

**Consent phishing.** An attacker registers a multi-tenant app called "VaultPay Invoice Helper". It asks for `Mail.Read` and `offline_access`, and the attacker sends merchants a link. One click on "Accept" gives the attacker a long-life refresh token for the user's mailbox.

No password is stolen, and MFA was passed. Defences: let users consent only to verified publishers and low-risk permissions. Turn on the **admin consent workflow**, so users can ask for access instead of giving it.

Review the given permissions regularly. [Chapter 3](#sec-entra-authz) sets these for the whole tenant.

**A real-life example: the overlap in action.** The café's part-time bookkeeper does not have the `Merchant.Admin` role. She opens the admin screens. The app has admin consent for `Payouts.Approve`. She presses **Approve**:

| Check | Bookkeeper | Café owner |
|---|---|---|
| Token has `scp` `Payouts.Approve` | Yes | Yes |
| Token has `roles` `Merchant.Admin` | No | Yes |
| The payouts API's decision | `403` | Approved |

The scope lets the app act **for** a user. Only the role says that this user may approve at all.

> **Boundary check:** scopes are broad. `Invoices.Read` says nothing about **which** invoices, so your API must still check each object. Roles in a token show the moment the token was created. If you remove a role, it stays until the next token.

**Edge cases and exceptions:**

- **A new scope after admin consent.** Admin consent covers the permissions that existed when it was given. If you add one later, users see a consent question, or an error if user consent is off. Give consent again as part of the release.
- **The API forgets to check the role.** If the payouts API checks only the scope, the bookkeeper's approval goes through. Check both.

> 🔗 **Deep dive:** [Chapter 3](#sec-entra-authz) covers detailed "can this user see this invoice?" logic, many app roles, and `tid` validation for multi-tenant apps. [Chapter 7](#sec-owasp-web-api) gives the OWASP view of broken object-level authorisation.

## Boundaries, trade-offs and traps

Here you learn when each flow is right, when it is wrong and what it costs.

> [!CAUTION]
> Tokens stored in `localStorage` can be read by any script on the page. For browser apps, prefer a backend that holds the tokens.

### When to use it

Find your type of client first. For example, a merchant approves a payout in the web app. That's a browser app that moves money, so it belongs in the first row.

| Flow | Client type | Trust boundary | Typical compliance trigger |
|---|---|---|---|
| Auth code + PKCE via a **BFF** | Browser apps that move money or data | Tokens stay inside VaultPay's servers | PCI DSS and SOC 2 for any screen touching payments or personal data |
| Auth code + PKCE, **browser-only** | Low-risk SPAs where a BFF is impossible | Tokens in the browser, in memory | A written acceptance of the risk |
| Auth code + PKCE, **native** | iOS, Android, desktop | System browser or broker; refresh token in the OS keystore | MFA for all users |
| Auth code + PKCE, **confidential web app** | Server-rendered sites | Tokens on the server | Same as BFF |
| **Client credentials** with managed identity | Jobs, workers, daemons on Azure | Platform-issued identity, no secret | "No shared or embedded credentials" |
| **Client credentials** with federation | CI, other clouds, cross-tenant | Trust in an external issuer, scoped by subject | Same, plus supply-chain controls |
| **OBO** | A web API calling another API for a user | Each hop narrows audience and scope | Traceability of user actions across services |
| **Device code** | No browser or keyboard on the device | Sign-in on a second device | Only with Conditional Access restrictions |

### When NOT to use it

"Not even for our tests?" Amit asks, and points at ROPC. "A test account has no second proof."

"Not even there," Vivek says. "Then the test account needs an exception. And I've never seen an exception that went home by itself."

- **Implicit grant.** RFC 9700: SHOULD NOT. Untick it in every app registration.
- **ROPC.** RFC 9700: MUST NOT. Not for mobile, not for old apps, not "just for tests".
- **Passing tokens between services.** Use OBO when the user matters, or client credentials when the app acts for itself.
- **Device code where a browser exists.** It can be phished because of how it is designed.
- **Client secrets on Azure compute.** A managed identity removes the secret. A federated credential removes it everywhere else.
- **mTLS between your own Azure services "for zero trust"** when managed identity tokens and private networking already prove identity. You would run a certificate authority to solve a problem that is already solved. Keep mTLS for partners and regulators that require it.
- **A BFF for a public, read-only site with no user data.** With no tokens, you do not need one.
- **OBO for app-only work.** It does not work, and it should not: there is no user.

### Hard boundaries and security traps

**Token replay.** A bearer token works for whoever holds it. Keep tokens out of the browser (BFF), out of logs, and out of URLs: never put tokens in query strings. Short lifetimes and refresh rotation limit the damage when one escapes.

**XSS vs CSRF.** When you move tokens from `localStorage` to an `HttpOnly` cookie, XSS can no longer steal them, but CSRF becomes a risk.

"So we close one door and open another," Meera says.

"Yes, but the second door has good locks," Vivek says. "`SameSite`, a custom header and a check of the `Origin`. For a token that a script can read, there's no such lock."

So make this change, then close CSRF properly.

**Careless redirect URIs.** Wildcards, `localhost` redirects left in production registrations, and open redirects on your own site all let codes reach an attacker. Allow exact matches only, and check the list. For example, somebody adds `localhost` for one test on a Tuesday. A year later it's still there, and nobody knows why.

**Mix-up and code injection.** A client that uses several authorisation servers can be tricked into sending a code from one to another. PKCE, `state`, and checking the `iss` parameter in the authorisation response (RFC 9207) protect against this. MSAL and the ASP.NET Core OIDC handler do the first two. Check your library for the third.

**Broad roles and broad scopes.** `.default` in an SPA, `Ledger.ReadWrite` "in case", or one `Admin` role make every token a master key. Ask for the narrowest scope that a screen needs, when it needs it.

**Token bloat.** Every scope, role and group travels in every request. A BFF helps here too: the browser's cookie stays small, and only the call from the BFF to the API carries the token.

**Consent fatigue and consent phishing.** If users see consent questions all the time, they click "Accept" on anything. For example, the fifth question in one morning gets no reading at all. As an admin, consent to your own apps in advance, limit user consent, and turn on the admin consent workflow.

**Refresh races.** With rotation and no single-flight refresh, the authorisation server thinks it sees theft, and signs out many users at once.

### How to choose

> **One rule:** If a person is present, use Authorization Code with PKCE through the identity provider's own pages. Keep the tokens on a server that you control, unless you have written down why you cannot. If no person is present, let the platform prove the workload's identity with a managed identity or federation. When an API needs another API, swap the token with OBO. Never pass it on.

"One more server for each web app?" Rajesh asks. "Who pays for that?"

"We do," Meera says. "Somebody must run it and look after it, day and night. But next time you can press F5 in front of a customer."

"And our public help pages?" Anjali asks. "They have no sign-in, so they need no BFF," you say.

## Templates, policies and threat models

These are reusable tools for choosing a flow and checking it for risks.

### Template 1: the OAuth flow decision matrix

Fill in one row for each client. This is VaultPay's table after week 2. The last row is the exception, and it carries a name: for example, the auditor can ask Sanjay why it's allowed.

| Client | Human present? | Runs where? | Flow | Credential | Token storage | Owner |
|---|---|---|---|---|---|---|
| Angular merchant SPA | Yes | Browser | Auth code + PKCE in the merchant BFF | Federated credential from the BFF's managed identity | Encrypted Redis, server-side | Anjali |
| React admin tools | Yes | Browser | Auth code + PKCE in the admin BFF | Same | Same | Vivek |
| iOS and Android apps | Yes | Device | Auth code + PKCE, MSAL with broker | None, public client | Keychain or Keystore via MSAL | Pooja |
| Invoices API to ledger API | Yes, upstream | Container Apps | OBO, `Ledger.Read` | Federated credential from managed identity | MSAL token cache | Anjali |
| Nightly export job | No | Azure VM | Client credentials | Managed identity | In memory | Anjali |
| `vpctl` support CLI | Yes | Engineer laptop | Device code, CA-restricted | None, public client | OS keychain via MSAL | Vivek |
| Read-only ops dashboard | Yes | Browser | Browser-only auth code + PKCE, memory cache, redirect renew | None, public client | Memory only | Exception owner: Sanjay |

### Template 2: app registration review checklist

Run it on every app registration every quarter, and on every new one before it goes to production:

- [ ] Implicit grant (access and ID tokens) unticked.
- [ ] Public client flows ("Allow public client flows") off, unless the app is a native or device-code client.
- [ ] Redirect URIs exact, HTTPS, no wildcards, no `localhost` in production apps.
- [ ] SPA redirect URIs registered under the SPA platform only for clients that really are browser-only.
- [ ] No client secrets. Certificates only where federation or managed identity is impossible, with expiry alerts.
- [ ] Requested permissions are the minimum. No `Directory.ReadWrite.All` "for convenience".
- [ ] Owners listed: at least two named people.
- [ ] Access token version 2. `idtyp` optional claim on APIs that accept both user and app tokens.
- [ ] Assignment required ("Assignment required?" set to yes) for staff-only apps, so only assigned users can sign in.

### Template 3: cookie and session policy for BFFs

Two clocks run for every session: one for doing nothing, and one for the whole day. For example, a merchant signs in at 07:00 and works without a break. At 19:00, they must still sign in again.

| Setting | VaultPay value | Why |
|---|---|---|
| Cookie name | `__Host-vp-session` | Prefix forces `Secure`, `Path=/`, no `Domain` |
| `HttpOnly` | Always | XSS can't read it |
| `Secure` | Always | HTTPS only |
| `SameSite` | `Strict` (SPA BFFs), `Lax` if server-rendered pages need the session on arrival | Cross-site requests carry no cookie |
| Idle timeout | 30 minutes for admin tools, 8 hours for merchants, sliding | Risk-based |
| Absolute timeout | 12 hours | Forces fresh MFA daily |
| CSRF | `X-CSRF: 1` header required on `/api/*`, `Origin` check on writes | A second protection in addition to `SameSite` |
| Token cache | Encrypted, per session, Redis over a Private Endpoint | The BFF is a credential store |
| Sign-out | Clears cookie, removes cache entry, calls Entra ID's `end_session_endpoint` | No orphaned tokens |

### Template 4: STRIDE for the merchant BFF

Read the last column too. "Low" doesn't mean "nothing", and one row is accepted, not solved:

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

This section sets up the flows with Microsoft Entra ID and Azure services.

### 1. MSAL Angular, for a browser-only client

The read-only ops dashboard stays a browser-only client, so here is its configuration with memory storage. Package versions and setup details change, so check the current MSAL Angular docs before you copy it.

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

With memory storage, add renewal when the app starts. Try `ssoSilent` with a `loginHint` that you kept in `sessionStorage` (a username is not a credential). If the iframe is blocked, fall back to a redirect with `prompt: 'none'`.

The interceptor attaches tokens only to URLs in `protectedResourceMap`. So a call to another company's URL never gets a VaultPay token.

> 🔗 **Frontend implementation:** The merchant portal uses the BFF, not MSAL. So its Angular side is plain `HttpClient` with the XSRF header and no tokens at all: see [HTTP, interceptors and security](#ng-http/h-the-production-code). The single-flight refresh idea is in [how it works in plain English](#ng-http/h-how-it-works-in-plain-english).

### 2. MSAL React, for a browser-only client

This is the same idea in React, for teams that need it. It shows the shape only, so check the current MSAL React docs.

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

> 🔗 **Frontend implementation:** see [Frontend security](#react-security/h-trade-offs-and-anti-patterns) and [its production code](#react-security/h-the-production-code).
> They show where tokens are kept in React, the trade-off table, and a BFF session flow in Next.js route handlers.

### 3. The ASP.NET Core BFF: cookie, OIDC and a YARP token handler

VaultPay uses this for the merchant portal and admin tools. The same app serves the SPA's static files, so everything is same-origin (same website address). `appsettings.json`:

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

With the `SignedAssertionFromManagedIdentity` credential, the BFF has **no client secret**. It gets a token from its managed identity and gives it to Entra ID as a client assertion, through a federated identity credential on the app registration. [Chapter 4](#sec-managed-identity) sets up that trust.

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

What each block gives you:

1. The BFF is a **confidential client** with no secret, and the tokens are in an **encrypted** shared cache.
2. The browser holds a `__Host-` cookie that JavaScript cannot read.
3. Each route gets an access token for **its own scopes only**, and the browser's cookie never goes past the BFF.
4. A custom header and an `Origin` check block CSRF, in addition to `SameSite=Strict`.
5. `/bff/user` answers "who am I?" after F5. This solves Thursday's demo problem with no token in the browser.

> **Boundary check:** notice that the `Cookie` header is removed **before** the early return. YARP passes request headers on by default. So a route added later without `Scopes` metadata would send the merchant's session cookie to a downstream API. Remove it on every route, then attach a token only where one is configured.

If you do not want to build this yourself, there are commercial and open-source BFF frameworks. Duende's BFF library is a well-known one. Check its licence and support model, as for any security dependency.

> 🔗 **Deep dive:** SwiftBite's mobile BFF uses YARP to combine data, not to handle tokens: see [the Mobile BFF in code](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation). [Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends) compares what a gateway, a BFF and a mesh should each do.

### 4. On-Behalf-Of in Microsoft.Identity.Web

This is the invoices API calling the ledger as the user. Configuration:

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

The ledger may need consent or a stronger sign-in (a Conditional Access claims challenge). Then the OBO call throws an error. The API must return a `401` with a `WWW-Authenticate` header that carries the challenge, so that the BFF can send the user back to Entra ID.

`Microsoft.Identity.Web` has helpers to build that response. Check the current docs for their names in 4.x.

On the ledger side, the ledger API's validation now checks two new things. It could not check them before. `aud` is the ledger, and `azp` is one of the apps allowed to call it for a user.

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

`Azure.Identity` saves the token and refreshes it before it expires. So call `GetTokenAsync` for each operation instead of keeping the string. Then give the managed identity the app role on the invoices API, through Microsoft Graph:

```bash
MI_SP_ID=$(az identity show -g rg-vaultpay-jobs -n id-export-job --query principalId -o tsv)
API_SP_ID=$(az ad sp list --filter "appId eq '6f3c1a2e-0000-4bde-9a51-invoicesapiid'" --query "[0].id" -o tsv)
ROLE_ID=$(az ad sp show --id "$API_SP_ID" --query "appRoles[?value=='Invoices.Export.All'].id | [0]" -o tsv)

az rest --method POST \
  --url "https://graph.microsoft.com/v1.0/servicePrincipals/$MI_SP_ID/appRoleAssignments" \
  --headers "Content-Type=application/json" \
  --body "{\"principalId\":\"$MI_SP_ID\",\"resourceId\":\"$API_SP_ID\",\"appRoleId\":\"$ROLE_ID\"}"
```

> **Watch out!** App role assignments are written into tokens when the tokens are created. The platform caches managed identity tokens for a long time, often around 24 hours. If you remove a role, the workload may keep it until its cached token expires. Plan for this when you remove roles during an incident. Check the current docs for managed identity token caching.

### 6. Client credentials with a federated credential trusting a managed identity

Some calls cannot use a managed identity directly. In [Chapter 3](#sec-entra-authz), VaultPay's customer accounts move to an **Entra External ID** tenant. A worker in the workforce subscription then needs to call Microsoft Graph in that *other* tenant.

A managed identity belongs to one tenant. The answer is a multi-tenant app registration with a **federated identity credential that trusts the managed identity**. The worker gets a managed identity token and presents it as a client assertion.

No secret exists anywhere. Using a managed identity as a federated credential is generally available, for single-tenant and cross-tenant use.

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

Then add a Conditional Access policy that blocks the device code flow for everyone except the support group that uses `vpctl`, with the authentication flows condition. The property names for that condition are newer than most. Check the current docs, and build it in report-only mode first.

### Security checklist

"The second line," Rekha says. "How do you know that it stays switched off?"

"A script checks it for me," Vivek says. "I'd forget it after a month."

- [ ] No app uses ROPC. `isFallbackPublicClient` is off for every app that isn't native or device-code.
- [ ] Implicit grant unticked on every app registration. A scheduled script reports if it comes back.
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

These short stories show how sign-in choices go wrong in real use. Read the lesson after each one.

> **War story:** *The MFA exclusion that never ended.* An organisation turned on MFA and found that its field-sales app broke, because it used ROPC. The fix was "remove the app's client ID from the policy until the next release". Two years later, the exclusion was still there, and a password-spraying attack found it. It was the one endpoint in the tenant where a password alone still gave a token. **Lesson:** an MFA exclusion for an app lets every attacker skip MFA. Fix the flow. If you must have an exception, give it an owner and an expiry date in the risk register. VaultPay rebuilt its mobile sign-in in two sprints instead.

> **War story:** *Fourteen refreshes and a wave of sign-outs.* A shop turned on refresh-token rotation with reuse detection, which is good practice. Within an hour, its SPA had signed out hundreds of shoppers. Every API call that got a 401 started its own refresh. The first one rotated the token, and the other thirteen looked exactly like stolen tokens used again. **Lesson:** rotation needs single-flight refresh in the client. Move tokens to a BFF and let one cache on the server do the refreshing. The Angular track tells this story in full in [HTTP, interceptors and security](#ng-http/h-how-it-works-in-plain-english).

> **War story:** *VaultPay's token that could write to the ledger.* Back to Wednesday. The tester did not need XSS to do damage. The SPA's own token, readable in `localStorage`, carried `Ledger.ReadWrite` because the invoices API passed it on. With it, the tester could post ledger changes directly, past every rule in the invoices API. **Lesson:** a token's power should match the screen that asked for it. With OBO, each API asks for exactly what *it* needs, so the browser never holds a key to a system that it does not call. Anjali's team released OBO in four days. The ledger now rejects any token whose `azp` is not on its allow list.

## Interview corner

Practise saying which flow you would choose and why. Then compare with the model answer.

**Q1. Why do we need PKCE if we already have `state`?**
`state` protects the *client* from CSRF: it ties the authorisation response to the browser session that started it. PKCE protects the *code*: it ties the code to the client instance that asked for it, so nobody can redeem a caught code without the verifier. They stop different attacks. RFC 9700 recommends PKCE for every client, also confidential ones, because it also stops code injection. More is in [Interview bank tier 1](#sec-interview-tier1).

**Q2. Our SPA keeps access tokens in memory and users lose their session on refresh. What do you recommend?**
Choose a BFF. The server runs the code flow as a confidential client, keeps tokens in an encrypted cache, and gives the browser an `HttpOnly`, `Secure`, `SameSite` cookie. The cookie survives reloads and XSS cannot read it. Add a CSRF check with a custom header. If a BFF is really impossible, keep MSAL's cache in memory and renew silently on load. Try `ssoSilent` in a hidden iframe, and fall back to a full-page `prompt=none` redirect, because Safari and Firefox block third-party cookies and break the iframe. Do not fall back to `localStorage`. RFC 10017 ranks BFF first. More is in [Interview bank tier 2](#sec-interview-tier2).

**Q3. When do you use On-Behalf-Of instead of client credentials?**
Use OBO when a web API calls another API *as the user*. Then the downstream API can enforce the user's permissions and log who acted. Entra creates a new token for the downstream audience with a narrower scope. Use client credentials when there is no user, or when the action really belongs to the service, such as a nightly job. Never pass on the incoming token instead of either one.

**Q4. Why is ROPC forbidden, and what do you tell a team that says it needs it for a native login screen?**
RFC 9700 says MUST NOT. The client sees the password. It cannot do MFA, passkeys, federation or Conditional Access prompts. And it gives attackers an endpoint for password spraying. A native app should use Authorization Code + PKCE through the system browser or a broker, with a claimed HTTPS redirect. The "native feel" argument is weaker than before: people now know system sign-in screens and passkeys, and they are fast.

**Q5. What are the risks of the device code flow, and how do you contain them?**
The user signs in on one device and the tokens go to another. So an attacker can start a flow and phish the victim into typing the code. To contain it: allow it only for clients with no browser. Block it everywhere else with the authentication flows condition in Conditional Access. Limit the scopes that those clients ask for. Where possible, limit it to managed devices or named locations.

## Check your understanding

1. An attacker gets an authorisation code 10 seconds after the redirect. With PKCE on, what stops them from redeeming it?

<details><summary>Answer</summary>

They do not have the code verifier. The token endpoint hashes the verifier that is sent and compares it with the challenge from the authorise request. Without the original verifier, the redemption fails with `invalid_grant`.

</details>

2. What happens if the merchant SPA sends its ID token to the invoices API as a bearer token?

<details><summary>Answer</summary>

A correctly set up API rejects it, because the ID token's audience is the client, not the API. If the API accepts it anyway, any app that the user ever signed in to holds a token that the API would trust.

</details>

3. The BFF grows from one instance to three, and merchants start to be signed out at random. What is the most likely cause?

<details><summary>Answer</summary>

The instances do not share ASP.NET Core Data Protection keys, so one instance cannot read a cookie encrypted by another. Store the keys in one central place, protected by Key Vault.

</details>

4. A report worker needs to act for a user two hours after the request arrived. OBO or client credentials?

<details><summary>Answer</summary>

Client credentials. OBO needs a live incoming user token, and it has expired by then. Send the user's `oid` and `tid` as data, use the worker's own narrow app permission, and check the user's rights in code.

</details>

5. Which is the stronger protection against a stolen refresh token: rotation or sender-constraining?

<details><summary>Answer</summary>

Sender-constraining. Rotation detects theft only after both the thief and the real client have used the chain. A sender-constrained token (DPoP or mTLS) does not work from the thief's machine at all.

</details>

6. A team wants device code for a CLI that only ever runs on developers' laptops. What do you recommend?

<details><summary>Answer</summary>

Authorization Code with PKCE and a loopback redirect, because a browser is available. Device code is for devices without one, and Conditional Access should keep blocking it everywhere else.

</details>

## Key takeaways

- **Authorization Code with PKCE is the default** for every sign-in by a person: SPAs, mobile, desktop and server-rendered apps.
- **Implicit SHOULD NOT and ROPC MUST NOT be used** (RFC 9700). Remove them from every app registration, and do not keep MFA exclusions for them.
- **For browsers, the BFF is the first choice** (RFC 10017). Keep tokens on the server. Put an `HttpOnly`, `Secure`, `SameSite`, `__Host-` cookie in the browser. Check the CSRF header.
- **To fix "signed out on F5", move tokens to a BFF.** Do not move them back to `localStorage`. Browser-only renewal works, but has trade-offs with iframes and redirects.
- **Rotate refresh tokens and refresh single-flight**, or rotation signs your users out.
- **Never pass on a user's token.** Use OBO to get a narrower token for each downstream API, and check `aud` and `azp` at every step.
- **Machines do not need secrets on Azure.** Managed identity first, then federated credentials across tenants, clouds and CI.
- **Device code is for devices without browsers,** and policy should keep it that way.
- **Scopes are what an app may do for a user. Roles are what a user or app is.** Ask for the narrowest scope when it is needed, and control consent strictly.

Next, [Chapter 3](#sec-entra-authz) puts merchants and staff in separate, correct tenants, validates `tid` in multi-tenant apps, and builds detailed "can this user see this invoice?" authorisation. The flow table is also in [the cheat sheet](#sec-cheatsheet).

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
- Microsoft Learn, claims challenges and claims requests: https://learn.microsoft.com/entra/identity-platform/claims-challenge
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
