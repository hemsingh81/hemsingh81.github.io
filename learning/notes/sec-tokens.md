---
title: Chapter 1 · Authentication, authorisation and tokens under the hood
track: Security and Identity
date: 2026-12-02
summary: How a token that was only decoded, never verified, leaked a merchant's data, and how a 30-day token outlived the employee it belonged to; learn authentication vs authorisation, sessions vs tokens, JWT anatomy, signing algorithms and their attacks, JWKS and key rotation, the full validation order, access vs ID vs refresh tokens, opaque tokens, revocation and sender-constrained tokens, then fix it all with Microsoft Entra ID and Microsoft.Identity.Web.
---

## In short

A token is a signed note that says "the bearer of this note is this person, and the note was written by this authority, for this audience, until this time". Everything in this chapter follows from reading that sentence slowly.

- **Authentication** answers "who are you?". **Authorisation** answers "what may you do, to this thing, right now?". Mix them up and you get the most common API breach there is: a perfectly authenticated user reading someone else's data.
- **Sessions vs tokens.** A session cookie is a claim ticket: the server keeps the coat. A self-contained token is the coat itself: the server keeps nothing. Tickets are easy to revoke and hard to scale. Coats are easy to scale and hard to take back.
- **A JWT is three base64url strings joined by dots**: header, payload and signature. Base64url is *encoding*, not encryption. Anyone can read a JWT. Only a signature check proves who wrote it.
- **Decoding is not validating.** A real validator checks the signature with a key it chose itself, then the issuer, audience, expiry, not-before, tenant and scopes or roles, in that order, and rejects everything else.
- **Algorithms matter.** HS256 means anyone who can *check* a token can also *mint* one. RS256 and ES256 split those powers. `alg: none` and key-confusion attacks exist because some libraries let the token choose how it is checked.
- **Keys rotate.** Validators fetch public keys from a **JWKS** endpoint and pick one by `kid`. Never pin a signing key in config.
- **Three tokens, three audiences.** The **ID token** is for the client app. The **access token** is for the API. The **refresh token** is for the identity provider only.
- **Revocation is the hard part.** Self-contained tokens can't be recalled. You manage the risk with short lifetimes, refresh-token rotation, session revocation and, where supported, **Continuous Access Evaluation (CAE)**. **DPoP** (RFC 9449) binds a token to a key, so a stolen token alone is useless.

VaultPay's outcome in this chapter: the home-grown `vp-auth` token service with its shared HS256 secret is retired; every API validates Microsoft Entra ID tokens through `Microsoft.Identity.Web` with a strict, tested validation order; access tokens live about an hour; and offboarding revokes sessions in minutes instead of waiting 30 days for a token to expire.

## The breach or audit failure

### Week 1, Monday, 10:20: "it decodes fine"

At 10:20 a message lands in the security channel from the tester: a screenshot of another merchant's revenue, refund rate and top ten customers, and one line underneath. "Your reporting API believes whatever I write in the token. Want to see how?" Usha reads it twice, then forwards it to you without a word.

VaultPay has just hired an external penetration tester to run a pre-assessment before the SOC 2 Type II observation window opens. Usha Raman, the compliance and audit manager, has booked the tester for three days. By Monday mid-morning there is already a finding.

The tester signed in as a test merchant, Merchant A, and opened the reporting page. The browser called:

```http
GET /reports/merchant-summary HTTP/1.1
Host: api.vaultpay.example
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3ItMTAyIiwibWVyY2hhbnRfaWQiOiJtLTAwMDEiLCJleHAiOjE3OTk5OTk5OTl9.c2lnbmF0dXJl
```

The tester copied the token, pasted it into a decoder, changed `merchant_id` from `m-0001` to `m-0002`, re-encoded the payload, and *left the signature as it was*. The reporting endpoint returned Merchant B's monthly totals: revenue, refund rate and the top ten customers by spend.

Then the tester tried something simpler. They set the header to `{"alg":"none"}`, dropped the signature entirely and sent `header.payload.` with a trailing dot. That worked too.

The reporting endpoint had been written in a hurry the quarter before. Its token handling looked like this:

```csharp
// VULNERABLE: decodes the payload and trusts it. No signature, issuer, audience or expiry check.
var raw = Request.Headers.Authorization.ToString()["Bearer ".Length..];
var parts = raw.Split('.');
var json = Encoding.UTF8.GetString(Base64UrlEncoder.DecodeBytes(parts[1]));
var claims = JsonSerializer.Deserialize<Dictionary<string, object>>(json)!;
var merchantId = claims["merchant_id"].ToString();       // attacker-controlled
return Ok(await _reports.GetSummaryAsync(merchantId!));
```

The commit message said "tested with jwt.io, decodes fine". And it did decode fine. That was the problem. jwt.io *shows* you what is inside a token. It doesn't, by default, tell you whether you should *believe* it.

> **Aha!** A JWT payload is a postcard, not a sealed letter. Anyone who handles it can read it, and anyone can write a new one. The signature is the only thing that tells you who wrote it, and the signature only helps if *you* check it with a key *you* chose.

### Wednesday, 15:05: the token that outlived its owner

Two days later, Mukund Saran, the CISO, is reviewing access logs for the SOC 2 evidence pack when he finds something odd. A support engineer left VaultPay the previous Friday. HR raised the leaver ticket, and Aniket Pawar, the identity engineer, disabled the account in Microsoft Entra ID within the hour. By the book, access was removed the same day.

But the logs show the support console API being called with that engineer's identity on Saturday afternoon, from a residential IP address that VaultPay has never seen.

The support console doesn't use Entra tokens. It uses tokens from `vp-auth`, a small token service VaultPay's first engineers built four years ago, before anyone had heard of Entra External ID. `vp-auth` issues **30-day** JWTs signed with **HS256** and one shared secret. Every one of VaultPay's 20 services has a copy of that secret in its `appsettings.json`, so every service can check tokens.

Which also means every service can *mint* them.

Disabling the Entra account stopped new sign-ins. It did nothing to a `vp-auth` token that was already issued, because no service ever asks anyone whether a token is still wanted. They check the signature and the `exp` claim, and the `exp` claim said "valid for 24 more days".

The investigation takes a day. The departed engineer did nothing wrong. Three weeks earlier, they had pasted a full `Authorization` header into a support ticket to show a colleague a bug. The ticket had been exported into a shared troubleshooting spreadsheet. Someone with access to that spreadsheet, outside the company, had found a working key to VaultPay's support console and tried it.

Usha puts it plainly in the Thursday stand-up:

> "The auditor will ask us to show that access is removed promptly when someone leaves. Right now our honest answer is 'within 30 days, unless the token leaks, in which case also within 30 days'. That's an exception, not a control."

Brijesh Talwar, the CEO, asks the only question that matters to him: "Does this stop the enterprise deals?" Mukund's answer: "Not if we can show it's fixed and the fix is tested before the observation window starts. We have six weeks."

### Friday: what you write on the whiteboard

You are VaultPay's principal security and identity architect. On Friday you draw three columns.

| What happened | The root cause | The fix this chapter builds |
|---|---|---|
| Edited payload accepted | Decoding was treated as validation | One validation library, one strict order, tested with forged tokens |
| `alg: none` accepted | The token chose the algorithm | The validator pins the algorithms and the keys |
| 30-day token survived the leaver | Long lifetime, no revocation path | Entra tokens, about an hour long, plus session revocation and CAE where supported |
| Any service could mint tokens | A shared symmetric secret in 20 repos | Asymmetric signing: only Microsoft Entra ID holds the private key |
| A token pasted into a ticket was replayable | Bearer tokens work for whoever holds them | Short lifetimes now, sender-constrained tokens where the platform supports them |

Shobha Venkat, the CTO, signs off the plan with one condition: "No service writes its own token parsing again. Ever." That condition becomes VaultPay's first identity standard.

```mermaid
timeline
    title Week 1 at VaultPay
    Monday : Pen tester edits a JWT payload and reads another merchant's summary
           : alg none accepted by the reporting API
    Wednesday : CISO finds a leaver's token used on Saturday
    Thursday : Root cause is a 30-day HS256 token from vp-auth pasted into a ticket
    Friday : Plan agreed to retire vp-auth and validate Entra tokens everywhere
```

## The protocol and mechanism, step by step

### Authentication vs authorisation: the hotel

**In plain English:** authentication is proving who you are. Authorisation is deciding what you're allowed to do, to this particular thing, right now. A token carries the result of the first so that every API can do the second without asking the user again.

Think of a hotel.

- At **reception**, you show your passport. Reception checks it's really you. That is **authentication**.
- Reception gives you a **key card**. The card is programmed for room 412 and the gym, until Thursday at noon. That card is a **token**.
- The **door of room 412** doesn't phone reception. It reads the card, checks that reception's stamp is genuine, checks the room number and the date, and opens. That is **authorisation**, done by the resource itself.
- The door of room 413 rejects your card, even though you are a perfectly authenticated guest. That is the check VaultPay's invoices API forgot in the BOLA incident (Chapter 7, [OWASP Top 10 for web and APIs](#sec-owasp-web-api)).

In OAuth terms, reception is the **authorisation server** (Microsoft Entra ID), the key card is the **access token**, the door is the **resource server** (your API), and the guest's phone app that carries the card is the **client**.

Where the analogy breaks: a hotel door only knows room numbers. Your API has millions of "rooms" (every invoice, every payout), and no key card can list them all. That's why fine-grained authorisation has to come from your data, not the token.

Authentication is usually done once per session, centrally. Authorisation is done on *every* request, at the resource, and has two layers:

1. **Coarse:** "Does this token allow calling this API at all, with this operation?" That is scopes and roles: `Invoices.Read`, `Payouts.Approve`.
2. **Fine:** "Does this user own *this* invoice?" No token can answer that, because the token was issued before the request existed. Only your data can.

```mermaid
flowchart LR
    R["Incoming request<br/>with bearer token"] --> A["Authenticate:<br/>is the token genuine,<br/>for me, and in date?"]
    A -->|"no"| U["401 Unauthorized<br/>with WWW-Authenticate"]
    A -->|"yes"| C["Coarse authorisation:<br/>scope or role allows<br/>this operation?"]
    C -->|"no"| F["403 Forbidden"]
    C -->|"yes"| O["Fine authorisation:<br/>does this tenant and user<br/>own this resource?"]
    O -->|"no"| N["404 Not Found<br/>to avoid leaking existence"]
    O -->|"yes"| H["Run the handler"]
```

> **Watch out!** HTTP names these badly. `401 Unauthorized` really means "unauthenticated: I don't know who you are". `403 Forbidden` means "I know who you are, and the answer is no". Returning 401 for a permission failure makes clients loop through sign-in forever.

**A worked example: four requests to the invoices API.**

| Request | Authenticate | Coarse | Fine | Response |
|---|---|---|---|---|
| Merchant A's user, valid token, `GET /invoices/10442` (A's invoice) | Pass | `Invoices.Read` present | A owns it | 200 |
| Same user, `GET /invoices/20981` (Merchant B's invoice) | Pass | Pass | Not A's | 404 |
| Same user, `POST /invoices` with a read-only token | Pass | `Invoices.Write` missing | Not reached | 403 |
| Expired token | Fail | Not reached | Not reached | 401 |

The second row is the BOLA bug. Authentication and the scope check both pass, and only the data can say no.

> **Boundary check:** authentication can be centralised; fine-grained authorisation can't. No gateway, token or role can answer "does this user own invoice 20981?", because that fact lives in your database. The trade-off of a 404 for "not yours" is harder support: a merchant who mistypes an ID sees "not found", not "forbidden".

**Edge cases and exceptions:**

- **Support staff legitimately read other merchants' data.** Don't skip the ownership check for them. Give them a separate staff API and role, with every read audited, so the merchant path never has an "except admins" branch.
- **The object doesn't exist yet.** For a `POST`, check ownership of the parent (the merchant account), not the new invoice.
- **A 401 with no `WWW-Authenticate` header.** Many clients won't know why they failed. Send `Bearer error="invalid_token"` so the client refreshes instead of retrying blindly.

### Sessions and cookies vs stateless tokens

**In plain English:** after you sign in, the server must recognise you on the next request. Either it keeps a note and gives you a ticket number, or it gives you a signed note to carry and keeps nothing.

There are two ways a server can remember that you signed in.

**Server-side sessions.** After sign-in, the server creates a session record (user, roles, expiry) in memory or a store such as Redis, and sends the browser a random session ID in a cookie. On every request the browser sends the cookie, and the server looks the record up. The cookie means nothing on its own. It's a **reference**.

**Self-contained tokens.** After sign-in, the identity provider writes the facts *into* the token and signs it. The API checks the signature and reads the facts. Nothing is looked up. The token is a **value**.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant W as Web server
    participant S as Session store
    participant API as Resource API
    Note over B,S: Reference style - server-side session
    B->>W: POST /login with credentials
    W->>S: SET session sess_9f2c with user, roles, expiry
    W-->>B: 302 with Set-Cookie sid=sess_9f2c, HttpOnly, Secure, SameSite=Lax
    B->>W: GET /invoices with Cookie sid=sess_9f2c
    W->>S: GET session sess_9f2c
    S-->>W: user usr-102, merchant m-0001
    W-->>B: 200 invoices
    Note over B,API: Value style - self-contained bearer token
    B->>API: GET /invoices with Authorization Bearer eyJ...
    API->>API: verify signature with cached public key, check iss, aud, exp
    API-->>B: 200 invoices, no lookup needed
```

| | Server-side session | Self-contained token (JWT) |
|---|---|---|
| Revocation | Delete the record. Instant. | Hard. Valid until `exp` unless you add machinery. |
| Scale | Every request hits the store | No shared state. Any instance can validate. |
| Cross-domain and APIs | Cookies are tied to one site | Works across domains, services and mobile apps |
| Size | A short random ID | Hundreds to thousands of bytes on every request |
| Theft impact | Cookie theft, mitigated by `HttpOnly` and `SameSite` | Token theft, often via XSS if the token is in JavaScript's reach |
| Best for | A browser talking to its own backend | Service-to-service calls and APIs used by many clients |

The modern answer is usually *both*: a session cookie between the browser and its own backend, and tokens from there to the APIs. Think of a theatre cloakroom: the ticket in your pocket is worthless to a pickpocket once the attendant crosses out the number, while a coat you carry around can be snatched and worn. That is the **BFF pattern**, and it gets a full section in [Chapter 2](#sec-oauth-flows). For how sessions behave across many stateless servers, see [session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**A worked example: the leaver, both ways.** Say the support engineer leaves at 17:00 on Friday.

| | With a server-side session | With a 30-day `vp-auth` JWT |
|---|---|---|
| 17:05 | Aniket deletes the sessions; the next request finds no record | Nothing to delete; the token is self-contained |
| Saturday 14:00, stolen credential used | 401: the store has no such session | 200: signature good, `exp` 24 days away |
| What it cost | One store lookup per request | Nothing per request, everything on the bad day |

> **Boundary check:** a session store is a dependency on every request. If Redis is down, everyone is signed out, so it needs the same availability as the app. Self-contained tokens remove that dependency, and the price is revocation, which the rest of this chapter pays in layers.

**Edge cases and exceptions:**

- **Cookies have size limits.** Browsers cap a cookie at about 4 KB. Stuffing tokens into cookies "to make them stateless" breaks for users with many claims; keep a session ID in the cookie and the tokens on the server.
- **Several instances, in-memory sessions.** Without a shared store or sticky routing, a user signs in on instance 1 and is a stranger on instance 2. Use a shared store.

### JWT anatomy: header, payload, signature

**In plain English:** a JWT is a small JSON document with a signature attached. The JSON says who the token is about, who it's for and when it runs out; the signature proves who wrote it.

**The everyday analogy:** a postcard with a wax seal. Anyone who handles the postcard can read it. The seal can't stop them reading; it only proves which ring pressed it, and that nobody rewrote the card afterwards. Where the analogy breaks: anyone can melt their own seal onto a new postcard. The seal only means something if you check it against a ring **you** know belongs to the sender.

A **JSON Web Token** (RFC 7519) is three parts separated by dots:

```plaintext
eyJhbGciOiJSUzI1NiIsImtpZCI6Ik1uQ19WWmNBVGZNNXBPWWlKSE1iYTlnb0VLWSIsInR5cCI6IkpXVCJ9
.
eyJhdWQiOiJhcGk6Ly92YXVsdHBheS1pbnZvaWNlcyIsImlzcyI6Imh0dHBzOi8vbG9naW4ubWljcm9zb2Z0b25saW5lLmNvbS8uLi4vdjIuMCJ9
.
MEUCIQD...signature bytes, base64url encoded...
```

Decoded, a Microsoft Entra ID v2.0 access token for VaultPay's invoices API looks something like this (values shortened):

```json
{
  "alg": "RS256",
  "kid": "MnC_VZcATfM5pOYiJHMba9goEKY",
  "typ": "JWT"
}
```

```json
{
  "aud": "6f3c1a2e-0000-4bde-9a51-invoices-api-id",
  "iss": "https://login.microsoftonline.com/7d1e...-vaultpay-tenant/v2.0",
  "iat": 1796380000,
  "nbf": 1796380000,
  "exp": 1796384500,
  "azp": "c0ffee00-0000-4a1b-8c2d-angular-spa-id",
  "oid": "9a8b7c6d-...",
  "sub": "AAAAAAAAAAAAAAAAAAAAAIkzqFVrSaSaFHy782bbtaQ",
  "tid": "7d1e...-vaultpay-tenant",
  "scp": "Invoices.Read Invoices.Write",
  "roles": ["Merchant.Admin"],
  "ver": "2.0"
}
```

**The header** says how the token was signed: the algorithm (`alg`), which key (`kid`) and the type (`typ`).

**The payload** holds the **claims**. The registered ones from RFC 7519 are:

| Claim | Meaning | What you check |
|---|---|---|
| `iss` | Issuer: who wrote the token | Exactly equals the issuer you trust |
| `aud` | Audience: who the token is for | Equals *your* API's identifier |
| `exp` | Expiry, in seconds since 1970 | Now is before `exp`, with a small clock skew |
| `nbf` | Not before | Now is after `nbf` |
| `iat` | Issued at | Sanity checks and auditing |
| `sub` | Subject: who the token is about | Use as a stable user key, per your issuer's rules |
| `jti` | A unique token ID | Replay detection and deny lists, if you keep one |

Microsoft Entra ID adds its own. The ones you'll use every day:

| Claim | Meaning |
|---|---|
| `tid` | The tenant (directory) the user or app signed in from |
| `oid` | The object ID of the user or service principal, stable across apps in the tenant |
| `sub` | A *pairwise* ID: the same user gets a different `sub` in each app. Use `oid` plus `tid` to key users across apps. |
| `scp` | **Delegated** scopes, space-separated: what the *app* may do on the *user's* behalf |
| `roles` | **App roles** assigned to the user, or **application permissions** granted to a calling app |
| `azp` (v2) or `appid` (v1) | The client ID of the app that requested the token |
| `ver` | Token format version, `1.0` or `2.0`, which changes the `iss` format |
| `idtyp` | Optional claim: `app` for app-only tokens, so you can tell them from user tokens reliably |

**The signature** is computed over the exact bytes `base64url(header) + "." + base64url(payload)`. Change one character in either and the signature no longer matches.

**A worked example: the tester's token, decoded.** The payload of Monday's token reads `{"sub":"usr-102","merchant_id":"m-0001","exp":1799999999}`. Three things jump out. There's no `iss`, so nothing says who wrote it. There's no `aud`, so nothing says which API it's for. And `exp` is a date in 2027, far beyond any sensible lifetime. Without checking the signature, any one of those is enough to reject it; even with a valid signature, a token with no `aud` should never be accepted.

**Edge cases and exceptions:**

- **`aud` can be a string or an array.** RFC 7519 allows both. A hand-written check that compares a string to an array fails open or closed by accident. Libraries handle both.
- **Times are seconds, not milliseconds.** A JavaScript issuer that writes `Date.now()` produces an `exp` thousands of years away. Reject absurd lifetimes.
- **Duplicate claim names.** JSON parsers disagree on `{"sub":"a","sub":"b"}`. A signature over that payload is valid, and two components can read different users. Use one parser, and reject duplicates where your library allows.

> **Boundary check:** the claims tell you what the issuer believed when it signed the token, not what's true now. A `roles` claim issued at 09:00 still says "Admin" at 09:55, even if the role was removed at 09:10.

#### Base64url: encoding, not encryption

Base64url (RFC 4648, section 5) is ordinary Base64 with two characters swapped so it's safe in URLs (`-` instead of `+`, `_` instead of `/`) and with the `=` padding removed. It turns bytes into text. It hides nothing.

```bash
# Anyone can read any JWT. This is not an attack, it's how JWTs work.
echo 'eyJzdWIiOiJ1c3ItMTAyIiwibWVyY2hhbnRfaWQiOiJtLTAwMDEifQ' | tr '_-' '/+' | base64 -d 2>/dev/null
# {"sub":"usr-102","merchant_id":"m-0001"}
```

So never put secrets, card data or personal data you wouldn't print in a log into a JWT payload. VaultPay's old `vp-auth` tokens carried the merchant's bank sort code "for convenience". They don't any more.

```mermaid
flowchart LR
    H["Header JSON<br/>alg, kid, typ"] --> HE["base64url"]
    P["Payload JSON<br/>iss, aud, exp, scp"] --> PE["base64url"]
    HE --> SI["Signing input:<br/>header dot payload"]
    PE --> SI
    K["Private key held<br/>only by the issuer"] --> SG["Sign with RS256<br/>or ES256"]
    SI --> SG
    SG --> SE["base64url signature"]
    SI --> T["Compact JWT:<br/>header.payload.signature"]
    SE --> T
```

#### JWS vs JWE

The JWT you meet 99% of the time is a **JWS** (JSON Web Signature, RFC 7515): readable by anyone, tamper-evident thanks to the signature. Three parts.

A **JWE** (JSON Web Encryption, RFC 7516) is *encrypted*: only the holder of the decryption key can read it. It has **five** parts: header, encrypted key, initialisation vector, ciphertext and authentication tag. You can nest them, signing first and then encrypting, when a token must pass through parties who must not read it.

| | JWS | JWE |
|---|---|---|
| Parts | 3 | 5 |
| Protects | Integrity and authenticity | Confidentiality, plus integrity of the ciphertext |
| Readable by any holder | Yes | No |
| Typical use | Access and ID tokens | Tokens that must carry sensitive claims through untrusted hops |

In practice, prefer **not putting sensitive data in tokens** over encrypting them. TLS protects the token in transit. Encryption adds key distribution to every consumer, and every one of them becomes a place the decryption key can leak from. Entra ID's support for encrypting tokens is limited and scenario-specific; check the current docs before you design around it.

### Signing algorithms: who can check, and who can mint

The `alg` header names one of the algorithms from RFC 7518 (JWA). Three families matter.

| `alg` | Kind | Key | Who can verify | Who can mint |
|---|---|---|---|---|
| `HS256` | HMAC with SHA-256 | One shared secret | Anyone with the secret | **Anyone with the secret** |
| `RS256` | RSA PKCS#1 v1.5 with SHA-256 | Private key signs, public key verifies | Anyone with the public key | Only the private-key holder |
| `PS256` | RSA-PSS with SHA-256 | Same as RS256 | Same | Same |
| `ES256` | ECDSA on P-256 with SHA-256 | Smaller EC key pair | Anyone with the public key | Only the private-key holder |
| `EdDSA` | Ed25519 | EC key pair | Same | Same |

**HS256 is symmetric.** The same secret both signs and verifies. That is fine when the issuer and the verifier are the *same* program, for example a server signing its own anti-forgery tokens. It's dangerous the moment you share the secret with verifiers, because each verifier is now also an issuer. VaultPay's `vp-auth` shared one HS256 secret with 20 services. Any compromised service, any leaked `appsettings.json`, any developer laptop could mint a token for any user with any role.

**RS256 and ES256 are asymmetric.** Microsoft Entra ID signs with a private key that never leaves Microsoft. Your API verifies with the matching public key, which is published to the world. A leaked public key is not a leak. Entra ID signs access and ID tokens with **RS256**.

ES256 signatures and keys are much smaller than RSA ones (a 64-byte signature against 256 bytes for RSA-2048), which matters on mobile and in headers. RS256 is still the most widely supported. Either is a sound choice for your *own* issuer, if you ever have to run one.

**The everyday analogy:** HS256 is an office rubber stamp, copied and sent to all 20 branches so they can compare stamps. Now every branch can stamp anything. RS256 is the director's signet ring: only the director has it, but anyone can compare a seal with the published photograph of the ring.

**A worked example: who could mint a `vp-auth` token?** Count the places the HS256 secret lived: 20 services' `appsettings.json`, their 20 Git histories, every deployment pipeline that set them, every developer laptop with a local copy, and two wiki pages. One leak from any of those, and the holder can write a token for any user, any role, any lifetime. After the move to Entra ID, the count is one: Microsoft's private key, which never leaves Microsoft.

**Edge cases and exceptions:**

- **HS256 inside one process is fine.** ASP.NET Core's anti-forgery and data protection tokens are signed and checked by the same app. The danger starts when the secret is shared.
- **ES256 signatures are randomised.** Signing the same payload twice gives two different signatures, both valid. Tests that compare signature strings will fail; compare verification results instead.
- **Weak RSA keys.** A 1024-bit RSA key is too short today. Your issuer chooses the key size; for Entra ID that's Microsoft's job, for your own issuer it's yours.

> **Boundary check:** asymmetric signing protects against **forgery by verifiers**. It doesn't help if the issuer itself is tricked into minting a token for the wrong user, or if the private key leaks. It also doesn't make tokens secret: an RS256 token is as readable as an HS256 one.

> **Auditor's view:** A QSA reviewing PCI DSS requirement 8 (identify users and authenticate access) will ask who can create an authentication credential for a privileged user. "Every one of our 20 microservices, and anyone who has ever read their config" fails that question on the spot.

### When the token chooses the lock: `alg: none` and key confusion

Here is the uncomfortable fact behind a decade of JWT vulnerabilities: the header that says *how to check* the token is part of the token, and the token is written by whoever sends it. A validator that obeys the header lets the attacker pick the lock.

**Attack 1: `alg: none`.** RFC 7519 defines "unsecured JWTs" with `alg` set to `none` and an empty signature. A library that honours whatever `alg` it is given will accept `{"alg":"none"}` plus any payload plus an empty signature. That is what Monday's tester did.

**Attack 2: key confusion (RS256 to HS256).** The API expects RS256 and has the issuer's *public* key. The attacker sets `alg` to `HS256` and signs the forged token with HMAC, using the **public key bytes as the HMAC secret**. A naive library sees `HS256`, reaches for "the key" it was configured with (the public key) and runs HMAC. The signature matches. The attacker never needed a secret, because the public key is public.

**Attack 3: header-supplied keys.** The `jku` (JWK Set URL), `x5u` (certificate URL) and embedded `jwk` header parameters let a token say "verify me with *this* key". If the validator follows them, the attacker hosts their own key and signs with it.

**Attack 4: `kid` injection.** `kid` is just a string. If your code uses it to build a file path or a SQL query to find the key, `../../dev/null` or a quote character becomes an attack. Treat `kid` as an opaque lookup key into a set *you* loaded.

**Attack 5: weak HMAC secrets.** An HS256 token is an offline password-cracking target. Anyone holding one token can try billions of candidate secrets per second against it. A secret like `vaultpay-secret-2021` falls in minutes.

**Attack 6: broken signature maths.** In 2022, a bug in some Java versions' ECDSA verification (CVE-2022-21449, nicknamed "psychic signatures") accepted a signature of all zeros as valid for *any* message. Patch your runtime, and prefer well-maintained libraries over hand-written crypto.

```mermaid
sequenceDiagram
    autonumber
    actor X as Attacker
    participant API as Naive API
    participant V as Strict API
    Note over X: Takes a real token, edits the payload, swaps the header
    X->>API: GET /reports/merchant-summary with Bearer header alg none, payload merchant m-0002, empty signature
    API->>API: reads alg from header, alg is none, skips signature
    API-->>X: 200 OK with Merchant B summary
    X->>API: same payload, header alg HS256, HMAC signed using the public RSA key as secret
    API->>API: reads alg HS256, uses configured key bytes as HMAC secret, match
    API-->>X: 200 OK again
    X->>V: same two forged tokens
    V->>V: allowed algorithms are RS256 only, key chosen by kid from the issuer JWKS
    V-->>X: 401 with WWW-Authenticate Bearer error invalid_token
```

> **Attacker's view:** "I never attack the cryptography. I attack the *decision about which cryptography to use*. If your validator reads `alg` from my token and believes it, I choose `none`. If it lets me point at a key, I point at mine. If it uses one variable called `key` for both HMAC and RSA, I give it the public key as a password."

The fix is the same for all six: **the validator decides, the token doesn't.**

- Pin the accepted algorithms (`RS256` for Entra ID), and reject `none` always.
- Take keys only from a key set *you* fetched from a URL *you* configured: the issuer's JWKS endpoint, found through its discovery document.
- Ignore `jku`, `x5u` and embedded `jwk` headers.
- Look up `kid` only in that key set.
- Use a maintained library (`Microsoft.IdentityModel.JsonWebTokens` in .NET) and keep it patched.

RFC 8725, *JSON Web Token Best Current Practices*, lists these attacks and the defences in eight pages. It's worth reading once.

**The everyday analogy:** an exam where the student writes the name of the examiner on the front, and the school sends the paper to whoever's named. The student names their friend, or "nobody". The fix isn't a cleverer examiner; it's the school choosing who marks.

> **Boundary check:** pinning algorithms and keys stops **forged** tokens. It doesn't stop a **genuine** token being used where it shouldn't be: a valid Graph token, a valid token from another tenant, or a valid token stolen from a log. Those need the `aud`, `iss` and `tid` checks and short lifetimes.

**Edge cases and exceptions:**

- **Several issuers, several algorithms.** An API that trusts Entra ID (RS256) and a partner issuer (ES256) must tie each algorithm to its issuer's keys. A single global allow list of both lets key confusion back in.
- **A library upgrade changes defaults.** Some libraries have changed which algorithms they allow by default over the years. Pin the list in your own config so an upgrade can't widen it.
- **The `crit` header.** A token can mark header parameters as critical, meaning "reject me if you don't understand this". A validator that ignores `crit` may accept a token whose issuer meant it to fail. Maintained libraries handle it.

> **Mini-challenge:** spot the bug. A service validates partner tokens like this: `IssuerSigningKey = new SymmetricSecurityKey(partnerPublicKeyPemBytes)`, with `ValidAlgorithms` left unset. What does an attacker send?
>
> <details><summary>Answer</summary>
>
> An HS256 token, HMAC-signed with the partner's public key bytes as the secret. The service has wrapped a **public** key as a **symmetric** key, and with no algorithm allow list it accepts HS256. That's attack 2, key confusion, built by hand. Fix: load the public key as an RSA or EC key, and pin `ValidAlgorithms` to the partner's algorithm.
>
> </details>

### JWKS: where the public keys live, and how they rotate

**The everyday analogy:** a bank publishes specimen signatures of its officers. When a new officer joins, their specimen goes into the book **before** they sign anything, so a teller who checks the book each morning is never surprised. A teller who photocopied one page last year rejects the new officer's first cheque.

How does your API get Entra ID's public key, and what happens when Microsoft changes it?

1. Your API knows one thing: the **authority**, `https://login.microsoftonline.com/<tenant-id>/v2.0`.
2. It fetches the **OpenID Connect discovery document** at `<authority>/.well-known/openid-configuration`. That JSON lists the `issuer`, the `authorization_endpoint`, the `token_endpoint` and the `jwks_uri`.
3. It fetches the **JWK Set** (RFC 7517) from `jwks_uri`, today `https://login.microsoftonline.com/<tenant-id>/discovery/v2.0/keys`. That is a list of public keys, each with a `kid`.
4. For each token, it reads `kid` from the header and picks the matching key from the cached set.

A JWKS response looks like this (shortened):

```json
{
  "keys": [
    {
      "kty": "RSA",
      "use": "sig",
      "kid": "MnC_VZcATfM5pOYiJHMba9goEKY",
      "n": "vIqz-4-ER_vNWLON9yv8hIYV737JQ6rCl6X...",
      "e": "AQAB",
      "x5c": ["MIIDBTCCAe2gAwIBAgIQN33ROaIJ6bJBWDCxtmJEbjANBgkqhkiG9w0BAQsFADAt..."]
    },
    {
      "kty": "RSA",
      "use": "sig",
      "kid": "L1KfKFI_jnXbwWc22xZxw1sUHH0",
      "n": "uZFh5aH0P3sPq5tq...",
      "e": "AQAB"
    }
  ]
}
```

**Key rotation.** Microsoft rolls Entra ID's signing keys periodically, and can roll them immediately in an emergency. The new key appears in the JWKS *before* it is used to sign, so a validator that refreshes its cache regularly never notices. A validator that pinned one key, or one certificate, in its config breaks on the day of the roll. Microsoft's guidance is blunt: don't hard-code keys, use the metadata. Apps with their own custom signing keys (for example some claims-mapping setups) need `?appid=<client-id>` on the keys URL to get the right set; check the current docs if you use claims mapping.

The caching rules a good validator follows:

- Cache the key set, and refresh it on a schedule. In `Microsoft.IdentityModel`, the `ConfigurationManager` refreshes the metadata automatically, by default about twice a day.
- If a token arrives with a `kid` you don't have, refresh **once**, then retry. That handles the emergency roll.
- Rate-limit those forced refreshes (for example, at most once every five minutes), or an attacker can send tokens with random `kid` values and turn your API into a denial-of-service cannon pointed at the identity provider.
- If the refresh fails, keep the last known good keys rather than failing closed for everyone.

**A worked example: a key roll, minute by minute.** Times are illustrative. At day 0 the JWKS gains `kid C` alongside A and B. VaultPay's APIs pick it up at their next 12-hourly refresh, though nothing is signed with C yet. At day 7, Entra starts signing with C. Every API already has it, so nobody notices. An API that started from a container image built with a pinned key A fails every request signed with C, which is the 02:00 Sunday war story below.

**Edge cases and exceptions:**

- **Cold start during an identity-provider blip.** A brand-new instance has no last known good keys. It can't validate anything until discovery works. Keep a health check that reports "not ready" until keys are loaded, so the load balancer doesn't send it traffic.
- **More than one issuer.** Workforce and External ID tenants have different discovery documents and key sets. Look up `kid` only in the set belonging to the token's validated issuer.
- **Apps with custom signing keys.** Claims mapping can mean tokens for your app are signed with an app-specific key, so the default keys URL won't have it. That's the `?appid=` case above.

> **Boundary check:** JWKS tells you which keys the issuer **publishes**, not whether a key was compromised. If a signing key leaks, the issuer must remove it from the set, and your cache keeps trusting it until the next refresh. That's one more reason for short token lifetimes.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant API as Invoices API
    participant K as Key cache in API
    participant E as Microsoft Entra ID
    API->>E: GET /tenant-id/v2.0/.well-known/openid-configuration at startup
    E-->>API: 200 JSON with issuer, jwks_uri
    API->>E: GET /tenant-id/discovery/v2.0/keys
    E-->>API: 200 JWKS with kid A and kid B
    API->>K: store keys, refresh every 12 hours
    C->>API: GET /invoices with Bearer token signed by kid A
    API->>K: lookup kid A
    K-->>API: RSA public key A
    API-->>C: 200 OK
    Note over E: Microsoft rolls keys, new tokens signed with kid C
    C->>API: GET /invoices with Bearer token signed by kid C
    API->>K: lookup kid C
    K-->>API: not found
    API->>E: GET keys, forced refresh, at most once per 5 minutes
    E-->>API: 200 JWKS with kid B and kid C
    API->>K: replace key set
    API-->>C: 200 OK
```

> **Try this yourself:** Open `https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration` in a browser. Find `jwks_uri` and open it. Count the keys and note their `kid` values. Then decode any Entra token you own (in a local tool, never a website, for real tokens) and find which `kid` signed it.

### The validation order, step by step

**The everyday analogy:** a border officer checks that the passport is genuine before reading the visa inside it. Reading the visa first, and believing it, is exactly what the reporting endpoint did.

Here is the order VaultPay now uses in every API. A maintained library does all of it for you. You still need to know it, so you can configure the library correctly and review code that doesn't use one.

1. **Is it a well-formed JWS?** Three base64url parts, valid JSON header and payload. Reject JWE if you don't expect it, and reject anything with more or fewer parts.
2. **Is `alg` on the allow list?** `RS256` for Entra ID. Never `none`. Never an HMAC algorithm when you expect RSA.
3. **Is `typ` what you expect?** For RFC 9068-style access tokens, `at+jwt`. Entra ID access tokens use `JWT`, so for them this check adds little; check your issuer's docs.
4. **Find the key by `kid`** in the JWKS you fetched from your configured issuer. Unknown `kid`: one rate-limited refresh, then reject.
5. **Verify the signature.** Only now is any claim trustworthy. Everything before this step reads attacker-controlled data, so it must only *select*, never *decide*.
6. **`iss`** equals the issuer you trust, exactly. For a single-tenant API, that's one string. For multi-tenant, it's a pattern that must match the token's own `tid` (Chapter 3 covers this in [Entra ID and authorisation models](#sec-entra-authz)).
7. **`aud`** equals your API's client ID or App ID URI. A valid token for *another* API is not a token for you.
8. **`exp` and `nbf`** with a small clock skew, a few minutes at most.
9. **`tid`** is a tenant you serve. For VaultPay's staff APIs, only VaultPay's workforce tenant.
10. **Token kind.** Is this a user token or an app-only token, and is that kind allowed here? Use `idtyp` (an optional claim you enable) or the presence of `scp`.
11. **`scp` or `roles`** contain what this endpoint requires: `scp` for delegated calls, `roles` for app-only calls and app-role checks.
12. **Then, and only then, fine-grained authorisation** against your data: does `oid` in `tid` own invoice 10442?

```mermaid
flowchart TD
    S["Bearer token arrives"] --> F{"Three base64url parts<br/>and valid JSON?"}
    F -->|"no"| R["Reject with 401"]
    F -->|"yes"| AL{"alg on the allow list,<br/>never none?"}
    AL -->|"no"| R
    AL -->|"yes"| KD{"kid found in the<br/>trusted JWKS?"}
    KD -->|"no, after one refresh"| R
    KD -->|"yes"| SG{"Signature valid?"}
    SG -->|"no"| R
    SG -->|"yes"| IA{"iss, aud, exp, nbf<br/>and tid all valid?"}
    IA -->|"no"| R
    IA -->|"yes"| SC{"Required scope<br/>or role present?"}
    SC -->|"no"| FB["Reject with 403"]
    SC -->|"yes"| OK["Hand claims to<br/>resource-level checks"]
```

> **Watch out!** The most common real-world mistake is not a missing signature check. It's a missing **audience** check. Microsoft Entra ID will happily issue VaultPay's Angular SPA a token for Microsoft Graph. If the invoices API checks the signature and issuer but not `aud`, that Graph token works on the invoices API too. Every token in the tenant becomes a key to every API.

**A worked example: where each bad token dies.**

| Token | Rejected at | Response |
|---|---|---|
| Monday's edited payload, original HS256 signature | Step 2: HS256 isn't on the allow list | 401 |
| Monday's `alg: none` token | Step 2 | 401 |
| A token signed with the tester's own RSA key | Step 4: `kid` not in Entra's JWKS, even after one refresh | 401 |
| A genuine Graph token from the same user | Step 7: wrong `aud` | 401 |
| A genuine invoices token from a different Entra tenant | Step 6: wrong `iss` | 401 |
| A genuine token with `Invoices.Read`, calling `POST /invoices` | Step 11 | 403 |
| A genuine token, Merchant B's invoice ID | Step 12 | 404 |

> **Boundary check:** the order protects you only if every step runs on every request. A cache of "already validated tokens" keyed on the token string is fine; one keyed on `sub` isn't, because a forged token with the same `sub` would hit the cache and skip the signature.

**Edge cases and exceptions:**

- **Steps 1 to 4 read attacker data.** That's allowed only to **select** an algorithm and key from your own lists. Logging the raw header is fine; branching on its contents to find a key elsewhere isn't.
- **Clock skew both ways.** `nbf` in the future by 30 seconds is normal between servers; by an hour, it's a broken clock or a crafted token.
- **The error message.** Return the same `invalid_token` for every failure from steps 1 to 9. Telling a caller "wrong audience" helps an attacker find tokens that nearly work.

> **Mini-challenge:** VaultPay's payouts API validates the signature, `iss`, `aud` and `exp`. It authorises with `[Authorize(Roles = "Payouts.Approve")]`. Revati notices that a background job's app-only token, which has `Payouts.Approve` as an application permission, can approve payouts "as" any user ID passed in the request body. What's missing?

<details><summary>Answer</summary>

The API doesn't distinguish **app-only** tokens from **delegated** user tokens. `roles` carries both app roles assigned to users and application permissions granted to apps, so the attribute accepts both. Decide per endpoint which token kinds are allowed: for "a human approves this payout", require a delegated token (check `scp` exists, or `idtyp` is `user`) and take the user from `oid`, never from the body. If a job genuinely needs to act on behalf of users, model that explicitly with its own permission and an audit trail, not by sharing the human permission.

</details>

### Access tokens, ID tokens and refresh tokens

OpenID Connect and OAuth hand out three kinds of token. Each has one audience, and each is used in one place. Mixing them up is a design bug.

**The everyday analogy:** a train journey. The ID token is the receipt in your pocket: it tells **you** what you bought. The access token is the ticket the barrier reads: it's for the gate, not for you to interpret. The refresh token is the season-ticket card you only ever show at the ticket office to get new tickets. Show the receipt at the barrier and a good barrier refuses it; show the season card to a stranger and they can print tickets for weeks.

| | ID token | Access token | Refresh token |
|---|---|---|---|
| Defined by | OpenID Connect Core | OAuth 2.0 (RFC 6749) | OAuth 2.0 (RFC 6749) |
| Audience | The **client app** (`aud` = client ID) | The **API** (`aud` = API ID) | The **authorisation server** |
| Purpose | "Who signed in, and how" | "This caller may do X at this API" | "Give me new tokens without bothering the user" |
| Format in Entra ID | JWT, always | JWT for your APIs; treat as opaque in the client | Opaque. Never parse it. |
| Default lifetime in Entra ID | About 1 hour | 60 to 90 minutes, randomised; longer for CAE-capable clients | Up to 90 days for most clients, 24 hours for SPAs. Check the current docs. |
| Sent to | Nobody. The client reads it. | The API, in `Authorization: Bearer` | Only the token endpoint |
| Who validates | The client | The API | The authorisation server |

Three rules fall out of this table.

1. **Never send an ID token to an API as a credential.** Its audience is the client, not the API. An API that accepts ID tokens accepts any token minted for any app in the tenant that the user signed in to.
2. **Clients must treat access tokens as opaque.** A client that parses access tokens breaks when the issuer changes format. Microsoft Graph access tokens, for example, are not meant to be validated by anyone but Graph. Ask the API, or use the ID token, for "who is signed in".
3. **Refresh tokens are the crown jewels.** A refresh token can mint fresh access tokens for weeks. Where it is stored decides most of your architecture, which is why [Chapter 2](#sec-oauth-flows) spends so long on the browser.

**A worked example: a day in Sonal's mobile app.** At 08:00 a merchant's employee signs in. The app reads the ID token to show their name, keeps the refresh token in the device's secure storage, and sends the access token to the receipts API. At about 09:15 the API answers 401 because the token expired; the app redeems the refresh token, gets a new access token and a **new** refresh token, and retries. The user never sees it. At 17:30 the employee leaves the company, the leaver runbook revokes their sessions, and the app's next refresh fails, so it signs them out.

**Edge cases and exceptions:**

- **Two refreshes race.** Two app threads redeem the same refresh token at once. With rotation, one may get an error, and a naive app signs the user out. Serialise refreshes in the client.
- **The ID token expires while the session doesn't.** The ID token's expiry isn't the session's. Don't sign users out when it lapses; the refresh flow handles it.
- **A "who am I" call with the ID token.** Teams send the ID token to their own API "just for the name". It works until someone copies the pattern to a sensitive endpoint. Give the API a scoped access token, even for trivial calls.

> **Boundary check:** short access tokens only help if the refresh token is guarded. A refresh token stolen from a browser's storage keeps minting fresh access tokens, so its location matters more than the access token's lifetime.

```mermaid
mindmap
  root((Tokens))
    ID token
      Audience is the client app
      Proves who signed in
      nonce binds it to the request
      Never sent to APIs
    Access token
      Audience is one API
      scp for delegated calls
      roles for app permissions
      Short lived
      Bearer unless sender constrained
    Refresh token
      Audience is the token endpoint
      Opaque to everyone else
      Long lived
      Rotated on use
      Revoked on sign out and leavers
```

### The JWT access-token profile: RFC 9068

For years, "a JWT access token" meant whatever each vendor decided. **RFC 9068** (October 2021) standardises it. Under that profile, an access token:

- has `typ: at+jwt` in the header, so it can't be confused with an ID token (which never has that type);
- carries `iss`, `exp`, `aud`, `sub`, `client_id`, `iat` and `jti`;
- carries authorisation in `scope`, and optionally `groups`, `roles` and `entitlements`;
- must be validated with the steps you just learnt, plus the `typ` check.

Microsoft Entra ID predates the RFC and doesn't follow it exactly: it uses `typ: JWT`, `scp` instead of `scope`, and `azp` or `appid` instead of `client_id`. Libraries such as Microsoft.Identity.Web understand Entra's shape. If you write a validator that must accept tokens from several issuers, treat RFC 9068 as the target and map each issuer to it, and check the current docs for each issuer's exact claim names.

**In plain English:** RFC 9068 is a common shape for access tokens, so an API can validate tokens from different vendors the same way. Think of it as a standard shipping label: the carrier still decides what's in the box, but every depot can read the label.

> **Boundary check:** a standard shape doesn't make tokens interchangeable. Each issuer still has its own keys, issuer string and audience, and an API that trusts two issuers needs a separate trust entry for each.

> **Aha!** The `typ: at+jwt` check exists to stop **token substitution**: an attacker presenting an ID token where an access token is expected. Where your issuer doesn't set it, the `aud` check does the same job, as long as your API's ID is never also a client ID that receives ID tokens.

### Opaque tokens and introspection

Not every access token is a JWT. An **opaque token** is a random reference, like a session ID, that means nothing on its own. The API asks the authorisation server what it means, using **token introspection** (RFC 7662).

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant API as Resource API
    participant AS as Authorisation server
    C->>API: GET /invoices/10442 with Authorization Bearer 2YotnFZFEjr1zCsicMWpAA
    API->>AS: POST /introspect with token=2YotnFZFEjr1zCsicMWpAA, API client credentials
    AS-->>API: 200 JSON active true, sub usr-102, scope invoices.read, exp 1796384500, client_id spa
    API->>API: check active, scope, then ownership of invoice 10442
    API-->>C: 200 invoice
    Note over AS: Admin revokes the session
    C->>API: GET /invoices/8813 with the same token
    API->>AS: POST /introspect with the same token
    AS-->>API: 200 JSON active false
    API-->>C: 401 with WWW-Authenticate Bearer error invalid_token
```

| | JWT access token | Opaque token with introspection |
|---|---|---|
| Revocation | Waits for `exp` | Immediate: the next introspection says `active: false` |
| Latency and load | Validate locally | A network call per request, or per cache period |
| Privacy | Claims readable by the client and any proxy | Nothing to read |
| Availability | API works if the IdP is briefly down | API depends on the introspection endpoint |

A popular middle path is the **phantom token** pattern: the internet-facing client gets an opaque token, and the API gateway introspects it once and forwards a short-lived JWT to the internal services. The outside world sees nothing, and the inside world validates locally.

**The everyday analogy:** a gift card. The card itself says nothing about its balance; the till asks the card company every time. That's slower than cash, but the company can cancel a lost card instantly.

**A worked example: what introspection would cost VaultPay.** Numbers are illustrative. One merchant page load fans out to about five internal calls. If each service introspects, that's five network calls to the authorisation server per page, at a few milliseconds each, and the authorisation server now carries every service's traffic. Introspect once at the gateway (the phantom token pattern) and it's one call per page, with the internal JWT living a minute or two.

**Edge cases and exceptions:**

- **You cache introspection results.** Every cache second is a second a revoked token still works. A 60-second cache brings back a 60-second window; choose it on purpose.
- **The authorisation server is down.** With pure introspection, every API is down too. Decide in advance whether a short cache may serve during an outage.

Microsoft Entra ID issues JWT access tokens for your APIs and doesn't offer a public introspection endpoint for them. If you need opaque tokens on the outside, the gateway or a BFF does the swapping. VaultPay doesn't need this today: short-lived Entra JWTs plus a BFF for the browser give it most of the benefit.

### Revocation: the hard truth about self-contained tokens

A self-contained token is a promise the issuer made *in the past*. The API checks the promise, not the present. If the user is fired, the password is reset or the laptop is stolen one minute after the token was issued, the token is still valid until `exp`.

There is no single fix. There's a layered set of controls, and you choose how many layers the risk deserves.

**Layer 1: short access-token lifetimes.** Entra ID access tokens last 60 to 90 minutes by default. That's the worst-case window for a stolen access token without other controls. VaultPay's `vp-auth` tokens lasted 30 days: a window about 480 times longer than the 90-minute worst case.

**Layer 2: refresh-token control.** Short access tokens are only useful if refresh is controlled. Entra ID refresh tokens replace themselves on every use, and you can revoke all of a user's refresh tokens and session cookies at once. Microsoft Graph's `revokeSignInSessions` does that. Disabling an account, resetting a password and some risk events also invalidate them. After revocation, the next refresh fails, so a stolen *access* token dies within its lifetime and nothing new can be minted.

**Layer 3: Continuous Access Evaluation (CAE).** CAE lets an API that *speaks* CAE reject a token before `exp` when a critical event happens. The critical events are a user disabled or deleted, a password change or reset, MFA enabled, refresh tokens revoked, and high user risk. Microsoft's own resource providers, Exchange Online, SharePoint Online and Teams, plus Microsoft Graph for Conditional Access sync, implement it. Because the API can now reject tokens early, Entra ID issues CAE-capable clients **longer** tokens, up to 28 hours. Event propagation can take up to 15 minutes, while IP-based location enforcement is applied instantly. Only IP-based named locations are supported, and guests aren't. Using CAE-style revocation in *your own* APIs is a narrower story with more moving parts; check the current docs before you promise it to an auditor.

**Layer 4: your own deny list.** For very high-risk actions, keep a small deny list keyed on `oid` (user revoked at time T, so reject tokens with `iat` before T) or on `jti`. It's a lookup per request, so keep it tiny, in memory and pushed by events, not polled.

**Layer 5: step-up for dangerous operations.** Don't rely on a token issued an hour ago to approve a £50,000 payout. Require fresh authentication, such as a recent MFA, for that one operation. In Entra ID, that's a Conditional Access **authentication context** plus a claims challenge, covered in [Chapter 3](#sec-entra-authz).

```mermaid
stateDiagram-v2
    [*] --> Issued: user signs in, tokens minted
    Issued --> Active: client presents access token
    Active --> Active: API validates, request served
    Active --> Expired: exp passes
    Expired --> Refreshed: client redeems refresh token
    Refreshed --> Active: new access token, refresh token rotated
    Active --> Revoked: leaver, password reset or risk event
    Revoked --> Rejected: CAE-aware API or deny list says no
    Revoked --> Expired: API without CAE serves until exp
    Expired --> Rejected: refresh fails because sessions were revoked
    Rejected --> [*]
```

**The everyday analogy:** a hotel can deactivate a lost key card at reception, but only doors that are online hear about it. An offline door keeps opening until the card's built-in expiry. Revocation layers are about how many of your doors are online, and how soon cards expire.

Notice the path `Revoked --> Expired`. That is the honest window: an API that doesn't speak CAE and keeps no deny list keeps serving a revoked user until the access token expires. Your job is to make that window short enough that the risk register can carry it, and to write the number down.

**A worked example: the leaver, after the fix.** Times are illustrative. At 17:00 the account is disabled and `revokeSignInSessions` runs. At 17:00 an access token issued at 16:50 still has up to 80 minutes left.

| Resource | When the leaver's access really stops |
|---|---|
| Microsoft Graph (CAE-aware) | Within minutes of the critical event, up to 15 |
| VaultPay's own APIs, no CAE | When the access token expires: by about 18:20 at worst |
| The payout approval endpoint, which needs sign-in within 10 minutes | At once: the step-up fails |
| Anything that needs a new token | At once: the refresh is refused |

**Edge cases and exceptions:**

- **Revocation runs late.** The window starts when the runbook runs, not when the person leaves. A leaver ticket raised on Monday for a Friday departure adds three days. Automate it from the HR system.
- **Tokens cached in other services.** A service that caches a user's token for downstream calls keeps using it until it expires. Short caches, and the same expiry rule.
- **Service principals leave too.** A retired app's client secret or certificate also needs revoking; its app-only tokens follow the same lifetime rules.

> **Mini-challenge:** Mukund proposes cutting the access-token lifetime to 5 minutes for every VaultPay API, to shrink the leaver window. What does that cost, and what would you suggest instead?
>
> <details><summary>Answer</summary>
>
> Every client refreshes about 12 to 18 times more often, which multiplies load on the token endpoint and makes every brief Entra hiccup visible to users. It also doesn't protect the riskiest actions any better than step-up does. Configurable lifetimes also have their own limits and rules in Entra; check the current docs. Better: keep the default lifetime, revoke sessions immediately in the leaver runbook, require recent authentication for payouts and approvals, and keep a tiny deny list for the handful of admin APIs. Then write the resulting worst case into the control description.
>
> </details>

Here is the CAE dance with a CAE-aware resource such as Microsoft Graph:

```mermaid
sequenceDiagram
    autonumber
    participant App as Client app, CAE capable
    participant E as Microsoft Entra ID
    participant R as CAE-aware resource
    App->>E: POST /tenant-id/oauth2/v2.0/token with claims xms_cc cp1
    E-->>App: 200 access token, 28 hour lifetime, CAE enabled
    App->>R: GET /v1.0/me/messages with Bearer token
    R-->>App: 200 OK
    Note over E,R: Admin disables the user, critical event sent to the resource
    App->>R: GET /v1.0/me/messages with the same token
    R-->>App: 401 with WWW-Authenticate Bearer error insufficient_claims and a claims challenge
    App->>E: POST /token with the claims challenge
    E-->>App: 400 invalid_grant, user disabled
    App->>App: clear cache, show signed out
```

> **Auditor's view:** "Access removed promptly on termination" is tested by sampling leavers and checking the last successful access against the leaver time. With Entra tokens, session revocation in the leaver runbook and access tokens of about an hour, VaultPay can show a worst case of about 90 minutes for its own APIs, minutes for CAE-aware Microsoft resources, and zero new tokens after revocation. Write that number in the control description, so the auditor tests the control you actually have.

### Sender-constrained tokens: DPoP and mTLS

Every token so far is a **bearer** token. Like cash, whoever holds it can spend it. The token pasted into a support ticket worked for a stranger because nothing tied it to its rightful holder.

A **sender-constrained** token is more like a cheque made out to a name: the API checks that the person presenting it can prove they are that name. There are two standard ways.

**Mutual TLS-bound tokens (RFC 8705).** The client authenticates to the token endpoint with a TLS client certificate. The access token carries a hash of that certificate in a `cnf` (confirmation) claim. The API checks that the TLS connection presenting the token uses the same certificate. Strong, but it needs client certificates everywhere and TLS that terminates where you can see the certificate, which is awkward behind CDNs and gateways.

**DPoP, Demonstrating Proof of Possession (RFC 9449, September 2023).** The client generates its own key pair, often a non-exportable key in the browser or the device's secure hardware. With every request, it sends a short-lived **DPoP proof**: a small JWT signed with its private key, naming the HTTP method and URL and including a hash of the access token. The authorisation server binds the access token to the public key's thumbprint (`cnf.jkt`). A thief who steals the access token has no private key, so can't make a valid proof.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client with key pair
    participant AS as Authorisation server
    participant API as Resource API
    C->>C: generate key pair, private key non-exportable
    C->>AS: POST /token with DPoP header proof signed by private key, htm POST, htu token URL, jti, iat
    AS->>AS: verify proof, bind token to key thumbprint in cnf.jkt
    AS-->>C: 200 access_token, token_type DPoP
    C->>API: GET /payouts/77 with Authorization DPoP eyJ... and DPoP header proof with htm GET, htu payouts URL, ath hash of token
    API->>API: verify token, verify proof signature with the jwk in the proof header
    API->>API: thumbprint of that jwk equals cnf.jkt, htm and htu match, jti unseen, iat recent
    API-->>C: 200 OK
    Note over C,API: A thief replays the access token without the private key
    API-->>C: 401 with WWW-Authenticate DPoP error invalid_dpop_proof
```

A DPoP proof header and payload look like this:

```json
{ "typ": "dpop+jwt", "alg": "ES256",
  "jwk": { "kty": "EC", "crv": "P-256", "x": "l8tFrhx-34tV3hRICRDY9zCkDlpBhF42UQUfWVAWBFs", "y": "9VE4jf_Ok_o64zbTTlcuNJajHmt6v9TDVrU0CdvGRDA" } }
```

```json
{ "jti": "e1j3V_bKic8-LAEB", "htm": "GET", "htu": "https://api.vaultpay.example/payouts/77",
  "iat": 1796380123, "ath": "fUHyO2r2Z3DZ53EsNrWBb0xWXoaNy59IiKCAqksmQEo" }
```

RFC 9700, the OAuth 2.0 Security Best Current Practice, encourages sender-constrained tokens, especially for refresh tokens held by public clients.

**What about Entra ID?** Microsoft has its own proof-of-possession mechanisms: signed-HTTP-request PoP tokens for some MSAL scenarios, and **token protection** in Conditional Access, which binds sign-in session tokens to a device for supported clients. Support for standard RFC 9449 DPoP access tokens for your own APIs is a different matter, and it changes; check the current docs before you design around it. For VaultPay this means a practical order: short lifetimes and session revocation now, token protection for staff devices where supported, and DPoP if and when the platform supports it for VaultPay's APIs.

> **Watch out!** DPoP protects against **token theft and replay**. It does not protect against an attacker who runs code *inside* your client, such as XSS in the SPA, because that code can ask the client to sign proofs for it. DPoP shrinks the stolen-token window to "while the attacker is on the page". It doesn't replace XSS defences or the BFF.

**A worked example: the support ticket, replayed under DPoP.** Back to week 1: an engineer pastes a full `Authorization` header into a ticket, and a stranger tries it from a residential IP. With a DPoP-bound token, the stranger has the token but not the private key on the engineer's laptop. They can't make a proof whose key thumbprint matches `cnf.jkt`, so the first request returns 401 `invalid_dpop_proof`. The same paste with a bearer token works until `exp`.

**Edge cases and exceptions:**

- **Proofs are replayable for a short while.** The API must remember each proof's `jti` for its acceptance window, across **all** instances, or one captured proof can be reused. Servers can also issue a nonce to make proofs fresh.
- **Proxies rewrite the URL.** `htu` must match the URL the client called. A gateway that changes the host or path makes valid proofs fail; compare against the external URL.
- **Clock skew on `iat`.** Mobile devices with wrong clocks produce proofs that look stale. Server-issued nonces avoid relying on the client's clock.

> **Boundary check:** sender-constraining helps where tokens leak **at rest or in transit**: logs, tickets, proxies. It does nothing against code running in the client, and it adds key management to every client. Use it for long-lived and high-value tokens first.

```mermaid
quadrantChart
    title Token designs by theft impact and revocation speed
    x-axis Slow to revoke --> Fast to revoke
    y-axis Low theft impact --> High theft impact
    quadrant-1 Fast but dangerous if stolen
    quadrant-2 Worst case
    quadrant-3 Slow but low impact
    quadrant-4 Best place to be
    vp-auth 30 day HS256: [0.05, 0.95]
    Entra access token 1 hour: [0.45, 0.55]
    Entra token plus CAE: [0.8, 0.5]
    Opaque token with introspection: [0.9, 0.45]
    DPoP bound token: [0.5, 0.2]
    BFF session cookie: [0.85, 0.25]
```

## Boundaries, trade-offs and traps

### When to use it

- **Self-contained JWT access tokens** when many APIs, or many instances of one API, must validate the same caller without calling home on every request. That's VaultPay's 20 microservices behind Azure API Management.
- **Asymmetric signing (RS256 or ES256)** whenever the verifier is not the issuer. Always, for anything that crosses a service boundary.
- **Server-side sessions** for a browser talking to its own backend. This includes the BFF, where the browser gets a cookie and the BFF holds the tokens.
- **Opaque tokens with introspection** when you must revoke instantly and can afford a network hop, or when the token passes through parties who mustn't read claims.
- **CAE** for Microsoft resources and CAE-capable clients when leaver and risk revocation must be near-instant. The compliance trigger is "timely removal of access" in SOC 2 and PCI DSS.
- **Sender-constrained tokens** for high-value, long-lived credentials: refresh tokens in public clients, payment initiation, admin APIs.

### When NOT to use it

- **Don't run your own token issuer** unless identity *is* your product. VaultPay's `vp-auth` was four years of accidental complexity. Microsoft Entra ID, and Entra External ID for customers, already does this with audited key management.
- **Don't use HS256 across services.** It's acceptable only when the signer and the verifier are the same process.
- **Don't use JWE to compensate for over-stuffed tokens.** Remove the sensitive claim instead.
- **Don't bolt on mTLS-bound tokens** for internal Azure service-to-service calls where a managed identity already proves who the caller is. You'd be running a private PKI to solve a problem the platform solved. See [Chapter 4](#sec-managed-identity).
- **Don't build a deny list of every token.** At that point you've rebuilt sessions with extra steps. Deny lists are for the small, high-risk exceptions.
- **Don't validate tokens that aren't for you.** A client app shouldn't validate Graph tokens, and an API shouldn't accept tokens whose audience is something else.

### Hard boundaries and security traps

**Token replay.** A bearer token works for anyone who holds it, wherever it ends up: in a log line, a ticket, a browser extension or a proxy's debug dump. Defences: never log `Authorization` headers (redact them in Application Insights and APIM diagnostics), keep lifetimes short, and use sender-constrained tokens where available.

**XSS vs CSRF.** These two point in opposite directions, and teams fix one by opening the other.

- Tokens in `localStorage` are **immune to CSRF** (the browser never attaches them automatically) but **fully exposed to XSS**: any script on the page can read and exfiltrate them.
- Tokens in `HttpOnly` cookies are **invisible to XSS** (script can't read them) but **exposed to CSRF** (the browser attaches them to cross-site requests), so you need `SameSite` and an anti-forgery check.

Cookies win because CSRF has reliable, boring defences, and XSS-driven token theft does not. [Chapter 2](#sec-oauth-flows) builds this.

**Broad RBAC in tokens.** A token that says `roles: ["Admin"]` for an API with 40 operations is one stolen token away from everything. Prefer narrow scopes per capability (`Invoices.Read`, `Payouts.Approve`), and never treat a role as a substitute for checking ownership of the object.

**Token bloat.** Every claim is sent on every request. Groups are the classic trap: Microsoft Entra ID won't put more than 200 groups into a JWT. Above that, it emits an **overage** indicator instead, and your app must call Microsoft Graph to get the list. Apps that don't handle overage silently lose permissions for exactly the users with the most access. Use **app roles** or "groups assigned to the application" instead of all security groups. Big tokens also hit header-size limits in proxies, often around 8 to 16 KB, which fail in confusing ways.

**Clock skew.** Allow a few minutes, not hours. A 24-hour skew "to stop flaky tests" turns a one-hour token into a 25-hour one.

**Multi-tenant issuer validation.** A multi-tenant API that accepts "any Entra tenant" without checking `tid` against a list of customers accepts tokens from *any* organisation in the world, including one an attacker creates for free. That's Month 1's crisis, in [Chapter 3](#sec-entra-authz).

**Logging claims.** `oid` and `tid` are fine to log. Email, name and IP addresses are personal data. Log the minimum and set retention.

### How to choose

> **One rule:** Let the identity provider issue, let a maintained library validate, keep the token short-lived and narrowly scoped, and keep any long-lived credential out of the browser. Add introspection, CAE or proof-of-possession only where the risk register names a threat that the short lifetime doesn't cover.

> **Mini-challenge:** for each, pick the token design from the flowchart below. (a) The merchant Angular SPA calling VaultPay's own backend. (b) The nightly invoice export job calling the invoices API. (c) A new admin API that must cut off a suspended staff member within a minute, and doesn't speak CAE.
>
> <details><summary>Answer</summary>
>
> (a) A session cookie, `HttpOnly` and `SameSite`, through the BFF; the browser never holds tokens. (b) A short-lived JWT from client credentials, with the app-only role `Invoices.Export.All`, ideally obtained with a managed identity ([Chapter 4](#sec-managed-identity)). (c) A short JWT plus a small deny list keyed on `oid`, pushed by an event when staff are suspended; or opaque tokens with introspection if the admin API's traffic is low enough to afford a call per request.
>
> </details>

```mermaid
flowchart TD
    Q1{"Who is the caller?"} -->|"browser to its own backend"| S1["Session cookie,<br/>HttpOnly and SameSite"]
    Q1 -->|"service or app to an API"| Q2{"Must revoke within<br/>minutes?"}
    Q2 -->|"no"| J1["Short-lived JWT,<br/>about one hour"]
    Q2 -->|"yes"| Q3{"Resource supports CAE?"}
    Q3 -->|"yes"| J2["JWT with CAE"]
    Q3 -->|"no"| Q4{"Can afford a call<br/>per request?"}
    Q4 -->|"yes"| O1["Opaque token<br/>plus introspection"]
    Q4 -->|"no"| J3["Short JWT plus<br/>small deny list"]
    J1 --> Q5{"Long-lived credential<br/>in a public client?"}
    Q5 -->|"yes"| D1["Sender-constrain it:<br/>DPoP or device binding"]
    Q5 -->|"no"| D2["Bearer is acceptable"]
```

## Templates, policies and threat models

### Template 1: the JWT validation checklist

Copy this into every API's definition of done. VaultPay's version, filled in for the invoices API:

| # | Check | VaultPay invoices API | Test that proves it |
|---|---|---|---|
| 1 | Library, not hand-written parsing | `Microsoft.Identity.Web` 4.x | Code review rule: no `Split('.')` near `Authorization` |
| 2 | Allowed algorithms | `RS256` only | Token with `alg: none` returns 401 |
| 3 | Keys from discovery | Authority `https://login.microsoftonline.com/<vaultpay-tenant>/v2.0` | Token signed by a self-generated key returns 401 |
| 4 | Header keys ignored | `jku`, `x5u`, `jwk` ignored | Token pointing `jku` at a test server returns 401 |
| 5 | Issuer | Exactly `https://login.microsoftonline.com/<vaultpay-tenant>/v2.0` | Token from another tenant returns 401 |
| 6 | Audience | The invoices API client ID | Valid Graph token returns 401 |
| 7 | Lifetime | `exp` and `nbf`, skew 2 minutes | Expired token returns 401 |
| 8 | Token version | v2.0 (`requestedAccessTokenVersion` = 2) | A v1 token's issuer fails |
| 9 | Token kind | Delegated only on merchant endpoints | App-only token on `GET /invoices` returns 403 |
| 10 | Scope or role | `Invoices.Read` for GET, `Invoices.Write` for POST | Token without the scope returns 403 |
| 11 | Resource ownership | Invoice's `merchant_id` matches the user's merchant | Another merchant's invoice ID returns 404 |
| 12 | Logging | `Authorization` header redacted everywhere | Log query for `Bearer ey` returns nothing |

### Template 2: token lifetime and revocation policy

| Token | Lifetime | Revocation path | Owner |
|---|---|---|---|
| Entra ID access token (staff APIs) | Default, 60 to 90 minutes | Session revocation stops refresh; worst case about 90 minutes | Aniket Pawar |
| Entra ID access token, CAE-capable clients to CAE-aware resources | Up to 28 hours | Critical events within 15 minutes, IP location instantly | Aniket Pawar |
| Refresh token (BFF, confidential client) | Entra default | `revokeSignInSessions` in the leaver runbook | Aniket Pawar |
| Refresh token (mobile apps) | Entra default | Same, plus app sign-out clears the broker cache | Sonal Gokhale |
| Payout approval | Requires authentication within the last 10 minutes | Step-up via authentication context | Revati Dixit |
| `vp-auth` tokens | **Retired** by week 6 | Shared secret rotated on day 1, then deleted | You |

### Template 3: STRIDE for token handling

| STRIDE | Threat to VaultPay's tokens | Control | Status |
|---|---|---|---|
| **S**poofing | Forged token via `alg: none` or key confusion | Pinned algorithms, keys from JWKS only | Fixed week 2 |
| **S**poofing | Any service mints tokens with the shared HS256 secret | Retire `vp-auth`; Entra ID signs with a private key it alone holds | In progress |
| **T**ampering | Payload edited, signature not checked | Library validation on every API, tested with forged tokens | Fixed week 2 |
| **R**epudiation | Cannot prove who approved a payout | Log `oid`, `tid`, `azp` and the correlation ID for every approval | Fixed week 3 |
| **I**nformation disclosure | Bank details carried in token payloads | Claims minimised; no personal or financial data in tokens | Fixed week 1 |
| **I**nformation disclosure | Tokens in logs, tickets and spreadsheets | Header redaction, secret scanning on tickets (Chapter 9) | Partly fixed |
| **D**enial of service | Random `kid` values force JWKS refreshes | Refresh rate-limited to once per 5 minutes, last known good keys kept | Fixed week 2 |
| **E**levation of privilege | Token for API A accepted by API B | `aud` check per API, tested | Fixed week 2 |
| **E**levation of privilege | App-only token acts as any user | Separate policies for delegated and app-only calls | Fixed week 3 |

For the full STRIDE method and a blank template, see [Chapter 6](#sec-threat-modeling).

### Template 4: the claims contract for a new API

When a team registers a new API with Aniket, they fill in this contract. It stops "we'll just put it in the token" before it starts.

```yaml
api: vaultpay-invoices
app_id_uri: api://vaultpay-invoices
access_token_version: 2
accepted_issuers:
  - https://login.microsoftonline.com/<vaultpay-workforce-tenant>/v2.0
  - https://<vaultpay-external-tenant>.ciamlogin.com/<external-tenant-id>/v2.0   # shape only, check the External ID docs
delegated_scopes:
  Invoices.Read: Read invoices for the signed-in user's merchant
  Invoices.Write: Create and edit invoices for the signed-in user's merchant
app_roles:
  Invoices.Export.All: App-only. Nightly export job. Read every merchant's invoices.
claims_used:
  - oid + tid: user key
  - scp: delegated permission checks
  - roles: app-only permission checks
  - idtyp: optional claim, user or app
claims_forbidden: [email, name, bank details, card data]
fine_grained_authorisation: merchant membership table, checked per request
max_token_size_bytes: 4096
```

## Microsoft Entra and Azure implementation

This is the code VaultPay ships in weeks 2 and 3. The target picture is simple: Microsoft Entra ID issues every token, Azure API Management does a cheap first check at the edge, and every API validates fully, because the gateway is not the only way in.

```mermaid
flowchart LR
    U["Merchant user"] --> FD["Azure Front Door"]
    FD --> APIM["Azure API Management<br/>validate-azure-ad-token"]
    APIM --> INV["Invoices API<br/>Microsoft.Identity.Web"]
    APIM --> PAY["Payouts API<br/>Microsoft.Identity.Web"]
    ENTRA["Microsoft Entra ID"] -->|"issues RS256 tokens"| U
    ENTRA -->|"JWKS public keys"| APIM
    ENTRA -->|"JWKS public keys"| INV
    ENTRA -->|"JWKS public keys"| PAY
    INV --> MON["Azure Monitor<br/>redacted logs"]
    PAY --> MON
```

> 🔗 **Deep dive:** Why the gateway check is a first filter and not the only one is covered in [the JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) and [the Gatekeeper pattern](#dp-ops-security/h-pattern-gatekeeper). For how SwiftBite's services each validate tokens, see [tokens in every service](#services-gateways/h-tokens-in-every-service) and [senior interview Q39](#services-interview-senior/h-q39-how-should-jwt-validation-work-across-many-services).

### 1. The app registration: v2 tokens, scopes and app roles

Aniket registers the invoices API in VaultPay's workforce tenant, exposes scopes and app roles, and switches it to v2.0 access tokens. The az CLI steps (shape only for the `--set` paths, check the docs):

```bash
# Create the API app registration with an App ID URI
az ad app create --display-name "vaultpay-invoices-api" \
  --identifier-uris "api://vaultpay-invoices" \
  --sign-in-audience AzureADMyOrg

APP_ID=$(az ad app list --display-name "vaultpay-invoices-api" --query "[0].appId" -o tsv)

# Ask Entra ID for v2.0 access tokens for this API (shape only - check the docs)
az ad app update --id "$APP_ID" --set api.requestedAccessTokenVersion=2

# Create the service principal so the API can be granted and assigned
az ad sp create --id "$APP_ID"

# Add the optional idtyp claim so the API can tell app-only from user tokens (shape only)
az ad app update --id "$APP_ID" \
  --optional-claims '{"accessToken":[{"name":"idtyp","essential":false}]}'
```

The scopes and app roles go into the app manifest, or into Bicep with the Microsoft Graph Bicep extension. Shape only, check the docs for the current extension version and property names:

```bicep
extension microsoftGraphV1

resource invoicesApi 'Microsoft.Graph/applications@v1.0' = {
  uniqueName: 'vaultpay-invoices-api'
  displayName: 'vaultpay-invoices-api'
  signInAudience: 'AzureADMyOrg'
  identifierUris: [ 'api://vaultpay-invoices' ]
  api: {
    requestedAccessTokenVersion: 2
    oauth2PermissionScopes: [
      {
        id: guid('vaultpay-invoices', 'Invoices.Read')
        value: 'Invoices.Read'
        type: 'User'
        isEnabled: true
        adminConsentDisplayName: 'Read invoices'
        adminConsentDescription: 'Read invoices for the signed-in user\'s merchant'
        userConsentDisplayName: 'Read your invoices'
        userConsentDescription: 'Read invoices for your merchant'
      }
    ]
  }
  appRoles: [
    {
      id: guid('vaultpay-invoices', 'Invoices.Export.All')
      value: 'Invoices.Export.All'
      allowedMemberTypes: [ 'Application' ]
      displayName: 'Export all invoices'
      description: 'App-only. Nightly export job.'
      isEnabled: true
    }
  ]
}
```

### 2. JWT bearer validation with Microsoft.Identity.Web

Every VaultPay API now has the same few lines. The configuration:

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "7d1e0000-0000-0000-0000-vaultpaytenant",
    "ClientId": "6f3c1a2e-0000-4bde-9a51-invoicesapiid",
    "Audience": "6f3c1a2e-0000-4bde-9a51-invoicesapiid"
  },
  "Logging": {
    "LogLevel": { "Microsoft.IdentityModel": "Warning" }
  }
}
```

And `Program.cs`, for `Microsoft.Identity.Web` 4.x on .NET 8 or later:

```csharp
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Identity.Web;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

// Tighten what the library already does by default.
builder.Services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o =>
{
    o.TokenValidationParameters.ValidAlgorithms = new[] { "RS256" };   // never none, never HS*
    o.TokenValidationParameters.ClockSkew = TimeSpan.FromMinutes(2);   // default is 5
    o.TokenValidationParameters.RequireExpirationTime = true;
    o.TokenValidationParameters.RequireSignedTokens = true;
    o.MapInboundClaims = false;                                         // keep "scp", "roles", "oid" as named
});

builder.Services.AddAuthorization(o =>
{
    // Delegated calls: a user is present, and the app holds the scope.
    o.AddPolicy("Invoices.Read.User", p => p
        .RequireAuthenticatedUser()
        .RequireAssertion(ctx =>
            ctx.User.HasClaim(c => c.Type == "scp" &&
                c.Value.Split(' ').Contains("Invoices.Read")) &&
            ctx.User.FindFirst("idtyp")?.Value != "app"));

    // App-only calls: no user, and the app holds the application permission.
    o.AddPolicy("Invoices.Export.App", p => p
        .RequireAuthenticatedUser()
        .RequireAssertion(ctx =>
            ctx.User.FindFirst("idtyp")?.Value == "app" &&
            ctx.User.HasClaim("roles", "Invoices.Export.All")));
});

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/invoices/{id:guid}", async (Guid id, ClaimsPrincipal user, InvoiceStore store) =>
{
    var tenantId = user.FindFirst("tid")!.Value;
    var userId = user.FindFirst("oid")!.Value;
    // Fine-grained authorisation: ownership comes from your data, never from the request.
    var invoice = await store.FindForUserAsync(id, tenantId, userId);
    return invoice is null ? Results.NotFound() : Results.Ok(invoice);
}).RequireAuthorization("Invoices.Read.User");

app.MapGet("/exports/invoices", (InvoiceStore store) => store.StreamAllAsync())
   .RequireAuthorization("Invoices.Export.App");

app.Run();
```

`Microsoft.Identity.Web` already validates the signature against keys from the discovery document, the issuer for your tenant, the audience and the lifetime. It also handles key rotation through the `ConfigurationManager`. The `Configure` block above narrows the defaults; it doesn't replace them. For simple cases, the library's `RequiredScope` and `RequiredScopeOrAppPermission` attributes do the scope checks for you. The explicit policies are here so you can see what's checked.

> **Watch out!** `MapInboundClaims = false` changes the claim *types* your code sees. With mapping on, `scp` becomes a long URI and `oid` becomes `http://schemas.microsoft.com/identity/claims/objectidentifier`. Pick one setting for the whole estate and write it in the API standard, or one team's policies silently stop matching.

**Edge cases and exceptions:**

- **`tid` or `oid` missing.** The `!` in `FindFirst("tid")!` throws if a token lacks the claim. Entra access tokens always carry them, but a token from a second issuer might not; return 401 rather than a 500.
- **The audience is the App ID URI, not the client ID.** Depending on how the client asked for the token, `aud` may be `api://vaultpay-invoices` or the GUID. Check which your clients produce, and configure the one you expect; the library's docs explain how both are handled.

### 3. A manual validation, for when you need to see every step

Sometimes you can't use the ASP.NET Core middleware: an Azure Functions isolated worker with a custom trigger, a message consumer that receives tokens in message properties, or a test harness. Then use `JsonWebTokenHandler` directly, and still never parse by hand:

```csharp
using System.Security.Claims;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

public sealed class EntraTokenValidator
{
    private readonly ConfigurationManager<OpenIdConnectConfiguration> _config;
    private readonly JsonWebTokenHandler _handler = new();
    private readonly string _issuer, _audience, _tenantId;

    public EntraTokenValidator(string tenantId, string audience)
    {
        _tenantId = tenantId;
        _audience = audience;
        _issuer = $"https://login.microsoftonline.com/{tenantId}/v2.0";
        _config = new ConfigurationManager<OpenIdConnectConfiguration>(
            $"{_issuer}/.well-known/openid-configuration",
            new OpenIdConnectConfigurationRetriever(),
            new HttpDocumentRetriever { RequireHttps = true })
        {
            AutomaticRefreshInterval = TimeSpan.FromHours(12),
            RefreshInterval = TimeSpan.FromMinutes(5)       // floor between forced refreshes
        };
    }

    public async Task<ClaimsIdentity?> ValidateAsync(string token, string requiredScope, CancellationToken ct)
    {
        var oidc = await _config.GetConfigurationAsync(ct);   // cached, refreshed on schedule

        var result = await _handler.ValidateTokenAsync(token, new TokenValidationParameters
        {
            ValidIssuer = _issuer,                              // step 6
            ValidAudience = _audience,                          // step 7
            IssuerSigningKeys = oidc.SigningKeys,               // step 4, keys we fetched
            ValidAlgorithms = new[] { SecurityAlgorithms.RsaSha256 },   // step 2
            RequireSignedTokens = true,                         // step 5
            RequireExpirationTime = true,                       // step 8
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(2),
        });

        if (!result.IsValid)
        {
            // An unknown kid may mean a key roll: ask for a refresh, rate-limited by RefreshInterval.
            if (result.Exception is SecurityTokenSignatureKeyNotFoundException) _config.RequestRefresh();
            return null;
        }

        var claims = result.ClaimsIdentity;
        if (claims.FindFirst("tid")?.Value != _tenantId) return null;                       // step 9
        var scopes = claims.FindFirst("scp")?.Value.Split(' ') ?? Array.Empty<string>();      // step 11
        return scopes.Contains(requiredScope) ? claims : null;
    }
}
```

Property names in `Microsoft.IdentityModel` shift between major versions. Treat this as the shape, and check the current docs for the version you reference.

### 4. A minimal JWKS cache, to understand what the library does

You shouldn't ship this; `ConfigurationManager` does it better. But writing one once is the fastest way to understand key rotation, and it's a good interview exercise.

```csharp
using System.Collections.Concurrent;
using System.Net.Http.Json;
using Microsoft.IdentityModel.Tokens;

public sealed class JwksCache
{
    private readonly HttpClient _http;
    private readonly Uri _jwksUri;                         // from the discovery document, never from a token
    private readonly SemaphoreSlim _gate = new(1, 1);      // single-flight refresh
    private readonly TimeSpan _ttl = TimeSpan.FromHours(12);
    private readonly TimeSpan _minRefreshGap = TimeSpan.FromMinutes(5);
    private ConcurrentDictionary<string, SecurityKey> _keys = new();
    private DateTimeOffset _loadedAt = DateTimeOffset.MinValue;
    private DateTimeOffset _lastForced = DateTimeOffset.MinValue;

    public JwksCache(HttpClient http, Uri jwksUri) => (_http, _jwksUri) = (http, jwksUri);

    public async Task<SecurityKey?> GetKeyAsync(string kid, CancellationToken ct)
    {
        if (DateTimeOffset.UtcNow - _loadedAt > _ttl) await RefreshAsync(force: false, ct);
        if (_keys.TryGetValue(kid, out var key)) return key;

        // Unknown kid: maybe a key roll. Refresh once, but never more than once per gap.
        if (DateTimeOffset.UtcNow - _lastForced > _minRefreshGap)
        {
            await RefreshAsync(force: true, ct);
            if (_keys.TryGetValue(kid, out key)) return key;
        }
        return null;                                        // caller returns 401
    }

    private async Task RefreshAsync(bool force, CancellationToken ct)
    {
        await _gate.WaitAsync(ct);
        try
        {
            // Re-check after waiting: another caller may have refreshed while we queued.
            if (!force && DateTimeOffset.UtcNow - _loadedAt <= _ttl) return;
            if (force && DateTimeOffset.UtcNow - _lastForced <= _minRefreshGap) return;
            if (force) _lastForced = DateTimeOffset.UtcNow;
            var json = await _http.GetStringAsync(_jwksUri, ct);
            var set = new JsonWebKeySet(json);
            var fresh = new ConcurrentDictionary<string, SecurityKey>();
            foreach (var k in set.Keys.Where(k => k.Use is null or "sig" && k.Kty == "RSA"))
                fresh[k.Kid] = k;
            if (!fresh.IsEmpty) { _keys = fresh; _loadedAt = DateTimeOffset.UtcNow; }
        }
        catch (HttpRequestException)
        {
            // Keep the last known good keys. Alert, but don't fail every request.
        }
        finally { _gate.Release(); }
    }
}
```

Four decisions in 40 lines: the JWKS URL comes from config, never from a token; refreshes are single-flight; forced refreshes are rate-limited; and a failed refresh keeps the last known good keys. The re-check after `WaitAsync` is what makes the first and third true: without it, a burst of tokens with random `kid` values would queue up behind the gate and each trigger its own refresh.

**Edge cases and exceptions:**

- **A failed scheduled refresh retries on every request.** `_loadedAt` doesn't move when the fetch fails, so each request tries again, one at a time. A production cache backs off after a failure.
- **A timeout isn't an `HttpRequestException`.** A cancelled or timed-out fetch throws `TaskCanceledException` and fails the request. Decide whether that should also fall back to the last known good keys.

### 5. The first check at the edge: Azure API Management

Azure API Management has a policy built for Entra ID tokens, `validate-azure-ad-token`. It rejects junk before it reaches a service and gives you one place to see token failures. Shape only, check the docs for the current attributes:

```xml
<policies>
  <inbound>
    <base />
    <validate-azure-ad-token tenant-id="{{vaultpay-tenant-id}}"
                             header-name="Authorization"
                             failed-validation-httpcode="401"
                             failed-validation-error-message="Unauthorized">
      <client-application-ids>
        <application-id>{{angular-spa-client-id}}</application-id>
        <application-id>{{merchant-bff-client-id}}</application-id>
      </client-application-ids>
      <audiences>
        <audience>{{invoices-api-client-id}}</audience>
      </audiences>
      <required-claims>
        <claim name="scp" match="any" separator=" ">
          <value>Invoices.Read</value>
          <value>Invoices.Write</value>
        </claim>
      </required-claims>
    </validate-azure-ad-token>
  </inbound>
</policies>
```

Just as important is what the policy *doesn't* do: no `trace` and no `log-to-eventhub` of request headers. Configure APIM diagnostics to mask the `Authorization` header too, so the gateway never becomes the place where tokens are collected. Gateway validation is a first filter. Each API still validates fully, because a misrouted call, a private endpoint or a future second gateway would otherwise bypass it.

> **Boundary check:** the gateway knows the token, not your data. It can reject a wrong audience or a missing scope; it can't tell that Merchant A is asking for Merchant B's invoice. The policy also costs a little latency on every call, which is why it stays simple.

### 6. The leaver runbook: revoke, don't wait

The Wednesday incident becomes three lines in the leaver runbook, run by the HR-driven lifecycle workflow (Chapter 3 automates it):

```bash
USER_ID=$(az ad user show --id "leaver@vaultpay.example" --query id -o tsv)

# 1. Block new sign-ins
az ad user update --id "$USER_ID" --account-enabled false

# 2. Revoke refresh tokens and session cookies everywhere
az rest --method POST \
  --url "https://graph.microsoft.com/v1.0/users/$USER_ID/revokeSignInSessions"

# 3. Record the time for the evidence pack: worst case for non-CAE APIs is this plus the access-token lifetime
date -u +"%Y-%m-%dT%H:%M:%SZ" >> leaver-evidence.log
```

And for the `vp-auth` shared secret, the day-1 action is to rotate it, which immediately invalidates every 30-day token in the wild. That also logs everyone out, which Brijesh approved after Mukund explained the alternative.

### 7. Forged-token tests in CI

Shobha's rule, "no service writes its own token parsing", is enforced by tests, not hope. Every API's integration suite runs these against a test host:

```csharp
[Theory]
[InlineData("alg-none")]
[InlineData("hs256-with-public-key")]
[InlineData("self-signed-unknown-key")]
[InlineData("wrong-audience-graph")]
[InlineData("other-tenant")]
[InlineData("expired")]
[InlineData("jku-points-to-attacker")]
public async Task Forged_or_misdirected_tokens_are_rejected(string kind)
{
    var token = ForgedTokens.Create(kind);            // test helper that builds each bad token
    var client = _factory.CreateClient();
    client.DefaultRequestHeaders.Authorization = new("Bearer", token);

    var response = await client.GetAsync("/invoices/7b1c...");

    Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
}
```

> **Mini-challenge:** the forged-token suite above only expects 401. Name two tests a reviewer should ask for that expect something else, and why they matter.
>
> <details><summary>Answer</summary>
>
> (1) A **genuine app-only token** (`idtyp` is `app`, with `Invoices.Export.All`) calling `GET /invoices/{id}` should get **403**: authenticated, but the wrong kind of caller. That's the payouts mini-challenge earlier, as a test. (2) A **genuine merchant token** asking for another merchant's invoice should get **404**: the BOLA check. Tests that only cover forged tokens prove authentication; these two prove authorisation.
>
> </details>

### Security checklist

- [ ] No hand-written JWT parsing anywhere. A code-search rule flags `Split('.')` near `Authorization` and `DecodeBytes` on token parts.
- [ ] Every API uses `Microsoft.Identity.Web` 4.x, or `JsonWebTokenHandler` with a `ConfigurationManager`.
- [ ] Allowed algorithms pinned to `RS256`. Forged-token tests in CI for `none`, HS256-with-public-key, unknown key and `jku`.
- [ ] `iss`, `aud`, `exp`, `nbf` and `tid` validated, with clock skew of 2 minutes or less.
- [ ] App registrations request v2.0 access tokens. The `idtyp` optional claim is enabled where APIs accept both user and app tokens.
- [ ] Separate authorisation policies for delegated and app-only calls.
- [ ] Ownership of every object checked against data, never against a request parameter alone.
- [ ] Signing keys never pinned in config. Metadata refresh rate-limited; last known good keys kept.
- [ ] No personal, financial or secret data in token claims.
- [ ] `Authorization` headers redacted in APIM diagnostics, Application Insights and any request logging.
- [ ] Group claims replaced by app roles; no token near the overage limit.
- [ ] The leaver runbook revokes sessions, and the worst-case window is written in the control description.
- [ ] Step-up authentication for payouts and other high-value actions.
- [ ] `vp-auth` secret rotated on day 1; service retired with a date.

## War stories

> **War story:** *The jwt.io commit.* Back to Monday. The reporting endpoint passed code review because the reviewer also checked the token in jwt.io, and it looked right. Nobody asked "who verified the signature?" because the token "came from our login". **Lesson:** the question in review isn't "does the token look right?" but "which line of code would reject a token I forged?". If nobody can point at it, there isn't one. VaultPay added the forged-token test suite to the API template and made it a merge requirement.

> **War story:** *The certificate someone pinned.* A partner organisation's API stopped accepting every token at 02:00 one Sunday. Months earlier, an engineer had copied Entra ID's signing certificate into the API's config "to avoid a network call at startup". Microsoft rolled the key, as it periodically does, and the API had no way to learn the new one. The fix took ten minutes. Finding it took four hours, because the error said "signature validation failed", which sounds like an attack. **Lesson:** never pin issuer signing keys. Use discovery and JWKS, alert on `kid not found`, and document key rotation as an expected event in the runbook.

> **War story:** *The roles that vanished for the most senior people.* An organisation authorised its finance app on Entra group membership in the token. It worked in testing. In production, the finance director and two auditors could see nothing. They were each in more than 200 groups, so their tokens carried an overage indicator instead of a groups claim, and the app treated "no groups" as "no access". **Lesson:** use app roles for authorisation. If you must use groups, handle overage by calling Microsoft Graph, and test with an account in many groups.

## Interview corner

**Q1. What's the difference between decoding and validating a JWT?**
Decoding is base64url-decoding the header and payload to read them. Anyone can do it, and it proves nothing. Validating means verifying the signature with a key the validator chose from the trusted issuer's JWKS, using an algorithm the validator pinned, and then checking issuer, audience, expiry, not-before and any tenant, scope or role requirements. Only after validation is any claim trustworthy. More basics in [Interview bank tier 1](#sec-interview-tier1).

**Q2. Explain the RS256-to-HS256 key confusion attack and how to prevent it.**
The API expects RS256 and holds the issuer's public key. The attacker changes `alg` to HS256 and HMAC-signs a forged token using the public key bytes as the secret. A library that lets the token choose the algorithm and reuses "the key" for HMAC accepts it. Prevent it by pinning allowed algorithms, keeping symmetric and asymmetric keys typed separately, taking keys only from your configured JWKS, and using a maintained library.

**Q3. An employee leaves. Their access token has 50 minutes left. What happens, and what can you do?**
For an API that validates locally and doesn't speak CAE, the access token keeps working until it expires. Disabling the account and revoking sessions stops any refresh, so no new tokens are minted. For CAE-aware resources, a critical event such as account disablement causes rejection within minutes. For your own high-risk APIs, add a small user-level deny list or require step-up for sensitive operations. Then write the worst-case window into the control description for the auditors.

**Q4. Why shouldn't an API accept ID tokens?**
An ID token's audience is the client app, and its purpose is to tell the client who signed in. It isn't scoped to the API and carries no delegated permissions. An API that accepts ID tokens accepts a token minted for *any* app the user signed in to, which breaks least privilege and enables token substitution. APIs accept access tokens whose `aud` is the API.

**Q5. What does DPoP protect against, and what doesn't it protect against?**
DPoP binds an access token, and optionally a refresh token, to a client-held key pair. Each request carries a proof signed with the private key and tied to the HTTP method, URL and token hash. A stolen token alone is useless, which defeats replay from logs, proxies and leaks. It doesn't protect against an attacker running code inside the client, such as XSS, because that code can get the client to sign proofs. Check your identity provider's support before designing around it. More in [Interview bank tier 2](#sec-interview-tier2).

## Check your understanding

1. What's the difference between `401` and `403`?

<details><summary>Answer</summary>

`401` means "I don't know who you are" (no token, or an invalid one). `403` means "I know who you are, and you may not do this". Returning `401` for a permission failure sends clients round the sign-in loop forever.

</details>

2. Why does sharing one HS256 secret across 20 services make every service an issuer?

<details><summary>Answer</summary>

With HMAC, the same secret signs and verifies. Any service that can check a token can also create one, for any user, role or lifetime.

</details>

3. An API checks the signature, `iss` and `exp`, but not `aud`. What happens?

<details><summary>Answer</summary>

Any valid token from the same tenant, such as a Microsoft Graph token, is accepted. Every token in the tenant becomes a key to that API.

</details>

4. A token arrives with a `kid` your API has never seen. What should it do?

<details><summary>Answer</summary>

Refresh the JWKS once, rate-limited, then look again. If the `kid` still isn't there, reject the token. Never fetch a key from a URL in the token.

</details>

5. You can't make the leaver window zero for your own APIs today. Which would you choose first: CAE everywhere, or session revocation plus step-up?

<details><summary>Answer</summary>

Session revocation plus step-up. It works now with any API, stops new tokens immediately and protects the riskiest actions at once. CAE for your own APIs has more moving parts; add it where the platform supports it.

</details>

6. Does DPoP stop XSS in the SPA from abusing the user's access?

<details><summary>Answer</summary>

No. Code running in the page can ask the client to sign proofs. DPoP stops replay of a **stolen** token elsewhere, not misuse from inside the client.

</details>

## Key takeaways

- **Authentication proves who; authorisation decides what, on every request, down to the object.** A valid token never answers "may this user see this invoice?".
- **Decoding is not validating.** Signature first, with a key and algorithm the validator chooses, then `iss`, `aud`, `exp`, `nbf`, `tid`, then scopes or roles, then ownership.
- **HS256 shared across services makes every verifier an issuer.** Use asymmetric signing whenever the verifier isn't the signer.
- **Keys rotate.** Fetch them from discovery and JWKS, refresh on unknown `kid` with a rate limit, and never pin them.
- **Three tokens, three audiences.** ID tokens for clients, access tokens for APIs, refresh tokens for the token endpoint only.
- **Revocation is a layered design**: short lifetimes, session revocation, CAE where supported, small deny lists and step-up for the riskiest actions. Write the worst-case window down.
- **Bearer tokens are cash.** Keep them out of logs and tickets, and sender-constrain the long-lived ones when your platform allows.
- **Let the platform issue and a library validate.** VaultPay's best security decision this month was deleting its own token service.

Next, [Chapter 2](#sec-oauth-flows) puts these tokens in motion: which OAuth and OIDC flow each VaultPay client should use, and why the browser should never hold a refresh token it can't protect. For the whole map, start at [the VaultPay story](#sec-story) or jump to [the cheat sheet](#sec-cheatsheet).

## Sources

- IETF, RFC 7519, JSON Web Token (JWT): https://datatracker.ietf.org/doc/html/rfc7519
- IETF, RFC 7515, JSON Web Signature (JWS): https://datatracker.ietf.org/doc/html/rfc7515
- IETF, RFC 7516, JSON Web Encryption (JWE): https://datatracker.ietf.org/doc/html/rfc7516
- IETF, RFC 7517, JSON Web Key (JWK): https://datatracker.ietf.org/doc/html/rfc7517
- IETF, RFC 7518, JSON Web Algorithms (JWA): https://datatracker.ietf.org/doc/html/rfc7518
- IETF, RFC 4648, Base16, Base32 and Base64 encodings: https://datatracker.ietf.org/doc/html/rfc4648
- IETF, RFC 8725, JSON Web Token Best Current Practices: https://datatracker.ietf.org/doc/html/rfc8725
- IETF, RFC 9068, JWT Profile for OAuth 2.0 Access Tokens: https://datatracker.ietf.org/doc/html/rfc9068
- IETF, RFC 7662, OAuth 2.0 Token Introspection: https://datatracker.ietf.org/doc/html/rfc7662
- IETF, RFC 7009, OAuth 2.0 Token Revocation: https://datatracker.ietf.org/doc/html/rfc7009
- IETF, RFC 8705, OAuth 2.0 Mutual-TLS Client Authentication and Certificate-Bound Access Tokens: https://datatracker.ietf.org/doc/html/rfc8705
- IETF, RFC 9449, OAuth 2.0 Demonstrating Proof of Possession (DPoP): https://datatracker.ietf.org/doc/html/rfc9449
- IETF, RFC 9700, Best Current Practice for OAuth 2.0 Security: https://datatracker.ietf.org/doc/html/rfc9700
- OpenID Foundation, OpenID Connect Core 1.0 and Discovery 1.0: https://openid.net/developers/specs/
- Microsoft Learn, access tokens in the Microsoft identity platform: https://learn.microsoft.com/entra/identity-platform/access-tokens
- Microsoft Learn, access token claims reference: https://learn.microsoft.com/entra/identity-platform/access-token-claims-reference
- Microsoft Learn, signing key rollover in the Microsoft identity platform: https://learn.microsoft.com/entra/identity-platform/signing-key-rollover
- Microsoft Learn, configurable token lifetimes and refresh tokens: https://learn.microsoft.com/entra/identity-platform/refresh-tokens
- Microsoft Learn, Continuous Access Evaluation: https://learn.microsoft.com/entra/identity/conditional-access/concept-continuous-access-evaluation
- Microsoft Learn, token protection in Conditional Access: https://learn.microsoft.com/entra/identity/conditional-access/concept-token-protection
- Microsoft Learn, Microsoft.Identity.Web: https://learn.microsoft.com/entra/msal/dotnet/microsoft-identity-web/
- NuGet, Microsoft.Identity.Web: https://www.nuget.org/packages/Microsoft.Identity.Web
- Microsoft Learn, API Management validate-azure-ad-token policy: https://learn.microsoft.com/azure/api-management/validate-azure-ad-token-policy
- Microsoft Learn, revokeSignInSessions in Microsoft Graph: https://learn.microsoft.com/graph/api/user-revokesigninsessions
- OWASP, JSON Web Token Cheat Sheet for Java: https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html
- OWASP API Security Top 10 2023, API2 Broken Authentication: https://owasp.org/API-Security/editions/2023/en/0xa2-broken-authentication/
- MITRE ATT&CK, T1550.001 Use Alternate Authentication Material: Application Access Token: https://attack.mitre.org/techniques/T1550/001/
- NIST, SP 800-63B-4, Digital Identity Guidelines, Authentication and Lifecycle Management: https://pages.nist.gov/800-63-4/sp800-63b.html
- Adam Shostack, *Threat Modeling: Designing for Security*, Wiley, 2014.
