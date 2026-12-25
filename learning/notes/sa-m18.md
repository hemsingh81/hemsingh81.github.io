---
title: Module 18 answers · Identity Protocols (Q851–Q900)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 18 scenarios about making identity work at production scale. They cover OAuth 2.0 and OpenID Connect flows for each kind of client, token checks, signing key changes, caching, lifetimes and cancelling tokens, access rules with claims, policies, RBAC, ABAC and ReBAC, Microsoft Entra Conditional Access, token protection, consent and break-glass, SAML federation, External ID, B2B and SCIM, and managed identities and workload identity federation. Each answer gives the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

This page answers 50 interview cases about identity: how users and services sign in and what they may do. Small mistakes in tokens, trust or recovery can lock everyone out or let the wrong person in.

## Learning objectives

After reading this page, you'll be able to:

- Choose sign-in flows that keep codes and tokens safe
- Check tokens properly, and manage keys, lifetimes and revocation
- Design permission checks that scale with your rules
- Protect sign-in with Conditional Access without locking yourself out
- Connect partners, customers and workloads without long-lived secrets

## In short

This page has the full answers to Module 18 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to treat identity (sign-in and access) as a critical system. The topics are:

- OAuth 2.0 grant flows (ways to get a token), OpenID Connect (sign-in built on OAuth) and browser sessions.
- Token checks, signing keys, lifetimes and revocation (cancelling a token).
- Authorisation models (ways to decide who may do what).
- Microsoft Entra ID controls.
- Federation (trusting another system's sign-in) and external identities.
- Workload identities (identities for apps and jobs, not people).

**All 50 answers are here: Q851–Q900.** One newer question, Q1001, stands at the end. The next module continues in [Module 19 answers](#sa-m19). The titles are also listed in [Index Part 4](#sa-index-4/h-module-18-authentication-authorization-identity-protocols-q851-q900).

Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid).

[Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming).

[Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

[Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server).

[Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics).

[Module 16 answers](#sa-m16) (vector databases and hybrid search) and [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn, the IETF RFCs (internet standard documents) and the GitHub documentation. The pages we used are listed under Sources.

- Some scenarios assume something the documentation does not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- C#, JSON, HTTP or shell snippets marked "shape only" show the idea. They are not tested scripts.
- The security answers describe attacks only as far as you need to defend against them.
- Timings and volumes that are not in a scenario are illustrative.
- No prices are given.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening. The hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a check that stops it happening again). It gives the exact Azure settings, and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The bar-raiser's (strict senior interviewer's) next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, in order. Spend 30 seconds on trade-offs. Interviewers notice when you choose a bigger SKU (size or price level) before you name the real limit.

## OAuth 2.0 grant flows, OpenID Connect and browser sessions (Q851–Q859)

An **OAuth flow** is the set of steps an app follows to get a token. These cases show where those steps break or leak.

### Q851. PKCE verifier lost to Android process death

> **Scenario.** A UK retail bank's Android app moved to authorisation code with PKCE through the system browser. Since then, 6% of sign-ins fail with invalid_grant, mostly users who switch to a password manager mid-way on low-memory phones. What is the root cause, and how do you make sign-in survive the app being closed?

> **The idea:** **PKCE** links the sign-in request to the code exchange with a one-time secret. If the app loses it while closed, the exchange fails.

#### Architectural answer

**1. Root cause / core challenge**

The app opens a Custom Tab (a browser window inside the app). Before that, it creates a `code_verifier` (a random secret of 43 to 128 characters, RFC 7636). It sends only the S256 hash (SHA-256 fingerprint) of it, called `code_challenge`.

When the browser redirects back, the app must send the same verifier with the code. This method is called PKCE (proof key for code exchange).

The team kept the verifier, `state` and `nonce` (two other one-time values) only in memory. They used a singleton or ViewModel (objects that live inside the app process).

- The user goes to the browser and then the password manager. The bank app now waits in the background.
- On a low-memory phone, Android kills that process.
- The App Link (a web link that opens the app) then starts a **new process**.
- The new process has nothing saved. So the app either creates a new PKCE pair, or sends no verifier.
- RFC 7636 §4.6 says a mismatch MUST return `invalid_grant`. That is exactly the 6%.

A second cause can hide behind the first. A retry that sends the same code also fails. RFC 9700 says codes MUST stop working after first use.

**How to prove it:**

- **Exit reasons:** at start-up, log `ActivityManager.getHistoricalProcessExitReasons` (Android 11+). Failed sign-ins should happen at the same times as low-memory kills.
- **Process tag:** add the process start time to the sign-in logs. One process may start the sign-in and another may redeem (swap) the code. Then the verifier was lost.
- **Server side:** logs should show PKCE mismatches, not expired codes.
- **Reproduce it:** start sign-in and put the app in the background. Run `adb shell am kill` on the package. Then finish in the browser.

```mermaid
sequenceDiagram
  participant A as Bank app process 1
  participant B as Custom Tab
  participant P as Password manager
  participant N as Bank app process 2
  participant S as Authorisation server
  A->>B: authorise with code_challenge
  B->>P: user fetches password
  Note over A: low memory, process killed
  B->>N: App Link with code and state
  N->>S: code plus new or missing verifier
  S-->>N: invalid_grant
```

**2. Production architectural fix**

1. **Stop the harm now.** Before you redeem a code, look for the returned `state` in saved storage. If no waiting sign-in matches, never redeem the code. Restart the sign-in once, automatically. The browser still has its single sign-on session, so the second try is usually one tap.
2. **Save the waiting request.**
   - Write `state`, `code_verifier`, `nonce`, `redirect_uri` and a timestamp to disk **before** you open the browser.
   - Encrypt them with an Android Keystore key that cannot be exported. Store the record under `state`.
   - Keep it for 10 minutes. RFC 6749 recommends that as the longest code lifetime. Delete it on first use.
3. **Use a maintained library, then test it.**
   - AppAuth for Android creates the PKCE values. It receives redirects through `RedirectUriReceiverActivity`.
   - Its README says `AuthState` is the one object you must save (with `jsonSerializeString`). Your app has to store it.
   - If the identity provider (sign-in service) is Entra, MSAL Android does the same job.
   - Don't assume either one survives a killed process with your settings. Prove it with the `am kill` test.
4. **Make the redirect safer.**
   - Use a verified HTTPS App Link (`assetlinks.json`). Do not use a custom scheme, because any app can claim it.
   - Send it to one single-task handler activity (one screen that only has one copy). Then a double tap or relaunch cannot redeem twice.
   - Make that handler idempotent (safe to run twice) for each `state`.
5. **Make retries clean.** On `invalid_grant`:
   - Throw away the code and clear the saved record.
   - Start a new sign-in and say "Let's finish signing you in".
   - Never send a used code again.
6. **Add guardrails.**
   - A screen test in CI (the automatic build) kills the process in the middle of sign-in. It runs on a low-memory emulator (virtual phone).
   - A dashboard splits failures by reason.
   - Alert above 1% (an illustrative threshold).

```kotlin
// shape only - check the current docs
data class PendingAuth(val state: String, val verifier: String,
                       val nonce: String, val createdAt: Long)
fun beforeLaunch(p: PendingAuth) = store.putEncrypted("auth:${p.state}", p)
fun onRedirect(state: String, code: String) {
  val p = store.takeOnce("auth:$state")              // read and delete
  if (p == null || now() - p.createdAt > 600_000) return restartFlow()
  exchange(code, p.verifier, p.nonce)
}
```

**3. Key trade-offs**

- **Saving the verifier on disk** adds a little risk. It works only once, lives a short time and is useless without the code. So Keystore encryption and a time limit are enough.
- **An automatic restart** can hide a real problem if it repeats again and again. Allow one restart. Then show an error with a support code.
- **App Links** need the `assetlinks.json` file to be hosted and verified. Keep a backup web page.

#### Follow-up question and quick answer

> **Follow-up:** Why not remove PKCE for these phones and use only `state`?
>
> **Quick answer:** `state` stops CSRF (a fake request from another site). It does not stop another app that steals the code and redeems it. RFC 9700 says public clients (apps that cannot keep a secret) MUST use PKCE, so save the verifier.

> 🔗 **Go deeper:** [Mobile apps: the system browser, claimed links and the broker](#sec-oauth-flows/h-mobile-apps-the-system-browser-claimed-links-and-the-broker) · [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step)

### Q852. Stolen code injected past a client secret

> **Scenario.** A security tester takes an authorisation code from a home loan company's proxy logs, puts it into their own browser session. They enter a broker's account. The broker website is a confidential client with a client secret, so the team skipped PKCE. Why was the secret not enough, and what does RFC 9700 expect?

> **The idea:** A client secret proves which app is calling, not whose code it holds. PKCE ties a code to the session that asked for it.

#### Architectural answer

**1. Root cause / core challenge**

This is **authorisation code injection** (RFC 9700 §4.5). The attacker puts a stolen code into their own session. The attacker never needs the client secret, because the attacker never calls the token endpoint (the address that gives out tokens). The real portal does it for them:

- The attacker starts a normal sign-in in their own browser. The portal sets a `state` cookie for the attacker's session.
- At the callback (the return address), the attacker swaps in the stolen code.
- The portal checks `state`. It is valid, because it is the attacker's own.
- The portal then redeems the code with **its own secret**.
- The portal gets the broker's tokens and creates a session for the attacker.

The secret proves **which client** is redeeming. It does not prove that this code belongs to **this browser's sign-in**.

- RFC 9700 says even client authentication with a key pair does not stop the attack. The real client is the one signing in to the server.
- `state` does not help either. It protects the user from CSRF. It does not protect the client from a swapped code.

RFC 9700 expects something that ties the code to one sign-in attempt:

- Public clients MUST use PKCE. For confidential clients (server apps that can keep a secret), PKCE is RECOMMENDED. Confidential OpenID Connect clients MAY use `nonce` instead, with the extra care in §4.5.3.2.
- Authorisation servers (token services) MUST support PKCE. They MUST require `code_verifier` when a challenge was sent. They must reject a verifier when no challenge was sent. This stops a downgrade (someone switching the protection off).
- With PKCE, the stolen code is tied to the broker's `code_challenge`. The attacker's session has a different verifier. So the swap fails.

Also check that a code works only once, and how long it lives. This code still worked after it reached a log.

**How to prove it:**

- **Sign-in logs:** for the same code, compare `/authorize` and the callback. Find cases where the client IP or user agent (browser name) is different.
- **Proxy logs:** search them for `code=` in callback addresses.
- **Settings:** check if `UsePkce` was turned off. Or check if a home-made client never sent `code_challenge`.

**2. Production architectural fix**

1. **Limit the harm.**
   - Cancel the broker's sessions and refresh tokens (long-life tokens that get new ones).
   - Check other accounts seen in the same logs.
   - Delete the proxy logs that hold codes, or limit who can read them.
   - Treat it as a security incident.
2. **Turn PKCE on for the confidential client.**
   - In ASP.NET Core, `OpenIdConnectOptions.UsePkce` is `true` by default for code flow. So find out who turned it off and why.
   - Keep the secret. Client authentication and PKCE solve different problems.
   - Even better, replace the secret with a certificate or a federated credential (trust with no stored secret).
3. **Check `nonce` as well**, because this is an OIDC sign-in. Compare it with the session that started the sign-in.
4. **Make the authorisation server stronger**, as RFC 9700 and RFC 6749 require:
   - redirect addresses must match exactly;
   - a code stops working on first use. If a code is used again, cancel the tokens already given for it (a SHOULD in RFC 9700);
   - short code lifetimes (RFC 6749 recommends 10 minutes at most);
   - checks against PKCE downgrade.
5. **Keep codes out of logs.**
   - Prefer `response_mode=form_post`. Then the code travels in the body of a POST request, not in the address (RFC 9700 §4.3).
   - Set `Referrer-Policy: no-referrer` on the callback.
   - Hide `code`, `state`, `id_token` and `access_token` in proxy, WAF (web firewall) and APM (app monitoring) logs.
6. **Add guardrails.**
   - A test confirms that a code from session A fails in session B.
   - A settings rule fails the build if `UsePkce = false`.
   - A log search rule alerts when it sees `code=`.

```csharp
// shape only - check the current docs
builder.Services.Configure<OpenIdConnectOptions>(
    OpenIdConnectDefaults.AuthenticationScheme, o =>
{
    o.ResponseType = "code";
    o.UsePkce = true;                       // bind code to this browser
    o.ResponseMode = "form_post";           // keep code out of URLs and logs
    o.ProtocolValidator.RequireNonce = true;
});
```

**3. Key trade-offs**

| Control | Stops injection? | Cost |
|---|---|---|
| Client secret or certificate | No | Only proves who the client is |
| PKCE | Yes. The server checks it | One extra value. Almost free |
| `nonce` only | Yes, but only after the code is redeemed, and only if the client checks it | Tokens are given out before the check fails |
| `form_post` and hiding values in logs | Fewer leaks | Work on proxy and WAF rules |

Use `nonce` alone only when the authorisation server cannot do PKCE. In all other cases use both.

#### Follow-up question and quick answer

> **Follow-up:** DPoP ties a token to the client's key. Does that make PKCE unnecessary here?
>
> **Quick answer:** No. In this attack the portal itself redeems the code, so the DPoP key would be the portal's key and the tokens would be valid. PKCE ties the code to one sign-in, and DPoP ties the token to a key.

> 🔗 **Go deeper:** [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step) · [Q497. SignalR access tokens leaking into logs](#sa-m10/h-q497-signalr-access-tokens-leaking-into-logs)

### Q853. Implicit grant tokens leaking from a partner SPA

> **Scenario.** A travel marketplace's partner web app still uses the implicit grant. A review finds access tokens in browser history and an analytics supplier's logs. RFC 9700 says SHOULD NOT, and RFC 10017 ranks the other options. Do you use code with PKCE in the browser, a backend that hands out tokens, or a full BFF?

> **The idea:** A token in the address can leak through history and scripts. Keep tokens out of the address, and ideally out of the browser.

#### Architectural answer

**1. Root cause / core challenge**

The implicit grant (an old flow) returns the access token in the fragment (the part after `#`) of the redirect address. So the token goes wherever the address goes:

- **Browser history.** RFC 9700 §4.3 lists history as a way tokens leak.
- **Analytics scripts.** The script reads `location.href`, and that includes the fragment. Browsers remove fragments from the `Referer` header. So the supplier leak comes from the script, not the header.
- **Any script from another company** on the page.

The rules now say this clearly:

- **RFC 9700** (January 2025) says clients SHOULD NOT use the implicit grant. They SHOULD use response type `code`.
- **RFC 10017** (BCP 212, August 2026) is now published. It says apps in a browser MUST use the authorisation code grant. Servers MUST give out access tokens only from the token endpoint.
- RFC 10017 shows three patterns "in decreasing order of security" (safest first):
  1. **BFF** (backend for frontend): your own server keeps the tokens and makes the calls.
  2. **Token-mediating backend:** your server gets the tokens and passes access tokens to the browser.
  3. **Browser-based OAuth client:** the browser does everything.
- It strongly recommends the BFF for business and sensitive apps.

The main question is what an XSS attacker (someone who runs their script on your page) can do.

- RFC 10017 §8 says no browser storage fully stops token theft once attacker code runs.
- A browser-only app can also be made to start a new sign-in for the attacker.
- Only a BFF keeps tokens out of reach.

**How to prove it:**

- Search the analytics exports and browser history samples for `access_token=`.
- Decode a few tokens. Check `aud` (who it is for), `scp` (permissions) and `exp` (end time). Check if they hold personal data.
- Check in the app registration that the implicit grant may issue access tokens.

**2. Production architectural fix**

1. **Limit the harm.**
   - Ask the supplier to delete the affected logs.
   - Remove fragments and query strings in the analytics settings.
   - If the token claims (facts inside the token) hold personal data, handle it as a data incident.
   - Implicit flow gives no refresh tokens. Entra access tokens last 60–90 minutes by default, so old copies have already expired. The risk is the data in the claims and the short live time, not long-term access.
2. **Recommend a BFF.** A partner portal moves bookings and business data. That is RFC 10017's "business application" case.
   - A small ASP.NET Core or YARP backend runs on App Service or Container Apps. It becomes the confidential client.
   - It uses code flow with PKCE, a certificate, and a shared token cache through Microsoft.Identity.Web.
   - The SPA (single-page app) gets a `__Host-` cookie: `HttpOnly`, `Secure`, `SameSite=Strict` or `Lax`.
   - All API calls go through `/api/*` on the same site.
   - Add CSRF protection on calls that change data (a custom header plus a check of the origin, the calling site).
3. **Switch over safely.**
   - Release the BFF next to the old flow. Move partners in small groups.
   - Then **turn off implicit access tokens** in the app registration.
   - If the SPA keeps a `spa` redirect address during the move, remove it at the end.
4. **Other options.**
   - Choose a **token-mediating backend** only if something truly stops you from passing calls through your server. One example is partner APIs that the browser must call directly, at high volume. RFC 10017 says it leaves access tokens open to theft.
   - Choose a **browser-only client** (MSAL.js, code flow with PKCE) only for low-risk, read-only apps. Entra limits `spa` refresh tokens to 24 hours. Add DPoP (tokens tied to a key) where the server supports it.
5. **Add guardrails.**
   - A strict CSP (content security policy), `Referrer-Policy: no-referrer` and a list of allowed outside scripts.
   - A scheduled Microsoft Graph query. It alerts when any app registration allows implicit access tokens.

**3. Key trade-offs**

| Pattern | What an XSS attack can do | Cost |
|---|---|---|
| BFF | The attacker can act through the session while the tab is open. No tokens leave | A backend to run and scale. One extra network step |
| Token-mediating backend | Access tokens can be stolen. Refresh tokens stay on the server | A backend, and tokens still exposed |
| Browser-only client | Tokens are stolen, or a new sign-in is run | Cheapest. Weakest |

The BFF adds some delay and hosting cost. That is small next to a leak of partner data. Stay with browser-only only when the API has low value and the team cannot run a backend.

#### Follow-up question and quick answer

> **Follow-up:** The partners also want to call your API from their own servers. Does the BFF block that?
>
> **Quick answer:** No, the BFF serves only your SPA. Partner servers use client credentials (app sign-in with no user) with their own app registrations, or federated credentials, against the same API. Check the token's `azp` or `appid` claim, so each caller gets its own permissions.

> 🔗 **Go deeper:** [Why the implicit grant is dead](#sec-oauth-flows/h-why-the-implicit-grant-is-dead) · [The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) · [Q231. Token theft from local storage and the BFF fix](#sa-m05/h-q231-token-theft-from-local-storage-and-the-bff-fix)

### Q854. New confidential client per call throttles token requests

> **Scenario.** A delivery company's 2,000 AKS pods use client credentials tokens, and every outgoing call builds a new client and gets a new token. At the 08:00 peak, token requests are limited and dispatch APIs fail. What is the root cause, and how do you design getting and caching tokens across all services?

> **The idea:** A token cache lives inside the client object. Build a new object each time and you ask for a new token each time.

#### Architectural answer

**1. Root cause / core challenge**

MSAL is Microsoft's sign-in library. Its token cache lives **inside** the `ConfidentialClientApplication` object. If you build a new one for each call, every `AcquireTokenForClient` misses the cache. It then makes a network trip to Entra.

- The MSAL docs say clearly: keep one copy of the app object (a singleton). If you must create it again, set up your own cache storage.
- Azure Identity gives the same warning. A busy app that does not reuse credential objects may get HTTP 429 (too many requests) from Entra.

The maths (illustrative), first with no cache:

- 2,000 pods × 15 outbound calls per second = 30,000 token requests per second at peak.

With a cache:

- Each pod keeps one token for each API it calls (say 3).
- Each token lasts 60–90 minutes.
- That is about 6,000 requests an hour, under 2 per second.

The peak makes it worse. Pods may be added or restarted at 08:00. Then they all start with an empty cache at the same time. Entra gives tokens slightly random lifetimes to spread the load. Getting a new token on every call removes that benefit.

**How to prove it:**

- Log `AuthenticationResultMetadata.TokenSource` and `DurationInHttpInMs`. You will see almost no cache hits.
- Entra sign-in logs for the service principal (the app's identity) will show requests that grow with call volume, not with pod count.
- The 429 responses have a `Retry-After` header (how long to wait).

**2. Production architectural fix**

1. **Reduce the harm today.**
   - Quickly fix the code so the client is a DI (dependency injection) singleton.
   - Obey `Retry-After` on 429. MSAL itself retries only once on 5xx errors. You must handle 429 yourself.
   - Add full jitter (random wait times) and a circuit breaker (stop calling for a while). Then callers fail fast and do not all retry together.
   - Pause the 08:00 scale-out, or add pods a few at a time.
2. **Use one credential object per identity in each process.**
   - Use Microsoft.Identity.Web (`IAuthorizationHeaderProvider` or `IDownstreamApi`) with `AddInMemoryTokenCaches`. The docs say this is fine for production for app-only tokens.
   - If you use plain MSAL, use `WithCacheOptions(CacheOptions.EnableSharedCacheOptions)`.
   - Use an authority (sign-in address) for your own tenant, never `common`.
3. **A cache in each pod is usually enough.**
   - Client credential tokens are small and few: one per client ID, tenant and resource.
   - A shared second-level (L2) cache, Azure Managed Redis, helps when KEDA (autoscaler) adds and removes pods often.
   - But it adds another system to depend on. It also puts bearer tokens (anyone holding one can use it) in a shared store.
   - Add it only if new pods still get throttled after step 2. Encrypt the entries.
4. **Renew early, at random times.**
   - Azure SDK clients and the MSAL cache renew a token early, at its `RefreshOn` time.
   - For your own code, renew at a random point in the last 10–20% of the lifetime (illustrative).
   - Get the token before the pod says it is ready. Then no request waits for Entra.
5. **Move to AKS Workload ID** (pods sign in with no secret).
   - Replace client secrets with federated credentials.
   - Label pods `azure.workload.identity/use: "true"`. Add the client ID as a note on the service account.
   - The webhook (automatic step in AKS) sets `AZURE_FEDERATED_TOKEN_FILE`.
   - Kubernetes updates that file while the pod runs. So read it again on each token exchange. The libraries do this for you.
   - You still need token caching, because each exchange is still a call to Entra.
6. **Add guardrails.**
   - A code check or review rule bans `ConfidentialClientApplicationBuilder.Create` outside the app's set-up code.
   - A dashboard shows the cache hit rate for each service. Alert below 95% (illustrative).
   - Load test with 2× the dispatch peak, with new, empty pods.

```csharp
// shape only - check the current docs
builder.Services.AddSingleton<IConfidentialClientApplication>(_ =>
    ConfidentialClientApplicationBuilder.Create(cfg.ClientId)
        .WithClientAssertion(ReadFederatedToken)   // Workload ID file
        .WithTenantId(cfg.TenantId)
        .WithCacheOptions(CacheOptions.EnableSharedCacheOptions)
        .Build());
// per call: cache first, Entra only on miss or near expiry
var r = await cca.AcquireTokenForClient(new[] { "api://dispatch/.default" })
                 .ExecuteAsync(ct);
```

**3. Key trade-offs**

- **Memory cache in each pod:** the simplest, with nothing new to depend on. The cost is one fetch per pod, per API, per token lifetime. That is fine for 2,000 pods.
- **Shared cache:** fewer calls when pods start. But you add Redis delay, one point that can fail for everyone, and shared bearer tokens. If you need it, use L1/L2 (memory first, then Redis).
- **Long `Retry-After` waits:** these protect Entra but stop dispatch. Renew early too, so you already have a valid token.
- **Workload ID:** removes the secrets. The limit is 20 federated credentials per managed identity. AKS identity bindings help when you have many clusters.

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask Microsoft to raise the request limit?
>
> **Quick answer:** Entra limits protect a shared service, and the docs treat "calls too often" as a caching bug, not a limit problem. With a cache you need a few thousand tokens an hour, not tens of thousands a second. Fix the code, then load test it.

> 🔗 **Go deeper:** [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user) · [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)

### Q855. On-behalf-of interaction required surfacing as a 500

> **Scenario.** A health insurer's claims web app calls a middle API, which uses on-behalf-of (acting for the user) to call a payments API. A new Conditional Access rule requires MFA only for payments. The call fails with interaction_required, and users see a plain 500 error. Explain the error and how the claims challenge reaches the browser.

> **The idea:** A middle API can't show the user a prompt. It must pass the request for stronger sign-in back to the app that can.

#### Architectural answer

**1. Root cause / core challenge**

The user signed in to the SPA without MFA (a second proof step). So token A carries no MFA claim. Token A's audience (who it is for) is the middle API.

The middle API swaps token A for a payments token through on-behalf-of (OBO). At that moment Entra checks the new policy for the **payments** resource.

- The middle API cannot show the user any prompt.
- Entra returns `interaction_required` (for example `AADSTS50079`). It adds a `claims` value that says what is missing. Learn's example carries a `polids` claim.
- MSAL.NET throws `MsalUiRequiredException`. Its `Claims` property holds that JSON.
- The API's catch-all error handler turns it into a 500. So the SPA never learns that a step-up (one more proof step) would fix it.

Microsoft states clearly what should happen:

- The middle API should reply **401** with a `WWW-Authenticate` header. The header carries the error and the claims challenge (the list of what is missing).
- The client removes its cached token.
- It gets a new one with the `claims` parameter.
- It does not retry with the old token.

The claims challenge has this format:

- `Bearer` scheme;
- `error="insufficient_claims"`;
- `claims` as base64 text of the claims JSON;
- an `authorization_uri`.

**How to prove it:**

- The API logs show `MsalUiRequiredException` with a non-empty `Claims` on the OBO call.
- The Entra sign-in logs show the payments resource failing with a Conditional Access stop, for the same correlation ID (request tracking ID).

```mermaid
sequenceDiagram
  participant S as Claims SPA
  participant M as Middle tier API
  participant E as Microsoft Entra ID
  participant P as Payments API
  S->>M: call with token A, no MFA
  M->>E: OBO for payments scope
  E-->>M: interaction_required plus claims
  M-->>S: 401 with insufficient_claims challenge
  S->>E: acquireTokenPopup for API A with claims
  E-->>S: new token A after MFA
  S->>M: retry with new token A
  M->>E: OBO again
  E-->>M: payments token
  M->>P: call payments
```

**2. Production architectural fix**

1. **Turn the exception into a clear reply. Do not hide it.**
   - Catch `MsalUiRequiredException` around the OBO call and return 401 with the challenge.
   - Microsoft.Identity.Web has `ReplyForbiddenWithWwwAuthenticateHeader`. But its API docs say it sends a **403**, while the claims challenge document requires 401.
   - Pick one rule, write it down and test it from the SPA.
2. **Let the SPA read the header from another origin.** The SPA and API may be on different origins (site addresses). Then add `Access-Control-Expose-Headers: WWW-Authenticate`. If you don't, the SPA's JavaScript cannot read the header and sees only a plain 401.
3. **Handle it in the SPA.**
   - Read the header and decode the base64 claims.
   - Call `acquireTokenPopup` or `acquireTokenRedirect` for **the middle API's scope** (permission), with `claims` set.
   - Retry once.
   - A popup must start from a user click. So show a "Verify to continue" button. Use a redirect when the page can be restored.
4. **Say what the client can handle.**
   - Set `clientCapabilities: ["CP1"]` in MSAL.js.
   - Ask for `xms_cc` as an optional claim on the API.
   - Then the API sends challenges only to clients that understand them. CAE (continuous access evaluation, live token cancelling) challenges work the same way.
5. **Ask for more proof only where needed.** Think about a Conditional Access **authentication context** (a label on one action). Put it on the payment action, not on the whole payments resource. The API then checks the `acrs` claim and challenges only for "pay".
6. **Add guardrails.**
   - A test checks that the middle API never turns `MsalUiRequiredException` into a 5xx error.
   - A test user without MFA runs the payment steps every hour.
   - Run new CA policies in report-only mode first.

```csharp
// shape only - check the current docs
catch (MsalUiRequiredException ex) when (!string.IsNullOrEmpty(ex.Claims))
{
    var b64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(ex.Claims));
    Response.Headers.WWWAuthenticate =
        $"Bearer realm=\"\", authorization_uri=\"{authorizeUri}\", " +
        $"error=\"insufficient_claims\", claims=\"{b64}\"";
    return Unauthorized();
}
```

**3. Key trade-offs**

- **Popup:** keeps the SPA's state, but the browser blocks it without a user click. **Redirect:** always works, but the app must save and restore its state.
- **MFA at sign-in for everyone:** no challenge code to build, but it annoys users who never pay.
- **Authentication context:** the most exact choice. But it needs claim checks in the API and policy work in Entra.
- **401 or the library's 403:** 401 matches Microsoft's claims challenge rules and RFC 6750. Use one, so the SPA has one code path.

#### Follow-up question and quick answer

> **Follow-up:** Why not let the middle API send the payments token back to the SPA, so it can call payments directly?
>
> **Quick answer:** Microsoft's OBO guidance warns against passing middle API tokens to clients. It breaks token binding (tying a token to one caller) and Conditional Access step-up, and the token is not meant for the SPA. The SPA should only get tokens for its own API, and answer challenges with its own MSAL calls.

> 🔗 **Go deeper:** [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) · [Q372. Token passthrough lets a foreign token read salaries](#sa-m08/h-q372-token-passthrough-lets-a-foreign-token-read-salaries)

### Q856. Chained on-behalf-of across five hops

> **Scenario.** A telecom's order flow passes the user's token through five microservices, each doing its own on-behalf-of exchange for the next step. Token exchange now adds 400 ms at p95, and in an incident review nobody can say which step acted for the user. When do you stop chaining OBO, and what replaces it?

> **The idea:** Each extra token exchange adds delay and hides who did what. Keep the user's identity only where a step really needs it.

#### Architectural answer

**1. Root cause / core challenge**

On-behalf-of (OBO) lets a middle service call the next API **as the user**. Then that API can apply the user's own permissions and Conditional Access. But in a chain of five, you pay at every step.

- **Delay.**
  - At each step, the service swaps the token it received at the Entra token endpoint.
  - The OBO cache is keyed by the incoming token, and every step receives a *new* one. So a new session misses the cache at every level.
  - Five misses one after another, at about 80 ms each (illustrative), give you the 400 ms at p95 (95% of requests are faster).
- **Lost history.**
  - OBO passes the user's identity down the chain, but not the chain itself.
  - The token at step 5 names the user (`oid`) and only the *last* caller (`azp` in v2 tokens, `appid` in v1). Steps 1 to 3 are gone.
  - Entra does not add an RFC 8693 `act` chain (a list of who acted) to OBO tokens (check the current claims reference).
  - So the audit history depends on logs that nobody linked together.
- **Too many permissions.** Every step needs delegated permission (the right to act for the user) to the next one. So an attacker who controls one step can create user tokens for every step after it.

**How to prove it:** follow one order. Chart the time spent at the token endpoint and the MSAL cache misses at each step. Decode the token at step 5 and show that it names only step 4.

```mermaid
flowchart LR
  U["Browser with user token"] --> E["Order edge API<br/>validates user token"]
  E -->|"OBO only here"| G["Partner or Graph API"]
  E -->|"mint once"| T["Transaction token service"]
  E -->|"app token plus Txn-Token"| P["Pricing"]
  P -->|"app token plus same Txn-Token"| I["Inventory"]
  I -->|"app token plus same Txn-Token"| B["Billing"]
```

**2. Production architectural fix**

1. **Stop the harm now.**
   - Make sure every step uses Microsoft.Identity.Web or MSAL with a shared token cache, not a new client for each call.
   - Pass the W3C `traceparent` header (tracking ID) along. Log `oid`, `azp` and the order ID at every step.
2. **Sort each step.** Ask one question: does the next service check *what this user* may do, or apply its own Conditional Access?
   - Yes (Microsoft Graph, SharePoint, a partner API owned by another organisation): keep OBO.
   - No (internal pricing, inventory, billing): remove it.
3. **Use OBO once, at the front.** The first API (or the gateway) checks the user's token. It becomes the border of the trust domain (the group of services that trust each other).
4. **Inside the domain, send two proofs on every call.**
   - **Who is calling:** the service's own workload identity (managed identity, or workload identity federation on AKS). It sends an app-only token with app roles. Each receiver keeps a list of allowed callers.
   - **For whom, and for what:** a short-lived, signed note about the transaction. It is created once at the front and passed on unchanged.
   - This is the IETF **transaction tokens** pattern. A Transaction Token Service issues the JWT (signed token) through RFC 8693 token exchange.
   - The token lives "minutes or less". It is valid only inside the trust domain. It travels in a `Txn-Token` header, never in `Authorization`.
   - It is still an Internet-Draft (-11, July 2026), not an RFC. So you run a small token service yourself.
5. **To cross into another organisation with a real chain,** use RFC 8693 token exchange with nested `act` claims (one inside another). You need an authorisation server that supports it. The outer `act` is the current caller. The inner ones are earlier callers and are "informational only". So use them for audit, not for access decisions.
6. **Guardrails:**
   - receivers reject an expired token, a wrong `aud` or an unknown `req_wl`;
   - a build check fails any internal service that asks for a delegated scope;
   - audit logs are keyed on `txn`.

Draft -11 lists these claims to carry:

- `txn` and `sub`;
- `aud` (the trust domain);
- `scope`;
- `req_wl` (the service that asked for the token);
- `tctx` for transaction details that do not change, such as the order ID.

The header `typ` is `txntoken+jwt`. Check the draft before you fix your design on it.

**3. Key trade-offs**

| Option | What you gain | What it costs |
|---|---|---|
| Chained OBO | Every step sees the user. Conditional Access applies everywhere | One exchange at each step. The chain is lost. Permissions spread too far |
| OBO at the front, app tokens and a transaction token | One exchange. Clear history. Each service gets only the access it needs | You run and protect a token service. Internal services trust the front's decision |
| RFC 8693 with `act` | A standard chain of callers across domains | Needs an authorisation server that supports it. Only the current caller can be enforced |

Keep OBO wherever the next service must make its own decision about the user. That includes Conditional Access step-up through a claims challenge.

#### Follow-up question and quick answer

> **Follow-up:** Isn't the transaction token just a bearer token that any hacked internal service can send again?
>
> **Quick answer:** Yes, during its short life and inside its trust domain. That is why it lasts minutes and must arrive with the caller's own app token, so a receiver checks both. Add mesh mTLS (both sides prove identity with certificates), and a stolen token is useless from another service.

> 🔗 **Go deeper:** [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal) · [Q855. On-behalf-of interaction required surfacing as a 500](#sa-m18/h-q855-on-behalf-of-interaction-required-surfacing-as-a-500)

### Q857. Device code polling storm at a console launch

> **Scenario.** A game company's console app signs players in with the device code flow. At a big launch, 300,000 consoles ask for a token every second, ignore slow_down replies, and the identity service refuses real sign-ins for 40 minutes. What is wrong with the client, and how do you design for launch day?

> **The idea:** With the **device code flow**, the server tells the client how often to ask. A client must obey, or many clients become an attack.

#### Architectural answer

**1. Root cause / core challenge**

The console app uses the device code flow. The console shows a short code, the player types it on a phone or computer, and the console keeps asking (polling) if this is done. RFC 8628 gives rules for polling. The client breaks them in two ways.

- **It ignores `interval`.** The first reply says how long to wait between polls. If it is missing, "clients MUST use 5 as the default".
- **It ignores `slow_down`.** On that error, "the interval MUST be increased by 5 seconds for this and all subsequent requests".

The maths shows the damage:

- At 1 s, 300,000 consoles send **300,000 polls a second**.
- With a 5 s wait, it is 60,000 a second.
- After one `slow_down` (10 s), it falls to 30,000.

Almost every poll returns `authorization_pending` (not done yet). This is load with no value.

- Polls use the same token endpoint capacity as the step that matters: the player enters the code and the console redeems it.
- The service drops requests at random when it is overloaded. So real sign-ins fail.
- Failed consoles restart the flow. That adds new device code requests.

**How to prove it:**

- Plot token requests by grant type and by result. `authorization_pending` and `slow_down` will be most of them.
- Show how often each `device_code` polls. A middle value near 1 a second proves the client ignored the wait time.

**2. Production architectural fix**

1. **Reduce the harm now.**
   - Raise the client's minimum wait. Use a server-side setting that the client already reads, or a quick fix release.
   - At the edge (the front servers), limit the rate for each `device_code`, not for each IP address. Many consoles share one address through the mobile or internet provider (carrier-grade NAT).
   - Return `slow_down` at low cost, before the request reaches the user directory.
2. **Fix the client**, as the RFC requires (shape only):

```csharp
// shape only - check the current docs
var wait = TimeSpan.FromSeconds(auth.Interval ?? 5);
var deadline = DateTimeOffset.UtcNow.AddSeconds(auth.ExpiresIn);
while (DateTimeOffset.UtcNow < deadline)
{
    await Task.Delay(wait + TimeSpan.FromMilliseconds(Random.Shared.Next(0, 1500)), ct);
    var r = await PollTokenAsync(auth.DeviceCode, ct);
    switch (r.Error)
    {
        case null: return r.Tokens;
        case "authorization_pending": break;
        case "slow_down": wait += TimeSpan.FromSeconds(5); break; // permanent
        case "throttled": wait = Max(wait, r.RetryAfter); break;  // HTTP 429
        default: return null; // access_denied, expired_token: stop, ask user
    }
}
```

   - Ask for a device code only when the player chooses "Sign in", as Learn advises. Never ask at start-up.
   - Add jitter (small random delays), so consoles that started together do not poll at the same moment.
   - Never restart the flow automatically after `expired_token`.
3. **Make polling cheap on the server.**
   - Keep the waiting state in a cache, keyed by a hash of `device_code`. Then a poll costs one cache read until the user finishes.
   - Give polling and code redemption **separate capacity pools** (a bulkhead: one part cannot use up the other's capacity). When load rises, drop polls first, with `slow_down`, and protect the code entry page.
4. **Make the human step shorter.**
   - Show a QR code so the player does not type a web address. RFC 8628's `verification_uri_complete` lets the QR code carry the user code too. Still show the code on screen, so the player can check it.
   - Entra's device code endpoint does **not** return `verification_uri_complete`. With Entra or External ID, the QR code can carry only the plain address, and the player still types the code.
   - Offer a way to link accounts through a companion app or the console platform, with no typing at all.
5. **Launch day guardrails.**
   - Load test at the expected peak.
   - Allow offline or guest play while sign-in is waiting.
   - If there is not enough capacity, put sign-ins in a waiting room queue.
   - Alert on the share of `slow_down` replies and the middle value of the gap between polls.
   - Keep `expires_in` (code lifetime) sensible. Entra's default is 15 minutes. Long-lived codes hold state and give attackers more time to trick people.

**3. Key trade-offs**

- **Longer waits** cut load by the same ratio. But the player may wait up to one more interval after finishing. 5 to 10 s is fine for a console.
- **Limits per `device_code`** need stored state at the edge. Limits per IP are cheaper, but they punish whole homes behind one address.
- **A separate pool for polls** is more work to run. But it keeps the important sign-ins working.
- **A companion app** removes typing. But then you must build and run account linking.
- **Device code is a target for phishing** (tricking people into giving access). RFC 8628 warns about remote phishing. Microsoft recommends blocking device code flow in staff tenants. Keep this client in its own app registration, with its own policies.

#### Follow-up question and quick answer

> **Follow-up:** Players update slowly, and half the consoles keep the 1 s loop for a week. What do you do on the server?
>
> **Quick answer:** Treat old versions as harmful clients. Find them by client version and send them `slow_down` from the edge cache, and if they ignore it, reply with HTTP 429 and `Retry-After`. These requests must never reach the identity store, and the read of waiting state must be cheap and safe to repeat.

> 🔗 **Go deeper:** [Device code: sign in on another device](#sec-oauth-flows/h-device-code-sign-in-on-another-device) · [Q240. Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)

### Q858. Form post correlation failures on Safari

> **Scenario.** A university moves its OpenID Connect sign-in to the form_post response mode on a new domain. Then 15% of sign-ins fail with "correlation failed", almost all on Safari and the browser inside the student mobile app. Which cookie behaviour explains it? How do you fix it without weakening CSRF protection?

> **The idea:** Browsers restrict cookies sent with requests from another site. A posted sign-in reply can arrive without the cookie that checks it.

#### Architectural answer

**1. Root cause / core challenge**

`form_post` changes how the reply travels.

- In query mode, the identity provider redirects the browser with a GET.
- In `form_post` mode, it returns a page that automatically sends a **POST** to `/signin-oidc`.
- On the new domain, the identity provider is on a different site from the portal. So this is a **cross-site, top-level POST** (a full-page form sent from another site).
- On the old domain, both were probably under the university's own main domain. So the request was same-site, and cookie rules never mattered.

Browsers send the app's cookies with a cross-site POST only when the cookie is `SameSite=None; Secure`.

- `Lax` and `Strict` cookies are not sent.
- For cookies with no setting, each browser chooses its own default. It differs by browser and version.

Two cookies do the CSRF check:

- the correlation cookie (`.AspNetCore.Correlation.*`), which matches `state`;
- the nonce cookie.

ASP.NET Core sets both to `SameSite=None` by default. So a correctly set-up app works. A failure means something changed what the browser receives or keeps. Look for:

- a global "security hardening" with `CookiePolicyOptions.MinimumSameSitePolicy = SameSiteMode.Lax`, which raises them to Lax;
- TLS (HTTPS) ending at a proxy without forwarded headers, so cookies and the redirect address are built for the wrong scheme or host;
- cookies set on the old host, or on `www` while the callback arrives at the bare domain (without `www`).

**Why Safari and the app?** WebKit is Safari's browser engine. WebKit browsers and in-app web views (browsers built into an app) treat cookies more strictly, and differently.

- They block tracking.
- Each web view may have its own cookie store.
- In the past, Safari 12 treated `None` as Strict.

Some cases that Chromium (Chrome's engine) accepts fail there first.

The browser built into the app is also an embedded user agent. RFC 8252 says native apps "MUST NOT use embedded user-agents to perform authorization requests". If a sign-in starts in one cookie store and returns in another, the correlation check always fails.

**How to prove it:**

- From a failing Safari session, record the `Set-Cookie` settings on the sign-in request. Record the `Cookie` header on the POST to `/signin-oidc`.
- In `OnRemoteFailure`, log the browser type and which cookie *names* arrived. Never log the values.

**2. Production architectural fix**

1. **Set the right cookie settings again.**
   - Correlation and nonce cookies must be `None`, `Secure` and `HttpOnly`.
   - Remove the global Lax minimum, or leave out those two cookies from it.
   - Add forwarded headers.
   - Make sure the sign-in request and the callback use one host.
2. **For the web portal, prefer query mode with code and PKCE.** The callback becomes a top-level GET, and Lax cookies are sent with it. The code then appears in the address. But it works once, lives a short time and is tied to PKCE. Set a strict `Referrer-Policy`, and do not log query strings.
3. **For the mobile app, use the system browser.** That means `ASWebAuthenticationSession` on iOS or Custom Tabs on Android. Use code and PKCE and a claimed HTTPS redirect (an address only your app can open). Then the whole sign-in happens in one cookie store.
4. **Keep CSRF protection.**
   - Never skip the correlation check.
   - Keep `state`, `nonce` and PKCE.
   - Only the short-lived sign-in cookies get `None`. The session cookie stays Lax.
5. **Guardrails.**
   - For every release, run automatic test sign-ins on WebKit (Playwright WebKit) and on real iOS devices.
   - Alert on the correlation failure rate, for each browser type.

```csharp
// shape only - check the current docs
builder.Services.Configure<CookiePolicyOptions>(o =>
    o.MinimumSameSitePolicy = SameSiteMode.Unspecified);
builder.Services.AddAuthentication(/* cookie + OIDC */)
  .AddOpenIdConnect(o =>
  {
      o.ResponseType = "code";
      o.UsePkce = true;
      o.ResponseMode = "query"; // or keep form_post with None cookies
      o.CorrelationCookie.SameSite = SameSiteMode.None;
      o.CorrelationCookie.SecurePolicy = CookieSecurePolicy.Always;
      o.NonceCookie.SameSite = SameSiteMode.None;
      o.NonceCookie.SecurePolicy = CookieSecurePolicy.Always;
  });
app.UseForwardedHeaders(); // before authentication
```

**3. Key trade-offs**

- **Keep `form_post` and use None cookies.** The code stays out of addresses and logs. But you depend on every browser accepting `None` on a cross-site POST.
- **Query mode.** It works well in all browsers. But the code stays in history and server logs until it is redeemed. PKCE and single use make it useless to a thief.
- **System browser for the app.** It follows the standards and shares single sign-on with Safari. But the app cannot control how the sign-in page looks.
- **Checking the browser name for old WebKit.** ASP.NET Core documents this as a last option, but browser name strings are unreliable. Use it only if the logs show old devices.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the session cookie to `SameSite=None` too, and finish with it?
>
> **Quick answer:** Then it would go with every cross-site request and open CSRF again on calls that change data. Only the short-lived correlation and nonce cookies need `None`. They are useless to an attacker without the matching `state` and `nonce`, and they are deleted after the callback.

> 🔗 **Go deeper:** [OpenID Connect: who signed in](#sec-oauth-flows/h-openid-connect-who-signed-in) · [Mobile apps: the system browser, claimed links and the broker](#sec-oauth-flows/h-mobile-apps-the-system-browser-claimed-links-and-the-broker) · [Template 3: cookie and session policy for BFFs](#sec-oauth-flows/h-template-3-cookie-and-session-policy-for-bffs)

### Q859. Refresh token rotation race across tabs

> **Scenario.** An online grocer's BFF keeps refresh tokens on the server, with refresh token rotation (a new one each use) at its customer sign-in provider. About 3% of sessions are logged out at random, mostly customers with many tabs open. What race is the BFF losing, and how do you refresh one at a time without slowing every request?

> **The idea:** With token rotation, each refresh token works once. Two requests refreshing together look like theft and end the session.

#### Architectural answer

**1. Root cause / core challenge**

With rotation, every refresh returns a new refresh token and cancels the old one. RFC 9700 describes the protection. An old, cancelled token may be sent again.

The server cannot tell if the sender is the thief or the real client. So "it will revoke the active refresh token". The whole token family (all tokens from that sign-in) stops working.

Several tabs mean several requests at the same time for one session. When the access token expires, each request sees "expired" and refreshes:

- Request A sends RT1 (refresh token 1) and receives RT2.
- Request B, a few milliseconds later, also sends RT1. The provider sees reuse and cancels the family, including RT2.
- The next refresh fails with `invalid_grant`, and the customer is logged out.

More BFF pods make it worse, because tabs reach different pods. A lost write does the same. Two refreshes may run. If the slower one saves an older token over the newer one, the next refresh sends a cancelled token.

This is a race: the result depends on which request gets there first.

```mermaid
sequenceDiagram
  participant T1 as Tab 1 via pod A
  participant T2 as Tab 2 via pod B
  participant P as CIAM provider
  T1->>P: refresh with RT1
  P-->>T1: AT2 and RT2, RT1 invalid
  T2->>P: refresh with RT1
  P-->>T2: reuse detected, family revoked
  T1->>P: later refresh with RT2
  P-->>T1: invalid grant, user logged out
```

**How to prove it:**

- In the provider's logs, find events for reuse detection or cancelled token families.
- Match them to BFF logs by session ID. You will see two refresh calls with the same token hash, a few milliseconds apart.

**2. Production architectural fix**

1. **Refresh before expiry, away from the normal request path.** Most requests read the access token from the store and continue. When less than about 2 minutes remain (illustrative), the first request to notice starts the refresh. The others keep using the token that is still valid.
2. **One refresh at a time per session, inside a pod.** Callers for the same session wait for the same running task. Keep a `ConcurrentDictionary` of `Lazy<Task<Tokens>>`, so the refresh code runs once.
3. **A shared lock across pods.**
   - Take a short Redis lock (`SET NX PX`) on the session ID.
   - **Read the store again after you get the lock.** Another pod may have already refreshed.
   - Save the new pair with a version check (compare-and-swap: write only if nothing changed). Then an older token can never replace a newer one.
   - Waiting requests read the saved result. They do not refresh again.
4. **Use the provider's grace setting if it has one.** Some CIAM (customer sign-in) products accept the previous refresh token for a short time after rotation. That handles network retries. It does not replace doing refreshes one at a time. Check if your provider has it, and keep the time to seconds.
5. **Save before you use.** The pod may crash after rotation but before saving. Then the new token is lost. Save first, then return.
6. **Guardrails.**
   - Alert on reuse detection events per thousand sessions.
   - Run a failure test that sends 10 requests at the same time to a session that is about to expire.

```csharp
// shape only - check the current docs
async Task<Tokens> GetTokensAsync(string sid, CancellationToken ct)
{
    var t = await store.GetAsync(sid, ct);
    if (t.AccessExpiresAt > clock.UtcNow.AddMinutes(2)) return t;   // fast path
    var lazy = inFlight.GetOrAdd(sid, _ => new(() => RefreshOnceAsync(sid)));
    try { return await lazy.Value; }
    finally { inFlight.TryRemove(sid, out _); }
}

async Task<Tokens> RefreshOnceAsync(string sid)
{
    await using var l = await locks.AcquireAsync($"rt:{sid}", TimeSpan.FromSeconds(10));
    var t = await store.GetAsync(sid, default);                     // re-read
    if (t.AccessExpiresAt > clock.UtcNow.AddMinutes(2)) return t;
    var fresh = await idp.RefreshAsync(t.RefreshToken);
    await store.SaveAsync(sid, fresh, expectedVersion: t.Version);  // CAS
    return fresh;
}
```

You may use Microsoft Entra, not another provider. Note that Entra issues a new refresh token on every use but "doesn't revoke old refresh tokens". It has no reuse detection. So in Entra this race shows up as old tokens, not as logouts.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Refresh before expiry | Almost no request has to wait | A few more token endpoint calls |
| One refresh at a time in a pod | Free, and fixes most of the race | Does nothing across pods |
| Redis lock with compare-and-swap (CAS) | Correct across pods | Redis is needed during refresh. You must handle lock expiry |
| Provider grace window | Handles retries | Weaker detection of reused tokens during that time |
| Sticky sessions (same user, same pod) instead | Simple | Fails when pods are removed or deployed. Not a promise |

#### Follow-up question and quick answer

> **Follow-up:** Redis is down. Do you refresh without the lock, or log users out?
>
> **Quick answer:** Fall back to one refresh at a time in each pod. Keep each user on the same pod, accept a small risk across pods, and alert. Logging everyone out is worse than a few reuse cancellations. Never blindly retry a refresh after a timeout, but read the store first.

> 🔗 **Go deeper:** [Refresh tokens: rotation and reuse detection](#sec-oauth-flows/h-refresh-tokens-rotation-and-reuse-detection) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod) · [Q538. Two tabs lose basket items in Redis session](#sa-m11/h-q538-two-tabs-lose-basket-items-in-redis-session)

## Tokens: JWT validation, signing keys, lifetimes and revocation (Q860–Q868)

An API trusts a **token** only after checking it. These cases cover those checks, the signing keys and how long a token stays useful.

### Q860. Signing keys loaded once at start-up

> **Scenario.** An airline's 30 own .NET 6 APIs load Entra signing keys once at start-up. After a key change, about 40% of pods reject every token until restarted. Moving to Microsoft.Identity.Web 4.x is blocked by the old runtime. Why did only some pods fail, and how do you make key refresh safe?

> **The idea:** Signing keys change, so an API must refresh its list of public keys. Loading them once works only until the next change.

#### Architectural answer

**1. Root cause / core challenge**

Entra signs tokens with a private key. APIs check them with public keys, published as a JWKS (public key list). Entra changes these keys "on a periodic basis", and in an emergency at once.

There is "no set or guaranteed time" between changes. The metadata (published settings document) always lists **more than one** valid key. So a new key can appear before it is used.

A pod that reads the JWKS only once keeps a fixed copy.

- **Pods that started after the new key appeared in the metadata** stored both keys. When Entra switched to the new key, they kept working.
- **Pods that started before that moment** had only the old key. Every new token carried an unknown `kid` (key ID). So they failed with signature-key-not-found errors until a restart read the metadata again.

The 40% are just the pods older than the time the key was published. They belong to services that had not been deployed again recently.

A second warning sign is code that keeps only the first key in the list. Learn says the order of keys means nothing.

**How to prove it:**

- Plot 401 errors for each pod against the pod's start time. Pods fail or work depending on one exact time.
- Compare the `kid` of the failing tokens with the keys each pod logged at start-up.

**2. Production architectural fix**

1. **Reduce the harm now.** Restart every deployment a few pods at a time (`kubectl rollout restart`). Keep to its PodDisruptionBudget (the minimum number of pods that must stay up). This repairs things but does not fix them. The next key change will repeat it.
2. **Fix it without waiting for the upgrade.** The JwtBearer handler in ASP.NET Core 6 already does the right thing:
   - set `Authority` to the address of **your own tenant**;
   - it uses `ConfigurationManager<OpenIdConnectConfiguration>`;
   - `RefreshOnIssuerKeyNotFound` is on by default, so it recovers from an unknown `kid`.
   Put this in one shared package for all 30 APIs, and delete your own key loader.
3. **Know how refresh works.**
   - `ConfigurationManager` refreshes automatically every 12 hours by default (`AutomaticRefreshInterval`).
   - On an unknown `kid` it calls `RequestRefresh`. `RefreshInterval` limits how often, and it is 5 minutes by default.
   - For your own code, Learn's method is this. Refresh every hour. Store each key by `kid` for 24 hours. On an unknown key, refresh at most once every 5 minutes. If a fetch fails, keep the last good set.
4. **Upgrade the runtime.**
   - Support for .NET 6 ended on **12 November 2024**. Support for .NET 8 also ended on **10 November 2026**.
   - So go straight to **.NET 10** (LTS, long-term support, until 14 November 2028). Then use Microsoft.Identity.Web 4.x.
   - The current 4.19.0 targets net8.0, net9.0, net10.0, netstandard2.0 and .NET Framework 4.6.2/4.7.2. It has no net6.0 build of its own.
5. **Guardrails.**
   - In staging (the test copy), use MSIdentityTools (`Update-MsIdApplicationSigningKeyThumbprint`) to force each available key, and run sign-in tests.
   - Alert on the rate of signature-key-not-found errors.
   - Allow pods to reach `login.microsoftonline.com`. If they cannot, refresh fails with no error you notice.

```csharp
// shape only - .NET 6 JwtBearer, no Microsoft.Identity.Web
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
  .AddJwtBearer(o =>
  {
      o.Authority = $"https://login.microsoftonline.com/{tenantId}/v2.0";
      o.Audience = apiAppIdUri;
      o.RefreshOnIssuerKeyNotFound = true; // default; shown for intent
      o.TokenValidationParameters.ValidIssuer =
          $"https://login.microsoftonline.com/{tenantId}/v2.0";
  });
```

**3. Key trade-offs**

- **JwtBearer on .NET 6 now** fixes key changes in days. But you stay on a runtime with no security patches. Use it as a short bridge with a deadline.
- **Straight to .NET 10** is the real fix. But 30 services need regression testing (checking that old features still work). Move them in stages, behind the shared package.
- **Refreshing on an unknown `kid`** makes one request per pod wait for a fetch, limited by `RefreshInterval`. That is cheaper than an outage.
- **Shorter automatic refresh** finds new keys sooner, but adds metadata calls. Learn suggests every hour for your own caches. The library default is fine once refresh on unknown `kid` works.

#### Follow-up question and quick answer

> **Follow-up:** An attacker sends tokens with random `kid` values. Can refresh-on-unknown-key then be used to overload the service?
>
> **Quick answer:** Not with the library. `RefreshInterval` limits `RequestRefresh` to once in five minutes by default, so random `kid`s cause at most one fetch per pod in that time, and the rest fail fast. Your own code must copy that limit, or every fake token causes an outbound call.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [A minimal JWKS cache, to understand what the library does](#sec-tokens/h-4-a-minimal-jwks-cache-to-understand-what-the-library-does) · [Q861. Zero-downtime signing key rollover with cached JWKS](#sa-m18/h-q861-zero-downtime-signing-key-rollover-with-cached-jwks)

### Q861. Zero-downtime signing key rollover with cached JWKS

> **Scenario.** A payments software company runs its own token service and changes its single RSA signing key in one step. Every live session breaks, and partners that cache the JWKS (public key list) for 24 hours reject new tokens for a day. Design a key change no client notices, and say how long each stage lasts.

> **The idea:** Publish a new key before you use it, and keep the old one until its tokens expire. Never swap in one step.

#### Architectural answer

**1. Root cause / core challenge**

The company changes the key in one step. It removes K1 (the old key), adds K2 (the new key) and signs with K2 at the same moment. That breaks trust in both directions.

- **Old tokens lose their key.** Every live token has `kid` = K1 in its header. The verifiers (services that check tokens) find no K1. So every session fails the signature check. So do any JWT refresh tokens or cookies checked against the same keys.
- **New tokens arrive before their key does.** A partner may have stored the JWKS 23 hours ago, with only K1. It sees `kid` = K2 and has no such key. It rejects the token until its cache expires.

The standard already has the answer. The key rotation (key change) section of OpenID Connect Core says:

- add new keys to the JWK Set before you use them;
- show the switch through `kid`;
- keep recently removed keys for a while.

Verifiers should read `jwks_uri` (the key list address) again when they see a `kid` they do not know.

Microsoft's advice for its own keys is a good partner agreement to copy:

- store keys by `kid` for 24 hours;
- refresh every hour;
- refresh on an unknown `kid`, but not more than once every 5 minutes.

**How to prove it:** count signature failures by `kid` in each verifier's logs. K1 failures start the moment K1 is removed. For each partner, K2 failures stop when its next JWKS fetch appears in your CDN (content delivery network) or gateway logs.

```mermaid
flowchart LR
  P1["Publish<br/>JWKS has K1 and K2<br/>sign with K1"] --> P2["Switch<br/>sign with K2"]
  P2 --> P3["Overlap<br/>K1 still published"]
  P3 --> P4["Retire<br/>remove K1, disable it"]
```

**2. Production architectural fix**

1. **Prepare.**
   - Create K2 as a key that cannot be exported, in Key Vault or Managed HSM (hardware security module). Then the token service signs through the vault's sign call and never holds the private key.
   - Give K2 a unique `kid` that is never reused, such as its RFC 7638 thumbprint (a fingerprint of the key).
   - Key Vault limits the number of signing operations for each vault. So load test signing at peak (check the current limits).
2. **Phase 1: publish K2 but do not use it.**
   - The JWKS now holds both keys, and you still sign with K1.
   - The **shortest time** for this phase is: the longest JWKS cache of any verifier, plus your CDN cache, plus clock differences.
   - Here that is 24 h + edge cache time + 5 min. So run it for 48 hours (an illustrative safety margin).
   - Before you go on, check the CDN logs to see that every active partner has fetched the new set.
3. **Phase 2: start signing with K2.** Every verifier already has K2, so this works at once. You can also go back: switch to K1, which is still published.
4. **Phase 3: both keys stay.**
   - Keep K1 in the JWKS until every token it signed has expired, plus clock differences.
   - With 60-minute access and ID tokens (illustrative), that is 65 minutes. Keep 24 hours to be safe.
   - Refresh tokens should be opaque (random text with no readable content), or checked only by your own token service with its private key list. Then a 14-day refresh token never forces K1 to stay in the public JWKS.
5. **Phase 4: remove the old key.** Remove K1 from the JWKS and turn off its key version in Key Vault. A partner that still has K1 stored does no harm, because nothing new is signed with it.
6. **Normal running.** At every switch, publish the *next* key (K3) at once. Then a spare key is always shared in advance. An emergency change never waits 24 hours.
7. **Partner agreement.** Publish these rules:
   - choose keys by `kid`, and never take the "first key";
   - fetch again on an unknown `kid`, with a rate limit;
   - obey `Cache-Control`;
   - never store keys for longer than 24 hours.

```http
HTTP/1.1 200 OK
Content-Type: application/jwk-set+json
Cache-Control: public, max-age=3600

{"keys":[
 {"kty":"RSA","use":"sig","alg":"RS256","kid":"k1-2026-09","n":"...","e":"AQAB"},
 {"kty":"RSA","use":"sig","alg":"RS256","kid":"k2-2026-12","n":"...","e":"AQAB"}]}
```

Shape only: the `kid` values and `max-age` are illustrative.

**3. Key trade-offs**

| Choice | Good side | Cost |
|---|---|---|
| Long Phase 1 (48 h) | Works with 24-hour partner caches | A key change takes days, so automate it |
| Short JWKS `max-age` | Faster emergency change | More fetches. Partners may ignore it |
| Signing in Key Vault or Managed HSM | The key never leaves the HSM | A network call for each token. The vault limits requests |
| A spare key always published | Instant emergency switch | One more public key to manage |

Make Phase 1 shorter only when every verifier fetches again on an unknown `kid`.

#### Follow-up question and quick answer

> **Follow-up:** K2's private key leaks. What changes in the plan?
>
> **Quick answer:** Switch signing to the spare key, which is already published, and remove K2 from the JWKS at once, accepting that K2 sessions break. The danger is the partners: one that stores keys for 24 hours still accepts fake K2 tokens, so call them and ask them to clear their cache. That risk is the real reason for a short `max-age`.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [A minimal JWKS cache, to understand what the library does](#sec-tokens/h-4-a-minimal-jwks-cache-to-understand-what-the-library-does)

### Q862. Prefix-matched issuer lets a stranger tenant in

> **Scenario.** A shared HR software service checks Entra tokens against the "common" metadata and accepts any issuer that starts with the Microsoft sign-in address. A researcher signs in from their own free tenant and reads a customer's payroll data. Which check was missing, and how do you link each tenant ID to one customer only?

> **The idea:** A valid signature only shows who issued a token. You must also check that the issuer is a tenant you allow.

#### Architectural answer

**1. Root cause / core challenge**

The HR service is multi-tenant (one app used by many organisations). The shared "common" metadata returns an issuer (who created the token) **template**: `https://login.microsoftonline.com/{tenantid}/v2.0`. A check that only matches the start of the host accepts tokens from **every** Entra tenant (organisation directory) in existence. That includes one created ten minutes ago.

Every other check passed correctly:

- **Signature:** Entra signs for all tenants, and the token was real.
- **Audience:** the app is multi-tenant, so the researcher's tenant agreed to it (consent). That created a service principal (the app's identity in that tenant). So the tenant could get tokens for the API.
- **Lifetime:** the token had not expired.

Two things were missing:

1. **An exact issuer check tied to the tenant.**
   - Learn says to put the token's `tid` (tenant ID, which must be a GUID) into the template, and require an exact match.
   - It also says to check the signing key's own `issuer` property.
   - With the `common` authority, the personal account tenant (`9188040d-…`) is also a valid issuer.
2. **A decision about whether this tenant may get in.**
   - A valid token proves the caller is *someone in some tenant*. It does not prove the tenant is a customer, or which customer.
   - The API probably took the customer from the address or a header. That is broken object-level authorisation (no check that you may see this item).
   - Learn says clearly that the `tid` claim "must be part of the key used to access the user's data".

**How to prove it:** group the API's accepted requests by `tid`. Compare them with the list of signed-up tenants. Any `tid` that is not a customer and still got a 200 on a payroll address shows the leak and how big it is.

**2. Production architectural fix**

1. **Limit the harm today.**
   - Quickly add a "deny unless listed" check: reject any `tid` that is not in a fixed list of signed-up tenant IDs.
   - Run the log search above over all the logs you keep.
   - Start your process for a data breach.
2. **Delete your own issuer check.**
   - Use Microsoft.Identity.Web. For multi-tenant authorities, it checks the issuer template against `tid`.
   - Set the authority to `organizations`, not `common`, unless you really serve personal accounts.
   - Check `aud` exactly, and require the expected `scp` or `roles`.
3. **Build a list of tenants** as the only source of truth: `tenants(tid PRIMARY KEY, customer_id, status, consented_by, consented_at)`. The primary key makes sure one `tid` belongs to exactly one customer. A customer may own several tenants, but never the other way round.
4. **Add customers through an agreed process, never by just signing in.**
   - Sales creates a sign-up record.
   - The customer's admin then follows an admin consent link. Its `state` value is tied to that record.
   - The callback saves the returned `tid`.
   - A tenant that only gives consent is not a customer.
5. **Find the customer from the token, after the token is checked:**

```csharp
// Shape only - check the current docs
o.Events.OnTokenValidated = async ctx =>
{
    var tid = ctx.Principal!.GetTenantId();            // tid claim
    var reg = ctx.HttpContext.RequestServices
                 .GetRequiredService<ITenantRegistry>();
    var t = await reg.FindActiveAsync(tid);            // cached, 60 s TTL
    if (t is null) { ctx.Fail("tenant not onboarded"); return; }
    ((ClaimsIdentity)ctx.Principal.Identity!)
        .AddClaim(new Claim("customer_id", t.CustomerId));
};
```

   Run this after Microsoft.Identity.Web's own handler. Do not replace it.

6. **Tie data access to that claim.**
   - Every query filters on `customer_id` from the claim. Use an EF Core global query filter or SQL row-level security.
   - A customer ID in the address is only compared with the claim. If they differ, return 404.
   - Identify users by `oid` plus `tid`, never by email or UPN (sign-in name).
7. **Guardrails.**
   - A test in CI signs in from a test tenant that is not signed up, and expects 403 on every address.
   - Alert on sudden rises of "tenant not signed up" rejections.
   - When a customer leaves, change `status`. The short list cache makes it apply within a minute.

**3. Key trade-offs**

- **List lookup on each request:** an in-memory cache with a short lifetime makes it almost free. The cost is that removing a tenant takes as long as the cache lifetime.
- **A fixed `ValidIssuers` list** (or an `issuers` list in APIM, API Management) is simpler for a few tenants. It does not work well for hundreds, and it gives you no `customer_id`.
- **Requiring admin consent** makes joining a bit harder for customers. But it is the only point where a person confirms which customer the tenant belongs to.

#### Follow-up question and quick answer

> **Follow-up:** A customer invites B2B guests (outside users) from a supplier's tenant. Do they break the rule of one tenant, one customer?
>
> **Quick answer:** No. A guest who signs in through the customer's tenant gets that tenant in `tid`, and the guest's home tenant appears only in claims such as `idp`. Make sure the client uses the customer's own tenant authority, not `common`, or the guest gets a token from their home tenant, which you will correctly reject.

> 🔗 **Go deeper:** [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [Template 2: multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist) · [APIM: validate at the edge with an explicit issuer allow list](#sec-entra-authz/h-7-apim-validate-at-the-edge-with-an-explicit-issuer-allow-list)

### Q863. Token version flip breaks 60 older clients

> **Scenario.** A platform team at a ticket company sets the access token version to 2 on a shared API registration, to help one new client. Within minutes, 60 older clients get 401 errors, though none changed code. What changed inside every token the API receives, and how should this change be rolled out?

> **The idea:** The API, not the caller, decides the access token format. Changing the version changes the claims that every client's token carries.

#### Architectural answer

**1. Root cause / core challenge**

The token version is a setting of the **resource** (the API), not of the client (the caller). `requestedAccessTokenVersion` is the setting. The older Azure AD Graph manifest format shows it as `accessTokenAcceptedVersion`.

It changes the format of every access token issued for this API, whatever endpoint or client asks. One setting changed the rules for all 61 clients at once.

What changed in each token:

| Claim | v1.0 | v2.0 |
|---|---|---|
| `iss` | `https://sts.windows.net/{tid}/` | `https://login.microsoftonline.com/{tid}/v2.0` |
| `aud` | App ID URI or client ID, depending on the request | always the API's client ID |
| caller app | `appid`, `appidacr` | `azp`, `azpacr` |
| user names | `unique_name`, `upn` | `preferred_username` only. `upn` is optional |
| header | `kid` and `x5t` | `kid` only |
| `ver` | `1.0` | `2.0` |

Some token checks expect the v1 issuer, or the App ID URI as audience. They now reject every token, which gives a 401. Code that identifies callers by `appid` fails too. Learn also says to check a v2 token against the v2 metadata document.

**Why "within minutes", and why did it keep spreading?**

- Clients store v1 tokens that are valid for 60–90 minutes.
- Each client failed when it next got a new token. So the 401 errors grew over about 90 minutes.
- Going back has the same delay. Setting the value back to 1 stops new v2 tokens. But v2 tokens already issued keep arriving until they expire.

The change was probably not needed. A client that calls the v2.0 endpoint still gets whatever version the API asks for. Version 2 is required only when the registration's `signInAudience` includes personal Microsoft accounts.

**How to prove it:** decode a failing token on your own machine. Its `ver`, `iss` and `aud` will be the v2 values. The API logs will show issuer or audience check failures (`IDX10205` or `IDX10214` in .NET).

**2. Production architectural fix**

1. **Reduce the harm on both sides.**
   - Set the version back to 1 to stop the damage.
   - At the same time, release the settings from step 3 that accept both. This is needed because v2 tokens already stored by clients stay valid for up to 90 minutes.
   - Clients that can force a new token should do so.
2. **List everything that checks tokens for this registration:**
   - service code;
   - APIM `validate-jwt` policies;
   - "allowed token audiences" in App Service or Functions authentication;
   - sidecars (helper containers) and non-.NET libraries.

   With a shared registration, this list *is* the blast radius (everything that can break).
3. **First, release checks that accept both versions:**

```csharp
// Shape only - check the current docs
builder.Services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
{
    var tid = cfg["AzureAd:TenantId"];
    o.TokenValidationParameters.ValidIssuers = new[] {
        $"https://sts.windows.net/{tid}/",                // v1.0
        $"https://login.microsoftonline.com/{tid}/v2.0" };// v2.0
    o.TokenValidationParameters.ValidAudiences = new[] {
        cfg["AzureAd:ClientId"],                          // v2.0 aud
        "api://ticketing-core" };                         // v1.0 aud (App ID URI)
});
static string? CallerApp(ClaimsPrincipal u) =>
    u.FindFirst("azp")?.Value ?? u.FindFirst("appid")?.Value;
```

   Identify users by `oid` plus `tid`, not by `upn`.

4. **Test v2 before the switch.** Copy the registration into a test tenant with version 2. Run every client's contract tests (tests of the agreed request and reply) against it, with real v2 tokens.
5. **Switch, then watch.** Plot the mix of `ver` values and the 401 errors by failure reason. The change is complete only when v1 tokens reach zero, about 90 minutes later. Remove v1 support in a later release.
6. **Guardrail.** Manage app registrations as code, and require the API owner to review changes. Alert on "Update application" events in the Entra audit log for shared registrations.

**3. Key trade-offs**

- **Accepting both** means you accept a bit more for a short time (two issuers and two audiences). Both are still exact values for one tenant, so the risk is small. Set an end date.
- **Splitting the registration** (one per API or per audience) makes the blast radius smaller. But you must manage more consent and permissions.
- **Staying on v1** is fine for APIs used only by staff. But v1 tokens cannot serve personal accounts.

#### Follow-up question and quick answer

> **Follow-up:** Can you give only the new client v2 tokens and keep the other 60 on v1?
>
> **Quick answer:** No. There is one version setting for each API. Either the new client accepts v1 tokens (it gets them even from the v2.0 endpoint), or you create a separate API registration with version 2 for it. Usually the first choice is the whole fix.

> 🔗 **Go deeper:** [The app registration: v2 tokens, scopes and app roles](#sec-tokens/h-1-the-app-registration-v2-tokens-scopes-and-app-roles) · [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step)

### Q864. Scope-only OBO cache key mixes recruiters

> **Scenario.** A hiring platform's middle API caches on-behalf-of tokens in Azure Managed Redis, keyed by the target permission scope. Under load, a recruiter briefly sees another recruiter's candidate list right after sign-in. What was wrong with the cache key, and how do you design token caching for many users?

> **The idea:** A cached token belongs to one user. The cache key must say whose it is, not only what it's for.

#### Architectural answer

**1. Root cause / core challenge**

An OBO token is **one user's** token to call the next API for that user. The user's identity is inside it, as `oid` (user ID) and `tid` (tenant ID). A cache key such as `obo:api://candidates/.default` says only *what* the token is for, never *whose* it is.

So the cache gave recruiter A's token to recruiter B.

The candidates API did nothing wrong. It accepted the token it was given, and that token said "recruiter A". The middle API changed the identity. This is a confused deputy bug (a trusted service acts for the wrong person). It is a data breach, not just a caching problem.

Why did it happen only under load, and right after sign-in?

- The custom code checks the cache. If nothing is there, it calls OBO and writes the result.
- With little traffic, the entry has usually expired, or was written by the same user.
- Under load, many recruiters arrive while one entry is still alive, often on their first call after sign-in.
- So a new recruiter's first candidate list call reads an entry another recruiter wrote seconds before.

MSAL prevents this by design. `AcquireTokenOnBehalfOf` checks the cache itself. By default it splits the cache by a **hash of the incoming user token**. A search by scope only happens inside one caller's own section.

**How to prove it:** log the `oid` of the incoming token next to the `oid` of the token you are about to send. Decode it locally, and do not log the token itself. Any difference is the bug happening. Then run two test users at the same time against a test cache.

```mermaid
sequenceDiagram
  participant A as Recruiter A
  participant B as Recruiter B
  participant M as Middle-tier API
  participant R as Azure Managed Redis
  participant C as Candidates API
  A->>M: call with token A
  M->>R: SET key obo-candidates = OBO token for A
  B->>M: call with token B, just signed in
  M->>R: GET key obo-candidates
  R-->>M: OBO token for A
  M->>C: call as A
  C-->>B: A's candidate list
```

**2. Production architectural fix**

1. **Stop the leak.**
   - Deploy with the custom cache turned off.
   - Delete its keys with `SCAN` plus `UNLINK` on the key prefix. Do not empty the whole database.
   - Treat this as a personal data breach. Measure it from the next API's logs: requests where the token's `oid` did not match the session's user.
2. **Delete your own cache code.** Let Microsoft.Identity.Web do OBO. Use `EnableTokenAcquisitionToCallDownstreamApi()` and `AddDistributedTokenCaches()`, with `AddStackExchangeRedisCache` to Azure Managed Redis. Prefer Entra authentication to Redis over access keys.
3. **Set up the two cache levels on purpose** (L1 is in memory, L2 is Redis; shape only):

```csharp
builder.Services.Configure<MsalDistributedTokenCacheAdapterOptions>(o =>
{
    o.L1CacheOptions.SizeLimit = 256 * 1024 * 1024;  // L1 default is 500 MB
    o.Encrypt = true;                                // uses ASP.NET Core Data Protection
    o.SlidingExpiration = TimeSpan.FromMinutes(90);  // at least the token lifetime
});
```

   - **Encryption** depends on Data Protection (the .NET encryption feature). So its key ring (set of keys) must be in lasting storage, never in a cache that can drop items.
   - **Eviction** (the cache drops an item): a dropped token only costs one more OBO call. A lost key ring breaks every entry at once.
4. **For OBO, use the authority for the specific tenant**, built from the incoming `tid`, never `common`. Learn warns that `common` breaks OBO for guests.
5. **Size it.**
   - Each user session has its own section.
   - MSAL estimates about 7 KB for each user entry.
   - 5,000 active recruiters × 7 KB ≈ 35 MB (illustrative), which is small.
   - Watch `DurationInCacheInMs` and the `TokenSource` cache hit rate.
6. **For long-running jobs,** use `InitiateLongRunningProcessInWebApi` with your own session key, such as the `sid` claim. Then the key still points to one user session.
7. **Guardrails.**
   - A cheap check before each outgoing call: the `oid` in the token you send must equal the caller's `oid`. If not, refuse the request.
   - A test in CI with two users at the same time.
   - A code review rule: nobody writes tokens to `IDistributedCache` outside MSAL.

**3. Key trade-offs**

- **More cache entries.** One section per incoming token means copies when a user's token is renewed. That costs memory, which sliding expiry (removal after no use) limits. But the design is then correct by itself.
- **Encryption** adds CPU work and needs the key ring. Skip it only if Redis is private, uses Entra authentication and holds nothing else.
- **No L1** (`DisableL1Cache`) avoids old copies in pods when users move between pods. But every lookup then needs a network call.
- **No shared cache at all** is fine for app-only tokens. For OBO at large scale, it means repeated OBO calls and a risk of throttling (limiting requests).

#### Follow-up question and quick answer

> **Follow-up:** Why not just change the key to `scope + oid` and keep your own cache?
>
> **Quick answer:** It closes this leak, but then you must handle much more. That includes `tid` (the same `oid` in different tenants), claims challenges, Conditional Access token versions, refresh timing and saving. MSAL already handles all of these. Home-made token caches often repeat the same bug in a new form. Set up MSAL's cache instead of writing it again.

> 🔗 **Go deeper:** [On-Behalf-Of in Microsoft.Identity.Web](#sec-oauth-flows/h-4-on-behalf-of-in-microsoft-identity-web) · [Q193. Cached quotes leak between brokers](#sa-m04/h-q193-cached-quotes-leak-between-brokers) · [Q513. allkeys-lru evicts the Data Protection key ring](#sa-m11/h-q513-allkeys-lru-evicts-the-data-protection-key-ring)

### Q865. Shrinking the revocation window for a disabled trader

> **Scenario.** A stock broker disables a rogue trader's account at 09:00, but trades keep coming from that session until 09:50. The trading APIs are custom and do not support CAE (live token cancelling). What can and cannot be cancelled here? How do you shorten the gap without calling the identity provider on every request?

> **The idea:** A token already issued usually stays valid until it expires. Disabling an account doesn't reach it unless the API checks.

#### Architectural answer

**1. Root cause / core challenge**

Turning off (disabling) the account worked. It just does not reach tokens that were already issued.

| Credential | Cancelled by disable plus "Revoke sessions"? |
|---|---|
| New sign-ins | Yes, at once |
| Refresh tokens and the Entra SSO (single sign-on) session | Yes. The next refresh fails |
| Access tokens already issued to the trading API | **No.** Valid until `exp` (end time) |
| OBO tokens stored in middle services | **No.** Valid until `exp` |
| The app's own session cookie | **No.** Entra cannot cancel it. The app must |

Entra gives access tokens a random default lifetime of **60–90 minutes**. A token issued between 08:20 and 08:50 explains why trades continued to 09:50. .NET's default `ClockSkew` (allowed clock difference) of **5 minutes** can add a little more after `exp`.

**CAE will not save this design.** CAE is continuous access evaluation (live token cancelling).

- Learn says Entra sends critical events, including user disabled, to **CAE-enabled Microsoft resources** (Exchange, SharePoint, Teams, and Graph for Conditional Access sync).
- I found no documented way for your own API to subscribe to those events.
- What your own API *can* do is send claims challenges to ask for more proof (step-up), using Conditional Access authentication context.

**How to prove it:** for the trades after 09:00, log each token's `iat` (issue time), `exp` and `uti` (token ID). Expect one or two tokens issued before 09:00, each still inside its lifetime.

**2. Production architectural fix**

1. **Put a deny list on the request path, not a call to the identity provider.**
   - The trading API (or APIM in front of it) keeps a map in memory of `oid` to `revoked_at`.
   - It rejects any token whose `iat` is before `revoked_at`.
   - The check takes microseconds.
   - It also lets an enabled-again user work once they get a new token, with no manual clean-up.
2. **Send cancellations by push, and also pull as a backup.**
   - Write them to a small store, such as an Azure SQL table.
   - Send changes to every instance through Redis pub/sub (publish and subscribe) or Event Grid.
   - Instances also check the store every few seconds (illustrative).
   - Trade endpoints **fail closed** (refuse) if the local copy is older than a set limit. Read-only endpoints may fail open (allow).
   - An entry can expire after the longest token lifetime plus clock difference. By then Entra blocks the user itself.
3. **One button for the SOC (security operations team).** The plan for insider threats does three things in one step:
   - disables the user;
   - calls `Revoke-MgUserSignInSession`;
   - writes the deny entry.

   Watching for changes is only a backup. Use a Sentinel rule on Entra audit "Disable account" events, or a Graph change notification on `/users`. Graph lists the delay for user notifications as "Unknown", so do not depend on it.
4. **Make tokens shorter for this API only.**
   - Add a token lifetime policy to the trading API's service principal. The shortest is 10 minutes.
   - Without the deny list, the worst case then falls from about 95 minutes to about 15.
   - Check that no organisation-level policy exists, because that one wins.
   - The same `AccessTokenLifetime` property also sets ID and SAML token lifetimes for that app.
5. **Ask for more proof on orders.** Link "place an order above a limit" to an authentication context, such as C2. Back it with Conditional Access and a short sign-in frequency.
   - The API checks the `acrs` claim. If it is missing, it returns a 401 claims challenge.
   - A disabled user can never pass it.
   - Entra is called for each sensitive action, not for each request.
6. **End the app's own sessions.** The BFF or OMS (order management system) session store uses the same deny list. Then cookies stop working when tokens do.
7. **Keep a backup check in the business layer.** Risk checks before each trade read the trader's rights from the order system's own database. The compliance team can suspend a trader there in seconds, without any identity system.

**3. Key trade-offs**

| Control | Longest gap | Cost |
|---|---|---|
| Default tokens only | About 95 min | None |
| 10-minute token lifetime | About 15 min | About 6–9 times more token refreshes |
| Deny list, push plus pull | Seconds | A store, sending changes, and fail-closed code |
| Step-up with authentication context | The next sensitive action | Extra MFA prompts. The client must handle claims challenges |

Sender-constrained tokens (tied to the caller's key: DPoP or mTLS, see [Q868](#sa-m18/h-q868-mtls-bound-tokens-or-dpop-for-merchants)) do not help here. The rogue trader really holds the key.

#### Follow-up question and quick answer

> **Follow-up:** Why not call Entra or Graph on each request to check `accountEnabled`?
>
> **Quick answer:** Every trade would then depend on a remote service with request limits, which adds delay and can stop trading if Graph throttles or fails. A pushed deny list cancels access in seconds, at memory speed. The identity provider stays off the busy path.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [The leaver runbook: revoke, don't wait](#sec-tokens/h-6-the-leaver-runbook-revoke-don-t-wait) · [Q375. Revocation lag and a seconds-fast tool kill switch](#sa-m08/h-q375-revocation-lag-and-a-seconds-fast-tool-kill-switch)

### Q866. CAE IP mismatch under split-tunnel egress

> **Scenario.** After continuous access evaluation is turned on, staff in 40 building society branches are thrown out of Outlook and Teams every few minutes. Branches use split-tunnel internet access, and named locations are based on IP. Why does CAE see two different IP addresses, and how do you fix it and keep location rules?

> **The idea:** With live checks, both sign-in and each service see your address. If traffic takes two routes, the addresses differ.

#### Architectural answer

**1. Root cause / core challenge**

With CAE, location is checked twice:

- by **Microsoft Entra ID** when it issues the token;
- by **the resource provider** (Exchange Online, SharePoint Online, Teams) on every request. Learn says this IP check is instant.

Split tunnelling (only some traffic goes through the VPN) sends the two along different routes.

- Sign-in traffic leaves through the head office VPN exit. That address is in the named location (a list of trusted IP ranges).
- Microsoft 365 "Optimize" traffic leaves through each branch's local internet line. So Exchange and Teams see 40 branch addresses that no policy lists.
- Branches with IPv6 add a second kind of unlisted address.

So the resource rejects a valid token with a 401 and a claims challenge, and the client goes back to Entra. What happens next depends on the enforcement mode:

- **Standard mode (the default).** Entra sees an allowed IP. It issues a **one-hour token that stops IP checks at the resource**. Users keep working. At worst they are sent back about once an hour.
- **Strict location enforcement (still Public Preview).** Access is blocked whenever the resource sees an IP that is not allowed. Clients repeat challenge and sign-in every few minutes.

Being thrown out every few minutes suggests strict mode was turned on in the same change. The cause is the network routes, not CAE.

**How to prove it:**

- In the sign-in logs, add the column **IP address (seen by resource)**. It is empty when both sides saw the same IP.
- Open the **Continuous Access Evaluation Insights** workbook (report) and read its table of IP differences.
- Look for `insufficient_claims` or "Instant IP Enforcement check failed" errors.

```kusto
// shape only - check the current docs
SigninLogs
| where TimeGenerated > ago(1d)
| where isnotempty(IPAddressFromResourceProvider)
| summarize hits = count(), users = dcount(UserPrincipalName)
    by IPAddress, IPAddressFromResourceProvider, AppDisplayName
| order by hits desc
```

```mermaid
flowchart LR
  PC["Branch laptop"] -->|"VPN tunnel"| HQ["Head-office egress<br/>in named location"]
  HQ --> ENTRA["Microsoft Entra ID"]
  PC -->|"local breakout"| BR["Branch ISP IP<br/>not in named location"]
  BR --> EXO["Exchange Online and Teams"]
  EXO -->|"401 claims challenge"| PC
```

**2. Production architectural fix**

1. **Reduce the harm today.**
   - Turn off **Strictly enforce location policies** in the session control, or set that policy to report-only.
   - Keep CAE on. Its critical events work with no Conditional Access policy: disabled user, password reset, cancelled refresh tokens and high user risk.
   - Turning CAE off would remove those, and bring back gaps of up to an hour.
2. **List every internet exit.** Export the mismatched address pairs from the workbook for two weeks, for each branch, for both IPv4 and IPv6.
3. **Follow Learn's network table.**
   - **Fixed branch IPs that you can list** (static lines, SD-WAN, a managed branch network, with fixed public IPs): add them to the named location.
     - Learn says the location must contain every exit address that Entra and each resource see.
     - The maths is safe: 40 branches × 2 links × (IPv4 + IPv6 prefix) = 160 ranges. That is far below the limit of **5,000** ranges.
     - Above that limit, CAE stops live location checks and issues one-hour tokens.
   - **Shared or changing exits** (home-type broadband, a shared cloud proxy exit): **do not** add them. Learn says it weakens security.
     - Instead, make the exits match. Send the Optimize ranges through the trusted tunnel (Learn notes this may be required), or give branches fixed exits.
4. **If you use Global Secure Access** (Microsoft's secure network service):
   - Source IP restoration passes the user's original exit IP to Entra ID and Microsoft Graph, for Microsoft traffic.
   - It is on by default for new tenants. Tenants that turned on Global Secure Access before June 2025 may need to switch it on.
   - It does not cover resources outside Microsoft 365. Strict mode with Global Secure Access blocks those, even from trusted locations. So test it for each app.
5. **Turn strict mode on again in stages.** Use only groups whose routes show no mismatches for two weeks. Leave out break-glass (emergency) accounts.
6. **Guardrails.**
   - Keep named locations as code. Every change of internet exit must update the named location.
   - Alert when a new `IPAddressFromResourceProvider` value appears for a branch.

**3. Key trade-offs**

- **Listing branch IPs** keeps local internet exits and Teams quality. But the list must follow every change by the internet provider.
- **Sending Microsoft 365 through the VPN** gives one clean exit. But it adds the delay and bandwidth cost that split tunnelling was meant to avoid.
- **Standard mode** works with any network design. But after a mismatch, a stolen token works outside the network for up to an hour.
- **Strict mode** is the strongest. Use it only with fixed, known exits. Otherwise you cause your own outage.

#### Follow-up question and quick answer

> **Follow-up:** Could you just use a country-based named location for "UK only"?
>
> **Quick answer:** CAE only understands named locations made of IP ranges. With country or region conditions, or MFA trusted IPs, CAE does not check location changes after sign-in, and Entra issues a one-hour token instead. You keep cancellation events but lose instant location checks.

> 🔗 **Go deeper:** [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine)

### Q867. Shared tablets, short tokens and lost rosters

> **Scenario.** A care home group's shift app runs on shared tablets. After a tablet was stolen, security demands 10-minute access tokens, and carers lose half-entered staff schedules mid-shift. Compare token lifetime, sign-in frequency, continuous access evaluation and device-bound sessions. What do you set up, and what risk remains?

> **The idea:** A shorter token life also affects what depends on the token. Compare the controls for stolen devices before choosing one.

#### Architectural answer

**1. Root cause / core challenge**

The team met the demand with a configurable token lifetime (CTL) policy: `AccessTokenLifetime = 00:10:00`, the shortest possible.

- Despite its name, that one property also sets the lifetime of **ID tokens** (proof of who signed in) and SAML tokens.
- The staff schedule (roster) web app ties its session to the ID token.
- So every ten minutes a "save" arrives on an expired session.
- The app sends the user to Entra, and the half-entered schedule in the POST body is lost.

If the policy is set at **organisation** level, it also overrides app-level policies and changes every app.

Worse, it does not stop the threat. A thief with the tablet also has the refresh token and the device session. These quietly create new access tokens.

Their lifetimes cannot be set (they end after 90 days of no use, and are valid until cancelled). Microsoft itself says shorter token lifetimes "degrade user experiences and reliability without eliminating risks". Also, CTL is not applied to CAE-aware sessions.

**How to prove it:**

- Decode a token: `exp − iat` is 600.
- `Get-MgPolicyTokenLifetimePolicy` shows the policy and where it is applied.
- App logs show 302 redirects on POST requests about every 10 minutes.

**2. Production architectural fix**

The real goals are "the device stops working for the wrong person" and "nothing typed is lost".

1. **Stop losing data today.**
   - Remove the organisation-wide CTL policy.
   - Save a **draft automatically** on the server (every 30 seconds, illustrative). Keep what the user typed even if the page redirects.
   - Before sending, ask MSAL for a token without a prompt. On `interaction_required`, keep the draft, sign in again and continue.
2. **Put the tablets in shared device mode.**
   - Manage them with Intune (Microsoft's device management): Android Enterprise dedicated devices, or iOS/iPadOS automated enrolment in shared device mode.
   - The Authenticator app runs in shared device mode. On iOS, you also need the Enterprise SSO plug-in.
   - The app uses MSAL in **single-account mode**. Each time it comes back to the screen, it checks the current account. When the user changes, it deletes stored data.
   - A carer signs in once per shift. One sign-out at handover signs them out of every supported app.
3. **Set Conditional Access for shared devices.**
   - Require a **compliant device** (one that meets your rules), so a wiped or retired tablet loses access.
   - Set **sign-in frequency** to the shift length, for example 12 hours (illustrative). It is set in hours or days. Learn warns that the real time can be longer by up to one token lifetime (60–90 minutes).
   - Require MFA at the start of the shift, not every ten minutes.
4. **Make the screen lock the first barrier.** Set a short screen lock time and a PIN through Intune. Use Intune app protection with selective wipe (delete only work data) for stored resident data.
5. **Write a plan for a stolen tablet, with times in minutes:**
   - Retire or wipe the device in Intune.
   - **Disable the device in Entra.** This cancels the PRT (the device's main sign-in token) and every refresh token on it.
   - Cancel the user's sessions (`Revoke-MgUserSignInSession`).
6. **Limit the remaining gap on your own API only.** CAE cancellation reaches Exchange, SharePoint and Teams within minutes, but not your schedule API. If you need a shorter gap there, give the schedule API's service principal an app-level CTL, for example 30 minutes (illustrative). Never apply it to the whole organisation.
7. **Token protection does not solve this.**
   - It stops a token being *copied away*. It does not stop a thief who uses the original device.
   - It covers native apps on Windows, iOS/iPadOS and macOS (Android is not listed).
   - It works with Exchange, SharePoint, Teams and, on Windows, AVD (Azure Virtual Desktop) and Windows 365. It does not cover the schedule API.

**State the remaining risk clearly:**

- A thief who gets past the PIN before the theft is reported can use the app until the plan runs.
- The schedule API then accepts the last access token until it expires.
- Stored data is protected only by device encryption and app protection.

**3. Key trade-offs**

| Control | What you get | Cost |
|---|---|---|
| 10-minute CTL, whole organisation | Little, because refresh tokens keep making new tokens | Lost work, more token traffic, every app affected |
| Shared device mode + sign-in frequency per shift | Clean handover, one sign-in per shift | MDM (mobile device management) setup and MSAL work in the app |
| Disable device + cancel sessions | Ends refresh tokens and the PRT | Only as fast as the theft is reported |
| App-level CTL on the schedule API | Shorter gap after cancelling | Silent refreshes every 30 minutes |

#### Follow-up question and quick answer

> **Follow-up:** Why not set sign-in frequency to "Every time" on the schedule app?
>
> **Quick answer:** "Every time" forces a full sign-in each time the session is checked, allowing only five minutes of difference. So carers would be asked all the time, and may start approving MFA without looking. Use authentication context to ask only for the sensitive action, such as publishing the schedule.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Template 2: token lifetime and revocation policy](#sec-tokens/h-template-2-token-lifetime-and-revocation-policy)

### Q868. mTLS-bound tokens or DPoP for merchants

> **Scenario.** A payments API serving 2,000 merchants wants stolen bearer tokens (anyone holding them can use them) to be useless. Some merchants sit behind proxies that inspect TLS; others use browser and mobile apps. Compare certificate-bound tokens over mutual TLS with DPoP (RFC 9449). Which do you require for whom, and what must the API check on every call?

> **The idea:** A **bearer token** works for anyone holding it. Binding it to a key makes a stolen copy useless.

#### Architectural answer

**1. Root cause / core challenge**

A bearer token works for anyone who holds it. A sender-constrained token is tied to a key that the thief does not have.

- **RFC 8705 (mutual TLS: both sides show a certificate).**
  - The authorisation server puts `cnf` with `x5t#S256` into the token. That is the SHA-256 hash of the client certificate.
  - The API compares it with the certificate shown on the mutual TLS connection.
  - A merchant behind a **TLS-inspecting proxy** breaks this. The proxy ends the merchant's TLS session and opens its own. It cannot show the merchant's certificate, because it does not have the private key.
  - Browsers are a poor fit. The RFC notes they show annoying certificate prompts.
- **RFC 9449 (DPoP: demonstrating proof of possession).**
  - The client holds a key pair. It sends a signed proof JWT in a `DPoP` header on every request.
  - The token carries `cnf.jkt`, the SHA-256 thumbprint (fingerprint) of that public key (RFC 7638).
  - It works at the application level, so any TLS path is fine. It suits browsers (WebCrypto keys that cannot be exported) and mobile apps (keys in hardware).

**The Entra limit.** Microsoft's MSAL documentation says Entra "aims to support" both mTLS proof of possession (PoP) and DPoP. The only form documented today for public clients is the older signed HTTP request method, through WAM (the Windows sign-in broker), and it is being phased out.

So do not design the merchant API around Entra issuing DPoP tokens. Use an authorisation server that returns `token_type: DPoP`, and check the current docs.

**2. Production architectural fix**

1. **Choose the method for each type of client.** Write it in the client registration, and reject plain bearer tokens from these clients.

| Merchant type | Method | Why |
|---|---|---|
| Server-to-server, direct internet exit | mTLS (RFC 8705) | Replay protection at the TLS level. Certificates are already managed |
| Server-to-server behind TLS inspection | DPoP, or mTLS with no inspection for your host | Inspection breaks the certificate tie |
| Mobile apps | DPoP, key in Secure Enclave or Android Keystore | No client certificate screens for users |
| Browser apps | BFF first (RFC 10017). DPoP if the browser must hold tokens | Keeps tokens away from JavaScript |

2. **Protect the mTLS path at your front server.** Application Gateway may end TLS. Then pass the client certificate on in a header that the gateway always overwrites. Accept that header only from the gateway's address.
3. **Check DPoP on every call.** RFC 9449 sections 4.3 and 7.1 list the checks:
   - exactly one `DPoP` header, holding a correctly formed JWT;
   - `typ` is `dpop+jwt`;
   - `alg` is a public-key method and not `none`;
   - the signature checks out with the `jwk` (public key) in the header, and that JWK holds no private key;
   - `htm` equals the request method;
   - `htu` equals the request address, ignoring query and fragment;
   - `iat` is within seconds to minutes of now;
   - `jti` (proof ID) has not been seen in that time;
   - the `nonce` matches, if you issued one;
   - `ath` equals the base64url SHA-256 of the access token;
   - the thumbprint of the proof key equals `cnf.jkt`.

   Then run the normal JWT checks: signature, `iss`, `aud`, `exp` and scopes. The header is `Authorization: DPoP`. A DPoP token sent as `Bearer` **must** be rejected.

```csharp
// shape only - check the current docs and use a maintained DPoP library
var proof = handler.ReadJsonWebToken(req.Headers["DPoP"].Single());
Require(proof.Typ == "dpop+jwt" && AllowedAlgs.Contains(proof.Alg));
var jwk = proof.GetHeaderJwk();                    // public key only
Require(VerifySignature(proof, jwk));
Require(proof.Claim("htm") == req.Method);
Require(SameUri(proof.Claim("htu"), req.GetUriWithoutQuery()));
Require(Math.Abs(Now - proof.IssuedAt) < TimeSpan.FromSeconds(60));
Require(await replay.TryAddAsync(proof.Claim("jti"), ttl: 60)); // Redis SET NX
Require(proof.Claim("ath") == B64Url(Sha256(accessToken)));
Require(JwkThumbprint(jwk) == token.Cnf.Jkt);
```

4. **For mTLS clients**, compare the SHA-256 of the shown certificate with `cnf.x5t#S256`. If they differ, return 401 `invalid_token`.
5. **Use server nonces for high-value calls.** A nonce is a one-time value from the server. Return 401 with `WWW-Authenticate: DPoP` and a `DPoP-Nonce` header. Then a proof made earlier cannot be used later.
6. **Guardrails:**
   - CI tests send a token with no proof, a wrong `htu` and a reused `jti`;
   - track the share of bound tokens for each merchant, until bearer access is off.

**3. Key trade-offs**

- **mTLS** gives replay protection at the TLS level, with no extra crypto work per request in the app. But you manage certificates for up to 2,000 merchants, and it breaks under inspection.
- **DPoP** costs one signature check per call. It also needs a `jti` cache shared by all API instances. Set the cache lifetime to match the `iat` time window.
- **Nonces** stop proofs made in advance. The cost is one extra round trip when a nonce changes.
- Neither method stops malware *on* the merchant's server that uses the key where it is.

#### Follow-up question and quick answer

> **Follow-up:** Does DPoP stop an XSS attacker in the merchant's SPA?
>
> **Quick answer:** It stops them using the token somewhere else. RFC 9449 notes that a key that cannot be exported cannot be stolen, but a script on the page can still create proofs while the page is open. Nonces make that time shorter, and a BFF removes tokens from the browser completely.

> 🔗 **Go deeper:** [Sender-constrained tokens: DPoP and mTLS](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls) · [Q166. Mutual TLS for 200 partners without header spoofing](#sa-m04/h-q166-mutual-tls-for-200-partners-without-header-spoofing) · [Q145. TLS inspection and IDPS with pinned partner SDKs](#sa-m03/h-q145-tls-inspection-and-idps-with-pinned-partner-sdks)

## Authorisation models: claims, policies, RBAC, ABAC and ReBAC (Q869–Q877)

**Authorisation** decides what a signed-in user may do. These cases compare roles, attributes and relationships, and where to check them.

### Q869. Groups overage for senior adjusters

> **Scenario.** An insurer's claims website decides access by reading the groups claim in the token. Senior staff, who are in the most groups, suddenly get 403 errors, and their tokens carry no group IDs. What happened? Do you call Microsoft Graph, limit the claim to groups assigned to the app, or use app roles?

> **The idea:** A token can only carry so many groups. Above the limit the list is left out, so the app sees none.

#### Architectural answer

**1. Root cause / core challenge**

Entra limits the `groups` claim to **200 groups for JWTs and 150 for SAML**. The count **includes nested groups** (groups inside groups). Above the limit, Entra does not cut the list short. It **leaves out the claim completely**. This is called groups overage. The token then carries a marker:

- `_claim_names` links `groups` to `src1`;
- `_claim_sources` holds an address to fetch the list from.

Learn warns that the address may be an old Azure AD Graph one. So build a Microsoft Graph call yourself, and do not follow it. Tokens from the implicit flow have a much lower limit and use `hasgroups: true`.

Senior adjusters (people who judge claims) are in the most region, product and approval groups. So they pass 200 first. "Suddenly" usually means one of two changes:

- a reorganisation added a new layer of groups;
- someone changed `groupMembershipClaims` from `SecurityGroup` to `All`, which adds email lists and Microsoft 365 groups.

The portal's rule finds no matching group ID and returns 403. It refuses, which is correct, but nobody is told why.

**How to prove it:**

- Decode an affected token: there is no `groups` claim, and `_claim_names` is there.
- Count the direct and nested memberships in Graph for two affected adjusters.
- Check the `groupMembershipClaims` value in the manifest (app settings file) and its change history.

**2. Production architectural fix**

1. **Reduce the harm today with groups assigned to the app.**
   - Set `groupMembershipClaims` to `ApplicationGroup`, or choose **Groups assigned to the application** in the enterprise app.
   - Then the token lists only groups that are assigned to the portal and that the user belongs to. That is only a few IDs.
   - Limit one: **nested membership is not included**. An adjuster who is only an indirect member loses access unless you assign the inner group.
   - Limit two: assigning by group needs **Entra ID P1 or P2** (paid licence levels).
2. **Lasting fix: app roles** (role names defined by the app).
   - Define roles on the portal's API registration: `Claims.Handle`, `Claims.ApproveUpTo50k`, `Claims.ApproveUnlimited`, `Claims.Audit`.
   - Assign the business groups to them in **Enterprise apps > Users and groups**.
   - The token carries a short `roles` claim, whatever the number of groups.
   - Learn recommends app roles over groups for new apps, when nested groups are not needed.
   - Roles also keep "who is in which team" apart from "what the portal allows".
3. **Use Graph only as a backup** during the move.
   - If an overage marker arrives, call `checkMemberGroups` for the 20 or fewer group IDs the portal cares about.
   - It includes nested groups. For `/me` it needs only the `User.Read` delegated permission, reached through on-behalf-of.
   - Cache the result for each `oid` for some minutes.
   - This adds a network step, a dependency and Graph throttling to sign-in.
4. **Change the code.**

```csharp
// shape only - check the current docs
builder.Services.AddAuthorization(o =>
{
    o.AddPolicy("ApproveLarge", p => p.RequireRole("Claims.ApproveUnlimited"));
    o.AddPolicy("Handle", p => p.RequireRole("Claims.Handle",
        "Claims.ApproveUpTo50k", "Claims.ApproveUnlimited"));
});
app.Use(async (ctx, next) =>
{
    var u = ctx.User;
    if (u.HasClaim(c => c.Type is "_claim_names" or "hasgroups"))
        logger.LogWarning("Groups overage for oid {Oid}",
            u.FindFirst("oid")?.Value);   // alert, never a silent 403
    await next();
});
```

5. **Guardrails.**
   - Track how many groups each user has. Alert when anyone with portal access passes 150.
   - Block changes to `groupMembershipClaims` in the manifest without review.
   - Add a test user with 250 groups to the release tests.

**3. Key trade-offs**

| Option | Good side | Cost |
|---|---|---|
| Graph when overage happens | Complete, includes nested groups, no admin change | Delay, permissions, throttling, a new way to fail |
| Groups assigned to the app | Ready in hours, still uses group IDs | Direct members only. Needs P1. IDs differ in each tenant |
| App roles | Small token, stable names, meaning owned by the app | Work to design and assign roles. No nested groups |

Choose Graph only when access really depends on hundreds of changing groups. Then treat it as a cached PIP (policy information point, a source of facts for decisions), not a call on each request.

#### Follow-up question and quick answer

> **Follow-up:** You move an adjuster's group into the approver role. When does it take effect?
>
> **Quick answer:** When the next token is issued, so allow up to 60–90 minutes, the default access token lifetime. To force it, cancel the user's sessions so the client must sign in again. Plan role changes with that delay in mind.

> 🔗 **Go deeper:** [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Q168. Oversized SSO cookies and group overage 400s](#sa-m04/h-q168-oversized-sso-cookies-and-group-overage-400s)

### Q870. Tenant-specific group IDs in a SaaS ERP

> **Scenario.** A business software service checks Entra group IDs from its own tenant in code. It worked in the trial, but every new customer's users get 403 errors on day one, and engineers fix IDs per customer by hand. What is the design mistake, and how do app roles and mapping per tenant fix it?

> **The idea:** A group ID belongs to one tenant. Use **app roles** in code, and let each customer map their own groups to them.

#### Architectural answer

**1. Root cause / core challenge**

A group object ID names an object in **one** tenant's directory. The trial ran in the vendor's own tenant, so the fixed IDs matched. A customer's "Finance Approvers" group is a different object with a different ID, and maybe a different name.

Learn says clearly: an app that authorises on groups "will break in the next tenant", while app roles remain safe.

The hand fixes make it worse:

- Every new customer means a code change and a deployment.
- The ID list grows into a mix of many tenants, with no `tid` recorded.
- Nobody on the customer's side can see or change who has which access.

**How to prove it:**

- A customer user's token has a different `tid` from the vendor's.
- Its `groups` values match none of the fixed IDs.
- `git log` on the authorisation file shows one commit for each customer.

**2. Production architectural fix**

1. **Define app roles on the multi-tenant app registration.** Use stable `value` names such as `Erp.Admin`, `Ap.Clerk`, `Ap.Approver` and `Gl.Reader`. When a customer admin consents, Entra creates a service principal in their tenant, and the roles appear on it.

```json
"appRoles": [
  { "allowedMemberTypes": ["User"], "displayName": "AP approver",
    "value": "Ap.Approver", "description": "Approve supplier invoices",
    "isEnabled": true, "id": "<new GUID>" }
]
```

2. **Let the customer do the assigning.** During sign-up:
   - The customer admin gives admin consent.
   - They assign **their own** users or groups to the roles under **Enterprise apps > Users and groups**. Assigning groups needs P1 or P2, and nested membership is not followed.
   - They turn on **Assignment required**. Then users with no role cannot get tokens at all.
3. **Authorise on `roles`, separate data by `tid`.**
   - Policies (access rules) check the `roles` claim.
   - Every data read or write is keyed by `tid` plus `oid`.
   - The issuer check ties `iss` to `tid`, and to a list of signed-up tenants.
4. **Add a mapping table for each tenant where roles are not enough.** Some customers want their own rules, such as approval limits for each cost centre.
   - Keep a table of `(tid, group object ID) → ERP permission set`. Show it on a screen for the customer's admin.
   - Key it by object ID, **never by display name**. Names are not unique. That is why Entra sends cloud group names only for groups assigned to the app.
   - Send the customer's groups as **groups assigned to the application**, to stay under the overage limit.
   - An app can define at most 700 app roles and scopes together. So roles hold the stable categories, and the table holds the details for each customer.
5. **Move the trial customers over.** Turn each hand-added ID into a role assignment or a mapping row in the right tenant. Then delete the fixed IDs.
6. **Guardrails.**
   - A CI rule fails the build when authorisation code contains a fixed GUID.
   - The sign-up checklist checks for at least one `Erp.Admin` assignment before go-live.
   - On day one, alert when one `tid` has many 403 errors.

```mermaid
flowchart LR
  REG["App registration<br/>vendor tenant, app roles"] --> SPA["Service principal<br/>customer A"]
  REG --> SPB["Service principal<br/>customer B"]
  SPA --> TA["Token: tid A,<br/>roles Ap.Approver"]
  SPB --> TB["Token: tid B,<br/>roles Gl.Reader"]
  TA --> ERP["ERP policy:<br/>roles plus tid"]
  TB --> ERP
  ERP --> MAP["Per-tenant mapping<br/>tid and group ID"]
```

**3. Key trade-offs**

- **App roles only** need no code for each customer, and the customer controls assignments. But you own the list of roles, so a change to it is a release. Customers also lose nested groups.
- **The mapping table** gives flexibility for each customer. The cost is an admin screen, audit records, and the risk of group overage if customers map hundreds of groups.
- **Assignment required** blocks users who should not be there. But a forgotten assignment becomes a support ticket at go-live. Add it to the sign-up steps.
- **Graph lookups in each customer tenant** would need wide directory permissions in every tenant. Avoid them unless the product really needs live directory data.

#### Follow-up question and quick answer

> **Follow-up:** A customer leaves, and later comes back with a new tenant after a merger. What breaks?
>
> **Quick answer:** Everything keyed by the old `tid` and `oid`: data, mappings and role assignments. Treat it as a tenant move, with a clear map from old to new `tid` and users, run by the vendor and approved by the customer. Never match users automatically on UPN or email.

> 🔗 **Go deeper:** [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [1. App roles and scopes on the API registration](#sec-entra-authz/h-1-app-roles-and-scopes-on-the-api-registration) · [Template 2: multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist)

### Q871. Social sign-up takes over accounts linked by email

> **Scenario.** A clothing shop on Microsoft Entra External ID links social and local accounts by the email claim. An attacker registers a customer's email at a social provider that does not check email. They then enter the customer's account with saved cards. Which claim should identify a user, and how do you link accounts safely?

> **The idea:** An email claim doesn't prove who owns the mailbox. Identify users by the issuer and its user ID.

#### Architectural answer

**1. Root cause / core challenge**

External ID did its job. The social sign-up created a **new user object** in the external tenant (the tenant for customers). It had its own `oid`, and an entry for the social login in its `identities` list. Then the shop's own code joined that new identity to the old customer, because the `email` claims matched.

The email claim does not prove who controls the mailbox:

- **OpenID Connect Core, section 5.7:** `iss` plus `sub` (the issuer and its user ID) is the only unique ID you can rely on. Email "MUST NOT" be used as one. An issuer may give the same address to a different user later.
- **Microsoft identity platform:** the `email` claim "isn't guaranteed to be correct" and can change. So never use it for authorisation.
- **`xms_edov`** (a claim meaning the email domain owner is verified): the docs say Facebook and SAML/WS-Fed accounts **do not** have verified domains.
- **Custom OIDC providers:** External ID needs `email_verified` = true to create the account. But that is only the social provider's own claim, and a careless provider can still send it.

This is a known kind of account takeover. The attacker never touches the victim's password.

**How to prove it:**

- **Duplicate users:** in Graph, find addresses used by more than one user object, where one has a social login.
- **App links:** in the app database, find customers linked to more than one `oid`.
- **Quick takeovers:** look for a link made within minutes of creating the second identity, followed by card use or an address change.

```mermaid
sequenceDiagram
  participant U as Customer
  participant A as Retail app
  participant X as External ID
  U->>A: sign in with existing account
  A->>X: authorise, MFA or email OTP
  X-->>A: ID token, oid A
  U->>A: connect social account
  A->>X: second authorise, state bound to session
  X-->>A: ID token, oid B
  A->>A: link oid B to customer of oid A, notify by email
```

**2. Production architectural fix**

1. **Limit the harm.**
   - Turn off automatic linking by email today, with a feature flag (on/off setting).
   - For every link made by email, cancel sessions and refresh tokens. Require a step-up (extra proof) before any saved card is used.
   - Treat it as a fraud incident and tell affected customers.
2. **Key every customer on the token's stable ID.**
   - The External ID tenant issues the token, so the key is `tid` plus `oid`. Keep a table from (`tid`, `oid`) to `customer_id`.
   - Each social identity is an `identities` entry (`issuer`, `issuerAssignedId`). That pair must be unique in the tenant.
   - Email stays only as contact data.
3. **Link only after the person proves control of both accounts** (see the diagram).
   - The customer first signs in to the existing account, with password plus MFA or an email OTP (one-time passcode).
   - From account settings, they start a second sign-in with the social provider. Tie the `state` and nonce to the current session.
   - The backend checks that `oid` B is not already linked. It records the link and emails the account's address.
4. **Handle matches without linking.** A social sign-up may use an existing customer's email. Then change nothing on the old account. Show a neutral message: "sign in to your existing account to connect this one". It must not reveal whether an account exists.
5. **Link automatically only with a trusted, verified signal.**
   - Keep a list of allowed issuers that really control the address.
   - One example is an Entra tenant whose token has `xms_edov` = true. Check that your external tenant sends it.
   - Even then, require an OTP sent to the mailbox before you link any account with saved payment methods.
6. **Guardrails:**
   - Require step-up MFA before using a saved card, changing the delivery address or adding a payee. Check which MFA methods External ID supports now.
   - Alert on "identity linked, new address, order" within 24 hours.
   - Add a CI test: a token with a matching email but an unknown `oid` must never match an existing customer.

**3. Key trade-offs**

- **Linking by hand** makes things a bit harder. Some customers will have two accounts and will call support.
- **Automatic linking on verified email** is smoother. But you then trust every listed issuer's checks forever. One weak issuer opens the hole again.
- **Step-up at checkout** loses some sales. Use it only on risk signs (new device, new identity, new address), not every time.
- **Changing the key** means moving data in orders and loyalty records. Run both keys side by side.

#### Follow-up question and quick answer

> **Follow-up:** You stopped automatic linking, and now customers have two accounts. How do you merge them safely?
>
> **Quick answer:** Offer a merge that the customer does alone, after a new sign-in to both accounts in one session. Move orders and points to the account you keep, and ask for the card security code before a saved card is used again. Then disable the other user object and record the merge.

> 🔗 **Go deeper:** [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) · [Hard boundaries and security traps](#sec-entra-authz/h-hard-boundaries-and-security-traps) · [Template 4: the claims contract for a new API](#sec-tokens/h-template-4-the-claims-contract-for-a-new-api)

### Q872. Approval limits that role attributes cannot express

> **Scenario.** A buying software company has `[Authorize(Roles = "...")]` on 900 endpoints. A new rule lets approvers approve only up to their limit, never their own requests, and only for their cost centre. Nobody can express it. How do you move to policy-based and resource-based checks, and where do the checks live?

> **The idea:** A role says what kind of user you are. Rules about a particular item must be checked after loading that item.

#### Architectural answer

**1. Root cause / core challenge**

A role attribute answers one question: is the caller an approver? The new rule asks another one: may **this** caller approve **this** request? That needs three facts that a role cannot hold:

- the request's amount, requester and cost centre;
- the approver's own limit;
- the approver's cost centres.

ASP.NET Core checks attributes before it reads the request data and before any code loads the item. So `[Authorize]` can never see the purchase request. Learn calls the other method **imperative authorisation** (checking in code, after you load the item).

If you put these facts into roles, you get role explosion (far too many roles). If you write the rule in 900 controllers, it is spread everywhere.

A second problem: controllers are not the only way in. Bulk approve, approve-by-email links, imports and message handlers all change approval state. None of them has the attribute.

**How to prove it:**

- **List the attributes:** count the different role names, and the endpoints for each name.
- **Find every writer:** list every code path that writes `ApprovalStatus`.
- **Measure rule breaks today:** search for approvals where the approver is the requester, the amount is over the approver's limit, or the cost centres differ.

**2. Production architectural fix**

1. **A first step that changes no behaviour.**
   - Set a **fallback policy** that requires a signed-in user. Then new endpoints are protected by default.
   - Use an automatic code change (codemod) to turn each role name into a named policy (`[Authorize(Policy = "Approver")]`) with the same meaning. Now each rule is changed in one place.
2. **A rule that uses the item itself (resource-based).** You write a requirement and a handler. The handler receives the loaded request. It gets the limits from a data source through dependency injection.

```csharp
// API names checked against Learn; domain types are illustrative
public sealed class ApproveRequirement : IAuthorizationRequirement { }

public sealed class ApproveHandler(IApproverProfiles profiles)
    : AuthorizationHandler<ApproveRequirement, PurchaseRequest>
{
    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext ctx, ApproveRequirement req, PurchaseRequest pr)
    {
        var me = UserKey.From(ctx.User);              // tid + oid, never name
        if (pr.RequesterKey == me) { ctx.Fail(); return; }  // hard deny
        var p = await profiles.GetAsync(me);          // limit, cost centres
        if (p is null || !p.CostCentres.Contains(pr.CostCentre)) return;
        if (pr.AmountInBase <= p.LimitInBase) ctx.Succeed(req);
    }
}
// Program.cs
// builder.Services.AddAuthorizationBuilder()
//   .AddPolicy("CanApprove", p => p.Requirements.Add(new ApproveRequirement()));
// builder.Services.AddScoped<IAuthorizationHandler, ApproveHandler>();
```

   `context.Fail()` makes sure the answer is deny, even if another handler succeeds. Handlers run in any order, so never depend on the order. Make the handler scoped (one for each request), because it depends on a scoped data store.

3. **Where the checks live.**
   - Controllers keep the broad policy (is the caller an approver at all).
   - The **application service** that handles the `ApproveRequest` command is the single gate. It loads the request and calls `AuthorizeAsync(user, request, "CanApprove")`.
   - The API, the bulk endpoint, the email link and the queue handler all go through it.
   - The domain object also enforces the rule: `Approve(approverKey)` throws an error on self-approval. That is a second layer of defence, not the main check.
   - For requests outside the caller's cost centres, return 404, not 403. Then the API does not reveal that they exist.
4. **Keep limits as real data.**
   - Take limits from the finance system, with start dates. Cache them for seconds, not hours.
   - Write the limit version and the policy version into the approval audit record.
5. **Move over in shadow mode** (the new check runs but does not block).
   - For two weeks, run the handler next to the old roles. Log every difference, but do not enforce it.
   - Then enforce one group of endpoints at a time, behind a feature flag.
6. **Test it.**
   - Handler tests from a table of cases: at the limit, one unit over, self, wrong cost centre, delegated approver.
   - A test that calls every endpoint that changes data.
   - An architecture test that fails the build if an endpoint has no policy, or if `Approve` is called outside the service.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Policies and resource handlers inside the app | Typed, testable, fast | Rules change only with app releases |
| External PDP (policy decision point, a service that decides; for example OPA) | One rule set across services | A network step and a new way to fail. Decide to fail closed |
| Checks in the application service | Every path is covered | Controllers no longer show the full picture |
| Limits read live | Never out of date | A lookup on every approval. Cache briefly |

#### Follow-up question and quick answer

> **Follow-up:** The approver's inbox must list only requests they may approve. Do you call `AuthorizeAsync` for every row?
>
> **Quick answer:** No, that means one lookup for each row and it breaks paging. Write the same rule as a query filter (my cost centres, amount up to my limit, requester is not me) from one shared definition. Keep the handler as the final check on Approve. Add a test with many random inputs that the filter and the handler agree.

> 🔗 **Go deeper:** [4. A resource-based authorisation handler (the PDP)](#sec-entra-authz/h-4-a-resource-based-authorisation-handler-the-pdp) · [Where decisions are made: PEP, PDP, PIP and PAP](#sec-entra-authz/h-where-decisions-are-made-pep-pdp-pip-and-pap) · [Q238. Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings)

### Q873. Role explosion at a bank, RBAC plus ABAC

> **Scenario.** A retail bank has 4,200 roles for 9,000 staff, one per mix of branch, product and approval limit. A new joiner waits five days for access, and audit cannot say why anyone has a role. Do you move to ABAC, cut down RBAC or combine them? How do you move step by step?

> **The idea:** Making a role for every combination of facts multiplies roles. Keep facts as attributes and let rules combine them.

#### Architectural answer

**1. Root cause / core challenge**

The bank uses RBAC (role-based access control) to store **attributes** (facts about people and things). Each role is one combination of them. For example, 140 branches × 6 products × 5 limit bands = 4,200 roles (illustrative). Every new branch adds 30 roles. Nothing links a role back to the fact that justified it.

Three problems follow:

- **New joiners wait**, because each role needs its own manual request and approval.
- **Movers collect roles.** Nothing removes the old branch's roles when someone moves.
- **Audit cannot answer "why".** The real reason ("lending officer at branch 042, certified for mortgages") is in HR, not in the role.

Pure ABAC (attribute-based access control) is not the answer either. Auditors and managers think in duties ("credit approver"). Segregation of duties rules (one person must not do both steps) are written for duties.

**How to prove it:**

- **Study the roles:** split each role name into its parts. Count roles with two or fewer members.
- **Movers:** measure how many users hold roles for a branch that is not their HR branch.
- **Joiner delay:** measure the time from the HR hire date to the first successful sign-in to each main app.

**2. Production architectural fix**

**Combine them.** Use RBAC for broad duties and ABAC for the detailed facts.

1. **Cut roles down to duties.** Turn the 4,200 roles into a few dozen job roles, such as Teller, Lending Officer, Credit Approver and Branch Manager. Publish them as Entra **app roles**, so they arrive in the `roles` claim.
2. **Name one trusted source for each attribute:**
   - **HR:** branch, cost centre and grade. They flow into Entra through HR-driven provisioning (account set-up from HR data).
   - **Certification register:** product certifications.
   - **Credit limit register:** approval limits.
3. **Check attributes at run time, in a policy decision point.** The rule reads like `role == CreditApprover AND user.branch == loan.branch AND loan.amount <= user.limit AND loan.product in user.products`.
   - Put the PDP inside the app or in a shared policy service. Fetch limits from the register (the PIP, policy information point), not from the token. A limit in a token stays old for the token's whole lifetime.
   - Note that Entra **custom security attributes are not sent in JWT or SAML tokens**. They are used only in Azure ABAC conditions. If an attribute must be in the token, use a directory extension attribute.
4. **Automate joiners, movers and leavers.**
   - In Entra ID Governance, create **access packages with automatic assignment policies**. They add and remove access as attributes change. They allow up to 15,000 identities for each policy, and an optional grace period after someone no longer matches.
   - Add **lifecycle workflows** for joiner and leaver tasks.
   - Don't build rules on `memberOf`. From 3 November 2026, automatic assignment policies that use it are quarantined (paused).
   - Both features need Entra ID Governance or Entra Suite licences.

```text
Auto-assignment rule, shape only:
(user.jobTitle -eq "Credit Approver")
  -and (user.employeeType -eq "Employee")
```

5. **Keep exceptions visible.** Anything that does not fit a rule becomes an access package with an end date and an approver. Quarterly access reviews cover only these exceptions.
6. **Move step by step, one app at a time:**
   - **Shadow check.** Work out the attribute decision next to the old role check, and log every difference.
   - **Old allows, new denies:** usually left-over access from a move. Review it and remove it.
   - **Old denies, new allows:** missing attributes or rule bugs. Fix them before you switch.
   - **Switch** when all differences are explained. Remove an old role once nobody has used it to sign in for 30 days (illustrative).

**3. Key trade-offs**

| Option | Works when | Breaks when |
|---|---|---|
| Only reduce RBAC roles | Few factors, stable organisation | Every new branch or product multiplies roles |
| Pure ABAC | Attribute sources are clean and trusted | Auditors need answers about duties. Segregation of duties is hard to write |
| RBAC duties plus ABAC facts | Duties are stable and the facts change | HR data is poor, because every data error becomes an access error |

With the combined model, the risk moves to **data quality**. Pay for HR data cleaning before the switch. A wrong branch code now gives access to the wrong branch.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks who could approve a loan above the top limit band at branch 042 on 3 March. How do you answer with ABAC?
>
> **Quick answer:** Keep dated versions of both the policies and the attribute values, and log every decision with its inputs. Then run the policy of that date against the saved attribute values. Without saved versions, ABAC can say who can approve today, but not who could then.

> 🔗 **Go deeper:** [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac) · [RBAC, ABAC or ReBAC: the chooser](#sec-cheatsheet/h-rbac-abac-or-rebac-the-chooser) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q874. Retagging blobs to escalate ABAC read access

> **Scenario.** A data platform uses Azure ABAC conditions on blob index tags, so each customer's analysts read only their files. A security test shows anyone who can write index tags can retag another customer's blobs and read them. Where is the path to more rights, and how do you separate setting tags from getting access by them?

> **The idea:** If a label grants access, the right to change the label is the right to access. Control both.

#### Architectural answer

**1. Root cause / core challenge**

The read rule compares the analyst's custom security attribute with the blob's `tenant` index tag (a searchable label on a file). So the tag **gives access**. Anyone who can write the tag can give themselves access.

Who can write tags:

- **Storage Blob Data Owner.** Its data action is `blobs/*`, which includes `Microsoft.Storage/storageAccounts/blobServices/containers/blobs/tags/write`.
- **Any custom role** that has that data action.
- **A SAS (signed access link) with the `t` permission, and Shared Key callers.** Role conditions are not checked for these at all.

Storage Blob Data Contributor does not have `tags/write`. But it can create or replace blobs with an `x-ms-tags` header (the `Blob.Write.WithTagHeaders` sub-action). So it can label data into another tenant.

`Set Blob Tags` needs no read permission. It also does not change the blob's last-changed time or eTag (version marker). So the retag is quiet. Learn's ABAC security advice says exactly this: if conditions use index tags, you must protect the tags.

Two more gaps:

- **Inherited assignments.** A condition sits on one role assignment. A data role with no condition at the resource group or subscription goes around it.
- **Hierarchical namespace (HNS: real folders).** On HNS accounts, ACLs (access lists on files and folders) go around conditions. Request tag attributes are also not available.

**How to prove it:**

- In `StorageBlobLogs`, find `SetBlobTags` followed by `GetBlob` on the same blob by the same caller.
- List every role assignment that includes `tags/write`, at every scope (level).
- Check `allowSharedKeyAccess` on the account.

**2. Production architectural fix**

1. **Limit the harm.**
   - Remove `tags/write` from analysts.
   - Restore tags from the logs and from the data loading list (manifest).
   - Turn off Shared Key. This also ends account and service SAS. User delegation SAS still follows conditions.
   - Treat every retag-then-read pair as a data breach.
2. **Build the tenant border into the structure, not into something writable.**
   - Use one container for each tenant, or one account for each large tenant.
   - Limit role assignments to that container, or add a condition on the container name.
   - Nobody with data rights can rename a container. So no data attribute decides which tenant it is.
3. **Use tags only to classify data inside one tenant**, such as `sensitivity`. Then a wrong retag can only move data inside that tenant's own border.
4. **Keep setting attributes apart from getting access by them:**
   - **Analysts** get Storage Blob Data Reader with the read condition only: no write, no tags.
   - **The loading managed identity** is the only one that sets tags. Give it a custom role with `blobs/write`, `add/action` and `tags/write`. Use `@Request` conditions, so tags must be set in the same write as the data. Learn recommends this, so there is no moment when data and tags disagree.
   - **Tenant data stewards** (data owners for one tenant) may retag, but only inside their own tenant (snippet).
   - **On the user side,** only the **Attribute Assignment Administrator**, limited to that attribute set, can change an analyst's tenant attribute. Global Administrator cannot by default. Put that role behind PIM (Privileged Identity Management: admin rights only when needed).

```text
Shape only - check the current docs
(
 ( !(ActionMatches{'Microsoft.Storage/storageAccounts/
     blobServices/containers/blobs/tags/write'}) )
 OR
 (
  @Request[...blobs/tags:tenant<$key_case_sensitive$>]
   StringEquals @Principal[Microsoft.Directory/
     CustomSecurityAttributes/Id:DataPlatform_Tenant]
  AND
  @Resource[...blobs/tags:tenant<$key_case_sensitive$>]
   StringEquals @Principal[Microsoft.Directory/
     CustomSecurityAttributes/Id:DataPlatform_Tenant]
 )
)
```

   Both the new and the existing `tenant` tag must equal the steward's own attribute. So nobody can claim untagged blobs or other tenants' blobs.

5. **Guardrails:**
   - An Azure Policy or a scheduled audit that flags any storage data role assignment with no condition, at any scope.
   - Alerts on `SetBlobTags` calls that change a `tenant` key.
   - Copy Blob does not copy tags, and each version and snapshot has its own. So set them on purpose on every write path.

**3. Key trade-offs**

- **A container for each tenant** is simple and easy to audit. But it means many more role assignments. Use a group for each tenant, and watch the subscription's limit on role assignments.
- **An account for each tenant** separates tenants best, with separate keys, networking and logs. It costs more to run. Keep it for regulated or large tenants.
- **Separation by tags only** is still attractive for analysis across tenants. Choose it only if a very small, watched set of pipelines can write tags.
- **Turning off Shared Key** breaks old tools. List them first.

#### Follow-up question and quick answer

> **Follow-up:** Both tenants' blobs are in one container, and the steward condition is in place. Can an analyst still read another tenant's blob?
>
> **Quick answer:** Not by retagging, but check every other assignment the analyst holds. A Reader role with no condition at the resource group, an old SAS or HNS ACLs would each go around the condition. That is why the border should be the container, with tags only as a second layer.

> 🔗 **Go deeper:** [6. Azure ABAC: receipt images readable only within the merchant](#sec-entra-authz/h-6-azure-abac-receipt-images-readable-only-within-the-merchant) · [Q845. ABAC GA masks data behind owner-rights views](#sa-m17/h-q845-abac-ga-masks-data-behind-owner-rights-views)

### Q875. Zanzibar ReBAC versus ACLs for 30 million documents

> **Scenario.** A legal team software checks document access with a repeating SQL query over folders, shares, groups and cases. At 30 million documents, access checks take 800 ms at p95 and list pages time out. Do you use a relationship-based (ReBAC) engine like Google's Zanzibar, copy into access lists or simplify into ABAC?

> **The idea:** Deciding "can this user see this item?" and "list everything they can see" are different problems. Design for both.

#### Architectural answer

**1. Root cause / core challenge**

The permissions form a **graph** (items connected by links): document to folder chain to case (matter). Users and nested groups get access at points in it. The SQL query is a recursive CTE (a query that repeats itself to follow links). It walks the graph on every request.

That means two different queries with different costs:

- **Check: "can user U see document D?"** This walks upward from D. It costs more with deeper folders, more shares at each level and more nested groups. The slow 800 ms p95 comes from the worst cases: long folder chains and groups inside groups.
- **List: "which of 30 million documents can U see?"** There is no index for this reverse question. Checking every row, or expanding everything U can reach, times out.

**How to prove it:**

- Run `EXPLAIN (ANALYZE, BUFFERS)` on slow checks, grouped by how deep the recursion goes.
- Chart folder depth, group nesting and visible documents for each user.

**2. Production architectural fix**

**The options, compared:**

- **Copied access lists (denormalised ACLs)**, a stored table of which user can see which document.
  - Reads are fast.
  - But sharing a folder of 2 million documents writes millions of rows.
  - Removing access is delayed while the copies are updated (the failure in Q335).
- **ABAC flattening** (put a matter id on each document and match it to the user's matters).
  - It is cheap for the common case.
  - But one-off shares, folder inheritance and ethical walls (rules that stop conflicts of interest) are **relationships**. Flattening loses them, or builds the graph again.
- **Zanzibar-style ReBAC** (relationship-based access control). Examples are OpenFGA (a CNCF incubating project) and SpiceDB (open source).
  - It stores relationship tuples (facts such as "user U is a member of matter M") and rules, and caches the graph walks.
  - Zanzibar's zookies (version tokens) stop an old cache from giving access just after it was removed (the "new enemy" problem).
  - SpiceDB has the same idea, called ZedTokens, with `at_least_as_fresh`.
  - OpenFGA has no such tokens yet (its docs say it is future work). It has a `HIGHER_CONSISTENCY` option for one query, which skips the cache.

**Recommendation: ReBAC for checks, plus a rough index for lists.**

1. **Model it** (shape only, in the style of the OpenFGA modelling language):

```text
type user
type group
  relations
    define member: [user, group#member]
type matter
  relations
    define team: [user, group#member]
type folder
  relations
    define parent: [folder]
    define matter: [matter]
    define viewer: [user, group#member]
      or viewer from parent or team from matter
type document
  relations
    define parent: [folder]
    define viewer: [user, group#member]
      or viewer from parent
```

   Lines are wrapped to fit. Check the current OpenFGA syntax.

2. **Move over behind the same API.**
   - Write tuples from SQL to both places, through a transactional outbox (a table of changes saved in the same transaction) or CDC (change data capture). Then load the old data.
   - Run the engine next to the CTE on live traffic and compare. Switch when there are no more differences.
   - After an access change, read fresh data. On SpiceDB, store the ZedToken on the document row and send it with `at_least_as_fresh`. On OpenFGA, use `HIGHER_CONSISTENCY` when the row's last access change is newer than the cache lifetime.
3. **Fix lists separately.** OpenFGA's own advice gives three patterns:
   - **ListObjects:** good for users who can see few objects (low thousands).
   - **Search, then check:** good for pages where most results are visible.
   - **A local index built from the change stream:** good for users who can see few items in a large set.

   Here, index each document with its **matter id plus the ids of groups that have access** (not each user). Filter by the user's matters and groups, which is a small set. Then check only the 50 rows on the page, to catch a late index and removed access.

```mermaid
flowchart LR
  APP["Document API"] -->|"check one doc"| ENG["ReBAC engine"]
  APP -->|"list page"| IDX["Search index<br/>matter and group ACL"]
  IDX -->|"top 50 candidates"| APP
  APP -->|"batch check 50"| ENG
  SQL["Azure Database for PostgreSQL"] -->|"outbox or CDC"| ENG
  ENG -->|"change stream"| IDX
```

4. **Guardrails:**
   - **Targets (SLOs):** check p95 under 20 ms, list p95 under 400 ms (both illustrative).
   - **Removing access:** measure the time from removal to "denied everywhere", and alert on it.
   - **Model tests:** known access cases run in CI.

**3. Key trade-offs**

| Option | Check speed | List | Removing access | Cost |
|---|---|---|---|---|
| Recursive SQL | Slow in worst cases | Times out | At once | Nothing new |
| Copied access lists | Fast | Fast | Late while copies update | Many extra writes |
| ABAC flattening | Fast | Fast | Fast | Loses shares and walls |
| ReBAC plus index | Fast, cached | Fast with a check after | Fresh reads after changes | A new critical service to run |

Choose ABAC only if shares are rare and ethical walls apply to whole matters.

#### Follow-up question and quick answer

> **Follow-up:** An ethical wall must block a lawyer from one matter, though a group for the whole firm gives access. How does ReBAC say that?
>
> **Quick answer:** Add an exclusion rule, such as `define viewer: (...) but not blocked`, with `blocked` facts written by the team that checks conflicts. Exclusions cost more to work out than simple "or" rules, so test the speed. The search index must also respect blocks, and an index match never skips the final check.

> 🔗 **Go deeper:** [5. A ReBAC check sketch (OpenFGA-style)](#sec-entra-authz/h-5-a-rebac-check-sketch-openfga-style) · [Q876. New enemy problem and consistency tokens](#sa-m18/h-q876-new-enemy-problem-and-consistency-tokens) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q876. New enemy problem and consistency tokens

> **Scenario.** A media company moves to a ReBAC service (access by relationships) with a permission cache in each region. A freelancer removed from a project could still open a script added minutes later. Which consistency guarantee was missing, and how do consistency tokens fix it without losing the cache?

> **The idea:** A permission check must not use an older view than the content. A **consistency token** says how fresh the check must be.

#### Architectural answer

**1. Root cause / core challenge**

This is the **"new enemy" problem** from Google's Zanzibar paper (USENIX ATC 2019). The paper gives two forms:

- **Order of changes ignored:** a user is removed from a folder. Then new content is added that gets the folder's ACL. A check that ignores the order of the two changes lets the removed user see the new content.
- **Old ACL on new content:** a check is made against a saved state from before the removal.

The regional cache did both.

- A check on `script:new#view@freelancer` splits into a smaller question: `project#member@freelancer`.
- That answer was cached before the removal. So it still said "true" minutes later.
- The script was new, but the cached smaller answer was not.

Engines cache smaller answers on purpose. OpenFGA's docs describe exactly this kind of Check subproblem cache.

The missing promise is this: **any check that can see the content must also see every ACL change made before that content**. Zanzibar calls this external consistency, plus reads that are "at least as fresh" as a given point.

**How to prove it:**

- Each check ran in "minimise latency" mode, from the cache.
- The version it used is older than the ZedToken returned when the removal was written.
- Run again with full consistency, the check denies.

```mermaid
sequenceDiagram
  participant A as Script service
  participant Z as ReBAC engine
  participant D as Scripts DB
  participant F as Freelancer
  A->>Z: delete project member freelancer
  A->>Z: write script parent project
  Z-->>A: ZedToken T2
  A->>D: save script with token T2
  F->>A: open script
  A->>Z: check view, at least as fresh as T2
  Z-->>A: denied, cache older than T2 skipped
```

**2. Production architectural fix**

1. **Limit the harm.** Empty the affected regional caches. Match every removal from the engine's change stream (SpiceDB's Watch API) against access logs, to find reads after a removal.
2. **On writes, store the token with the content.**
   - Every change to content, or to who can reach it, writes the relationships first.
   - Then it saves the returned ZedToken in the same database transaction as the content row.
   - SpiceDB's docs say to update the stored token when the item is created, deleted or changed, or when access to it is added or removed.
   - For folders and projects, also keep the parent's token. Then a change of project members sets a new minimum for every script in it.
3. **On reads, send the token with the check.** Ask for `at_least_as_fresh` with the newer of the script's token and the project's token. The engine uses any cached answer that is at least that new, and works out the rest again. Most scripts have not changed recently, so most checks still use the cache.

```python
# shape only - check the current authzed client docs
floor = newest(script.zedtoken, project.zedtoken)
resp = client.CheckPermission(CheckPermissionRequest(
    resource=ObjectReference(object_type="script", object_id=script.id),
    permission="view",
    subject=SubjectReference(object=ObjectReference(
        object_type="user", object_id=user_id)),
    consistency=Consistency(at_least_as_fresh=ZedToken(token=floor)),
))
```

4. **Include the version in the key of any app cache.** A gateway cache keyed only by (user, resource, permission) brings the bug back. Store the version with each entry. Use the entry only if its version is at least the required token. Treat removing entries after Watch events as a second layer of defence.
5. **Know your database.** SpiceDB's `fully_consistent` skips caches. On CockroachDB it does not guarantee that you read your own write. Its docs say to use `at_least_as_fresh` with a ZedToken there instead.
6. **On OpenFGA,** there are no tokens like zookies yet. Its docs call them future work. Instead, use `HIGHER_CONSISTENCY`, which skips the cache, only when the item or its parent changed within the cache lifetime. Its docs suggest choosing the mode at run time, using a last-changed time.
7. **Guardrail:** an automatic test removes a user, adds a script, and checks from the other region within a second. It expects a deny.

**3. Key trade-offs**

| Option | Cost | When |
|---|---|---|
| Tokens stored with content | One database column plus care on every write | Default for documents and scripts |
| Full consistency everywhere | No cache, more delay and database load | Rare admin screens only |
| Version time windows (SpiceDB calls it revision quantisation; default is a few seconds, check your version) | Bigger windows mean more cache hits but older data | Tune with load tests |
| Removing cache entries from Watch events only | Fast, but late events still leave a gap | Never as the only control |

#### Follow-up question and quick answer

> **Follow-up:** A list page shows 500 scripts. Do you send 500 tokens?
>
> **Quick answer:** No. Use one token as the minimum for a bulk check or lookup call: the project's token, or the newest token on the page. A script changed more recently has a newer token of its own, so take the newest one. The cost is one fresh enough view for each page, not one for each row.

> 🔗 **Go deeper:** [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac) · [A ReBAC check sketch (OpenFGA-style)](#sec-entra-authz/h-5-a-rebac-check-sketch-openfga-style) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q877. Local policy evaluation and per-decision failure modes

> **Scenario.** A delivery platform moved every access decision to one central decision point. When it was slow for 12 minutes, 70 services refused requests (failed closed) and depots stopped scanning parcels. How do you redesign rule sharing, local checking, and allow or refuse on failure for each decision type?

> **The idea:** One place can write the rules while many places check them. Choose for each decision whether failure means allow or refuse.

#### Architectural answer

**1. Root cause / core challenge**

Putting **rule writing** in one place was right. Putting **rule checking** in one place made every request depend on one network call. Then none of the 70 services could be more available than that one point.

Each service also had one failure mode, "deny", for every decision. So a parcel scan was treated exactly like a refund.

There are three hidden links:

- **Slow became down.** Envoy's `ext_authz` (external authorisation) gRPC client gives up after 200 ms by default. A slow decision service that answers in 300 ms is, to the caller, down.
- **Retries made the outage bigger.** 70 services retrying a slow decision service (PDP) add load just when it struggles.
- **One failure rule for everything.** A scan is safe to repeat, does little harm and is checked later. A payment cannot be undone. Both had the same failure rule.

**How to prove it:** for the 12 minutes, plot PDP p99 against `ext_authz` timeouts and 403 errors for each service. Count retries for each original request.

**2. Production architectural fix**

1. **Check locally.**
   - Run the rule engine next to each service: an OPA (Open Policy Agent) sidecar or DaemonSet (one copy on each server), or a library inside the app.
   - Cedar is one library option: a Rust package with an Apache-2.0 licence. It denies by default, and any `forbid` beats a `permit`.
   - Decisions become a call inside the app or on the same machine.
   - The central service now only **manages and sends out** the rules. It is not on the request path.
2. **Send rules and data as signed, numbered packages (bundles).**
   - OPA checks a JWT in `.signatures.json` against set keys. It turns a bundle on only if the check passes. Otherwise the old bundle stays on. That is your last good copy.
   - Set `persist: true`, so a restarted pod loads the last bundle from disk while the bundle server is down.
   - Make the pod's ready check use `/health?bundles`. It returns 500 until every set bundle is on. So a pod never serves without rules.
   - Put a `revision` (version) in each manifest.
   - Delta bundles (only the changes) cannot be signed and are not saved to disk. Use them only for fast-changing, low-risk data.

```yaml
# shape only - check the current OPA docs
bundles:
  depot-authz:
    service: policy-cdn
    resource: bundles/depot-authz.tar.gz
    persist: true
    polling: { min_delay_seconds: 30, max_delay_seconds: 60 }
    signing: { keyid: ci-policy-signer }
keys:
  ci-policy-signer: { key: "<public key from Key Vault>" }
decision_logs: { console: false, service: audit-sink }
```

3. **Sort every decision into a class. Give each class an age limit for old rules and a failure mode:**

| Class | Example | If rules or data are too old, or the engine is unhealthy |
|---|---|---|
| Keep work going | Scan parcel, print label | Keep deciding with the last good copy for up to 24 hours (illustrative). Mark these decisions as degraded |
| Reading personal data | Open receiver's address | Use the last good copy for 1 hour (illustrative), then deny |
| Money, or cannot be undone | Refund, release payment | Deny with 503 as soon as the bundle is older than 15 minutes (illustrative) |
| Admin | Change depot roles | Always needs fresh rules. Otherwise deny |

   Fail-open (allow on failure) is never "allow everything". At most it means: allow this low-harm, reversible action for a signed-in scanner, record it, and review it later.

4. **Where a remote call stays,** set a timeout for each route that is shorter than the caller's time budget. Add a circuit breaker and a limited number of retries with random delays. Keep `failure_mode_allow` false, except on routes that must keep work going. There, `failure_mode_allow_header_add` marks the request so the service logs it as degraded.
5. **Audit.** Send OPA decision logs, with their `decision_id` and the bundle version, to a local buffer and then to Log Analytics. After an incident, run the degraded decisions again with the correct rules, and report any that differ.
6. **Guardrails.**
   - In CI, run `opa test` and replay yesterday's decision logs against every new bundle.
   - Release a bundle to a small group of depots first (canary).
   - In failure tests, stop the bundle server for an hour. Check that scans succeed and refunds return 503.

```mermaid
flowchart LR
  CI["Policy repo and CI<br/>test, sign, version"] --> CDN["Bundle store<br/>signed revisions"]
  CDN --> S1["Scan service<br/>local OPA, persisted bundle"]
  CDN --> S2["Payments service<br/>local OPA, strict freshness"]
  S1 --> LOG["Decision logs<br/>Log Analytics"]
  S2 --> LOG
```

**3. Key trade-offs**

- **Local checking** removes the dependency on each request. But removing someone's access now waits for the new bundle to arrive. Keep such critical data on a short refresh time, or look it up live.
- **Saved bundles** survive restarts but sit on disk. Never put secrets in them.
- **A failure mode for each class** adds design and test work. Every class needs an owner who approves its age limit.

#### Follow-up question and quick answer

> **Follow-up:** Rules are now spread across many places. How do you stop one bad bundle from breaking every depot at once?
>
> **Quick answer:** Only CI can sign bundles, after unit tests and a replay of recent decisions. Each version goes to a small group first, while you watch the change in deny rate. To go back, point the manifest at the previous signed version. Pods already hold it as their last good copy, so recovery takes one refresh period.

> 🔗 **Go deeper:** [Where decisions are made: PEP, PDP, PIP and PAP](#sec-entra-authz/h-where-decisions-are-made-pep-pdp-pip-and-pap) · [Q238. Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings) · [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open)

## Microsoft Entra ID controls: Conditional Access, token protection, consent and break-glass (Q878–Q884)

These cases are about the rules around sign-in in Microsoft Entra ID. They include emergency access for when a rule goes wrong.

### Q878. Device code phishing and meeting-room exceptions

> **Scenario.** Staff at a law firm get Teams messages with device codes and a "verify your mailbox" link, and three mailboxes are taken over despite MFA. Why did MFA not help? How do you restrict the device code flow with Conditional Access without breaking 400 meeting room devices that need it?

> **The idea:** In the device code flow, whoever started the request gets the tokens. MFA by the victim doesn't stop that.

#### Architectural answer

**1. Root cause / core challenge**

The device authorisation grant (RFC 8628, device code flow) splits sign-in across two devices. The device that asks for the code is the one that receives the tokens.

- The attacker starts the flow with a real public client and sends the victim the user code.
- The victim types it on the **real** Microsoft page and completes MFA.
- The attacker's program, which is waiting, then receives the access and refresh tokens.

MFA worked as designed. It proved who the victim is, on the real domain. Even a passkey (sign-in with a key on your device) does not help, because the address check passes on a real Microsoft page. The weakness is **approving a session that someone else started**, not weak sign-in.

Microsoft Threat Intelligence reported this pattern in February 2025 (Storm-2372). That campaign first built trust through messaging apps, then sent fake Teams invites. Microsoft later reported that the attacker switched to the Microsoft Authentication Broker client ID.

The attacker then registered their own device and got a Primary Refresh Token (the device's main sign-in token). So cancelling a session may not end it.

**How to prove it:**

- For the three users, filter the sign-in logs by **authentication protocol = device code**.
- Expect a successful sign-in whose IP and location differ from the session that later reads the mail.
- In the audit logs for the same time, check for new device registrations, new sign-in methods and new inbox rules.

**2. Production architectural fix**

1. **Limit the harm now (defence steps only):**
   - Cancel sessions (`revokeSignInSessions`) for the three users.
   - Delete any device the attacker registered, any sign-in methods it added, and any forwarding or inbox rules.
   - Use the mailbox audit records to find what was read.
   - Search for other victims:

```kusto
// shape only - check the current SigninLogs schema
SigninLogs
| where TimeGenerated > ago(30d)
| where AuthenticationProtocol =~ "deviceCode" and ResultType == 0
| summarize n=count(), ips=make_set(IPAddress, 10)
    by UserPrincipalName, AppDisplayName
| order by n desc
```

2. **List the real uses.** Run the same query over 30 days. It should show the 400 room accounts and little else. Learn recommends a report-only policy or the **authentication protocol** filter for exactly this. Also note any use of the Device Registration Service. Since September 2024, authentication flow policies that target **all resources** also apply to that service. So leave it out if you register devices with device code.
3. **Policy A: block device code for people.**
   - Users: all users, except the `EmergencyAccess` and `TeamsRooms-Resource` groups.
   - Target resources: all resources.
   - Condition: authentication flows, device code flow, plus authentication transfer.
   - Grant: block.
   - Run it in report-only mode for a week and check it with What If (a policy test tool). Then enforce it. Learn advises blocking device code flow wherever possible.
4. **Policy B: the room exception, done correctly.** Learn's own example for this condition is Android meeting room devices. Block device code everywhere, except for those devices in a set network location. For the group of room accounts:
   - allow device code only from the named locations where the devices, and the admins who sign them in, really are;
   - require a compliant device where the devices are managed in Intune.

   Teams device advice agrees:
   - use a separate policy for room (resource) accounts;
   - leave them out of all other policies;
   - get assurance equal to MFA from **a known network plus a compliant device**;
   - leave these accounts out of sign-in frequency, which would otherwise sign the rooms out.

   Use device filters (extension attributes on the device object) to target the room devices themselves.
5. **Make the exception smaller.** Use remote sign-in from the Teams admin centre (admins give verification codes, so no passwords are shared). Give room accounts nothing worth stealing.
6. **Block the way the trick arrives.** Limit Teams external chat to a list of allowed domains.
7. **Know the side effect.** A session that started with device code is **remembered** (protocol-tracked). Later token refreshes on any flow can be blocked. Learn's troubleshooting page describes this, with error `AADSTS530036`. Tell the help desk.

**3. Key trade-offs**

- **Blocking for everyone except rooms** stops this type of attack. But command-line tools that use device code stop working. Move them to browser or broker sign-in, or add a named exception group with an end date.
- **Room exceptions limited by location** depend on correct named locations. If a guest Wi-Fi range is in the location by mistake, the gap opens again.
- **Lists of allowed external domains** make work with new clients harder. Use a request process, not open access.

#### Follow-up question and quick answer

> **Follow-up:** Would requiring phishing-resistant MFA for all users have stopped this?
>
> **Quick answer:** No, the victim signs in on the real Microsoft address, so a passkey works as intended and the tokens still go to the attacker. Only blocking the flow, or tying the session to a managed device the attacker does not control, closes it. Phishing-resistant MFA still matters against kits that sit in the middle.

> 🔗 **Go deeper:** [Device code: sign in on another device](#sec-oauth-flows/h-device-code-sign-in-on-another-device) · [Lock down device code and implicit with policy and scripts](#sec-oauth-flows/h-7-lock-down-device-code-and-implicit-with-policy-and-scripts) · [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine)

### Q879. Conditional Access lockout and break-glass design

> **Scenario.** On Friday night, a new Conditional Access policy requires a compliant device for all users and apps. It locks out all 30 administrators of a freight company. The emergency (break-glass) accounts were included too, and their FIDO2 security keys are in a closed office's safe. How do you recover, and how should emergency access be designed?

> **The idea:** A policy that covers everyone also covers administrators and emergency accounts. Keep a tested way in outside it.

#### Architectural answer

**1. Root cause / core challenge**

The policy was correct for staff. But it reached everything, with no exceptions. "All users, all resources, require compliant device" also covers:

- the admin portals;
- the administrators, who use browsers or computers that are not managed in Intune;
- the emergency accounts.

Microsoft's emergency access advice is clear. Leave emergency accounts out of any Conditional Access policy that blocks or limits sign-in. A compliant device or MFA rule "might" make the account unusable in exactly the emergency it is for. Report-only policies need no exception.

The second failure was physical. Learn says to keep the credentials in fireproof safes "in secure, separate locations". Both keys were in one building that was closed.

**How to prove it:**

- Sign-in logs for each admin show failure `53003` (blocked by Conditional Access), with the new policy as the one that blocked.
- The audit log shows who turned it on and when. It also shows it went straight to "On", with no report-only phase.

**2. Production architectural fix**

**Recover tonight, in this order:**

1. **Use a workload identity, if one exists.** Policies assigned to users do not apply to service principals. If you manage Conditional Access as code, the pipeline's identity has `Policy.ReadWrite.ConditionalAccess`. It can set the policy to report-only:

```http
# shape only - check the current Graph docs
PATCH https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies/{policy-id}
Content-Type: application/json

{ "state": "enabledForReportingButNotEnforced" }
```

2. **Find any compliant device.** A staff laptop managed in Intune meets the rule. One administrator can sign in through a supported browser on that laptop and set the policy to report-only.
3. **Get the keys.** Call building management or security to open the office. This is slow. And the policy still covers the emergency accounts, so use the keys on a compliant device.
4. **Microsoft support.** Learn documents no way to get round it yourself. Community answers say Microsoft's support and data protection teams can help after you prove you own the tenant, and it can take days. Open the case at the same time, and check your support contract.

**Then redesign:**

5. **Set up emergency accounts as Learn says:**
   - at least two cloud-only accounts on `*.onmicrosoft.com`, not federated or synced;
   - Global Administrator assigned as **permanent active** in PIM;
   - passkeys (FIDO2) as the sign-in method, or certificate-based sign-in if you already run PKI (a certificate system). Use a different method from normal admins;
   - not tied to any person's phone.

   You must have a strong method.
   - Azure requires MFA on the Azure portal and the Entra, Intune and Microsoft 365 admin centres.
   - Learn says this applies to break-glass accounts too, whatever Conditional Access exceptions they have. The time to delay Phase 1 ran only to 2025-09-30.
   - A break-glass account with only a password cannot do any admin work.
6. **Two keys for each account, in separate places.** For example, keep them at the head office and in a safe in a second depot. Use a sealed written procedure and require two people. Change the safe codes when a holder leaves.
7. **One `EmergencyAccess` group**, left out of every policy that blocks or limits sign-in. Add a CI check that fails any policy file without this exception.
8. **Watch and practise.** Learn suggests an Azure Monitor alert on any `SigninLogs` row for these account IDs, at severity 0 (the highest). Practise at least every 90 days, against the current set of policies.
9. **Rules for changing Conditional Access:**
   - every policy starts in report-only, with a What If run for an admin, a staff member, a guest and the emergency accounts;
   - widen it in stages: a test group, then a department, then everyone;
   - turn nothing on on Friday evenings;
   - each policy change is reviewed in a pull request;
   - leaving admin portals out of policies is not a fix. Admins need their own policy that requires phishing-resistant sign-in and a secure admin computer (privileged access workstation).

**3. Key trade-offs**

| Choice | Benefit | Risk to manage |
|---|---|---|
| Emergency accounts left out of all blocking policies | Always usable | A valuable target. Protect with passkeys, alerts and practice |
| Pipeline identity able to edit policies | Fast way to recover | It could also be used to take over. Use a federated credential, a protected branch and approvals |
| Keys at two sites | Still works if one site is closed | More key holding to audit |
| Release in stages | Small damage if wrong | Security improves more slowly |

#### Follow-up question and quick answer

> **Follow-up:** Why not give the emergency accounts their own policy that requires phishing-resistant MFA, instead of leaving them out?
>
> **Quick answer:** Learn treats any enforced limiting policy as a lockout risk, and the passkey is already phishing-resistant. The required MFA for admin portals still applies, because Azure enforces it, not Conditional Access. So leave the accounts out, and alert on every sign-in as the backup control.

> 🔗 **Go deeper:** [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents) · [Template 4: Conditional Access baseline (staff)](#sec-entra-authz/h-template-4-conditional-access-baseline-staff) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q880. Illicit consent grant survives password resets

> **Scenario.** An energy company finds that 200 staff agreed to let a "PDF signer" app read their mail, even while offline. Resetting passwords did not stop the attacker reading mail for three more weeks. Why not? How do you redesign user consent, admin approval of consent and app control?

> **The idea:** Consent gives an app its own access. Changing a user's password may not remove that access or the app's tokens.

#### Architectural answer

**1. Root cause / core challenge**

Users gave an attacker's multi-tenant app a delegated permission (`Mail.Read` plus `offline_access`). This is called illicit consent: people approve a harmful app. Two lasting things now existed:

- an **OAuth2 permission grant** on the app's service principal in your tenant;
- **refresh tokens** held by the attacker's app. The app is a confidential client.

Learn's table of refresh token cancellation shows that a **confidential client token "stays alive"** in these cases:

- the user changes their password;
- the user uses SSPR (self-service password reset);
- an admin resets the password in the Azure portal or the Entra admin centre.

Only a reset from the Microsoft 365 admin centre cancels it. Refresh tokens for confidential clients last 90 days and replace themselves on every use. So three weeks is nothing.

The Defender for Office 365 advice says it clearly. Normal fixes such as password resets or requiring MFA "aren't effective" against illicit consent. The app needs no password, and the attacker never sees an MFA prompt.

Why could 200 users do this? By default, users can consent to permissions that do not need admin consent. Learn gives mailbox access as its example of what users can consent to.

**How to prove it:**

- **Consent to application** events for the app in the Purview audit log.
- Non-interactive sign-ins (no user present) for its app ID, which continue after the resets.
- `MailItemsAccessed` records. These exist only if mailbox auditing was on before the attack.

**2. Production architectural fix**

1. **First cut access for the whole tenant.** Turn off sign-in on the service principal (`accountEnabled` false). That stops new tokens for every user at once.
2. **Remove the grants and cancel tokens:**

```powershell
# shape only - check the current Microsoft Graph PowerShell docs
$sp = Get-MgServicePrincipal -Filter "appId eq '<malicious-app-id>'"
Update-MgServicePrincipal -ServicePrincipalId $sp.Id -AccountEnabled:$false
$grants = Get-MgOauth2PermissionGrant -All -Filter "clientId eq '$($sp.Id)'"
$users = $grants.PrincipalId | Sort-Object -Unique
$grants | ForEach-Object { Remove-MgOauth2PermissionGrant -OAuth2PermissionGrantId $_.Id }
$users | ForEach-Object { Revoke-MgUserSignInSession -UserId $_ }
```

   Revoking sessions (or the admin action "Revoke sessions") cancels every refresh token, including confidential client ones. Keep the disabled service principal as evidence. If you delete it, a new consent can create it again.

3. **Measure the breach.**
   - Use `MailItemsAccessed` for each user, and the app's IP addresses from sign-in logs.
   - Treat it as a personal data incident that you may have to report.
   - Also check for email forwarding rules.
4. **Change the rules for user consent:**
   - Switch to **"Allow user consent for apps from verified publishers, for selected permissions"** (`microsoft-user-default-low`).
   - Mark only identity permissions as low impact, such as `openid`, `profile`, `email` and `User.Read`. Mail, files and anything for the whole tenant need an admin.
   - This change affects only future consent. Existing grants stay, so you still need the clean-up above.
5. **Turn on the admin consent workflow.** Then users can ask for an app and are not simply blocked.
   - Name the reviewers, set an expiry in days, and turn on email notices.
   - Being a reviewer gives no extra rights. Approval needs a role that can grant consent. Graph application permissions need a Global Administrator.
   - Write a review checklist: verified publisher, fewest permissions, business owner, data type.
6. **Use app governance in Defender for Cloud Apps:**
   - policies that alert on, or automatically disable: new apps asking for mail or file permissions, rarely used apps, apps with too many permissions, and unusual email access;
   - alerts go into Defender XDR (the security incident tool);
   - a weekly review of grants, as Defender advises for large tenants.
7. **Guardrail.** A Sentinel rule on **Consent to application** for any permission outside the low-impact list. Send it to the security operations centre within minutes.

**3. Key trade-offs**

- **Consent only for verified publishers** blocks some useful small tools. The admin consent workflow handles them, but takes reviewer time.
- **Turning off user consent completely** is simpler and safest. But every new app becomes a support ticket. Choose it where you have few apps.
- **Disable or delete the service principal?** Disabling keeps the evidence and blocks new consent. Deleting tidies up but allows a new consent.
- **App governance** needs Defender for Cloud Apps licences and tuning. Without tuning, its alerts become noise.

#### Follow-up question and quick answer

> **Follow-up:** You cancelled every refresh token. Is the attacker locked out at once?
>
> **Quick answer:** No new tokens are given, but an issued access token stays valid until it expires, unless both client and resource support continuous access evaluation. Exchange Online does, but the attacker's app almost certainly does not. Disabling the service principal first and cancelling sessions at once keeps that gap short.

> 🔗 **Go deeper:** [Consent: user consent, admin consent and the consent phish](#sec-entra-authz/h-consent-user-consent-admin-consent-and-the-consent-phish) · [Lock down consent and add a Conditional Access policy](#sec-entra-authz/h-8-lock-down-consent-and-add-a-conditional-access-policy-az-cli-and-graph) · [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens)

### Q881. Graph permission change across 300 tenants

> **Scenario.** A shared analytics service adds one Microsoft Graph application permission to its background app. The new feature fails with insufficient privileges in 300 customer tenants, and support learns every customer admin must consent again. How should you design and release permission changes for an app used by many tenants?

> **The idea:** Adding a permission to an app doesn't grant it in other tenants. Each admin must approve, so plan the release.

#### Architectural answer

**1. Root cause / core challenge**

The app registration is in your tenant. Each customer tenant has a **service principal** plus the permissions its admin approved. Learn says clearly that changing the requested permissions "doesn't automatically grant or revoke" access. Customers must consent to the new ones.

Application (app-only) permissions make it worse:

- They **always need a tenant administrator's consent**. No user prompt will ever appear, because a background app (daemon) has no user.
- A daemon gets its app-only token through the client credentials grant with `/.default`. That returns only what each tenant has already granted.

So your code was released on Monday. But in 300 tenants the token still has the old set of roles. Graph answers 403 with an "insufficient privileges" error. Nothing failed at sign-in, so nobody noticed until the feature ran.

**How to prove it:**

- In a test tool, decode one customer's app-only token. Compare the `roles` claim with the permission you added. The claim lists the app permissions granted in that tenant.
- In that customer's tenant, the enterprise app's **Permissions** tab shows the old permissions.
- Group the 403 errors by `tid`. The failing tenants are exactly those with no new consent.

**2. Production architectural fix**

1. **Stop the errors today.** Put the feature behind a setting for each tenant, off by default. Turn it off in every tenant whose token lacks the new role. Show the customer a clear "admin action needed" message, not a failure.
2. **Find out what each tenant allows.**
   - After each token refresh, read the `roles` claim and record what that tenant allows.
   - Microsoft says clients should not read access tokens, so the claim is only a hint.
   - The reliable signal is a 403 from Graph, which also turns the setting off.
3. **Give admins one click to approve.** Email the customer's admins and show a banner in the app with the admin consent address:
   `https://login.microsoftonline.com/{tenant-id}/v2.0/adminconsent?client_id=...&scope=https://graph.microsoft.com/.default&redirect_uri=...&state=...`
   - Learn says you must use `/.default` to ask for app permissions.
   - The reply contains `admin_consent=True` and the `tenant`. But Learn warns never to trust that `tenant` value for authorisation.
   - Check by getting a new token for that tenant and reading it.
4. **Get a new token right after consent.** MSAL keeps app tokens until they expire (Entra's default access token lifetime is a random 60–90 minutes). When the consent callback arrives, call `AcquireTokenForClient(...).WithForceRefresh(true)` once for that tenant. Then turn the feature on.
5. **Design for fewer permissions and fewer new consents.**
   - Ask for the smallest permission. For example, `Sites.Selected` rather than `Sites.Read.All`, where the feature allows it.
   - Put optional, powerful features in a **separate app registration**, such as a "connector" app. Only customers who want it consent. Then the main app's consent never changes for a feature some tenants will never use.
   - Publish a list of permission changes. Warn admins before a version needs more.
6. **Guardrail.** A CI check compares `requiredResourceAccess` with the previous release. It fails the build unless the change has a feature setting, a message for admins and a dashboard of consent (tenants done and tenants waiting).

```mermaid
sequenceDiagram
  participant D as Daemon
  participant E as Entra token endpoint
  participant A as Customer admin
  participant G as Microsoft Graph
  D->>E: client credentials for tenant T
  E-->>D: token, roles lack new permission
  D->>D: flag off for T, notify admin
  A->>E: admin consent URL, approves
  E-->>D: callback admin_consent True
  D->>E: force refresh for tenant T
  E-->>D: token with new role
  D->>G: call succeeds, flag on for T
```

**3. Key trade-offs**

- **A setting for each tenant** adds data and support work. But it turns an outage into a visible step the customer can do.
- **A separate connector app** means two consents for some customers, and two secrets to renew. In return the main app stays stable and less can break.
- **Narrow permissions** (`Sites.Selected`) need the customer to grant access to each site too. That is extra work for big tenants. Offer both levels when customers ask.
- **Reading `roles` in your app** is cheap but not officially supported. Always treat the 403 as the truth.

#### Follow-up question and quick answer

> **Follow-up:** Later you remove a broad permission from the registration. Are customers safe now?
>
> **Quick answer:** No. Learn says removing a permission does not cancel what was already granted, so each tenant's service principal keeps it until their admin removes it. Tell customers in release notes and admin emails, and stop calling that API so the grant is at least unused.

> 🔗 **Go deeper:** [Consent: user consent, admin consent and the consent phish](#sec-entra-authz/h-consent-user-consent-admin-consent-and-the-consent-phish) · [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user)

### Q882. Rolling out token protection after cookie replay

> **Scenario.** A phishing kit that sits in the middle steals session cookies at a consulting firm. Security then turns on token protection in Conditional Access for every app. Next morning, users on unsupported apps and devices are blocked. How do you roll it out safely, and what else closes the cookie replay gap?

> **The idea:** **Token protection** ties only some tokens to a device, for some apps. Test with reports first and keep other defences.

#### Architectural answer

**1. Root cause / core challenge**

Token protection does less than its name suggests. It makes Entra accept only **sign-in session tokens tied to a device**. These are the Primary Refresh Token (PRT) and tokens made from it. The Windows deployment guide lists what it covers:

- **Native apps (installed apps) only.** Outlook, Teams, OneDrive, the Office apps and a few others. Browser support is in preview, and only for some web apps that call Azure Resource Manager.
- **Resources:** Exchange Online, SharePoint Online and Teams, plus Azure Virtual Desktop and Windows 365 on Windows.
- **Platforms:** Windows 10 or newer (registered, joined or hybrid joined), and Windows Server 2019 or newer when hybrid joined.
  - Learn says two different things about Apple. Its platform table shows native apps on macOS and iOS as GA (generally available). Its device section labels Apple "Preview" (only MDM-managed devices, with the Enterprise SSO plug-in).
  - So Apple's status is not clear. Check before you rely on it.
  - Android is not listed at all.
- **Not supported:** Teams Rooms on Windows, Surface Hub, Entra-joined Cloud PCs and AVD session hosts, and Autopilot self-deploying devices. Also PowerShell modules that reach SharePoint, and Office one-time purchase versions before 2024.

The team chose "every app", with no platform or client app condition. That blocked all of these. It also caught browsers. Learn warns that including Browser can block MSAL.js apps such as Teams web.

Worse, the phishing kit replayed (reused) stolen **browser** cookies. Token protection does not cover those for Exchange or SharePoint. So the policy caused an outage and did not close the gap that was used.

**How to prove it:** in the sign-in logs, check **Token Protection - Sign In Session** for Bound or Unbound, and the `signInSessionStatusCode`:

- 1002: no device state;
- 1003: registration type not supported;
- 1006: operating system not supported;
- 1008: the client does not use the broker (WAM).

**2. Production architectural fix**

1. **Restore service now.** Set the policy to **Report-only**. The break-glass accounts must already be left out.
2. **Build the policy again as Learn says:**
   - **Resources:** only Office 365 Exchange Online, Office 365 SharePoint Online and Microsoft Teams Services. Never the Office 365 app group, which Learn warns causes failures.
   - **Device platforms:** Windows. Use a separate policy for Apple if you accept its unclear status.
   - **Client apps:** "Mobile apps and desktop clients" only.
   - **A device filter** that leaves out unsupported types, for example `systemLabels -eq "CloudPC" and trustType -eq "AzureAD"`.
3. **Test on a small group, then widen.**
   - Run report-only long enough to see normal use, in both interactive and non-interactive logs.
   - Turn it on for the chosen consultants first, then add more groups.
   - Learn's sample KQL (log query) gives the block rate for each app and each user.
4. **Close the gaps that token protection leaves.** Learn says to combine it with "block unknown platforms" and "require a compliant device on known platforms":
   - **Phishing-resistant MFA** (passkeys, Windows Hello for Business, certificate-based sign-in) for all users, through an authentication strength. This stops AiTM (adversary in the middle: a fake page between you and the real one). The key is tied to the real site's address, so the fake site cannot reuse it.
   - **A compliant device for all resources.** A stolen cookie used on the attacker's laptop lacks the device state.
   - **Risk policies.** Act on high user risk ("Attacker in the Middle", "Anomalous token"). Require a new interactive sign-in for medium sign-in risk.
   - **Network rules** for apps that token protection does not cover: Global Secure Access compliant network, or IP-based policies with CAE. CAE's strict location enforcement is still Public Preview.
5. **Clean up after the incident.** For every affected user:
   - Cancel sessions with `revokeSignInSessions`. CAE-aware Exchange, SharePoint and Teams obey it almost at once.
   - Remove any MFA methods and inbox rules the attacker added.
   - Search using the Defender XDR alert "Stolen session cookie was used".

```kusto
AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(7d) and TokenProtectionStatusDetails != ""
| extend d = parse_json(TokenProtectionStatusDetails)
| summarize count() by Code = tostring(d.signInSessionStatusCode), AppDisplayName
```

**3. Key trade-offs**

| Control | What it stops | Cost |
|---|---|---|
| Token protection | Reuse of session tokens from native apps | Covers little. Needs device registration and certain client versions |
| Phishing-resistant MFA | The AiTM theft itself | Roll out keys or passkeys. A recovery process |
| Compliant device | Reuse from unmanaged devices | Managed devices in Intune. Harder for personal devices (BYOD) |
| Compliant network | Reuse outside your internet exits | Global Secure Access agent and licences |

Phishing-resistant MFA is the main fix. Token protection is a second layer for what still gets stolen.

#### Follow-up question and quick answer

> **Follow-up:** Would a shorter sign-in frequency have stopped the reuse?
>
> **Quick answer:** It only makes the time window shorter, and AiTM kits pass the new sign-in prompt through too. Use sign-in frequency "every time" for sensitive actions through authentication context, but phishing-resistant MFA is the real fix.

> 🔗 **Go deeper:** [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods) · [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Q867. Shared tablets, short tokens and lost rosters](#sa-m18/h-q867-shared-tablets-short-tokens-and-lost-rosters)

### Q883. Finding Conditional Access gaps across 180 policies

> **Scenario.** An attack test team at an airline signs in with a service account excluded from MFA "for an old integration". It comes from an IP outside every named location and reaches the Azure portal. The tenant has 180 one-off Conditional Access policies. How do you find the gaps and rebuild without locking anyone out?

> **The idea:** Conditional Access allows anything no policy covers. Gaps come from exceptions and from targets nobody included.

#### Architectural answer

**1. Root cause / core challenge**

Conditional Access is **allow by default**. Learn says clearly that access tokens are given when no policy's conditions require anything. With 180 one-off policies, what is covered is all their targets together, minus every exception.

One exception group, "MFA exempt - legacy integration", was enough. No policy blocked unknown locations for that account. So the sign-in matched nothing and passed.

The Azure portal detail needs checking.

- Azure's **mandatory MFA** (phase 1, covering the Azure portal, Entra admin centre and Intune admin centre) ignores Conditional Access exceptions.
- The time to delay it ran out on 2025-09-30. So by December 2026 that sign-in should have needed MFA.
- If the attack test team (red team) got in anyway, find out what passed MFA.
- Usually it is a TOTP seed (the secret behind one-time codes) or a phone number stored next to the service account's password. Then anyone with the vault entry can use this "second factor".

The service account is a user identity doing an app's job. Learn recommends moving such accounts to workload identities.

**How to find the gaps:**

- **Sign-in logs**, filtered on Conditional Access result "Not applied". Group by user, app and IP. This shows every sign-in that no policy touched.
- **The Conditional Access gap analyzer workbook.** It shows sign-ins with old (legacy) authentication, apps and locations with no policy, and high-risk sign-ins that got past CA.
- **The What If tool**, with the red team's exact sign-in: user, Azure portal, IP and device platform.
- **Export all 180 policies** with the Graph `conditionalAccessPolicy` API. List every exception and its owner.

**2. Production architectural fix**

1. **Close the hole for now.**
   - Change the service account's password and remove any stored MFA methods.
   - Add one policy for it: this account is blocked everywhere except from the integration's exit IPs.
   - Limit which roles and subscriptions the account has.
2. **Turn the service account into a workload identity.**
   - Use a managed identity if the integration runs in Azure.
   - Otherwise use a single-tenant service principal with a certificate or federated credential.
   - Then apply **Conditional Access for workload identities**: block outside known IP ranges, and block on service principal risk.
   - This needs **Workload ID Premium** licences. It covers single-tenant service principals only (not managed identities or multi-tenant apps). Block is the only action.
3. **Rebuild the policies around types of user (personas).** Keep them as code in Git and deploy through the Graph API:

| Persona | Basic rules |
|---|---|
| All users | MFA, block old sign-in methods, block device code except where allowed |
| Admins | Phishing-resistant sign-in. PIM. Compliant device or PAW (secure admin computer) |
| Staff | Compliant device or app protection. Risk policies |
| Guests | MFA (trusted through cross-tenant settings where agreed) |
| Workload identities | Blocks on location and risk |
| Remaining user service accounts | Named locations only. Exceptions with end dates |
| Break-glass | Left out of every blocking policy. Alerted |

   Target **All resources** wherever possible. Learn recommends at least one policy on every app. Name policies by number, persona, resources and control, for example "CA010-Admins-AllResources-PhishResistant".

4. **Release without locking anyone out.**
   - Create each new policy in **report-only** (templates start that way). Run it next to the old set for at least a week.
   - In the insights workbook, compare the "Report-only: Failure" counts for each persona.
   - Turn on one persona at a time. Then remove the old policies it replaces.
   - Keep the policies Microsoft manages, such as MFA for admins and block device code flow, unless your own are stricter.
5. **Guardrails.**
   - Turn on **protected actions** (extra sign-in checks) for changes to CA policies.
   - Every exception gets an owner and an end date, and a monthly review.
   - Alert whenever a sign-in by a powerful admin role shows "Not applied".

**3. Key trade-offs**

- **Fewer policies** (say 180 down to about 30, illustrative) are easier to read. The tenant limit is 240. But the real cost is the effort to understand them.
- **Workload ID Premium** licences cost money. They are cheaper than a user account that cannot do MFA.
- **Running report-only side by side** delays enforcement by weeks. So close the known hole first with a narrow block policy.
- **"All resources" plus block** can lock out admins. Test the exceptions with What If.

#### Follow-up question and quick answer

> **Follow-up:** The integration supplier insists on a username and password. What now?
>
> **Quick answer:** Keep it as a user-type service account with its own persona. It may sign in only from the supplier's exit IPs, only to the one app it needs, with no admin roles. Use a long random password in Key Vault, add an access review, and set a written date to move to a service principal.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [Template 4: Conditional Access baseline (staff)](#sec-entra-authz/h-template-4-conditional-access-baseline-staff) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)

### Q884. Just-in-time admin roles for night-time incidents

> **Scenario.** A government body has 40 permanent Global Administrators. The operations team resists Privileged Identity Management, because night incidents need instant access. How do you design just-in-time roles, approvals and emergency access so a 03:00 incident is no slower, and what remaining risk do you accept?

> **The idea:** Standing admin rights are always open to theft. Just-in-time roles can be quick if the holder activates them alone.

#### Architectural answer

**1. Root cause / core challenge**

Forty permanent Global Administrators means 40 sets of keys to everything, all the time, and each can be phished. Microsoft recommends **fewer than five**. PIM (Privileged Identity Management) has an alert for exactly this: "There are too many Global Administrators".

The operations team's fear is real. But it is about **waiting for approval**, not about PIM. In PIM, engineers turn on (activate) a role themselves:

- the engineer opens PIM;
- passes MFA or an authentication context;
- types a reason;
- the role is active.

What makes 03:00 slow is a required approver who is asleep. The second cause is **too many broad roles**. Most incident work needs Exchange Administrator, Intune Administrator or an Azure role, not Global Administrator. Separate "what the incident needs" from "what the role allows". Then most activations need no approval at all.

**How to prove it:**

- From the audit logs, list what those 40 accounts really did over 90 days. Match each action to the smallest role that allows it.
- PIM's alert "Administrators aren't using their privileged roles" finds the unused ones.

**2. Production architectural fix**

1. **Give each task the right size of role.**
   - Match each on-call task to the smallest built-in or custom role. Limit it with administrative units (a part of the directory) where possible.
   - Aim for fewer than five eligible Global Administrators (able to activate, not active), plus two break-glass accounts.
2. **Make the on-call path fast.**
   - Create an "Ops on-call" role-assignable group (a group that can hold admin roles) with the needed roles. Add the engineers as **eligible members** with PIM for Groups. Then one activation turns on every role.
   - Learn warns: for Exchange, SharePoint and Purview roles, activation through a group can take a long time to apply. Use direct PIM role eligibility for those.
   - Activation needs a Conditional Access **authentication context** with phishing-resistant sign-in and a compliant device. It also needs a reason and an incident ticket number.
   - The role stays active for 4 hours (illustrative). The allowed range is 1 to 24.
3. **Require approval only where it is needed.**
   - Activating Global Administrator and Privileged Role Administrator needs approval. Learn recommends two or more named approvers. Use a list of approvers that is itself on call.
   - Learn also recommends approval for PIM for Groups memberships that give Entra roles. Otherwise a lower admin who can reset a member's password could activate as them.
   - You can reduce that risk another way. Make the group role-assignable, which blocks those password resets. Then the on-call group can stay self-activated.
   - Never require approval with no approvers set while every Global Administrator is only eligible. Learn calls this a tenant lockout.
4. **Break-glass accounts, for when PIM itself is the problem.**
   - Two cloud-only `*.onmicrosoft.com` accounts.
   - **Permanently active** Global Administrator, not eligible.
   - Passkey (FIDO2) keys kept in separate safes.
   - Left out of blocking CA policies.
   - A Log Analytics alert on any sign-in.
   - Tested at least every 90 days.
5. **Detect and review.**
   - Turn on PIM alerts, especially "roles assigned outside PIM", which is high severity.
   - Send activation notices to the SOC.
   - Review every three months who is eligible.
   - The next morning, match every activation to an incident ticket.
6. **Practise it.** Run a 03:00 practice (game day). Time it from the pager alert to the active role. Show that number to the operations team.

```mermaid
flowchart LR
  P["Pager alert"] --> A["Engineer opens PIM"]
  A --> C{"Role needs approval?"}
  C -->|"No, on-call roles"| S["Auth context:<br/>passkey and compliant device"]
  C -->|"Yes, Global Admin"| R["Two on-call approvers"]
  R --> S
  S --> L["Role live for 4 h"]
  A -.->|"PIM or Entra down"| B["Break-glass account<br/>permanent, alerted"]
```

**3. Key trade-offs and residual risk**

- **Self-activation without approval** keeps 03:00 fast. But an attacker who controls an engineer and can pass phishing-resistant MFA can still activate. You accept this risk, with device compliance, SOC alerts and ticket checks behind it.
- **Approval for Global Administrator** adds minutes. With correct role sizes, it is rarely needed at night.
- **Active roles work from any session** until they expire. Learn notes that the authentication context only checks activation. So add a second CA policy that targets the admin roles.
- **Break-glass accounts are permanent Global Administrators.** You accept two, made safe by storage, alerts and practice.
- **Licensing:** PIM needs Entra ID P2 or ID Governance.

#### Follow-up question and quick answer

> **Follow-up:** The approvers on call are also asleep during a major incident. Now what?
>
> **Quick answer:** That is why only Global Administrator needs approval, and incidents rarely need it. If one does, the incident commander can approve, because approvers need no role. The last choice is the break-glass account, which raises an alert, with a review after the incident.

> 🔗 **Go deeper:** [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim) · [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

## Federation and external identities: SAML 2.0, External ID, B2B and SCIM (Q885–Q894)

**Federation** means one system trusts another to sign users in. These cases cover partners, customers and copying user accounts.

### Q885. Expired SAML signing certificate across 30 apps

> **Scenario.** On Monday, a manufacturer's staff cannot sign in to 30 online apps linked to Entra ID with SAML. The signing certificate expired, and each supplier imports certificates by hand. How do you restore access today? How do you change certificates for SAML apps that cannot read federation metadata?

> **The idea:** A signing certificate has an end date. Someone must own the warning and the change at each supplier.

#### Architectural answer

**1. Root cause / core challenge**

Each SAML enterprise app has its own signing certificate. When you set up SAML, Entra creates a self-signed certificate (one Entra signs itself) that is **valid for three years**. Entra emails a warning **60, 30 and 7 days** before it expires.

By default those emails go only to the admin who added the app (up to five addresses are allowed). Three years later that person has often left the job.

Entra does not replace these certificates for you. Learn's method is:

1. You create a new certificate.
2. The service provider (SP: the app that accepts the sign-in) learns about it, ideally from the app's own federation metadata URL (a published settings document).
3. You make the new certificate active.

The 30 SPs import certificates by hand, so none of them learned about the new one. The certificates expired together because the apps were set up together.

Two documented behaviours affect the recovery:

- **An expired certificate plus a new one that is not active yet:** Entra starts signing with the new certificate as soon as it exists.
- **SPs that do not check the expiry date** keep working with an expired certificate whose thumbprint (fingerprint) still matches. So some of the 30 may not be broken yet, and creating a new certificate will break them.

**How to prove it:**

- List the apps and their certificate end dates. Compare the active thumbprint with the one each SP trusts.
- The SP's SAML error usually says "signature validation failed" or "certificate expired".
- The Entra sign-in log shows the sign-in as successful on Entra's side.

**2. Production architectural fix**

1. **Sort the apps in the first hour.** Test sign-in to each of the 30 apps. Split them into broken and still working (they do not check expiry). Order the broken ones by business impact.
2. **Restore the broken apps, most important first.**
   - **Create** a new certificate on each app's SAML Signing Certificate page. Choose an end date you will remember, for example one that fits a three-monthly renewal calendar.
   - **Make it active.**
   - **Give it to the supplier.** Download it in the format the supplier's guide asks for, usually Base64 `.cer`.
   - **Upload it.** Many SaaS admin screens let the customer's admin upload it. But most of those screens sit behind the same broken SSO (single sign-on). So use the supplier's local admin login or SSO-bypass address (keep it on your emergency list). If there is none, open a top-priority (P1) ticket with the supplier.
3. **Do not touch the apps that still work.** Do not create a certificate for them today. Plan a time for each one with its supplier, and ask the supplier to turn on expiry checking.
4. **Change certificates for SPs that import by hand.** Learn's renewal steps:
   - Create the new certificate **weeks before** the old one expires, so their dates overlap.
   - If the SP accepts **two signing certificates**, send it the new one as the second one at any time. Then activate it in Entra. Then remove the old one on both sides.
   - If the SP accepts **only one**, agree a short time window and switch both sides together. Test sign-in at once.
   - Ask every supplier to read `https://login.microsoftonline.com/{tenant-id}/federationmetadata/2007-06/federationmetadata.xml?appid={app-id}`. Learn's advice to software makers is that SPs should check metadata at least every 24 hours and support a main and a second certificate.
5. **Watch dates, so the 60-day email is not your only control.**
   - On every app, set the notice addresses to a shared email list that people read.
   - Turn on the Entra recommendation "Renew expiring service principal credentials". It flags credentials that expire within 30 days.
   - Run a daily job that lists certificates and raises a ticket at 90 days.

```powershell
# shape only - check the current docs
Get-MgServicePrincipal -All -Filter "preferredSingleSignOnMode eq 'saml'" `
  -Property displayName,keyCredentials |
ForEach-Object { $n = $_.DisplayName
  $_.KeyCredentials | Where-Object { $_.Usage -eq 'Verify' -and
    $_.EndDateTime -lt (Get-Date).AddDays(90) } |
  Select-Object @{n='App';e={$n}}, EndDateTime }
```

**3. Key trade-offs**

- **Short certificate lifetimes** (one year, illustrative) mean more changes with suppliers who import by hand. But they also make changes routine, not a surprise once in three years.
- **One certificate from a certificate authority (CA) shared by many apps** (you upload your own PFX file) means only one date to track. But one stolen key affects all 30, and you must now protect the private key.
- **SPs with two certificates** allow changes with no downtime. SPs with one certificate need a time window every time. So consider this when choosing suppliers.
- **Moving suppliers to OIDC**, where Entra's keys change automatically through metadata, removes the problem, if the SaaS product supports it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just give every new certificate the longest life, three years?
>
> **Quick answer:** You change it less often but keep the same failure: people forget how, and dates bunch together. A practised yearly change, with suppliers that read metadata, is safer than a rare, forgotten one.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [App registrations vs enterprise apps](#sec-entra-authz/h-app-registrations-vs-enterprise-apps) · [Q191. Expired gateway token stalls 400 store gateways](#sa-m04/h-q191-expired-gateway-token-stalls-400-store-gateways)

### Q886. SAML signature wrapping and the unsigned assertion

> **Scenario.** A security tester at an education platform's SAML service moves the signed assertion deeper in the reply, adds an unsigned one naming an admin. They are then signed in as that admin. What did the signature check get wrong, and how do you harden SAML handling?

> **The idea:** A signature covers one element, not the whole message. Check that the data you read is the data that was signed.

#### Architectural answer

**1. Root cause / core challenge**

This attack is **XML signature wrapping (XSW)**. In SAML, the reply carries an assertion (a statement about who the user is). An XML signature does not cover "the whole document". It covers only the element its `Reference` URI points to, found by its `ID`, wherever that element is.

The service provider (SP) made two separate decisions, with two separate searches:

- **Checking** found the signature, followed the reference to the real assertion (now placed deeper) and said "valid".
- **Reading** then picked "the first `Assertion`" by searching for the tag name. That is the attacker's unsigned one. It read its `NameID` (user identifier).

Both steps worked as written. The bug is the gap between them. The SP never proved that **the element it read the identity from is the element the signature covers**. The OWASP (web security group) rule is direct: reject assertions that are outside the checked, signed content.

**How to prove it:**

- Send the tester's reply again in a test tenant. Log side by side the `ID` that the signature pointed to and the `ID` of the assertion the SP read. They differ.
- In the SP's logs, count the `Assertion` elements in each accepted reply. Any reply with more than one should never have been accepted.
- Look for admin sessions with no matching sign-in at the identity provider (IdP: the system that signs users in). If Entra ID is the IdP, its sign-in logs show no sign-in for that admin at that time.

```mermaid
flowchart LR
  R["SAML Response"] --> A1["Unsigned assertion<br/>names an admin"]
  R --> W["Wrapper element"]
  W --> A2["Signed assertion<br/>real student"]
  V["Signature check"] -->|"reference ID"| A2
  C["Identity read"] -->|"first match by tag"| A1
```

**2. Production architectural fix**

1. **Limit the harm.**
   - Cancel all sessions on the SP and force a new sign-in.
   - Check admin actions since the SP last changed its SAML code.
   - Turn off IdP-initiated SSO (sign-in started from the IdP's side) for now. It is the easiest way to send replies nobody asked for.
2. **Use a maintained SAML library**, not your own `SignedXml` and XPath code. Set it to:
   - **require signed assertions**;
   - take the IdP's signing key from metadata, and ignore `KeyInfo` in the message;
   - allow SHA-256 only.

   Entra signs the assertion by default. It can sign both the reply and the assertion if the SP wants. Signing both does not fix XSW by itself. Reading the checked element does.
3. **Enforce these fixed rules, whatever the library does:**
   - Exactly one `Assertion`. Reject `EncryptedAssertion` unless you expect it.
   - Check against a local, strict schema (the allowed XML structure) before you read anything. Turn off DTDs and external entities (XML features that can load outside data).
   - The checked reference must point to the very element you read. Even better, read the element object that the checker returns, not the result of a second search.
   - Check `Destination` and `Recipient` against your exact ACS URL (the address that receives replies). Check `Audience` against your entity ID (your app's SAML name), and check `NotBefore` and `NotOnOrAfter`. Entra's assertions are valid for 70 minutes from `NotBefore`.
   - When your app starts the sign-in, `InResponseTo` must match a request ID that you issued and have not used yet.
   - Keep a **replay cache** of assertion IDs until their `NotOnOrAfter` time, so none is used twice. Redis with a TTL (expiry time) works.
4. **Guardrails.**
   - In CI, add failure tests from a published set of XSW test cases. Wrapped, duplicated, unsigned and re-ordered assertions must all fail.
   - Add an alert on any reply with more than one assertion.
   - Run a penetration test (a paid attack test) after every SAML library upgrade.

```csharp
// shape only - check the current docs; prefer your library's API
var assertions = doc.SelectNodes("/samlp:Response/saml:Assertion", ns);
if (assertions.Count != 1) throw new SecurityException("assertion count");
var assertion = (XmlElement)assertions[0];
var signed = new SignedXml(assertion);
signed.LoadXml((XmlElement)assertion.SelectSingleNode("ds:Signature", ns));
if (!signed.CheckSignature(idpCertFromMetadata, true)) throw new SecurityException("sig");
var refUri = ((Reference)signed.SignedInfo.References[0]).Uri;
if (refUri != "#" + assertion.GetAttribute("ID")) throw new SecurityException("wrapped");
// read NameID only from this 'assertion' element
```

**3. Key trade-offs**

- **Maintained library or your own code:** a library has fixes for whole types of parser (reader) bugs. Your own code only handles the bugs you thought to test. You still own the library's settings, so check "require signed assertions" in tests.
- **Strict one-assertion rule:** this can break an unusual IdP that sends several assertions. That is rare, so make it a written exception for that IdP.
- **Replay cache:** this adds something sign-in depends on. If it is down, refuse admin roles, and for students allow with an alert. The business should make that decision.
- **Turning off IdP-initiated SSO:** some direct links from portals stop working. But it removes replies nobody asked for.

#### Follow-up question and quick answer

> **Follow-up:** Would moving this SP to OpenID Connect have stopped the attack?
>
> **Quick answer:** It removes this type of attack. An ID token is one JSON object signed as a whole, so there is no "other element" to read. You must then check the JWT: issuer, audience, allowed `alg` list, nonce and expiry. For an app you build yourself, OIDC is the safer default.

> 🔗 **Go deeper:** [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) · [When the token chooses the lock](#sec-tokens/h-when-the-token-chooses-the-lock-alg-none-and-key-confusion)

### Q887. NameID drift after an AD FS to Entra move

> **Scenario.** A hotel group moves 60 SAML apps from AD FS to Entra ID. On day one, users of a booking report tool get empty new accounts, because the NameID (user identifier) sent no longer matches the stored value. What changed, and how do you plan claims and identifiers for such a move?

> **The idea:** Apps store users by the identifier first received. If the new system sends a different value, the user looks new.

#### Architectural answer

**1. Root cause / core challenge**

The app stores each account under the first `NameID` it saw. It creates a new account for any value it has not seen. NameID is the user identifier that the sign-in system sends.

Under AD FS (Microsoft's own on-premises sign-in server), a custom claim rule set that value. Typical rules send `sAMAccountName` (the old Windows user name), an email address, or a lasting ID made from the AD `objectGUID`.

Entra did not send the same value, for one of two reasons:

- **Default source.** Entra's default `nameID` is the user's UPN (sign-in name). The AD FS migration wizard keeps a `nameidentifier` rule only when it can translate it. "otherwise, `user.userprincipalname` is used as default". A rule with a regex (text pattern), an attribute store or several conditions changes to UPN with no error.
- **Requested format.** The app's `AuthnRequest` may carry `NameIDPolicy` with `persistent` or `unspecified`. The SAML protocol page says Entra then sends a **pairwise identifier**. That value is different for each app and has no readable meaning, so it will never equal an AD FS value. The claims page also says Entra obeys a requested format. The two pages read differently, so test the combination.

Changes in capital letters (`JSmith` or `jsmith`) and changes to the UPN ending cause the same problem.

**How to prove it:**

- In a test copy of the app, record one user's reply from each IdP with a SAML tracer (a tool that shows the messages). Compare `NameID` and `Format`.
- Read the app's user table. For the same person you will see the old key and a new row from day one.
- Check the AD FS application migration report for that relying party (an app that trusts AD FS). Its claim rule tests list the rule as needing review.

**2. Production architectural fix**

1. **Stop the damage.**
   - Point the booking report app back to AD FS (keep the relying party until sign-off).
   - Turn off the app's just-in-time account creation (new accounts made at first sign-in).
   - Export the day-one accounts. Users may have saved reports in them, so merge them and do not delete them.
2. **Write an identifier agreement for each app** before you touch Entra: the AD FS rule, source attribute, format, capital letters and an example value. Do this for all 60 apps, not only the broken one.
3. **Make Entra send the same value.** In **Attributes & Claims**, set the source of the **Name identifier value** and choose an exact format:
   - `sAMAccountName`: use `user.onpremisessamaccountname`, with `ToLowercase()` if AD FS changed it to small letters.
   - Email: use `user.mail`, but only if AD FS used it. Email can change.
   - A lasting ID based on `objectGUID`: copy the same value with Entra Connect into an extension attribute (1–15) or a directory extension, then send it. Prove the encoding (base64 or GUID text) on ten test users.
   - If the app insists on `persistent` in `NameIDPolicy`, test whether you get your own value or a pairwise ID. If it is pairwise, change the app's request settings.
4. **Test on a small group, then switch.**
   - Use a test copy of the app against production Entra, with 20 chosen test users (golden users).
   - Compare the claims with the AD FS output automatically.
   - Then switch one app at a time.
5. **A lasting identity.** Over time, change each app's key to a value that never changes. Entra's `objectidentifier` is "immutable, globally unique, and reuse safe". Keep a mapping table in the app. Then a future change of IdP is only a settings change.
6. **Guardrail.** Alert when new accounts for an app go far above the normal daily rate, say five times (illustrative), within an hour of a switch.

| What the AD FS rule sent | Entra source | Trap |
|---|---|---|
| sAMAccountName | user.onpremisessamaccountname | Capital letters. Cloud-only users have none |
| mail | user.mail | Changes when the person is renamed |
| objectGUID, persistent | Synced extension attribute | Encoding. NameIDPolicy |
| UPN | user.userprincipalname (default) | The domain ending may change |

**3. Key trade-offs**

- **Copy the old value:** the fastest switch with no effect on users. But you keep keys that can change, such as email.
- **Change the key to `objectidentifier`:** the most lasting. But the app must change, and accounts must be mapped once.
- **Synced extension attributes:** they solve the `objectGUID` case. But the app depends on Entra Connect until you change the key.
- **Merging duplicate accounts:** this is manual and easy to get wrong. That is why turning off just-in-time creation during the test is worth the trouble.

#### Follow-up question and quick answer

> **Follow-up:** Cloud-only contractors start using the app next month. What breaks?
>
> **Quick answer:** They have no `onpremisessamaccountname` or synced value, so Entra uses UPN when the source is empty. It sends a pairwise ID when a transformation gives a value that is not allowed. Their accounts get a different kind of key. Use a claim condition for each user type or group to choose a source they do have, or change the key to `objectidentifier`.

> 🔗 **Go deeper:** [App registrations vs enterprise apps](#sec-entra-authz/h-app-registrations-vs-enterprise-apps) · [Q888. Sorting 140 AD FS relying parties](#sa-m18/h-q888-sorting-140-ad-fs-relying-parties)

### Q888. Sorting 140 AD FS relying parties

> **Scenario.** A regional government must leave AD FS with 140 apps that trust it, using SAML, WS-Federation and years of custom claim rules. Which apps move as they are to Entra ID SAML? Which do you rebuild on OpenID Connect? Which go behind Application Proxy or stay, and why?

> **The idea:** The protocol is often the easy part of a move. Old claim rules are code, and some can't be rebuilt directly.

#### Architectural answer

**1. Root cause / core challenge**

The hard part is not the protocol. Entra supports SAML 2.0 and WS-Federation. The hard part is that **AD FS claim rules are code**.

Claims are facts about the user put into the token. Fifteen years of regexes, `ADD` rules, aggregate functions, and claims from SQL or LDAP stores hold access rules that nobody wrote down. Entra's claims system is a smaller language.

Entra's claim rule tests show the gaps:

- **Regex conditions:** these become transformations (`RegexReplace()`, `Contains()`, `IfEmpty()` and similar).
- **External attribute stores:** Entra "doesn't source claims from stores different than Active Directory or Microsoft Entra ID" (`EXTERNAL_ATTRIBUTE_STORE`).
- **Restricted claims:** you cannot give these a new source.

**Measure before you sort.** The **AD FS application migration** dashboard needs Entra Connect, the Connect Health agents for AD FS, and Entra ID P1 or P2. It lists relying parties (apps that trust AD FS) with sign-ins in the last 30 days. It marks each one:

- **Ready to migrate**
- **Needs review**
- **Additional steps required**

Microsoft's own relying parties are left out. A relying party that is not in the list had no sign-ins in 30 days. Ask its owner (some apps are used only every three months or every year), then remove it.

```mermaid
flowchart TD
  S["Relying party"] --> U{"Signed in within<br/>last 30 days?"}
  U -->|"no"| X["Confirm with owner,<br/>then retire"]
  U -->|"yes"| P{"Federated protocol?"}
  P -->|"IWA, Kerberos, headers"| AP["Application Proxy<br/>KCD or PingAccess"]
  P -->|"SAML or WS-Fed"| R{"Report status"}
  R -->|"Ready or Needs review"| M["Move as is<br/>wizard or manual"]
  R -->|"Additional steps"| O{"Own the code?"}
  O -->|"yes"| OI["Rebuild on OIDC"]
  O -->|"no"| K["Custom claims provider<br/>or stay on AD FS, dated"]
```

**2. Production architectural fix**

1. **List and sort all 140.** For each, record the protocol, owner, users, claim rules, report status and access control policy. Publish a progress dashboard: assessed, set up, tested, approved.
2. **Move as they are (expect most SaaS and ready-made SAML apps):**
   - Use the wizard for SAML apps marked **Ready** or **Needs review**. It sets the identifier, reply URL, compatible claims and group assignments.
   - It does **not** move WS-Fed, OIDC or OAuth apps, Conditional Access, or the signing certificate. Each SP must import Entra's new certificate.
   - Set up WS-Fed apps by hand, as non-gallery enterprise apps or app registrations.
   - Build each app's AD FS access control policy again as Conditional Access.
3. **Rebuild on OpenID Connect** the apps you wrote yourself whose claim rules hold business logic. Move that logic into the app or API as app roles plus policy checks. Do not build it again in claims, where each claim is limited to two transformations.
4. **Custom claims provider** for apps you cannot change that need claims from other stores. It is a custom authentication extension on the token-issuance-start event. It calls your REST API. Learn lists AD FS migration as a use for it. Check that it supports SAML tokens for your app type before you decide. The other choice is to copy that data into directory extensions.
5. **Application Proxy** (publishes on-premises apps safely) for these apps:
   - apps that use IWA (Windows sign-in). The connectors do Kerberos constrained delegation (sign in to the app as the user);
   - apps with header-based sign-in (PingAccess) or forms.

   It also replaces the AD FS Web Application Proxy that published apps. Its private network connector is the same one Microsoft Entra Private Access uses.
6. **Stay, with an end date,** for what is left: apps that need issuers or behaviour Entra does not support, or apps a supplier owns until a contract ends. Make the server group smaller. Give each app an owner and a quarter to leave by.
7. **Switch in Microsoft's four stages:**
   1. the current state;
   2. test app on the test tenant;
   3. test app on the production tenant;
   4. production app.

   Use golden test users and claim comparisons (see [Q887](#sa-m18/h-q887-nameid-drift-after-an-ad-fs-to-entra-move)). Keep each relying party, so you can go back, until sign-off.

**3. Key trade-offs**

| Path | Speed | Risk | Choose when |
|---|---|---|---|
| Move as is | Days per app | Identifier changes | Ready-made SAML or WS-Fed apps |
| Rebuild on OIDC | Weeks | Developer work | You own the code and the rules are logic |
| Custom claims provider | Medium | A new system that sign-in depends on | Claims from other stores and the app cannot change |
| Application Proxy | Days | Connector capacity and high availability | Apps with Kerberos or headers |
| Stay on AD FS | Nothing now | Two IdPs, patching | Only real blockers, with a date |

#### Follow-up question and quick answer

> **Follow-up:** Forty apps use AD FS claim rules based on groups, and some users are in more than 150 groups. What do you watch for?
>
> **Quick answer:** SAML group overage. Above the SAML limit (150 groups per Learn, check the current docs), Entra sends no groups at all, so apps that expect them deny access. Send only groups assigned to the application, or use app roles, and test with the users who have the most groups.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q889. Leaving Azure AD B2C at 12 million customers

> **Scenario.** A shop has 12 million customers on Azure AD B2C with 40 custom policy steps. B2C stopped being sold to new customers in May 2025 and is supported until at least May 2030. When and how do you move to Microsoft Entra External ID, and move passwords without a mass reset?

> **The idea:** A support date far away doesn't make a long migration short. Plan what can't move automatically, especially passwords.

#### Architectural answer

**1. Root cause / core challenge**

The product here is Azure AD B2C (the older customer sign-in service). The dates in the title are right. The B2C FAQ says no sales to new customers from 1 May 2025, and support "until at least May 2030".

B2C P2 was also ended on 15 March 2026, so B2C tenants have lost ID Protection. The risk is not a sudden stop in 2030. It is a long move started late.

Three hidden limits shape the plan:

- **No custom policy engine.** External ID has no IEF (Identity Experience Framework, B2C's custom policy system). Learn moves custom business logic and token changes to **custom authentication extensions** (your own code called during sign-in). It says "one-to-one parity isn't guaranteed", so not everything matches. Age checks are not supported. Social IdPs set up through custom policies must be set up again as built-in providers.
- **Scale.**
  - An external tenant's default limit is 300,000 objects. Support can raise it.
  - Standard mode supports advanced Graph features up to 15 million objects.
  - At around 5 million objects or more you can use **High Scale Compatibility (HSC) mode**. B2C and External ID then run side by side in one tenant, and users and passwords stay where they are.
  - HSC has no social IdPs, no passkeys, no age checks, limited Conditional Access and no admin portal today.
- **The extension limit.** Custom authentication extensions have a 2,000 ms timeout, one retry, and **50 requests per second across all extensions in the tenant**. Just-in-time password migration (moving each password when the user signs in) uses one of them.

**How to measure the job:**

- Sort each of the 40 steps: user flow (built-in sign-in steps), extension, inside the app, or removed.
- Count active users in the B2C sign-in logs over 30, 90 and 365 days.
- Get the peak number of sign-ins per second.

**2. Production architectural fix**

1. **Choose the method.** Choose HSC if you need nothing that it lacks. Otherwise use the **standard** method: a new external tenant, a support request to raise the object limit, then move the users. Most shops with social sign-in need standard.
2. **Rebuild the 40 steps.** Use user flows and branding. Add custom authentication extensions (token issuance, attribute collection, sending one-time codes; check the current list of events) and logic in the app. Run a load test, because every extension call is part of sign-in.
3. **Create users in bulk with Microsoft Graph** in advance:
   - Use local account identities, each with its own random strong password.
   - Set the `toBeMigrated` extension flag to `true`.
   - Store each user's B2C object ID in an extension attribute. Then apps can link old keys to new `oid` values.
   - Practise, to measure how fast Graph allows you to create 12 million users before it throttles you.
   - Skip old unused accounts, as Learn advises.
4. **Move passwords just in time.**
   - At sign-in, if the typed password does not match, External ID calls your **`OnPasswordSubmit`** extension. It sends the password encrypted as a JWE.
   - Your Azure Function decrypts it with a Key Vault key.
   - It checks it against B2C (see the sample B2C-to-External-ID migration tool for this call).
   - It then returns `MigratePassword`, `UpdatePassword`, `Retry` or `Block`.
   - The page had no preview label on 2026-12-12. Check before you rely on it.
5. **Stay under the limit of 50 per second.**
   - That is at most 180,000 extension calls an hour (50 × 3,600), shared with every other extension.
   - A token issuance extension that runs on every sign-in uses the same limit. So keep it off busy paths.
   - Switch users in groups: one app or brand first, then by region. Avoid Black Friday and sales campaign peaks.
6. **Keep B2C running** to check passwords and as a way back. Keep profile changes in step while both run (sending password resets back to the old IdP is in preview).
7. **Finish the last users.** People who never sign in never move. After 6–9 months (illustrative), move them to SSPR or email one-time passcodes. Shut down B2C well before 2030.

**3. Key trade-offs**

- **Move at sign-in (JIT) or force a reset:** JIT loses few customers but means running two systems for a long time. A reset is simple but loses sales.
- **Standard or HSC:** HSC avoids moving 12 million passwords, but you lose features you may need. Standard gives all features, at the cost of a large data move.
- **`disableStrongPassword`:** this avoids resets for weak old passwords. But you accept passwords that break the rules until the next change. So set an end date.
- **Timing:** starting in 2027 leaves time to move groups between two peak seasons. Starting in 2029 means competing with every other B2C customer for partner help.

#### Follow-up question and quick answer

> **Follow-up:** An attacker tries common passwords on accounts that are not moved yet. What protects B2C during this time?
>
> **Quick answer:** Every wrong password on such an account calls your extension, which tries it against B2C. So limit the rate and lock accounts inside the function, as Learn warns for this attack. Put a Front Door WAF (web firewall) in front of the external tenant, and return `Block` when B2C says the account is locked.

> 🔗 **Go deeper:** [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) · [Microsoft Entra External ID](#azs-security/h-microsoft-entra-external-id)

### Q890. Credential stuffing during an on-sale

> **Scenario.** During a stadium tour ticket sale, a ticket site's sign-in on Microsoft Entra External ID gets 2 million password-stuffing attempts (stolen passwords) an hour. Real fans time out. How do you protect sign-in this week without blocking fans? Do passkeys help now or only next year?

> **The idea:** Attackers can use up your sign-in request limits. Block them before the identity service so real users still get through.

#### Architectural answer

**1. Root cause / core challenge**

2,000,000 attempts an hour is about **556 sign-in attempts a second** (2,000,000 ÷ 3,600). The attack is credential stuffing: trying stolen user names and passwords.

- External ID has documented default limits of **200 requests a second per tenant** and **20 per IP address**.
- One sign-in uses about four requests at the authorise endpoint.
- So the attackers use up the request limit that the fans need.
- Fans who reach the front of the queue then wait for a throttled (limited) sign-in, and their queue place expires.

The built-in protections do not stop this:

- **Smart lockout** counts for each account (by default 10 failures, then a one-minute lock that grows). Stuffing tries each leaked user name once or twice, so it rarely triggers.
- **Arkose Labs and HUMAN** (bot detection services) are documented for **sign-up** only.
- **ID Protection** is not supported in external tenants.

So the defence must sit in front of Entra.

**How to prove it:**

- Sign-in logs: share of failures, number of different user names per IP and per user agent, and throttling errors at the peak.
- Queue data: time from being let in to finishing sign-in.

**2. Production architectural fix**

1. **Day 1: put Azure Front Door Premium and its WAF (web firewall) in front of Entra.**
   - Add a custom URL domain (for example `login.` on your domain) with `ciamlogin.com` as the origin (back end). Point the apps at it.
   - The same day, open a support ticket to **block the default domain**. Until it is blocked, attackers can simply go around the WAF.
   - External ID trusts an `x-forwarded-for` header sent by the client for its view of the IP. So at Front Door, replace that header with the real connection (socket) IP (shape only, check the rules engine server variables).
2. **Day 1–2: your own WAF rules on the sign-in addresses only.** Run each rule in Log mode for an hour, then enforce it.
   - A rate limit for each socket IP (GA). Its action is **JS challenge** (a silent browser test) or **CAPTCHA** (a human test), not Block. Both are on Front Door Premium. CAPTCHA does not work for AJAX, API or mobile app calls.
   - A rule for each JA4 (a fingerprint of the client's TLS) or ASN (network number). It is in preview, Premium only. It catches attackers who change proxies, for example by capping ASNs of hosting companies.
   - Counts are kept **for each edge location** (Front Door site). Set limits from one location's (PoP's) traffic.
   - About the bot manager rule set and DRS (the default rule set): the WAF tutorial turns them on by default. But the custom domain page says managed rules are not officially supported for External ID, because of false alarms. Keep them in Detection mode this week.

```json
{
  "name": "SignInBurstChallenge",
  "ruleType": "RateLimitRule",
  "rateLimitDurationInMinutes": 1,
  "rateLimitThreshold": 30,
  "groupBy": [{ "variableName": "SocketAddr" }],
  "matchConditions": [{
    "matchVariable": "RequestUri",
    "operator": "Contains",
    "matchValue": ["/oauth2/v2.0/authorize"] }],
  "action": "JSChallenge"
}
```

   Shape only. The limit is illustrative.

3. **Separate the queue from sign-in.**
   - Ask fans to sign in hours before the sale, with sessions that last past it.
   - Let into the queue only sessions that passed the WAF challenge.
   - Keep a fan's queue place while sign-in finishes. Stuffing must not use up queue places.
4. **Raise capacity.** Ask support for a temporary higher limit before each sale.
5. **Limit the damage from stolen accounts.**
   - Require MFA (a one-time code by email) through Conditional Access for sign-ins that buy.
   - Cancel sessions and force password resets for accounts that signed in from flagged IPs.
   - Do not lower the lockout limit. Attackers would then lock out real fans.
6. **Next quarter: passkeys** (sign-in with a key on your device). They are available in standard External ID with no preview label, but:
   - Only local accounts with email and password can register one, after MFA.
   - There is no built-in registration screen. You build it with the credential management API.
   - They do not work in native authentication (sign-in screens built into your app) or in web views inside apps.
   - External ID cannot require them through authentication strengths.

   So passwords stay valid, and attackers keep trying them. Passkeys reduce account takeover as more people use them over a year. They do nothing for this sale.

**3. Key trade-offs**

| Control | Effect on fans | Limit |
|---|---|---|
| JS challenge | Not visible in browsers | Not for API or mobile app calls |
| CAPTCHA | Extra work, harder for some users | Usage charges. Browsers only |
| Grouping by JA4 or ASN | Can affect shared networks | Preview. Counts per location |
| MFA at purchase | One more step | Email codes add requests |
| Passkeys | Best in the long term | Adopted slowly. Cannot be required |

#### Follow-up question and quick answer

> **Follow-up:** The mobile app uses native authentication APIs, so it never sees a JS challenge. How do you protect it?
>
> **Quick answer:** Rate limit those API addresses for each socket IP and JA4 with Block, not a challenge. Add app attestation (proof the app is real) at your own API. Mobile native sign-in needs no custom domain, but if your SDK version allows, send it through the same Front Door so the limits apply.

> 🔗 **Go deeper:** [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q891. Cross-tenant trust for supplier MFA and devices

> **Scenario.** A car maker invites 3,000 supplier engineers as B2B guests, and its Conditional Access requires MFA and a compliant device. Guests are asked for MFA twice, and managed supplier laptops are blocked as not compliant. Which cross-tenant settings fix this, and exactly what trust do you give each supplier?

> **The idea:** A tenant applies its own rules to guests. It accepts the home tenant's MFA or device checks only if you trust them.

#### Architectural answer

**1. Root cause / core challenge**

A B2B guest is an outside user. The guest signs in at their **home tenant** (the supplier's). The **resource tenant** (the car maker's, which owns the apps) then applies its own Conditional Access. Inbound trust settings decide whether it believes what the home tenant says.

Both problems come from trust being off, which is the default:

- **MFA twice.** The engineer passes the supplier's own MFA rule at home. The car maker's tenant does not accept that claim. So Learn says the B2B collaboration user "is presented with an MFA challenge from the resource organization". That means a second prompt and a second registration.
- **Compliant laptops blocked.** Devices "can only be managed by a user's home tenant". Your tenant cannot check a supplier's Intune device. Learn says clearly: "If device compliance is required but can't be evaluated, access is blocked."

**How to prove it:**

- Filter the sign-in logs for guests with the B2B collaboration access type. The Conditional Access tab shows the compliant device rule failing. The authentication details show MFA done in your tenant.
- Group failures by home tenant ID. That is your supplier list.

```mermaid
flowchart LR
  E["Supplier engineer"] --> H["Home tenant<br/>supplier MFA and Intune"]
  H --> R["Car maker tenant<br/>inbound settings for this supplier"]
  R --> T{"Trust MFA and<br/>device claims?"}
  T -->|"No"| X["MFA again in resource tenant<br/>device not evaluable, blocked"]
  T -->|"Yes"| C["Read MFA and compliant<br/>claims from the session"]
  C --> P["Conditional Access grant"]
```

**2. Production architectural fix**

1. **Set each organisation separately, not the defaults.** Add each supplier by tenant ID under **Organizational settings**. Then go to **Inbound access**, open **Trust settings** and choose **Customize settings**:
   - Tick **Trust multifactor authentication from Microsoft Entra tenants**.
   - Tick **Trust compliant devices**.
   - Tick **Trust Microsoft Entra hybrid joined devices** only for suppliers whose laptops are hybrid joined (joined to their own domain and Entra). Do it only if you accept their process for joining the on-premises domain.
   - Leave the **default** trust off, so unknown tenants get nothing.
2. **Also limit the inbound B2B collaboration settings for that supplier.** Allow only the supplier's engineering group (the supplier gives you its object ID) and only the engineering apps. Choosing specific users, groups and apps needs P1 or P2.
3. **Use a separate Conditional Access policy for these guests.** Target "B2B collaboration guest users" from the listed tenants. Require an authentication strength (a set level of sign-in method) plus "compliant **or** hybrid joined device".
   - With MFA trust on, only methods used in the home tenant count. Learn's table shows that FIDO2, Windows Hello for Business and certificate-based sign-in can be met **only** in the home tenant.
4. **Handle suppliers who do not use Entra ID.** Guests who use an email one-time code, Google or SAML federation always do MFA in your tenant. Their devices can never be checked. Give them a managed virtual desktop (a remote computer you control) and do not make an exception.
5. **Clean up.** Reset the extra MFA registrations. The suppliers' **outbound** settings must allow your tenant.

```http
PATCH https://graph.microsoft.com/v1.0/policies/crossTenantAccessPolicy/partners/{supplierTenantId}
{
  "inboundTrust": {
    "isMfaAccepted": true,
    "isCompliantDeviceAccepted": true,
    "isHybridAzureADJoinedDeviceAccepted": false
  }
}
```

*(Shape only: check the current docs for the property names.)*

**What trust you are giving.** Each tick hands one decision to the supplier:

- **MFA trust.** You accept the supplier's rules for methods, how it registers and resets them, and every Conditional Access exception it has. The claim tells you MFA happened, not how well it is managed.
- **Device trust.** You accept the supplier's own compliance rules, whatever they check: encryption, OS version, or almost nothing. You cannot see those rules.
- **Hybrid join trust.** You trust their Active Directory and their process for joining devices.
- **What you do not get.** User risk is judged in their tenant, and you cannot force a guest to reset a password. Custom controls are not supported across tenant trusts.

You do not need cross-tenant synchronisation (copying accounts between tenants). It is for one organisation's own tenants.

**3. Key trade-offs**

| Choice | Gain | Risk |
|---|---|---|
| Trust MFA only | One prompt, no second registration | You depend on the supplier's good MFA habits |
| Trust MFA and compliant devices | Managed laptops work | A weak supplier rule passes as compliant |
| No trust, virtual desktop for all | Full control | Cost, delay and difficulty for 3,000 engineers |

Support the trust with written promises in the contract and a yearly review.

#### Follow-up question and quick answer

> **Follow-up:** One supplier's compliance rules are much weaker than yours. Can you trust its MFA but not its devices?
>
> **Quick answer:** Yes. The three trust boxes are separate for each organisation. Trust that supplier's MFA, leave device trust off, and give its engineers a managed virtual desktop or browser-only access for sensitive apps.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q892. Guest lifecycle, sponsors, reviews and expiry

> **Scenario.** An audit at a media company finds 6,000 B2B guest accounts. 40% are unused for a year, some are from partners whose contracts ended, and a few can access finance SharePoint sites. Continuous access evaluation does not cover guests. How do you design guest start and end, owners, reviews and expiry?

> **The idea:** An invitation doesn't end by itself. Each guest needs an owner, a reason and an end date.

#### Architectural answer

**1. Root cause / core challenge**

Guests were invited one at a time from SharePoint, Teams and the portal. An invitation creates an account with no owner, no end date and no link to the contract that was the reason for it. So:

- 40% of 6,000, about **2,400 accounts**, have not signed in for a year.
- Ending a partner contract changes nothing in Entra.
- Site owners shared finance sites directly. So the access never went through a group that anyone reviews.

The CAE statement is correct. Learn's CAE page says: "CAE doesn't support Guest user accounts. CAE revocation events and IP based Conditional Access policies aren't enforced instantaneously." Say you disable a guest. Tokens already issued for SharePoint and Exchange stay valid until they expire.

Without CAE, the default access token lifetime is about one hour. So removing a guest's access takes effect **later**, not at once. Your leaver plan must allow for this.

**How to prove it:**

- Get all users with `userType eq 'Guest'`, with `signInActivity` and `createdDateTime`, from Microsoft Graph. Group them by email domain.
- Run SharePoint sharing reports on the finance sites.
- Run Microsoft's ExternalIdentityUse sample script to list guests with no assignments.

**2. Production architectural fix**

1. **Protect finance today.**
   - List every guest with access to the finance sites. Remove anyone without a named business owner.
   - Set those sites to "Only people in your organization".
   - For each removed guest, disable the account and then cancel sessions. CAE will not do it for you. So expect up to about an hour of token life left.
2. **Cut off partners whose contracts ended.**
   - For partners on Entra ID, set that organisation's inbound B2B collaboration to **Block access** in cross-tenant access settings. That stops new sign-ins at once.
   - Then delete their guests through the review in step 3.
3. **Clear the 2,400 unused guests with an access review.**
   - Put the guests in a security group. Use the groups the sample script creates, or a dynamic rule `(user.userType -eq "Guest")`.
   - Create the review with scope **Guest users only**, tick **Inactive users (on tenant level)** and set **Days inactive** to 365 (the maximum is 730).
   - Reviewers: the guests themselves, who must give a reason.
   - Set **If reviewers don't respond** to **Remove access**. Turn on **Auto apply results to resource**. Set **Action to apply on denied guest users** to **Block user from signing-in for 30 days, then remove user from the tenant**.
   - The 30-day block is your time to undo. Guests invited within the inactivity period are left out automatically.
4. **Make entitlement management (managed access requests) the only way in.**
   - Create a **connected organisation** for each partner, with access packages (bundles of access) for each project. Give finance its own package, approved by the finance owner.
   - Every policy has an expiry (180 days, illustrative) and a repeating review.
   - For large partners, Learn suggests inviting a partner contact as a **sponsor** (the person responsible) and making sponsors the approvers.
   - When a guest's last assignment ends, the default lifecycle **blocks sign-in, then removes the account after 30 days**. Change existing guests to "governed", so the same lifecycle applies to them.
5. **Close the other ways in.**
   - Set **Guests can invite** to **No** and limit who can invite.
   - Set SharePoint sharing for the organisation to **Existing guests**. Learn notes that new guests then arrive only through entitlement management.
6. **Cover the CAE gap.** Give guests a shorter sign-in frequency on finance apps (supported for B2B collaboration users). Add "disable, then cancel sessions" to the plan for when a partner leaves.

```text
Guest review (illustrative settings)
  Scope: Guest users only, inactive 365 days
  Reviewers: self, fallback = partner owner
  No response: Remove access, auto-apply
  Denied: block 30 days, then delete
  Recurrence: quarterly
```

**3. Key trade-offs**

- **Guests approving themselves** works for thousands of accounts. But for anything about finance, use owners or sponsors as reviewers.
- **Deleting those who do not reply** clears the backlog fast. It will also catch a few real users. The 30-day block makes that acceptable.
- **Entitlement management** needs Microsoft Entra ID Governance licences and process design. In return, every guest has an owner, a reason and an end date.
- **Limiting SharePoint to existing guests** slows quick sharing until people can easily find the access packages.

#### Follow-up question and quick answer

> **Follow-up:** A partner's engineer leaves their company. Does their guest account still work in your tenant?
>
> **Quick answer:** If their home is Entra ID and the employer disables them, they cannot sign in at home, so new sign-ins fail. Your guest object, its group memberships and any one-time code route stay until your own process removes them. That is why your expiry and reviews must close the account.

> 🔗 **Go deeper:** [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id)

### Q893. Scoping filter change disables 8,000 students

> **Scenario.** A university changes the filter for which users its Entra SCIM sends to a learning service. The next run sets 8,000 students inactive in exam week. Which safety checks were missing in Entra and in the service's SCIM endpoint, and how do you recover accounts and course data?

> **The idea:** Changing who is in scope can disable accounts in bulk. Preview the effect and limit how many can change at once.

#### Architectural answer

**1. Root cause / core challenge**

SCIM is a standard for copying users and groups from one system to another. A scoping filter decides which users are sent. Learn warns that saving one "triggers a new full sync".

Any user who "falls out of scope" has their account "disabled or deprovisioned". For a SCIM app, disabling is a `PATCH` request that sets `active` to `false`.

The filter rule itself caused it. Two documented traps fit 8,000 students:

- `EQUALS` is **case-sensitive**, so "Student" does not match "student".
- A scoping filter "will return false if the value is null / empty". So every student without the new attribute fell out of scope.

Two protections were missing in Entra:

- **No limit for accidental deletion.** The feature counts disables as well as deletes, and it is checked on each run (cycle).
- **No test before saving.** "Provision on demand" (sync one user now) lists "Test scoping filters" as a use. It shows the scope result for each user.

In the SaaS, the real damage came from treating "inactive" as "not enrolled". Enrolments and course progress were removed when they should only have been frozen. Learn's advice for SCIM apps is to support soft delete (`active=false`) and restore (`active=true`), and to keep returning the user.

Then "customers can recover when a user is accidentally disabled".

**How to prove it:**

- The audit log event "Update attribute mappings or scope" gives the time and the person. The provisioning logs show the Disable actions after it.
- Provision on demand for one affected student shows which rule failed.

**2. Production architectural fix**

1. **Stop more damage.** Pause the provisioning (sync) job.
2. **Set the safety switch before you change anything.** Turn on **Prevent accidental deletions**, with a limit and a notice email that someone reads.
   - Learn's page for app provisioning gives no default. The hybrid sync tools default to 500 deletes. So choose a number on purpose: 200, illustrative.
   - Above the limit, the job goes into quarantine (paused for checking). The held changes appear in the logs as `StagedAction` or `StagedDelete` entries.
3. **Fix the filter and test it.** Correct the rule. Then run provision on demand for some students, one at a time. Check that each shows "in scope".
4. **Turn accounts on again in two ways at once.**
   - Saving the fixed filter starts a full run. It matches each student again and sends `active=true`.
   - That can take hours. Learn's rough formula for a first run is 0.01–0.08 minutes for each assigned object. That gives about 80–640 minutes for 8,000 users (illustrative).
   - So also ask the SaaS to turn on, in bulk, every account that was turned off by this tenant's sync during the incident time.
5. **Recover the course data.**
   - If the SaaS only marked the users, linking them again is a small data fix.
   - If it removed enrolments or deleted submitted work, restore those tables from a point-in-time backup, or replay the enrolment event history. Then check against the registrar's enrolment list.
   - Give more time on exam deadlines to anyone affected.
6. **Guardrails in Entra.**
   - Alert on changes to scope or mappings. Require a second approver and a provision-on-demand test.
   - Practise on a test enterprise app that points at the SaaS test system.
   - Prefer assigning a group, whose members you can see in advance, over attribute filters on fields that can be empty.
   - For apps where silent removal is worse than an old account, set **skip out of scope deletions**.
7. **Guardrails in the SaaS.** `active=false` means "cannot sign in" and nothing else. Data is deleted only after a hard `DELETE` and a waiting period (30 days, illustrative). Alert the customer when one run turns off an unusual share of a tenant's users.

```csharp
// Shape only: SCIM user PATCH, deactivation is reversible
foreach (var op in patch.Operations)
{
    if (!op.Path.Equals("active", StringComparison.OrdinalIgnoreCase)) continue;
    bool active = op.Value is bool b ? b
        : bool.Parse(op.Value.ToString()!);      // legacy "False" string
    if (active) await users.ReactivateAsync(id);  // restores sign-in only
    else
    {
        await users.SuspendAsync(id);           // blocks sign-in, keeps
        await anomaly.RecordDeactivation(tenant); // enrolments and grades
    }
}
return NoContent();
```

**3. Key trade-offs**

- **A low limit** catches mistakes. But it also stops real mass changes, such as graduation or a new term. Plan those as approved releases.
- **Skip out of scope deletions** stops this incident. But people who leave keep active SaaS accounts until another process removes them.
- **Turning off but keeping data** costs storage and a clean-up job. But you can undo an outage.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the SaaS reply with errors when too many deactivations arrive?
>
> **Quick answer:** Entra retries failures and counts them in escrow (its failure counter), which can quarantine the job and block real changes too. Accept the request, make it harmless (sign-in only) and alert the customer. Keep the limit in Entra, where the admin can release or reject the changes.

> 🔗 **Go deeper:** [Q476. One query filter for tenant and soft delete leaks leavers](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) · [Imperative, declarative and idempotent](#az-iac/h-imperative-declarative-and-idempotent)

### Q894. SCIM group PATCH for a 50,000-member group

> **Scenario.** A project tool's new SCIM endpoint rewrites the whole member list on every group membership change. A customer's 50,000-member group makes the first sync take four days, and Entra puts the job in quarantine. How do you redesign PATCH handling, paging and throttling (limiting requests)?

> **The idea:** SCIM sends group changes a few at a time. Apply each change, not a rewrite of the whole list.

#### Architectural answer

**1. Root cause / core challenge**

SCIM sends group membership as **changes only** (deltas). Learn's examples are `PATCH /Groups/{id}` with `"op": "Add"` or `"op": "Remove"` on `path: members`. The expected reply is `204 No Content`. But the tool's endpoint turned each change into "delete all members, insert the full list".

In the first run, the 50,000 members arrive over many PATCH requests. So the work grows with the square of the group size.

- With an illustrative 100 members per request, that is 500 requests.
- Each one rewrites about 25,000 rows on average.
- That is around 12.5 million writes for one group, all while the group is locked.

Learn's rough first-run estimate (0.01–0.08 minutes for each user, group and member) gives 8–67 hours for 50,000 objects. Four days is even longer than that.

Slow PATCH calls time out and fail. Learn's escrow (failure counting) rules explain the quarantine:

- Failures are checked once there are 5,000.
- A job goes into quarantine above 40% failures or 40,000 failures.
- Group member failures are **reference failures**. They do not count towards the 40%, but they count towards an **absolute 60,000**.
- In quarantine, runs happen only once a day. After four weeks the job is turned off.

Two more likely faults:

- Ignoring `excludedAttributes=members` on `GET /Groups`. Then every lookup builds a list of 50,000 members.
- Returning the full member list in PATCH replies, which Learn calls "not advisable".

**How to prove it:**

- Plot PATCH time and rows written per request against group size.
- Read the quarantine reason from `GET .../synchronization/jobs/{jobId}`. Look for `EncounteredEscrowProportionThreshold`.

```mermaid
sequenceDiagram
  participant E as Entra provisioning
  participant S as SCIM endpoint
  participant D as Database
  E->>S: PATCH group, Add members batch
  Note over S,D: Before: rewrite all members
  S->>D: delete 50,000 rows, insert 50,000 plus batch
  Note over S,D: After: apply the delta only
  S->>D: insert batch rows, skip duplicates
  S-->>E: 204 No Content
```

**2. Production architectural fix**

1. **Unblock the customer.** For a while, leave the huge group out of scope. Release the fix, then restart the job through Graph. A restart can clear the quarantine and the failure count. It runs a full first run again.
2. **Handle PATCH as changes to single rows, in sets.**
   - Match `op` ignoring capital letters. Entra sends `Add`, `Replace` and `Remove`.
   - `Add` members becomes an insert that is safe to repeat. `Remove` becomes a delete by key.
   - Accept both forms of remove: the list of values, and the filtered path `members[value eq "id"]` that the `aadOptscim062020` flag sends.
   - Lock only single rows, keyed `(tenant_id, group_id, user_id)`, never the whole group.
   - Return `204` with no body.
3. **Make reads cheap.**
   - Obey `excludedAttributes=members`.
   - Support `filter=displayName eq "..."`. Group names must be unique so Entra can match them.
   - Return lists in pages with `startIndex` and `count`, in a `ListResponse` with `totalResults`, as RFC 7644 section 3.4.2.4 says.
4. **Limit requests in a way that protects others and does not make things worse.**
   - Give each tenant its own token bucket (a request allowance), so one customer's sync cannot block the others (a bulkhead).
   - Over the limit, return `429` with `Retry-After`.
   - The SCIM docs do not say if Entra changes its speed because of `Retry-After`. So use 429 only as a last choice. Each one is a failure that is retried later and counts towards escrow. Have enough capacity for Entra's normal speed to succeed.
5. **Advice to customers.** Suggest app roles or smaller assigned groups, or several sync jobs whose scopes do not overlap.
6. **Guardrails.** In CI, run Microsoft's SCIM validator (test tool) and a load test with a made-up group of 50,000 members. Alert when PATCH p95 time goes over a limit (500 ms, illustrative).

```sql
-- Shape only (PostgreSQL): one PATCH Add operation
INSERT INTO group_members (tenant_id, group_id, user_id)
SELECT @tenant, @group, unnest(@user_ids::uuid[])
ON CONFLICT (tenant_id, group_id, user_id) DO NOTHING;

-- One PATCH Remove operation
DELETE FROM group_members
WHERE tenant_id = @tenant AND group_id = @group
  AND user_id = ANY(@user_ids::uuid[]);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delta PATCH with one row per member | Work grows evenly, no group lock | Must accept duplicates and both forms of remove |
| Apply later through a queue | Smooths peaks | Reads may be behind. Harder to report errors to Entra |
| 429 per tenant | Protects other tenants | Adds escrow failures if used too much |
| No group sync, app roles | Simplest | Customers lose access driven by groups in the app |

#### Follow-up question and quick answer

> **Follow-up:** Entra sends a `Replace` on members. Do you go back to rewriting the list?
>
> **Quick answer:** No. Load the new IDs into a temporary table and apply one set-based difference in a single transaction: insert the missing rows and delete the extra ones. The cost then depends on the size of the change, not on deleting and inserting 50,000 rows again.

> 🔗 **Go deeper:** [Q242. One tenant's import starves 2,000 small tenants](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants) · [Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows)

## Workload identities: managed identities and workload identity federation (Q895–Q900)

A **workload identity** lets software sign in without a person. These cases show how to do that without stored secrets.

### Q895. Environment subject breaks GitHub federated credentials

> **Scenario.** A finance company moves GitHub Actions deployments to environments with required reviewers. Every production deployment now fails with "no matching federated identity record", while development still works. What changed in the token's subject claim, and how do you design trust per repository, branch and environment?

> **The idea:** A cloud trusts a pipeline by matching the token's subject text. Using an environment changes that text.

#### Architectural answer

**1. Root cause / core challenge**

GitHub builds the OIDC `sub` (subject) claim from the job's details, and **an environment comes first**. GitHub's docs say the subject "includes the environment name when the job references an environment". The branch form applies "only if the job doesn't reference an environment".

| Job | `sub` |
|---|---|
| Push to `main`, no environment | `repo:ORG/REPO:ref:refs/heads/main` |
| Any ref, `environment: production` | `repo:ORG/REPO:environment:production` |
| Pull request, no environment | `repo:ORG/REPO:pull_request` |
| Tag, no environment | `repo:ORG/REPO:ref:refs/tags/TAG` |

A federated credential is a trust setting: Azure accepts a token from GitHub, with no stored secret. The production identity's credential trusted the `ref:refs/heads/main` subject. Adding `environment: production` changed the subject, so nothing matched. Matching is exact. Since 2024 it is **case-sensitive** for issuer, subject and audience. Standard credentials do not accept wildcards (`*` patterns).

Development still works because its job does not use an environment, or has a matching credential.

**Read the error code, not only the text:**

| Code | Meaning |
|---|---|
| `AADSTS700213` | No record matches the subject sent. The message shows the subject and notes that matching is case-sensitive. This is the error here. |
| `AADSTS700211` | No record matches the issuer. |
| `AADSTS70021` | General "no matching federated identity record". Learn lists it for the few minutes while a new credential is copied to all servers. |

**How to prove it:**

- The `AADSTS700213` message shows the subject that was sent. Compare it with `az identity federated-credential list`.
- Check capital letters too. "Production" in the workflow will not match "production" in the credential.

**2. Production architectural fix**

1. **Unblock.**
   - Add a credential on the production identity with the subject `repo:ORG/payments:environment:production`, exactly as the error shows it.
   - Set the audience to `api://AzureADTokenExchange`.
   - Wait a few minutes for it to spread, then run again.
2. **One user-assigned identity for each repository and environment.** A user-assigned managed identity is an Azure identity you create and manage yourself.
   - For example `id-payments-prod`, with Azure RBAC (access rights) only on production.
   - Identities that can write trust **only** `environment:` subjects.
   - Branch subjects are kept for read-only identities, such as a check for changes (drift) on `main`.
   - No identity that can write trusts `pull_request`. That subject has its own risk: [Q896](#sa-m18/h-q896-pull-request-subject-reached-production).
3. **Let GitHub enforce the path, because the subject only names the environment.**
   - On `production`, set required reviewers and block self-review.
   - Add deployment branch and tag rules, so only `main` or release tags can use it.
   - Check your plan. On Free, Pro and Team, GitHub says required reviewers work only in **public** repositories. Confirm your plan covers private ones before you depend on this check.
4. **Stay under the limit.** Learn allows at most **20 federated credentials for each app or user-assigned managed identity**. Twelve services in three environments on one identity would need 36.
5. **Plan for changes to the subject format.**
   - A custom subject template (`include_claim_keys`) changes the whole `sub`. So every credential must change with it.
   - GitHub's change log says repositories created, renamed or moved after 15 July 2026 get an **immutable** (never changing) subject with owner and repository IDs. For example `repo:octocat@123456/my-repo@456789:ref:refs/heads/main`. Existing repositories can choose to switch.
   - Create credentials from GitHub's preview endpoint, not by hand.
6. **Flexible credentials.**
   - Learn's page, updated in September 2026, labels them **preview**.
   - For GitHub they must match `sub` plus `repository_id` or `repository_owner_id`. From the CLI you need `az rest`.
7. **Guardrails.**
   - Declare credentials as code (Bicep) from a table of repositories and environments.
   - An Azure Policy that denies `federatedIdentityCredentials` outside the platform pipeline stops one-off trust settings.

```yaml
# Shape only - check the current docs
jobs:
  deploy-prod:
    environment: production        # sub = repo:ORG/payments:environment:production
    permissions: { id-token: write, contents: read }
    runs-on: ubuntu-latest
    steps:
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
# az identity federated-credential create -g rg-id --identity-name id-payments-prod \
#   --name gh-prod --issuer https://token.actions.githubusercontent.com \
#   --subject repo:ORG/payments:environment:production --audiences api://AzureADTokenExchange
```

**3. Key trade-offs**

| Design | Gain | Cost |
|---|---|---|
| Environment subjects, one identity per repository and environment | Approvals are part of the trust | More identities to manage. Reviewers on private repositories depend on the GitHub plan |
| Branch subjects | Simple | Anyone who can push to the branch can deploy |
| Custom or immutable subjects | Still work after renames. Tighter link | Every credential must be created again at the switch |
| Flexible wildcard credentials | Fewer credentials | Preview, per Learn. Wider matches |

#### Follow-up question and quick answer

> **Follow-up:** Production deployments run through a central reusable workflow. Can the credential require it?
>
> **Quick answer:** The default `sub` describes the calling repository, not the reusable workflow. Add `job_workflow_ref` to a custom subject, or match it in a flexible credential, so only that fixed workflow at an approved ref can get tokens. Then create the affected credentials again at the switch.

> 🔗 **Go deeper:** [6. GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)

### Q896. Pull request subject reached production

> **Scenario.** A software company's trust setting accepts the GitHub pull_request subject, so preview builds can deploy. A contributor's pull request workflow used it to push straight to production. Why did it match? How do you limit subjects, environments and approvals, given that wildcard matching here has unclear documentation?

> **The idea:** A trust rule matches only what the subject says. A pull request subject doesn't say which request or who wrote it.

#### Architectural answer

**1. Root cause / core challenge**

A job started by a pull request, with no environment, gets the subject `repo:ORG/REPO:pull_request`. That text names no branch, no pull request (PR) number, no author and no workflow file. **Every** job in **every** pull request workflow in the repository has the same subject.

The workflow that runs is the pull request's own version. So a contributor who can push a branch can edit it, or add one, and the token still matches. The credential was on an identity that also had production rights. So two things were too wide:

- **who can get a token** (the subject);
- **what the token can do** (Azure RBAC, the access rights).

Forks (copies of the repository owned by others) are a different case. For pull requests from forks, GitHub changes write permissions, including `id-token: write`, into read. This is so unless an admin has allowed write tokens for fork pull request workflows.

So an outsider's fork usually gets no OIDC token. An insider with branch access does.

Wildcards would not have helped:

- Standard federated credentials do not allow wildcards in any property.
- **Flexible federated identity credentials** add `matches` with `*` and `?`.
  - The scenario says the documentation is unclear. On their status, the official sources in fact agree: they are **preview**.
  - The Learn page (updated 2026-09-30) says preview. Microsoft's February 2025 Entra news listed them under new public previews.
  - They must also match `repository_id` or `repository_owner_id`. Azure CLI and Terraform do not support them yet.
- In any case, a wildcard *widens* a match. It never makes it narrower.

**How to prove it:**

- **Entra:** the service principal sign-in logs for the identity at the time of the push.
- **GitHub:** the run's claims (`event_name`, `ref` = `refs/pull/N/merge`, `job_workflow_ref`, `actor`) and the pull request changes to `.github/workflows/`.
- **Azure:** the Activity Log entries written by that identity.

```mermaid
flowchart LR
  PR["Contributor PR workflow"] -->|"sub: repo:org/app:pull_request"| ENTRA["Microsoft Entra ID"]
  MAIN["Deploy job on main"] -->|"sub: repo:org/app:environment:production"| ENTRA
  ENTRA --> PREV["id-preview<br/>preview RG only"]
  ENTRA --> PROD["id-prod<br/>production"]
  GATE["Environment rules<br/>reviewers, main only"] --> MAIN
```

**2. Production architectural fix**

1. **Limit the harm.** Delete the `pull_request` credential from every identity with production rights. Tokens already given keep working until they expire. Undo the change, and keep the Activity Log as evidence.
2. **Split the identities.**
   - `id-preview` trusts `repo:org/app:pull_request`. It has Contributor on the preview resource group only.
   - It cannot write role assignments, and has no shared Key Vault and no production state storage.
   - Assume any pull request can get it, and keep what it can damage small enough for that.
3. **Production trusts only an environment subject.** `id-prod` trusts `repo:org/app:environment:production`. The GitHub `production` environment has:
   - required reviewers, with self-review blocked;
   - a deployment branch rule that allows only `main`.

   Branch rules check the run's `GITHUB_REF`. So a pull request job that names `environment: production` is rejected, because its ref is `refs/pull/N/merge`. Note that on Free, Pro and Team plans, required reviewers work only in public repositories. So a private repository needs GitHub Enterprise for that check.
4. **Fix the workflow as well as the repository.** Change the subject template with `include_claim_keys` = `["repo","context","job_workflow_ref"]`. Then trust only the reusable deployment workflow at `refs/heads/main`. GitHub warns that the template replaces the whole subject. So add the new credentials **before** you switch.
5. **Watch the new format.** Repositories created, renamed or moved after 2026-07-15 send immutable subjects, `repo:OWNER@ID/REPO@ID:...`. Match what yours really sends.
6. **Repository controls:**
   - CODEOWNERS (required owners for files) plus a ruleset that requires review of `.github/workflows/**`;
   - default `GITHUB_TOKEN` permissions set to read;
   - `id-token: write` only in deployment jobs;
   - no `pull_request_target` workflow that checks out pull request code.
7. **Guardrails:**
   - A nightly job lists the federated credentials on every identity with production rights. It fails if any subject is not an environment subject.
   - As an option, an Azure Policy that denies `Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials`, so only the platform pipeline can create them.

```shell
# shape only - check the current docs
az identity federated-credential create \
  --name gh-prod --identity-name id-app-prod \
  --resource-group rg-identity \
  --issuer https://token.actions.githubusercontent.com \
  --subject "repo:org/app:environment:production" \
  --audiences api://AzureADTokenExchange
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate preview and production identities | A hacked pull request reaches only preview | More identities and role assignments to manage |
| Environment subject plus reviewers | A check by a person and a check on the branch | Slower releases. Reviewers can cause delays |
| `job_workflow_ref` in the subject | Only the approved workflow can deploy | Every repository must move to reusable workflows |

#### Follow-up question and quick answer

> **Follow-up:** Can a contributor still use `id-preview` as a step towards production?
>
> **Quick answer:** Only if preview can reach production, so look for shared Key Vaults, shared Terraform state, rights to assign roles or network paths. Put preview in its own subscription, give `id-preview` no `Microsoft.Authorization/*/write`, and keep production secrets out of everything it can read.

> 🔗 **Go deeper:** [GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation)

### Q897. DR cluster has a new OIDC issuer

> **Scenario.** A shop rebuilds its AKS cluster in a paired region in a recovery test. Every pod using workload identity fails to get tokens, though namespaces, service accounts and managed identities are unchanged. What did the trust settings really trust, and how do you add workload identity to the recovery guide?

> **The idea:** Each cluster has its own token issuer. A rebuilt cluster needs its own trust entry before pods can sign in.

#### Architectural answer

**1. Root cause / core challenge**

Workload identity lets a pod get an Entra token with no stored secret. A federated credential on a user-assigned identity trusts three exact values:

- **issuer:** the address (URL) of the cluster's OIDC token issuer;
- **subject:** `system:serviceaccount:<namespace>:<serviceaccount>`;
- **audience:** `api://AzureADTokenExchange`.

The issuer URL is **different for each cluster**. It starts with `https://{region}.oic.prod-aks.azure.com`, followed by the tenant ID and an ID unique to the cluster. The DR (disaster recovery) cluster signs service account tokens with its own keys, and publishes them under its own issuer.

So the pod's token says "issuer B, `system:serviceaccount:orders:orders-api`". Entra has a credential only for issuer A. The lookup fails with `AADSTS700211: No matching federated identity record found for presented assertion issuer`.

The message names the DR issuer. Having the same namespace and service account names does not help, because the issuer is half of the key.

A second limit is waiting behind the fix: **20 federated credentials per identity**. Two clusters times 12 service accounts sharing one identity is 24 credentials, which does not fit.

**How to prove it:**

- For both clusters, compare `az aks show --query oidcIssuerProfile.issuerUrl` with `az identity federated-credential list` for each identity.
- Inside a failing pod, decode the `iss` claim of the token at `AZURE_FEDERATED_TOKEN_FILE`.
- Search the pod logs for AADSTS700211.

```mermaid
sequenceDiagram
  participant P as Pod in DR cluster
  participant E as Microsoft Entra ID
  participant I as DR cluster issuer
  P->>E: assertion iss=DR issuer, sub=system:serviceaccount:orders:orders-api
  E->>E: find credential with this issuer and subject
  E-->>P: AADSTS700211 no matching record for issuer
  Note over E,I: credential only names the primary issuer
  E->>I: after fix, fetch JWKS and verify
  E-->>P: access token
```

**2. Production architectural fix**

1. **Unblock the recovery test.**
   - Read the DR issuer URL.
   - For that issuer, create one credential for each (identity, namespace, service account).
   - Create them **one at a time**. Writing to one identity at the same moment returns 409.
   - Wait until they have spread. Learn warns that requests soon after creation can fail with AADSTS70021, so keep SDK retries on.
   - Restart the pods.
2. **Create the credentials as part of building the cluster.** The cluster module outputs `issuerUrl`. A workload identity module goes through a list of identities and service accounts, and creates the credentials one by one. Argo CD or Flux (GitOps deployment tools) release workloads **only after** that step succeeds.
3. **Decide what "in advance" means.** You cannot create a credential for a cluster that does not exist yet, because you know its issuer only after you create it.
   - **Warm standby:** keep the DR cluster built and made small. Then its credentials exist and are tested in every drill.
   - **Build when needed:** the pipeline above is the step in the recovery guide.
4. **Plan for the limit of 20 credentials.**
   - Prefer one identity for each workload and environment, not one shared identity.
   - For each identity, count clusters times service accounts.
   - Above the limit, look at AKS **identity bindings**. They use one credential per identity across many clusters. Then Kubernetes RBAC decides which service accounts may use it.
   - Check their status first. The Azure China copy of the page calls them preview, several SDKs need beta packages, and API server VNet integration is not supported.
5. **Check the cluster settings in the DR template:**
   - OIDC issuer on (on by default for new Standard clusters on 1.34+, and it cannot be turned off);
   - workload identity turned on;
   - pods labelled `azure.workload.identity/use: "true"`.
6. **Guardrails:**
   - **Issuer check:** a nightly job compares the issuers of all clusters with the issuers on all credentials. It alerts on any cluster with no matching credentials.
   - **DR quick test:** a test pod in each namespace gets a token before traffic moves.

```bicep
// shape only - check the current docs
@batchSize(1)
resource fic 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = [for sa in serviceAccounts: {
  name: '${clusterName}-${sa.ns}-${sa.name}'
  parent: uami
  properties: {
    issuer: aksIssuerUrl
    subject: 'system:serviceaccount:${sa.ns}:${sa.name}'
    audiences: [ 'api://AzureADTokenExchange' ]
  }
}]
```

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Warm standby DR cluster with credentials in place | Failover needs no identity work | You pay for the running cluster. Settings may drift apart |
| Credentials created in the rebuild pipeline | No idle cluster | The time to spread is added to the RTO (recovery time target) |
| Identity bindings | One credential across many clusters | Check the status. Beta SDKs. RBAC set-up |

#### Follow-up question and quick answer

> **Follow-up:** Can the DR cluster just reuse the main cluster's issuer and signing keys?
>
> **Quick answer:** No. AKS creates and manages the issuer and keys for each cluster, and you cannot import them. Changing keys with `az aks oidc-issuer rotate-signing-keys` keeps the same issuer URL, so it is safe, but a new cluster always means a new issuer. Plan credentials, or identity bindings, around that.

> 🔗 **Go deeper:** [Workload identity: how a pod proves who it is](#k8s-security/h-workload-identity-how-a-pod-proves-who-it-is) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q898. Recreated scale set loses its managed identity

> **Scenario.** A bank redeploys a VM scale set from its template, and the system-assigned managed identity returns with a new ID. Overnight jobs fail against Storage and Azure SQL, whose permissions point to the old ID. When do you choose user-assigned identities, and how do you manage their life?

> **The idea:** A **system-assigned identity** dies with its resource. A user-assigned one lasts, so permissions survive redeployment.

#### Architectural answer

**1. Root cause / core challenge**

A managed identity is an identity that Azure manages for a resource, with no password for you to keep. A system-assigned identity is a service principal that is **created and deleted with its resource**. The redeploy deleted and recreated the scale set (a group of identical VMs).

So Entra created a new service principal with a new object (principal) ID and a new client ID.

Two things were linked to the old identity:

- **Azure RBAC** (access rights) links role assignments to the principal ID. Microsoft says these assignments are **not** deleted when the identity goes. They stay as "Identity not found", with `ObjectType` Unknown. They still count towards the subscription's limit on role assignments. The new identity has none.
- **Azure SQL** stores a SID (security ID) for a contained user (a user stored in that database) created `FROM EXTERNAL PROVIDER`. For a service principal or managed identity, that SID is the **client ID** as `binary(16)`, not the object ID. The new identity has a different client ID, so the login fails. Running `CREATE USER` again also fails, because a user with the same display name (the scale set's name) already exists.

A side effect: managed identity tokens are cached for about 24 hours for each resource. So fixes made through group membership can take hours to apply.

**How to prove it:**

- Compare `az vmss show --query identity.principalId` with `az role assignment list --assignee`.
- Use `Get-AzRoleAssignment`, filtered to `ObjectType -eq "Unknown"`.
- In SQL, compare each user's `sid` with the identity's client ID:

```sql
-- shape only - check the current docs
DECLARE @clientId uniqueidentifier = '<identity-client-id>';
SELECT name, sid,
  CASE WHEN sid = CONVERT(varbinary(16), @clientId)
       THEN 'match' ELSE 'stale' END AS status
FROM sys.database_principals
WHERE type = 'E';

-- repair: script grants first, then
-- DROP USER [vmss-batch];
-- CREATE USER [vmss-batch] FROM EXTERNAL PROVIDER;
-- ALTER ROLE db_datawriter ADD MEMBER [vmss-batch];
```

**2. Production architectural fix**

1. **Tonight:**
   - Give the new identity its Storage data roles at the smallest scope.
   - Write a script of the old SQL user's role memberships and grants. Then drop the user, create it again and grant them again.
   - Delete the leftover role assignments.
   - Run the batch job again.
2. **Lasting fix: a user-assigned identity** (one you create as its own resource).
   - Create `id-batch-prod` in a long-life identity resource group with a `CanNotDelete` lock.
   - Give it Storage roles and create its SQL user **once**.
   - The scale set refers to it through `identity.userAssignedIdentities`. So you can rebuild the scale set as often as you like.

   Microsoft's advice supports this. It recommends user-assigned identities for:
   - copied (replicated) resources;
   - access needed before the resource is deployed;
   - resources created and deleted often;
   - cases where creating identities needs approval.

   It keeps system-assigned for audit of each resource, and for permissions that should end with the resource.
3. **Update the code.** With more than one identity attached, name the one you want.
   - Use `ManagedIdentityCredential` with the user-assigned client ID, or `ManagedIdentityClientId` on `DefaultAzureCredential`.
   - In the SQL connection string, set `Authentication=Active Directory Managed Identity` and set `User Id` to the client ID.
4. **Manage its whole life as code.**
   - **One template:** a single Bicep module creates the identity, its role assignments and a pipeline step that creates the SQL user. No manual grants in the portal.
   - **Name and owner:** name it `id-<workload>-<env>`, tag it with an owning **team**, not a person, and record it in the CMDB (the list of IT assets).
   - **Who can attach it:** limit who has Managed Identity Operator. Anyone who can attach the identity to a server gets its permissions.
   - **Access reviews:** Conditional Access does not cover managed identities, so check them through reviews.
5. **Guardrails:**
   - **Clean up leftovers:** a weekly job removes role assignments for unknown identities, and reports SQL users whose SID matches no live identity.
   - **Deployment checks:** deployment what-if (a preview of changes) flags any change to `identity` on production servers.
   - **Policy (shape only):** a custom Azure Policy reports system-assigned identities on batch scale sets in production subscriptions.

**3. Key trade-offs**

- **User-assigned** survives rebuilds and needs fewer role assignments. One identity on four VMs needs two assignments, not eight. The cost: you must delete it by hand, and it is shared. So one break-in reaches every resource that has it.
- **System-assigned** gives audit for each resource and removes the identity automatically, but not its role assignments. It suits single, long-life resources.
- **Giving SQL access to an Entra group** survives a change of identity. But a change of membership reaches the identity's cached token only after hours.

#### Follow-up question and quick answer

> **Follow-up:** Why not give every batch job one shared user-assigned identity?
>
> **Quick answer:** Then every job's permissions sit behind one credential. Logs would show the identity, not which job acted, so you lose clear records and least access. Use one identity for each job and environment, and add the resource ID to app logs when you need to know which machine acted.

> 🔗 **Go deeper:** [System-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q899. Managed identity replaces a multi-tenant app secret

> **Scenario.** A backup software supplier's app reads 500 customers' storage with a secret held in the supplier's tenant, and secret changes caused two outages this year. A managed identity can now act as a federated credential (GA since May 2025). How do you remove the secret, and what changes for customers?

> **The idea:** A shared secret used for every customer makes each change risky. A managed identity can prove who the app is without one.

#### Architectural answer

**1. Root cause / core challenge**

The secret is a credential on the supplier's **app registration** in the supplier's own (home) tenant. All 500 customer tenants have a service principal for that one app. Every token request, for every customer, proves identity with that one secret.

So changing (rotating) the secret affects everyone. Every worker must get the new value before the old one is removed. Any worker that misses it fails for all customers at once. That is what happened in both outages. The secret is also the supplier's most valuable credential: whoever holds it can act in 500 tenants.

The statement in the scenario is correct. Microsoft's identity blog announced managed identity as a federated identity credential as GA on **2025-05-08**, for single-tenant and multi-tenant apps. It works like this:

- A **user-assigned** identity in the supplier's tenant gets a token for the audience `api://AzureADTokenExchange`.
- The app's federated credential trusts the issuer `https://login.microsoftonline.com/{vendorTenant}/v2.0`. The subject is the identity's **principal ID**.
- The worker sends that token as a **client assertion** (proof used instead of a secret) to the *customer's* tenant address. It receives an app token for `https://storage.azure.com/.default`.

Learn's limits:

- The identity and the app registration must be in the **same tenant**.
- Other tenants work. Other clouds do not.
- The portal accepts only user-assigned identities.
- No wildcards, and at most 20 federated credentials per app.

**2. Production architectural fix**

1. **Create the identities.** Use one user-assigned identity for each region or stamp (deployment copy) in the supplier's tenant, each with a delete lock. Attach them to the servers that run the workers. Add one federated credential per identity to the app. That is well within the limit of 20.
2. **Change the credential, not the app.** Keep the same app ID. Then customers' consent, service principals and storage role assignments do not change. Cache tokens for each customer tenant, never across tenants.

```csharp
// shape only - check the current docs
var mi = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(miClientId));
var ctx = new TokenRequestContext(
    new[] { "api://AzureADTokenExchange/.default" });

TokenCredential ForTenant(string customerTenantId) =>
    new ClientAssertionCredential(customerTenantId, appClientId,
        async ct => (await mi.GetTokenAsync(ctx, ct)).Token);

var blobs = new BlobServiceClient(customerAccountUri,
    ForTenant(customerTenantId));
```

3. **Release with both credentials working.**
   - Put the new method behind a setting for each tenant.
   - Start with 5 internal or friendly tenants. Then move in groups of about 50 (illustrative).
   - If the new method fails, fall back to the secret, and log every fallback.
   - The secret stays valid the whole time.
4. **Remove the secret.** Wait until there are no fallbacks across a full backup cycle. Then delete the secret from the app. As an option, add an app management policy that blocks new passwords on apps (check the licence).
5. **Close the multi-tenant side gap.** Turn on **app instance property lock**. It locks the checking and signing credentials on the app's service principals in customer tenants. Learn says it is on by default for apps created since June 2026. This older app needs you to turn it on. Without it, an admin on the customer side could add a credential to the supplier's service principal.
6. **Protect the new most valuable thing.** Whoever can run code on a server with the identity, or attach it somewhere else, can now act in 500 tenants. So:
   - limit Managed Identity Operator;
   - alert on the identity's assign action in the Activity Log;
   - review where the identity is assigned.

   Never recreate the identity without care. The credential's subject is its principal ID.

**What changes for customers:** nothing technical, while the app ID stays the same. No new consent and no new role assignments. A new app, or a new app ID, would mean all 500 must consent and grant again. Tell them anyway.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Managed identity as the credential | No secret to change or leak. Same app ID | Workers must run on Azure servers with a user-assigned identity |
| Certificate in Key Vault | Works anywhere | Still a credential to change and share out |

#### Follow-up question and quick answer

> **Follow-up:** A customer leaves. How do you show that you have lost access to their storage?
>
> **Quick answer:** The customer deletes the supplier's service principal or its storage role assignments, and then new token requests to their tenant fail, whatever credential you hold. Tokens already given work until they expire, so say "within the token lifetime". Show the failed token requests in your logs for that tenant.

> 🔗 **Go deeper:** [Client credentials with a federated credential trusting a managed identity](#sec-oauth-flows/h-6-client-credentials-with-a-federated-credential-trusting-a-managed-identity) · [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else)

### Q900. Build agents running as a departed engineer

> **Scenario.** A data team's unattended build agents sign in to the Azure CLI each morning with an engineer's device code, so pipelines run as that engineer. When the engineer left, nightly loads failed for a week. Do you use managed identities, workload identity federation or a service principal with a certificate, and why?

> **The idea:** Automation must not run as a person. Give it its own identity, so it survives leavers and has only what it needs.

#### Architectural answer

**1. Root cause / core challenge**

`az login --use-device-code` creates a **session for one person** (a delegated user session). The Azure CLI stores the engineer's refresh token in the build agent's profile. Every job on that agent then acts as the engineer, with all their roles.

The leaver process disabled the account, and Entra cancelled the refresh tokens. Nobody can answer a device code prompt at night on an agent with no screen. So the data loads failed. The failure alerts went to the engineer's own mailbox. That is why it took a week to notice.

Three risks were hidden under the outage:

- **A credential that could be stolen.** A person's refresh token was on a shared disk. It worked for every resource that person could reach.
- **No clear record of who acted.** Logs named a person, not a pipeline.
- **A way for phishing.** Device code flow is a known phishing method. Microsoft recommends blocking it "wherever possible" with the Conditional Access authentication flows condition.

**How to prove it:**

- Sign-in logs, user sign-ins, filtered to authentication protocol = device code and that user.
- The `~/.azure` token caches on the agents.
- Failed CLI calls with `AADSTS50057` (account disabled) from the date the engineer left.

**2. Production architectural fix**

1. **Today:**
   - Clear the CLI caches on every agent (`az logout`).
   - List each pipeline and the resources it touched.
   - Move the nightly loads to a temporary workload identity (an identity for apps and jobs), not to another person.
2. **The default: workload identity federation through the service connection.**
   - Workload identity federation (WIF) lets a pipeline sign in with no stored secret.
   - Microsoft recommends WIF for Azure Resource Manager service connections (saved links from Azure DevOps to Azure), backed by an app registration or a user-assigned identity. Secret-based choices stay only for old set-ups.
   - The pipeline gets a short-life token for each job, limited to the connection.
   - Pipeline permissions, approvals and checks decide which pipelines may use it.
   - It works on Microsoft-hosted agents and your own (self-hosted) agents.
   - New connections use the Entra issuer. The Azure DevOps issuer ends on **2027-07-01** for public cloud, single-tenant connections, so convert old ones. On GitHub Actions, the same idea is subjects limited to an environment.
3. **Managed identity on the agents** suits your own agents in Azure, such as Managed DevOps Pools with a user-assigned identity. But the identity belongs to the **machine**. Every job on the pool can use it, including pull request builds. Keep it for separate production pools or for setting up agents.
4. **A service principal with a certificate** is the backup choice for CI outside Azure that cannot create OIDC tokens. Keep the certificate in Key Vault or an HSM, so it cannot be exported. Renew it automatically, and never use a client secret.
5. **Ask where the job should run.** A nightly data load is a scheduled job, not a build. Run it in Data Factory or Fabric pipelines with their own managed identity. Keep CI for deployment.
6. **Limit the identities.** Use one user-assigned identity for each environment and data area, with:
   - Storage Blob Data Contributor on the landing container;
   - a contained SQL user (a user stored in that database);
   - no Contributor on the whole subscription.
7. **Guardrails:**
   - **Device code:** block it with a Conditional Access authentication flows policy. Run it in report-only first, and leave out only named device cases.
   - **Location for app registrations:** Conditional Access for workload identities can block single-tenant service principals outside known IP ranges. It needs Workload Identities Premium and does not cover managed identities.
   - **Ownership:** every workload identity has an owning **team**, and alerts go to a team channel.

```yaml
# shape only - check the current docs
- task: AzureCLI@2
  inputs:
    azureSubscription: sc-data-prod-wif  # WIF service connection
    scriptType: bash
    scriptLocation: inlineScript
    inlineScript: |
      az storage blob upload-batch --auth-mode login \
        --account-name stdataprod --destination raw --source ./out
```

**3. Key trade-offs**

| Option | Strong point | Weak point | Choose when |
|---|---|---|---|
| WIF service connection | No secret. Limited to each connection. Approvals and checks | Whoever can change the pipeline file controls the access | Default for Azure DevOps and GitHub |
| Managed identity on agents | No secret. No federation set-up | Every job on the pool shares it | Separate production pools hosted in Azure |
| Certificate service principal | Runs anywhere | Renewal work and theft risk stay | CI outside Azure with no OIDC |

#### Follow-up question and quick answer

> **Follow-up:** A pipeline author can still use the federated token during the job. Is that not the same risk?
>
> **Quick answer:** It is smaller. The token lives a short time, works for one connection and is tied to a named pipeline, not to all a person's access. The real control is who can change pipelines that use the production connection. So add branch protection, a required template check and approvals on that connection.

> 🔗 **Go deeper:** [Lock down device code and implicit with policy and scripts](#sec-oauth-flows/h-7-lock-down-device-code-and-implicit-with-policy-and-scripts) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)


### Q1001. MFA stops the nightly script that signs in as a person

> **Scenario.** A logistics firm has about 40 scripts that sign in to Azure with user names and passwords, and two emergency accounts with passwords only. After Azure began to require MFA, several jobs can no longer create or delete resources. How do you find every affected sign-in, and what do you change? The numbers are for illustration.

> **The idea:** A script can't answer a second-factor prompt. So automation needs its own identity, and people need a strong second factor.

#### Architectural answer

**1. Root cause / core challenge**

MFA (multifactor authentication) means a second proof of who you are, besides the password. Azure now requires it for **user accounts**. Since October 2024 this covers the Azure portal and Entra admin centre. From 1 October 2025 it has been rolling out to the Azure CLI, Azure PowerShell, infrastructure as code tools and REST calls that create, update or delete resources. Reading doesn't require it.

So a job can look healthy while it only reads, then fail at its first change. A "user account used as a service account" is still a user. Managed identities and service principals (app identities) aren't affected.

Some code also sends a user name and password directly. This is the ROPC flow, and it can't work with MFA.

**How to prove it:**

- Entra sign-in logs: user sign-ins to Azure tools that run at fixed times or from servers.
- Code search for `az login -u`, `UsernamePasswordCredential`, `AZURE_USERNAME` and `AZURE_PASSWORD`.
- The Azure Policy for MFA self-enforcement in audit mode, which reports requests that would be blocked.

**2. Production architectural fix**

1. **Today:** list the failed jobs with an owner for each. Let a person with MFA run the urgent change.
2. **Jobs inside Azure:** use a managed identity (an identity Azure looks after, with no secret).
3. **Pipelines:** use workload identity federation (sign-in with no stored secret).
4. **Scripts outside Azure:** use a service principal with a certificate.
5. **Give each identity only the roles it needs**, on the smallest scope. Don't copy the old user's roles.
6. **Emergency accounts:** set up a passkey or certificate sign-in. Store them apart, and test them on a schedule.
7. **Guardrail:** require MFA with Conditional Access, and alert on any password-only sign-in attempt.

**3. Key trade-offs**

| Option | Strong point | Weak point |
|---|---|---|
| Managed identity | No secret to renew | Only for work that runs on Azure resources that support it |
| Workload identity federation | No stored secret outside Azure | The other system must issue suitable tokens |
| Certificate service principal | Works almost anywhere | You must renew and protect the certificate |

The wrong fix is to exclude the script's account from the policy. Azure's own requirement ignores that exclusion.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop a new script from using a person's account next year?
>
> **Quick answer:** Make the right way easy: a template that creates a workload identity with an owner. Block password-based flows in code review, and review sign-in logs each month for user accounts that behave like jobs.

> 🔗 **Go deeper:** [Q900. Build agents running as a departed engineer](#sa-m18/h-q900-build-agents-running-as-a-departed-engineer) · [Q879. Conditional Access lockout and break-glass design](#sa-m18/h-q879-conditional-access-lockout-and-break-glass-design)

> **Module 18 is complete.** The answers continue in [Module 19 answers · Zero Trust and DevSecOps](#sa-m19).

## Summary

- Use flows that bind codes and tokens to the right session, and keep tokens out of places that log them.
- Check issuer, audience and keys properly, and plan for key changes and revocation delay.
- Roles answer who you are, while many rules also need facts about the item.
- Always keep a tested emergency way in, outside the policies that could lock you out.
- Give workloads their own identities with trust rules that are as narrow as possible.

## Next steps

- [Module 19 answers](#sa-m19)
- [Module 17 answers](#sa-m17)

## Sources

- [RFC 7636: PKCE](https://www.rfc-editor.org/rfc/rfc7636)
- [RFC 6749: OAuth 2.0 Authorization Framework](https://www.rfc-editor.org/rfc/rfc6749)
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700)
- [RFC 10017: OAuth 2.0 for Browser-Based Applications (info page)](https://www.rfc-editor.org/info/rfc10017)
- [RFC 10017: full text](https://www.rfc-editor.org/rfc/rfc10017)
- [AppAuth for Android](https://github.com/openid/AppAuth-Android)
- [ASP.NET Core OpenIdConnectOptions.UsePkce](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.authentication.openidconnect.openidconnectoptions.usepkce)
- [Microsoft identity platform refresh tokens](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens)
- [Microsoft identity platform access tokens](https://learn.microsoft.com/en-us/entra/identity-platform/access-tokens)
- [MSAL.NET client credential flows](https://learn.microsoft.com/en-us/entra/msal/dotnet/acquiring-tokens/web-apps-apis/client-credential-flows)
- [MSAL.NET token cache serialization](https://learn.microsoft.com/en-us/entra/msal/dotnet/how-to/token-cache-serialization)
- [MSAL.NET error handling and retries](https://learn.microsoft.com/en-us/entra/msal/dotnet/advanced/exceptions/msal-error-handling)
- [MSAL.NET retry policies](https://learn.microsoft.com/en-us/entra/msal/dotnet/advanced/exceptions/retry-policy)
- [Azure Identity for .NET authentication best practices](https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/best-practices)
- [Managed identity token acquisition, caching and retry on a VM](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/how-to-use-vm-token)
- [Microsoft Entra Workload ID on AKS](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview)
- [OAuth 2.0 on-behalf-of flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-on-behalf-of-flow)
- [Claims challenges, claims requests and client capabilities](https://learn.microsoft.com/en-us/entra/identity-platform/claims-challenge)
- [CAE-enabled APIs in applications](https://learn.microsoft.com/en-us/entra/identity-platform/app-resilience-continuous-access-evaluation)
- [Handle errors and exceptions in MSAL.js](https://learn.microsoft.com/en-us/entra/identity-platform/msal-error-handling-js)
- [MsalServiceException.Claims](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identity.client.msalserviceexception.claims)
- [Understanding MsalUiRequiredException](https://learn.microsoft.com/en-us/entra/msal/dotnet/advanced/exceptions/understanding-msaluirequiredexception)
- [ITokenAcquisition.ReplyForbiddenWithWwwAuthenticateHeader](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identity.web.itokenacquisition.replyforbiddenwithwwwauthenticateheader)
- [RFC 8693: OAuth 2.0 Token Exchange](https://www.rfc-editor.org/rfc/rfc8693)
- [IETF draft: OAuth Transaction Tokens (-11)](https://datatracker.ietf.org/doc/draft-ietf-oauth-transaction-tokens/)
- [IETF draft: Transaction Tokens -11 text](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-transaction-tokens-11)
- [RFC 8628: OAuth 2.0 Device Authorization Grant](https://www.rfc-editor.org/rfc/rfc8628)
- [Microsoft identity platform: device authorization grant](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code)
- [Entra External ID: supported features (device authorization supported)](https://learn.microsoft.com/en-us/entra/external-id/customers/concept-supported-features-customers)
- [Conditional Access: block authentication flows (device code)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-authentication-flows)
- [ASP.NET Core: work with SameSite cookies](https://learn.microsoft.com/en-us/aspnet/core/security/samesite)
- [RFC 8252: OAuth 2.0 for Native Apps](https://www.rfc-editor.org/rfc/rfc8252)
- [Microsoft identity platform: signing key rollover](https://learn.microsoft.com/en-us/entra/identity-platform/signing-key-rollover)
- [ConfigurationManager class (Microsoft.IdentityModel.Protocols)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identitymodel.protocols.configurationmanager-1)
- [JwtBearerOptions.RefreshOnIssuerKeyNotFound](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.authentication.jwtbearer.jwtbeareroptions.refreshonissuerkeynotfound)
- [.NET and .NET Core support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core)
- [NuGet: Microsoft.Identity.Web](https://www.nuget.org/packages/Microsoft.Identity.Web)
- [OpenID Connect Core 1.0, rotation of asymmetric signing keys](https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys)
- [RFC 7517: JSON Web Key](https://www.rfc-editor.org/rfc/rfc7517)
- [RFC 7638: JWK thumbprint](https://www.rfc-editor.org/rfc/rfc7638)
- [Access token claims reference](https://learn.microsoft.com/en-us/entra/identity-platform/access-token-claims-reference)
- [App manifest (Microsoft Graph format): requestedAccessTokenVersion](https://learn.microsoft.com/en-us/entra/identity-platform/reference-microsoft-graph-app-manifest)
- [Configure protected web API apps](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-protected-web-api-app-configuration)
- [Convert a single-tenant app to multitenant](https://learn.microsoft.com/en-us/entra/identity-platform/howto-convert-app-to-be-multi-tenant)
- [On-behalf-of flows with MSAL.NET](https://learn.microsoft.com/en-us/entra/msal/dotnet/acquiring-tokens/web-apps-apis/on-behalf-of-flow)
- [Continuous access evaluation](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation)
- [Secure applications with Continuous Access Evaluation](https://learn.microsoft.com/en-us/security/zero-trust/develop/secure-with-cae)
- [Revoke user access in an emergency](https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access)
- [Configurable token lifetimes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes)
- [Developer guidance for Conditional Access authentication context](https://learn.microsoft.com/en-us/entra/identity-platform/developer-guide-conditional-access-authentication-context)
- [Microsoft Graph change notifications overview](https://learn.microsoft.com/en-us/graph/change-notifications-overview)
- [TokenValidationParameters.DefaultClockSkew](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identitymodel.tokens.tokenvalidationparameters.defaultclockskew)
- [CAE strict location enforcement (Learn)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation-strict-enforcement)
- [Monitor and troubleshoot CAE (Learn)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/howto-continuous-access-evaluation-troubleshoot)
- [SigninLogs table reference (Azure Monitor)](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/signinlogs)
- [Global Secure Access source IP restoration (Learn)](https://learn.microsoft.com/en-us/entra/global-secure-access/how-to-source-ip-restoration)
- [Conditional Access adaptive session lifetime (Learn)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-session-lifetime)
- [Configure sign-in frequency (Learn)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/howto-conditional-access-session-lifetime)
- [Token protection in Conditional Access (Learn)](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection)
- [Shared device mode overview (Learn)](https://learn.microsoft.com/en-us/entra/identity-platform/msal-shared-devices)
- [Manage device identities: disable a device (Learn)](https://learn.microsoft.com/en-us/entra/identity/devices/manage-device-identities)
- [Configure group claims (Learn)](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-fed-group-claims)
- [Add app roles and get them from a token (Learn)](https://learn.microsoft.com/en-us/entra/identity-platform/howto-add-app-roles-in-apps)
- [Assign users and groups to an application (Learn)](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-user-or-group-access-portal)
- [directoryObject: checkMemberGroups (Microsoft Graph)](https://learn.microsoft.com/en-us/graph/api/directoryobject-checkmembergroups?view=graph-rest-1.0)
- [Proof-of-Possession tokens in MSAL.NET (Learn)](https://learn.microsoft.com/en-us/entra/msal/dotnet/advanced/proof-of-possession-tokens)
- [RFC 9449: OAuth 2.0 DPoP](https://www.rfc-editor.org/rfc/rfc9449.html)
- [RFC 8705: OAuth 2.0 mutual-TLS client authentication and certificate-bound tokens](https://www.rfc-editor.org/rfc/rfc8705.html)
- [OpenID Connect Core 1.0, section 5.7 claim stability](https://openid.net/specs/openid-connect-core-1_0.html)
- [Optional claims reference: email, xms_edov](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims-reference)
- [Secure applications and APIs by validating claims](https://learn.microsoft.com/en-us/entra/identity-platform/claims-validation)
- [External ID identity providers for external tenants](https://learn.microsoft.com/en-us/entra/external-id/customers/concept-authentication-methods-customers)
- [External ID custom OIDC federation](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-custom-oidc-federation-customers)
- [External ID OIDC claims mapping: email_verified](https://learn.microsoft.com/en-us/entra/external-id/customers/reference-oidc-claims-mapping-customers)
- [Graph objectIdentity resource type](https://learn.microsoft.com/en-us/graph/api/resources/objectidentity)
- [Resource-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resourcebased)
- [Policy-based authorization in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/policies)
- [Custom security attributes overview](https://learn.microsoft.com/en-us/entra/fundamentals/custom-security-attributes-overview)
- [Access package automatic assignment policy](https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-access-package-auto-assignment-policy)
- [What are lifecycle workflows](https://learn.microsoft.com/en-us/entra/id-governance/what-are-lifecycle-workflows)
- [What is Azure ABAC](https://learn.microsoft.com/en-us/azure/role-based-access-control/conditions-overview)
- [Azure role assignment condition format](https://learn.microsoft.com/en-us/azure/role-based-access-control/conditions-format)
- [Conditions with custom security attributes and blob index tags](https://learn.microsoft.com/en-us/azure/role-based-access-control/conditions-custom-security-attributes)
- [Security considerations for ABAC conditions in Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-auth-abac-security)
- [Actions and attributes for Blob Storage conditions](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-auth-abac-attributes)
- [Manage and find blob data with blob index tags](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-manage-find-blobs)
- [Azure built-in roles for Storage](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/storage)
- [Authorize with Microsoft Entra ID: Blob operation permissions](https://learn.microsoft.com/en-us/rest/api/storageservices/authorize-with-azure-active-directory)
- [OpenFGA: search with permissions](https://openfga.dev/docs/interacting/search-with-permissions)
- [OpenFGA: query consistency](https://openfga.dev/docs/interacting/consistency)
- [OpenFGA home (CNCF incubating)](https://openfga.dev/)
- [SpiceDB consistency and ZedTokens](https://authzed.com/docs/spicedb/concepts/consistency)
- [Discovering SpiceDB](https://authzed.com/docs/spicedb/getting-started/discovering-spicedb)
- [Zanzibar paper, annotated (new enemy problem, zookies)](https://zanzibar.tech/)
- [SpiceDB performance: revision quantisation](https://authzed.com/docs/spicedb/ops/performance)
- [SpiceDB Watch API](https://authzed.com/docs/spicedb/concepts/watch)
- [OPA bundles: signing, persistence, polling](https://www.openpolicyagent.org/docs/management-bundles)
- [OPA REST API: health with bundles, decision_id](https://www.openpolicyagent.org/docs/rest-api)
- [Envoy ext_authz filter: failure_mode_allow and timeout](https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/filters/http/ext_authz/v3/ext_authz.proto)
- [Cedar repository (Apache-2.0, Rust)](https://github.com/cedar-policy/cedar)
- [Cedar authorisation semantics](https://docs.cedarpolicy.com/auth/authorization.html)
- [Conditional Access authentication flows](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-authentication-flows)
- [Teams Android devices: authentication best practices](https://learn.microsoft.com/en-us/microsoftteams/devices/authentication-best-practices-for-android-devices)
- [Storm-2372 device code phishing campaign](https://www.microsoft.com/en-us/security/blog/2025/02/13/storm-2372-conducts-device-code-phishing-campaign/)
- [Manage emergency access accounts](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access)
- [Mandatory Microsoft Entra MFA](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication)
- [Detect and remediate illicit consent grants](https://learn.microsoft.com/en-us/defender-office-365/detect-and-remediate-illicit-consent-grants)
- [Configure user consent](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-user-consent)
- [Configure the admin consent workflow](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/configure-admin-consent-workflow)
- [App governance in Defender for Cloud Apps](https://learn.microsoft.com/en-us/defender-cloud-apps/app-governance-manage-app-governance)
- [Update an app's requested permissions](https://learn.microsoft.com/en-us/entra/identity-platform/howto-update-permissions)
- [Admin consent protocols (v2 adminconsent endpoint)](https://learn.microsoft.com/en-us/entra/identity-platform/v2-admin-consent)
- [Token protection deployment guide - Windows](https://learn.microsoft.com/en-us/entra/identity/conditional-access/deployment-guide-token-protection-windows)
- [Protecting tokens in Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/identity/devices/protecting-tokens-microsoft-entra-id)
- [ID Protection risk detections](https://learn.microsoft.com/en-us/entra/id-protection/concept-identity-protection-risks)
- [Conditional Access for workload identities](https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity)
- [Conditional Access insights and reporting workbook](https://learn.microsoft.com/en-us/entra/identity/conditional-access/howto-conditional-access-insights-reporting)
- [Conditional Access gap analyzer workbook](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/workbook-conditional-access-gap-analyzer)
- [Microsoft-managed Conditional Access policies](https://learn.microsoft.com/en-us/entra/identity/conditional-access/managed-policies)
- [Plan a Conditional Access deployment](https://learn.microsoft.com/en-us/entra/identity/conditional-access/plan-conditional-access)
- [Configure Microsoft Entra role settings in PIM](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-how-to-change-default-settings)
- [PIM security alerts for Microsoft Entra roles](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-how-to-configure-security-alerts)
- [PIM for Groups](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/concept-pim-for-groups)
- [Best practices for Microsoft Entra roles](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/best-practices)
- [Manage federation certificates for SAML SSO](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/tutorial-manage-certificates-for-federated-single-sign-on)
- [Application management certificates FAQ](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/application-management-certs-faq)
- [Renew expiring service principal credentials recommendation](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/recommendation-renew-expiring-service-principal-credential)
- [servicePrincipal: addTokenSigningCertificate](https://learn.microsoft.com/en-us/graph/api/serviceprincipal-addtokensigningcertificate)
- [OWASP SAML Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SAML_Security_Cheat_Sheet.html)
- [Microsoft Entra single sign-on SAML protocol](https://learn.microsoft.com/en-us/entra/identity-platform/single-sign-on-saml-protocol)
- [Certificate signing options in a SAML token](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/certificate-signing-options)
- [Customize SAML token claims](https://learn.microsoft.com/en-us/entra/identity-platform/saml-claims-customization)
- [AD FS application migration (activity report and wizard)](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-ad-fs-application-howto)
- [Stages of migrating application authentication from AD FS](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-adfs-apps-stages)
- [Plan application migration to Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/migrate-adfs-apps-phases-overview)
- [Custom claims provider overview](https://learn.microsoft.com/en-us/entra/identity-platform/custom-claims-provider-overview)
- [Microsoft Entra application proxy overview](https://learn.microsoft.com/en-us/entra/identity/app-proxy/overview-what-is-app-proxy)
- [Azure AD B2C FAQ (end of sale, support, P2 retirement)](https://learn.microsoft.com/en-us/azure/active-directory-b2c/faq)
- [Plan your migration from Azure AD B2C to External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/plan-your-migration-from-b2c-to-external-id)
- [Migrate from Azure AD B2C to External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/migrate-from-b2c-to-external-id)
- [Migrate users and credentials to External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-migrate-users)
- [Just-in-time password migration to External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-migrate-passwords-just-in-time)
- [External ID service limits and restrictions](https://learn.microsoft.com/en-us/entra/external-id/customers/reference-service-limits)
- [External ID security fundamentals](https://learn.microsoft.com/en-us/entra/external-id/customers/concept-security-customers)
- [External ID fraud protection integration](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-integrate-fraud-protection)
- [External ID with Azure Web Application Firewall](https://learn.microsoft.com/en-us/entra/external-id/customers/tutorial-configure-external-id-web-app-firewall)
- [Enable custom URL domains for External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-custom-url-domain)
- [Custom URL domains concept (X-Forwarded-For, blocking the default domain)](https://learn.microsoft.com/en-us/entra/external-id/customers/concept-custom-url-domain)
- [Sign in with passkeys in External ID](https://learn.microsoft.com/en-us/entra/external-id/customers/how-to-sign-in-with-passkey)
- [Microsoft Entra smart lockout](https://learn.microsoft.com/en-us/entra/identity/authentication/howto-password-smart-lockout)
- [Front Door WAF rate limiting](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [Front Door WAF CAPTCHA](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/captcha-challenge)
- [Azure WAF JavaScript challenge](https://learn.microsoft.com/en-us/azure/web-application-firewall/waf-javascript-challenge)
- [GA: Azure WAF CAPTCHA on Front Door (blog)](https://techcommunity.microsoft.com/blog/azurenetworksecurityblog/general-availability-of-captcha-in-azure-front-door-waf/4464704)
- [Cross-tenant access settings for B2B collaboration (inbound trust)](https://learn.microsoft.com/en-us/entra/external-id/cross-tenant-access-settings-b2b-collaboration)
- [Authentication and Conditional Access for B2B users](https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access)
- [Govern access for external users in entitlement management](https://learn.microsoft.com/en-us/entra/id-governance/entitlement-management-external-users)
- [Create an access review of groups and applications](https://learn.microsoft.com/en-us/entra/id-governance/create-access-review)
- [Review and remove external users who no longer have resource access](https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-external-users)
- [Accidental deletions prevention in the provisioning service](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/accidental-deletions)
- [How application provisioning works (cycles, deprovisioning)](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/how-provisioning-works)
- [Scoping filters for provisioning](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/define-conditional-rules-for-provisioning-user-accounts)
- [Provision on demand](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/provision-on-demand)
- [Develop a SCIM endpoint for Microsoft Entra provisioning](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups)
- [Known issues with SCIM 2.0 compliance (PATCH feature flag)](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/application-provisioning-config-problem-scim-compatibility)
- [Quarantine status and escrow thresholds](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/application-provisioning-quarantine-status)
- [How long provisioning takes](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/application-provisioning-when-will-provisioning-finish-specific-user)
- [Microsoft Entra Connect Sync: prevent accidental deletes (500 default)](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sync-feature-prevent-accidental-deletes)
- [GitHub OIDC reference: subject claim formats](https://docs.github.com/en/actions/reference/security/oidc)
- [GitHub changelog: immutable subject claims for Actions OIDC tokens](https://github.blog/changelog/2026-04-23-immutable-subject-claims-for-github-actions-oidc-tokens/)
- [Workload identity federation considerations (20 FIC limit, AADSTS70021)](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations)
- [Flexible federated identity credentials (preview)](https://learn.microsoft.com/en-us/entra/workload-id/workload-identities-flexible-federated-identity-credentials)
- [RFC 7644: SCIM protocol](https://datatracker.ietf.org/doc/html/rfc7644)
- [RFC 6585: HTTP 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585)
- [Troubleshoot workload identity service connections (AADSTS700211, 700213, 70021)](https://learn.microsoft.com/en-us/azure/devops/pipelines/release/troubleshoot-workload-identity)
- [Identity platform breaking changes: case-sensitive FIC matching](https://learn.microsoft.com/en-us/entra/identity-platform/reference-breaking-changes)
- [GitHub deployments and environments: required reviewers by plan](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
- [GitHub workflow syntax: permissions and forked pull requests](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions)
- [AKS OIDC issuer](https://learn.microsoft.com/en-us/azure/aks/use-oidc-issuer)
- [AKS identity bindings concepts](https://learn.microsoft.com/en-us/azure/aks/identity-bindings-concepts)
- [AKS identity bindings concepts (Azure China copy, preview label)](https://docs.azure.cn/en-us/aks/identity-bindings-concepts)
- [Managed identity best practice recommendations](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations)
- [CREATE USER (Transact-SQL): Entra principals, SID from client ID](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-user-transact-sql)
- [Configure an application to trust a managed identity](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity)
- [Managed identity as federated credential GA (2025-05-08)](https://devblogs.microsoft.com/identity/access-cloud-resources-across-tenants-without-secrets-ga/)
- [App instance property lock](https://learn.microsoft.com/en-us/entra/identity-platform/howto-configure-app-instance-property-locks)
- [Azure Resource Manager service connections (WIF recommended, issuer change)](https://learn.microsoft.com/en-us/azure/devops/pipelines/library/connect-to-azure)
- [Managed DevOps Pools identity](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/configure-identity)
- [Microsoft Entra February 2025 roundup: flexible FICs under new public previews](https://devblogs.microsoft.com/identity/?p=2297)
- [Microsoft.Data.SqlClient Entra authentication (user-assigned client ID)](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql/azure-active-directory-authentication)
- [Microsoft Entra error codes (AADSTS50057)](https://learn.microsoft.com/en-us/entra/identity-platform/reference-error-codes)
- [AADSTS700211 error lookup](https://login.microsoftonline.com/error?code=700211)
- [Plan for mandatory Microsoft Entra multifactor authentication](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication)
