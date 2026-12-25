---
title: Chapter 1 · Authentication, authorisation and tokens under the hood
track: Security and Identity
date: 2026-12-02
summary: How a token that was only decoded, never verified, leaked a merchant's data, and how a 30-day token outlived the employee it belonged to; learn authentication vs authorisation, sessions vs tokens, JWT anatomy, signing algorithms and their attacks, JWKS and key rotation, the full validation order, access vs ID vs refresh tokens, opaque tokens, revocation and sender-constrained tokens, then fix it all with Microsoft Entra ID and Microsoft.Identity.Web.
---

You leave the fair at six and lose your ticket on the way out. At nine, somebody finds it, and the gate lets them in. The gate made no mistake: the ticket said "good until midnight". A token works in the same way. After this page, you can check a token in the right order, and say how long it still works after its owner has gone.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between authentication and authorisation
- Describe the three parts of a JWT and how signing works
- Check a token in the right order
- Tell access, ID and refresh tokens apart
- Plan for key rotation and revocation

## In short

A token is a signed note. It says: "the person who holds this note is this person. This authority wrote the note, for this audience (the system it is meant for), until this time." This whole chapter comes from reading that sentence slowly.

- **Authentication** answers "who are you?". **Authorisation** answers "what may you do, to this thing, right now?". If you mix them up, you get the most common API breach: a correctly signed-in user reads another person's data.
- **Sessions vs tokens.** A session cookie is like a cloakroom ticket: the server keeps the coat. A self-contained token is the coat itself: the server keeps nothing. Tickets are easy to cancel and hard to scale. Coats are easy to scale and hard to take back.
- **A JWT is three base64url strings joined by dots**: header, payload and signature. Base64url is *encoding*, not encryption. Anyone can read a JWT. Only a signature check proves who wrote it.
- **Decoding is not validating.** A real validator (the code that checks tokens) checks the signature with a key that it chose itself. Then it checks the issuer, audience, expiry, not-before, tenant and scopes or roles, in that order. It rejects everything else.
- **Algorithms matter.** With HS256, anyone who can *check* a token can also *create* one. RS256 and ES256 keep these two powers separate. Some libraries let the token choose how it is checked. That is why `alg: none` and key-confusion attacks exist.
- **Keys rotate (change).** Validators get public keys from a **JWKS** endpoint (a web address that lists the keys) and choose one by `kid` (key ID). Never fix a signing key in config.
- **Three tokens, three audiences.** The **ID token** is for the client app. The **access token** is for the API. The **refresh token** is only for the identity provider (the sign-in service).
- **Revocation (cancelling a token) is the hard part.** You cannot take back a self-contained token. You reduce the risk with short lifetimes, refresh-token rotation, session revocation and, where supported, **Continuous Access Evaluation (CAE)**. **DPoP** (RFC 9449) ties a token to a key, so a stolen token alone is useless.

What VaultPay gets in this chapter:

- It removes `vp-auth`, its own token service with a shared HS256 secret.
- Every API validates Microsoft Entra ID tokens through `Microsoft.Identity.Web`, in a strict and tested order.
- Access tokens live about an hour.
- When an employee leaves, their sessions are revoked in minutes. Before, a token took up to 30 days to expire.

## Words you need

| Word | Simple meaning |
|---|---|
| Token | A signed piece of data that proves who you are or what you may do |
| JWT | JSON Web Token, the most common token format |
| Claim | One fact inside a token |
| Signature | A code that proves who wrote the token |
| Issuer | The service that creates the token |
| Audience | The system the token is meant for |
| API | A service that other programs call |
| Session | The server's memory that you are signed in |
| Scope | A permission an app has on behalf of a user |
| Role | A named set of permissions |
| Tenant | One organisation's space in Microsoft Entra |
| Revoke | Cancel something before it expires |
| Breach | Someone gets access they should not have |
| Secret | A password or key that must stay hidden |

## The breach or audit failure

This story shows what happens when a token is only decoded and never verified. It also shows a long-lived token that outlived its owner's job.

### Week 1, Monday, 10:20: "it decodes fine"

At 10:20 the tester sends a message to the security channel. It is a screenshot of another merchant's revenue, refund rate and top ten customers. Under it is one line.

"Your reporting API believes anything I write in the token. Do you want to see how?" Rekha reads it twice. Then she sends it to you without a word.

VaultPay has just hired an external penetration tester (a person who attacks systems with permission). The job is an early check before the SOC 2 Type II observation window starts. Rekha, the compliance and audit manager, has booked the tester for three days. By Monday mid-morning there is already one finding.

The tester signed in as a test merchant, Merchant A, and opened the reporting page. The browser sent this call:

```http
GET /reports/merchant-summary HTTP/1.1
Host: api.vaultpay.example
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3ItMTAyIiwibWVyY2hhbnRfaWQiOiJtLTAwMDEiLCJleHAiOjE3OTk5OTk5OTl9.c2lnbmF0dXJl
```

The tester copied the token and pasted it into a decoder. They changed `merchant_id` from `m-0001` to `m-0002`, encoded the payload again, and *did not change the signature*. The reporting endpoint returned Merchant B's monthly totals: revenue, refund rate and the top ten customers by spend.

Then the tester tried something simpler. They set the header to `{"alg":"none"}`, removed the signature completely and sent `header.payload.` with a dot at the end. That worked too.

Someone had written the reporting endpoint in a hurry in the previous quarter. Its token code looked like this:

```csharp
// VULNERABLE: decodes the payload and trusts it. No signature, issuer, audience or expiry check.
var raw = Request.Headers.Authorization.ToString()["Bearer ".Length..];
var parts = raw.Split('.');
var json = Encoding.UTF8.GetString(Base64UrlEncoder.DecodeBytes(parts[1]));
var claims = JsonSerializer.Deserialize<Dictionary<string, object>>(json)!;
var merchantId = claims["merchant_id"].ToString();       // attacker-controlled
return Ok(await _reports.GetSummaryAsync(merchantId!));
```

The commit message said "tested with jwt.io, decodes fine". It did decode fine. That was the problem. jwt.io *shows* you what is inside a token. By default, it does not tell you if you should *believe* it.

> **Aha!** A JWT payload is like a postcard, not a closed letter. Anyone who holds it can read it, and anyone can write a new one. Only the signature tells you who wrote it. The signature helps only if *you* check it with a key that *you* chose.

### Wednesday, 15:05: the token that outlived its owner

Two days later, Sanjay, the CISO, is reading access logs for the SOC 2 evidence pack. He finds something strange. A support engineer left VaultPay last Friday.

HR raised the leaver ticket. Vivek, the identity engineer, disabled the account in Microsoft Entra ID within the hour. According to the rules, access was removed the same day.

But the logs show calls to the support console API with that engineer's identity on Saturday afternoon. They came from a home IP address that VaultPay has never seen.

The support console does not use Entra tokens. It uses tokens from `vp-auth`. This is a small token service that VaultPay's first engineers built four years ago, before anyone knew about Entra External ID.

`vp-auth` creates JWTs that last **30 days**. It signs them with **HS256** and one shared secret. All of VaultPay's 20 services have a copy of that secret in their `appsettings.json`, so every service can check tokens.

This also means that every service can *create* them.

Disabling the Entra account stopped new sign-ins. It did nothing to a `vp-auth` token that already existed. No service ever asks anyone if a token is still wanted. They check the signature and the `exp` (expiry) claim. The `exp` claim said the token was valid for 24 more days.

The investigation takes a day. The engineer who left did nothing wrong. Three weeks earlier, they had pasted a full `Authorization` header into a support ticket to show a colleague a bug.

Someone exported the ticket into a shared spreadsheet for troubleshooting. A person outside the company had access to that spreadsheet. That person found a working key to VaultPay's support console and tried it.

Rekha says it clearly in the Thursday stand-up:

> "The auditor will ask us to show that we remove access quickly when someone leaves. Today our honest answer is 'within 30 days. If the token leaks, also within 30 days'. That is an exception, not a control."

Rajesh, the CEO, asks the only question that matters to him: "Does this stop the enterprise deals?" Sanjay answers: "Not if we can show that it is fixed. We must test the fix before the observation window starts. We have six weeks."

### Friday: what you write on the whiteboard

You are VaultPay's principal (most senior) security and identity architect. On Friday you draw three columns.

| What happened | The root cause | The fix this chapter builds |
|---|---|---|
| Edited payload accepted | The code treated decoding as validation | One validation library, one strict order, tested with fake tokens |
| `alg: none` accepted | The token chose the algorithm | The validator fixes the allowed algorithms and keys |
| 30-day token still worked after the person left | Long lifetime, no way to revoke | Entra tokens that last about an hour, plus session revocation and CAE where supported |
| Any service could create tokens | One shared secret in 20 repos | Asymmetric signing (a key pair): only Microsoft Entra ID has the private key |
| A token pasted into a ticket could be used again | A bearer token works for whoever holds it | Short lifetimes now, sender-constrained tokens (tied to the sender) where the platform supports them |

Meera, the CTO, approves the plan with one condition: "No service writes its own token parsing again. Ever." That condition becomes VaultPay's first identity standard.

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

This section builds up from the basic ideas to the full set of checks. Take it one step at a time.

> [!IMPORTANT]
> Decoding a token is not validating it. Anyone can write a token, so check the signature before you trust any claim.

### Authentication vs authorisation: the hotel

**In plain English:** authentication is proving who you are. Authorisation is deciding what you may do, to this exact thing, right now. A token carries the result of the first one. Then every API can do the second one without asking the user again.

Think of a hotel.

- At **reception**, you show your passport. Reception checks that it is really you. That is **authentication**.
- Reception gives you a **key card**. The card works for room 412 and the gym, until Thursday at noon. That card is a **token**.
- The **door of room 412** does not phone reception. It reads the card, checks that reception's stamp is real, checks the room number and date, and opens. That is **authorisation**, done by the resource (the thing you want) itself.
- The door of room 413 rejects your card, even though you are a correctly signed-in guest. VaultPay's invoices API forgot this check in the BOLA incident (Chapter 7, [OWASP Top 10 for web and APIs](#sec-owasp-web-api)).

In OAuth words:

- reception is the **authorisation server** (Microsoft Entra ID);
- the key card is the **access token**;
- the door is the **resource server** (your API);
- the guest's phone app that carries the card is the **client**.

The comparison stops working in one place. A hotel door only knows room numbers. Your API has millions of "rooms" (every invoice, every payout). No key card can list them all. So detailed authorisation must come from your data, not from the token.

Authentication usually happens once per session, in one central place. Authorisation happens on *every* request, at the resource. It has two layers:

1. **Coarse (broad):** "Does this token allow you to call this API at all, for this action?" That is scopes and roles: `Invoices.Read`, `Payouts.Approve`.
2. **Fine (detailed):** "Does this user own *this* invoice?" No token can answer that, because the token was created before the request existed. Only your data can.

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

> **Watch out!** The HTTP names are confusing. `401 Unauthorized` really means "not authenticated: I do not know who you are". `403 Forbidden` means "I know who you are, and the answer is no". If you return 401 for a permission failure, clients keep repeating the sign-in forever.

**A worked example: four requests to the invoices API.**

| Request | Authenticate | Coarse | Fine | Response |
|---|---|---|---|---|
| Merchant A's user, valid token, `GET /invoices/10442` (A's invoice) | Pass | `Invoices.Read` present | A owns it | 200 |
| Same user, `GET /invoices/20981` (Merchant B's invoice) | Pass | Pass | Not A's | 404 |
| Same user, `POST /invoices` with a read-only token | Pass | `Invoices.Write` missing | Not reached | 403 |
| Expired token | Fail | Not reached | Not reached | 401 |

The second row is the BOLA bug. Authentication and the scope check both pass. Only the data can say no.

> **Boundary check:** you can centralise authentication, but not detailed authorisation. No gateway, token or role can answer "does this user own invoice 20981?", because that fact is in your database. Returning 404 for "not yours" has a cost: support is harder. A merchant who types a wrong ID sees "not found", not "forbidden".

**Edge cases and exceptions:**

- **Support staff sometimes need to read other merchants' data.** Do not skip the ownership check for them. Give them a separate staff API and role, and audit (record) every read. Then the merchant path never has an "except admins" branch.
- **The object does not exist yet.** For a `POST`, check ownership of the parent (the merchant account), not of the new invoice.
- **A 401 with no `WWW-Authenticate` header.** Many clients will not know why they failed. Send `Bearer error="invalid_token"`, so the client refreshes the token instead of retrying without thinking.

### Sessions and cookies vs stateless tokens

**In plain English:** after you sign in, the server must recognise you on the next request. It can keep a note and give you a ticket number. Or it can give you a signed note to carry and keep nothing.

A server can remember your sign-in in two ways.

**Server-side sessions.** After sign-in, the server creates a session record (user, roles, expiry) in memory or in a store such as Redis. It sends the browser a random session ID in a cookie. On every request the browser sends the cookie, and the server finds the record. The cookie alone means nothing. It is a **reference**.

**Self-contained tokens.** After sign-in, the identity provider writes the facts *into* the token and signs it. The API checks the signature and reads the facts. It looks nothing up. The token is a **value**.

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
| Revocation | Delete the record. Immediate. | Hard. Valid until `exp` unless you add extra parts. |
| Scale | Every request calls the store | No shared data. Any server instance can validate. |
| Cross-domain and APIs | Cookies are tied to one site | Works across domains, services and mobile apps |
| Size | A short random ID | Hundreds to thousands of bytes on every request |
| If stolen | Cookie theft. `HttpOnly` and `SameSite` reduce the risk | Token theft, often through XSS if JavaScript can reach the token |
| Best for | A browser talking to its own backend | Service-to-service calls and APIs used by many clients |

Today the usual answer is to use *both*. There is a session cookie between the browser and its own backend, and tokens from the backend to the APIs. Think of a theatre cloakroom.

Your ticket is useless to a thief after the attendant cancels the number. But a coat that you carry can be stolen and worn. This design is the **BFF pattern**, and [Chapter 2](#sec-oauth-flows) has a full section on it.

To see how sessions work across many stateless servers, see [session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**A worked example: the leaver, both ways.** The support engineer leaves at 17:00 on Friday.

| | With a server-side session | With a 30-day `vp-auth` JWT |
|---|---|---|
| 17:05 | Vivek deletes the sessions. The next request finds no record | There is nothing to delete. The token is self-contained |
| Saturday 14:00, stolen credential used | 401: the store has no such session | 200: signature good, `exp` 24 days away |
| What it cost | One store lookup per request | Nothing per request, everything on the bad day |

> **Boundary check:** every request depends on the session store. If Redis is down, everyone is signed out. So it must be as available as the app. Self-contained tokens remove this dependency. The cost is revocation, and the rest of this chapter solves it layer by layer.

**Edge cases and exceptions:**

- **Cookies have size limits.** Browsers limit a cookie to about 4 KB. If you put tokens in cookies "to make them stateless", it breaks for users with many claims. Keep a session ID in the cookie and the tokens on the server.
- **Several instances with sessions in memory.** Without a shared store or sticky routing (same user, same server), there is a problem. A user signs in on instance 1 and is unknown on instance 2. Use a shared store.

### JWT anatomy: header, payload, signature

**In plain English:** a JWT is a small JSON document with a signature attached. The JSON says who the token is about, who it is for and when it ends. The signature proves who wrote it.

**The everyday analogy:** a postcard with a wax seal. Anyone who holds the postcard can read it. The seal cannot stop them. It only proves which ring made it, and that nobody changed the card later. The comparison stops working in one place: anyone can put their own seal on a new postcard. The seal means something only if you compare it with a ring that **you** know belongs to the sender.

A **JSON Web Token** (RFC 7519) is three parts separated by dots:

```plaintext
eyJhbGciOiJSUzI1NiIsImtpZCI6Ik1uQ19WWmNBVGZNNXBPWWlKSE1iYTlnb0VLWSIsInR5cCI6IkpXVCJ9
.
eyJhdWQiOiJhcGk6Ly92YXVsdHBheS1pbnZvaWNlcyIsImlzcyI6Imh0dHBzOi8vbG9naW4ubWljcm9zb2Z0b25saW5lLmNvbS8uLi4vdjIuMCJ9
.
MEUCIQD...signature bytes, base64url encoded...
```

Here is a decoded Microsoft Entra ID v2.0 access token for VaultPay's invoices API. The values are shortened:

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

**The payload** holds the **claims** (facts). The standard ones from RFC 7519 are:

| Claim | Meaning | What you check |
|---|---|---|
| `iss` | Issuer: who wrote the token | Exactly equals the issuer you trust |
| `aud` | Audience: who the token is for | Equals *your* API's identifier |
| `exp` | Expiry, in seconds since 1970 | Now is before `exp`, allowing a small clock difference |
| `nbf` | Not before | Now is after `nbf` |
| `iat` | Issued at (time created) | Basic checks and auditing |
| `sub` | Subject: who the token is about | Use it as a stable user key, following your issuer's rules |
| `jti` | A unique token ID | Detecting reuse, and block lists, if you keep one |

Microsoft Entra ID adds its own claims. You will use these every day:

| Claim | Meaning |
|---|---|
| `tid` | The tenant (directory) the user or app signed in from |
| `oid` | The object ID of the user or service principal (an app's identity). It is the same in all apps in the tenant |
| `sub` | A *pairwise* ID: the same user has a different `sub` in each app. To identify users across apps, use `oid` plus `tid`. |
| `scp` | **Delegated** scopes, separated by spaces: what the *app* may do for the *user* |
| `roles` | **App roles** given to the user, or **application permissions** given to a calling app |
| `azp` (v2) or `appid` (v1) | The client ID of the app that requested the token |
| `ver` | Token format version, `1.0` or `2.0`, which changes the `iss` format |
| `idtyp` | Optional claim: `app` for app-only tokens, so you can reliably tell them apart from user tokens |

**The signature** is calculated from the exact bytes of `base64url(header) + "." + base64url(payload)`. If you change one character in either part, the signature no longer matches.

**A worked example: the tester's token, decoded.** The payload of Monday's token is `{"sub":"usr-102","merchant_id":"m-0001","exp":1799999999}`. You can see three problems:

- There is no `iss`, so nothing says who wrote it.
- There is no `aud`, so nothing says which API it is for.
- `exp` is a date in 2027, much longer than any sensible lifetime.

Without a signature check, any one of these is enough to reject it. Even with a valid signature, you should never accept a token with no `aud`.

**Edge cases and exceptions:**

- **`aud` can be one string or a list.** RFC 7519 allows both. A check written by hand that compares a string with a list can wrongly allow or wrongly block. Libraries handle both.
- **Times are in seconds, not milliseconds.** A JavaScript issuer that writes `Date.now()` creates an `exp` thousands of years in the future. Reject impossible lifetimes.
- **Repeated claim names.** JSON parsers do not agree on `{"sub":"a","sub":"b"}`. A signature over that payload is valid, but two parts of your system can read different users. Use one parser, and reject repeated names where your library allows.

> **Boundary check:** claims tell you what the issuer believed when it signed the token. They do not tell you what is true now. A `roles` claim created at 09:00 still says "Admin" at 09:55, even if the role was removed at 09:10.

#### Base64url: encoding, not encryption

Base64url (RFC 4648, section 5) is normal Base64 with two characters changed, so that it is safe in URLs (`-` instead of `+`, `_` instead of `/`). The `=` padding at the end is removed. It turns bytes into text. It hides nothing.

```bash
# Anyone can read any JWT. This is not an attack, it's how JWTs work.
echo 'eyJzdWIiOiJ1c3ItMTAyIiwibWVyY2hhbnRfaWQiOiJtLTAwMDEifQ' | tr '_-' '/+' | base64 -d 2>/dev/null
# {"sub":"usr-102","merchant_id":"m-0001"}
```

So never put these in a JWT payload: secrets, card data, or personal data that you would not print in a log. VaultPay's old `vp-auth` tokens carried the merchant's bank sort code "for convenience". They do not any more.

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

The JWT you see 99% of the time is a **JWS** (JSON Web Signature, RFC 7515). Anyone can read it, but the signature shows if someone changed it. It has three parts.

A **JWE** (JSON Web Encryption, RFC 7516) is *encrypted*. Only the holder of the decryption key can read it. It has **five** parts: header, encrypted key, initialisation vector, ciphertext and authentication tag. You can put one inside the other (sign first, then encrypt) when a token must pass through parties who must not read it.

| | JWS | JWE |
|---|---|---|
| Parts | 3 | 5 |
| Protects | Integrity (not changed) and authenticity (real sender) | Confidentiality (secrecy), plus integrity of the encrypted data |
| Readable by any holder | Yes | No |
| Typical use | Access and ID tokens | Tokens that must carry sensitive claims through parties you do not trust |

In practice, **do not put sensitive data in tokens**. This is better than encrypting them. TLS already protects the token while it travels.

With encryption, every consumer needs the key, and each one is a place where the key can leak. Entra ID's support for encrypting tokens is limited and only for some cases. Check the current docs before you design around it.

### Signing algorithms: who can check, and who can mint

The `alg` header names one of the algorithms from RFC 7518 (JWA). "Mint" means create a token. Three groups matter.

| `alg` | Kind | Key | Who can verify | Who can mint |
|---|---|---|---|---|
| `HS256` | HMAC with SHA-256 | One shared secret | Anyone with the secret | **Anyone with the secret** |
| `RS256` | RSA PKCS#1 v1.5 with SHA-256 | Private key signs, public key verifies | Anyone with the public key | Only the private-key holder |
| `PS256` | RSA-PSS with SHA-256 | Same as RS256 | Same | Same |
| `ES256` | ECDSA on P-256 with SHA-256 | Smaller EC key pair | Anyone with the public key | Only the private-key holder |
| `EdDSA` | Ed25519 | EC key pair | Same | Same |

**HS256 is symmetric.** The same secret signs and verifies. That is fine when the issuer and the verifier are the *same* program, for example a server that signs its own anti-forgery tokens. It is dangerous when you share the secret with verifiers, because each verifier can now also create tokens.

VaultPay's `vp-auth` shared one HS256 secret with 20 services. With any hacked service, any leaked `appsettings.json` or any developer laptop, someone could create a token for any user with any role.

**RS256 and ES256 are asymmetric (two different keys).** Microsoft Entra ID signs with a private key that never leaves Microsoft. Your API checks with the matching public key, which everyone can see. If a public key is copied, nothing is lost. Entra ID signs access and ID tokens with **RS256**.

ES256 signatures and keys are much smaller than RSA ones (a 64-byte signature, against 256 bytes for RSA-2048). This matters on mobile and in headers. RS256 is still supported most widely. Both are good choices for your *own* issuer, if you ever need to run one.

**The everyday analogy:** HS256 is like an office rubber stamp. You copy it and send it to all 20 branches so they can compare stamps. Now every branch can stamp anything. RS256 is like the director's personal seal ring. Only the director has the ring, but anyone can compare a seal with a public photo of it.

**A worked example: who could create a `vp-auth` token?** Count the places where the HS256 secret was kept:

- 20 services' `appsettings.json` files;
- their 20 Git histories;
- every deployment pipeline that set them;
- every developer laptop with a local copy;
- two wiki pages.

With one leak from any of these, a person can write a token for any user, any role, any lifetime. After the move to Entra ID, there is one place: Microsoft's private key, which never leaves Microsoft.

**Edge cases and exceptions:**

- **HS256 inside one program is fine.** ASP.NET Core's anti-forgery and data protection tokens are signed and checked by the same app. The danger starts when you share the secret.
- **ES256 signatures are random.** If you sign the same payload twice, you get two different signatures, and both are valid. Tests that compare signature text will fail. Compare the verification results instead.
- **Weak RSA keys.** A 1024-bit RSA key is too short today. The issuer chooses the key size. For Entra ID that is Microsoft's job. For your own issuer it is your job.

> **Boundary check:** asymmetric signing stops **verifiers from creating fake tokens**. It does not help if someone tricks the issuer into creating a token for the wrong user, or if the private key leaks. It also does not make tokens secret: anyone can read an RS256 token, just like an HS256 one.

> **Auditor's view:** A QSA checks PCI DSS requirement 8 (identify users and authenticate access). The QSA will ask who can create a login credential for a privileged (high-power) user.
> "All 20 of our microservices, and anyone who has ever read their config" fails that question immediately.

### When the token chooses the lock: `alg: none` and key confusion

This fact has caused JWT bugs for ten years. The header that says *how to check* the token is part of the token. Whoever sends the token writes it. A validator that obeys the header lets the attacker choose how to be checked.

**Attack 1: `alg: none`.** RFC 7519 defines "unsecured JWTs" with `alg` set to `none` and an empty signature. A library that accepts any `alg` will accept `{"alg":"none"}`, plus any payload, plus an empty signature. Monday's tester did this.

**Attack 2: key confusion (RS256 to HS256).** The API expects RS256 and has the issuer's *public* key. The attacker sets `alg` to `HS256` and signs the fake token with HMAC, using the **public key bytes as the HMAC secret**.

A simple library sees `HS256`, takes "the key" it was given (the public key) and runs HMAC. The signature matches. The attacker never needed a secret, because the public key is public.

**Attack 3: keys given in the header.** The header parameters are `jku` (JWK Set URL), `x5u` (certificate URL) and `jwk` (a key inside the header). They let a token say "check me with *this* key". If the validator follows them, the attacker hosts their own key and signs with it.

**Attack 4: `kid` injection.** `kid` is only a string. If your code uses it to build a file path or a SQL query to find the key, then `../../dev/null` or a quote character becomes an attack. Use `kid` only to look up a key in a set that *you* loaded.

**Attack 5: weak HMAC secrets.** An attacker can try to guess the HS256 secret offline from a token. With one token, they can try billions of possible secrets per second. A secret like `vaultpay-secret-2021` is found in minutes.

**Attack 6: broken signature maths.** In 2022, some Java versions had a bug in ECDSA verification (CVE-2022-21449, called "psychic signatures"). It accepted a signature of all zeros as valid for *any* message. Patch your runtime. Use well-maintained libraries, not crypto code written by hand.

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

> **Attacker's view:** "I never attack the maths. I attack the *decision about which maths to use*. If your validator reads `alg` from my token and believes it, I choose `none`. If it lets me point to a key, I point to my own. If it uses one variable called `key` for both HMAC and RSA, I use the public key as a password."

The fix is the same for all six: **the validator decides, not the token.**

- Fix the accepted algorithms (`RS256` for Entra ID), and always reject `none`.
- Take keys only from a key set that *you* got from a URL that *you* configured. This is the issuer's JWKS endpoint, found through its discovery document (its published settings file).
- Ignore `jku`, `x5u` and embedded `jwk` headers.
- Look up `kid` only in that key set.
- Use a maintained library (`Microsoft.IdentityModel.JsonWebTokens` in .NET) and keep it patched.

RFC 8725, *JSON Web Token Best Current Practices*, lists these attacks and defences in eight pages. Read it once.

**The everyday analogy:** in an exam, the student writes the examiner's name on the front, and the school sends the paper to that person. The student writes their friend's name, or "nobody". A cleverer examiner is not the fix. The fix is that the school chooses who marks.

> **Boundary check:** fixing the algorithms and keys stops **fake** tokens. It does not stop a **real** token being used in the wrong place.
> Examples are a valid Graph token, a valid token from another tenant, or a valid token stolen from a log. For those you need the `aud`, `iss` and `tid` checks and short lifetimes.

**Edge cases and exceptions:**

- **Several issuers, several algorithms.** An API that trusts Entra ID (RS256) and a partner issuer (ES256) must tie each algorithm to that issuer's keys. One shared allow list for both lets key confusion come back.
- **A library upgrade can change defaults.** Over the years, some libraries have changed which algorithms they allow by default. Write the list in your own config, so an upgrade cannot make it wider.
- **The `crit` header.** A token can mark header parameters as critical. This means "reject me if you do not understand this". A validator that ignores `crit` may accept a token that its issuer wanted to fail. Maintained libraries handle it.

> **Mini-challenge:** find the bug. A service validates partner tokens like this: `IssuerSigningKey = new SymmetricSecurityKey(partnerPublicKeyPemBytes)`, and `ValidAlgorithms` is not set. What does an attacker send?
>
> <details><summary>Answer</summary>
>
> An HS256 token, signed with HMAC, using the partner's public key bytes as the secret. The service has loaded a **public** key as a **symmetric** key. It has no allow list of algorithms, so it accepts HS256. That is attack 2, key confusion, built by hand. Fix: load the public key as an RSA or EC key, and set `ValidAlgorithms` to the partner's algorithm.
>
> </details>

### JWKS: where the public keys live, and how they rotate

**The everyday analogy:** a bank publishes sample signatures of its officers. When a new officer joins, their sample goes into the book **before** they sign anything. So a teller who checks the book each morning is never surprised. A teller who copied one page last year rejects the new officer's first cheque.

"Why don't we copy the key into our config?" Amit asks. "Then we save one call at startup."

"And on the day when Microsoft changes the key?" Vivek asks.

Amit thinks for a moment. "Then every good token looks fake to us."

So the API must fetch the keys itself, in these steps:

1. Your API knows one thing: the **authority** (the address of the issuer), `https://login.microsoftonline.com/<tenant-id>/v2.0`.
2. It gets the **OpenID Connect discovery document** at `<authority>/.well-known/openid-configuration`. That JSON lists the `issuer`, the `authorization_endpoint`, the `token_endpoint` and the `jwks_uri`.
3. It gets the **JWK Set** (RFC 7517) from `jwks_uri`, today `https://login.microsoftonline.com/<tenant-id>/discovery/v2.0/keys`. This is a list of public keys, each with a `kid`.
4. For each token, it reads `kid` from the header and picks the matching key from the saved (cached) set.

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

**Key rotation.** Microsoft changes Entra ID's signing keys from time to time. It can also change them immediately in an emergency. The new key appears in the JWKS *before* it is used to sign. So a validator that refreshes its cache regularly never notices. A validator with one key or one certificate fixed in its config breaks on the day of the change. Microsoft's guidance is clear: do not hard-code keys, use the metadata. Some apps have their own custom signing keys (for example some claims-mapping setups). They need `?appid=<client-id>` on the keys URL to get the right set. Check the current docs if you use claims mapping.

A good validator follows these caching rules:

- Save the key set, and refresh it on a schedule. In `Microsoft.IdentityModel`, the `ConfigurationManager` refreshes the metadata automatically, by default about twice a day.
- If a token arrives with a `kid` that you do not have, refresh **once**, then try again. That handles the emergency change.
- Limit these forced refreshes (for example, at most once every five minutes). If not, an attacker can send tokens with random `kid` values, and your API floods the identity provider with requests (denial of service).
- If the refresh fails, keep the last good keys. Do not reject everyone.

**A worked example: a key change, step by step.** Times are illustrative. On day 0 the JWKS gets `kid C` next to A and B. VaultPay's APIs load it at their next 12-hourly refresh, although nothing is signed with C yet.

On day 7, Entra starts to sign with C. Every API already has it, so nobody notices. But an API started from a container image with key A fixed inside fails every request signed with C. That is the 02:00 Sunday war story below.

**Edge cases and exceptions:**

- **A new instance starts while the identity provider has a short problem.** A new instance has no saved keys. It cannot validate anything until discovery works. Keep a health check that says "not ready" until the keys are loaded, so the load balancer sends it no traffic.
- **More than one issuer.** Workforce and External ID tenants have different discovery documents and key sets. Look up `kid` only in the set of the token's validated issuer.
- **Apps with custom signing keys.** With claims mapping, tokens for your app may be signed with a key just for your app. Then the default keys URL will not have it. This is the `?appid=` case above.

> **Boundary check:** JWKS tells you which keys the issuer **publishes**, not if someone stole a key. If a signing key leaks, the issuer must remove it from the set. Your cache still trusts it until the next refresh. This is one more reason for short token lifetimes.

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

> **Try this yourself:** Open `https://login.microsoftonline.com/common/v2.0/.well-known/openid-configuration` in a browser. Find `jwks_uri` and open it. Count the keys and note their `kid` values. Then decode any Entra token that you own and find which `kid` signed it. For real tokens, use a local tool, never a website.

### When a token signing key may have been stolen

A **signing key** is the private key that makes your tokens genuine. Anyone holding a copy can make tokens your APIs will accept, without touching your systems. So there is no break-in to watch for, and a suspicion is enough to act.

Stop trusting the key first, and investigate afterwards. This is the order for a VaultPay partner token key:

1. Declare a high-severity incident and name one person to lead it.
2. Find what the key signs, which systems trust it and how long its tokens last.
3. Create a new key inside a key store that doesn't allow export, and start signing with it.
4. Remove the old public key from your published key set (**JWKS**).
5. Make every API refresh its cached keys, by restart or reload. Block the old key ID at the gateway as a backstop.
6. Accept that genuine old tokens fail now too, and tell partners to request new ones.

This differs from a planned **rotation**, where old and new keys overlap for a while. After a leak, overlap keeps the thief's tokens working.

Then hunt. Compare the token IDs that your APIs accepted with the IDs your token service really issued. A valid signature with no issue record is a forged token. Also find how the copy happened, or the new key may leak the same way.

**How you see it works:** a token signed with the old key must get `401` from every API, including ones you nearly forgot. Practise this once on a test key and time it. The slowest cache shows your real response time.

### The validation order, step by step

**The everyday analogy:** a border officer checks that the passport is real before reading the visa inside it. The reporting endpoint did the opposite: it read the visa first and believed it.

This is the order VaultPay now uses in every API. A maintained library does all of it for you. You still need to know it, so that you can set up the library correctly and review code that does not use one.

1. **Is it a correct JWS?** Three base64url parts, with a valid JSON header and payload. If you do not expect JWE, reject it. Reject anything with more or fewer parts.
2. **Is `alg` on the allow list?** `RS256` for Entra ID. Never `none`. Never an HMAC algorithm when you expect RSA.
3. **Is `typ` (type) what you expect?** For RFC 9068-style access tokens, `at+jwt`. Entra ID access tokens use `JWT`, so this check adds little for them. Check your issuer's docs.
4. **Find the key by `kid`** in the JWKS that you got from your configured issuer. If the `kid` is unknown, do one rate-limited refresh, then reject.
5. **Verify the signature.** Only now can you trust any claim. Every step before this reads data that the attacker controls. So these steps may only *select*, never *decide*.
6. **`iss`** equals the issuer you trust, exactly. For a single-tenant API, that is one string. For multi-tenant, it is a pattern that must match the token's own `tid` (Chapter 3 explains this in [Entra ID and authorisation models](#sec-entra-authz)).
7. **`aud`** equals your API's client ID or App ID URI. A valid token for *another* API is not a token for you.
8. **`exp` and `nbf`** with a small clock difference allowed, a few minutes at most.
9. **`tid`** is a tenant that you serve. For VaultPay's staff APIs, only VaultPay's workforce tenant.
10. **Token type.** Is this a user token or an app-only token, and is that type allowed here? Use `idtyp` (an optional claim that you turn on) or check if `scp` exists.
11. **`scp` or `roles`** contain what this endpoint needs: `scp` for delegated calls, `roles` for app-only calls and app-role checks.
12. **Only then, detailed authorisation** against your data: does `oid` in `tid` own invoice 10442?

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

> **Watch out!** The most common real mistake is not a missing signature check. It is a missing **audience** check. Microsoft Entra ID will give VaultPay's Angular SPA a token for Microsoft Graph. Suppose the invoices API checks the signature and issuer but not `aud`. Then that Graph token also works on the invoices API. Every token in the tenant becomes a key to every API.

**A worked example: where each bad token is stopped.**

| Token | Rejected at | Response |
|---|---|---|
| Monday's edited payload, original HS256 signature | Step 2: HS256 isn't on the allow list | 401 |
| Monday's `alg: none` token | Step 2 | 401 |
| A token signed with the tester's own RSA key | Step 4: `kid` not in Entra's JWKS, even after one refresh | 401 |
| A genuine Graph token from the same user | Step 7: wrong `aud` | 401 |
| A genuine invoices token from a different Entra tenant | Step 6: wrong `iss` | 401 |
| A genuine token with `Invoices.Read`, calling `POST /invoices` | Step 11 | 403 |
| A genuine token, Merchant B's invoice ID | Step 12 | 404 |

> **Boundary check:** the order protects you only if every step runs on every request. A cache of "already validated tokens" with the whole token text as the key is fine. A cache with `sub` as the key is not. A fake token with the same `sub` would find the cache entry and skip the signature check.

**Edge cases and exceptions:**

- **Steps 1 to 4 read attacker data.** That is allowed only to **select** an algorithm and key from your own lists. Logging the raw header is fine. Using its contents to find a key in another place is not.
- **Clock difference in both directions.** A `nbf` 30 seconds in the future is normal between servers. One hour in the future means a broken clock or a crafted (specially built) token.
- **The error message.** Return the same `invalid_token` for every failure in steps 1 to 9. If you say "wrong audience", you help an attacker find tokens that almost work.

> **Mini-challenge:** VaultPay's payouts API validates the signature, `iss`, `aud` and `exp`. It authorises with `[Authorize(Roles = "Payouts.Approve")]`. A background job has an app-only token with `Payouts.Approve` as an application permission. Anjali notices that the job can approve payouts "as" any user ID sent in the request body. What is missing?

<details><summary>Answer</summary>

The API does not separate **app-only** tokens from **delegated** user tokens. `roles` carries both app roles given to users and application permissions given to apps, so the attribute accepts both. For each endpoint, decide which token types are allowed.

For "a human approves this payout", require a delegated token (check that `scp` exists, or `idtyp` is `user`). Take the user from `oid`, never from the body. If a job really needs to act for users, design that clearly, with its own permission and an audit log. Do not share the human permission.

</details>

### SAML signatures: check what was signed, and watch expiry

**SAML** is an older sign-in standard that sends XML. The identity provider sends an **assertion**, a statement saying who the user is, and signs it with a key. The app checks it with the matching certificate. Two things go wrong often.

**Signature wrapping.** A signature covers one element of the XML, not the whole message. A weak app checks the signature on one element, then reads the user from another. Someone who can change the message can exploit that gap. The defence is to use a maintained SAML library and keep it patched. The app must read identity only from the exact element whose signature it checked. It should reject messages with extra or duplicate assertions, and unsigned ones. Also check the schema, audience, recipient, time window and reuse.

**Signing certificate expiry and rollover.** The signing certificate has an end date. When it passes, apps that check the date stop letting people in, often many apps on one day. Warning emails may go to one person who has since left. So send notices to a shared mailbox, and keep a list of certificates with owners.

To roll over safely, create the new certificate weeks early. Apps that read the provider's **metadata** (a published settings document) can pick it up themselves. Apps that import by hand need the new certificate before you make it active. If an app accepts only one, agree a short switch window and test at once. Keep a local admin sign-in for emergencies.

**How you see it works:** in a test tenant, confirm that the app refuses a message with a changed or unsigned assertion, using your security testers' agreed checks. For expiry, run a daily job that raises a ticket well before the date, and rehearse one rollover.

### Access tokens, ID tokens and refresh tokens

OpenID Connect and OAuth give out three types of token. Each one has one audience and is used in one place. Mixing them up is a design bug.

**The everyday analogy:** a train journey. The ID token is the receipt in your pocket: it tells **you** what you bought. The access token is the ticket the gate reads: it is for the gate, not for you to read. The refresh token is the season card that you show only at the ticket office to get new tickets. A good gate refuses a receipt. But if you give your season card to a stranger, they can print tickets for weeks.

| | ID token | Access token | Refresh token |
|---|---|---|---|
| Defined by | OpenID Connect Core | OAuth 2.0 (RFC 6749) | OAuth 2.0 (RFC 6749) |
| Audience | The **client app** (`aud` = client ID) | The **API** (`aud` = API ID) | The **authorisation server** |
| Purpose | "Who signed in, and how" | "This caller may do X at this API" | "Give me new tokens without bothering the user" |
| Format in Entra ID | JWT, always | JWT for your APIs; treat as opaque in the client | Opaque. Never parse it. |
| Default lifetime in Entra ID | About 1 hour | 60 to 90 minutes, random within that range. Longer for clients that support CAE | Up to 90 days for most clients, 24 hours for SPAs. Check the current docs. |
| Sent to | Nobody. The client reads it. | The API, in `Authorization: Bearer` | Only the token endpoint |
| Who validates | The client | The API | The authorisation server |

Look at the audience row. Three rules follow from it.

1. **Never send an ID token to an API as a credential.** Its audience is the client, not the API. An API that accepts ID tokens accepts any token created for any app in the tenant that the user signed in to.
2. **Clients must not read access tokens.** A client that parses access tokens breaks when the issuer changes the format. For example, only Microsoft Graph should validate Microsoft Graph access tokens. To know who is signed in, ask the API or use the ID token.
3. **Refresh tokens are the most valuable.** A refresh token can create new access tokens for weeks. Where you store it decides most of your architecture. That is why [Chapter 2](#sec-oauth-flows) spends so long on the browser.

**A worked example: a day in Pooja's mobile app.** At 08:00 a merchant's employee signs in. The app reads the ID token to show their name. It keeps the refresh token in the device's secure storage, and sends the access token to the receipts API.

At about 09:15 the API answers 401 because the token has expired. The app uses the refresh token to get a new access token and a **new** refresh token, and tries again. The user sees nothing.

At 17:30 the employee leaves the company. The leaver runbook (step list) revokes their sessions. The app's next refresh fails, so it signs them out.

**Edge cases and exceptions:**

- **Two refreshes at the same time.** Two app threads use the same refresh token at once. With rotation, one may get an error, and a simple app signs the user out. In the client, run refreshes one at a time.
- **The ID token expires but the session does not.** The ID token's expiry is not the session's expiry. Do not sign users out when it expires. The refresh flow handles it.
- **A "who am I" call with the ID token.** Teams send the ID token to their own API "just for the name". It works until someone copies the pattern to a sensitive endpoint. Give the API a scoped access token, even for small calls.

> **Boundary check:** short access tokens help only if you protect the refresh token. A refresh token stolen from browser storage keeps creating new access tokens. So where it is stored matters more than how long the access token lasts.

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

For years, "a JWT access token" meant whatever each company decided. **RFC 9068** (October 2021) makes it a standard. Under this standard (called a profile), an access token:

- has `typ: at+jwt` in the header, so nobody can mistake it for an ID token (which never has that type);
- carries `iss`, `exp`, `aud`, `sub`, `client_id`, `iat` and `jti`;
- carries authorisation in `scope`, and optionally `groups`, `roles` and `entitlements`;
- must be validated with the steps you just learnt, plus the `typ` check.

Microsoft Entra ID is older than the RFC and does not follow it exactly. It uses `typ: JWT`, `scp` instead of `scope`, and `azp` or `appid` instead of `client_id`. Libraries such as Microsoft.Identity.Web understand Entra's format.

Your own validator may need to accept tokens from several issuers. Then use RFC 9068 as the goal and map each issuer to it. Check the current docs for each issuer's exact claim names.

**In plain English:** RFC 9068 is a common format for access tokens, so an API can validate tokens from different companies in the same way. Think of a standard shipping label. The sender still decides what is in the box, but every depot can read the label.

> **Boundary check:** a standard format does not mean you can swap tokens. Each issuer still has its own keys, issuer string and audience. An API that trusts two issuers needs a separate trust entry for each.

> **Aha!** The `typ: at+jwt` check stops **token substitution**: an attacker gives an ID token where an access token is expected. If your issuer does not set it, the `aud` check does the same job. This works as long as your API's ID is never also a client ID that receives ID tokens.

### Opaque tokens and introspection

Not every access token is a JWT. An **opaque token** is a random reference, like a session ID, that means nothing alone. The API asks the authorisation server what it means. This is called **token introspection** (RFC 7662).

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
| Delay and load | Check on your own server | A network call for each request, or for each cache period |
| Privacy | Claims readable by the client and any proxy | Nothing to read |
| Availability | The API works if the identity provider is down for a short time | The API depends on the introspection endpoint |

A popular middle way is the **phantom token** pattern. The client on the internet gets an opaque token. The API gateway introspects it once and sends a short-life JWT to the internal services. The outside world sees nothing, and the inside services validate on their own.

**The everyday analogy:** a gift card. The card does not show its balance. The shop asks the card company every time. That is slower than cash, but the company can cancel a lost card immediately.

**A worked example: what introspection would cost VaultPay.** The numbers are illustrative. One merchant page load causes about five internal calls. If each service introspects, that is five network calls to the authorisation server per page, a few milliseconds each.

The authorisation server then carries the traffic of every service. If you introspect once at the gateway (the phantom token pattern), it is one call per page, and the internal JWT lives a minute or two.

**Edge cases and exceptions:**

- **You save introspection results in a cache.** Every second in the cache is a second when a revoked token still works. A 60-second cache gives a 60-second window. Choose it on purpose.
- **The authorisation server is down.** With introspection only, every API is down too. Decide before an outage whether a short cache may be used during it.

Microsoft Entra ID gives JWT access tokens for your APIs and has no public introspection endpoint for them. If you need opaque tokens on the outside, the gateway or a BFF swaps them.

"If every service asked every time, there'd be no gap at all," Sanjay says. "Why don't we do that?"

"Because we'd stop working whenever the sign-in service stops," Vivek says. "And one page would need five more calls."

They decide against it for now. Short-life Entra JWTs plus a BFF for the browser give most of the benefit.

### Revocation: the hard truth about self-contained tokens

A self-contained token is a promise that the issuer made *in the past*. The API checks the promise, not the present. Suppose the user is fired, the password is reset or the laptop is stolen one minute after the token was created. The token is still valid until `exp`.

There is no single fix. There are several layers of controls, and you choose how many layers the risk needs.

**Layer 1: short access-token lifetimes.** Entra ID access tokens last 60 to 90 minutes by default. Without other controls, that is the longest time a stolen access token works. VaultPay's `vp-auth` tokens lasted 30 days. That is about 480 times longer than the 90-minute worst case.

**Layer 2: refresh-token control.** Short access tokens help only if you control refresh. Entra ID refresh tokens replace themselves on every use. You can also revoke all of a user's refresh tokens and session cookies at once.

Microsoft Graph's `revokeSignInSessions` does that. Disabling an account, resetting a password and some risk events also cancel them. After revocation, the next refresh fails.

So a stolen *access* token stops working at the end of its lifetime, and no new one can be created.

**Layer 3: Continuous Access Evaluation (CAE).** CAE lets an API that supports it reject a token before `exp` when a serious event happens. These events are:

- a user is disabled or deleted;
- a password is changed or reset;
- MFA is turned on;
- refresh tokens are revoked;
- high user risk.

Microsoft's own services, Exchange Online, SharePoint Online and Teams, plus Microsoft Graph for Conditional Access sync, support it. Because these APIs can reject tokens early, Entra ID gives **longer** tokens to clients that support CAE, up to 28 hours.

It can take up to 15 minutes for an event to arrive, but IP-based location rules apply immediately. Only IP-based named locations are supported, and guest users are not. Using CAE-style revocation in *your own* APIs is more limited and more complex.

Check the current docs before you promise it to an auditor.

**Layer 4: your own deny list (block list).** For very high-risk actions, keep a small deny list by `oid` or by `jti`. By `oid`: the user was revoked at time T, so reject tokens with `iat` before T.

For example, a staff member is suspended at 14:00, and one line goes on the list. At 15:30, all their old tokens have expired, and the line can go.

It is one check per request. So keep it very small, in memory, and updated by events, not by asking again and again.

**Layer 5: step-up (extra sign-in) for dangerous actions.** Do not use a token created an hour ago to approve a £50,000 payout. Ask the user to authenticate again, for example with a recent MFA, for that one action.

In Entra ID, you use a Conditional Access **authentication context** plus a claims challenge (the API asks for more proof). [Chapter 3](#sec-entra-authz) explains it.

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

**The everyday analogy:** a hotel can cancel a lost key card at reception, but only doors that are online learn about it. An offline door keeps opening until the card expires. The layers are about two things: how many of your doors are online, and how soon cards expire.

Look at the path `Revoked --> Expired`. That is the real risk window. An API with no CAE and no deny list keeps serving a revoked user until the access token expires. Your job is to make that window short enough for the risk register to accept, and to write the number down.

**A worked example: the leaver, after the fix.** Times are illustrative. At 17:00 the account is disabled and `revokeSignInSessions` runs. At 17:00, an access token created at 16:50 still has up to 80 minutes left.

| Resource | When the leaver's access really stops |
|---|---|
| Microsoft Graph (supports CAE) | Within minutes of the event, at most 15 |
| VaultPay's own APIs, no CAE | When the access token expires: by about 18:20 at worst |
| The payout approval endpoint, which needs a sign-in in the last 10 minutes | At once: the step-up fails |
| Anything that needs a new token | At once: the refresh is refused |

**Edge cases and exceptions:**

- **Revocation runs late.** The window starts when the runbook runs, not when the person leaves. If someone leaves on Friday and the ticket is raised on Monday, you add three days. Automate it from the HR system.
- **Tokens saved in other services.** A service that saves a user's token to call another service keeps using it until it expires. Use short caches, with the same expiry rule.
- **Service principals leave too.** For a retired app, you must also revoke its client secret or certificate. Its app-only tokens follow the same lifetime rules.

> **Mini-challenge:** To make the leaver window smaller, Sanjay suggests an access-token lifetime of 5 minutes for every VaultPay API. What does that cost, and what would you suggest instead?
>
> <details><summary>Answer</summary>
>
> Every client refreshes about 12 to 18 times more often. This greatly increases load on the token endpoint. Users notice every short Entra problem. It also does not protect the riskiest actions better than step-up does.
> Lifetimes that you configure also have their own limits and rules in Entra, so check the current docs.
> A better plan: keep the default lifetime and revoke sessions at once in the leaver runbook. Require recent authentication for payouts and approvals. Keep a tiny deny list for the few admin APIs. Then write the worst case that remains into the control description.
>
> </details>

This is how CAE works with a resource that supports it, such as Microsoft Graph:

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

> **Auditor's view:** To test "access is removed quickly when someone leaves", the auditor picks some leavers. They compare the last successful access with the time the person left. VaultPay has Entra tokens, session revocation in the leaver runbook and access tokens of about an hour. So it can show these worst cases:
>
> - about 90 minutes for its own APIs;
> - minutes for Microsoft resources that support CAE;
> - no new tokens at all after revocation.
>
> Write that number in the control description. Then the auditor tests the control that you really have.

### Sender-constrained tokens: DPoP and mTLS

Every token so far is a **bearer** token. It works like cash: whoever holds it can spend it. The token pasted into a support ticket worked for a stranger, because nothing tied it to its real owner.

A **sender-constrained** token is more like a cheque written to a name. The API checks that the person who presents it can prove they are that name. There are two standard ways.

**Mutual TLS-bound tokens (RFC 8705).** The client signs in to the token endpoint with a TLS client certificate. The access token carries a hash (fingerprint) of that certificate in a `cnf` (confirmation) claim. The API checks that the TLS connection that brings the token uses the same certificate.

This is strong. But it needs client certificates everywhere, and TLS must end at a point where you can see the certificate. That is hard behind CDNs and gateways.

**DPoP, Demonstrating Proof of Possession (RFC 9449, September 2023).** The client creates its own key pair. Often the private key cannot be exported from the browser or the device's secure hardware. With every request, the client sends a short-life **DPoP proof**.

This is a small JWT signed with its private key. It names the HTTP method and URL and includes a hash of the access token. The authorisation server ties the access token to the thumbprint (fingerprint) of the public key (`cnf.jkt`).

A thief who steals the access token has no private key, so cannot make a valid proof.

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

**What about Entra ID?** Microsoft has its own proof-of-possession methods. There are signed-HTTP-request PoP tokens for some MSAL cases. There is also **token protection** in Conditional Access, which ties sign-in session tokens to a device for supported clients.

Support for standard RFC 9449 DPoP access tokens for your own APIs is a different question, and it changes. Check the current docs before you design around it. For VaultPay, this gives a practical order:

1. Short lifetimes and session revocation now.
2. Token protection for staff devices where supported.
3. DPoP if and when the platform supports it for VaultPay's APIs.

> **Watch out!** DPoP protects against **stolen tokens being used again**. It does not protect against an attacker who runs code *inside* your client, such as XSS in the SPA. That code can ask the client to sign proofs for it. With DPoP, a stolen token works only "while the attacker is on the page". DPoP does not replace XSS defences or the BFF.

**A worked example: the support ticket, used again with DPoP.** Back to week 1. An engineer pastes a full `Authorization` header into a ticket. A stranger tries it from a home IP address. With a DPoP-bound token, the stranger has the token but not the private key on the engineer's laptop.

They cannot make a proof whose key thumbprint matches `cnf.jkt`. So the first request returns 401 `invalid_dpop_proof`. The same pasted bearer token works until `exp`.

**Edge cases and exceptions:**

- **Proofs can be used again for a short time.** The API must remember each proof's `jti` for as long as it accepts it, across **all** instances. If not, one captured proof can be used again. Servers can also give a nonce (a one-time value) to keep proofs fresh.
- **Proxies change the URL.** `htu` must match the URL that the client called. A gateway that changes the host or path makes valid proofs fail. Compare with the external URL.
- **Clock difference on `iat`.** Mobile devices with wrong clocks create proofs that look old. A nonce from the server avoids depending on the client's clock.

> **Boundary check:** sender-constraining helps where tokens leak **in storage or in transit**: logs, tickets, proxies. It does nothing against code running in the client, and it adds key management to every client. Use it first for long-life and high-value tokens.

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

### Keep one token client, so the cache can work

**MSAL** is Microsoft's library for getting tokens. It keeps the tokens it receives in a cache, and that cache normally lives inside the client object, such as `ConfidentialClientApplication`. A new object starts with an empty cache.

So if a VaultPay service builds a new client for every request, every request goes to Entra. Calls get slower, and at a busy moment Entra can answer `429 Too Many Requests`. Then calls that need a token fail, although nothing is wrong with the APIs themselves.

Create the client **once** and share it, usually as a singleton registered at start-up. The same applies to Azure credential objects.

The right cache depends on whose token it is:

| Token | Where to cache it |
|---|---|
| The app's own token | In memory in one shared client is often enough |
| Tokens for signed-in users | A shared store such as Redis, so every instance can find them |

User token caches need a key for each user, encryption and a lifetime limit. Let the library choose the keys. A hand-written cache can hand one user's token to another.

Don't ask for a fresh token on purpose "to be safe". The library already renews tokens near expiry. Retry `429` only after the wait the response asks for.

**How you see it works:** log whether each token came from the cache or from Entra; MSAL reports the source in its result. After start-up, nearly all should come from the cache. Then load test, and check that token requests to Entra stay flat while your traffic grows.

## Boundaries, trade-offs and traps

Here you learn where each approach fits, and which mistakes make a token unsafe.

> [!CAUTION]
> Sharing one HS256 secret between services lets every service that can check tokens also create them.

### When to use it

- **Self-contained JWT access tokens** when many APIs, or many instances of one API, must validate the same caller without asking the issuer on every request. This is VaultPay's case: 20 microservices behind Azure API Management.
- **Asymmetric signing (RS256 or ES256)** when the verifier is not the issuer. Always use it for anything that crosses from one service to another.
- **Server-side sessions** for a browser that talks to its own backend. This includes the BFF: the browser gets a cookie and the BFF holds the tokens.
- **Opaque tokens with introspection** when you must revoke immediately and can accept an extra network call. Also when the token passes through parties who must not read claims.
- **CAE** for Microsoft resources and clients that support CAE, when revocation for leavers and risk must be almost immediate. The compliance reason is "timely removal of access" in SOC 2 and PCI DSS.
- **Sender-constrained tokens** for high-value, long-life credentials: refresh tokens in public clients, starting payments, admin APIs.

### When NOT to use it

"But `vp-auth` is ours, and it works," Amit says. "Why throw it away?"

"Who looks after its keys at night?" you ask. Everybody looks at the table.

"Exactly," Vivek says. "At Microsoft, that's somebody's job."

- **Do not run your own token issuer** unless identity *is* your product. VaultPay's `vp-auth` was four years of extra complexity that it did not need. Microsoft Entra ID, and Entra External ID for customers, already does this job with audited key management.
- **Do not use HS256 between services.** It is acceptable only when the signer and the verifier are the same program.
- **Do not use JWE to fix tokens with too much data.** Remove the sensitive claim instead.
- **Do not add mTLS-bound tokens** to internal Azure calls between services where a managed identity already proves who the caller is. You would run your own private PKI (certificate system) to solve a problem that the platform already solved. See [Chapter 4](#sec-managed-identity).
- **Do not build a deny list of every token.** Then you have built sessions again, with extra work. Deny lists are for a few high-risk exceptions.
- **Do not validate tokens that are not for you.** A client app should not validate Graph tokens. An API should not accept tokens made for another audience.

### Hard boundaries and security traps

**Token replay (using a token again).** A bearer token works for anyone who holds it, wherever it ends up. This could be a log line, a ticket, a browser extension or a proxy's debug output. Defences:

- Never log `Authorization` headers. Remove them in Application Insights and APIM diagnostics.
- Keep lifetimes short.
- Use sender-constrained tokens where available.

**XSS vs CSRF.** These two risks point in opposite directions. Teams often fix one and open the other.

- Tokens in `localStorage` are **safe from CSRF**, because the browser never attaches them automatically. But they are **fully open to XSS**. Any script on the page can read them and send them away.
- Tokens in `HttpOnly` cookies are **hidden from XSS** (script cannot read them) but **open to CSRF** (the browser attaches them to requests from other sites). So you need `SameSite` and an anti-forgery check.

Cookies win, because CSRF has simple and reliable defences, and token theft through XSS does not. [Chapter 2](#sec-oauth-flows) builds this.

**Broad roles in tokens (RBAC).** A token says `roles: ["Admin"]` for an API with 40 operations. One stolen token then gives access to everything. For example, a colleague who only reads reports could also approve payouts. Use narrow scopes for each ability (`Invoices.Read`, `Payouts.Approve`). Never use a role instead of checking who owns the object.

**Token bloat (tokens that are too big).** Every claim is sent on every request. Groups are the classic trap. Microsoft Entra ID will not put more than 200 groups into a JWT.

Above that, it adds an **overage** (too many) marker instead. Your app must then call Microsoft Graph to get the list. An app that does not handle overage silently loses permissions for exactly the users with the most access.

Use **app roles**, or "groups assigned to the application", not all security groups. Big tokens also hit header-size limits in proxies, often around 8 to 16 KB, and fail in confusing ways.

**Clock difference.** Allow a few minutes, not hours. If you allow 24 hours "to stop tests failing randomly", a one-hour token becomes a 25-hour token.

**Multi-tenant issuer validation.** Suppose a multi-tenant API accepts "any Entra tenant" and does not check `tid` against a list of customers. Then it accepts tokens from *any* organisation in the world, including one that an attacker creates for free. That is Month 1's crisis, in [Chapter 3](#sec-entra-authz).

**Logging claims.** It is fine to log `oid` and `tid`. Email, name and IP addresses are personal data. Log as little as possible, and set how long you keep it. For example, with an `oid` Vivek can find the right account, but a stranger who reads the log learns no name.

### How to choose

> **One rule:** Let the identity provider create tokens. Let a maintained library validate them. Keep tokens short-lived with narrow scopes. Keep long-life credentials out of the browser. Add introspection, CAE or proof-of-possession only where the risk register names a threat that a short lifetime does not cover.

"Can I have that in one breath?" Meera asks.

"Don't build it yourself, and don't let it live long," you say.

> **Mini-challenge:** for each case, choose the token design from the flowchart below. (a) The merchant Angular SPA calling VaultPay's own backend. (b) The nightly invoice export job calling the invoices API. (c) A new admin API that must block a suspended staff member within a minute, and does not support CAE.
>
> <details><summary>Answer</summary>
>
> (a) A session cookie, `HttpOnly` and `SameSite`, through the BFF. The browser never holds tokens. (b) A short-life JWT from client credentials, with the app-only role `Invoices.Export.All`. It is best to get it with a managed identity ([Chapter 4](#sec-managed-identity)). (c) A short JWT plus a small deny list by `oid`, updated by an event when staff are suspended. Or opaque tokens with introspection, if the admin API has little traffic and one call per request is acceptable.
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

These are things you can reuse, such as checklists and a list of threats to think about.

### Template 1: the JWT validation checklist

Copy this into every API's definition of done (what must be true before work is finished). This is VaultPay's version, filled in for the invoices API. Read the last column first, because a check without a test is only a hope. For example, row 6 uses a real and valid token, but it was made for another API:

| # | Check | VaultPay invoices API | Test that proves it |
|---|---|---|---|
| 1 | Library, not parsing written by hand | `Microsoft.Identity.Web` 4.x | Code review rule: no `Split('.')` near `Authorization` |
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

Rekha asks the same question about every row. "Somebody leaves today. How long does this one still work?"

"About 90 minutes, at worst," Vivek says about the first row. "I can't promise you zero."

"I don't need zero," Rekha says. "I need a number that's true."

| Token | Lifetime | Revocation path | Owner |
|---|---|---|---|
| Entra ID access token (staff APIs) | Default, 60 to 90 minutes | Session revocation stops refresh. Worst case about 90 minutes | Vivek |
| Entra ID access token, from clients that support CAE to resources that support CAE | Up to 28 hours | Serious events within 15 minutes, IP location immediately | Vivek |
| Refresh token (BFF, confidential client) | Entra default | `revokeSignInSessions` in the leaver runbook | Vivek |
| Refresh token (mobile apps) | Entra default | Same, plus app sign-out clears the broker cache | Pooja |
| Payout approval | Requires authentication within the last 10 minutes | Step-up via authentication context | Anjali |
| `vp-auth` tokens | **Retired** by week 6 | Shared secret rotated on day 1, then deleted | You |

### Template 3: STRIDE for token handling

Look at the last column. It isn't finished everywhere, and the table says so. For example, tokens in tickets and spreadsheets are only partly fixed.

| STRIDE | Threat to VaultPay's tokens | Control | Status |
|---|---|---|---|
| **S**poofing | Fake token using `alg: none` or key confusion | Fixed algorithms, keys from JWKS only | Fixed week 2 |
| **S**poofing | Any service creates tokens with the shared HS256 secret | Retire `vp-auth`. Entra ID signs with a private key that only it has | In progress |
| **T**ampering | Payload edited, signature not checked | Library validation on every API, tested with forged tokens | Fixed week 2 |
| **R**epudiation | Cannot prove who approved a payout | Log `oid`, `tid`, `azp` and the correlation ID (request tracking ID) for every approval | Fixed week 3 |
| **I**nformation disclosure | Bank details carried in token payloads | As few claims as possible. No personal or financial data in tokens | Fixed week 1 |
| **I**nformation disclosure | Tokens in logs, tickets and spreadsheets | Header redaction, secret scanning on tickets (Chapter 9) | Partly fixed |
| **D**enial of service | Random `kid` values force JWKS refreshes | Refresh rate-limited to once per 5 minutes, last known good keys kept | Fixed week 2 |
| **E**levation of privilege | Token for API A accepted by API B | `aud` check per API, tested | Fixed week 2 |
| **E**levation of privilege | App-only token acts as any user | Separate policies for delegated and app-only calls | Fixed week 3 |

For the full STRIDE method and a blank template, see [Chapter 6](#sec-threat-modeling).

### Template 4: the claims contract for a new API

When a team registers a new API with Vivek, they fill in this contract. It stops the idea "we will just put it in the token" before it starts.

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

This section shows how to do the checks in .NET with Microsoft Entra ID and Microsoft.Identity.Web.

This is the code that VaultPay releases in weeks 2 and 3. The goal is simple:

- Microsoft Entra ID creates every token.
- Azure API Management does a cheap first check at the edge.
- Every API validates fully, because the gateway is not the only way in.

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

> 🔗 **Deep dive:** why is the gateway check only a first filter? See [The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) and [the Gatekeeper pattern](#dp-ops-security/h-pattern-gatekeeper).
> To see how SwiftBite's services each validate tokens, read [tokens in every service](#services-gateways/h-tokens-in-every-service). Also read [senior interview Q39](#services-interview-senior/h-q39-how-should-jwt-validation-work-across-many-services).

### 1. The app registration: v2 tokens, scopes and app roles

Vivek registers the invoices API in VaultPay's workforce tenant, adds scopes and app roles, and changes it to v2.0 access tokens. These are the az CLI steps (the `--set` paths show the shape only, check the docs):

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

The scopes and app roles go into the app manifest (settings file), or into Bicep with the Microsoft Graph Bicep extension. This shows the shape only. Check the docs for the current extension version and property names:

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

Every VaultPay API now has the same few lines. This is the configuration:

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

`Microsoft.Identity.Web` already validates the signature (with keys from the discovery document), the issuer for your tenant, the audience and the lifetime. It also handles key changes through the `ConfigurationManager`. The `Configure` block above makes the defaults stricter.

It does not replace them. For simple cases, the library's `RequiredScope` and `RequiredScopeOrAppPermission` attributes check scopes for you. We write the policies out here so that you can see what is checked.

> **Watch out!** `MapInboundClaims = false` changes the claim *types* that your code sees. With mapping on, `scp` becomes a long URI and `oid` becomes `http://schemas.microsoft.com/identity/claims/objectidentifier`. Choose one setting for all your services and write it in the API standard. If not, one team's policies stop matching and nobody notices.

**Edge cases and exceptions:**

- **`tid` or `oid` is missing.** The `!` in `FindFirst("tid")!` throws an error if a token has no such claim. Entra access tokens always have them, but a token from a second issuer might not. Return 401, not 500.
- **The audience is the App ID URI, not the client ID.** Depending on how the client asked for the token, `aud` may be `api://vaultpay-invoices` or the GUID. Check which one your clients produce, and configure the one you expect. The library's docs explain how both are handled.

### 3. A manual validation, for when you need to see every step

Sometimes you cannot use the ASP.NET Core middleware. Examples are an Azure Functions isolated worker with a custom trigger, a message consumer that gets tokens in message properties, or a test setup. Then use `JsonWebTokenHandler` directly, and still never parse by hand:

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

Property names in `Microsoft.IdentityModel` change between major versions. Treat this as the shape only, and check the current docs for your version.

### 4. A minimal JWKS cache, to understand what the library does

Do not put this in production. `ConfigurationManager` does it better. But if you write one once, you quickly understand key rotation. It is also a good interview exercise.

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

This code makes four decisions in 40 lines:

- The JWKS URL comes from config, never from a token.
- Only one refresh runs at a time.
- Forced refreshes are rate-limited.
- A failed refresh keeps the last good keys.

The second check after `WaitAsync` makes the first and third points true. Without it, many tokens with random `kid` values would wait at the lock, and each would start its own refresh.

**Edge cases and exceptions:**

- **A failed scheduled refresh is tried again on every request.** `_loadedAt` does not change when the fetch fails, so each request tries again, one at a time. A production cache waits longer after a failure.
- **A timeout is not an `HttpRequestException`.** A cancelled or timed-out fetch throws `TaskCanceledException` and the request fails. Decide if this case should also use the last good keys.

### 5. The first check at the edge: Azure API Management

Azure API Management has a policy made for Entra ID tokens, `validate-azure-ad-token`. It rejects bad tokens before they reach a service, and gives you one place to see token failures. This shows the shape only. Check the docs for the current attributes:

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

What the policy *does not* do is just as important: no `trace` and no `log-to-eventhub` of request headers. Also set APIM diagnostics to hide the `Authorization` header, so that the gateway never becomes a place where tokens are collected.

Gateway validation is a first filter. Each API still validates fully. Without that, a wrongly routed call, a private endpoint or a future second gateway could skip the check.

> **Boundary check:** the gateway knows the token, not your data. It can reject a wrong audience or a missing scope. It cannot know that Merchant A is asking for Merchant B's invoice. The policy also adds a little delay to every call, so keep it simple.

### 6. The leaver runbook: revoke, don't wait

The Wednesday incident becomes three steps in the leaver runbook. The lifecycle workflow, started by HR, runs them (Chapter 3 automates it):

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

For the `vp-auth` shared secret, the day-1 action is to rotate it. This immediately cancels every 30-day token that exists. It also signs everyone out. Rajesh approved this after Sanjay explained the other choice.

### 7. Forged-token tests in CI

Meera's rule is "no service writes its own token parsing". Tests enforce it, not hope. Every API's integration tests run these against a test server:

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

> **Mini-challenge:** the fake-token tests above only expect 401. Name two tests that a reviewer should ask for that expect a different result, and say why they matter.
>
> <details><summary>Answer</summary>
>
> (1) A **real app-only token** (`idtyp` is `app`, with `Invoices.Export.All`) that calls `GET /invoices/{id}` should get **403**: signed in, but the wrong type of caller. This is the payouts mini-challenge from earlier, as a test. (2) A **real merchant token** that asks for another merchant's invoice should get **404**: the BOLA check. Tests with only fake tokens prove authentication. These two prove authorisation.
>
> </details>

### Security checklist

"Which point do teams forget?" Anjali asks.

"The last one," Vivek says. "Everybody remembers to switch the new service on. Nobody has a date for switching the old one off."

- [ ] No JWT parsing written by hand anywhere. A code-search rule flags `Split('.')` near `Authorization` and `DecodeBytes` on token parts.
- [ ] Every API uses `Microsoft.Identity.Web` 4.x, or `JsonWebTokenHandler` with a `ConfigurationManager`.
- [ ] Allowed algorithms fixed to `RS256`. Fake-token tests in CI for `none`, HS256-with-public-key, unknown key and `jku`.
- [ ] `iss`, `aud`, `exp`, `nbf` and `tid` validated, with a clock difference of 2 minutes or less.
- [ ] App registrations request v2.0 access tokens. The `idtyp` optional claim is enabled where APIs accept both user and app tokens.
- [ ] Separate authorisation policies for delegated and app-only calls.
- [ ] Ownership of every object checked against data, never against a request parameter alone.
- [ ] Signing keys never fixed in config. Metadata refresh rate-limited. Last good keys kept.
- [ ] No personal, financial or secret data in token claims.
- [ ] `Authorization` headers redacted in APIM diagnostics, Application Insights and any request logging.
- [ ] Group claims replaced by app roles; no token near the overage limit.
- [ ] The leaver runbook revokes sessions, and the worst-case window is written in the control description.
- [ ] Step-up authentication for payouts and other high-value actions.
- [ ] `vp-auth` secret rotated on day 1; service retired with a date.

## War stories

These short stories show token mistakes that are easy to miss in review and testing. Read the lesson after each one.

> **War story:** *The jwt.io commit.* Back to Monday. The reporting endpoint passed code review, because the reviewer also checked the token in jwt.io and it looked right. Nobody asked "who verified the signature?" because the token "came from our login". **Lesson:** in review, do not ask "does the token look right?". Ask "which line of code would reject a fake token that I made?". If nobody can point to it, it does not exist. VaultPay added the fake-token tests to the API template and made them required before merge.

> **War story:** *The certificate that someone pinned (fixed in config).* At 02:00 one Sunday, a partner organisation's API stopped accepting every token. Months earlier, an engineer had copied Entra ID's signing certificate into the API's config "to avoid a network call at startup". Microsoft changed the key, as it does from time to time, and the API could not learn the new one. The fix took ten minutes. Finding the problem took four hours, because the error said "signature validation failed", which sounds like an attack. **Lesson:** never pin issuer signing keys. Use discovery and JWKS, alert on `kid not found`, and write in the runbook that key rotation is an expected event.

> **War story:** *The roles that disappeared for the most senior people.* An organisation gave access to its finance app based on Entra group membership in the token. It worked in testing. In production, the finance director and two auditors could see nothing. Each of them was in more than 200 groups. So their tokens had an overage marker instead of a groups claim, and the app treated "no groups" as "no access". **Lesson:** use app roles for authorisation. If you must use groups, handle overage by calling Microsoft Graph, and test with an account that is in many groups.

## Interview corner

Practise explaining these ideas aloud. Try each answer before you read the model one.

**Q1. What's the difference between decoding and validating a JWT?**
Decoding means base64url-decoding the header and payload to read them. Anyone can do it, and it proves nothing. Validating means verifying the signature with a key that the validator chose from the trusted issuer's JWKS, with an algorithm that the validator fixed. Then you check issuer, audience, expiry, not-before and any tenant, scope or role rules. Only after validation can you trust any claim. More basics are in [Interview bank tier 1](#sec-interview-tier1).

**Q2. Explain the RS256-to-HS256 key confusion attack and how to prevent it.**
The API expects RS256 and holds the issuer's public key. The attacker changes `alg` to HS256 and signs a fake token with HMAC, using the public key bytes as the secret. A library accepts it if it lets the token choose the algorithm and uses "the key" again for HMAC. To prevent it: fix the allowed algorithms, keep symmetric and asymmetric keys as separate types, take keys only from your configured JWKS, and use a maintained library.

**Q3. An employee leaves. Their access token has 50 minutes left. What happens, and what can you do?**
If an API validates on its own and does not support CAE, the access token keeps working until it expires. Disabling the account and revoking sessions stops any refresh, so no new tokens are created. For resources that support CAE, a serious event such as a disabled account causes rejection within minutes. For your own high-risk APIs, add a small deny list of users or require step-up for sensitive actions. Then write the worst-case window into the control description for the auditors.

**Q4. Why shouldn't an API accept ID tokens?**
An ID token's audience is the client app. Its purpose is to tell the client who signed in. It is not limited to the API and carries no delegated permissions. An API that accepts ID tokens accepts a token created for *any* app that the user signed in to. That breaks least privilege and allows token substitution. APIs accept access tokens whose `aud` is the API.

**Q5. What does DPoP protect against, and what doesn't it protect against?**
DPoP ties an access token, and optionally a refresh token, to a key pair that the client holds. Each request carries a proof signed with the private key. The proof is tied to the HTTP method, URL and token hash.
A stolen token alone is useless, so it cannot be reused from logs, proxies and leaks. It does not protect against an attacker who runs code inside the client, such as XSS. That code can make the client sign proofs.
Check your identity provider's support before you design around it. More is in [Interview bank tier 2](#sec-interview-tier2).

## Check your understanding

1. What's the difference between `401` and `403`?

<details><summary>Answer</summary>

`401` means "I do not know who you are" (no token, or an invalid one). `403` means "I know who you are, and you may not do this". If you return `401` for a permission failure, clients go round the sign-in loop forever.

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

Refresh the JWKS once, with a rate limit, then look again. If the `kid` is still not there, reject the token. Never fetch a key from a URL inside the token.

</details>

5. You cannot make the leaver window zero for your own APIs today. Which would you choose first: CAE everywhere, or session revocation plus step-up?

<details><summary>Answer</summary>

Session revocation plus step-up. It works now with any API, stops new tokens immediately and protects the riskiest actions at once. CAE for your own APIs has more parts that can go wrong. Add it where the platform supports it.

</details>

6. Does DPoP stop XSS in the SPA from abusing the user's access?

<details><summary>Answer</summary>

No. Code running in the page can ask the client to sign proofs. DPoP stops a **stolen** token from being used somewhere else. It does not stop misuse from inside the client.

</details>

## Key takeaways

- **Authentication proves who you are. Authorisation decides what you may do, on every request, down to the object.** A valid token never answers "may this user see this invoice?".
- **Decoding is not validating.** First the signature, with a key and algorithm that the validator chooses. Then `iss`, `aud`, `exp`, `nbf`, `tid`, then scopes or roles, then ownership.
- **A shared HS256 secret across services lets every verifier create tokens.** Use asymmetric signing when the verifier is not the signer.
- **Keys rotate.** Get them from discovery and JWKS, refresh on an unknown `kid` with a rate limit, and never pin them.
- **Three tokens, three audiences.** ID tokens for clients, access tokens for APIs, refresh tokens for the token endpoint only.
- **Revocation is a design with layers**: short lifetimes, session revocation, CAE where supported, small deny lists, and step-up for the riskiest actions. Write the worst-case window down.
- **Bearer tokens are like cash.** Keep them out of logs and tickets. Sender-constrain the long-life ones when your platform allows.
- **Let the platform create tokens and a library validate them.** VaultPay's best security decision this month was to delete its own token service.

Next, [Chapter 2](#sec-oauth-flows) shows these tokens in action: which OAuth and OIDC flow each VaultPay client should use. It also shows why the browser should never hold a refresh token that it cannot protect. For the whole picture, start at [the VaultPay story](#sec-story) or go to [the cheat sheet](#sec-cheatsheet).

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
