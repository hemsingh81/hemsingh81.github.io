---
title: Module 18 answers · Identity Protocols (Q851–Q900)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 18 scenarios on making identity work at production scale: OAuth 2.0 and OpenID Connect flows for each kind of client, token validation, signing-key rollover, caching, lifetimes and revocation, authorisation with claims, policies, RBAC, ABAC and ReBAC, Microsoft Entra Conditional Access, token protection, consent and break-glass, SAML federation, External ID, B2B and SCIM, and managed identities and workload identity federation, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 18 of the [Solution Architect Interview Encyclopedia](#sa-index-4). The questions ask you to run identity as critical infrastructure: OAuth 2.0 grant flows, OpenID Connect and browser sessions; token validation, signing keys, lifetimes and revocation; authorisation models; Microsoft Entra ID controls; federation and external identities; and workload identities.

**All 50 answers are here: Q851–Q900.** The titles are also listed in [Index Part 4](#sa-index-4/h-module-18-authentication-authorization-identity-protocols-q851-q900). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI), [Module 9 answers](#sa-m09) (.NET runtime and concurrency), [Module 10 answers](#sa-m10) (.NET web APIs and data access), [Module 11 answers](#sa-m11) (caching and distributed state), [Module 12 answers](#sa-m12) (Azure SQL and SQL Server), [Module 13 answers](#sa-m13) (PostgreSQL at scale), [Module 14 answers](#sa-m14) (NoSQL and globally distributed databases), [Module 15 answers](#sa-m15) (cloud data warehouses, Snowflake and analytics), [Module 16 answers](#sa-m16) (vector databases and hybrid search) and [Module 17 answers](#sa-m17) (data engineering and lakehouse pipelines).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn, the IETF RFCs and the GitHub documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and C#, JSON, HTTP or shell snippets marked "shape only" show the idea rather than a tested script. The security answers describe attacks only as far as needed to defend against them. Timings and volumes not in a scenario are illustrative. No prices are given. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## OAuth 2.0 grant flows, OpenID Connect and browser sessions (Q851–Q859)

### Q851. PKCE verifier lost to Android process death

> **Scenario.** A UK retail bank's Android app moved to authorisation code with PKCE through the system browser. Since then 6% of sign-ins fail with invalid_grant, almost all from users who switch to a password manager mid-flow on low-memory phones. What is the root cause, and how do you make the flow survive process death?

#### Architectural answer

**1. Root cause / core challenge**

Before it opens the Custom Tab, the app creates a `code_verifier` (43 to 128 characters, RFC 7636) and sends only its S256 hash as `code_challenge`. When the redirect comes back, it must send the same verifier with the code.

The team kept the verifier, `state` and `nonce` in memory, in a singleton or ViewModel. While the user is in the browser and then the password manager, the bank app sits in the background. On a low-memory phone Android kills that process. The App Link then starts a **new process**. Here, either nothing is pending and the app generates a fresh PKCE pair, or the app sends no verifier. RFC 7636 §4.6 says a mismatch MUST return `invalid_grant`, which is exactly the 6%.

A second cause can hide behind the first. A retry that resends the same code fails too, because RFC 9700 says codes MUST be invalidated after first use.

**How to prove it:**

- **Exit reasons:** log `ActivityManager.getHistoricalProcessExitReasons` (Android 11+) at start-up. Failed sign-ins should line up with low-memory kills.
- **Process tag:** put the process start time in the flow telemetry. If the process that redeemed the code is not the one that started the flow, the verifier was lost.
- **Server side:** logs should show PKCE mismatches, not expired codes.
- **Repro:** start sign-in, background the app, run `adb shell am kill` on the package, then finish in the browser.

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

1. **Stop the bleeding.** Before redeeming, look the returning `state` up in persisted storage. If no pending flow matches, never redeem the code. Restart the flow once, automatically. The browser's SSO session usually makes the second trip a single tap.
2. **Persist the pending request.**
   - Write `state`, `code_verifier`, `nonce`, `redirect_uri` and a timestamp to disk **before** launching the browser.
   - Encrypt them with a non-exportable Android Keystore key and key the record by `state`.
   - Give it a 10-minute TTL, which matches RFC 6749's recommended maximum code lifetime, and delete it on first use.
3. **Use a maintained library, then test it.** AppAuth for Android generates PKCE and receives redirects through `RedirectUriReceiverActivity`. Its README says `AuthState` is the one object you must persist (via `jsonSerializeString`), and the app has to store it. If the identity provider is Entra, MSAL Android is the equivalent. Don't assume either survives process death in your configuration. Prove it with the `am kill` test.
4. **Harden the redirect.**
   - Use a verified HTTPS App Link (`assetlinks.json`), not a custom scheme any app can claim.
   - Route it to one single-task handler activity, so a double tap or relaunch cannot start two redemptions.
   - Make that handler idempotent per `state`.
5. **Make retries clean.** On `invalid_grant`, discard the code, clear the pending record, start a fresh flow and say "Let's finish signing you in". Never resubmit a used code.
6. **Add guardrails.**
   - A UI test in CI kills the process mid-flow on a low-RAM emulator profile.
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

- **Persisting the verifier on disk** widens exposure slightly. It is one-time, short-lived and useless without the code, so Keystore encryption and a TTL are proportionate.
- **An automatic restart** hides a real cause if it loops. Allow one restart, then show an error with a support code.
- **App Links** need `assetlinks.json` hosted and verified. Keep a fallback page.

#### Follow-up question and quick answer

> **Follow-up:** Why not drop PKCE for these phones and rely on `state` alone?
>
> **Quick answer:** `state` stops CSRF, not an intercepted code redeemed by another app, and RFC 9700 says public clients MUST use PKCE. Persist the verifier; don't weaken the binding.

> 🔗 **Go deeper:** [Mobile apps: the system browser, claimed links and the broker](#sec-oauth-flows/h-mobile-apps-the-system-browser-claimed-links-and-the-broker) · [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step)

### Q852. Stolen code injected past a client secret

> **Scenario.** A pen tester lifts an authorisation code from a mortgage lender's proxy logs, injects it into their own browser session, and lands in a broker's account. The broker portal is a confidential client with a client secret, so the team skipped PKCE. Why was the secret not enough, and what does RFC 9700 expect instead?

#### Architectural answer

**1. Root cause / core challenge**

This is **authorisation code injection** (RFC 9700 §4.5). The attacker never needs the client secret, because the attacker never calls the token endpoint. The legitimate portal does:

- The attacker starts a normal sign-in in their own browser, so the portal sets a `state` cookie bound to the attacker's session.
- At the callback, the attacker swaps in the stolen code.
- The portal checks `state` (valid, because it is the attacker's own), then redeems the code with **its own secret**.
- The portal gets the broker's tokens and creates a session for the attacker.

The secret proves **which client** is redeeming. It does not prove that this code belongs to **this browser transaction**. RFC 9700 notes that even asymmetric client authentication does not stop the attack, because the legitimate client is the one authenticating. `state` doesn't help either. It protects the victim from CSRF, not the client from a swapped code.

RFC 9700 expects a per-transaction binding:

- Public clients MUST use PKCE. For confidential clients PKCE is RECOMMENDED. Confidential OpenID Connect clients MAY use `nonce` instead, with the extra precautions in §4.5.3.2.
- Authorisation servers MUST support PKCE, MUST enforce `code_verifier` when a challenge was sent, and must reject a verifier when no challenge was sent (downgrade protection).
- With PKCE, the stolen code is bound to the broker's `code_challenge`. The attacker's session holds a different verifier, so redemption fails.

Also check one-time use and code lifetime: the code was still redeemable after it reached a log.

**How to prove it:**

- **Sign-in logs:** find redemptions where the client IP or user agent at the callback differs from the one at `/authorize` for the same code.
- **Proxy logs:** grep them for `code=` in callback URLs.
- **Configuration:** confirm that `UsePkce` was turned off, or that a hand-rolled client never sent `code_challenge`.

**2. Production architectural fix**

1. **Contain.**
   - Revoke the broker's sessions and refresh tokens, and review other accounts seen in the same logs.
   - Purge or restrict the proxy logs that hold codes.
   - Treat it as a security incident.
2. **Turn PKCE on for the confidential client.** ASP.NET Core's `OpenIdConnectOptions.UsePkce` defaults to `true` for code flow, so find out who disabled it and why. Keep the secret: client authentication and PKCE solve different problems. Better still, replace the secret with a certificate or a federated credential.
3. **Validate `nonce` as well**, since this is an OIDC sign-in. Check it against the session that started the flow.
4. **Harden the authorisation server**, as RFC 9700 and RFC 6749 require:
   - exact redirect URI matching;
   - codes invalidated on first use, and tokens already issued from a replayed code revoked (a SHOULD in RFC 9700);
   - short code lifetimes (RFC 6749 recommends 10 minutes at most);
   - PKCE downgrade checks.
5. **Keep codes out of logs.**
   - Prefer `response_mode=form_post`, so the code travels in a POST body rather than the URL (RFC 9700 §4.3).
   - Set `Referrer-Policy: no-referrer` on the callback.
   - Redact `code`, `state`, `id_token` and `access_token` in proxy, WAF and APM logs.
6. **Add guardrails.**
   - An integration test confirms that a code from session A fails in session B.
   - A config policy fails the build if `UsePkce = false`.
   - A log-scanning rule alerts on `code=` patterns.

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
| Client secret or certificate | No | Proves the client only |
| PKCE | Yes, checked by the server | One parameter; almost free |
| `nonce` only | Yes, but only after redemption, and only if the client checks it | Tokens are issued before the check fails |
| `form_post` and log redaction | Reduces leaks | Proxy and WAF rule work |

Choose `nonce` alone only where the authorisation server cannot do PKCE. Otherwise use both.

#### Follow-up question and quick answer

> **Follow-up:** Does sender-constraining the tokens with DPoP make PKCE redundant here?
>
> **Quick answer:** No. In this attack the portal itself redeems the code, so any DPoP key would be the portal's key and the tokens would be validly bound. PKCE binds the code to the transaction. DPoP binds the token to a key. They address different steps.

> 🔗 **Go deeper:** [Authorization Code with PKCE, step by step](#sec-oauth-flows/h-authorization-code-with-pkce-step-by-step) · [Q497. SignalR access tokens leaking into logs](#sa-m10/h-q497-signalr-access-tokens-leaking-into-logs)

### Q853. Implicit grant tokens leaking from a partner SPA

> **Scenario.** A travel marketplace's partner SPA still uses the implicit grant, and a review finds access tokens in browser history and an analytics vendor's logs. RFC 9700 says SHOULD NOT, and RFC 10017 now ranks the alternatives. Do you move to authorisation code with PKCE in the browser, a token-mediating backend or a full BFF?

#### Architectural answer

**1. Root cause / core challenge**

The implicit grant returns the access token in the redirect URL's fragment, so the token lands wherever the URL goes:

- **Browser history.** RFC 9700 §4.3 lists history as a leak path.
- **Analytics scripts.** The tag reads `location.href`, fragment included. Browsers strip fragments from `Referer`, so the vendor leak points to the script, not the header.
- **Any third-party script** on the page.

The rules have caught up:

- **RFC 9700** (January 2025) says clients SHOULD NOT use the implicit grant and SHOULD use response type `code`.
- **RFC 10017** (BCP 212, August 2026) is now published. It says browser-based clients MUST use the authorisation code grant and that servers MUST issue access tokens only from the token endpoint.
- RFC 10017 presents three patterns "in decreasing order of security": **BFF**, then **token-mediating backend**, then **browser-based OAuth client**. It strongly recommends the BFF for business and sensitive applications.

The core trade-off is what an XSS attacker can do. RFC 10017 §8 concludes that no browser storage option fully prevents token theft once attacker code runs. A browser-only client can also be made to run a fresh flow. Only a BFF keeps tokens out of reach.

**How to prove it:**

- Search the analytics exports and browser-history samples for `access_token=`.
- Decode a few tokens: check `aud`, `scp` and `exp`, and whether they carry personal data.
- Confirm in the app registration that implicit issuance of access tokens is enabled.

**2. Production architectural fix**

1. **Contain.**
   - Have the vendor purge the affected logs.
   - Strip fragments and query strings from the analytics configuration.
   - Assess any personal data in the token claims as a data incident.
   - Implicit flow issues no refresh tokens, and Entra access tokens last 60–90 minutes by default, so old copies are already expired. The exposure is the claims and the live window, not long-term access.
2. **Recommend a BFF.** A partner portal moves bookings and commercial data, which is RFC 10017's "business application" case.
   - A small ASP.NET Core or YARP backend on App Service or Container Apps becomes the confidential client. It uses code flow with PKCE, a certificate credential, and a distributed token cache through Microsoft.Identity.Web.
   - The SPA gets a `__Host-` cookie: `HttpOnly`, `Secure`, `SameSite=Strict` or `Lax`. All API calls go through same-origin `/api/*`.
   - Add CSRF protection on state-changing calls (a custom header plus an origin check).
3. **Cut over safely.**
   - Ship the BFF beside the old flow and move partners in cohorts.
   - Then **turn off implicit access-token issuance** in the app registration. If the SPA keeps a `spa` redirect URI for the transition, remove it at the end.
4. **Fallbacks.**
   - Choose a **token-mediating backend** only if a hard constraint blocks proxying, for example partner APIs that must be called cross-origin from the browser at high volume. RFC 10017 says it exposes access tokens to theft.
   - Choose a **browser-only client** (MSAL.js, code flow with PKCE) only for low-risk, read-only apps. Entra limits `spa` refresh tokens to 24 hours. Add DPoP where the server supports it.
5. **Add guardrails.**
   - A strict CSP, `Referrer-Policy: no-referrer` and a third-party script allow-list.
   - A scheduled Microsoft Graph query that alerts on any app registration with implicit access-token issuance enabled.

**3. Key trade-offs**

| Pattern | XSS consequence | Cost |
|---|---|---|
| BFF | Attacker acts through the session while the tab is open; no tokens leave | A backend to run and scale; one extra hop |
| Token-mediating backend | Access tokens can be stolen; refresh tokens stay server-side | A backend plus token exposure |
| Browser-only client | Tokens stolen, or a new flow run | Cheapest; weakest |

The BFF's latency and hosting cost are small next to a partner-data breach. Stay with browser-only only when the API is low value and the team cannot run a backend.

#### Follow-up question and quick answer

> **Follow-up:** The partners want to call your API from their own backends too. Does the BFF block that?
>
> **Quick answer:** No. The BFF serves your SPA only. Partner servers use client credentials with their own app registrations, or federated credentials, against the same API. Validate the token's `azp` or `appid` claim so each channel gets its own permissions.

> 🔗 **Go deeper:** [Why the implicit grant is dead](#sec-oauth-flows/h-why-the-implicit-grant-is-dead) · [The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) · [Q231. Token theft from local storage and the BFF fix](#sa-m05/h-q231-token-theft-from-local-storage-and-the-bff-fix)

### Q854. New confidential client per call throttles token requests

> **Scenario.** A logistics firm's 2,000 AKS pods use client-credentials tokens, and every outbound call builds a new confidential client and fetches a fresh token. At the 08:00 dispatch peak, token requests start being throttled and dispatch APIs fail. What is the root cause, and how do you design token acquisition and caching across the estate?

#### Architectural answer

**1. Root cause / core challenge**

MSAL's token cache lives **inside** the `ConfidentialClientApplication` instance. Build a new one per call and every `AcquireTokenForClient` is a cache miss and a round trip to Entra. The MSAL docs say plainly: keep the app as a singleton, or customise cache serialisation if you must re-create it. Azure Identity gives the same warning: a high-volume app that doesn't reuse credentials may get HTTP 429s from Entra.

The arithmetic (illustrative):

- **Per call:** 2,000 pods × 15 outbound calls per second = 30,000 token requests per second at peak.
- **Cached:** with one token per pod per downstream API (say 3), each lasting 60–90 minutes, that becomes about 6,000 requests an hour, under 2 per second.

The peak makes it worse. If pods scale out or roll at 08:00, they all start cold together. Entra randomises token lifetimes to spread demand, but a per-call pattern defeats that.

**How to prove it:**

- Log `AuthenticationResultMetadata.TokenSource` and `DurationInHttpInMs`. Cache hits will be near zero.
- Entra sign-in logs for the service principal will show requests in line with call volume, not pod count.
- The 429 responses carry `Retry-After`.

**2. Production architectural fix**

1. **Mitigate today.**
   - Hot-fix the client into a DI singleton.
   - Honour `Retry-After` on 429. MSAL itself only retries once on 5xx; 429 handling is yours. Add full jitter and a circuit breaker so callers fail fast instead of stampeding.
   - Pause the 08:00 scale-out burst or stagger it.
2. **One credential per identity per process.** Use Microsoft.Identity.Web (`IAuthorizationHeaderProvider` or `IDownstreamApi`) with `AddInMemoryTokenCaches`. The docs call that suitable for production for app-only tokens. If you use plain MSAL, use `WithCacheOptions(CacheOptions.EnableSharedCacheOptions)`. Use a tenant-specific authority, never `common`.
3. **A per-pod cache is usually enough.** Client-credential tokens are small and few: one per client ID, tenant and resource. A distributed L2 (Azure Managed Redis) cuts cold starts when KEDA churns pods, but it adds a dependency and puts bearer tokens in a shared store. Add it only if cold-start bursts still throttle after step 2, and encrypt the entries.
4. **Refresh ahead, with jitter.** Azure SDK clients and the MSAL cache refresh proactively at the token's `RefreshOn` time. For hand-rolled callers, refresh at a random point in the last 10–20% of the lifetime (illustrative). Warm the token before the readiness probe passes, so no request waits on Entra.
5. **Move to AKS Workload ID.** Swap client secrets for federated credentials: label pods `azure.workload.identity/use: "true"` and annotate the service account with the client ID. The webhook injects `AZURE_FEDERATED_TOKEN_FILE`. Kubernetes refreshes that file in place, so re-read it on each exchange, which the libraries do for you. Token caching still matters, because each exchange is still a call to Entra.
6. **Add guardrails.**
   - An analyser or code-review rule bans `ConfidentialClientApplicationBuilder.Create` outside the composition root.
   - A dashboard tracks cache-hit ratio per service, with an alert below 95% (illustrative).
   - Load-test 2× the dispatch peak with cold pods.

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

- **Per-pod memory cache:** simplest and no new dependency. The cost is one fetch per pod per resource per lifetime, which is fine for 2,000 pods.
- **Distributed cache:** fewer cold-start calls, but Redis latency, a single point of failure and shared bearer tokens. Use an L1/L2 design if you need it.
- **Long `Retry-After` waits:** these protect Entra but stall dispatch. Pair them with refresh-ahead so a valid token is already in hand.
- **Workload ID:** removes the secrets. It is limited to 20 federated credentials per managed identity, and AKS identity bindings help at multi-cluster scale.

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask Microsoft to raise the throttling limit?
>
> **Quick answer:** Entra limits protect a shared service, and the docs treat "call too often" as a caching bug, not a quota problem. With a cache you need a few thousand tokens an hour, not tens of thousands a second. Fix the pattern, then load-test it.

> 🔗 **Go deeper:** [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user) · [7. AKS: Workload ID for a pod](#sec-managed-identity/h-7-aks-workload-id-for-a-pod) · [Q465. HttpClient per call exhausts sockets on AKS](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)

### Q855. On-behalf-of interaction required surfacing as a 500

> **Scenario.** A health insurer's claims SPA calls a middle-tier API, which uses on-behalf-of to reach a payments API. After a new Conditional Access policy requires MFA for the payments API only, the OBO call fails with interaction_required and users see a generic 500. Walk me through the error and how the claims challenge reaches the browser.

#### Architectural answer

**1. Root cause / core challenge**

The user signed in to the SPA without MFA, so token A (audience: the middle tier) carries no MFA claim. The middle tier exchanges token A for a payments token through OBO. At that moment Entra evaluates the new policy for the **payments** resource.

- The middle tier cannot prompt anyone.
- Entra returns `interaction_required` (for example `AADSTS50079`) plus a `claims` value naming what is missing. Learn's example carries a `polids` claim.
- MSAL.NET throws `MsalUiRequiredException`, and its `Claims` property holds that JSON.
- The API's catch-all turns it into a 500, so the SPA never learns that a step-up would fix it.

Microsoft's contract is explicit. The middle tier should reply **401** with a `WWW-Authenticate` header carrying the error and the claims challenge. The client clears its cached token, gets a new one with the `claims` parameter, and does not retry with the old token. The claims-challenge format is:

- `Bearer` scheme;
- `error="insufficient_claims"`;
- `claims` as base64 of the claims JSON;
- an `authorization_uri`.

**How to prove it:**

- The API logs show `MsalUiRequiredException` with a non-empty `Claims` on the OBO call.
- The Entra sign-in logs show the payments resource failing with a Conditional Access interrupt for the same correlation ID.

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

1. **Map the exception, don't swallow it.** Catch `MsalUiRequiredException` around OBO and return 401 with the challenge. Microsoft.Identity.Web has `ReplyForbiddenWithWwwAuthenticateHeader`, but its API docs say it sends a **403**, while the claims-challenge doc requires 401. Pick one contract, document it and test it from the SPA.
2. **Expose the header across origins.** If the SPA and API are on different origins, add `Access-Control-Expose-Headers: WWW-Authenticate`. Otherwise the SPA's JavaScript cannot read the header and will see a bare 401.
3. **Handle it in the SPA.**
   - Parse the header and base64-decode the claims.
   - Call `acquireTokenPopup` or `acquireTokenRedirect` for **the middle tier's scope** with `claims` set.
   - Retry once.
   - Popups must start from a user gesture, so show a "Verify to continue" button. Use redirect when the page state can be restored.
4. **Declare capability.** Set `clientCapabilities: ["CP1"]` in MSAL.js and request `xms_cc` as an optional claim on the API. The API can then send challenges only to clients that understand them, and CAE challenges follow the same path.
5. **Step up only where needed.** Consider a Conditional Access **authentication context** on the payment action instead of the whole payments resource. The API then checks the `acrs` claim and challenges only for "pay".
6. **Add guardrails.**
   - A contract test checks that the middle tier never turns `MsalUiRequiredException` into a 5xx.
   - A synthetic user without MFA runs the payment journey every hour.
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

- **Popup:** keeps the SPA's state, but it is blocked without a user gesture. **Redirect:** always works, but the app must save and restore its state.
- **MFA at sign-in for everyone:** no challenge plumbing, but friction for users who never pay.
- **Authentication context:** the most precise option, but it needs claim checks in the API and policy work in Entra.
- **401 versus the library's 403:** 401 matches Microsoft's claims-challenge contract and RFC 6750. Be consistent so the SPA has one code path.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the middle tier return the payments token to the SPA so it can call payments directly?
>
> **Quick answer:** Microsoft's OBO guidance warns against relaying middle-tier tokens to clients. It breaks token binding and CA step-up, and the token's audience is not the SPA's to use. The SPA should only ever get tokens for its own API and satisfy challenges through its own MSAL calls.

> 🔗 **Go deeper:** [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) · [Q372. Token passthrough lets a foreign token read salaries](#sa-m08/h-q372-token-passthrough-lets-a-foreign-token-read-salaries)

### Q856. Chained on-behalf-of across five hops

> **Scenario.** A telecom's order flow passes the user's token through five microservices, each doing its own on-behalf-of exchange for the next hop. Token exchange now adds 400 ms at p95, and in an incident review nobody can say which hop really acted for the user. When do you stop chaining OBO, and what replaces it?

#### Architectural answer

**1. Root cause / core challenge**

On-behalf-of (OBO) exists so a middle tier can call a downstream API **as the user**, letting that API apply the user's own permissions and Conditional Access. Chained five times, it costs on every hop.

- **Latency.** Each hop trades its inbound token at the Entra token endpoint. The OBO cache is keyed by the incoming assertion, and every hop receives a *new* one, so a fresh session misses at every level. Five sequential misses at about 80 ms each (illustrative) gives you the 400 ms at p95.
- **Lost provenance.** OBO passes the user's identity down the chain, not the chain itself. The token at hop 5 names the user (`oid`) and only the *immediate* caller (`azp` in v2 tokens, `appid` in v1). Hops 1 to 3 have vanished. Entra does not add an RFC 8693 `act` chain to OBO tokens (check the current claims reference), so the audit trail depends on logs that nobody correlated.
- **Consent sprawl.** Every hop needs delegated permission to the next one. A compromised hop can therefore mint user tokens for everything after it.

**How to prove it:** trace one order and chart the token-endpoint spans and MSAL cache misses per hop; decode the token at hop 5 and show it names only hop 4.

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

1. **Stop the bleeding.**
   - Make sure every hop uses Microsoft.Identity.Web or MSAL with a shared distributed token cache, not a new client per call.
   - Propagate W3C `traceparent` and log `oid`, `azp` and the order ID at every hop.
2. **Classify each hop.** Ask one question: does the downstream service enforce *user-level* authorisation or Conditional Access of its own?
   - Yes (Microsoft Graph, SharePoint, a partner API in another trust domain): keep OBO.
   - No (internal pricing, inventory, billing): drop it.
3. **Use OBO once, at the edge.** The first API (or the gateway) validates the user's token and becomes the boundary of the trust domain.
4. **Inside the domain, send two credentials on every call.**
   - **Who is calling:** the service's own workload identity (managed identity, or workload identity federation on AKS). It sends an app-only token with app roles, and each receiver allow-lists its callers.
   - **For whom, and for what:** a short-lived, signed transaction context. It is minted once at the edge and forwarded unchanged.
   - This is the IETF **transaction tokens** pattern. A Transaction Token Service issues the JWT through RFC 8693 token exchange. The token lives "minutes or less", is valid only inside the trust domain, and travels in a `Txn-Token` header, never in `Authorization`.
   - It is still an Internet-Draft (-11, July 2026), not an RFC, so you run a small issuing service yourself.
5. **Crossing trust domains with a real chain.** Use RFC 8693 token exchange with nested `act` claims, on an authorisation server that supports it. The outermost `act` is the current actor. The nested ones are prior actors and "informational only", so they serve audit, not access decisions.
6. **Guardrails:** receivers reject an expired token, a wrong `aud` or an unknown `req_wl`; a build check fails any internal service that requests a delegated scope; audit logs are keyed on `txn`.

Draft -11 claims to carry: `txn`, `sub`, `aud` (the trust domain), `scope`, `req_wl` (requesting workload), and `tctx` for immutable transaction details such as the order ID; the header `typ` is `txntoken+jwt`. Check the draft before you freeze it.

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| Chained OBO | Every hop sees the user, and Conditional Access applies everywhere | One exchange per hop, a lost chain, consent sprawl |
| Edge OBO, app tokens and a transaction token | One exchange, clear provenance, least privilege per service | You run and protect a token service; internal services trust the edge's decision |
| RFC 8693 with `act` | A standard delegation chain across domains | Needs an authorisation server that supports it; only the current actor is enforceable |

Keep OBO wherever the downstream service must make its own user-level decision, including Conditional Access step-up through a claims challenge.

#### Follow-up question and quick answer

> **Follow-up:** Isn't the transaction token just a bearer token that any compromised internal service can replay?
>
> **Quick answer:** Yes, within its lifetime and trust domain. That is why it lasts minutes and must arrive with the caller's own app token, so a receiver checks both. Add mesh mTLS and a stolen token is useless from another workload.

> 🔗 **Go deeper:** [On-Behalf-Of: APIs calling APIs for a user](#sec-oauth-flows/h-on-behalf-of-apis-calling-apis-for-a-user) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal) · [Q855. On-behalf-of interaction required surfacing as a 500](#sa-m18/h-q855-on-behalf-of-interaction-required-surfacing-as-a-500)

### Q857. Device code polling storm at a console launch

> **Scenario.** A games studio's console app signs players in with the device code flow. At a major launch 300,000 consoles poll the token endpoint every second, ignore slow_down responses, and the identity tier rejects legitimate sign-ins for 40 minutes. What is wrong with the client, and how do you design the flow for launch-day scale?

#### Architectural answer

**1. Root cause / core challenge**

The client breaks RFC 8628's polling contract in two ways.

- **It ignores `interval`.** The device authorisation response says how long to wait between polls. If it is missing, "clients MUST use 5 as the default".
- **It ignores `slow_down`.** On that error, "the interval MUST be increased by 5 seconds for this and all subsequent requests".

The arithmetic shows the damage:

- At 1 s, 300,000 consoles send **300,000 polls a second**.
- Honouring a 5 s interval gives 60,000 a second.
- After one `slow_down` (10 s), it falls to 30,000.

Almost every poll returns `authorization_pending`: pure load. Polls share token-endpoint capacity with the step that matters, the player entering the code and the console redeeming it. The tier sheds load at random, so real sign-ins fail, and failed consoles restart the flow, adding new device code requests.

**How to prove it:**

- Plot token requests by grant type and by outcome. `authorization_pending` and `slow_down` will dominate.
- Show the per-`device_code` poll rate. A median near 1 a second proves the client ignored the interval.

**2. Production architectural fix**

1. **Mitigate now.**
   - Push a server-side config flag the client already reads, or a hotfix, to raise its polling floor.
   - At the edge, rate-limit per `device_code`, not per IP. Consoles share carrier-grade NAT addresses. Return `slow_down` cheaply, before the request reaches the user directory.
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

   - Request a device code only when the player chooses "Sign in", as Learn advises, never at boot.
   - Add jitter so consoles that powered on together don't poll in lockstep.
   - Never restart the flow automatically after `expired_token`.
3. **Make polling cheap on the server.**
   - Keep pending state in a cache keyed by a hash of `device_code`. A poll then costs one cache read until the user completes.
   - Put polling and code redemption in **separate capacity pools**, a bulkhead. When load rises, shed polls first, with `slow_down`, and protect the verification page.
4. **Shorten the human step.**
   - Show a QR code so the player doesn't type a URL. RFC 8628's `verification_uri_complete` lets the QR carry the user code too, with the code still shown on screen for the player to confirm.
   - Entra's device code endpoint does **not** return `verification_uri_complete`. If you use Entra or External ID, the QR can only carry the plain URL, and the player still types the code.
   - Offer a companion-app or platform account-link path that skips typing altogether.
5. **Launch-day guardrails.**
   - Load-test at the expected peak.
   - Allow offline or guest play while sign-in is pending.
   - Queue sign-ins behind a waiting room if capacity is exceeded.
   - Alert on the `slow_down` ratio and the median poll gap.
   - Keep `expires_in` sensible. Entra defaults to 15 minutes; long codes hold state and widen the phishing window.

**3. Key trade-offs**

- **Longer intervals** cut load in proportion, but add up to one interval of perceived delay after the player finishes. 5 to 10 s is fine for a console.
- **Per-`device_code` limits** need state at the edge. Per-IP limits are cheaper but punish whole households behind one NAT address.
- **A bulkhead for polls** adds operational complexity, but it is what keeps the sign-ins that matter alive.
- **A companion app** removes typing, but you then build and run account linking.
- **Device code is a phishing target.** RFC 8628 warns about remote phishing, and Microsoft recommends blocking device code flow in workforce tenants. Keep this client in its own app registration, with its own policies.

#### Follow-up question and quick answer

> **Follow-up:** Patch uptake is slow and half the consoles keep the 1 s loop for a week. What do you do server-side?
>
> **Quick answer:** Treat old builds as hostile clients. Identify them by client version, send them a hard `slow_down` from the edge cache, and if they ignore that, answer with HTTP 429 and `Retry-After`, never touching the identity store. Make the store's pending-state read idempotent and cheap, so the noise can't crowd out redemptions.

> 🔗 **Go deeper:** [Device code: sign in on another device](#sec-oauth-flows/h-device-code-sign-in-on-another-device) · [Q240. Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways) · [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)

### Q858. Form post correlation failures on Safari

> **Scenario.** A university moves its OpenID Connect sign-in to the form_post response mode on a new domain. Afterwards 15% of sign-ins fail with "correlation failed", almost all on Safari and in the embedded browser inside the student mobile app. What cookie behaviour explains it, and how do you fix it without weakening CSRF protection?

#### Architectural answer

**1. Root cause / core challenge**

`form_post` changes how the response travels. In query mode the identity provider redirects the browser with a GET. In `form_post` mode it returns a page that auto-submits a **POST** to `/signin-oidc`. On the new domain the identity provider sits on a different site from the portal, so that request is a **cross-site, top-level POST**. On the old domain both probably sat under the university's registrable domain, so the request was same-site and cookie policy never mattered.

Browsers attach the app's cookies to a cross-site POST only when the cookie is `SameSite=None; Secure`.

- `Lax` and `Strict` cookies stay behind.
- Cookies with no attribute depend on each browser's default, which varies by browser and version.

Two cookies carry the CSRF check:

- the correlation cookie (`.AspNetCore.Correlation.*`), which pairs with `state`;
- the nonce cookie.

ASP.NET Core sets both to `SameSite=None` by default, so a correctly configured app works. A failure means something changed what the browser receives or keeps. Look for:

- a global "hardening" with `CookiePolicyOptions.MinimumSameSitePolicy = SameSiteMode.Lax`, which raises them to Lax;
- TLS ending at a proxy without forwarded headers, so cookies and the redirect URI are built for the wrong scheme or host;
- cookies set on the old host, or on `www` while the callback lands on the apex domain.

**Why Safari and the app?** WebKit browsers and in-app web views handle cookies more strictly and differently. They have tracking prevention, separate cookie stores per web view, and, historically, Safari 12 treated `None` as Strict. Edge cases that Chromium tolerates fail there first.

The embedded browser is also an embedded user agent, and RFC 8252 says native apps "MUST NOT use embedded user-agents to perform authorization requests". A flow that starts in one cookie store and returns in another always fails correlation.

**How to prove it:**

- From a failing Safari session, capture the `Set-Cookie` attributes on the challenge and the `Cookie` header on the POST to `/signin-oidc`.
- In `OnRemoteFailure`, log the user-agent family and which cookie *names* arrived. Never log the values.

**2. Production architectural fix**

1. **Restore the right attributes.** Correlation and nonce cookies must be `None`, `Secure` and `HttpOnly`. Remove the global Lax minimum, or exempt those two cookies. Add forwarded headers, and make sure the challenge and the callback use one host.
2. **For the web portal, prefer query mode with code and PKCE.** The callback becomes a top-level GET, which Lax cookies survive. The code then appears in the URL, but it is single-use, short-lived and bound to PKCE. Set a strict `Referrer-Policy`, and don't log query strings.
3. **For the mobile app, use the system browser.** That means `ASWebAuthenticationSession` on iOS or Custom Tabs on Android, with code and PKCE and a claimed HTTPS redirect. The whole flow then completes in one cookie store.
4. **Keep CSRF protection intact.**
   - Never bypass the correlation check.
   - Keep `state`, `nonce` and PKCE.
   - Only the short-lived sign-in cookies get `None`. The session cookie stays Lax.
5. **Guardrails.**
   - Run synthetic sign-ins on WebKit (Playwright WebKit) and on real iOS devices for every release.
   - Alert on the correlation-failure rate, by browser family.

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

- **Keep `form_post` and use None cookies.** The code stays out of URLs and logs, but you depend on every browser honouring `None` on a cross-site POST.
- **Query mode.** It is robust across browsers, but the code sits in history and server logs until it is redeemed. PKCE and single use make it worthless to a thief.
- **System browser for the app.** It is standards-compliant and gives single sign-on with Safari, but the app loses control of the look of the sign-in page.
- **Browser sniffing for old WebKit.** It is the documented ASP.NET Core escape hatch, but user-agent strings are fragile. Use it only if the logs show old devices.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the session cookie to `SameSite=None` as well and be done?
>
> **Quick answer:** It would then ride on every cross-site request and reopen CSRF on state-changing endpoints. Only the transient correlation and nonce cookies need `None`. They are useless to an attacker without the matching `state` and `nonce`, and they are deleted after the callback.

> 🔗 **Go deeper:** [OpenID Connect: who signed in](#sec-oauth-flows/h-openid-connect-who-signed-in) · [Mobile apps: the system browser, claimed links and the broker](#sec-oauth-flows/h-mobile-apps-the-system-browser-claimed-links-and-the-broker) · [Template 3: cookie and session policy for BFFs](#sec-oauth-flows/h-template-3-cookie-and-session-policy-for-bffs)

### Q859. Refresh token rotation race across tabs

> **Scenario.** An online grocer's BFF holds refresh tokens server-side, with refresh-token rotation turned on at its CIAM provider. About 3% of sessions are logged out at random, mostly customers with the site open in several tabs. What race is the BFF losing, and how do you serialise refresh without adding latency to every request?

#### Architectural answer

**1. Root cause / core challenge**

With rotation, every refresh returns a new refresh token and invalidates the old one. RFC 9700 describes the defence. If an invalidated token is presented again, the server cannot tell the thief from the client, so "it will revoke the active refresh token". The whole token family dies.

Several tabs mean several concurrent requests for one session. When the access token expires, each request independently sees "expired" and refreshes:

- Request A presents RT1 and receives RT2.
- Request B, a few milliseconds later, also presents RT1. The provider sees reuse and revokes the family, RT2 included.
- The next refresh fails with `invalid_grant`, and the customer is logged out.

Multiple BFF pods make it worse, as tabs land on different pods. A lost write does the same: if the slower of two refreshes overwrites the store with an older token, the next refresh presents a revoked one.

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

- In the provider's logs, find reuse-detection or family-revocation events.
- Join them to BFF logs by session ID. You will see two refresh calls with the same token hash, a few milliseconds apart.

**2. Production architectural fix**

1. **Refresh ahead of expiry, off the hot path.** Most requests read the access token from the store and go. When under about 2 minutes remain (illustrative), the first request to notice triggers the refresh while others keep using the still-valid token.
2. **Single-flight per session inside a pod.** Concurrent callers for one session await the same in-flight task. Hold a `ConcurrentDictionary` of `Lazy<Task<Tokens>>` so the factory runs once.
3. **A distributed lock across pods.**
   - Take a short Redis lock (`SET NX PX`) on the session ID.
   - **Re-read the store after you get the lock.** Another pod may already have refreshed.
   - Write the new pair with a version check, a compare-and-swap, so an older token can never overwrite a newer one.
   - Waiters read the stored result; they don't refresh again.
4. **Use the provider's grace setting if it has one.** Some CIAM products accept the previous refresh token for a short leeway after rotation. That absorbs network retries, but it is not a substitute for serialising. Check whether your provider has it, and keep the window to seconds.
5. **Persist before you use.** If the pod crashes after rotation but before saving, the new token is lost. Save first, then return.
6. **Guardrails.**
   - Alert on reuse-detection events per thousand sessions.
   - Run a chaos test that fires 10 parallel requests at an expiring session.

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

If you are on Microsoft Entra rather than a third-party provider, note that Entra issues a new refresh token on every use but "doesn't revoke old refresh tokens". There is no reuse detection, so this race shows up there as stale tokens, not logouts.

**3. Key trade-offs**

| Choice | Benefit | Cost |
|---|---|---|
| Refresh ahead of expiry | Removes waiting from almost all requests | Slightly more token-endpoint calls |
| In-pod single-flight | Free, and fixes most of the race | Does nothing across pods |
| Redis lock with CAS | Correct across pods | Redis on the refresh path; you must handle lock expiry |
| Provider grace window | Absorbs retries | Weakens replay detection for its duration |
| Sticky sessions instead | Simple | Fails on scale-in and deploys; not a guarantee |

#### Follow-up question and quick answer

> **Follow-up:** Redis is down. Do you refresh without the lock or log users out?
>
> **Quick answer:** Fall back to in-pod single-flight with session affinity, accept a small cross-pod risk, and alert. Logging everyone out is worse than a few reuse revocations. Never retry a refresh blindly after a timeout; re-read the store first.

> 🔗 **Go deeper:** [Refresh tokens: rotation and reuse detection](#sec-oauth-flows/h-refresh-tokens-rotation-and-reuse-detection) · [Q518. HybridCache stampede protection stops at the pod](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod) · [Q538. Two tabs lose basket items in Redis session](#sa-m11/h-q538-two-tabs-lose-basket-items-in-redis-session)

## Tokens: JWT validation, signing keys, lifetimes and revocation (Q860–Q868)

### Q860. Signing keys loaded once at start-up

> **Scenario.** An airline's 30 home-grown .NET 6 APIs load Entra signing keys once at start-up. After a key rollover, about 40% of pods reject every token until they are restarted, and a move to Microsoft.Identity.Web 4.x is blocked by the old runtime. Why did only some pods fail, and how do you make key refresh safe?

#### Architectural answer

**1. Root cause / core challenge**

Entra's signing keys roll "on a periodic basis" and, in an emergency, immediately, with "no set or guaranteed time" between rolls. The metadata always lists **more than one** valid key, so a replacement can appear before it is used.

A pod that reads the JWKS once holds a frozen snapshot.

- **Pods started after the new key appeared in the metadata** cached both keys. When Entra switched signing, they carried on.
- **Pods started before that moment** had only the old key. Every new token carried an unknown `kid`, and they failed with signature-key-not-found errors until a restart re-read the metadata.

The 40% are simply the pods older than the publication time. They belong to services that had not been redeployed recently.

A second smell: code that keeps only the first key in the list. Learn says the order of keys is not meaningful.

**How to prove it:**

- Plot 401s by pod against pod start time. The failures cut off sharply at one timestamp.
- Compare the failing tokens' `kid` with the keys each pod logged at start-up.

**2. Production architectural fix**

1. **Mitigate now.** Rolling-restart every deployment (`kubectl rollout restart`), behind its PodDisruptionBudget. This is a repair, not a fix: the next roll repeats it.
2. **Fix without waiting for the upgrade.** ASP.NET Core 6's JwtBearer handler already does the right thing:
   - set `Authority` to the **tenant-specific** endpoint;
   - it uses `ConfigurationManager<OpenIdConnectConfiguration>`;
   - `RefreshOnIssuerKeyNotFound` is on by default, which recovers from an unknown `kid`.
   Put it in one shared package used by all 30 APIs, and delete the home-grown loader.
3. **Know the refresh behaviour.**
   - `ConfigurationManager` refreshes automatically every 12 hours by default (`AutomaticRefreshInterval`).
   - On an unknown `kid` it calls `RequestRefresh`, throttled by `RefreshInterval`, which defaults to 5 minutes.
   - Learn's algorithm for custom code is to refresh hourly, cache each key by `kid` for 24 hours, refresh at most once every 5 minutes on an unknown key, and keep the last known good set if a fetch fails.
4. **Upgrade the runtime.** .NET 6 left support on **12 November 2024**. Note that .NET 8 also left support on **10 November 2026**. So go straight to **.NET 10** (LTS, supported to 14 November 2028), then adopt Microsoft.Identity.Web 4.x. The current 4.19.0 targets net8.0, net9.0, net10.0, netstandard2.0 and .NET Framework 4.6.2/4.7.2, and has no net6.0 build of its own.
5. **Guardrails.**
   - In staging, use MSIdentityTools (`Update-MsIdApplicationSigningKeyThumbprint`) to force each available key, and run sign-in tests.
   - Alert on the rate of signature-key-not-found errors.
   - Allow pod egress to `login.microsoftonline.com`, or refresh fails silently.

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

- **JwtBearer on .NET 6 now** fixes rollover in days, but leaves you on an unpatched runtime. Treat it as a bridge with a deadline.
- **Straight to .NET 10** is the real fix, but 30 services need regression testing. Stage them behind the shared package.
- **Refreshing on an unknown `kid`** adds a synchronous fetch for one request per pod, capped by `RefreshInterval`. That is cheaper than an outage.
- **Shorter automatic refresh** picks up new keys sooner but adds metadata calls. Hourly is Learn's suggestion for custom caches; the library default is fine once the unknown-`kid` refresh works.

#### Follow-up question and quick answer

> **Follow-up:** An attacker sends tokens with random `kid` values. Does refresh-on-unknown-key become a denial-of-service lever?
>
> **Quick answer:** Not with the library. `RequestRefresh` is throttled by `RefreshInterval`, five minutes by default, so random `kid`s cause at most one metadata fetch per pod per window, and the rest fail fast. Custom code must copy that throttle, or every forged token triggers an outbound call.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [A minimal JWKS cache, to understand what the library does](#sec-tokens/h-4-a-minimal-jwks-cache-to-understand-what-the-library-does) · [Q861. Zero-downtime signing key rollover with cached JWKS](#sa-m18/h-q861-zero-downtime-signing-key-rollover-with-cached-jwks)

### Q861. Zero-downtime signing key rollover with cached JWKS

> **Scenario.** A payments SaaS runs its own token service and rotates its single RSA signing key in one step. Every live session breaks, and partners that cache the JWKS for 24 hours reject the new tokens for a day. Design a key rollover that no client notices, and say how long each phase must last.

#### Architectural answer

**1. Root cause / core challenge**

A one-step rotation removes K1, adds K2 and signs with K2 at the same moment. That breaks trust in both directions.

- **Old tokens lose their key.** Every live token carries `kid` = K1 in its header. Verifiers find no K1, so every session fails signature validation, and so do any JWT refresh tokens or cookies checked against the same set.
- **New tokens arrive before their key does.** A partner that cached the JWKS 23 hours ago holds only K1. It sees `kid` = K2, has no such key, and rejects the token until its cache expires.

The protocol already has the answer. OpenID Connect Core's key rotation section says to add new keys to the JWK Set ahead of use, to signal the switch through `kid`, and to keep recently retired keys for a while. Verifiers should go back to `jwks_uri` when they see an unfamiliar `kid`. Microsoft's guidance for its own keys is a good partner contract to copy: cache keys by `kid` for 24 hours, refresh every hour, refresh on an unknown `kid`, but no more than once every 5 minutes.

**How to prove it:** count signature failures by `kid` in each verifier's logs. K1 failures start the instant K1 disappears. For each partner, K2 failures stop at the moment its next JWKS fetch shows up in your CDN or gateway logs.

```mermaid
flowchart LR
  P1["Publish<br/>JWKS has K1 and K2<br/>sign with K1"] --> P2["Switch<br/>sign with K2"]
  P2 --> P3["Overlap<br/>K1 still published"]
  P3 --> P4["Retire<br/>remove K1, disable it"]
```

**2. Production architectural fix**

1. **Prepare.** Create K2 as a non-exportable key in Key Vault or Managed HSM, so the token service signs through the vault's sign operation and never holds private key material. Give K2 a unique, never-reused `kid`, such as its RFC 7638 thumbprint. Key Vault throttles cryptographic operations per vault, so load-test signing at peak (check the current limits).
2. **Phase 1: publish K2 without using it.** The JWKS now holds both keys, and you still sign with K1. The **minimum duration** is the longest JWKS cache among your verifiers, plus your CDN cache, plus clock skew. Here that is 24 h + edge TTL + 5 min, so run 48 hours (illustrative margin). Before you move on, confirm in the CDN logs that every active partner has fetched the new set.
3. **Phase 2: switch signing to K2.** Every verifier already holds K2, so this is instant and can be rolled back: flip back to K1, which is still published.
4. **Phase 3: overlap.** Keep K1 in the JWKS until every token it signed has expired, plus skew. With 60-minute access and ID tokens (illustrative), that is 65 minutes; keep 24 hours for comfort. Refresh tokens should be opaque, or validated only by your own token service against its private list of keys. That way a 14-day refresh token never forces K1 to stay in the public JWKS.
5. **Phase 4: retire.** Remove K1 from the JWKS and disable its key version in Key Vault. A partner that still caches K1 is harmless, because nothing new is signed with it.
6. **Steady state.** At every switch, publish the *next* key (K3) immediately. A standby key is then always pre-distributed, and an emergency rotation never waits 24 hours.
7. **Partner contract.** Publish the rules: select keys by `kid` and never take the "first key"; refetch on an unknown `kid`, rate-limited; honour `Cache-Control`; and never cache keys for longer than 24 hours.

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

| Choice | Upside | Cost |
|---|---|---|
| Long Phase 1 (48 h) | Survives 24-hour partner caches | Rotation takes days, so automate it |
| Short JWKS `max-age` | Faster emergency rotation | More fetches; partners may ignore it |
| Signing in Key Vault or Managed HSM | Key never leaves the HSM boundary | A network call per token; vault throttling |
| Standby key always published | Instant emergency switch | One extra public key to manage |

Shorten Phase 1 only when every verifier refetches on an unknown `kid`.

#### Follow-up question and quick answer

> **Follow-up:** K2's private key leaks. What changes in the plan?
>
> **Quick answer:** Switch signing to the pre-published standby key at once, and remove K2 from the JWKS immediately, accepting that K2 sessions break. The dangerous part is the partners. A partner that caches for 24 hours keeps accepting forged K2 tokens until its cache expires, so call them to purge out of band. That risk is the real argument for a short `max-age`.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [A minimal JWKS cache, to understand what the library does](#sec-tokens/h-4-a-minimal-jwks-cache-to-understand-what-the-library-does)

### Q862. Prefix-matched issuer lets a stranger tenant in

> **Scenario.** A multi-tenant HR SaaS validates Entra tokens against the "common" metadata and accepts any issuer that starts with the Microsoft sign-in host. A researcher signs in from a free tenant of their own and reads a customer's payroll data. Which validation was missing, and how do you bind each tenant ID to exactly one customer?

#### Architectural answer

**1. Root cause / core challenge**

The tenant-independent metadata returns an issuer **template**, `https://login.microsoftonline.com/{tenantid}/v2.0`. A prefix match on the host accepts tokens from **every** Entra tenant in existence, including one created ten minutes ago. Every other check passed honestly:

- **Signature:** Entra signs for all tenants, and the token was genuine.
- **Audience:** the app is multi-tenant, so the researcher's tenant consented to it. That created a service principal, and the tenant could get tokens for the API.
- **Lifetime:** the token was current.

Two things were missing:

1. **Exact, tenant-bound issuer validation.** Learn says to substitute the token's `tid` (which must be a GUID) into the template and require an exact match. It also says to check the signing key's own `issuer` property. When the authority is `common`, the personal-account tenant (`9188040d-…`) is a valid issuer too.
2. **An authorisation decision about the tenant.** A valid token proves the caller is *someone in some tenant*. It does not prove the tenant is a customer, or which customer. The API probably took the customer from the route or a header, which is broken object-level authorisation. Learn is explicit: the `tid` claim "must be part of the key used to access the user's data".

**How to prove it:** group the API's accepted requests by `tid` and compare them with the list of onboarded tenants. Any `tid` that isn't a customer and still got a 200 on a payroll route is the breach and its scope.

**2. Production architectural fix**

1. **Contain today.** Hot-fix a deny-by-default check: reject any `tid` that isn't in a hard-coded list of onboarded tenant IDs. Run the log query above over the full retention period and start your breach-response process.
2. **Delete the custom issuer validator.** Use Microsoft.Identity.Web. For multi-tenant authorities it validates the issuer template against `tid`. Set the authority to `organizations`, not `common`, unless you really serve personal accounts. Validate `aud` exactly, and require the expected `scp` or `roles`.
3. **Build a tenant registry** as the only source of truth: `tenants(tid PRIMARY KEY, customer_id, status, consented_by, consented_at)`. The primary key enforces one `tid` to exactly one customer. A customer may own several tenants, but never the reverse.
4. **Onboard by contract, never by self-service sign-in.** Sales creates an onboarding record. The customer's admin then follows an admin-consent link whose `state` is bound to that record. The callback writes the returned `tid`. A tenant that merely consents is not a customer.
5. **Resolve the customer from the token, after validation:**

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

   Chain this after Microsoft.Identity.Web's own handler; don't replace it.
6. **Bind data access to that claim.** Every query filters on `customer_id` from the claim, through an EF Core global query filter or SQL row-level security. A customer ID in the route is only compared with the claim, and a mismatch returns 404. Users are keyed by `oid` plus `tid`, never by email or UPN.
7. **Guardrails.**
   - A CI test signs in from a test tenant that is not onboarded and expects 403 on every route.
   - Alert on spikes of "tenant not onboarded" rejections.
   - Offboarding flips `status`, and the short registry cache makes it take effect within a minute.

**3. Key trade-offs**

- **Registry lookup per request:** an in-memory cache with a short TTL makes it effectively free, at the cost of an offboarding delay equal to the TTL.
- **A static `ValidIssuers` list** (or an APIM `issuers` list) is simpler for a few tenants. It doesn't scale to hundreds, and it doesn't give you a `customer_id`.
- **Requiring admin consent** adds onboarding friction for customers, but it is the only point where a person vouches for the tenant-to-customer mapping.

#### Follow-up question and quick answer

> **Follow-up:** A customer invites B2B guests from a supplier's tenant. Do they break the one-tenant, one-customer rule?
>
> **Quick answer:** No. When a guest signs in through the customer's tenant, `tid` is the tenant they are signing in to, which is the customer's. The home tenant appears only in claims such as `idp`. Make sure the client uses the customer's tenant-specific authority, not `common`, or the guest gets a token from their home tenant, which you will rightly reject.

> 🔗 **Go deeper:** [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [Template 2: multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist) · [APIM: validate at the edge with an explicit issuer allow list](#sec-entra-authz/h-7-apim-validate-at-the-edge-with-an-explicit-issuer-allow-list)

### Q863. Token version flip breaks 60 older clients

> **Scenario.** A platform team at a ticketing company sets the access-token version to 2 on a shared API registration to unblock one new client. Within minutes 60 older clients get 401s, although none of their code changed. What changed inside every token the API receives, and how should such a change be rolled out?

#### Architectural answer

**1. Root cause / core challenge**

The token version belongs to the **resource**, not the client. `requestedAccessTokenVersion` (shown as `accessTokenAcceptedVersion` in the older Azure AD Graph manifest format) changes the format of every access token issued for this API, whichever endpoint or client asks for it. One flag changed the contract for all 61 clients at once.

What changed in each token:

| Claim | v1.0 | v2.0 |
|---|---|---|
| `iss` | `https://sts.windows.net/{tid}/` | `https://login.microsoftonline.com/{tid}/v2.0` |
| `aud` | App ID URI or client ID, depending on the request | always the API's client ID |
| caller app | `appid`, `appidacr` | `azp`, `azpacr` |
| user names | `unique_name`, `upn` | `preferred_username` only; `upn` is optional |
| header | `kid` and `x5t` | `kid` only |
| `ver` | `1.0` | `2.0` |

Validators pinned to the v1 issuer, or to the App ID URI as audience, now reject every token, which gives a 401. Code that identifies callers by `appid` fails too. Learn also says to validate a v2 token against the v2 metadata document.

**Why "within minutes", and why it kept spreading:** clients hold cached v1 tokens that are valid for 60–90 minutes. Each client failed when its cache next renewed, so the 401s ramped up over roughly 90 minutes. The same lag hits a rollback. Setting the value back to 1 stops new v2 tokens, but v2 tokens already issued keep arriving until they expire.

The change was probably unnecessary. A client calling the v2.0 endpoint still receives whatever version the API asks for. Version 2 is mandatory only when the registration's `signInAudience` includes personal Microsoft accounts.

**How to prove it:** decode a failing token locally. Its `ver`, `iss` and `aud` will be the v2 values, and the API logs will show issuer or audience validation failures (`IDX10205` or `IDX10214` in .NET).

**2. Production architectural fix**

1. **Mitigate on both sides.** Set the version back to 1 to stop the bleeding. At the same time, ship the dual-accept configuration from step 3, because v2 tokens already in client caches stay valid for up to 90 minutes. Clients that can force a token refresh should do so.
2. **Inventory every validator of this registration:**
   - service code;
   - APIM `validate-jwt` policies;
   - App Service or Functions authentication "allowed token audiences";
   - sidecars and non-.NET libraries.

   A shared registration means this list *is* the blast radius.
3. **Release dual acceptance first:**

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

   Key users on `oid` plus `tid`, not on `upn`.
4. **Test v2 before the flip.** Clone the registration in a test tenant with version 2. Run every client's contract tests against it, using real v2 tokens.
5. **Flip, then watch.** Plot the `ver` claim mix and 401s by failure reason. The change is complete only when v1 tokens reach zero, about 90 minutes later. Remove v1 acceptance in a later release.
6. **Guardrail.** Manage app registrations as code, with the API owner as a required reviewer. Alert on Entra audit-log "Update application" events for shared registrations.

**3. Key trade-offs**

- **Dual acceptance** briefly widens what you accept (two issuers and two audiences). Both are still exact values for one tenant, so the risk is small. Time-box it.
- **Splitting the registration** (one per API or per audience) shrinks the blast radius, but costs more consent and scope management.
- **Staying on v1** is legitimate for workforce-only APIs, but v1 tokens can't serve personal accounts.

#### Follow-up question and quick answer

> **Follow-up:** Can you give only the new client v2 tokens and leave the other 60 on v1?
>
> **Quick answer:** No. The version is one setting per resource. Either the new client accepts v1 tokens (it gets them even from the v2.0 endpoint), or you expose a separate API registration with version 2 for it. Usually the first option is the whole fix.

> 🔗 **Go deeper:** [The app registration: v2 tokens, scopes and app roles](#sec-tokens/h-1-the-app-registration-v2-tokens-scopes-and-app-roles) · [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step)

### Q864. Scope-only OBO cache key mixes recruiters

> **Scenario.** A recruitment platform's middle-tier API caches on-behalf-of tokens in Azure Managed Redis, keyed by downstream scope. Under load, a recruiter briefly sees another recruiter's candidate list right after signing in. What was wrong with the cache key, and how do you design token caching for a multi-user middle tier?

#### Architectural answer

**1. Root cause / core challenge**

An OBO token is **a user's** delegated token for a downstream API. Its identity sits inside it as `oid` and `tid`. A key such as `obo:api://candidates/.default` names only *what* the token is for, never *whose* it is. So the cache returned recruiter A's token to recruiter B. The candidates API did nothing wrong: it authorised the token it was given, which said "recruiter A". The middle tier swapped the identity. That is a confused-deputy bug and a data breach, not a caching glitch.

Why only under load, and right after sign-in:

- The custom code checks the cache, calls OBO on a miss, then writes the result.
- At low traffic, the entry is usually gone, or was written by the same user.
- Under load, many recruiters land within one entry's TTL, often on the first call after sign-in. A newly signed-in recruiter's first candidate-list call reads the entry another recruiter wrote seconds earlier.

MSAL avoids this by design. `AcquireTokenOnBehalfOf` looks in the cache itself, and by default it partitions the cache by a **hash of the incoming user assertion**. A lookup by scope only ever happens inside one caller's partition.

**How to prove it:** log the `oid` of the incoming token next to the `oid` of the downstream token you are about to send (decode it locally; don't log the token). Any mismatch is the bug in progress. Then replay two concurrent test users against a staging cache.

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
   - Delete its keys with `SCAN` plus `UNLINK` on the prefix. Don't flush the whole database.
   - Treat the incident as a personal-data breach and size it from the downstream API's logs: requests where the token's `oid` didn't match the session's user.
2. **Delete the hand-written cache.** Let Microsoft.Identity.Web do OBO, using `EnableTokenAcquisitionToCallDownstreamApi()` and `AddDistributedTokenCaches()`, backed by `AddStackExchangeRedisCache` against Azure Managed Redis. Prefer Entra authentication to Redis over access keys.
3. **Configure the L1/L2 cache deliberately (shape only):**

```csharp
builder.Services.Configure<MsalDistributedTokenCacheAdapterOptions>(o =>
{
    o.L1CacheOptions.SizeLimit = 256 * 1024 * 1024;  // L1 default is 500 MB
    o.Encrypt = true;                                // uses ASP.NET Core Data Protection
    o.SlidingExpiration = TimeSpan.FromMinutes(90);  // at least the token lifetime
});
```

   - **Encryption** depends on Data Protection, so its key ring must live in durable storage, never in the evictable cache.
   - **Eviction:** an evicted token entry just costs one more OBO call. Losing the key ring breaks every entry at once.
4. **Use the tenant-specific authority** built from the incoming `tid` for OBO, never `common`. Learn warns that `common` breaks OBO for guests.
5. **Size it.** Each user session has its own partition. MSAL's own estimate is about 7 KB per user entry. 5,000 active recruiters × 7 KB ≈ 35 MB (illustrative), which is small. Watch `DurationInCacheInMs` and the `TokenSource` hit ratio.
6. **Long-running jobs** use `InitiateLongRunningProcessInWebApi` with an explicit session key, such as the `sid` claim, so the key still identifies one user session.
7. **Guardrails.**
   - A cheap assertion before each downstream call: the downstream token's `oid` must equal the caller's `oid`, or fail closed.
   - A concurrent two-user integration test in CI.
   - A code-review rule: no `IDistributedCache` writes of tokens outside MSAL.

**3. Key trade-offs**

- **More cache entries.** Per-assertion partitions duplicate tokens across a user's renewals. That costs memory, which sliding expiry bounds, but buys correctness by construction.
- **Encryption** adds CPU and a dependency on the key ring. Skip it only if Redis is private, Entra-authenticated and holds nothing else.
- **No L1** (`DisableL1Cache`) avoids stale per-pod copies without session affinity, but every lookup becomes a network hop.
- **No distributed cache at all** is fine for app-only tokens. For OBO at scale it means repeated OBO calls and throttling risk.

#### Follow-up question and quick answer

> **Follow-up:** Why not just fix the key to `scope + oid` and keep your own cache?
>
> **Quick answer:** It closes this leak, but you now own `tid` (the same `oid` in different tenants), claims challenges, Conditional Access token variants, refresh timing and serialisation, all of which MSAL already handles. Hand-rolled token caches tend to repeat the same bug in a new form. Configure MSAL's cache instead of reimplementing it.

> 🔗 **Go deeper:** [On-Behalf-Of in Microsoft.Identity.Web](#sec-oauth-flows/h-4-on-behalf-of-in-microsoft-identity-web) · [Q193. Cached quotes leak between brokers](#sa-m04/h-q193-cached-quotes-leak-between-brokers) · [Q513. allkeys-lru evicts the Data Protection key ring](#sa-m11/h-q513-allkeys-lru-evicts-the-data-protection-key-ring)

### Q865. Shrinking the revocation window for a disabled trader

> **Scenario.** A brokerage disables a rogue trader's account at 09:00, yet trades keep flowing from that session until 09:50. The trading APIs are custom and not CAE-aware. What can and cannot be revoked in this design, and how do you shrink the window without putting the identity provider on every request's hot path?

#### Architectural answer

**1. Root cause / core challenge**

Disabling the account worked. It just doesn't reach tokens that have already been issued.

| Credential | Revoked by disable plus "Revoke sessions"? |
|---|---|
| New sign-ins | Yes, immediately |
| Refresh tokens and the Entra SSO session | Yes. The next refresh fails |
| Access tokens already issued to the trading API | **No.** Valid until `exp` |
| OBO tokens cached in middle tiers | **No.** Valid until `exp` |
| The app's own session cookie | **No.** Entra can't revoke it; the app must |

Entra assigns access tokens a random default lifetime of **60–90 minutes**. A token issued between 08:20 and 08:50 explains the tail to 09:50. .NET's default `ClockSkew` of **5 minutes** can add a little more past `exp`.

**CAE won't save this design.** Learn says Entra sends critical events, user disabled among them, to **CAE-enabled Microsoft resources** (Exchange, SharePoint, Teams; Graph for Conditional Access sync). I found no documented way for a custom API to subscribe to that event stream. What a custom API *can* do is issue claims challenges for step-up, using Conditional Access authentication context.

**How to prove it:** for the trades after 09:00, log each token's `iat`, `exp` and `uti`. Expect one or two tokens issued before 09:00, each still inside its lifetime.

**2. Production architectural fix**

1. **Put a deny list on the call path, not the identity provider.**
   - The trading API (or APIM in front of it) keeps an in-memory map of `oid` to `revoked_at`.
   - It rejects any token whose `iat` is before `revoked_at`.
   - The check costs microseconds. It also lets a re-enabled user work again once they get a fresh token, with no manual clean-up.
2. **Distribute revocations by push, with a pull backstop.**
   - Writes go to a small store, such as an Azure SQL table.
   - Changes fan out through Redis pub/sub or Event Grid to every instance.
   - Instances also poll every few seconds (illustrative).
   - Trade endpoints **fail closed** if the local copy is older than a set staleness bound. Read-only endpoints may fail open.
   - An entry can expire after the maximum token lifetime plus skew, because by then Entra blocks the user on its own.
3. **One button for the SOC.** The insider-threat runbook does three things in one step:
   - disables the user;
   - calls `Revoke-MgUserSignInSession`;
   - writes the deny entry.

   Detecting changes is only a backstop: a Sentinel rule on Entra audit "Disable account" events, or a Graph change-notification subscription on `/users`. Graph lists user-notification latency as "Unknown", so don't rely on it.
4. **Shorten the token lifetime for this API only.** Attach a token lifetime policy to the trading API's service principal; the minimum is 10 minutes. The worst case then falls from about 95 minutes to about 15 without the deny list. Check that no organisation-level policy exists, because that policy takes precedence. Note that the same `AccessTokenLifetime` property also sets ID and SAML token lifetimes for that app.
5. **Step-up for orders.** Map "place order above a threshold" to an authentication context, such as C2, backed by Conditional Access with a short sign-in frequency.
   - The API checks the `acrs` claim and returns a 401 claims challenge when the claim is missing.
   - A disabled user can never satisfy it.
   - Entra is involved per sensitive action, not per request.
6. **Kill the app's own sessions.** The BFF or OMS session store honours the same deny list, so cookies die with the tokens.
7. **Keep a business-layer backstop.** Pre-trade risk checks read the trader's entitlement from the order management system's own database. Compliance can suspend a trader there in seconds, independently of identity.

**3. Key trade-offs**

| Control | Worst-case window | Cost |
|---|---|---|
| Default tokens only | About 95 min | None |
| 10-minute token lifetime | About 15 min | Roughly 6–9 times more token refreshes |
| Deny list, push plus poll | Seconds | A store, fan-out, and fail-closed engineering |
| Auth-context step-up | The next sensitive action | Extra MFA prompts; the client must handle claims challenges |

Sender-constrained tokens (DPoP or mTLS, see [Q868](#sa-m18/h-q868-mtls-bound-tokens-or-dpop-for-merchants)) don't help here. The rogue trader is the legitimate key holder.

#### Follow-up question and quick answer

> **Follow-up:** Why not call Entra or Graph per request to check `accountEnabled`?
>
> **Quick answer:** It puts a throttled, remote dependency on every trade's latency and availability path. Graph throttling or an outage would then stop trading. A pushed deny list gives seconds-level revocation at memory speed, and the identity provider stays off the hot path.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [The leaver runbook: revoke, don't wait](#sec-tokens/h-6-the-leaver-runbook-revoke-don-t-wait) · [Q375. Revocation lag and a seconds-fast tool kill switch](#sa-m08/h-q375-revocation-lag-and-a-seconds-fast-tool-kill-switch)

### Q866. CAE IP mismatch under split-tunnel egress

> **Scenario.** After continuous access evaluation is turned on, staff in 40 building-society branches are thrown out of Outlook and Teams every few minutes. The branches use split-tunnel egress, and named locations are IP-based. Why does CAE see two different IP addresses, and how do you fix it without dropping location enforcement?

#### Architectural answer

**1. Root cause / core challenge**

With CAE, location is checked twice: by **Microsoft Entra ID** when it issues the token, and by **the resource provider** (Exchange Online, SharePoint Online, Teams) on every request, where Learn says IP enforcement is instant.

Split tunnelling routes them differently. Sign-in traffic leaves through the head-office VPN egress, which is in the named location. Microsoft 365 "Optimize" traffic leaves through each branch's local line, so Exchange and Teams see 40 branch addresses that no policy lists. Branches with IPv6 add a second unlisted address family.

So the resource rejects a valid token with a 401 and a claims challenge, and the client goes back to Entra. What happens next depends on the enforcement mode:

- **Standard mode (the default).** Entra sees an allowed IP and issues a **one-hour token that suspends IP checks at the resource**. Users stay productive, at worst with a bounce about once an hour.
- **Strict location enforcement (still Public Preview).** Access is blocked whenever the resource sees an IP that isn't allowed. Clients loop through challenge and reauthentication every few minutes.

Ejections every few minutes therefore suggest strict mode went on in the same change. The cause is the network paths, not CAE.

**How to prove it:**

- In the sign-in logs, add the **IP address (seen by resource)** column. It is blank when both sides saw the same IP.
- Open the **Continuous Access Evaluation Insights** workbook and read its IP-mismatch table.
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

1. **Mitigate today.** Clear **Strictly enforce location policies** in the session control, or move that policy to report-only. Keep CAE on. Its critical events work without any Conditional Access policy: disabled user, password reset, revoked refresh tokens and high user risk. Turning CAE off would remove those and bring back hour-long blind spots.
2. **Inventory every egress.** Export the mismatched pairs from the workbook for two weeks, per branch, for both IPv4 and IPv6.
3. **Apply Learn's network table.**
   - **Dedicated, enumerable branch IPs** (static lines, SD-WAN with fixed public IPs): add them to the named location. Learn says the location must contain every egress seen by Entra and by each resource. The arithmetic is safe: 40 branches × 2 links × (IPv4 + IPv6 prefix) = 160 ranges, far below the **5,000**-range limit. Above that limit CAE stops real-time location checks and issues one-hour tokens.
   - **Shared or dynamic breakout** (consumer broadband, a shared cloud-proxy egress): **don't** add them; Learn says it weakens security. Instead, align egress. Route the Optimize ranges through the trusted tunnel (Learn notes this may be required), or give branches fixed egress.
4. **If you use Global Secure Access**, source IP restoration passes the user's original egress IP to Entra ID and Microsoft Graph for Microsoft traffic. It is on by default for new tenants; tenants that enabled Global Secure Access before June 2025 may need to switch it on. It doesn't cover non-Microsoft 365 resources, and strict mode with Global Secure Access blocks those even from trusted locations, so test it per app.
5. **Re-enable strict mode in rings.** Use only populations whose paths show no mismatches for two weeks, and exclude break-glass accounts.
6. **Guardrails.**
   - Keep named locations as code, and tie every egress change to a named-location update.
   - Alert when a new `IPAddressFromResourceProvider` value appears for a branch.

**3. Key trade-offs**

- **Listing branch IPs** keeps local breakout and Teams quality, but the list must follow every ISP change.
- **Hairpinning Microsoft 365 through the VPN** gives one clean egress, at the latency and bandwidth cost split tunnelling was meant to avoid.
- **Standard mode** suits any topology, but a stolen token works off-network for up to an hour after a mismatch.
- **Strict mode** is strongest, but only for dedicated, known egress; otherwise it is a self-inflicted outage.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just use a country-based named location for "UK only"?
>
> **Quick answer:** CAE only understands IP-based named locations. With country or region conditions, or MFA trusted IPs, CAE doesn't enforce location changes after sign-in and Entra issues a one-hour token instead. You keep revocation events but lose instant location enforcement.

> 🔗 **Go deeper:** [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine)

### Q867. Shared tablets, short tokens and lost rosters

> **Scenario.** A care-home group's shift-scheduling app runs on shared tablets, and after a stolen-tablet incident security demands 10-minute access tokens. Carers start losing half-entered rosters mid-shift. Weigh token lifetime, Conditional Access sign-in frequency, continuous access evaluation and device-bound sessions. What do you actually configure, and what risk remains?

#### Architectural answer

**1. Root cause / core challenge**

The demand was implemented with a configurable token lifetime (CTL) policy set to `AccessTokenLifetime = 00:10:00`, which is the minimum. Despite its name, that one property also sets **ID token** and SAML token lifetimes. The roster web app ties its session to the ID token. So every ten minutes a "save" arrives on an expired session, the middleware redirects to Entra, and the POST body of the half-entered roster is lost.

Assigned at **organisation** level, it also overrides app-level policies and changes every app.

Worse, it misses the threat. A thief holding the tablet also holds the refresh token and device session, which silently mint fresh access tokens; their lifetimes aren't configurable (90-day inactivity window, valid until revoked). Microsoft itself says reduced token lifetimes "degrade user experiences and reliability without eliminating risks". Also, CTL isn't honoured for CAE-aware sessions.

**How to prove it:**

- Decode a token: `exp − iat` is 600.
- `Get-MgPolicyTokenLifetimePolicy` shows the policy and where it is assigned.
- App logs show 302s on POSTs at about 10-minute intervals.

**2. Production architectural fix**

The real controls are "the device stops working for the wrong person" and "nothing typed is lost".

1. **Stop the data loss today.**
   - Remove the org-wide CTL policy.
   - Add server-side **draft autosave** (every 30 seconds, illustrative) and client state that survives a redirect.
   - Before submit, call MSAL silently; on `interaction_required`, keep the draft, reauthenticate and resume.
2. **Put the tablets in shared device mode.**
   - Enrol them through Intune: Android Enterprise dedicated devices, or iOS/iPadOS automated enrolment in shared device mode.
   - Authenticator runs in shared device mode. On iOS, the Enterprise SSO plug-in is also needed.
   - The app uses MSAL in **single-account mode**. On each resume it checks the current account and wipes cached data when the user changes.
   - A carer signs in once per shift, and one sign-out at handover signs them out of every supported app.
3. **Conditional Access for the shared-device population.**
   - Require a **compliant device**, so a wiped or retired tablet loses access.
   - Set **sign-in frequency** to the shift length, for example 12 hours (illustrative). Sign-in frequency takes hours or days. Learn warns that the real interval can stretch by up to one token lifetime (60–90 minutes) beyond the setting.
   - Require MFA at shift start, not every ten minutes.
4. **Make the device lock the first barrier.** Set a short screen-lock timeout with a PIN through Intune, and use Intune app protection with selective wipe for cached resident data.
5. **Write a stolen-tablet runbook, measured in minutes:**
   - Retire or wipe the device in Intune.
   - **Disable the device in Entra**, which revokes the PRT and every refresh token on it.
   - Revoke the user's sessions (`Revoke-MgUserSignInSession`).
6. **Bound the remaining window on the custom API only.** CAE revocation reaches Exchange, SharePoint and Teams within minutes, but not your roster API. If you need a tighter window there, assign an app-level CTL to the roster API's service principal, for example 30 minutes (illustrative). Never assign it org-wide.
7. **Token protection** is not the control here. It stops a token being *exported*, not a thief using the original device. It covers native apps on Windows, iOS/iPadOS and macOS (Android isn't listed), against Exchange, SharePoint, Teams and, on Windows, AVD and Windows 365; not the roster API.

**Residual risk to state plainly:**

- A thief who gets past the device PIN before the theft is reported can use the app until the runbook runs.
- The roster API then accepts the last access token until it expires.
- Cached data is protected only by device encryption and app protection.

**3. Key trade-offs**

| Control | What it buys | Cost |
|---|---|---|
| 10-minute CTL, org-wide | Little: refresh tokens keep minting | Lost work, more token traffic, every app affected |
| Shared device mode + sign-in frequency per shift | Clean handover, one sign-in per shift | MDM enrolment and MSAL work in the app |
| Device disable + session revoke | Kills refresh tokens and the PRT | Only as fast as the theft is reported |
| App-level CTL on the roster API | Shorter tail after revocation | Silent refreshes every 30 minutes |

#### Follow-up question and quick answer

> **Follow-up:** Why not set sign-in frequency to "Every time" on the roster app?
>
> **Quick answer:** "Every time" forces full reauthentication whenever the session is evaluated, with only a five-minute skew tolerance. Carers would be prompted constantly, inviting MFA fatigue. Use authentication context to step up only the sensitive action, such as publishing the roster.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Template 2: token lifetime and revocation policy](#sec-tokens/h-template-2-token-lifetime-and-revocation-policy)

### Q868. mTLS-bound tokens or DPoP for merchants

> **Scenario.** A payments API serving 2,000 merchants wants stolen bearer tokens to be useless. Some merchants sit behind TLS-inspecting proxies, and others are browser and mobile apps. Compare certificate-bound tokens over mutual TLS with DPoP (RFC 9449). Which do you require for whom, and what must the resource server validate on every call?

#### Architectural answer

**1. Root cause / core challenge**

A bearer token works for whoever holds it; sender-constraining binds it to a key the thief lacks.

- **RFC 8705 (mutual TLS).** The authorisation server puts `cnf` with `x5t#S256`, the SHA-256 hash of the client certificate, into the token. The resource server compares it with the certificate presented on the mutual-TLS connection.
  - A merchant behind a **TLS-inspecting proxy** breaks this. The proxy ends the merchant's TLS session and opens its own, and it can't present the merchant's certificate because it doesn't hold the private key.
  - Browsers are a poor fit: the RFC notes intrusive certificate prompts.
- **RFC 9449 (DPoP).** The client holds a key pair and sends a signed proof JWT in a `DPoP` header on every request. The token carries `cnf.jkt`, the SHA-256 thumbprint of that public key (RFC 7638). Being application-layer, it survives any TLS path, and suits browsers (non-extractable WebCrypto keys) and mobile apps (hardware keystores).

**The Entra caveat.** Microsoft's MSAL documentation says Entra "aims to support" both mTLS PoP and DPoP. The proof-of-possession form documented today for public clients is the older signed-HTTP-request scheme through WAM on Windows, which is being phased out. So don't design the merchant API around Entra issuing DPoP-bound tokens. Use an authorisation server that returns `token_type: DPoP`, and check the current docs.

**2. Production architectural fix**

1. **Choose the binding per client type.** Record it in the client registration, and reject bearer tokens from bound clients.

| Merchant type | Binding | Why |
|---|---|---|
| Server-to-server, direct egress | mTLS (RFC 8705) | TLS-layer replay protection; certificates already managed |
| Server-to-server behind TLS inspection | DPoP, or mTLS with an inspection bypass for your host | Inspection breaks certificate binding |
| Mobile apps | DPoP, key in Secure Enclave or Android Keystore | No client certificate UX |
| Browser apps | BFF first (RFC 10017); DPoP if the browser must hold tokens | Keeps tokens out of JavaScript |

2. **Protect the mTLS path at your edge.** If Application Gateway terminates TLS, forward the client certificate in a header that the gateway always overwrites, and accept it only from the gateway's address.
3. **Validate DPoP on every call.** RFC 9449 sections 4.3 and 7.1 list the checks:
   - exactly one `DPoP` header, holding a well-formed JWT;
   - `typ` is `dpop+jwt`;
   - `alg` is asymmetric and not `none`;
   - the signature verifies with the `jwk` in the header, and that JWK holds no private key;
   - `htm` equals the request method;
   - `htu` equals the request URI, ignoring query and fragment;
   - `iat` is within seconds to minutes;
   - `jti` hasn't been seen within that window;
   - the `nonce` matches, if you issued one;
   - `ath` equals the base64url SHA-256 of the access token;
   - the proof key's thumbprint equals `cnf.jkt`.

   Then run the normal JWT checks: signature, `iss`, `aud`, `exp` and scopes. The scheme is `Authorization: DPoP`, and a DPoP-bound token sent as `Bearer` **must** be rejected.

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

4. **For mTLS clients**, compare the SHA-256 of the presented certificate with `cnf.x5t#S256`. On mismatch, return 401 `invalid_token`.
5. **Use server nonces for high-value calls.** Return 401 with `WWW-Authenticate: DPoP` and a `DPoP-Nonce` header, so a proof generated earlier can't be replayed later.
6. **Guardrails:** CI tests replay a token with no proof, a wrong `htu` and a reused `jti`; track the bound-token share per merchant until bearer access is off.

**3. Key trade-offs**

- **mTLS** gives TLS-layer replay protection with no per-request crypto in the app, but you run certificates for up to 2,000 merchants, and it breaks under inspection.
- **DPoP** costs one signature verification per call plus a shared `jti` cache across API instances. Size the cache's TTL to the `iat` window.
- **Nonces** close the pre-generated-proof gap, at the cost of a round trip when one rotates.
- Neither binding stops malware *on* the merchant's host using the key in place.

#### Follow-up question and quick answer

> **Follow-up:** Does DPoP stop an XSS attacker in the merchant's SPA?
>
> **Quick answer:** It stops them taking the token elsewhere. RFC 9449 notes that a non-exportable key can't be stolen, but script on the page can still create proofs while the page is open. Nonces shorten that window, and a BFF removes tokens from the browser altogether.

> 🔗 **Go deeper:** [Sender-constrained tokens: DPoP and mTLS](#sec-tokens/h-sender-constrained-tokens-dpop-and-mtls) · [Q166. Mutual TLS for 200 partners without header spoofing](#sa-m04/h-q166-mutual-tls-for-200-partners-without-header-spoofing) · [Q145. TLS inspection and IDPS with pinned partner SDKs](#sa-m03/h-q145-tls-inspection-and-idps-with-pinned-partner-sdks)

## Authorisation models: claims, policies, RBAC, ABAC and ReBAC (Q869–Q877)

### Q869. Groups overage for senior adjusters

> **Scenario.** An insurer's claims portal authorises by reading the groups claim. Senior adjusters, who belong to the most groups, suddenly get 403s, and their tokens carry no group IDs at all. What happened, and do you call Microsoft Graph, limit the claim to groups assigned to the app, or switch to app roles?

#### Architectural answer

**1. Root cause / core challenge**

Entra caps the `groups` claim at **200 for JWTs and 150 for SAML**, and the count **includes nested groups**. Above the cap, Entra doesn't truncate the list; it **omits the claim entirely**. Instead the token carries an overage indicator:

- `_claim_names` maps `groups` to `src1`;
- `_claim_sources` holds an endpoint to fetch the list from.

Learn warns that the endpoint may be an old Azure AD Graph URL, so build a Microsoft Graph call yourself rather than following it. Tokens from the implicit flow have a much lower limit and use `hasgroups: true`.

Senior adjusters sit in the most regional, product and approval groups, so they cross 200 first. "Suddenly" usually means one of two changes:

- a reorganisation added a group layer;
- someone changed `groupMembershipClaims` from `SecurityGroup` to `All`, which adds distribution lists and Microsoft 365 groups.

The portal's policy finds no matching group ID and returns 403. That is a fail-closed error, which is correct, but nobody gets told why.

**How to prove it:**

- Decode an affected token: there is no `groups` claim, and `_claim_names` is present.
- Count the transitive memberships in Graph for two affected adjusters.
- Check the `groupMembershipClaims` value in the manifest and its audit history.

**2. Production architectural fix**

1. **Mitigate today with groups assigned to the application.**
   - Set `groupMembershipClaims` to `ApplicationGroup`, or choose **Groups assigned to the application** in the enterprise app.
   - Only the groups assigned to the portal, and that the user belongs to, are emitted. That is a handful of IDs.
   - The catches: **nested membership isn't included**, so an adjuster who is only an indirect member loses access unless you assign the inner group; and group-based assignment needs **Entra ID P1 or P2**.
2. **Durable fix: app roles.**
   - Define roles on the portal's API registration: `Claims.Handle`, `Claims.ApproveUpTo50k`, `Claims.ApproveUnlimited`, `Claims.Audit`.
   - Assign the business groups to them in **Enterprise apps > Users and groups**.
   - The token carries a short `roles` claim whatever the group count.
   - Learn recommends app roles over groups for new apps when nested groups aren't required. Roles also separate "who is in which team" from "what the portal allows".
3. **Keep Graph only as a fallback** during the migration. If an overage indicator arrives, call `checkMemberGroups` for the 20 or fewer group IDs the portal cares about. It is transitive, and needs only `User.Read` delegated for `/me`, reached through on-behalf-of. Cache the result per `oid` for minutes. This adds a network hop, a dependency and Graph throttling to the sign-in path.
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
   - Track a per-user group-count metric and alert when anyone with portal access passes 150.
   - Block manifest changes to `groupMembershipClaims` without review.
   - Add a test user with 250 groups to the release suite.

**3. Key trade-offs**

| Option | Upside | Cost |
|---|---|---|
| Graph on overage | Complete, transitive, no admin change | Latency, permissions, throttling, a new failure mode |
| Groups assigned to the app | Hours to ship, still group IDs | Direct membership only; P1; IDs remain tenant-specific |
| App roles | Small token, stable names, app-owned meaning | Role design and assignment work; no nested groups |

Choose Graph only when authorisation truly depends on hundreds of dynamic groups. Then treat it as a cached PIP, not a per-request call.

#### Follow-up question and quick answer

> **Follow-up:** After you move an adjuster's group into the approver role, when does it take effect?
>
> **Quick answer:** On the next token issuance. Default access tokens last 60–90 minutes, so allow up to that. To force it, revoke the user's sessions so the client must sign in again, and plan role changes with that delay in mind.

> 🔗 **Go deeper:** [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Q168. Oversized SSO cookies and group overage 400s](#sa-m04/h-q168-oversized-sso-cookies-and-group-overage-400s)

### Q870. Tenant-specific group IDs in a SaaS ERP

> **Scenario.** A SaaS ERP checks Entra group object IDs from its own tenant in code. It worked in the pilot, but every new customer tenant's users get 403s on day one, and engineers patch IDs per customer by hand. What is the design error, and how do app roles and per-tenant mapping fix it?

#### Architectural answer

**1. Root cause / core challenge**

A group object ID is a directory object in **one** tenant. The pilot ran in the vendor's own tenant, so the constants matched. A customer's "Finance Approvers" group is a different object with a different ID, and possibly a different name. Learn says it directly: an app that authorises on groups "will break in the next tenant", while app roles remain safe.

The hand patches make it worse:

- Every new customer means a code change and a deployment.
- The ID list grows into a cross-tenant pile with no `tid` attached.
- Nobody on the customer's side can see or change who has which access.

**How to prove it:**

- A customer user's token has a `tid` different from the vendor's.
- Its `groups` values match none of the constants.
- `git log` on the authorisation file shows one commit per customer.

**2. Production architectural fix**

1. **Define app roles on the multi-tenant app registration.** Use stable `value` strings such as `Erp.Admin`, `Ap.Clerk`, `Ap.Approver` and `Gl.Reader`. When a customer admin consents, Entra creates a service principal in their tenant, and the roles appear on it.

```json
"appRoles": [
  { "allowedMemberTypes": ["User"], "displayName": "AP approver",
    "value": "Ap.Approver", "description": "Approve supplier invoices",
    "isEnabled": true, "id": "<new GUID>" }
]
```

2. **Hand the assignment to the customer.** In onboarding:
   - The customer admin grants admin consent.
   - They assign **their own** users or groups to the roles under **Enterprise apps > Users and groups**. Group assignment needs P1 or P2, and nested membership isn't followed.
   - They turn on **Assignment required**, so unassigned users can't get tokens at all.
3. **Authorise on `roles`, partition on `tid`.**
   - Policies check the `roles` claim.
   - Every data access is keyed by `tid` plus `oid`.
   - Issuer validation binds `iss` to `tid` and to an allow-list of onboarded tenants.
4. **Add a per-tenant mapping table where roles aren't enough.** Some customers want rules that are their own, such as approval limits per cost centre. Keep a table of `(tid, group object ID) → ERP permission set` and expose it in a customer-admin screen.
   - Key it by object ID, **never display name**. Names aren't unique, which is why Entra emits cloud group names only for groups assigned to the app.
   - Have the customer's groups emitted as **groups assigned to the application**, to stay below the overage limit.
   - App roles are capped at 700 definitions per app, shared with scopes, so roles hold the stable categories and the table holds the per-customer detail.
5. **Migrate the pilot customers.** Convert each patched ID into a role assignment or a mapping row in the right tenant, then delete the constants.
6. **Guardrails.**
   - A CI rule fails the build on GUID literals in authorisation code.
   - The onboarding checklist verifies at least one `Erp.Admin` assignment before go-live.
   - Alert on a high 403 rate per `tid` on day one.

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

- **App roles only** give zero per-customer code and customer-owned assignment. But the role catalogue is yours, so changing it is a release, and customers lose nested groups.
- **The mapping table** adds flexibility per customer. It costs an admin UI, auditing, and the group-overage risk if customers map hundreds of groups.
- **Assignment required** blocks stray users, but forgotten assignments become support tickets at go-live. Script them into onboarding.
- **Graph lookups in each customer tenant** would need broad directory permissions in every tenant. Avoid them unless the product truly needs live directory data.

#### Follow-up question and quick answer

> **Follow-up:** A customer offboards and later rejoins with a new tenant after a merger. What breaks?
>
> **Quick answer:** Everything keyed by the old `tid` and `oid`: data, mappings and role assignments. Treat it as a tenant migration with an explicit old-to-new `tid` and user mapping, run by the vendor and approved by the customer. Never auto-match users on UPN or email.

> 🔗 **Go deeper:** [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [1. App roles and scopes on the API registration](#sec-entra-authz/h-1-app-roles-and-scopes-on-the-api-registration) · [Template 2: multi-tenant token validation checklist](#sec-entra-authz/h-template-2-multi-tenant-token-validation-checklist)

### Q871. Social sign-up takes over accounts linked by email

> **Scenario.** A fashion retailer on Microsoft Entra External ID links social and local accounts by the email claim. An attacker registers with a customer's address at a social provider that does not verify email, then lands in that customer's account with saved cards. Which claim should key an identity, and how do you link accounts safely?

#### Architectural answer

**1. Root cause / core challenge**

External ID did its job. The social sign-up created a **new user object** in the external tenant, with its own `oid` and a federated entry in its `identities` collection. The retailer's own code then joined that new identity to the old customer because the `email` claims matched.

The email claim proves nothing about who controls the mailbox:

- **OpenID Connect Core, section 5.7:** `iss` plus `sub` is the only guaranteed unique identifier. Email "MUST NOT" be used as one, and an issuer may reuse an address across users.
- **Microsoft identity platform:** the `email` claim "isn't guaranteed to be correct" and is mutable, so never use it for authorisation.
- **`xms_edov`:** the docs say Facebook and SAML/WS-Fed accounts **do not** have verified domains.
- **Custom OIDC providers:** External ID needs `email_verified` = true to create the account. But that is the upstream provider's own word, and a lax provider can still say it.

This is a known account-takeover class: the attacker never touches the victim's password.

**How to prove it:**

- **Duplicate users:** in Graph, find addresses held by more than one user object, where one has a federated identity.
- **App links:** in the app database, find customers linked to more than one `oid`.
- **Fast takeovers:** look for a link made within minutes of the second identity's creation, followed by a card use or an address change.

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

1. **Contain.**
   - Switch off email-based auto-linking behind a flag today.
   - For every link made by email, revoke sessions and refresh tokens, and force a step-up before any saved card is used.
   - Treat it as a fraud incident and notify affected customers.
2. **Re-key every customer on the token's stable identifier.**
   - The External ID tenant issues the token, so the key is `tid` plus `oid`. Store it as a mapping table from (`tid`, `oid`) to `customer_id`.
   - Each upstream identity is an `identities` entry (`issuer`, `issuerAssignedId`), and that pair must be unique within the tenant. Email stays as a contact attribute only.
3. **Link only after proving control of both accounts** (the diagram).
   - The customer signs in to the existing account first, with password plus MFA or an email OTP.
   - From account settings, they start a second sign-in with the social provider. Bind the `state` and nonce to the live session.
   - The backend checks that `oid` B is not already linked, records the link, and emails the account's address.
4. **Handle collisions without linking.** When a social sign-up carries an existing customer's email, touch nothing of theirs. Show a neutral "sign in to your existing account to connect this one" that doesn't reveal whether an account exists.
5. **Allow automatic linking only for a trusted, verified signal.** Use an allow-list of issuers that are authoritative for the address. One example is an Entra tenant whose token carries `xms_edov` = true; check whether your external tenant emits it. Even then, require an OTP to the mailbox before you link any account that holds payment methods.
6. **Guardrails:**
   - Step-up MFA before using a saved card, changing the delivery address or adding a payee. Check the MFA methods External ID currently supports.
   - Alert on "identity linked, new address, order" within 24 hours.
   - Add a CI test: a token with a matching email but an unknown `oid` must never resolve to an existing customer.

**3. Key trade-offs**

- **Explicit linking** adds friction: some customers will end up with two accounts and phone support.
- **Verified-email auto-linking** is smoother, but it trusts every allow-listed issuer's verification forever. One weak issuer reopens the hole.
- **Step-up at checkout** costs conversion. Scope it with risk signals (new device, new identity, new address) rather than asking every time.
- **Re-keying** is a data migration across orders and loyalty records; run both keys side by side.

#### Follow-up question and quick answer

> **Follow-up:** Customers now have duplicate accounts after you stopped auto-linking. How do you merge them safely?
>
> **Quick answer:** Offer a self-service merge that needs a fresh sign-in to both accounts in one session. Move orders and points to the survivor, ask for the card security code before a stored card's first reuse, then disable the losing user object and audit the merge.

> 🔗 **Go deeper:** [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) · [Hard boundaries and security traps](#sec-entra-authz/h-hard-boundaries-and-security-traps) · [Template 4: the claims contract for a new API](#sec-tokens/h-template-4-the-claims-contract-for-a-new-api)

### Q872. Approval limits that role attributes cannot express

> **Scenario.** A procurement SaaS has `[Authorize(Roles = "...")]` on 900 endpoints. A new rule says approvers may approve up to their own limit, never their own requests, and only for their cost centre, and nobody can express it. How do you move to policy-based and resource-based authorisation, and where do the checks live?

#### Architectural answer

**1. Root cause / core challenge**

A role attribute answers one question: is the caller an approver? The new rule asks a different one: may **this** caller approve **this** request? That needs three facts a role cannot hold:

- the request's amount, requester and cost centre;
- the approver's own limit;
- the approver's cost centres.

ASP.NET Core evaluates attributes before model binding and before any code loads the resource. So `[Authorize]` can never see the purchase request. Learn calls the alternative **imperative authorisation**.

Encoding it as roles recreates role explosion; hard-coding it in 900 controllers scatters it.

The second-order problem is that controllers are not the only way in. Bulk approve, approve-by-email links, imports and message handlers all change approval state, and none of them carries the attribute.

**How to prove it:**

- **Inventory the attributes:** count the distinct role strings and the endpoints per string.
- **Find every writer:** list every code path that writes `ApprovalStatus`.
- **Measure today's violations:** query for approvals where the approver equals the requester, the amount exceeds the approver's recorded limit, or the cost centres differ.

**2. Production architectural fix**

1. **A behaviour-neutral first step.**
   - Set a **fallback policy** that requires an authenticated user, so new endpoints are protected by default.
   - Codemod each role string into a named policy (`[Authorize(Policy = "Approver")]`) with the same semantics. You now have one place to change each rule.
2. **A resource-based requirement and handler.** The handler gets the loaded request, and the limits come from a data source through dependency injection.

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

   `context.Fail()` guarantees a deny even if another handler succeeds. Handlers run in any order, so never depend on ordering. Make it scoped because it depends on a scoped data store.
3. **Where the checks live.**
   - Controllers keep the coarse policy (is the caller an approver at all).
   - The **application service** that handles the `ApproveRequest` command is the single choke point. It loads the request and calls `AuthorizeAsync(user, request, "CanApprove")`. The API, bulk endpoint, email link and queue handler all go through it.
   - The domain entity enforces the invariant too: `Approve(approverKey)` throws on self-approval. That is defence in depth, not the primary check.
   - Return 404 rather than 403 for requests outside the caller's cost centres, so the API doesn't reveal that they exist.
4. **Make limits real data.**
   - Hold effective-dated limits sourced from the finance system, and cache them for seconds, not hours.
   - Write the limit version and the policy version into the approval audit row.
5. **Migrate in shadow.**
   - For two weeks, run the handler beside the old roles and log every disagreement without enforcing.
   - Then enforce one endpoint group at a time behind a flag.
6. **Test it.**
   - Table-driven handler tests: at the limit, one unit over, self, wrong cost centre, delegated approver.
   - An integration test that calls every state-changing route.
   - An architecture test that fails the build if an endpoint has no policy, or if `Approve` is called outside the service.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Policies plus resource handlers in-process | Typed, testable, fast | Rules ship with app releases |
| External PDP (OPA, a policy service) | One rule set across services | A network hop and a new failure mode; decide fail-closed |
| Checks in the application service | Every path covered | Controllers no longer show the whole story |
| Limits read live | Never stale | A lookup on every approval; cache briefly |

#### Follow-up question and quick answer

> **Follow-up:** The approver's inbox must list only requests they may approve. Do you call `AuthorizeAsync` for every row?
>
> **Quick answer:** No. That is N data lookups and it breaks paging. Express the same rule as a query predicate (cost centre in my set, amount up to my limit, requester not me) from one shared specification, and keep the handler as the final check when they click Approve. Add a property test that the predicate and the handler agree.

> 🔗 **Go deeper:** [4. A resource-based authorisation handler (the PDP)](#sec-entra-authz/h-4-a-resource-based-authorisation-handler-the-pdp) · [Where decisions are made: PEP, PDP, PIP and PAP](#sec-entra-authz/h-where-decisions-are-made-pep-pdp-pip-and-pap) · [Q238. Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings)

### Q873. Role explosion at a bank, RBAC plus ABAC

> **Scenario.** A retail bank has 4,200 roles for 9,000 staff, one for each mix of branch, product and approval limit; a joiner waits five days for access, and audit cannot say why anyone holds a role. Do you move to ABAC, prune RBAC, or combine them, and how do you migrate without a big bang?

#### Architectural answer

**1. Root cause / core challenge**

RBAC is being used to store **attributes**. Each role is a cross product. For example, 140 branches × 6 products × 5 limit bands = 4,200 roles (illustrative). Every new branch adds 30 roles, and nothing ties a role back to the fact that justified it.

Three symptoms follow:

- **Joiners wait** because each role needs its own manual request and approval.
- **Movers accumulate.** Nothing removes the old branch's roles when someone moves.
- **Audit cannot answer "why".** The real reason ("lending officer at branch 042, certified for mortgages") lives in HR, not in the role.

Pure ABAC is not the answer either. Auditors and managers reason in duties ("credit approver"), and segregation-of-duties rules are written against duties.

**How to prove it:**

- **Role mining:** split each role name into its parts and count roles with two or fewer members.
- **Movers:** measure how many users hold roles whose branch differs from their HR branch.
- **Joiner delay:** measure the time from the HR hire date to the first successful sign-in to each core app.

**2. Production architectural fix**

**Combine them.** Use RBAC for coarse duties and ABAC for the fine-grained context.

1. **Prune to duties.** Collapse the 4,200 roles into a few dozen job-function roles, such as Teller, Lending Officer, Credit Approver and Branch Manager. Publish them as Entra **app roles**, so they arrive in the `roles` claim.
2. **Name an authoritative source for each attribute:**
   - **HR:** branch, cost centre and grade, flowing into Entra through HR-driven provisioning.
   - **Certification register:** product certifications.
   - **Credit-limit register:** approval limits.
3. **Decide attributes at run time, in a policy decision point.** The rule reads like `role == CreditApprover AND user.branch == loan.branch AND loan.amount <= user.limit AND loan.product in user.products`.
   - Put the PDP in-process or in a shared policy service, and fetch limits from the register (the PIP), not from the token. A limit in a token is stale for the token's whole lifetime.
   - Note that Entra **custom security attributes are not emitted in JWT or SAML tokens**. They feed Azure ABAC conditions only. If an attribute must ride in the token, use a directory extension attribute.
4. **Automate joiner, mover and leaver.**
   - In Entra ID Governance, create **access packages with automatic assignment policies**. They add and remove assignments as attributes change, with up to 15,000 identities per policy and an optional grace period after someone leaves scope.
   - Add **lifecycle workflows** for joiner and leaver tasks.
   - Don't build rules on `memberOf`. From 3 November 2026, auto-assignment policies that use it are quarantined.
   - Both features need Entra ID Governance or Entra Suite licences.

```text
Auto-assignment rule, shape only:
(user.jobTitle -eq "Credit Approver")
  -and (user.employeeType -eq "Employee")
```

5. **Keep exceptions visible.** Anything that doesn't fit a rule becomes a time-boxed access package with an approver. Quarterly access reviews cover only these exceptions.
6. **Migrate without a big bang, one application at a time:**
   - **Shadow-evaluate.** Compute the attribute decision beside the existing role check and log every disagreement.
   - **Old grants, new denies:** usually leftover mover access. Send it to review and remove it.
   - **Old denies, new grants:** attribute gaps or rule bugs. Fix them before you cut over.
   - **Cut over** when disagreements are explained, and retire a legacy role once its sign-in usage reaches zero for 30 days (illustrative).

**3. Key trade-offs**

| Option | Works when | Breaks when |
|---|---|---|
| Prune RBAC only | Few dimensions, stable organisation | Every new branch or product multiplies roles |
| Pure ABAC | Clean, trusted attribute sources | Auditors need duty-level answers; SoD is hard to express |
| RBAC duties plus ABAC context | Duties are stable and context varies | HR data quality is poor, since every error becomes an access error |

The combined model moves risk into **data quality**. Fund HR data cleansing before cut-over. A wrong branch code now grants the wrong branch.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks who could approve a loan above the top limit band at branch 042 on 3 March. How do you answer in ABAC?
>
> **Quick answer:** Version both the policies and the attribute values with effective dates, and log every decision with the inputs used. Then replay the policy for that date against the attribute snapshot. Without versioned attributes, ABAC can say who can approve today, not who could then.

> 🔗 **Go deeper:** [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac) · [RBAC, ABAC or ReBAC: the chooser](#sec-cheatsheet/h-rbac-abac-or-rebac-the-chooser) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q874. Retagging blobs to escalate ABAC read access

> **Scenario.** A data platform uses Azure ABAC conditions on blob index tags so tenants' analysts read only their own files. A pen test shows that anyone who can write index tags can retag another tenant's blobs and read them. Where is the escalation path, and how do you separate setting attributes from being granted by them?

#### Architectural answer

**1. Root cause / core challenge**

The read condition compares the analyst's custom security attribute with the blob's `tenant` index tag. That makes the tag a **grant**. Anyone who can write the tag can grant themselves access.

Who can write tags:

- **Storage Blob Data Owner.** Its data action is `blobs/*`, which includes `Microsoft.Storage/storageAccounts/blobServices/containers/blobs/tags/write`.
- **Any custom role** that carries that data action.
- **A SAS with the `t` permission, and Shared Key callers.** Neither is evaluated against role conditions at all.

Storage Blob Data Contributor lacks `tags/write`. But it can create or replace blobs with an `x-ms-tags` header (the `Blob.Write.WithTagHeaders` suboperation), so it can label data into another tenant.

`Set Blob Tags` needs no read permission. It also doesn't change the blob's last-modified time or eTag, so the retag is quiet. Learn's ABAC security guidance says exactly this: if conditions use index tags, you must protect the tags themselves.

Two more gaps:

- **Inherited assignments.** Conditions live on individual role assignments. An unconditioned data role at the resource group or subscription bypasses them.
- **Hierarchical namespace.** On HNS accounts, ACLs bypass conditions, and request tag attributes aren't available.

**How to prove it:**

- In `StorageBlobLogs`, find `SetBlobTags` followed by `GetBlob` on the same blob by the same caller.
- List every role assignment that includes `tags/write`, at every scope.
- Check `allowSharedKeyAccess` on the account.

**2. Production architectural fix**

1. **Contain.**
   - Remove `tags/write` from analysts.
   - Restore tags from the logs and from the ingestion manifest.
   - Disable Shared Key, which also kills account and service SAS. User delegation SAS still honours conditions.
   - Treat every retag-then-read pair as a data breach.
2. **Make the tenant boundary structural, not writable.** Use one container per tenant, or one account for each large tenant. Scope role assignments to that container, or condition them on the container name. Nobody with data rights can rename a container, so no data-plane attribute decides tenancy.
3. **Keep tags for classification within a tenant only**, such as `sensitivity`. Then a mistaken retag can only move data within the tenant's own boundary.
4. **Separate setting attributes from being granted by them:**
   - **Analysts** get Storage Blob Data Reader with the read condition only: no write, no tags.
   - **Ingestion managed identity** is the only principal that sets tags. Give it a custom role with `blobs/write`, `add/action` and `tags/write`. Use `@Request` conditions so tags must be set in the same write as the data. Learn recommends this to avoid a window where data and tags disagree.
   - **Tenant data stewards** may retag, but only within their own tenant (snippet).
   - **The principal side.** Only the **Attribute Assignment Administrator**, scoped to the attribute set, can change an analyst's tenant attribute. Global Administrator can't by default. Put that role behind PIM.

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

   Both the new and the existing `tenant` tag must equal the steward's own attribute. So untagged blobs and other tenants' blobs cannot be claimed.
5. **Guardrails:**
   - An Azure Policy or scheduled audit that flags any storage data role assignment without a condition, at any scope.
   - Alerts on `SetBlobTags` that changes a `tenant` key.
   - Tags aren't copied by Copy Blob and differ per version and snapshot, so set them explicitly on every write path.

**3. Key trade-offs**

- **Containers per tenant** are simple and auditable, but they multiply role assignments. Use groups per tenant and watch the subscription's role assignment limit.
- **Accounts per tenant** give the strongest isolation, with separate keys, networking and logs, at a higher operational cost. Keep them for regulated or large tenants.
- **Tag-only isolation** stays attractive for cross-tenant analytics. Choose it only if tag writers are a tiny, monitored set of pipelines.
- **Disabling Shared Key** breaks legacy tools. Inventory them first.

#### Follow-up question and quick answer

> **Follow-up:** Can a tenant's analyst still read another tenant's blob if both are in one container and the steward condition is in place?
>
> **Quick answer:** Not through retagging. But check every other assignment that analyst holds: an unconditioned Reader at the resource group, a leftover SAS or HNS ACLs would each bypass the condition. That's why the boundary should be the container, with tags only as a second layer.

> 🔗 **Go deeper:** [6. Azure ABAC: receipt images readable only within the merchant](#sec-entra-authz/h-6-azure-abac-receipt-images-readable-only-within-the-merchant) · [Q845. ABAC GA masks data behind owner-rights views](#sa-m17/h-q845-abac-ga-masks-data-behind-owner-rights-views)

### Q875. Zanzibar ReBAC versus ACLs for 30 million documents

> **Scenario.** A legal collaboration SaaS checks document access with a recursive SQL query over folders, shares, groups and matters. At 30 million documents, permission checks take 800 ms at p95 and list pages time out. Do you adopt a Zanzibar-style ReBAC engine, denormalise into ACLs, or flatten the rules into ABAC?

#### Architectural answer

**1. Root cause / core challenge**

The permission model is a **graph**: document to folder chain to matter, with grants to users and nested groups. The recursive CTE walks that graph for each request.

That gives two different queries with different costs:

- **Check: "can user U see document D?"** This is a walk upward from D. Its cost grows with folder depth, the number of shares per level and group nesting. The 800 ms p95 lives in the deep tails: long folder chains and groups nested inside groups.
- **List: "which of 30 million documents can U see?"** This reverse query has no index; walking every candidate row, or expanding all U can reach, times out.

**How to prove it:**

- `EXPLAIN (ANALYZE, BUFFERS)` on slow checks, bucketed by recursion depth.
- Histograms of folder depth, group nesting and documents visible per user.

**2. Production architectural fix**

**The options, judged:**

- **Denormalised ACLs** (a materialised user-to-document table). Reads are fast, but sharing a folder of 2 million documents writes millions of rows, and revocation lags while the fan-out runs (the failure in Q335).
- **ABAC flattening** (a matter id on each document, matched against the user's matters). Cheap for the common case, but ad hoc shares, folder inheritance and ethical walls are **relationships**, so flattening loses them or reinvents the graph.
- **Zanzibar-style ReBAC** (OpenFGA, a CNCF incubating project, or SpiceDB, which is open source). Relationship tuples plus rewrite rules, with cached graph walks. Zanzibar's zookies stop a stale cache granting access just after a revoke (the "new enemy" problem). SpiceDB has the equivalent ZedTokens with `at_least_as_fresh`. OpenFGA has no such tokens yet (its docs call them future work); it offers a per-query `HIGHER_CONSISTENCY` option that skips the cache.

**Recommendation: ReBAC for checks, plus a coarse index for lists.**

1. **Model it** (shape only, OpenFGA-style DSL):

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

   Lines are wrapped for width; check the current OpenFGA syntax.

2. **Migrate behind the existing API.**
   - Dual-write tuples from SQL through the transactional outbox or CDC, then backfill.
   - Shadow-compare the engine with the CTE on live traffic; cut over when disagreements reach zero.
   - After an access change, read fresh. On SpiceDB, store the ZedToken on the document row and pass it with `at_least_as_fresh`. On OpenFGA, use `HIGHER_CONSISTENCY` when the row's last access change is younger than the cache TTL.
3. **Fix lists separately.** OpenFGA's own guidance gives three patterns:
   - **ListObjects:** suits users with a small number of accessible objects (in the low thousands).
   - **Search, then check:** suits pages where most candidates are visible.
   - **A local index built from the change stream:** suits users with low visibility in a large corpus.

   Here, index each document with its **matter id plus principal ids at group granularity** (not per user). Filter by the user's expanded matters and groups, a small set, then batch-check only the 50 rows on the page to catch index lag and revocations.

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
   - **SLOs:** check p95 under 20 ms; list p95 under 400 ms (both illustrative).
   - **Revocation:** time from revoke to "denied everywhere" is alerted.
   - **Model tests:** known access cases run in CI.

**3. Key trade-offs**

| Option | Check latency | List | Revocation | Cost |
|---|---|---|---|---|
| Recursive SQL | Slow tails | Times out | Immediate | None new |
| Denormalised ACLs | Fast | Fast | Lags behind fan-out | Write amplification |
| ABAC flattening | Fast | Fast | Fast | Loses shares and walls |
| ReBAC plus index | Fast, cached | Fast with post-check | Fresh reads after changes | A new critical service to run |

Choose ABAC only if shares are rare and walls are matter-wide.

#### Follow-up question and quick answer

> **Follow-up:** An ethical wall must block a lawyer from one matter even though a firm-wide group grants access. How does ReBAC express that?
>
> **Quick answer:** Add an exclusion relation, such as `define viewer: (...) but not blocked`, with `blocked` tuples written by the conflicts team. Exclusions cost more to evaluate than unions, so test latency. The search index must honour blocks too, and an index hit never skips the final check.

> 🔗 **Go deeper:** [5. A ReBAC check sketch (OpenFGA-style)](#sec-entra-authz/h-5-a-rebac-check-sketch-openfga-style) · [Q876. New enemy problem and consistency tokens](#sa-m18/h-q876-new-enemy-problem-and-consistency-tokens) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q876. New enemy problem and consistency tokens

> **Scenario.** After moving to a ReBAC service with a permission cache in each region, a media company finds that a freelancer removed from a project could still open a script added minutes after the removal. Which consistency guarantee was missing, and how do consistency tokens fix it without losing the cache?

#### Architectural answer

**1. Root cause / core challenge**

This is the **"new enemy" problem** from Google's Zanzibar paper (USENIX ATC 2019). The paper gives two forms:

- **Update order ignored:** a user is removed from a folder, then new content is added that inherits the folder's ACL. A check that ignores the order of the two changes lets the removed user see the new content.
- **Old ACL on new content:** a check is evaluated against a snapshot taken before the removal.

The regional cache did both. A check on `script:new#view@freelancer` breaks down into the sub-question `project#member@freelancer`. That answer was cached before the removal, so it was still "true" minutes later. The script was new, but the cached subproblem was not. Engines cache subproblems on purpose; OpenFGA's docs describe exactly this kind of Check subproblem cache. The missing guarantee is that **any check that can see the content must also see every ACL change made before that content** (Zanzibar calls this external consistency, plus "at least as fresh" snapshot reads).

**How to prove it:**

- Each check ran in "minimise latency" mode, from the cache.
- Its evaluated revision is older than the ZedToken the removal write returned.
- Replayed with full consistency, the check denies.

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

1. **Contain.** Flush the affected regional caches. Join every removal from the engine's change stream (SpiceDB's Watch API) to access logs to find reads after a removal.
2. **Write path: store the token with the content.** Every content change, and every change to who can reach it, writes relationships first, then saves the returned ZedToken in the same database transaction as the content row. SpiceDB's docs say to refresh the stored token when the resource is created, deleted or changed, or when access to it is added or removed. For hierarchies, also reference the parent's token, so a project membership change raises the floor for every script in it.
3. **Read path: pass the token on the check.** Ask for `at_least_as_fresh` with the newer of the script's and the project's tokens. The engine serves any cached answer whose revision is at least that fresh, and recomputes the rest. Most scripts haven't changed recently, so most checks still hit the cache.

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

4. **Key any application-level cache by revision.** A gateway cache keyed only by (user, resource, permission) brings the bug back. Store the revision with each entry, and serve it only if that revision is at least the required token. Treat Watch-driven eviction of removals as defence in depth.
5. **Mind the datastore.** SpiceDB's `fully_consistent` bypasses caches, and on CockroachDB it does not guarantee read-after-write. Its docs say to use `at_least_as_fresh` with a ZedToken there instead.
6. **On OpenFGA,** there are no zookie-style tokens yet. Its docs describe them as future work. Instead, use `HIGHER_CONSISTENCY`, which skips the cache, only when the resource or its parent changed within the cache TTL. Its docs suggest choosing the mode at runtime from a last-modified timestamp.
7. **Guardrail:** a synthetic test removes a user, adds a script and checks from the other region within a second, expecting a deny.

**3. Key trade-offs**

| Option | Cost | When |
|---|---|---|
| Tokens stored with content | A schema column plus write-path discipline | Default for documents and scripts |
| Full consistency everywhere | Cache bypassed, higher latency and datastore load | Rare admin screens only |
| Revision quantisation (SpiceDB default window is a few seconds; check your version) | Larger windows mean more hits but more staleness | Tune with load tests |
| Watch-driven eviction only | Fast, but event lag still leaves a window | Never as the only control |

#### Follow-up question and quick answer

> **Follow-up:** A list page shows 500 scripts. Do you pass 500 tokens?
>
> **Quick answer:** No. Use the project's token (or the newest token on the page) as one floor for a bulk check or a lookup call. Any script changed more recently carries its own newer token, so use the maximum. Cost is one fresh-enough snapshot per page, not one per row.

> 🔗 **Go deeper:** [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac) · [A ReBAC check sketch (OpenFGA-style)](#sec-entra-authz/h-5-a-rebac-check-sketch-openfga-style) · [Q335. Matter revocation lags behind indexed ACLs](#sa-m07/h-q335-matter-revocation-lags-behind-indexed-acls)

### Q877. Local policy evaluation and per-decision failure modes

> **Scenario.** A logistics platform moved every authorisation decision to one central policy decision point. When it degraded for 12 minutes, 70 services failed closed and depots stopped scanning parcels. How do you redesign policy distribution, local evaluation, and the choice of fail-open or fail-closed for each kind of decision?

#### Architectural answer

**1. Root cause / core challenge**

Centralising **policy authoring** was right. Centralising **policy evaluation** made one network hop a hard dependency of every request. Its availability then capped all 70 services. Each service applied one failure mode, "deny", to every decision, so a parcel scan was treated exactly like a refund.

There are three hidden couplings:

- **Latency became availability.** Envoy's `ext_authz` gRPC client times out after 200 ms by default. A degraded PDP answering in 300 ms is, to the caller, down.
- **Retries amplified the outage.** 70 services retrying a slow PDP add load just as it struggles.
- **One failure policy for all.** A scan, which is idempotent, low-harm and audited later, shared a failure policy with a payment, which is irreversible.

**How to prove it:** plot PDP p99 against `ext_authz` timeouts and 403s per service for the 12 minutes, and count retries per original request.

**2. Production architectural fix**

1. **Evaluate locally.** Run the engine next to each service: an OPA sidecar or DaemonSet, or an embedded library. Cedar is an Apache-2.0 Rust crate, default-deny, where any `forbid` overrides a `permit`. Decisions become an in-process or localhost call. The central service becomes a **policy administration and distribution** plane, not a hot path.
2. **Ship policy and data as signed, versioned bundles.**
   - OPA verifies a JWT in `.signatures.json` against configured keys, and activates a bundle only if verification passes. Otherwise the previous bundle stays active: that is your last-known-good.
   - Set `persist: true` so a restarted pod loads the last bundle from disk while the bundle server is down.
   - Gate readiness on `/health?bundles`, which returns 500 until every configured bundle has activated, so a pod never serves without policy.
   - Put a `revision` in each manifest.
   - Delta bundles cannot be signed and are not persisted. Use them only for fast-changing, low-risk data.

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

3. **Classify every decision and give each class a staleness budget and a failure mode:**

| Class | Example | If policy or data is stale or the engine is unhealthy |
|---|---|---|
| Operational continuity | Scan parcel, print label | Keep deciding on last-known-good for up to 24 hours (illustrative); mark the decisions degraded |
| Personal data read | Open consignee address | Last-known-good for 1 hour (illustrative), then deny |
| Money or irreversible | Refund, release payment | Deny with 503 as soon as the bundle is older than 15 minutes (illustrative) |
| Admin | Change depot roles | Always needs fresh policy; otherwise deny |

   Fail-open is never "allow everything". At most it is "allow this low-harm, reversible action for an authenticated scanner identity, record it, and review it afterwards".
4. **Where a remote call remains,** set per-route timeouts below the caller's budget, with a circuit breaker and capped, jittered retries. Keep `failure_mode_allow` false except on continuity routes, where `failure_mode_allow_header_add` marks the request so the service logs it as degraded.
5. **Audit.** Send OPA decision logs, which carry a `decision_id`, together with the bundle revision, to a buffered local sink and then to Log Analytics. After an incident, re-evaluate degraded decisions against the correct policy and raise exceptions.
6. **Guardrails.** Run `opa test` and replay yesterday's decision logs against every candidate bundle in CI. Roll out a bundle to a canary group of depots first. In chaos tests, kill the bundle server for an hour and assert that scans succeed and refunds return 503.

```mermaid
flowchart LR
  CI["Policy repo and CI<br/>test, sign, version"] --> CDN["Bundle store<br/>signed revisions"]
  CDN --> S1["Scan service<br/>local OPA, persisted bundle"]
  CDN --> S2["Payments service<br/>local OPA, strict freshness"]
  S1 --> LOG["Decision logs<br/>Log Analytics"]
  S2 --> LOG
```

**3. Key trade-offs**

- **Local evaluation** removes the hot-path dependency, but revocation now waits for the bundle-propagation delay. Keep revocation-critical data on a short polling interval or a live lookup.
- **Persisted bundles** survive restarts but sit on disk. Never put secrets in them.
- **Per-class modes** add design and test effort, and every class needs an owner who signs off on its staleness budget.

#### Follow-up question and quick answer

> **Follow-up:** Now that policy is distributed, how do you stop one bad bundle from taking down every depot at once?
>
> **Quick answer:** Only CI can sign bundles, and every bundle passes unit tests and a replay of recent decisions before it is signed. Roll it out by revision to a canary group first, and watch the deny-rate delta. Rollback means repointing the manifest to the previous signed revision. Pods already hold it as last-known-good, so recovery takes one polling interval.

> 🔗 **Go deeper:** [Where decisions are made: PEP, PDP, PIP and PAP](#sec-entra-authz/h-where-decisions-are-made-pep-pdp-pip-and-pap) · [Q238. Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings) · [Fail closed vs fail open](#azure-production/h-fail-closed-vs-fail-open)

## Microsoft Entra ID controls: Conditional Access, token protection, consent and break-glass (Q878–Q884)

### Q878. Device code phishing and meeting-room exceptions

> **Scenario.** Staff at a law firm receive Teams messages with device codes and a "verify your mailbox" link, and three mailboxes are taken over despite MFA. Why did MFA not help, and how do you restrict the device code flow with Conditional Access without breaking 400 meeting-room devices that depend on it?

#### Architectural answer

**1. Root cause / core challenge**

The device authorisation grant (RFC 8628) splits sign-in across two devices. The device that asks for the code is the one that receives the tokens. The attacker starts the flow with a legitimate public client and sends the victim the user code. The victim enters it on the **genuine** Microsoft page and completes MFA. The attacker's polling session then receives the access and refresh tokens.

MFA worked as designed: it proved the victim's identity, on the real domain. Even a passkey does not help, because the origin check passes on a real Microsoft page. The flaw is **consent to a session someone else started**, not weak authentication.

Microsoft Threat Intelligence reported this pattern in February 2025 (Storm-2372). That campaign used messaging-app rapport and fake Teams invites. Microsoft later reported the attacker switching to the Microsoft Authentication Broker client ID, registering its own device and obtaining a Primary Refresh Token. A revoked session therefore may not be the end of it.

**How to prove it:**

- Filter the sign-in logs by **authentication protocol = device code** for the three users.
- Expect a successful sign-in whose IP and location differ from the session that later reads the mail.
- Check the audit logs for device registrations, new authentication methods and inbox rules in the same window.

**2. Production architectural fix**

1. **Contain now (defensive steps only):**
   - Revoke sessions (`revokeSignInSessions`) for the three users.
   - Delete any device the attacker registered, any methods it added, and any forwarding or inbox rules.
   - Scope what was read using the mailbox audit records.
   - Hunt for other victims:

```kusto
// shape only - check the current SigninLogs schema
SigninLogs
| where TimeGenerated > ago(30d)
| where AuthenticationProtocol =~ "deviceCode" and ResultType == 0
| summarize n=count(), ips=make_set(IPAddress, 10)
    by UserPrincipalName, AppDisplayName
| order by n desc
```

2. **Inventory legitimate use.** The same query over 30 days should show the 400 room resource accounts and little else. Learn recommends a report-only policy or the **authentication protocol** filter for exactly this purpose. Note any Device Registration Service use too. Since September 2024, authentication flows policies that target **all resources** are enforced on that service, so exclude it if you register devices with device code.
3. **Policy A: block device code for people.**
   - Users: all users, excluding the `EmergencyAccess` and `TeamsRooms-Resource` groups.
   - Target resources: all resources.
   - Condition: authentication flows, device code flow, plus authentication transfer.
   - Grant: block.
   - Run it in report-only mode for a week and check it with What If, then enforce. Learn's guidance is to block device code flow wherever possible.
4. **Policy B: the room exception, done properly.** Learn's own example for this condition is Android-based conference-room devices: block device code everywhere except for those devices in a specific network location. For the resource-account group:
   - allow device code only from the named locations where devices and the admins who sign them in actually sit;
   - require a compliant device where the devices are enrolled in Intune.
   Teams device guidance agrees: use a separate policy for resource accounts, exclude them from all other policies, and get MFA-equivalent assurance from **known network plus compliant device**. It also says to exclude these accounts from sign-in frequency, which otherwise signs the rooms out. Use filters for devices (extension attributes on the device object) to target the room devices themselves.
5. **Shrink the exception.** Use remote sign-in from the Teams admin center (admins issue verification codes, no shared passwords), and give resource accounts nothing worth stealing.
6. **Cut the lure channel.** Restrict Teams external access to allow-listed domains.
7. **Know the side effect.** Sessions that began with device code are **protocol-tracked**: later refreshes on any flow can be blocked. Learn's troubleshooting page documents this with error `AADSTS530036`. Brief the service desk.

**3. Key trade-offs**

- **Blocking for everyone except rooms** stops the attack class, but command-line tools that use device code break. Move them to browser-based or brokered flows, or add a named, time-boxed exception group.
- **Location-scoped room exceptions** depend on accurate named locations. A guest Wi-Fi range accidentally inside the location reopens the gap.
- **External-access allow lists** cut friction-free collaboration with new clients. Use an intake process, not open federation.

#### Follow-up question and quick answer

> **Follow-up:** Would requiring phishing-resistant MFA for all users have stopped this?
>
> **Quick answer:** No. The victim authenticated on the genuine Microsoft origin, so a passkey works exactly as intended and the tokens still go to the attacker's poller. Only removing the flow (the authentication flows condition) or binding the session to a managed device the attacker doesn't control closes it. Phishing-resistant MFA still matters for adversary-in-the-middle kits.

> 🔗 **Go deeper:** [Device code: sign in on another device](#sec-oauth-flows/h-device-code-sign-in-on-another-device) · [Lock down device code and implicit with policy and scripts](#sec-oauth-flows/h-7-lock-down-device-code-and-implicit-with-policy-and-scripts) · [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine)

### Q879. Conditional Access lockout and break-glass design

> **Scenario.** On a Friday night, a new Conditional Access policy requiring a compliant device for all users and all apps locks out all 30 administrators of a freight company. The break-glass accounts were in scope too, and their FIDO2 keys sit in a closed office's safe. How do you recover, and how should break-glass be designed?

#### Architectural answer

**1. Root cause / core challenge**

The policy was correct for staff, but its blast radius had no exceptions. "All users, all resources, require compliant device" also covers:

- the admin portals;
- the administrators, who use browsers or workstations not enrolled in Intune;
- the emergency accounts.

Microsoft's emergency-access guidance is explicit. Exclude emergency accounts from any Conditional Access policy that blocks or restricts sign-in, because a compliant-device or MFA control "might" make the account unusable in exactly the emergency it exists for. Report-only policies need no exclusion.

The second failure was physical. Learn says to store credentials in fireproof safes "in secure, separate locations". Both keys sat in one building that was closed.

**How to prove it:**

- Sign-in logs for each admin show failure `53003` (blocked by Conditional Access), with the new policy as the enforcing policy.
- The audit log shows who enforced it, when, and that it went straight to "On" without a report-only phase.

**2. Production architectural fix**

**Recover tonight, in this order:**

1. **Use a workload identity, if one exists.** Policies assigned to users don't apply to service principals. If Conditional Access is managed as code, the pipeline's identity holds `Policy.ReadWrite.ConditionalAccess`, and it can set the policy to report-only:

```http
# shape only - check the current Graph docs
PATCH https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies/{policy-id}
Content-Type: application/json

{ "state": "enabledForReportingButNotEnforced" }
```

2. **Find any compliant device.** A staff laptop enrolled in Intune satisfies the grant. One administrator can sign in through a supported browser on that laptop and switch the policy to report-only.
3. **Get the keys.** Call facilities or security to open the office. This is slow but certain.
4. **Microsoft support.** Learn documents no self-service bypass. Community answers describe recovery through Microsoft's support and data-protection teams after proof of tenant ownership, and it can take days. Open the case in parallel; check your support contract.

**Then redesign:**

5. **Emergency accounts per Learn:**
   - at least two cloud-only accounts on `*.onmicrosoft.com`, not federated or synchronised;
   - Global Administrator assigned **permanent active** in PIM;
   - passkeys (FIDO2) as the method, or certificate-based authentication if you already run PKI, and different from the method normal admins use;
   - no tie to any person's phone.

   The method is not optional. Azure's mandatory MFA applies to the Azure portal and the Entra, Intune and Microsoft 365 admin centres. Learn says it applies to break-glass accounts too, whatever Conditional Access exclusions they have, and that Phase 1 postponement ran only to 2025-09-30. A break-glass account with only a password can't administer anything.
6. **Two keys per account, in separate places.** For example, head-office and a second depot's safe, with a sealed procedure and dual control. Change safe combinations when holders leave.
7. **One `EmergencyAccess` group** excluded from every policy that blocks or restricts sign-in. Add a CI check that fails any policy JSON missing the exclusion.
8. **Monitor and drill.** Learn suggests an Azure Monitor alert on any `SigninLogs` row for the accounts' object IDs, at severity 0, and drills at least every 90 days, quarterly against the current policy set.
9. **Change discipline for Conditional Access:**
   - every policy starts in report-only, plus a What If run for an admin, a staff member, a guest and the emergency accounts;
   - widen the targeting in stages: pilot group, then a department, then everyone;
   - no enforcement changes on Friday evenings;
   - the policy is reviewed in a pull request;
   - excluding admin portals is not a fix. Admins should get their own policy that requires a phishing-resistant authentication strength and a privileged access workstation.

**3. Key trade-offs**

| Choice | Benefit | Risk to manage |
|---|---|---|
| Emergency accounts excluded from all blocking policies | Always usable | High-value target; mitigate with passkeys, alerts and drills |
| Pipeline identity able to edit policies | Fast recovery path | Itself a takeover route; use a federated credential, protected branch and approvals |
| Keys at two sites | Survives one site closing | More custody to audit |
| Staged rollout | Small blast radius | Slower security improvement |

#### Follow-up question and quick answer

> **Follow-up:** Why not give the emergency accounts their own Conditional Access policy that requires phishing-resistant MFA, instead of excluding them?
>
> **Quick answer:** Learn treats any enforced restricting policy as a lockout risk, and the passkey already gives phishing-resistant strength. Mandatory MFA for the admin portals still applies, because Azure enforces it, not Conditional Access. Exclude the accounts, and let the alert on every sign-in be the compensating control.

> 🔗 **Go deeper:** [Q884. Just-in-time admin roles for night-time incidents](#sa-m18/h-q884-just-in-time-admin-roles-for-night-time-incidents) · [Template 4: Conditional Access baseline (staff)](#sec-entra-authz/h-template-4-conditional-access-baseline-staff) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q880. Illicit consent grant survives password resets

> **Scenario.** An energy retailer finds that 200 staff consented to a "PDF signer" app that asked to read mail with offline access. Resetting their passwords did not stop the attacker reading mail for three more weeks. Why not, and how do you redesign user consent, the admin-consent workflow and app governance?

#### Architectural answer

**1. Root cause / core challenge**

Users granted a delegated grant (`Mail.Read` plus `offline_access`) to an attacker's multi-tenant app. Two durable things now existed:

- an **OAuth2 permission grant** on the app's service principal in your tenant;
- **refresh tokens** held by the attacker's app, a confidential client.

Learn's refresh-token revocation table shows that a **confidential client token "stays alive"** when a user changes their password, uses SSPR, or an admin resets it in the Azure portal or the Entra admin center. Only the Microsoft 365 admin center reset revokes it. Refresh tokens for confidential clients last 90 days and replace themselves on every use, so three weeks is nothing.

Defender for Office 365's guidance says it plainly: normal remediation such as resetting passwords or requiring MFA "aren't effective" against illicit consent. The app needs no password, and no MFA prompt is ever shown to the attacker.

Why 200 users could do it: by default, users can consent to permissions that don't need admin consent, and Learn uses mailbox access as its example of what they can consent to.

**How to prove it:**

- Purview audit **Consent to application** events for the app.
- Non-interactive sign-ins for its app ID, continuing after the resets.
- `MailItemsAccessed` records. These exist only if mailbox auditing was on before the attack.

**2. Production architectural fix**

1. **Cut access tenant-wide first.** Disable sign-in on the service principal (`accountEnabled` false). That stops new tokens for every user at once.
2. **Remove the grants and revoke tokens:**

```powershell
# shape only - check the current Microsoft Graph PowerShell docs
$sp = Get-MgServicePrincipal -Filter "appId eq '<malicious-app-id>'"
Update-MgServicePrincipal -ServicePrincipalId $sp.Id -AccountEnabled:$false
$grants = Get-MgOauth2PermissionGrant -All -Filter "clientId eq '$($sp.Id)'"
$users = $grants.PrincipalId | Sort-Object -Unique
$grants | ForEach-Object { Remove-MgOauth2PermissionGrant -OAuth2PermissionGrantId $_.Id }
$users | ForEach-Object { Revoke-MgUserSignInSession -UserId $_ }
```

   Revoke sessions (or the admin "Revoke sessions" action) revokes every refresh token, including confidential-client ones. Keep the disabled service principal as evidence. Deleting it lets a fresh consent recreate it.
3. **Scope the breach.** Use `MailItemsAccessed` per user and the app's IPs from sign-in logs. Treat it as a reportable personal-data incident, and check for forwarding rules too.
4. **Redesign user consent:**
   - Switch to **"Allow user consent for apps from verified publishers, for selected permissions"** (`microsoft-user-default-low`).
   - Classify only identity-level scopes, such as `openid`, `profile`, `email` and `User.Read`, as low impact. Mail, files and anything tenant-wide need an admin.
   - Changing the setting affects only future consent; existing grants remain, so the clean-up above is still needed.
5. **Turn on the admin consent workflow.** Users request the app instead of hitting a dead end. Choose named reviewers, set an expiry in days, and turn on email notifications. Being a reviewer grants no privilege: approval needs a role that can grant consent, and Graph application permissions need a Global Administrator. Write a review checklist: verified publisher, least scopes, business owner, data classification.
6. **App governance in Defender for Cloud Apps:**
   - policies that alert on, or automatically disable, new apps requesting mail or file scopes, rarely used or overprivileged apps, and unusual email access;
   - alerts flow into Defender XDR;
   - a weekly grant review, as the Defender guidance recommends for large tenants.
7. **Guardrail.** A Sentinel rule on **Consent to application** for any scope outside the low-impact list, routed to the security operations centre within minutes.

**3. Key trade-offs**

- **Verified-publisher-only consent** blocks some useful niche tools. The admin consent workflow absorbs them, at the cost of reviewer time.
- **Disabling user consent entirely** is simpler and safest, but turns every integration into a ticket. Choose it where the app estate is small.
- **Disabling the service principal versus deleting it:** disabling preserves evidence and blocks re-consent. Deleting it removes clutter but allows a fresh consent.
- **App governance** needs Defender for Cloud Apps licensing and tuning, or its alerts become noise.

#### Follow-up question and quick answer

> **Follow-up:** You revoked every refresh token. Is the attacker locked out instantly?
>
> **Quick answer:** New tokens stop at once, but an access token already issued stays valid until it expires, unless the client and resource both take part in continuous access evaluation. Exchange Online does; the attacker's app almost certainly doesn't. Disabling the service principal first and revoking sessions immediately keeps that tail short.

> 🔗 **Go deeper:** [Consent: user consent, admin consent and the consent phish](#sec-entra-authz/h-consent-user-consent-admin-consent-and-the-consent-phish) · [Lock down consent and add a Conditional Access policy](#sec-entra-authz/h-8-lock-down-consent-and-add-a-conditional-access-policy-az-cli-and-graph) · [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens)

### Q881. Graph permission change across 300 tenants

> **Scenario.** A multi-tenant analytics SaaS adds one Microsoft Graph application permission to its client-credentials daemon. The new feature fails with insufficient privileges in 300 customer tenants, and support learns that every customer admin must consent again. How should you design and ship permission changes for a multi-tenant app?

#### Architectural answer

**1. Root cause / core challenge**

The app registration lives in your tenant. Each customer tenant holds a **service principal** plus the grants its admin approved. Learn is explicit: updating the requested permissions "doesn't automatically grant or revoke" access; customers must consent to the new ones.

Application (app-only) permissions make it worse:

- They **always need a tenant administrator's consent**. No user prompt will ever appear, because the daemon has no user.
- A daemon gets its app-only token through the client credentials grant with `/.default`. That scope only returns what each tenant has already granted.

So your code shipped on Monday, but in 300 tenants the token still carries the old set of roles. Graph answers 403 with an "insufficient privileges" error. Nothing failed at sign-in, so nobody noticed until the feature ran.

**How to prove it:**

- Decode one customer's app-only token in a test harness and compare the `roles` claim with the permission you added. The claim lists the app permissions granted in that tenant.
- In that customer's tenant, the enterprise app's **Permissions** tab shows the old grant set.
- Group the 403s by `tid`. The failing tenants are exactly those without the new consent.

**2. Production architectural fix**

1. **Stop the noise today.** Put the feature behind a per-tenant flag that is off by default. Disable it in every tenant whose token lacks the new role, and show the customer a clear "admin action needed" state instead of a failure.
2. **Detect capability per tenant.** After each token refresh, read the `roles` claim and record the tenant's capabilities. Microsoft treats access tokens as opaque to clients, so the claim is only a hint. The authoritative signal is a 403 from Graph, which also flips the flag off.
3. **Give admins a one-click path.** Email the customer's admins and show an in-app banner with the admin consent URL:
   `https://login.microsoftonline.com/{tenant-id}/v2.0/adminconsent?client_id=...&scope=https://graph.microsoft.com/.default&redirect_uri=...&state=...`
   Learn says you must use `/.default` to request app permissions. The response carries `admin_consent=True` and the `tenant`, but Learn warns never to trust that `tenant` value for authorisation. Instead, verify by fetching a fresh token for that tenant and checking it.
4. **Refresh straight after consent.** MSAL caches app tokens until expiry (Entra's default access-token lifetime is a random 60–90 minutes). On the consent callback, call `AcquireTokenForClient(...).WithForceRefresh(true)` once for that tenant, then enable the flag.
5. **Design for least privilege and fewer re-consents.**
   - Request the narrowest permission, for example `Sites.Selected` rather than `Sites.Read.All` where the feature allows it.
   - Put optional, high-privilege features in a **separate app registration**, such as a "connector" app that only the customers who want it consent to. The core app's consent then never changes for a feature some tenants will never use.
   - Publish a permissions changelog, and give admins notice before a version needs more.
6. **Guardrail.** A CI check diffs `requiredResourceAccess` against the previous release and fails the build unless the change carries a feature flag, admin-facing copy and a consent-tracking dashboard (tenants consented versus pending).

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

- **Per-tenant flags** add state and support load, but they turn an outage into a visible, self-service step.
- **A separate connector app** means two consents for some customers and two credentials to rotate. It buys a stable core app and a smaller blast radius.
- **Narrow permissions** (`Sites.Selected`) need the customer to grant per-site access too, which adds friction for big tenants. Offer both tiers when customers ask.
- **Reading `roles` client-side** is cheap but unofficial. Always keep the 403 path as the truth.

#### Follow-up question and quick answer

> **Follow-up:** You later remove a broad permission from the registration. Are customers safe now?
>
> **Quick answer:** No. Learn says removing a permission doesn't revoke what was already granted, so each tenant's service principal keeps it until their admin revokes it. Tell customers through release notes and admin emails, and stop calling the API so the grant is at least unused.

> 🔗 **Go deeper:** [Consent: user consent, admin consent and the consent phish](#sec-entra-authz/h-consent-user-consent-admin-consent-and-the-consent-phish) · [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters) · [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user)

### Q882. Rolling out token protection after cookie replay

> **Scenario.** After an adversary-in-the-middle phishing kit replays stolen session cookies at a consultancy, security turns on token protection in Conditional Access for every app. The next morning, users on unsupported clients and platforms are blocked. How do you roll token protection out safely, and what else closes the replay gap?

#### Architectural answer

**1. Root cause / core challenge**

Token protection is narrower than its name suggests. It makes Entra accept only **device-bound sign-in session tokens** (the Primary Refresh Token and the tokens derived from it). The Windows deployment guide lists its scope:

- **Native apps only.** Outlook, Teams, OneDrive, the Office apps and a few others. Browser support is preview, and only for selected web apps that reach Azure Resource Manager.
- **Resources:** Exchange Online, SharePoint Online and Teams, plus Azure Virtual Desktop and Windows 365 on Windows.
- **Platforms:** Windows 10 or newer, registered, joined or hybrid joined, and Windows Server 2019 or newer when hybrid joined. Learn contradicts itself on Apple: its platform table shows native apps on macOS and iOS as GA, but its device section labels Apple "Preview" (MDM-managed only, with the Enterprise SSO plug-in). Treat Apple's status as unsettled and check before you rely on it. Android isn't listed at all.
- **Unsupported:** Teams Rooms on Windows, Surface Hub, Entra-joined Cloud PCs and AVD session hosts, Autopilot self-deploying devices, PowerShell modules that reach SharePoint, and Office perpetual versions before 2024.

"Every app" with no platform or client-app condition blocked all of these. It also caught browsers, and Learn warns that leaving Browser in scope can block MSAL.js apps such as Teams web.

Worse, the kit replayed **browser** cookies, which token protection doesn't cover for Exchange or SharePoint. The blanket policy caused an outage without closing the hole that was used.

**How to prove it:** in the sign-in logs, check **Token Protection - Sign In Session** for Bound or Unbound and the `signInSessionStatusCode`:

- 1002: no device state;
- 1003: unsupported registration;
- 1006: unsupported OS;
- 1008: the client doesn't use the broker (WAM).

**2. Production architectural fix**

1. **Restore service now.** Set the policy to **Report-only**. The break-glass accounts must already be excluded.
2. **Rebuild the policy as Learn prescribes:**
   - **Resources:** only Office 365 Exchange Online, Office 365 SharePoint Online and Microsoft Teams Services. Never the Office 365 app group, which Learn warns causes failures.
   - **Device platforms:** Windows. Use a separate policy for Apple if you accept its status.
   - **Client apps:** "Mobile apps and desktop clients" only.
   - **Device filter** excluding unsupported types, for example `systemLabels -eq "CloudPC" and trustType -eq "AzureAD"`.
3. **Pilot, then widen.** Run the policy in report-only for long enough to cover normal use, across both interactive and non-interactive logs. Enforce for the targeted consultants first, then expand by group. Learn's sample KQL gives the block rate per app and per user.
4. **Close the gaps token protection leaves.** Learn says to pair it with "block unknown platforms" and "require a compliant device on known platforms":
   - **Phishing-resistant MFA** (passkeys, Windows Hello for Business, certificate-based authentication) through an authentication strength for all users. This stops AiTM at the source, because the credential is bound to the real site's origin and the proxy cannot replay it.
   - **A compliant device for all resources.** A replayed cookie from the attacker's laptop lacks the device state.
   - **Risk policies.** Act on high user risk ("Attacker in the Middle", "Anomalous token") and require interactive reauthentication for medium sign-in risk.
   - **Network enforcement** for apps outside token protection: Global Secure Access compliant network, or IP-based policies with CAE. CAE's strict location enforcement is still Public Preview.
5. **Clean up the incident.** For every affected user:
   - Revoke sessions with `revokeSignInSessions`. CAE-aware Exchange, SharePoint and Teams honour it in near real time.
   - Remove any MFA methods and inbox rules the attacker added.
   - Hunt with the Defender XDR alert "Stolen session cookie was used".

```kusto
AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(7d) and TokenProtectionStatusDetails != ""
| extend d = parse_json(TokenProtectionStatusDetails)
| summarize count() by Code = tostring(d.signInSessionStatusCode), AppDisplayName
```

**3. Key trade-offs**

| Control | Stops | Cost |
|---|---|---|
| Token protection | Replay of native-app session tokens | Narrow coverage; device registration; client versions |
| Phishing-resistant MFA | AiTM capture itself | Key or passkey rollout; recovery process |
| Compliant device | Replay from unmanaged devices | Intune estate; BYOD friction |
| Compliant network | Replay outside your egress | Global Secure Access agent and licensing |

Phishing-resistant MFA is the primary fix. Token protection is defence in depth for whatever still gets stolen.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't shorter sign-in frequency have stopped the replay?
>
> **Quick answer:** It only shortens the window, and AiTM kits relay the reauthentication prompt too. Use sign-in frequency "every time" for sensitive actions through authentication context; phishing-resistant MFA is the cure.

> 🔗 **Go deeper:** [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods) · [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Q867. Shared tablets, short tokens and lost rosters](#sa-m18/h-q867-shared-tablets-short-tokens-and-lost-rosters)

### Q883. Finding Conditional Access gaps across 180 policies

> **Scenario.** A red team at an airline signs in as a service account excluded from MFA "for an old integration", from an IP outside every named location, and reaches the Azure portal. The tenant has 180 ad hoc Conditional Access policies. How do you find the gaps and rebuild coverage without locking anyone out?

#### Architectural answer

**1. Root cause / core challenge**

Conditional Access is **allow by default**. Learn says plainly that access tokens are issued when no policy's conditions trigger a control. With 180 ad hoc policies, the coverage is the union of their scopes minus every exclusion. One exclusion group, "MFA exempt - legacy integration", was enough. No policy blocked unknown locations for that account, so the sign-in matched nothing and passed.

The Azure portal detail needs checking. Azure's **mandatory MFA** (phase 1, covering the Azure portal, Entra admin center and Intune admin center) ignores CA exclusions. Postponement ran out on 2025-09-30, so by December 2026 that sign-in should have needed MFA. If the red team got in anyway, find out what satisfied MFA. Usually it is a TOTP seed or phone number stored next to the service account's password. That makes it a "second factor" anyone with the vault entry can use.

The service account is a user identity doing a workload's job; Learn recommends moving such accounts to workload identities.

**How to find the gaps:**

- **Sign-in logs**, filtered on Conditional Access result "Not applied". Group by user, app and IP. This shows every sign-in that no policy touched.
- **The Conditional Access gap analyzer workbook.** Its sections cover legacy-auth sign-ins, apps and locations not covered by CA, and high-risk sign-ins that bypassed CA.
- **The What If tool**, for the red team's exact sign-in: user, Azure portal, the IP, the device platform.
- **Export all 180 policies** with the Graph `conditionalAccessPolicy` API and list every exclusion with its owner.

**2. Production architectural fix**

1. **Contain the hole.**
   - Rotate the service account's credentials and remove any stored MFA methods.
   - Add a targeted policy: this account is blocked everywhere except the integration's egress IPs.
   - Restrict which roles and subscriptions the account holds.
2. **Convert the service account to a workload identity.**
   - Use a managed identity where the integration runs in Azure.
   - Otherwise use a single-tenant service principal with a certificate or federated credential.
   - Then apply **Conditional Access for workload identities**: block outside known IP ranges and block on service principal risk. This needs **Workload ID Premium** licences. It covers single-tenant service principals only (not managed identities or multi-tenant apps), and block is the only grant control.
3. **Rebuild as a persona framework**, built as code in Git and deployed through the Graph API:

| Persona | Baseline |
|---|---|
| All users | MFA, block legacy auth, block device code except where scoped |
| Admins | Phishing-resistant strength; PIM; compliant or PAW device |
| Staff | Compliant device or app protection; risk policies |
| Guests | MFA (trusted via cross-tenant settings where agreed) |
| Workload identities | Location and risk blocks |
| Remaining user service accounts | Named-location only; time-boxed exceptions |
| Break-glass | Excluded from every blocking policy; alerted |

   Target **All resources** wherever possible. Learn recommends at least one policy on every app. Name policies by number, persona, resources and control, for example "CA010-Admins-AllResources-PhishResistant".
4. **Roll out without lockout.**
   - Create each new policy in **report-only** (templates start that way) and run it for at least a week alongside the old set.
   - Compare "Report-only: Failure" counts per persona in the insights workbook.
   - Switch personas on one at a time, then retire the old policies they replace.
   - Keep the Microsoft-managed policies, such as MFA for admins and block device code flow, unless your own are stricter.
5. **Guardrails.**
   - Turn on **protected actions** for changes to CA policies.
   - Every exclusion gets an owner and an expiry, reviewed monthly.
   - Alert whenever a sign-in by a privileged role shows "Not applied".

**3. Key trade-offs**

- **Consolidation** (say 180 policies down to about 30, illustrative) makes policies readable. The tenant limit is 240, but the real cost is the effort to reason about them.
- **Workload ID Premium** licences cost money. They are cheaper than a user account that can't satisfy MFA.
- **Report-only in parallel** delays enforcement by weeks. Contain the known hole with a narrow block policy first.
- **"All resources" plus block** can lock out admins: test exclusions with What If.

#### Follow-up question and quick answer

> **Follow-up:** The integration vendor insists on a username and password. What now?
>
> **Quick answer:** Keep it as a user-type service account under its own persona: it may only sign in from the vendor's egress IPs, to the one app it needs, with no admin roles. Use a long random password stored in Key Vault, add an access review, and set a written deadline to move to a service principal.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [Template 4: Conditional Access baseline (staff)](#sec-entra-authz/h-template-4-conditional-access-baseline-staff) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)

### Q884. Just-in-time admin roles for night-time incidents

> **Scenario.** A public-sector body has 40 standing Global Administrators, and the operations team resists Privileged Identity Management because night-time incidents need instant access. How do you design just-in-time roles, approvals and break-glass so that a 03:00 incident is no slower, and what residual risk do you accept?

#### Architectural answer

**1. Root cause / core challenge**

Forty standing Global Administrators means 40 phishable keys to everything, all the time. Microsoft recommends **fewer than five**, and its PIM alert "There are too many Global Administrators" exists for exactly this.

The operations team's fear is real, but it is about **approval latency**, not PIM. Activation in PIM is self-service:

- the engineer opens PIM;
- satisfies MFA or an authentication context;
- types a justification;
- the role is live.

What makes 03:00 slow is a mandatory approver who is asleep. The second cause is **role sprawl**. Most incident work needs Exchange Administrator, Intune Administrator or an Azure role, not Global Administrator. Once you separate "what the incident needs" from "what the role grants", most activations need no approval at all.

**How to prove it:**

- From the audit logs, list the actions those 40 accounts actually performed over 90 days and map them to least-privileged roles.
- PIM's "Administrators aren't using their privileged roles" alert finds the dormant ones.

**2. Production architectural fix**

1. **Right-size the roles.** Map each on-call task to the least-privileged built-in or custom role, scoped with administrative units where possible. Target fewer than five Global Administrator eligibles plus two break-glass accounts.
2. **Make the on-call path fast.**
   - Create an "Ops on-call" role-assignable group, assigned the needed roles. Put the engineers in it as **eligible members** with PIM for Groups, so one activation lights up every role.
   - Learn's caveat: for Exchange, SharePoint and Purview roles, activating through a group can take significant time to take effect. Use direct PIM role eligibility for those.
   - Activation needs a Conditional Access **authentication context** with a phishing-resistant strength and a compliant device, plus a justification and an incident ticket number.
   - Activation lasts 4 hours (illustrative). The allowed range is 1 to 24.
3. **Put approval only where it is justified.**
   - Global Administrator and Privileged Role Administrator activation needs approval from at least two named approvers. Learn recommends two or more. Use an approver rota that is itself on call.
   - Learn also recommends approval for PIM for Groups memberships that elevate into Entra roles. Otherwise a lower admin who can reset a member's credentials could activate on their behalf. Mitigate instead by making the group role-assignable, which blocks those credential resets, so the on-call group can stay self-activated.
   - Never require approval with no approvers configured while every Global Administrator is eligible. Learn calls this a tenant lockout.
4. **Break-glass for when PIM itself is the problem.**
   - Two cloud-only `*.onmicrosoft.com` accounts.
   - **Permanently active** Global Administrator, not eligible.
   - Passkey (FIDO2) keys kept in separate safes.
   - Excluded from blocking CA policies.
   - A Log Analytics alert on any sign-in.
   - Tested at least every 90 days.
5. **Detect and review.**
   - Turn on PIM alerts, especially "roles assigned outside PIM", which is high severity.
   - Send activation notifications to the SOC.
   - Run quarterly access reviews of eligibility.
   - Correlate every activation with an incident ticket the next morning.
6. **Drill it.** Time a 03:00 game day from page to role live, and publish the number to the operations team.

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

- **Self-activation without approval** keeps 03:00 fast. A compromised engineer who can pass the phishing-resistant MFA can still activate. You accept that, backed by device compliance, SOC alerts and ticket checks.
- **Approval on Global Administrator** adds minutes. It is rarely needed at night once the roles are right-sized.
- **Activated roles work from any session** until they expire. Learn notes the authentication context gates activation only, so add a second CA policy targeting the directory roles.
- **Break-glass accounts are standing Global Administrators.** You accept two, made safe by storage, alerting and drills.
- **Licensing:** PIM needs Entra ID P2 or ID Governance.

#### Follow-up question and quick answer

> **Follow-up:** The approver rota is also asleep during a major incident. Now what?
>
> **Quick answer:** That is why only Global Administrator needs approval, and incidents rarely need it. If they do, the incident commander can approve, because approvers need no role themselves. The last resort is the alerted break-glass account, with a post-incident review.

> 🔗 **Go deeper:** [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim) · [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

## Federation and external identities: SAML 2.0, External ID, B2B and SCIM (Q885–Q894)

### Q885. Expired SAML signing certificate across 30 apps

> **Scenario.** On a Monday morning, a manufacturer's staff cannot sign in to 30 SaaS apps federated through Entra ID with SAML: the signing certificate expired, and each vendor imports certificates by hand. How do you restore access today, and how do you run certificate rollover for SAML apps that cannot read federation metadata?

#### Architectural answer

**1. Root cause / core challenge**

Each SAML enterprise app has its own signing certificate. When you set up SAML, Entra generates a self-signed certificate **valid for three years**. Entra emails a warning **60, 30 and 7 days** before expiry. By default those emails go only to the admin who added the app (up to five addresses are allowed), and three years later that person has often moved on.

Entra does not roll these certificates over for you. Learn's model is:

1. You create a new certificate.
2. The service provider (SP) learns about it, ideally from the per-app federation metadata URL.
3. You make the new certificate active.

The 30 SPs import certificates by hand, so no one learned about the new one, and the certificates expired together because the apps were onboarded together.

Two documented behaviours shape the recovery:

- **An expired certificate plus a new, still-inactive one:** Entra starts signing with the new certificate as soon as it exists.
- **SPs that don't check expiry** keep working with an expired certificate whose thumbprint still matches. So some of the 30 may not be broken yet, and creating a new certificate will break them.

**How to prove it:**

- List the apps and their certificate end dates. Rotation shows up as the active thumbprint versus the one each SP trusts.
- The SP's SAML error usually says "signature validation failed" or "certificate expired".
- The Entra sign-in log shows the sign-in succeeding on Entra's side.

**2. Production architectural fix**

1. **Triage in the first hour.** Test sign-in to each of the 30 apps. Split them into broken and still working (no expiry check), and rank the broken ones by business impact.
2. **Restore the broken apps, in priority order.**
   - **Generate** a new certificate on each app's SAML Signing Certificate page. Pick an end date you will remember, for example aligned to a quarterly rotation calendar.
   - **Make it active.**
   - **Hand it over.** Download it in the format the vendor's guide asks for, usually Base64 `.cer`.
   - **Upload it.** Many SaaS admin consoles let the customer admin upload it. Most of those consoles sit behind the same broken SSO, so use the vendor's local admin login or SSO-bypass URL (keep it in your break-glass inventory). Otherwise open a P1 ticket with the vendor.
3. **Leave the still-working apps alone.** Don't create a certificate for them today. Schedule each one with its vendor, and push the vendor to turn on expiry validation.
4. **Run rollover for manual-import SPs.** Learn's renewal procedure:
   - Create the new certificate **weeks before** expiry, with an overlapping date.
   - If the SP accepts **two signing certificates**, send it the new one as secondary at any time, then activate it in Entra, then remove the old one from both sides.
   - If the SP accepts **only one**, agree a short window and swap both sides together. Test sign-in immediately.
   - Ask every vendor to read `https://login.microsoftonline.com/{tenant-id}/federationmetadata/2007-06/federationmetadata.xml?appid={app-id}`. Learn's ISV guidance asks SPs to poll metadata at least every 24 hours and to support primary and secondary certificates.
5. **Monitor so the 60-day email isn't your only control.**
   - Set notification addresses to a monitored distribution list on every app.
   - Turn on the Entra recommendation "Renew expiring service principal credentials", which flags credentials expiring within 30 days.
   - Run a daily inventory job that raises a ticket at 90 days.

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

- **Short certificate lifetimes** (one year, illustrative) mean more rotations with vendors who import by hand. They also make rotation routine rather than a once-in-three-years surprise.
- **One CA-issued certificate shared across apps** (upload your own PFX) means one date to track. It also means one compromised key affects all 30, and you now own the private key's protection.
- **Two-certificate SPs** allow zero-downtime rollover. Single-certificate SPs need a window every time, so weight this in vendor selection.
- **Moving vendors to OIDC**, where Entra's keys roll automatically via metadata, removes the problem where the SaaS supports it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set every new certificate's expiry to the maximum three years?
>
> **Quick answer:** It rotates less often but keeps the failure mode: rotation skills decay and dates bunch. A rehearsed annual rotation with metadata-reading vendors is safer than rare, forgotten ones.

> 🔗 **Go deeper:** [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [App registrations vs enterprise apps](#sec-entra-authz/h-app-registrations-vs-enterprise-apps) · [Q191. Expired gateway token stalls 400 store gateways](#sa-m04/h-q191-expired-gateway-token-stalls-400-store-gateways)

### Q886. SAML signature wrapping and the unsigned assertion

> **Scenario.** A pen tester at an education platform's SAML service provider moves the signed assertion deeper into the response, adds an unsigned assertion naming an administrator, and is signed in as that administrator. What did the service provider's signature validation get wrong, and how do you harden SAML processing?

#### Architectural answer

**1. Root cause / core challenge**

This is **XML signature wrapping (XSW)**. An XML signature does not cover "the document". It covers the element its `Reference` URI points at, found by its `ID`, wherever that element sits.

The service provider (SP) made two separate decisions with two separate lookups:

- **Verification** found the signature, followed the reference to the genuine assertion (now nested deeper) and reported "valid".
- **Consumption** then picked "the first `Assertion`" with a tag-name search, which is the attacker's unsigned one, and read its `NameID`.

Both steps worked as coded. The bug is the gap between them: the SP never proved that **the element it read identity from is the element the signature covers**. OWASP's rule is blunt: reject assertions outside the validated signed content.

**How to prove it:**

- Replay the tester's response in a test tenant and log, side by side, the `ID` the signature reference resolved to and the `ID` of the assertion the SP consumed. They differ.
- Count `Assertion` elements per accepted response in the SP's logs. Anything above one should never have been accepted.
- Look for admin sessions with no matching sign-in at the identity provider (IdP). If Entra ID is the IdP, its sign-in logs show no sign-in for that administrator at that time.

```mermaid
flowchart LR
  R["SAML Response"] --> A1["Unsigned assertion<br/>names an admin"]
  R --> W["Wrapper element"]
  W --> A2["Signed assertion<br/>real student"]
  V["Signature check"] -->|"reference ID"| A2
  C["Identity read"] -->|"first match by tag"| A1
```

**2. Production architectural fix**

1. **Contain.** Revoke all SP sessions and force a fresh sign-in. Audit admin actions since the SP last changed its SAML code. Disable IdP-initiated SSO for now; it is the easiest path for unsolicited responses.
2. **Use a maintained SAML library** instead of hand-rolled `SignedXml` and XPath code. Configure it to **require signed assertions**, take the IdP signing key from metadata (ignore `KeyInfo` in the message), and allow SHA-256 only. Entra signs the assertion by default, and can sign the response and the assertion if the SP wants both. Signing both does not fix XSW on its own; consuming the verified element does.
3. **Enforce the invariants, whatever the library does:**
   - Exactly one `Assertion`; reject `EncryptedAssertion` unless you expect it.
   - Validate against a local, hardened schema before reading anything. Disable DTDs and external entities.
   - The verified reference must resolve to the very element you consume. Better still, consume the element object the verifier returns, not a second lookup.
   - Check `Destination` and `Recipient` against your exact ACS URL, `Audience` against your entity ID, and `NotBefore` and `NotOnOrAfter`. Entra's assertion conditions run 70 minutes from `NotBefore`.
   - For SP-initiated sign-in, `InResponseTo` must match a request ID you issued and have not yet used.
   - Keep a **replay cache** of assertion IDs until their `NotOnOrAfter`. Redis with a TTL works.
4. **Guardrails.**
   - Put negative tests in CI from a published XSW test corpus: wrapped, duplicated, unsigned and re-ordered assertions must all fail.
   - Add an alert on any response with more than one assertion.
   - Pen-test after every SAML library upgrade.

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

- **Maintained library vs own code:** a library carries fixes for whole classes of parser bugs; your own code carries only the bugs you happened to test for. You still own its configuration, so pin "require signed assertions" in tests.
- **Strict single-assertion rule:** this can break an odd IdP that sends several assertions. That is rare, so make it an explicit exception per IdP.
- **Replay cache:** this adds a dependency to sign-in. If it is unavailable, fail closed for admin roles and fail open with an alert for students. That decision belongs to the business.
- **Disabling IdP-initiated SSO:** this costs some portal deep links, but removes unsolicited responses entirely.

#### Follow-up question and quick answer

> **Follow-up:** Would moving this SP to OpenID Connect have prevented the attack?
>
> **Quick answer:** It removes this class, because an ID token is one JSON object signed as a whole, so there is no "other element" to read. You then own the JWT checks instead: issuer, audience, `alg` allow-list, nonce and expiry. For an SP you build yourself, OIDC is the lower-risk default.

> 🔗 **Go deeper:** [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) · [When the token chooses the lock](#sec-tokens/h-when-the-token-chooses-the-lock-alg-none-and-key-confusion)

### Q887. NameID drift after an AD FS to Entra move

> **Scenario.** A hotel group moves 60 SAML apps from AD FS to Entra ID. On day one, users of a booking-analytics tool land in empty new accounts, because the NameID they now receive no longer matches the value the app stored. What changed, and how do you plan claims and identifiers for a federation migration?

#### Architectural answer

**1. Root cause / core challenge**

The app keys each account on the `NameID` it first saw, and it creates a new account for any value it hasn't seen. Under AD FS, a custom claim rule set that value. Typical rules emit `sAMAccountName`, an email address, or a persistent ID derived from the AD `objectGUID`.

Entra did not reproduce that value, for one of two reasons:

- **Default source.** Entra's default `nameID` is the user's UPN. The AD FS migration wizard keeps a `nameidentifier` rule only when it can translate it; "otherwise, `user.userprincipalname` is used as default". A rule with a regex, an attribute store or several conditions falls back to UPN without any error.
- **Requested format.** If the app's `AuthnRequest` carries `NameIDPolicy` with `persistent` or `unspecified`, the SAML protocol page says Entra issues a **pairwise identifier**. That value is per app and opaque, so it will never equal an AD FS value. The claims page also says Entra honours a requested format. Test the combination, because the two pages read differently.

Case changes (`JSmith` against `jsmith`) and UPN suffix changes cause the same symptom.

**How to prove it:**

- Capture one user's response from each IdP with a SAML tracer, in a test instance of the app. Compare `NameID` and `Format`.
- Read the app's user table: for the same person you will see the old key and a new day-one row.
- Check the AD FS application migration report for that relying party. Its claim-rule tests list the rule as needing review.

**2. Production architectural fix**

1. **Stop the damage.**
   - Point the booking-analytics app back at AD FS (keep the relying party until sign-off).
   - Turn off the app's just-in-time account creation.
   - Export the day-one accounts: users may have saved reports in them, so merge rather than delete.
2. **Write an identifier contract per app** before you touch Entra: AD FS rule, source attribute, format, case and example value. Do this for all 60 apps, not just the one that broke.
3. **Make Entra emit the same value.** In **Attributes & Claims**, set the **Name identifier value** source and pick an explicit format:
   - `sAMAccountName`: use `user.onpremisessamaccountname`, with `ToLowercase()` if AD FS lower-cased it.
   - Email: use `user.mail`, but only if it was the AD FS source; email is mutable.
   - `objectGUID`-based persistent ID: sync the same value into an extension attribute (1–15) or a directory extension with Entra Connect, then emit it. Prove the encoding (base64 or GUID string) on ten test users.
   - If the app insists on `persistent` in `NameIDPolicy`, test whether you get your source value or a pairwise ID. If it's pairwise, change the app's request settings.
4. **Pilot, then cut over.** Use a test instance of the app against production Entra with 20 golden users. Compare an automated claims diff against AD FS output, then cut over one app at a time.
5. **Durable identity.** Over time, move each app's key to an immutable value. Entra's `objectidentifier` is "immutable, globally unique, and reuse safe". Keep a mapping table in the app, so a future IdP move is a configuration change.
6. **Guardrail.** Alert when new-account creation for an app exceeds its normal daily rate, say five times (illustrative), within an hour of a cut-over.

| AD FS rule emitted | Entra source | Trap |
|---|---|---|
| sAMAccountName | user.onpremisessamaccountname | Case; cloud-only users have none |
| mail | user.mail | Changes on rename |
| objectGUID, persistent | Synced extension attribute | Encoding; NameIDPolicy |
| UPN | user.userprincipalname (default) | Domain suffix changes |

**3. Key trade-offs**

- **Replicate the old value:** the fastest cut-over with no user impact, but it keeps mutable keys such as email.
- **Re-key to `objectidentifier`:** the most durable, but it needs an app change and a one-off account mapping.
- **Synced extension attributes:** they bridge the `objectGUID` case, but tie the app to Entra Connect until you re-key.
- **Merging duplicate accounts:** this is manual and error-prone. That is why disabling JIT creation during a pilot is worth the friction.

#### Follow-up question and quick answer

> **Follow-up:** Cloud-only contractors start using the app next month. What breaks?
>
> **Quick answer:** They have no `onpremisessamaccountname` or synced extension value. Entra falls back to UPN when the source is null, and sends a pairwise ID if a transformation gives an illegal value, so they get accounts keyed differently. Use a claim condition per user type or group to pick a source they do have, or re-key on `objectidentifier`.

> 🔗 **Go deeper:** [App registrations vs enterprise apps](#sec-entra-authz/h-app-registrations-vs-enterprise-apps) · [Q888. Sorting 140 AD FS relying parties](#sa-m18/h-q888-sorting-140-ad-fs-relying-parties)

### Q888. Sorting 140 AD FS relying parties

> **Scenario.** A regional government must leave AD FS with 140 relying parties: SAML, WS-Federation and years of custom claim rules. Which apps do you move as they are to Entra ID SAML, which do you rebuild on OpenID Connect, and which go behind Application Proxy or stay put, and why?

#### Architectural answer

**1. Root cause / core challenge**

The hard part is not the protocol; Entra supports SAML 2.0 and WS-Federation. The hard part is that **AD FS claim rules are code**. Fifteen years of regexes, `ADD` rules, aggregate functions, and claims from SQL or LDAP attribute stores encode authorisation that nobody documented. Entra's claims engine is a smaller language.

Entra's claim-rule tests name the gaps:

- **Regex conditions:** map to transformations (`RegexReplace()`, `Contains()`, `IfEmpty()` and similar).
- **External attribute stores:** Entra "doesn't source claims from stores different than Active Directory or Microsoft Entra ID" (`EXTERNAL_ATTRIBUTE_STORE`).
- **Restricted claims:** these can't be re-sourced.

**Measure before you sort.** The **AD FS application migration** dashboard needs Entra Connect and Connect Health AD FS agents, plus Entra ID P1 or P2. It lists relying parties with sign-ins in the last 30 days and marks each one:

- **Ready to migrate**
- **Needs review**
- **Additional steps required**

Microsoft relying parties are excluded. Any relying party missing from the list had no sign-ins in 30 days. Confirm it with its owner (quarterly and annual apps exist), then retire it.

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

1. **Inventory and classify all 140.** For each, record the protocol, owner, users, claim rules, report status and access-control policy. Publish a migration-state dashboard: assessed, configured, tested, signed off.
2. **Move as is (expect most SaaS and packaged SAML apps):**
   - Use the wizard for SAML apps that are **Ready** or **Needs review**. It configures the identifier, reply URL, compatible claims and group assignments.
   - It does **not** migrate WS-Fed, OIDC or OAuth apps, Conditional Access, or the signing certificate. Each SP must import Entra's new certificate.
   - Configure WS-Fed apps by hand as non-gallery enterprise apps or app registrations.
   - Rebuild each app's AD FS access-control policy as Conditional Access.
3. **Rebuild on OpenID Connect** for in-house apps whose claim rules hold business logic. Move that logic into the app or API as app roles plus policy checks. Don't recreate it in claims, which caps you at two transformations per claim.
4. **Custom claims provider** for apps you can't change that need attribute-store claims. It is a custom authentication extension on the token-issuance-start event, calling your REST API; Learn lists AD FS migration as its use case. Check that it supports SAML tokens for your app type before you commit. The alternative is syncing that data into directory extensions.
5. **Application Proxy** for on-premises apps that use IWA (connectors do Kerberos constrained delegation), header-based sign-in (PingAccess) or forms. It also replaces the AD FS Web Application Proxy as the publishing tier. Its private network connector is the same one Microsoft Entra Private Access uses.
6. **Stay put, with a date,** for the residue: apps needing unsupported issuers or behaviour, or apps owned by suppliers mid-contract. Shrink the farm, and give each app an owner and an exit quarter.
7. **Cut over in Microsoft's four stages:** current state, test app to test tenant, test app to production tenant, then production app. Use golden users and claims diffs (see [Q887](#sa-m18/h-q887-nameid-drift-after-an-ad-fs-to-entra-move)). Keep each relying party for rollback until sign-off.

**3. Key trade-offs**

| Path | Speed | Risk | Choose when |
|---|---|---|---|
| Move as is | Days per app | Identifier drift | Packaged SAML or WS-Fed |
| Rebuild on OIDC | Weeks | Dev effort | You own the code, rules are logic |
| Custom claims provider | Medium | New runtime dependency in sign-in | Attribute stores, app unchangeable |
| Application Proxy | Days | Connector capacity and HA | Kerberos or header apps |
| Stay on AD FS | None now | Two IdPs, patching | Hard blockers only, with a date |

#### Follow-up question and quick answer

> **Follow-up:** Forty apps rely on AD FS group-based claim rules, and some users sit in more than 150 groups. What do you watch for?
>
> **Quick answer:** SAML group-claim overage. Past the SAML limit (150 groups per Learn; check the current docs), Entra sends no groups at all, so apps that expected them deny access. Emit only groups assigned to the application, or use app roles, and test with your heaviest users.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q889. Leaving Azure AD B2C at 12 million customers

> **Scenario.** A retailer has 12 million customers on Azure AD B2C with 40 custom-policy steps. B2C stopped being sold to new customers in May 2025 and is supported until at least May 2030. When and how do you move to Microsoft Entra External ID, and how do you migrate passwords without a mass reset?

#### Architectural answer

**1. Root cause / core challenge**

The title's dates are right: per the B2C FAQ, no sales to new customers from 1 May 2025 and support "until at least May 2030". B2C P2 was also discontinued on 15 March 2026, so B2C tenants have lost ID Protection. The risk is not a 2030 cliff; it is a long migration started late.

Three hidden constraints shape the plan:

- **No custom-policy engine.** External ID has no IEF. Learn maps custom business logic and token shaping to **custom authentication extensions**, and says "one-to-one parity isn't guaranteed". Age gating is not supported. Social IdPs configured through custom policies must be reconfigured as built-in providers.
- **Scale.** An external tenant's default object limit is 300,000, raised through support. Standard mode supports advanced Graph capabilities up to 15 million objects. At around 5 million objects or more you are eligible for **High Scale Compatibility (HSC) mode**: B2C and External ID side by side in one tenant, with users and credentials staying put. HSC currently has no social IdPs, no passkeys, no age gating, limited Conditional Access and no admin portal.
- **The extension budget.** Custom authentication extensions get a 2,000 ms timeout, one retry, and **50 requests per second across all extensions in the tenant**. Just-in-time password migration runs through one of them.

**How to prove the size of the job:**

- Classify each of the 40 steps: user flow, extension, app-side or dropped.
- Count active users in the B2C sign-in logs by 30, 90 and 365 days.
- Pull peak sign-ins per second.

**2. Production architectural fix**

1. **Decide the approach.** Choose HSC if you rely on none of its gaps. Otherwise use the **standard** approach: a new external tenant, a support request to raise the object limit, then migrate users. Most retailers with social sign-in need standard.
2. **Rebuild the 40 steps.** Use user flows and branding, plus custom authentication extensions (token issuance, attribute collection, OTP send; check the current event list) and app-side logic. Run a load test, because each extension call sits on the sign-in path.
3. **Bulk-create users with Microsoft Graph** in advance:
   - Use local-account identities and a unique random strong password each.
   - Set the `toBeMigrated` extension flag to `true`.
   - Store each user's B2C object ID in an extension attribute, so apps can map old keys to new `oid` values.
   - Rehearse to measure throttled Graph throughput for 12 million creates.
   - Skip stale accounts, as Learn advises.
4. **Migrate passwords just in time.** On sign-in, if the entered password doesn't match, External ID calls your **`OnPasswordSubmit`** extension with the password encrypted as a JWE. Your Azure Function decrypts it with a Key Vault key and validates it against B2C (see the B2C-to-External-ID migration tool sample for the validation call). It then returns `MigratePassword`, `UpdatePassword`, `Retry` or `Block`. The page carried no preview label on 2026-12-12; check before relying on it.
5. **Respect the 50 per second cap.** That is at most 180,000 extension calls an hour (50 × 3,600), shared with every other extension. If a token-issuance extension also runs on every sign-in, it eats the same budget, so keep it off hot paths. Cut over by cohort: one app or brand first, then by region, avoiding Black Friday and campaign bursts.
6. **Keep B2C running** as validator and rollback target, syncing profile changes during coexistence (password-reset sync back to the legacy IdP is in preview).
7. **Close the tail.** Users who never sign in never migrate: after 6–9 months (illustrative), move them to SSPR or email one-time passcodes and decommission B2C well before 2030.

**3. Key trade-offs**

- **JIT vs forced reset:** JIT keeps conversion high but means long dual running; a reset is simple but hurts revenue.
- **Standard vs HSC:** HSC avoids moving 12 million credentials, but you lose features you may need. Standard gets full features at the cost of a large data migration.
- **`disableStrongPassword`:** this avoids resets for weak legacy passwords. The trade is accepting non-compliant passwords until the next change, so time-box it.
- **Timing:** starting in 2027 leaves room for cohorts around two peak seasons; starting in 2029 competes with every other B2C customer for partner capacity.

#### Follow-up question and quick answer

> **Follow-up:** An attacker sprays passwords at migration-flagged accounts. What protects B2C during the window?
>
> **Quick answer:** Every wrong password on an unmigrated account triggers your extension, which tries it against B2C. Rate-limit and lock out inside the function, as Learn warns for the harvesting pattern. Put the external tenant behind Front Door WAF, and return `Block` when B2C reports a locked account.

> 🔗 **Go deeper:** [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) · [Microsoft Entra External ID](#azs-security/h-microsoft-entra-external-id)

### Q890. Credential stuffing during an on-sale

> **Scenario.** During a stadium tour's on-sale, a ticketing marketplace's sign-in on Microsoft Entra External ID takes 2 million credential-stuffing attempts an hour, and real fans time out at the queue. How do you protect sign-in this week without blocking fans, and does pushing passkeys help now or only next year?

#### Architectural answer

**1. Root cause / core challenge**

2,000,000 attempts an hour is about **556 sign-in attempts a second** (2,000,000 ÷ 3,600). External ID documents default request limits of **200 requests a second per tenant** and **20 per IP address**, and a sign-in consumes about four requests at the authorise endpoint. The attackers are using the fans' throttling budget. Fans who reach the front of the queue then wait on a throttled sign-in, and their queue slot expires.

Built-in defences don't stop this:

- **Smart lockout** (by default 10 failures, then one minute, growing) counts per account. Stuffing tries each leaked username once or twice, so it rarely trips.
- **Arkose Labs and HUMAN** integrations are documented for **sign-up** only.
- **ID Protection** isn't supported in external tenants.

The defence must sit in front of Entra.

**How to prove it:**

- Sign-in logs: failure ratio, distinct usernames per IP and per user agent, and throttling errors at peak.
- Queue telemetry: time from admission to completed sign-in.

**2. Production architectural fix**

1. **Day 1: front Entra with Azure Front Door Premium and WAF.**
   - Add a custom URL domain (for example `login.` on your domain) with `ciamlogin.com` as the origin, and point apps at it.
   - The same day, open the support ticket to **block the default domain**. Until it is blocked, attackers can simply bypass the WAF.
   - External ID trusts a client-sent `x-forwarded-for` for its IP view, so overwrite that header at Front Door with the socket IP (shape only — check the rules-engine server variables).
2. **Day 1–2: custom WAF rules on the sign-in paths only.** Start each rule in Log mode for an hour, then enforce.
   - A per-socket-IP rate limit (GA) whose action is **JS challenge** or **CAPTCHA** rather than Block. Both are on Front Door Premium. CAPTCHA does not apply to AJAX, API or mobile-app calls.
   - A per-JA4 or per-ASN rule (preview, Premium only) to catch rotating proxies, for example capping hosting-provider ASNs.
   - Counts are kept **per edge location**; size thresholds from one PoP's traffic.
   - On the bot manager rule set and DRS: the WAF tutorial enables them by default, but the custom-domain page says managed rules aren't officially supported for External ID because of false positives. Keep them in Detection mode this week.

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

   Shape only; the threshold is illustrative.
3. **Decouple the queue from sign-in.**
   - Ask fans to sign in hours before the on-sale, with session lifetimes that outlast it.
   - Admit to the queue only sessions that passed the WAF challenge.
   - Hold a fan's queue position while sign-in completes. Stuffing must not consume queue capacity.
4. **Raise capacity.** Ask support for a temporary limit raise before each on-sale.
5. **Contain compromise.**
   - Require MFA (email one-time passcode) through Conditional Access for sign-ins to purchase.
   - Revoke sessions and force resets for accounts that succeeded from flagged IPs.
   - Don't lower the lockout threshold: attackers would lock real fans out.
6. **Next quarter: passkeys.** They are available in standard External ID with no preview label, but:
   - Only email-plus-password local accounts can register one, after MFA.
   - There is no built-in registration screen: you build it on the credential management API.
   - They don't work in native authentication or embedded web views.
   - External ID cannot enforce them through authentication strengths.

   Passwords therefore stay valid, and attackers keep trying them. Passkeys cut account takeover as adoption grows over a year; they do nothing for this on-sale.

**3. Key trade-offs**

| Control | Fan impact | Caveat |
|---|---|---|
| JS challenge | Invisible to browsers | Not for API or mobile-native calls |
| CAPTCHA | Friction, accessibility | Usage charges; browsers only |
| JA4 or ASN grouping | Can hit shared networks | Preview; per-PoP counts |
| MFA at purchase | Extra step | Email OTP adds requests |
| Passkeys | Best long term | Slow adoption; can't be required |

#### Follow-up question and quick answer

> **Follow-up:** The mobile app uses native authentication APIs, so it never sees a JS challenge. How do you protect it?
>
> **Quick answer:** Rate-limit those API paths per socket IP and per JA4 with Block, not a challenge, and add app attestation at your own API. Mobile native auth doesn't need a custom domain, but route it through the same Front Door anyway if your SDK version allows, so the limits apply.

> 🔗 **Go deeper:** [Q197. Rate-limit keys behind CGNAT and rotating proxies](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies) · [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q891. Cross-tenant trust for supplier MFA and devices

> **Scenario.** A car maker invites 3,000 supplier engineers as B2B guests, and its Conditional Access requires MFA and a compliant device. Guests are prompted for MFA twice, and managed supplier laptops are blocked as non-compliant. Which cross-tenant access settings fix this, and exactly what trust are you extending to each supplier?

#### Architectural answer

**1. Root cause / core challenge**

A B2B guest authenticates in their **home tenant** (the supplier's); the **resource tenant** (the car maker's) then evaluates its own Conditional Access. Inbound trust settings decide whether it believes the home tenant.

Both symptoms come from trust being off, which is the default:

- **MFA twice.** The engineer satisfies the supplier's own MFA policy at home. The car maker's tenant doesn't accept that claim, so Learn says the B2B collaboration user "is presented with an MFA challenge from the resource organization". Hence a second prompt and a second registration.
- **Compliant laptops blocked.** Devices "can only be managed by a user's home tenant". Your tenant can't evaluate a supplier's Intune device, and Learn is explicit: "If device compliance is required but can't be evaluated, access is blocked."

**How to prove it:**

- Filter sign-in logs on guests with the B2B collaboration access type. The Conditional Access tab shows the compliant-device grant failing; authentication details show MFA done in your tenant.
- Group failures by home tenant ID: that is your supplier list.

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

1. **Per-organisation settings, not defaults.** Add each supplier under **Organizational settings** by tenant ID. Then go to **Inbound access**, open **Trust settings** and choose **Customize settings**:
   - Tick **Trust multifactor authentication from Microsoft Entra tenants**.
   - Tick **Trust compliant devices**.
   - Tick **Trust Microsoft Entra hybrid joined devices** only for suppliers whose laptops are hybrid joined, and only if you accept their on-premises domain join process.
   - Leave the **default** trust off, so unknown tenants get nothing.
2. **Narrow the inbound B2B collaboration settings for the same supplier.** Allow only the supplier's engineering group (you get its object ID from the supplier) and only the engineering apps. Targeting specific users, groups and apps needs P1 or P2.
3. **Use a dedicated Conditional Access policy for these guests.** Target "B2B collaboration guest users" from the listed tenants. Require an authentication strength plus "compliant **or** hybrid joined device".
   - With MFA trust on, only methods done in the home tenant count. Learn's table shows that FIDO2, Windows Hello for Business and certificate-based authentication can be satisfied **only** in the home tenant.
4. **Handle suppliers who aren't on Entra ID.** Guests who use email one-time passcode, Google or SAML federation always do MFA in your tenant, and their devices can never be evaluated. Route them to a managed virtual desktop instead of exempting them.
5. **Clean up.** Reset the extra MFA registrations; suppliers' **outbound** settings must allow your tenant.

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

*(Shape only — check the current docs for the property names.)*

**What trust you are extending.** Each tick hands one decision to the supplier:

- **MFA trust.** You accept the supplier's method policy, how it registers and resets methods, and every Conditional Access exclusion it has. The claim tells you MFA happened, not how well it is governed.
- **Device trust.** You accept the supplier's own compliance policy, whatever it checks: encryption, OS version, or almost nothing. You can't see that policy.
- **Hybrid join trust.** You trust their Active Directory and their join process.
- **What you don't get.** User risk is evaluated in their tenant, and you can't force a password reset for a guest. Custom controls aren't supported across tenant trusts.

Cross-tenant synchronisation isn't needed: it serves one organisation's own tenants.

**3. Key trade-offs**

| Choice | Gain | Risk |
|---|---|---|
| Trust MFA only | One prompt, no second registration | Rely on the supplier's MFA hygiene |
| Trust MFA and compliant devices | Managed laptops work | A weak supplier compliance policy passes as compliant |
| No trust, VDI for everyone | Full control | Cost, latency and friction for 3,000 engineers |

Back the trust with contractual attestations and an annual review.

#### Follow-up question and quick answer

> **Follow-up:** One supplier's compliance policy is much weaker than yours. Can you trust its MFA but not its devices?
>
> **Quick answer:** Yes. The three trust checkboxes are independent for each organisation. Trust that supplier's MFA, leave device trust off, and send its engineers to a managed virtual desktop or browser-only access for the sensitive apps.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q892. Guest lifecycle, sponsors, reviews and expiry

> **Scenario.** An audit at a media company finds 6,000 B2B guest accounts: 40% unused for a year, some from partners whose contracts ended, a few with access to finance SharePoint sites. Continuous access evaluation does not cover guests. How do you design guest lifecycle, sponsorship, access reviews and expiry?

#### Architectural answer

**1. Root cause / core challenge**

Guests were invited one at a time from SharePoint, Teams and the portal. An invitation creates an account with no owner, no end date and no link to the contract that justified it. So:

- 40% of 6,000, about **2,400 accounts**, haven't signed in for a year.
- Ending a partner contract changes nothing in Entra.
- Site owners shared finance sites directly, so the access never passed through a group anyone reviews.

The CAE claim checks out. Learn's CAE page says: "CAE doesn't support Guest user accounts. CAE revocation events and IP based Conditional Access policies aren't enforced instantaneously." When you disable a guest, tokens already issued to SharePoint and Exchange stay valid until they expire. Without CAE the default access-token lifetime is about one hour. Revocation for guests is therefore **eventual**, and your offboarding runbook has to plan for it.

**How to prove it:**

- Pull `userType eq 'Guest'` with `signInActivity` and `createdDateTime` from Microsoft Graph, and group the results by mail domain.
- Run SharePoint sharing reports on the finance sites.
- Run Microsoft's ExternalIdentityUse sample script to list guests with no assignments.

**2. Production architectural fix**

1. **Contain finance today.**
   - List every guest with access to the finance sites and remove anyone without a named business owner.
   - Set those sites to "Only people in your organization".
   - For each removed guest, disable the account and then revoke sessions. CAE won't do it for you, so expect up to roughly an hour of residual token life.
2. **Cut off ended partners.**
   - For partners on Entra ID, set that organisation's inbound B2B collaboration to **Block access** in cross-tenant access settings. That stops new sign-ins at once.
   - Then delete their guests through the review in step 3.
3. **Clear the 2,400 inactive guests with an access review.**
   - Put the guests in a security group: use the sample script's generated groups, or a dynamic rule `(user.userType -eq "Guest")`.
   - Create the review with scope **Guest users only**, tick **Inactive users (on tenant level)** and set **Days inactive** to 365 (the maximum is 730).
   - Reviewers: the guests themselves, with a required reason.
   - Set **If reviewers don't respond** to **Remove access**, turn on **Auto apply results to resource**, and set **Action to apply on denied guest users** to **Block user from signing-in for 30 days, then remove user from the tenant**.
   - The 30-day block is your undo window. Guests invited within the inactivity window are excluded automatically.
4. **Make entitlement management the only way in.**
   - Create a **connected organisation** for each partner, with access packages per project. Give finance its own package, approved by the finance owner.
   - Every policy gets an expiry (180 days, illustrative) and a recurring review.
   - For large partners, Learn suggests inviting a partner contact as a **sponsor** and making sponsors the approvers.
   - When a guest's last assignment ends, the default lifecycle **blocks sign-in, then removes the account after 30 days**. Convert existing guests to governed so the same lifecycle applies to them.
5. **Close the side doors.**
   - Set **Guests can invite** to **No** and restrict who can invite.
   - Set SharePoint's organisation-level sharing to **Existing guests**. Learn notes that this means new guests arrive only through entitlement management.
6. **Make up for the CAE gap.** Give guests a shorter sign-in frequency on finance apps (supported for B2B collaboration users). Add "disable, then revoke sessions" to the partner-exit runbook.

```text
Guest review (illustrative settings)
  Scope: Guest users only, inactive 365 days
  Reviewers: self, fallback = partner owner
  No response: Remove access, auto-apply
  Denied: block 30 days, then delete
  Recurrence: quarterly
```

**3. Key trade-offs**

- **Self-attestation** scales to thousands, but guests approve themselves. Use owner or sponsor reviewers for anything touching finance.
- **Auto-deleting non-responders** clears the debt fast. It will also catch a few real collaborators, and the 30-day block is what makes that acceptable.
- **Entitlement management** needs Microsoft Entra ID Governance licences and process design. In return, every guest has an owner, a reason and an end date.
- **Locking SharePoint to existing guests** slows ad hoc sharing until access packages are easy to find.

#### Follow-up question and quick answer

> **Follow-up:** A partner's engineer leaves their company. Does their guest account still work in your tenant?
>
> **Quick answer:** If their home is Entra ID and their employer disables them, they can't authenticate at home, so new sign-ins fail. Your guest object, its group memberships and any one-time-passcode path remain until your own lifecycle removes them. That is why expiry and reviews, not the partner's offboarding, must close the account.

> 🔗 **Go deeper:** [Continuous Access Evaluation](#sec-entra-authz/h-continuous-access-evaluation) · [Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id)

### Q893. Scoping filter change disables 8,000 students

> **Scenario.** A university changes the scoping filter on its Entra SCIM provisioning to a learning SaaS, and the next cycle sets 8,000 students inactive in the middle of exam week. Which safeguards were missing in Entra and in the SaaS's SCIM endpoint, and how do you recover the accounts and their course data?

#### Architectural answer

**1. Root cause / core challenge**

Learn warns that saving a scoping filter "triggers a new full sync", and that any user who "falls out of scope" has their account "disabled or deprovisioned". For a SCIM app, a disable is a `PATCH` that sets `active` to `false`.

The filter clause itself was the trigger. Two documented traps fit 8,000 students:

- `EQUALS` is **case-sensitive**, so "Student" doesn't match "student".
- A scoping filter "will return false if the value is null / empty", so every student without the new attribute dropped out of scope.

Two safeguards were missing in Entra:

- **No accidental-deletion threshold.** The feature counts disables as well as deletes, and it is evaluated on each cycle.
- **No test before saving.** Provision on demand explicitly lists "Test scoping filters" as a use, and it shows the scope evaluation for each user.

In the SaaS, the real damage came from treating "inactive" as "unenrolled": enrolments and course state were detached when they should only have been frozen. Learn's guidance for SCIM apps is to support soft delete (`active=false`) and restore (`active=true`), and to keep returning the user, so "customers can recover when a user is accidentally disabled".

**How to prove it:**

- The audit log event "Update attribute mappings or scope" gives the time and actor; provisioning logs show the Disable actions after it.
- Provision on demand for one affected student shows which clause failed.

**2. Production architectural fix**

1. **Stop further damage.** Pause the provisioning job.
2. **Arm the breaker before you touch anything.** Turn on **Prevent accidental deletions** with a threshold and a monitored notification email.
   - Learn's page for app provisioning states no default. The hybrid sync tools default to 500 deletes, so pick a number deliberately: 200, illustrative.
   - Above the threshold the job goes into quarantine. The held changes appear in the logs as `StagedAction` or `StagedDelete` entries.
3. **Fix the filter and test it.** Correct the clause, then run provision on demand for a sample of students one at a time. Check that each one shows "in scope".
4. **Reactivate in two ways at once.**
   - Saving the fixed filter triggers a full cycle. It re-matches each student and sends `active=true`.
   - That can take hours. Learn's rough initial-cycle formula of 0.01–0.08 minutes per assigned object gives about 80–640 minutes for 8,000 users (illustrative). So also have the SaaS bulk-reactivate every account whose deactivation came from this tenant's provisioning client inside the incident window.
5. **Recover the course data.**
   - If it only flagged users, reattaching is a metadata fix. If it unenrolled them or purged submissions, restore those tables from point-in-time backup for the window, or replay them from the enrolment event history. Then reconcile against the registrar's enrolment list.
   - Extend exam deadlines for anyone affected.
6. **Entra guardrails.**
   - Alert on scope or mapping changes; require a second approver and a provision-on-demand test.
   - Rehearse on a staging enterprise app pointed at the SaaS sandbox.
   - Prefer assignment to a group whose membership you can preview over attribute filters on nullable fields.
   - For apps where silent deprovisioning is worse than a stale account, set **skip out of scope deletions**.
7. **SaaS guardrails.** `active=false` means "can't sign in" and nothing else. Data is purged only after a hard `DELETE` plus a retention period (30 days, illustrative). Alert the customer when one cycle deactivates an unusual share of a tenant.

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

- **A low threshold** catches mistakes, but it also quarantines real mass changes such as graduation or term rollover. Plan those as approved releases.
- **Skip out of scope deletions** prevents this incident, but leavers keep active SaaS accounts until a separate lifecycle removes them.
- **Soft-disable with retention** costs storage and a purge job, but makes an outage reversible.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the SaaS reject the deactivations with errors when too many arrive?
>
> **Quick answer:** Entra retries failures and counts them in escrow, which can put the job into quarantine and stall every legitimate change too. Accept the request, make it harmless (sign-in only), alert the customer, and keep the threshold in Entra, where the administrator can see it and release or reject it.

> 🔗 **Go deeper:** [Q476. One query filter for tenant and soft delete leaks leavers](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers) · [Imperative, declarative and idempotent](#az-iac/h-imperative-declarative-and-idempotent)

### Q894. SCIM group PATCH for a 50,000-member group

> **Scenario.** A project-management SaaS's new SCIM endpoint handles every group membership change by rewriting the whole member list. One customer's 50,000-member group makes the initial cycle take four days, and Entra puts the job into quarantine. How do you redesign the endpoint's PATCH handling, paging and throttling?

#### Architectural answer

**1. Root cause / core challenge**

Entra sends membership as **deltas**. Learn's examples are `PATCH /Groups/{id}` with `"op": "Add"` or `"op": "Remove"` on `path: members`, and the expected answer is `204 No Content`. The endpoint turned each delta into "delete all members, insert the full list".

During the initial cycle the 50,000 members arrive over many PATCH requests, so the work grows with the square of the group size. At an illustrative 100 members per request, that is 500 requests averaging about 25,000 row rewrites each: around 12.5 million writes for one group, all under a lock on that group.

Learn's rough initial-cycle estimate (0.01–0.08 minutes per user, group and member) gives 8–67 hours for 50,000 objects; four days exceeds even that.

Slow PATCH calls time out and fail. Learn's escrow rules explain the quarantine:

- Failures start being evaluated from 5,000.
- A job goes into quarantine above 40% failures or 40,000 failures.
- Group-member failures are **reference failures**. They don't count towards the 40% but do count towards an **absolute 60,000**.
- Once in quarantine, cycles slow to once a day. After four weeks the job is disabled.

Two more likely faults:

- Ignoring `excludedAttributes=members` on `GET /Groups`, so every lookup serialises 50,000 members.
- Returning the full member list in PATCH responses, which Learn calls "not advisable".

**How to prove it:**

- Plot PATCH latency and rows written per request against group size.
- Read the quarantine reason from `GET .../synchronization/jobs/{jobId}`; look for `EncounteredEscrowProportionThreshold`.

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

1. **Unblock the customer.** Temporarily take the giant group out of scope. Ship the fix, then restart the job from Graph, which can clear quarantine and escrow. A restart runs a full initial cycle.
2. **PATCH as set-based deltas.**
   - Match `op` case-insensitively; Entra emits `Add`, `Replace` and `Remove`.
   - `Add` members becomes an idempotent insert. `Remove` becomes a keyed delete.
   - Accept both remove shapes: the value array, and the filtered path `members[value eq "id"]` that the `aadOptscim062020` flag sends.
   - Lock at row level, keyed `(tenant_id, group_id, user_id)`, never the whole group.
   - Return `204` with no body.
3. **Cheap reads.**
   - Honour `excludedAttributes=members`.
   - Support `filter=displayName eq "..."`. Group names must be unique for Entra matching.
   - Page lists with `startIndex` and `count` in a `ListResponse` with `totalResults`, as RFC 7644 section 3.4.2.4 defines.
4. **Throttling that protects without cascading.**
   - Use a per-tenant token bucket as a bulkhead, so one customer's sync can't starve the rest.
   - Over the limit, return `429` with `Retry-After`.
   - The SCIM docs don't say whether Entra adapts its rate to `Retry-After`. Treat 429 as a last resort: each one is a failure that is retried later and counts towards escrow. Size capacity so Entra's normal rate succeeds.
5. **Product guidance.** Recommend app roles or smaller assigned groups, or several provisioning jobs with non-overlapping scope.
6. **Guardrails.** Run Microsoft's SCIM validator and a load test with a 50,000-member synthetic group in CI. Alert when PATCH p95 latency exceeds a budget (500 ms, illustrative).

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
| Delta PATCH with keyed rows | Linear work, no group lock | Must accept duplicates and both remove shapes |
| Async apply through a queue | Smooths spikes | Reads may lag; harder to report errors to Entra |
| Per-tenant 429 | Protects other tenants | Adds escrow failures if over-used |
| No group sync, app roles | Simplest | Customers lose group-driven access in the app |

#### Follow-up question and quick answer

> **Follow-up:** Entra sends a `Replace` on members. Do you go back to rewriting the list?
>
> **Quick answer:** No. Load the incoming IDs into a temporary table and apply one set-based diff, inserting the missing rows and deleting the extra ones, in a single transaction. The cost is proportional to the change, not to a delete and re-insert of 50,000 rows.

> 🔗 **Go deeper:** [Q242. One tenant's import starves 2,000 small tenants](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants) · [Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows)

## Workload identities: managed identities and workload identity federation (Q895–Q900)

### Q895. Environment subject breaks GitHub federated credentials

> **Scenario.** A fintech moves its GitHub Actions deployments to environments with required reviewers. Every production deployment now fails with "no matching federated identity record", while development deploys still work. What changed in the token's subject claim, and how do you design federated credentials per repository, branch and environment?

#### Architectural answer

**1. Root cause / core challenge**

GitHub builds the OIDC `sub` claim from the job's context, and **an environment takes precedence**. GitHub's docs say the subject "includes the environment name when the job references an environment". The branch form applies "only if the job doesn't reference an environment".

| Job | `sub` |
|---|---|
| Push to `main`, no environment | `repo:ORG/REPO:ref:refs/heads/main` |
| Any ref, `environment: production` | `repo:ORG/REPO:environment:production` |
| Pull request, no environment | `repo:ORG/REPO:pull_request` |
| Tag, no environment | `repo:ORG/REPO:ref:refs/tags/TAG` |

The production identity's federated credential trusted the `ref:refs/heads/main` subject. Adding `environment: production` changed the subject, and nothing matched. Matching is exact, and since 2024 it is **case-sensitive** for issuer, subject and audience. Standard credentials don't accept wildcards.

Development still works because its job doesn't reference an environment, or has a matching credential.

**Read the error code, not just the text:**

| Code | Meaning |
|---|---|
| `AADSTS700213` | No record matches the presented subject. The message quotes the subject and notes that matching is case-sensitive. This is the error here. |
| `AADSTS700211` | No record matches the issuer. |
| `AADSTS70021` | Generic "no matching federated identity record". Learn lists it for the few minutes while a brand-new credential replicates. |

**How to prove it:**

- The `AADSTS700213` message quotes the presented subject. Compare it with `az identity federated-credential list`.
- Check case too: "Production" in the workflow won't match "production" in the credential.

**2. Production architectural fix**

1. **Unblock.** Add a credential on the production identity with subject `repo:ORG/payments:environment:production`, exactly as the error quotes it, and audience `api://AzureADTokenExchange`. Wait a few minutes for replication and rerun.
2. **One user-assigned identity per repository and environment.**
   - For example `id-payments-prod`, with Azure RBAC only on production.
   - Write identities trust **only** `environment:` subjects.
   - Branch subjects are reserved for read-only identities, such as a drift check on `main`.
   - No write identity trusts `pull_request`. That subject has its own failure mode: [Q896](#sa-m18/h-q896-pull-request-subject-reached-production).
3. **Let GitHub enforce the path, because the subject only names the environment.**
   - On `production`, set required reviewers and prevent self-review.
   - Add deployment branch and tag rules so only `main` or release tags can target it.
   - Check the plan: on Free, Pro and Team, GitHub says required reviewers work only in **public** repositories. Confirm your plan covers private ones before relying on the gate.
4. **Stay under the limit.** Learn allows at most **20 federated credentials per app or user-assigned managed identity**. Twelve services across three environments on one identity would need 36.
5. **Plan for subject format changes.**
   - A customised subject template (`include_claim_keys`) changes the entire `sub`, so every credential must change with it.
   - GitHub's changelog says repositories created, renamed or transferred after 15 July 2026 get an **immutable** subject with owner and repository IDs, for example `repo:octocat@123456/my-repo@456789:ref:refs/heads/main`. Existing repositories opt in.
   - Generate credentials from GitHub's preview endpoint, not by hand.
6. **Flexible credentials.**
   - Learn's page, updated in September 2026, labels them **preview**.
   - For GitHub they must match `sub` plus `repository_id` or `repository_owner_id`. The CLI needs `az rest`.
7. **Guardrails.**
   - Declare credentials as code (Bicep) from a repository-and-environment matrix.
   - An Azure Policy deny on `federatedIdentityCredentials` outside the platform pipeline stops ad hoc trust.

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
| Environment subjects, one identity per repository and environment | Approvals are part of the trust | More identities to manage; reviewers on private repositories depend on the GitHub plan |
| Branch subjects | Simple | Anyone who can push the branch can deploy |
| Custom or immutable subjects | Survive renames; tighter binding | Every credential must be regenerated at cutover |
| Flexible wildcard credentials | Fewer credentials | Preview status per Learn; broader matches |

#### Follow-up question and quick answer

> **Follow-up:** Production deploys run through a central reusable workflow. Can the credential insist on it?
>
> **Quick answer:** The default `sub` describes the calling repository, not the reusable workflow. Add `job_workflow_ref` to a customised subject, or match it in a flexible credential, so only that pinned workflow at an approved ref can exchange tokens. Then regenerate the affected credentials at cutover.

> 🔗 **Go deeper:** [6. GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)

### Q896. Pull request subject reached production

> **Scenario.** A SaaS company's federated credential trusts the GitHub pull_request subject so preview builds can deploy, and a contributor's pull-request workflow used it to push straight to production. Why did the trust match, and how do you scope subjects, environments and approvals, given that wildcard matching for federated credentials has mixed documented status?

#### Architectural answer

**1. Root cause / core challenge**

A job triggered by a pull request, with no environment, gets the subject `repo:ORG/REPO:pull_request`. That string names no branch, no PR number, no author and no workflow file. **Every** job in **every** pull-request workflow in the repository produces the same subject.

The workflow that runs is the PR's own version, so a contributor who can push a branch can edit it, or add one, and the token still matches. The credential sat on an identity that also held production rights. So two things were too broad: **who can get a token** (the subject) and **what the token can do** (Azure RBAC).

Forks are a different case. For pull requests from forks, GitHub turns write permissions, `id-token: write` included, into read, unless an admin has enabled sending write tokens to fork PR workflows. So an outsider's fork usually gets no OIDC token. An insider with branch access does.

Wildcards would not have helped:

- Standard federated credentials don't allow wildcards in any property.
- **Flexible federated identity credentials** add `matches` with `*` and `?`. On the "mixed status", the official sources agree: they are **preview**. The Learn page (updated 2026-09-30) says preview, and Microsoft's February 2025 Entra roundup listed them under new public previews. They must also match `repository_id` or `repository_owner_id`, and Azure CLI and Terraform don't support them yet.
- In any case, a wildcard *widens* a match. It never narrows one.

**How to prove it:**

- **Entra:** the service principal sign-in logs for the identity at the time of the push.
- **GitHub:** the run's claims (`event_name`, `ref` = `refs/pull/N/merge`, `job_workflow_ref`, `actor`) and the PR diff touching `.github/workflows/`.
- **Azure:** the Activity Log entries written by that principal.

```mermaid
flowchart LR
  PR["Contributor PR workflow"] -->|"sub: repo:org/app:pull_request"| ENTRA["Microsoft Entra ID"]
  MAIN["Deploy job on main"] -->|"sub: repo:org/app:environment:production"| ENTRA
  ENTRA --> PREV["id-preview<br/>preview RG only"]
  ENTRA --> PROD["id-prod<br/>production"]
  GATE["Environment rules<br/>reviewers, main only"] --> MAIN
```

**2. Production architectural fix**

1. **Contain it.** Delete the `pull_request` credential from every identity with production rights; tokens already issued live until they expire. Roll back the change and keep the Activity Log as evidence.
2. **Split the identities.** `id-preview` trusts `repo:org/app:pull_request` and holds Contributor on the preview resource group only. It gets no role-assignment write, no shared Key Vault and no production state storage. Assume any PR can obtain it, and size its blast radius for that.
3. **Production trusts only an environment subject.** `id-prod` trusts `repo:org/app:environment:production`. The GitHub `production` environment has:
   - required reviewers, with self-review prevented;
   - a deployment-branch rule that allows only `main`.

   Branch rules match the run's `GITHUB_REF`, so a PR job that names `environment: production` is rejected: its ref is `refs/pull/N/merge`. Note that on Free, Pro and Team plans, required reviewers work only in public repositories, so a private repository needs GitHub Enterprise for that gate.
4. **Pin the workflow as well as the repository.** Customise the subject template with `include_claim_keys` = `["repo","context","job_workflow_ref"]`. Then trust only the reusable deploy workflow at `refs/heads/main`. GitHub warns that the template replaces the whole subject, so add the new credentials **before** switching.
5. **Mind the new format.** Repositories created, renamed or transferred after 2026-07-15 emit immutable subjects, `repo:OWNER@ID/REPO@ID:...`; match what yours emits.
6. **Repository controls:**
   - CODEOWNERS plus a ruleset requiring review of `.github/workflows/**`;
   - default `GITHUB_TOKEN` permissions set to read;
   - `id-token: write` only in deploy jobs;
   - no `pull_request_target` workflow that checks out PR code.
7. **Guardrails:**
   - A nightly job lists the federated credentials on every identity with production rights and fails if any subject is not an environment subject.
   - Optionally, an Azure Policy deny on `Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials`, so only the platform pipeline can create them.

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
| Separate preview and production identities | A compromised PR reaches only preview | More identities and role assignments to manage |
| Environment subject plus reviewers | A human gate and a branch gate | Slower releases; reviewers become a bottleneck |
| `job_workflow_ref` in the subject | Only the approved workflow can deploy | Every repository must move to reusable workflows |

#### Follow-up question and quick answer

> **Follow-up:** Can a contributor still use `id-preview` as a stepping stone to production?
>
> **Quick answer:** Only if preview can reach production. Look for shared Key Vaults, shared Terraform state, role-assignment rights or network paths. Put preview in its own subscription, give `id-preview` no `Microsoft.Authorization/*/write`, and keep production secrets out of anything it can read.

> 🔗 **Go deeper:** [GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup) · [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation)

### Q897. DR cluster has a new OIDC issuer

> **Scenario.** A retailer rebuilds its AKS cluster in a paired region during a DR test. Every pod that uses workload identity fails to get tokens, although the namespaces, service accounts and managed identities are unchanged. What did the federated credentials actually trust, and how do you make workload identity part of the DR runbook?

#### Architectural answer

**1. Root cause / core challenge**

A federated credential on a user-assigned identity trusts three exact values:

- **issuer:** the cluster's OIDC issuer URL;
- **subject:** `system:serviceaccount:<namespace>:<serviceaccount>`;
- **audience:** `api://AzureADTokenExchange`.

The issuer URL is **per cluster**. Its base is `https://{region}.oic.prod-aks.azure.com`, followed by the tenant ID and a cluster-specific GUID. The DR cluster signs service account tokens with its own keys and publishes them under its own issuer.

So the pod's token says "issuer B, `system:serviceaccount:orders:orders-api`", and Entra holds a credential only for issuer A. The lookup fails with `AADSTS700211: No matching federated identity record found for presented assertion issuer`, and the message names the DR issuer. Namespace and service account names being identical doesn't help, because the issuer is half of the key.

A second limit waits behind the fix: **20 federated credentials per identity**. Two clusters times 12 service accounts sharing one identity is 24 credentials, which doesn't fit.

**How to prove it:**

- Compare `az aks show --query oidcIssuerProfile.issuerUrl` for both clusters with `az identity federated-credential list` for each identity.
- Decode the `iss` claim of the token at `AZURE_FEDERATED_TOKEN_FILE` inside a failing pod.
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

1. **Unblock the drill.**
   - Read the DR issuer URL.
   - Create one credential per (identity, namespace, service account) for that issuer.
   - Create them **one at a time**: concurrent writes on one identity return 409.
   - Wait for replication. Learn warns that requests shortly afterwards can fail with AADSTS70021, so keep the SDK retries on.
   - Restart the pods.
2. **Make credentials a product of the cluster build.** The cluster module outputs `issuerUrl`. A workload-identity module loops over a map of identities and service accounts and creates the credentials serially. Argo CD or Flux syncs workloads **only after** that step succeeds.
3. **Decide what "in advance" means.** You can't create a credential for a cluster that doesn't exist yet, because you learn its issuer only after creation.
   - **Warm standby:** keep the DR cluster built and scaled down. Its credentials then exist and are tested every drill.
   - **Rebuild on demand:** the pipeline above is the runbook step.
4. **Budget the 20-credential limit.**
   - Prefer one identity per workload and environment over one shared identity.
   - Count clusters times service accounts for each identity.
   - Past the limit, look at AKS **identity bindings**. They use one credential per identity across many clusters, then Kubernetes RBAC decides which service accounts may use it. Check their status first: the Azure China copy of the page calls them preview, several SDKs need beta packages, and API server VNet integration isn't supported.
5. **Check cluster prerequisites in the DR template:**
   - OIDC issuer on (the default for new Standard clusters on 1.34+, and it can't be turned off);
   - workload identity enabled;
   - pods labelled `azure.workload.identity/use: "true"`.
6. **Guardrails:**
   - **Issuer drift check:** a nightly job compares the issuers of all clusters with the issuers on all credentials and alerts on any cluster without matching credentials.
   - **DR smoke test:** a test pod per namespace fetches a token before traffic moves.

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
| Warm-standby DR cluster with credentials in place | Failover needs no identity work | The cluster's running cost; drift risk |
| Credentials created in the rebuild pipeline | No idle cluster | Replication delay is added to RTO |
| Identity bindings | One credential across many clusters | Status to check; beta SDKs; RBAC wiring |

#### Follow-up question and quick answer

> **Follow-up:** Can the DR cluster just reuse the primary cluster's issuer and signing keys?
>
> **Quick answer:** No. AKS creates and manages the issuer and signing keys per cluster, and nothing lets you import them. Rotating keys with `az aks oidc-issuer rotate-signing-keys` keeps the same issuer URL, so rotation is safe. A new cluster always means a new issuer. Plan credentials, or identity bindings, around that.

> 🔗 **Go deeper:** [Workload identity: how a pod proves who it is](#k8s-security/h-workload-identity-how-a-pod-proves-who-it-is) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q898. Recreated scale set loses its managed identity

> **Scenario.** A bank redeploys a VM scale set from its template, and the system-assigned managed identity comes back with a new principal ID. Overnight batch jobs fail against Storage and Azure SQL, whose role assignments and contained users point at the old ID. When do you choose user-assigned identities, and how do you manage their lifecycle?

#### Architectural answer

**1. Root cause / core challenge**

A system-assigned identity is a service principal that is **created and deleted with its resource**. The redeploy deleted and recreated the scale set, so Entra minted a new service principal with a new object (principal) ID and a new client ID.

Two things were bound to the old identity:

- **Azure RBAC** binds role assignments to the principal ID. Microsoft says these assignments are **not** deleted when the identity goes. They stay behind as "Identity not found", with `ObjectType` Unknown, and still count against the subscription's role-assignment limit. The new principal has none.
- **Azure SQL** stores a SID for a contained user created `FROM EXTERNAL PROVIDER`. For a service principal or managed identity, that SID is the **client ID** as `binary(16)`, not the object ID. The new identity presents a different client ID, so the login fails. Running `CREATE USER` again fails too, because a user with the same display name (the scale set's name) already exists.

A second-order effect: managed identity tokens are cached for about 24 hours per resource, so fixes made through group membership can take hours to apply.

**How to prove it:**

- `az vmss show --query identity.principalId` against `az role assignment list --assignee`.
- `Get-AzRoleAssignment` filtered to `ObjectType -eq "Unknown"`.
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
   - Grant the new principal its Storage data roles at the narrowest scope.
   - Script the old SQL user's role memberships and grants, then drop it, recreate it and re-grant.
   - Delete the orphaned role assignments.
   - Rerun the batch.
2. **Durable fix: a user-assigned identity.** Create `id-batch-prod` in a long-lived identity resource group with a `CanNotDelete` lock. Grant it Storage roles and create its SQL user **once**. The scale set references it through `identity.userAssignedIdentities`, so the scale set can be rebuilt any number of times.

   Microsoft's guidance supports this. It recommends user-assigned identities for:
   - replicated resources;
   - access needed before the resource is deployed;
   - rapid create-and-delete;
   - approval-gated identity creation.

   It keeps system-assigned for per-resource audit and permissions that should die with the resource.
3. **Update the code.** With more than one identity attached, name the one you want. Use `ManagedIdentityCredential` with the user-assigned client ID, or `ManagedIdentityClientId` on `DefaultAzureCredential`. In the SQL connection string, set `Authentication=Active Directory Managed Identity` and `User Id` to the client ID.
4. **Run its lifecycle as code.**
   - **One template:** a single Bicep module creates the identity, its role assignments and a pipeline step that creates the SQL user. No portal grants.
   - **Naming and ownership:** name it `id-<workload>-<env>`, tag it with an owning **team**, not a person, and record it in the CMDB.
   - **Assignment rights:** restrict who holds Managed Identity Operator. Anyone who can attach the identity to compute inherits its permissions.
   - **Access reviews:** Conditional Access does not cover managed identities, so review them this way.
5. **Guardrails:**
   - **Orphan clean-up:** a weekly job removes Unknown-principal role assignments and reports SQL users whose SID matches no live identity.
   - **Deployment checks:** deployment what-if flags any change to `identity` on production compute.
   - **Policy (shape only):** a custom Azure Policy audits system-assigned identities on batch scale sets in production subscriptions.

**3. Key trade-offs**

- **User-assigned** survives rebuilds and cuts role assignments: one identity on four VMs needs two assignments instead of eight. The cost is that it must be deleted by hand, and it is shared, so one compromise reaches every resource that carries it.
- **System-assigned** gives per-resource audit and automatic clean-up of the identity, but not of its role assignments. It fits single, long-lived resources.
- **Granting SQL to an Entra group** survives identity swaps. But membership changes reach a managed identity's cached token only after hours.

#### Follow-up question and quick answer

> **Follow-up:** Why not give every batch workload one shared user-assigned identity?
>
> **Quick answer:** It would put every workload's permissions behind one credential. Logs would show the identity, not which workload acted, so you lose attribution and least privilege. Use one identity per workload and environment, and put the resource ID in application telemetry when you need to know which machine acted.

> 🔗 **Go deeper:** [System-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) · [Q559. Shared SQL admin to Entra-only and just-in-time access](#sa-m12/h-q559-shared-sql-admin-to-entra-only-and-just-in-time-access)

### Q899. Managed identity replaces a multi-tenant app secret

> **Scenario.** A SaaS backup vendor's multi-tenant app reads 500 customers' storage with a client secret held in the vendor tenant, and secret rotation caused two outages this year. Now that a managed identity can act as a federated credential, GA since May 2025, how do you remove the secret, and what changes for customers?

#### Architectural answer

**1. Root cause / core challenge**

The secret is a credential on the vendor's **app registration** in its home tenant. All 500 customer tenants hold a service principal for that one app, and every token request, for every customer, proves identity with that one secret.

So a rotation is a global change. Every worker must pick up the new value before the old one is removed, and any worker that misses it fails for all customers at once. That is the shape of both outages. The secret is also the vendor's most valuable credential: whoever holds it can act in 500 tenants.

The premise checks out. Microsoft's identity blog announced managed identity as a federated identity credential as GA on **2025-05-08**, for single-tenant and multi-tenant apps. The mechanism:

- A **user-assigned** identity in the vendor tenant gets a token for the audience `api://AzureADTokenExchange`.
- The app's federated credential trusts issuer `https://login.microsoftonline.com/{vendorTenant}/v2.0`, with the subject set to the identity's **principal ID**.
- The worker sends that token as a **client assertion** to the *customer's* tenant authority and receives an app token for `https://storage.azure.com/.default`.

Learn's limits:

- The identity and the app registration must be in the **same tenant**.
- Other tenants work; other clouds don't.
- The portal accepts only user-assigned identities.
- No wildcards, and at most 20 federated credentials per app.

**2. Production architectural fix**

1. **Create the identities.** Use one user-assigned identity per region or stamp in the vendor tenant, each with a delete lock, and attach them to the worker compute. Add one federated credential per identity to the app; that is well within the limit of 20.
2. **Change the credential, not the app.** Keep the same app ID, so customers' consent, service principals and storage role assignments are untouched. Cache tokens per customer tenant, never across tenants.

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

3. **Roll out with both credentials live.**
   - Put the new path behind a per-tenant flag.
   - Start with 5 internal or friendly tenants, then move in waves of about 50 (illustrative).
   - Fall back to the secret on assertion failure, and log every fallback.
   - The secret stays valid throughout.
4. **Remove the secret.** Wait for zero fallbacks across a full backup cycle, then delete the secret from the app. Optionally add an app management policy that blocks new password credentials; check the licensing.
5. **Close the multi-tenant side door.** Enable **app instance property lock**, which locks verification and signing credentials on the app's service principals in customer tenants. Learn says it is on by default for apps created since June 2026; this older app needs it turned on. Without it, a customer-side admin could add a credential to the vendor's service principal.
6. **Guard the new crown jewel.** Whoever can run code on compute carrying the identity, or attach it elsewhere, can now act in 500 tenants. So:
   - restrict Managed Identity Operator;
   - alert on the identity's assign action in the Activity Log;
   - review the identity's assignments.

   Never recreate the identity casually: the credential's subject is its principal ID.

**What changes for customers:** nothing technical while the app ID stays the same. No re-consent and no new role assignments. A new app, or a new app ID, would mean all 500 re-consenting and re-granting. Tell them anyway.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Managed identity as credential | No secret to rotate or leak; same app ID | Workers must run on Azure compute with a user-assigned identity |
| Certificate in Key Vault | Works anywhere | Still a credential to rotate and distribute |

#### Follow-up question and quick answer

> **Follow-up:** A customer offboards. How do you show you have lost access to their storage?
>
> **Quick answer:** The customer deletes the vendor's service principal or its storage role assignments. New token requests to their tenant then fail, whatever credential you hold. Tokens already issued work until they expire, so say "within the token lifetime", and show the failed token requests in your per-tenant telemetry.

> 🔗 **Go deeper:** [Client credentials with a federated credential trusting a managed identity](#sec-oauth-flows/h-6-client-credentials-with-a-federated-credential-trusting-a-managed-identity) · [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else)

### Q900. Build agents running as a departed engineer

> **Scenario.** A data team's headless build agents sign in to the Azure CLI each morning with an engineer's device code, so pipelines run as that engineer. When the engineer left, nightly loads failed for a week. Do you use managed identities on the agents, workload identity federation or a service principal with a certificate, and why?

#### Architectural answer

**1. Root cause / core challenge**

`az login --use-device-code` creates a **delegated user session**. The CLI caches the engineer's refresh token in the agent's profile, and every job on that agent then acts as the engineer, with all of their roles.

When the leaver process disabled the account, Entra revoked the refresh tokens. Nobody can complete a device code prompt on a headless agent at night, so the loads failed. The failure alerts went to the engineer's own mailbox, which is why it took a week to notice.

Three risks sat under the outage:

- **A stealable credential.** A human's refresh token lived on a shared disk, valid for every resource the human could reach.
- **Lost attribution.** Logs named a person, not a pipeline.
- **A phishing path.** Device code flow is a known phishing vector, and Microsoft recommends blocking it "wherever possible" with the Conditional Access authentication-flows condition.

**How to prove it:**

- Sign-in logs, user sign-ins, filtered to authentication protocol = device code and that user.
- The agents' `~/.azure` token caches.
- Failed CLI calls with `AADSTS50057` (account disabled) from the leaver date.

**2. Production architectural fix**

1. **Today:**
   - Wipe the CLI caches on every agent (`az logout`).
   - Inventory each pipeline and the resources it touched.
   - Move the nightly loads to an interim workload identity, not to another person.
2. **The default: workload identity federation through the service connection.**
   - Microsoft recommends WIF for Azure Resource Manager service connections, backed by an app registration or a user-assigned identity. Secret-based options remain only for backwards compatibility.
   - The pipeline gets a short-lived token per job, scoped to the connection.
   - Pipeline permissions, approvals and checks decide which pipelines may use it.
   - It works on Microsoft-hosted and self-hosted agents alike.
   - New connections use the Entra issuer. The Azure DevOps issuer retires on **2027-07-01** for public-cloud, single-tenant connections, so convert old ones. On GitHub Actions, the equivalent is environment-scoped subjects.
3. **Managed identity on the agents** suits self-hosted agents in Azure, such as Managed DevOps Pools with a user-assigned identity. But the identity belongs to the **machine**: every job on the pool, pull-request builds included, can use it. Keep it for dedicated production pools or agent bootstrap.
4. **A service principal with a certificate** is the fallback for CI outside Azure that cannot issue OIDC tokens. Keep the certificate non-exportable in Key Vault or an HSM, rotate it automatically, and never use a client secret.
5. **Question where the job runs.** A nightly data load is a scheduled workload, not a build. Run it in Data Factory or Fabric pipelines with their own managed identity, and keep CI for deployment.
6. **Scope the identities.** Use one user-assigned identity per environment and data domain, with:
   - Storage Blob Data Contributor on the landing container;
   - a contained SQL user;
   - no subscription-wide Contributor.
7. **Guardrails:**
   - **Device code:** block it with a Conditional Access authentication-flows policy. Run it in report-only first and exclude only named device scenarios.
   - **Location for app registrations:** Conditional Access for workload identities can block single-tenant service principals outside known IP ranges, but it needs Workload Identities Premium and doesn't cover managed identities.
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

| Option | Strength | Weakness | Choose when |
|---|---|---|---|
| WIF service connection | No secret; scoped per connection; approvals and checks | The pipeline definition becomes the trust boundary | Default for Azure DevOps and GitHub |
| Managed identity on agents | No secret; no federation set-up | Every job on the pool shares it | Dedicated Azure-hosted production pools |
| Certificate service principal | Runs anywhere | Rotation and theft risk remain | CI outside Azure with no OIDC |

#### Follow-up question and quick answer

> **Follow-up:** A pipeline author can still use the federated token during the job. Isn't that the same risk?
>
> **Quick answer:** It is smaller. The token is short-lived, scoped to one connection and tied to a named pipeline, not to a person's whole access. The real control is who can change pipelines that use the production connection, so add branch protection, a required-template check and approvals on that connection.

> 🔗 **Go deeper:** [Lock down device code and implicit with policy and scripts](#sec-oauth-flows/h-7-lock-down-device-code-and-implicit-with-policy-and-scripts) · [Q390. One identity per agent, not a shared principal](#sa-m08/h-q390-one-identity-per-agent-not-a-shared-principal)


> **Module 18 is complete.** Module 19 (zero-trust security, compliance and DevSecOps, Q901–Q950) comes next; its titles are in [Index Part 4](#sa-index-4/h-module-19-zero-trust-security-compliance-devsecops-q901-q950).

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
