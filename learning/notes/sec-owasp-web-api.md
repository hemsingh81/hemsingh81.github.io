---
title: Chapter 7 · OWASP Top 10 for web and APIs, with exploits and fixes
track: Security and Identity
date: 2026-12-02
summary: How VaultPay worked through a month-5 penetration test (BOLA, BFLA, SQL injection, stored XSS, CSRF, a CORS wildcard, SSRF into the instance metadata service, MD5 password hashes and mass assignment) by learning the mechanism behind each finding, fixing it in .NET and Azure, and mapping it to OWASP Top 10:2025 and the API Security Top 10 2023.
---

## In short

A penetration test report reads like a list of unrelated bugs. It isn't. Almost every finding on it is the same mistake in a different costume: **the server trusted something it should have checked.**

- It trusted an **ID in the URL**, so one merchant could read another merchant's invoices (BOLA).
- It trusted the **user's role was checked somewhere else**, so a merchant could call an admin endpoint (BFLA).
- It trusted **text to stay text**, so a search box became SQL and a note became JavaScript (injection and XSS).
- It trusted **the browser to only send requests the user meant**, so another site could change a setting (CSRF).
- It trusted **any website that asked**, so the CORS policy reflected every origin with credentials.
- It trusted **a URL a user typed**, so the receipt fetcher called the instance metadata service at `169.254.169.254` (SSRF).
- It trusted **a 1990s hash function**, so a legacy table of MD5 password hashes was one GPU-weekend from plain text.

This chapter takes the month-5 VaultPay pen test finding by finding. For each one you'll see the mechanism as exact HTTP, the vulnerable .NET code next to the fixed code, the Azure control that adds a second layer, and where it sits on **OWASP Top 10:2025** and the **OWASP API Security Top 10 2023**.

Three rules carry the whole chapter:

1. **Authorise every object and every function on the server, on every request.** The gateway can check *who* you are. Only the service that owns the data can check whether *this* invoice is *yours*.
2. **Keep data and code in separate channels.** Parameterise queries, pass arguments as arrays, encode output for the context it lands in, and add a Content Security Policy for the bug you missed.
3. **Shrink what the server can reach and what it reveals.** Allow-list outbound calls, block the metadata service, cap every resource, and fail closed with boring error messages.

The frontend halves of XSS, CSRF and CSP live in the framework tracks. This chapter is the source of truth for *why*. They show the framework code.

> 🔗 **Frontend implementation:** the Angular track's [HTTP, interceptors and security chapter](#ng-http/h-the-production-code) shows the XSRF interceptor and CSP setup, and the React track's [frontend security chapter](#react-security/h-the-production-code) shows sanitising, the BFF cookie pattern and the React2Shell lessons.

## The breach or audit failure

The report arrives at 07:12 on a Monday: 64 pages, eleven findings, two marked **Critical** in red. Revati opens it on the train, reaches page 3, reads the word "export", and misses her stop.

Month 5. Four months ago, VaultPay discovered that one merchant could read another merchant's invoices by changing an ID in the URL. Revati Dixit's team patched that endpoint within a day. Since then, Aniket Pawar has rebuilt the identity setup ([Chapter 3](#sec-entra-authz)), Keshav Nanda's leaked connection string has been rotated and secrets moved into Key Vault ([Chapter 4](#sec-managed-identity)), the network has been segmented ([Chapter 5](#sec-zero-trust)), and the instant-payouts feature now has a threat model ([Chapter 6](#sec-threat-modeling)).

Mukund Saran, the CISO, wants proof before the SOC 2 Type II observation window and the PCI DSS assessment. He books an external penetration test of the merchant web app, the React admin tools, the mobile API and the public partner API. Two testers, ten working days, grey-box: they get two merchant accounts, one support-staff account and the OpenAPI documents.

### Monday, 10:00: the readout

The external penetration tester shares a screen with eleven findings. Usha Raman, the compliance and audit manager, is taking notes for the auditors. Brijesh Talwar, the CEO, has joined "for ten minutes" because two enterprise deals depend on a clean report. He stays for ninety.

| ID | Finding | Severity | OWASP Top 10:2025 | API Security Top 10 2023 |
|---|---|---|---|---|
| F1 | Invoice PDF export returns any merchant's invoice when you change `invoiceId` | Critical | A01 Broken Access Control | API1 BOLA |
| F2 | A merchant user can call `PUT /api/admin/merchants/{id}/payout-limit` | Critical | A01 Broken Access Control | API5 BFLA |
| F3 | The receipt-image fetcher calls any URL, including `169.254.169.254` | High | A01 (SSRF now sits here) | API7 SSRF |
| F4 | Stored XSS: merchant notes run as script in the React support console | High | A05 Injection | Not its own 2023 category (injection was API8 in 2019) |
| F5 | SQL injection through the `sort` parameter of invoice search | High | A05 Injection | Not its own 2023 category (injection was API8 in 2019) |
| F6 | CSRF on the legacy cookie-based settings page (change payout email) | High | A01 Broken Access Control | n/a, a browser cookie flow rather than a token API |
| F7 | CORS reflects any `Origin` and allows credentials | High | A02 Security Misconfiguration | API8 Security Misconfiguration |
| F8 | `PATCH /api/merchants/me` accepts `plan` and `kycStatus` | High | A01 Broken Access Control | API3 Broken Object Property Level Authorization |
| F9 | 31,000 unsalted MD5 password hashes in the legacy reseller-portal table | High | A04 Cryptographic Failures | n/a (storage) |
| F10 | No rate limit on `POST /api/auth/otp/verify` or the CSV export | Medium | A07 Authentication Failures / A06 Insecure Design | API4 Unrestricted Resource Consumption, API6 Sensitive Business Flows |
| F11 | Stack traces and SQL text in 500 responses; Swagger UI live in production | Medium | A02 Security Misconfiguration, A10 Mishandling of Exceptional Conditions | API8, API9 Improper Inventory Management |

Revati goes quiet at F1. Her team fixed the BOLA bug on `GET /api/invoices/{id}` four months ago. F1 is the same bug on a *different* endpoint, the PDF export, written by a different developer six weeks before the original fix. Nobody had gone looking for its siblings.

> **War story:** This is the most common pattern in BOLA remediation. The team fixes the endpoint in the incident ticket. The bug lives in a *habit*, so it's in every endpoint written the same way. The fix has to be structural (a shared authorisation handler and a test that runs against every route), not a patch.

### Monday, 11:30: the finding that scares everyone

F3 is the one that makes Shobha Venkat, the CTO, lean forward. VaultPay lets merchants add a receipt by pasting an image URL. A worker on a VM scale set downloads it, runs OCR and attaches the result. The tester pasted `http://169.254.169.254/metadata/instance?api-version=2021-02-01`. The fetcher dutifully called it.

What came back was not a token. It was an error: **"Required metadata header not specified"**, which the receipt preview page displayed in full. Azure's Instance Metadata Service (IMDS) refuses any request without the `Metadata: true` header, and the fetcher didn't add custom headers. So the managed-identity token endpoint was not reachable *this time*.

"So we're fine?" asks Brijesh.

"We were lucky," says Mukund. "The tester also reached `http://payouts-internal.vaultpay.local/health` and the internal Elasticsearch on port 9200. And the error message told them exactly what to try next."

> **Attacker's view:** SSRF turns your server into my browser *inside your network*. I don't need your firewall rules to allow me. I need your server to make one request for me. Metadata services, internal admin panels and anything that "only trusts the VNet" are the prizes.

### Monday, 14:00: the auditors' question

Usha writes the question the QSA will ask on the first day: *"Show me how you prevent these classes of bug in all your software, not how you fixed these eleven."*

PCI DSS v4.0.1 expects documented secure-coding techniques that prevent common attacks in bespoke software, protection for public-facing web applications (an automated technical solution such as a WAF), and regular penetration testing. Several of these were future-dated requirements that took effect on 31 March 2025, so they're no longer "best practice". Check the standard's text for the exact requirement numbers in your assessment. SOC 2's common criteria ask the same thing in different words: change management, vulnerability management and monitoring that *operate effectively over the period*.

> **Auditor's view:** I don't fail you for having bugs. Everybody has bugs. I fail you when there's no *system* that would have found them: no secure-coding standard, no authorisation tests, no WAF on the payment-facing surface, no re-test evidence, and no owner for each finding.

### What you write on the whiteboard

You stand up and draw three columns.

| Trust mistake | Findings | Structural fix |
|---|---|---|
| Trusted the caller's claim about *which object* or *which function* | F1, F2, F6, F8 | Central authorisation: resource-based handlers, deny-by-default policies, DTOs, anti-forgery, and a BOLA test matrix in CI |
| Trusted *data to stay data* | F4, F5 | Parameterised queries, contextual encoding, sanitiser for rich text, strict CSP with nonces, Trusted Types |
| Trusted the *environment* | F3, F7, F9, F10, F11 | Egress allow-list, IMDS block, exact CORS allow-list, Argon2id with migration, rate limits, ProblemDetails without internals, inventory |

"Eleven findings, three habits," you say. "We fix the habits, then we fix the eleven, then we write the tests that stop the twelfth."

## The protocol and mechanism, step by step

### The two OWASP lists, and how they fit together

**In plain English:** OWASP's lists are ranked catalogues of the mistakes attackers exploit most. One covers web apps in general; the other zooms in on APIs.

**The everyday analogy:** a city's tourist map and its cycling map. Same streets, different detail. The tourist map tells you the dangerous districts; the cycling map shows every junction where riders get hurt. You need both to plan a safe route.

OWASP publishes several Top 10 lists. Two matter for VaultPay's web and API estate.

- **OWASP Top 10:2025** is the general web application list. The 2025 edition moved SSRF *into* A01 Broken Access Control and added two new categories: **A03 Software Supply Chain Failures** and **A10 Mishandling of Exceptional Conditions**. The release candidate was presented in November 2025. The final publication date isn't confirmed on owasp.org, so check the current docs before you quote one.
- **OWASP API Security Top 10 2023** is specific to APIs. It splits authorisation into three levels (object, property and function) because APIs expose those levels directly in their URLs and JSON bodies.

```mermaid
mindmap
  root((VaultPay pen test))
    Top 10 2025
      A01 Broken Access Control
        F1 BOLA export
        F2 BFLA payout limit
        F3 SSRF receipt fetcher
        F6 CSRF settings
        F8 Mass assignment
      A02 Security Misconfiguration
        F7 CORS wildcard
        F11 Swagger and stack traces
      A04 Cryptographic Failures
        F9 MD5 hashes
      A05 Injection
        F4 Stored XSS
        F5 SQL injection
      A07 Authentication Failures
        F10 OTP brute force
      A10 Exceptional Conditions
        F11 Verbose errors
    API Top 10 2023
      API1 BOLA
      API3 Property level
      API4 Resource consumption
      API5 BFLA
      API6 Business flows
      API7 SSRF
      API8 Misconfiguration
      API9 Inventory
```

> **Aha!** The API list exists because APIs make authorisation *visible*. A server-rendered page hides the invoice ID in a session. An API puts it in the URL, the object's fields in a JSON body and the function in the HTTP verb. Each one is a place an attacker can change a value. That's why the API list has three separate authorisation categories.

Supply chain (A03) has its own chapter. [Chapter 9](#sec-devsecops) covers SBOMs, signing and the compromised npm package. Logging and alerting (A09) runs through Chapters 4, 5 and 9.

> **Boundary check:** the lists are awareness documents, not standards. "We've covered the Top 10" doesn't mean secure, and an auditor won't accept it as a secure-coding standard on its own. Use them to organise findings and training; use a standard such as OWASP ASVS, plus your own threat models, to define what "done" means.

> **Mini-challenge:** Usha asks why F3, the SSRF, is filed under A01 Broken Access Control rather than "its own thing". What's the reasoning, and does it change the fix?

<details><summary>Answer</summary>

SSRF lets an attacker reach places their own access doesn't allow (the metadata service, internal hosts) by borrowing the server's network position and identity. That's an access-control failure, so the 2025 list folded it into A01; the API list still names it separately as API7. The fix doesn't change: no user-supplied URLs, connect-time checks, no identity on the fetcher and egress control. The mapping matters for the auditors' evidence table, not for the code.

</details>

### 1. BOLA and IDOR: "is this object yours?"

**In plain English:** the API lets you ask for a thing by its ID, and forgets to check that the thing is yours.

**Broken Object Level Authorization** (BOLA, API1) is the API name for what web testers call **Insecure Direct Object Reference** (IDOR). The API takes an object identifier from the client, loads the object, and returns it without checking that the caller is allowed to see *that particular object*.

The analogy is a hotel. The key card proves you're a guest (authentication). It opens the gym because guests may use the gym (function-level authorisation). It must *not* open room 412 just because you're a guest and you typed 412 (object-level authorisation). BOLA is a hotel where every key opens every room. Where the analogy breaks: hotel rooms are numbered in order, so guessing is easy; VaultPay's IDs are random. That makes BOLA slower to find, not any less real, because IDs leak.

Here's F1 as the tester ran it. Merchant A is Chai Corner Ltd. Merchant B is Brightline Studios. The tester logged in as a user of merchant A.

```mermaid
sequenceDiagram
    autonumber
    participant T as Tester, merchant A user
    participant FD as Azure Front Door
    participant AP as Azure API Management
    participant INV as Invoices API
    participant DB as Azure SQL
    T->>FD: GET /api/invoices/inv_7Hq2/pdf with Authorization Bearer token for merchant A
    FD->>AP: forward, WAF sees nothing unusual
    AP->>AP: validate-jwt passes, signature, issuer, audience, expiry all fine
    AP->>INV: GET /invoices/inv_7Hq2/pdf
    INV->>DB: SELECT * FROM Invoices WHERE Id = inv_7Hq2
    DB-->>INV: invoice row, MerchantId = merchant B
    INV-->>T: 200 OK, Content-Type application/pdf, merchant B invoice
    Note over T,INV: Every layer did its job. No layer asked whose invoice this is.
```

Notice that nothing failed. The token was valid. The WAF had no reason to block a well-formed GET. APIM correctly validated the JWT. The bug is a **missing question**, and the only component that can ask it is the one that has loaded the invoice and knows its owner.

Three myths keep BOLA alive:

- **"Our IDs are GUIDs, so they can't be guessed."** IDs leak. They appear in emails, logs, CSV exports, browser history, referer headers and support tickets. Unguessable IDs slow enumeration. They are not authorisation.
- **"The gateway checks the token."** The gateway checks *authentication* and coarse scopes. It doesn't know which merchant owns `inv_7Hq2`.
- **"The frontend only shows the user's own invoices."** The attacker isn't using your frontend.

#### The vulnerable code

This is the export endpoint as the tester found it.

```csharp
// VULNERABLE: authenticated, but no object-level check
[Authorize]
[HttpGet("/api/invoices/{invoiceId}/pdf")]
public async Task<IActionResult> ExportPdf(string invoiceId, CancellationToken ct)
{
    var invoice = await _db.Invoices
        .AsNoTracking()
        .SingleOrDefaultAsync(i => i.Id == invoiceId, ct);

    if (invoice is null) return NotFound();

    var pdf = await _pdf.RenderAsync(invoice, ct);
    return File(pdf, "application/pdf", $"{invoice.Number}.pdf");
}
```

#### The fixed code: scope the query, then authorise the object

There are two complementary fixes. Use both.

**Fix 1: scope every query to the caller's tenant.** The merchant ID comes from the server's own membership record for the signed-in user, never from the URL or body. If the row belongs to someone else, the query simply doesn't find it.

**Fix 2: a resource-based authorisation handler** for decisions that are richer than "same merchant", such as "accountants can read but not void", or "support staff can read when a ticket grants temporary access".

```csharp
// FIXED: the merchant comes from the server, not the request
[Authorize(Policy = "MerchantUser")]
[HttpGet("/api/invoices/{invoiceId}/pdf")]
public async Task<IActionResult> ExportPdf(string invoiceId, CancellationToken ct)
{
    var merchantId = await _membership.GetMerchantIdAsync(User, ct); // looks up oid + tid server-side

    var invoice = await _db.Invoices
        .AsNoTracking()
        .Where(i => i.MerchantId == merchantId)      // tenant scope in the query itself
        .SingleOrDefaultAsync(i => i.Id == invoiceId, ct);

    if (invoice is null) return NotFound();          // 404, not 403: don't confirm it exists

    var result = await _authz.AuthorizeAsync(User, invoice, InvoiceOperations.Export);
    if (!result.Succeeded) return NotFound();

    var pdf = await _pdf.RenderAsync(invoice, ct);
    return File(pdf, "application/pdf", $"{invoice.Number}.pdf");
}
```

```csharp
public static class InvoiceOperations
{
    public static readonly OperationAuthorizationRequirement Read   = new() { Name = nameof(Read) };
    public static readonly OperationAuthorizationRequirement Export = new() { Name = nameof(Export) };
    public static readonly OperationAuthorizationRequirement Void   = new() { Name = nameof(Void) };
}

public sealed class InvoiceAuthorizationHandler
    : AuthorizationHandler<OperationAuthorizationRequirement, Invoice>
{
    private readonly IMembershipService _membership;
    public InvoiceAuthorizationHandler(IMembershipService membership) => _membership = membership;

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        OperationAuthorizationRequirement requirement,
        Invoice invoice)
    {
        var member = await _membership.GetAsync(context.User);   // null if not a member of any merchant
        if (member is null || member.MerchantId != invoice.MerchantId) return; // never Succeed across tenants

        var allowed = requirement.Name switch
        {
            nameof(InvoiceOperations.Read)   => member.HasAny("Owner", "Accountant", "Viewer"),
            nameof(InvoiceOperations.Export) => member.HasAny("Owner", "Accountant"),
            nameof(InvoiceOperations.Void)   => member.HasAny("Owner"),
            _ => false
        };

        if (allowed) context.Succeed(requirement);
    }
}
```

Register it once with `builder.Services.AddScoped<IAuthorizationHandler, InvoiceAuthorizationHandler>();`. Every endpoint that touches an invoice now calls the same handler, so the next developer can't forget the merchant check without also deleting a visible line.

> **Aha!** Returning **404 instead of 403** for another tenant's object is deliberate. A 403 tells the attacker "this ID exists, it just isn't yours", which turns your API into an enumeration oracle. A 404 is indistinguishable from a typo.

The membership model behind `GetMerchantIdAsync` is small but it's where the truth lives. [Chapter 3](#sec-entra-authz) explains why VaultPay keeps it in its own database rather than in token claims.

```mermaid
erDiagram
    MERCHANT ||--o{ MEMBERSHIP : "has members"
    USER ||--o{ MEMBERSHIP : "belongs via"
    MEMBERSHIP }o--|| MERCHANT_ROLE : "grants"
    MERCHANT ||--o{ INVOICE : "owns"
    INVOICE ||--o{ INVOICE_PDF : "renders as"
    SUPPORT_GRANT }o--|| MERCHANT : "time-boxed access to"
    USER ||--o{ SUPPORT_GRANT : "staff receives"
    USER {
        string tid "Entra tenant ID"
        string oid "Entra object ID"
    }
    MEMBERSHIP {
        string merchantId
        string role "Owner, Accountant, Viewer"
    }
    INVOICE {
        string id "opaque, not authorisation"
        string merchantId "the only field that decides access"
    }
    SUPPORT_GRANT {
        string ticketId
        datetime expiresAt
    }
```

The key is `(tid, oid)`, not email. Emails change and can be re-assigned. The object ID of a user in a given tenant doesn't.

#### Belt and braces: row-level security in Azure SQL

For the invoices database, you add a second, independent check at the data tier with SQL Server **row-level security**. The API sets the merchant in the session context. A security policy filters every query, so even a future developer's raw SQL can't cross tenants.

```sql
CREATE SCHEMA sec;
GO
CREATE FUNCTION sec.fn_merchant_filter(@MerchantId nvarchar(64))
RETURNS TABLE WITH SCHEMABINDING
AS RETURN SELECT 1 AS ok
WHERE @MerchantId = CAST(SESSION_CONTEXT(N'merchant_id') AS nvarchar(64));
GO
CREATE SECURITY POLICY sec.InvoiceTenantPolicy
    ADD FILTER PREDICATE sec.fn_merchant_filter(MerchantId) ON dbo.Invoices,
    ADD BLOCK  PREDICATE sec.fn_merchant_filter(MerchantId) ON dbo.Invoices AFTER INSERT
WITH (STATE = ON);
```

```csharp
// On each connection, after opening: the value comes from the server-side membership lookup
await using var cmd = conn.CreateCommand();
cmd.CommandText = "EXEC sp_set_session_context @key = N'merchant_id', @value = @m, @read_only = 1;";
cmd.Parameters.Add(new SqlParameter("@m", merchantId));
await cmd.ExecuteNonQueryAsync(ct);
```

`@read_only = 1` stops later code on the same connection from changing it. Watch connection pooling: set the context on every open, which EF Core can do with a connection interceptor.

> **Watch out!** Row-level security is a *second* layer, not a replacement. It can't express "accountants may export but not void". Keep the resource-based handler in the API and treat RLS as the seatbelt for the day someone forgets.

> **Boundary check:** a tenant-scoped query answers "same merchant?", nothing finer. It can't express "accountants may export but not void", or an invoice shared with an outside auditor for 30 days. Those need the resource handler, and relationship-based rules need the model from [Chapter 3](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac).

**Edge cases and exceptions:**

- **Batch endpoints.** `GET /api/invoices?ids=a,b,c` with one foreign ID. Filter by tenant and return only the caller's rows; don't fail the whole batch in a way that reveals which ID exists.
- **Jobs are objects too.** `POST /api/exports` returns `job_51`; `GET /api/exports/job_51/download` must check the job's merchant, not just that the job exists. Async results are the most-forgotten BOLA.
- **Caches keyed by ID alone.** A rendered PDF cached under `inv_7Hq2` is served to whoever asks next. Include the tenant in every cache key, or authorise before reading the cache.
- **Nested routes.** `/api/merchants/{m}/invoices/{i}` must check that the caller belongs to `m` **and** that `i` belongs to `m`. Checking one isn't checking both.

> **Mini-challenge:** After the fix, a developer adds `GET /api/exports/{jobId}/download`. The export job row stores `RequestedByOid`, and the endpoint checks that the job exists and has finished. Merchant B's owner guesses a job ID. What happens, and what's the fix?

<details><summary>Answer</summary>

Merchant B downloads merchant A's export: the endpoint checks existence and status, not ownership. Store the job's `MerchantId`, scope the lookup by the caller's server-derived merchant, and return 404 for anything else. The route-generated test in Template 3 would fail on the day the route was added, because `FillRoute` needs to know who owns a job.

</details>

### 2. BFLA: "may you call this function at all?"

**In plain English:** an ordinary user reaches a button meant only for staff, because the server never checked their role, only the screen hid the button.

**The everyday analogy:** a supermarket's "Staff only" door with a sign but no lock. Customers don't usually push it. The one who does finds the stockroom, and the till float.

**Broken Function Level Authorization** (BFLA, API5) is the vertical version of BOLA. Instead of reaching *another tenant's object*, the caller reaches a *more privileged function*. F2 was a merchant user calling an admin endpoint that sets payout limits.

The cause was a familiar one. The admin endpoints lived in the same service as merchant endpoints. The React admin console only showed the "payout limit" screen to staff, and the controller had `[Authorize]` (any signed-in user) instead of `[Authorize(Policy = "PlatformAdmin")]`. The OpenAPI document listed the route, so the tester didn't even need to guess.

```mermaid
flowchart TD
    A["Request arrives"] --> B{"Token valid?<br/>signature, iss, aud, exp"}
    B -- "No" --> R1["401 Unauthorized"]
    B -- "Yes" --> C{"Function allowed?<br/>scope or app role for this route"}
    C -- "No" --> R2["403 Forbidden"]
    C -- "Yes" --> D{"Object allowed?<br/>owner, tenant, relationship"}
    D -- "No" --> R3["404 Not Found"]
    D -- "Yes" --> E{"Properties allowed?<br/>which fields may be read or written"}
    E -- "No" --> R4["400 or field dropped"]
    E -- "Yes" --> OK["200 OK with filtered fields"]
```

That flowchart is the whole of API authorisation. API2 lives in the first diamond, API5 BFLA in the second, API1 BOLA in the third and API3 BOPLA in the fourth. Every request in every VaultPay service must walk all four.

#### Deny by default

The single most effective BFLA control in ASP.NET Core is a **fallback policy**. Without it, an endpoint with no attribute is anonymous. With it, an endpoint with no attribute requires an authenticated user, and you add explicit, named policies for anything more.

```csharp
builder.Services.AddAuthorization(options =>
{
    // Any endpoint without an explicit policy requires a signed-in user
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();

    options.AddPolicy("MerchantUser", p => p
        .RequireAuthenticatedUser()
        .RequireClaim("scp", "invoices.read", "invoices.write")); // delegated scopes, space-separated in the token

    options.AddPolicy("PlatformAdmin", p => p
        .RequireAuthenticatedUser()
        .RequireRole("Platform.Admin"));                         // Entra app role, emitted as "roles"
});
```

Then move admin functions to a **separate API with a separate app registration and audience**. A merchant's token for `api://vaultpay-merchant-api` cannot be presented to `api://vaultpay-admin-api` because the audience check fails at APIM *and* at the service. That's BFLA prevention by architecture, not by remembering an attribute.

**A real-life example: what the route catalogue test printed.** In week 2, Revati's team adds a test that lists every endpoint and its authorisation metadata. Its first run on the merchant API, before the fixes:

| Route | Policy found | Test result |
|---|---|---|
| `GET /api/invoices/{id}` | `MerchantUser` | Pass |
| `PUT /api/admin/merchants/{id}/payout-limit` | None (plain `[Authorize]`) | Fail: admin route without `PlatformAdmin` |
| `GET /api/reports/legacy-summary` | None, and `[AllowAnonymous]` on the base controller | Fail: anonymous route not on the approved list |

Two failures, one of them nobody had noticed. Both routes now live in the admin API, and the test runs on every pull request.

> **Boundary check:** the fallback policy only guarantees **someone** is signed in. It doesn't decide **who** may call an admin function; a named policy does. And it never applies to an endpoint marked anonymous.

**Edge cases and exceptions:**

- **`[AllowAnonymous]` wins.** In ASP.NET Core it bypasses every authorisation attribute on the same endpoint, including `[Authorize(Policy = "PlatformAdmin")]`. One on a base controller opens every action that inherits it. Flag it in code review like an escape hatch.
- **The old version is still running.** `/api/v1/admin/...` without the policy, alongside `/api/v2/admin/...` with it. Authorisation fixes must reach every version and hostname, which is where API9 meets API5.
- **Method overrides.** Middleware that honours `X-HTTP-Method-Override` can turn a permitted `POST` into a `DELETE` that the policy never saw. Leave it off unless you need it.

> **Mini-challenge:** Revati suggests hiding admin routes from the public OpenAPI document as the fix for F2. Is that enough?

<details><summary>Answer</summary>

No. Hiding a route is obscurity, and the tester could have found it from the React admin bundle, an old Postman collection or simple guessing (`/api/admin/...` is the first thing anyone tries). Hiding it from public docs is still good hygiene, and the API inventory work under API9 should do it. The *fix* is a deny-by-default fallback policy, an explicit `PlatformAdmin` policy on the endpoint, and ideally a separate admin API with its own audience so a merchant token is rejected before the route is even matched.

</details>

### 3. Mass assignment and property-level authorisation

**In plain English:** the API lets you send, or receive, more fields than you should. Send `plan: enterprise` and you've upgraded yourself; receive `riskScore` and you've learnt something private.

**The everyday analogy:** a bank change-of-address form that also happens to have a box labelled "credit limit", and a clerk who types in every box that's filled. Nobody meant to offer that box. The clerk just copies the form.

**Broken Object Property Level Authorization** (API3) merges two older categories: *mass assignment* (writing fields you shouldn't) and *excessive data exposure* (reading fields you shouldn't).

F8 was the write side. The merchant settings endpoint bound the request body straight onto the Entity Framework entity.

```csharp
// VULNERABLE: the client controls every property of the entity
[HttpPatch("/api/merchants/me")]
public async Task<IActionResult> UpdateMe([FromBody] Merchant changes, CancellationToken ct)
{
    var merchant = await _db.Merchants.FindAsync([await CurrentMerchantId(ct)], ct);
    _db.Entry(merchant!).CurrentValues.SetValues(changes);   // copies Plan, KycStatus, PayoutLimit...
    await _db.SaveChangesAsync(ct);
    return NoContent();
}
```

The tester's request body was ordinary JSON with two extra fields.

```http
PATCH /api/merchants/me HTTP/1.1
Host: api.vaultpay.example
Authorization: Bearer eyJ...
Content-Type: application/json

{ "displayName": "Chai Corner", "plan": "enterprise", "kycStatus": "Verified" }
```

The response was `204 No Content`, and the merchant was now an enterprise customer with verified KYC.

The fix is a **request DTO that contains only the fields the caller may change**, plus a response DTO that contains only the fields the caller may see.

```csharp
public sealed record UpdateMerchantProfile(
    [property: StringLength(80, MinimumLength = 2)] string DisplayName,
    [property: Url] string? WebsiteUrl,
    [property: StringLength(200)] string? SupportEmail);

[HttpPatch("/api/merchants/me")]
public async Task<IActionResult> UpdateMe([FromBody] UpdateMerchantProfile body, CancellationToken ct)
{
    var merchantId = await CurrentMerchantId(ct);              // resolve first: no await inside the query lambda
    var merchant = await _db.Merchants.SingleAsync(m => m.Id == merchantId, ct);
    merchant.DisplayName  = body.DisplayName;
    merchant.WebsiteUrl   = body.WebsiteUrl;
    merchant.SupportEmail = body.SupportEmail;               // explicit, reviewable, boring
    await _db.SaveChangesAsync(ct);
    return NoContent();
}
```

`Plan` changes through the billing service after a payment. `KycStatus` changes only through the KYC provider's signed webhook. Neither has a public write path at all.

On the read side, the same rule applies. The support console's merchant view used to serialise the whole entity, including the bank account's last digits and the internal risk score. Now each audience gets its own response record. To make unknown fields a loud failure rather than a silent one, turn on strict JSON handling so a request with `plan` in it gets a 400 rather than being quietly ignored.

At the re-test, the tester's same request body gets something like this back (the exact message text varies by version), and the attempt is visible in the logs:

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json

{ "title": "One or more validation errors occurred.", "status": 400,
  "errors": { "$.plan": [ "The JSON property 'plan' could not be mapped to any .NET member." ] },
  "traceId": "00-4bf92f35...-01" }
```

```csharp
// Controllers ([HttpPatch] actions like UpdateMe) read MVC's JSON options:
builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow);

// Minimal APIs read a separate set, so set both if you use both:
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow);
```

> **Watch out!** AutoMapper-style "map everything with the same name" configurations reintroduce mass assignment the moment someone adds a property to the entity. If you use a mapper for requests, use explicit member lists, and add a unit test that fails when the entity gains a property that the DTO mapping doesn't mention.

> **Boundary check:** DTOs control **which** fields can be written, not **what values** are allowed. `DisplayName` can still be 80 characters of script for the support console to render, which is why output encoding (section 5) still applies.

**Edge cases and exceptions:**

- **JSON Patch.** A `JsonPatchDocument<Merchant>` endpoint accepts `{"op": "replace", "path": "/plan", "value": "enterprise"}`. Bind patches to the DTO type, never the entity, and allow-list the paths.
- **Nested objects.** A DTO with an `Owner` property of type `User` reopens mass assignment one level down. Nested DTOs must be DTOs all the way down.
- **Query-driven reads.** OData `$select` and `$expand`, or GraphQL, let the client choose fields. Expose a view model, not the entity set, or the client can select `riskScore` itself.

> **Mini-challenge:** A developer adds a `[JsonIgnore]` attribute to `Merchant.Plan` and keeps binding the entity, "so `plan` can never be set". Is F8 fixed?

<details><summary>Answer</summary>

Only for `Plan`, and only until the next property. `KycStatus`, `PayoutLimit` and whatever is added next month are still writable, and the read side still leaks every field without the attribute. It also hides `Plan` from responses that legitimately need it. The fix is a request DTO containing only the writable fields, so new entity properties are safe by default.

</details>

### 4. Injection: when data becomes code

**In plain English:** if you build a command by gluing user text into it, the user can rewrite the command. Send the command and the user's values separately, and the user can only ever be a value.

**The everyday analogy:** dictating a letter to a typist who types every word you say, including "full stop, new paragraph, and also cancel my standing orders". A form with separate boxes for "name" and "amount" can't be talked into anything; whatever you write in the name box stays a name.

Injection is one idea applied to many interpreters. Your code builds a string that some interpreter will parse: SQL, a NoSQL query, a shell command, LDAP, HTML or a template. If user input is pasted into that string, the user can change its *structure*, not just its values.

The cure is always the same: **send code and data through separate channels**. A parameterised SQL query sends the statement text and the parameter values separately, so the database never parses the value as SQL. An argument array sends each argument separately, so the shell never parses it.

```mermaid
flowchart LR
    U["User input"] --> Q{"How does it reach<br/>the interpreter?"}
    Q -- "Pasted into the<br/>command string" --> BAD["Interpreter parses input<br/>as code: injection"]
    Q -- "Sent as a parameter<br/>or argument array" --> GOOD["Interpreter treats input<br/>as a value only"]
    Q -- "Used as an identifier<br/>such as a column name" --> AL["Map to an allow-list<br/>of known identifiers"]
    AL --> GOOD
    Q -- "Rendered into HTML" --> ENC["Encode for the context:<br/>HTML, attribute, URL, JS"]
    ENC --> GOOD
```

#### SQL injection (F5)

Invoice search let users sort by a column. The developer had parameterised the search text correctly and then concatenated the sort column, because you can't pass an identifier as a parameter.

```csharp
// VULNERABLE: sort is concatenated into the SQL text
public Task<IEnumerable<InvoiceRow>> Search(string merchantId, string text, string sort) =>
    _conn.QueryAsync<InvoiceRow>(
        $"SELECT Id, Number, Customer, Amount, IssuedOn FROM dbo.Invoices " +
        $"WHERE MerchantId = @merchantId AND Customer LIKE @text " +
        $"ORDER BY {sort}",                                  // <- the hole
        new { merchantId, text = $"%{text}%" });
```

The tester's payload was a boolean probe shape in the `sort` parameter, something like `(CASE WHEN 1=1 THEN Number ELSE Amount END)`, and watched the ordering change. That's enough to read the database one bit at a time. Nothing about this needed a quote character, which is why "escape single quotes" isn't a defence.

The fix has two parts: parameters for values, and an **allow-list** for identifiers.

```csharp
private static readonly IReadOnlyDictionary<string, string> SortColumns =
    new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["number"]   = "Number",
        ["customer"] = "Customer",
        ["amount"]   = "Amount",
        ["issued"]   = "IssuedOn",
    };

public Task<IEnumerable<InvoiceRow>> Search(string merchantId, string text, string sort, bool desc)
{
    if (!SortColumns.TryGetValue(sort, out var column)) column = "IssuedOn";  // unknown -> safe default
    var direction = desc ? "DESC" : "ASC";                                     // from a bool, never a string

    var sql = $"""
        SELECT TOP (200) Id, Number, Customer, Amount, IssuedOn
        FROM dbo.Invoices
        WHERE MerchantId = @merchantId AND Customer LIKE @text
        ORDER BY {column} {direction}
        """;                                                                   // only allow-listed text is interpolated
    return _conn.QueryAsync<InvoiceRow>(sql, new { merchantId, text = $"%{text}%" });
}
```

With Entity Framework Core, the trap is the difference between two methods that look identical.

```csharp
// VULNERABLE: FromSqlRaw with an interpolated string concatenates the value
var rows = _db.Invoices.FromSqlRaw($"SELECT * FROM dbo.Invoices WHERE Customer = '{name}'");

// SAFE: FromSql (EF Core 7+) takes a FormattableString and turns {name} into a DbParameter
var rows = _db.Invoices.FromSql($"SELECT * FROM dbo.Invoices WHERE Customer = {name}");
```

LINQ queries are parameterised by EF Core automatically, which is the best reason to prefer them.

> **Boundary check:** parameters protect values in **this** statement. They don't protect identifiers, `LIKE` wildcards or SQL that someone else builds later with the stored value. A `%` typed into the search box is still a valid parameter that can make the query scan every row; escape wildcards if that matters.

**Edge cases and exceptions:**

- **Second-order injection.** A customer name is saved safely through a parameter. A month later, a nightly report concatenates it into dynamic SQL. The input was safe; the reuse wasn't. Every query, including batch jobs, parameterises.
- **Dynamic SQL inside stored procedures.** Calling a procedure with parameters is safe only if the procedure doesn't glue them into a string and run it with `EXEC`. Inside it, use `sp_executesql` with parameters too.
- **Logs as an interpreter.** A value with line breaks can forge log entries. Structured logging with typed fields keeps values as values.

Finally, the database identity should be unable to do damage even if injection slips through. The invoices API's managed identity gets `db_datareader` and `db_datawriter` on its own schema only, never `db_owner`, and connects with Entra authentication rather than a SQL password ([Chapter 4](#sec-managed-identity)).

> **Mini-challenge:** The reports team moves invoice search into a stored procedure, `dbo.SearchInvoices @merchantId, @text, @sort`, called with parameters from C#. Inside, it builds `'... ORDER BY ' + @sort` and runs it with `EXEC`. Is F5 fixed?

<details><summary>Answer</summary>

No. The concatenation moved from C# into T-SQL, and `@sort` still becomes part of the statement text. Map `@sort` to a known column with a `CASE` expression or an allow-list inside the procedure, or keep the allow-list in C# and pass only known column names.

</details>

#### NoSQL injection

NoSQL databases have query languages too, and they inject too. Two shapes matter for VaultPay.

**Azure Cosmos DB for NoSQL** uses a SQL-like dialect. Concatenating into it is SQL injection with a different hat. Use `QueryDefinition` with parameters.

```csharp
// VULNERABLE
var q = new QueryDefinition($"SELECT * FROM c WHERE c.merchantId = '{merchantId}' AND c.status = '{status}'");

// FIXED
var q = new QueryDefinition("SELECT * FROM c WHERE c.merchantId = @m AND c.status = @s")
    .WithParameter("@m", merchantId)
    .WithParameter("@s", status);
var it = container.GetItemQueryIterator<ReceiptDoc>(q,
    requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(merchantId) });
```

Using the merchant as the partition key is a nice bonus: a query scoped to one partition physically can't return another merchant's documents.

**MongoDB-style operator injection** happens when a JSON body is bound to a loosely typed filter. The reseller portal's old login endpoint accepted the body as a `BsonDocument` and passed it to `Find`. The payload shape is a JSON object where a string was expected, such as `{"email": "a@example.com", "password": {"$ne": null}}`, meaning "password is not null", which is true for everyone. The fix is to bind to a typed DTO with `string` properties and build filters with the driver's typed builders, so an object can never arrive where a string should be. (The bigger fix for that endpoint is in section 9: VaultPay shouldn't be checking passwords there at all.)

#### Command injection

The receipt worker originally shelled out to an image tool to normalise uploads.

```csharp
// VULNERABLE: a shell parses the whole string, including the user-supplied file name
Process.Start("/bin/sh", $"-c \"convert {originalFileName} -resize 2000x2000 /tmp/out.png\"");
```

A file name containing shell metacharacters (a semicolon followed by another command) becomes a second command. The fixes, in order of strength:

1. **Don't run a process.** Use an in-process image library.
2. If you must, **don't use a shell**. Set `UseShellExecute = false`, pass each argument through `ArgumentList` (which is never parsed by a shell), and never use user-supplied file names. Generate a GUID name.
3. Run the worker with **no network egress it doesn't need** and a read-only file system except a scratch directory, so a missed bug can't go far.

```csharp
var psi = new ProcessStartInfo("/usr/bin/convert") { UseShellExecute = false, RedirectStandardError = true };
psi.ArgumentList.Add(safeInputPath);        // a path you generated, e.g. /scratch/3f1c...e2.jpg
psi.ArgumentList.Add("-resize");
psi.ArgumentList.Add("2000x2000");
psi.ArgumentList.Add(safeOutputPath);
using var p = Process.Start(psi)!;
await p.WaitForExitAsync(ct);
```

> **Aha!** Every injection fix in this section has the same shape: *the interpreter receives your code and the user's data in separate containers*. Remember that shape. In [Chapter 8](#sec-owasp-llm) you'll meet an interpreter, the language model, that has **no** separate container for data, which is why prompt injection can't be fixed the same way.

### 5. Cross-site scripting: when a note becomes a program

**In plain English:** an attacker gets text onto your page that the browser runs as a program, and that program acts as whoever is looking at the page.

**The everyday analogy:** a shop window where customers may pin up small cards. One "card" is actually a tiny loudspeaker that tells every passer-by, in the shop owner's voice, to hand their keys to the man at the door. People trust it because it's in **your** window.

**Cross-site scripting** (XSS) is injection into a web page. The interpreter is the browser, and the "query language" is HTML and JavaScript. If attacker-controlled text reaches the page in a way the browser parses as markup or script, the attacker's code runs **with your origin's privileges**: it can read the page, call your APIs as the signed-in user and change what the user sees.

There are three flavours, and they differ only in *where the payload travels*.

| Type | Where the payload lives | VaultPay example |
|---|---|---|
| **Stored** | Saved on the server, served to other users later | F4: a merchant note shown to support staff |
| **Reflected** | In the request, echoed straight back in the response | The legacy settings page echoing a `message` query parameter through `@Html.Raw` |
| **DOM-based** | Never reaches the server; client-side code moves it from a source (URL, `postMessage`, storage) to a sink (`innerHTML`, `eval`, `href`) | An admin-tool tab reading `location.hash` into `innerHTML` |

F4 was stored XSS, the most dangerous kind because the victim does nothing unusual. Merchants can add internal notes to their profile ("closed on Sundays", "ask for the finance team"). The React support console showed notes as "rich text" so support staff could see bold and links. The developer used `dangerouslySetInnerHTML`. The name was a warning. It wasn't heeded.

```mermaid
sequenceDiagram
    autonumber
    participant M as Attacker with a merchant account
    participant API as Merchants API
    participant DB as Azure SQL
    participant S as Support agent browser
    participant ADM as Admin API via BFF
    M->>API: POST /api/merchants/me/notes with JSON body containing an img tag with an onerror handler
    API->>DB: INSERT note text as received
    API-->>M: 201 Created
    Note over S: Days later, the merchant raises a support ticket
    S->>ADM: GET /admin/merchants/m_481/notes with the BFF session cookie
    ADM-->>S: 200 OK, note text returned as stored
    S->>S: React renders the note with dangerouslySetInnerHTML, the onerror handler runs
    S->>ADM: fetch GET /admin/merchants with the same cookie, sent automatically
    ADM-->>S: 200 OK, merchant list, the script now holds it
    Note over S,ADM: The script acts as the support agent. HttpOnly stops cookie theft, not cookie use.
```

The payload shape was the classic one, shown here only so you recognise it in a log:

```html
<img src="x" onerror="alert(document.domain)">
```

The tester's proof of concept went one step further and called an admin endpoint from inside the support agent's browser. That's the key lesson in step 9 of the diagram: **an `HttpOnly` cookie can't be *read* by script, but script running on your origin can still *use* it**, because the browser attaches it to same-origin requests. HttpOnly limits token *theft*. It doesn't stop XSS from acting as the user while the page is open.

#### The fixes, layered

1. **Encode on output, for the context.** This is the primary fix. HTML body, HTML attribute, URL and JavaScript string each need different encoding. Every modern framework does the HTML-body case for you:
   - Razor encodes `@value` automatically. `@Html.Raw(value)` turns that off.
   - React escapes `{value}` in JSX. `dangerouslySetInnerHTML` turns that off.
   - Angular sanitises bound values. `bypassSecurityTrustHtml` turns that off.

   So the rule becomes simple and greppable: **every escape hatch needs a security review**, and your static analysis should flag `Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML` and `eval`.

2. **If you need rich text, sanitise with an allow-list, on the way out.** Render notes as Markdown with raw HTML disabled, or run the HTML through a maintained sanitiser (DOMPurify in the browser, or a server-side equivalent) that allows a short list of tags such as `b`, `i`, `a` and `p`, strips every `on*` attribute and only permits `https:` links. Sanitising on output means a sanitiser upgrade protects old data too.

3. **Validate URL schemes.** A link whose `href` is `javascript:...` is script. Allow `https:` and `mailto:` only. Recent React versions block `javascript:` URLs, but validate the scheme server-side anyway, because other clients render the same data.

4. **Add a strict Content Security Policy** so the bug you missed can't run. This is defence in depth, not the fix.

5. **Turn on Trusted Types** where supported, so DOM sinks such as `innerHTML` only accept values produced by a reviewed policy. This kills most DOM XSS at the source.

#### Content Security Policy with nonces

A CSP is a response header that tells the browser which scripts it may run. The old approach was a domain allow-list (`script-src 'self' cdn.example.com`), which is routinely bypassed through JSONP endpoints and script gadgets on allowed hosts. The modern approach is a **nonce-based strict CSP**: each response carries a random nonce, only `<script>` elements with that nonce run, and `'strict-dynamic'` lets those trusted scripts load their own dependencies.

```http
Content-Security-Policy: default-src 'self'; script-src 'nonce-r4nd0mBase64==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; require-trusted-types-for 'script'; report-to csp
Reporting-Endpoints: csp="https://csp-reports.vaultpay.example/r"
```

An injected `<img onerror=...>` doesn't run under this policy, because inline event handlers aren't allowed without `'unsafe-inline'`, and an injected `<script>` has no nonce.

The nonce must be **fresh per response and unpredictable**. That has an architectural consequence: a purely static SPA served from a CDN can't put a per-response nonce into `index.html`. VaultPay's options:

- Serve `index.html` from the **BFF**, which generates the nonce, sets the header and stamps it on the script tags. The JavaScript bundles themselves can stay on the CDN, because `'strict-dynamic'` trusts what the nonced loader loads.
- Or use a **hash-based** CSP (`'sha256-...'`) for the fixed bootstrap script, computed at build time.

```csharp
// BFF middleware: a fresh nonce per response, shared with the page renderer through HttpContext.Items
app.Use(async (ctx, next) =>
{
    var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(16));
    ctx.Items["csp-nonce"] = nonce;
    ctx.Response.Headers.ContentSecurityPolicy =
        $"default-src 'self'; script-src 'nonce-{nonce}' 'strict-dynamic'; object-src 'none'; " +
        "base-uri 'none'; frame-ancestors 'none'; form-action 'self'; " +
        "require-trusted-types-for 'script'; report-to csp";
    ctx.Response.Headers["Reporting-Endpoints"] = "csp=\"https://csp-reports.vaultpay.example/r\"";
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next();
});
```

Roll it out with `Content-Security-Policy-Report-Only` first, read the reports for two weeks, fix what breaks, then enforce.

> 🔗 **Frontend implementation:** the framework halves are in the [Angular HTTP and security chapter](#ng-http/h-how-it-works-in-plain-english) (Angular's built-in sanitiser, `ngCspNonce` and the XSRF interceptor) and the [React frontend security chapter](#react-security/h-how-it-works-in-plain-english) (escaping, `dangerouslySetInnerHTML` with DOMPurify, Trusted Types and the BFF cookie pattern).

> **Watch out!** A CSP that contains `'unsafe-inline'` for scripts is mostly decoration. Many teams add it "temporarily" to get a legacy widget working and never remove it. Track it as a risk-register item with an owner and an expiry date.

> **Boundary check:** a strict CSP stops injected **script**. It doesn't stop injected **HTML**: a fake "session expired, sign in again" form or a misleading link can still appear. `form-action 'self'` and output encoding handle those; CSP is the seatbelt, not the brakes.

**Edge cases and exceptions:**

- **Uploaded SVG logos.** An SVG is an XML document that can carry script. Served from VaultPay's own origin and opened directly, it runs there. Serve user uploads from a separate domain, with `Content-Disposition: attachment` where you can.
- **Sanitise, then change.** Sanitising HTML and then editing it (adding classes, rewriting links) can create markup the sanitiser never saw. Sanitise last, immediately before rendering.
- **Data that leaves the page.** The same note text in a CSV export can start with `=` and become a spreadsheet formula. Each destination needs its own encoding.

> **Mini-challenge:** The notes fix renders plain text, and the CSP is enforced. A merchant uploads an SVG as their profile logo, and the support console shows it with an image tag. Is there still an XSS risk?

<details><summary>Answer</summary>

Not through the image tag: browsers don't run scripts in SVGs loaded as images. The risk is a support agent opening the logo URL directly, or a page embedding it as an object, which renders it as a document on VaultPay's origin, where its script can run. Serve uploads from a separate, cookie-less domain, set `Content-Disposition: attachment`, and add a CSP on the upload domain too.

</details>

### 6. CSRF and SameSite: requests the user never meant

**In plain English:** another website makes your browser send a request to VaultPay, and the browser helpfully attaches your VaultPay cookie, so VaultPay thinks you meant it.

**The everyday analogy:** a forged letter on your own headed paper asking the bank to change your address. A bank that only checks the letterhead (the cookie) is fooled. A bank that also checks a signature only you can produce (the anti-forgery token) isn't. Where the analogy breaks: the forger never sees the bank's reply, and doesn't need to; the address change was the goal.

**Cross-site request forgery** (CSRF) is the mirror image of XSS. XSS runs attacker code *on your origin*. CSRF runs no code on your origin at all. It makes the **user's browser** send a request *to* your origin from somewhere else, and relies on the browser **automatically attaching your cookies**.

F6 was on the one part of VaultPay that still used classic cookie sessions: the legacy MVC settings pages that let a merchant change the email address that receives payout notifications. Years ago, the session cookie was set to `SameSite=None` so that an embedded partner widget could work. That decision quietly turned off the browser's best CSRF protection.

```mermaid
sequenceDiagram
    autonumber
    participant V as Merchant owner browser
    participant E as evil.example page
    participant S as Legacy settings app
    V->>S: earlier, signs in, receives Set-Cookie vp_session with SameSite None, Secure, HttpOnly
    V->>E: later, opens a link in a phishing email
    E-->>V: page with a hidden form, action https://settings.vaultpay.example/settings/payout-email, method POST
    V->>V: the page auto-submits the form
    V->>S: POST /settings/payout-email with Cookie vp_session, Origin https://evil.example, body newEmail set to the attacker address
    S->>S: session cookie valid, no anti-forgery token checked
    S-->>V: 302 Found, payout email changed
    Note over V,S: The browser attached the cookie because SameSite None allows cross-site POSTs
```

The attacker never sees the response, and doesn't need to. The state change *is* the attack: payout notifications, and with them the password-reset path for the payout portal, now go to the attacker.

#### Why bearer tokens are mostly CSRF-proof, and what that costs

Browsers attach **cookies** automatically. They never attach an `Authorization: Bearer` header automatically. So an API that *only* accepts bearer tokens in a header can't be CSRF'd. That's why the Angular SPA's API calls weren't vulnerable.

But this is exactly the trade-off at the heart of [Chapter 2](#sec-oauth-flows). A token that JavaScript can attach is a token JavaScript can **read**, so any XSS can steal it. The current guidance (RFC 10017, OAuth 2.0 for Browser-Based Applications) ranks a **backend for frontend** (BFF) first: tokens stay on the server and the browser holds only an `HttpOnly` session cookie. That brings back cookies, and with them CSRF. So a BFF **must** add CSRF defences. That's a good trade. CSRF is easy to defend completely. Token theft through XSS is not.

| | XSS | CSRF |
|---|---|---|
| Who runs code | The attacker, on **your** origin | Nobody on your origin; the browser sends a request from **another** origin |
| What it needs | An injection point that reaches a page | Ambient credentials (cookies) and a state-changing endpoint without a token check |
| Can it read responses? | Yes | No (the same-origin policy blocks reading) |
| Does `HttpOnly` help? | Stops cookie *theft*, not cookie *use* | No |
| Does `SameSite` help? | No | Yes, a lot |
| Do anti-forgery tokens help? | No (XSS can read the token) | Yes |
| Primary fix | Output encoding, sanitising, CSP | SameSite cookies, anti-forgery tokens, Origin checks |

> **Aha!** XSS beats every CSRF defence, because script on your origin can read the anti-forgery token and send a perfectly valid request. That's why you fix XSS first and why CSP matters even after you've added CSRF tokens.

#### The fixes

1. **SameSite cookies.** `SameSite=Lax` stops cookies on cross-site POSTs, iframes and fetches, while still sending them on top-level GET navigations so links into your app keep working. `SameSite=Strict` stops them on every cross-site request, including links. Use `Lax` for the session cookie and `Strict` for anything more sensitive. Never use `None` for a session cookie. If a partner widget needs it, give the widget its own token-based integration.
2. **Anti-forgery tokens** (the synchroniser token pattern) for every state-changing request. ASP.NET Core does this for you when you turn it on globally.
3. **Check `Origin`** (or `Sec-Fetch-Site`) on state-changing requests at the BFF, and reject anything that isn't your own origin.
4. **Make GET safe.** No state changes on GET, ever, because `Lax` cookies still travel on top-level GETs.
5. **Step-up for dangerous changes.** Changing a payout email or bank account requires re-authentication with MFA, and notifies the *old* address. That turns a silent takeover into a noisy, reversible one.

```csharp
// Legacy MVC settings app
builder.Services.AddControllersWithViews(o =>
    o.Filters.Add(new AutoValidateAntiforgeryTokenAttribute()));   // POST, PUT, PATCH, DELETE all validated

builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-XSRF-TOKEN";                                  // for fetch and Angular calls
    o.Cookie.Name = "__Host-vp-af";
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
});

builder.Services.ConfigureApplicationCookie(o =>
{
    o.Cookie.Name = "__Host-vp";                                     // __Host- forces Secure, Path=/ and no Domain
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.Cookie.SameSite = SameSiteMode.Lax;
});
```

In minimal APIs on .NET 8 and later, `app.UseAntiforgery()` validates form posts, and you call `IAntiforgery.ValidateRequestAsync` yourself for JSON endpoints that rely on cookies. Angular's `HttpClient` reads a cookie called `XSRF-TOKEN` and echoes it in the `X-XSRF-TOKEN` header automatically for same-origin mutating requests, which is why the header name above matches.

**A real-life example: the same forged form, three configurations.** The phishing page auto-submits its hidden form to `/settings/payout-email`.

| Configuration | Cookie sent? | Anti-forgery token? | Result |
|---|---|---|---|
| Month 4: `SameSite=None`, no token check | Yes | Not checked | Payout email changed |
| `SameSite=Lax` only | No, cross-site POST | Not checked | Arrives signed out: redirected to sign-in |
| `SameSite=Lax` and anti-forgery | No | Missing anyway | 400, logged as a CSRF attempt |

> **Boundary check:** anti-forgery tokens and `SameSite` prove a request came from **your** pages. They say nothing about whether the user meant it if your own page has XSS, and they don't protect GET endpoints that change state. That's why step 4, "make GET safe", isn't optional.

**Edge cases and exceptions:**

- **Cookies with no `SameSite` attribute.** Browsers now treat them as `Lax` by default, but Chrome has allowed cross-site top-level POSTs for a short window after such a cookie is set; check current browser behaviour. Always set the attribute explicitly.
- **"Our API only takes JSON."** A cross-site form can send `enctype="text/plain"` with a body that looks like JSON, with no preflight. If the server parses it regardless of `Content-Type`, it's CSRF-able. Reject anything that isn't `application/json`, and keep the token check.
- **Login CSRF.** An attacker signs the victim into the **attacker's** account, then watches what the victim saves there. Protect the sign-in form with anti-forgery too.

> **Mini-challenge:** The legacy settings app is fixed with `SameSite=Lax` and anti-forgery tokens. A developer then adds `GET /settings/unsubscribe-payout-alerts?confirm=true` for a one-click link in emails. What's the risk?

<details><summary>Answer</summary>

`Lax` cookies are sent on top-level cross-site GET navigations, so any site can link the merchant to that URL and switch off payout alerts, exactly the alerts that would reveal a payout takeover. State changes never go on GET. Make the email link open a page with a POST button, or use a signed, single-use token in the link that is only valid for that one action.

</details>

### 7. CORS misconfigurations: the policy that let everyone in

The **same-origin policy** stops a page on `evil.example` from *reading* responses from `api.vaultpay.example`. **Cross-Origin Resource Sharing** (CORS) is how a server *relaxes* that rule for origins it trusts. It is an opt-in hole in a wall, so a misconfigured CORS policy makes your API *less* secure than having no CORS at all.

**In plain English:** browsers stop one website reading another's data. CORS is the server saying "these particular websites may read my responses". Get the list wrong and you've invited everyone.

**The everyday analogy:** a block of flats where the post room only hands parcels to residents. CORS is a note on the post-room door: "Also hand flat 4's parcels to these named friends." F7 was a note saying "hand them to whoever says they're a friend".

For "non-simple" requests (a `PATCH`, a JSON content type or a custom header), the browser first sends a **preflight**.

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser on app.vaultpay.example
    participant API as api.vaultpay.example
    B->>API: OPTIONS /api/merchants/me with Origin https://app.vaultpay.example, Access-Control-Request-Method PATCH, Access-Control-Request-Headers content-type and x-xsrf-token
    API-->>B: 204 No Content, Access-Control-Allow-Origin https://app.vaultpay.example, Allow-Credentials true, Allow-Methods GET POST PATCH, Allow-Headers content-type and x-xsrf-token, Max-Age 600, Vary Origin
    B->>API: PATCH /api/merchants/me with Origin and Cookie, body JSON
    API-->>B: 200 OK with Access-Control-Allow-Origin https://app.vaultpay.example
    Note over B: The browser lets the page read the response only because the origin matched
    Note over B,API: F7 - the API echoed ANY Origin back, so evil.example got the same 200 and could read it
```

F7 was on the legacy reseller API, which used cookies. Someone had hit the classic wall: browsers refuse `Access-Control-Allow-Origin: *` together with `Access-Control-Allow-Credentials: true`. So they "fixed" it by echoing back whatever `Origin` arrived. Now any website a reseller visited could read that reseller's data with `fetch(url, { credentials: "include" })`.

```csharp
// VULNERABLE: reflects every origin, with credentials
builder.Services.AddCors(o => o.AddPolicy("legacy", p => p
    .SetIsOriginAllowed(_ => true)
    .AllowCredentials()
    .AllowAnyHeader()
    .AllowAnyMethod()));
```

The usual CORS mistakes, all of which VaultPay found in one place or another:

- **Reflecting the `Origin`**, as above.
- **Allowing `null`**. Sandboxed iframes and `file:` pages send `Origin: null`, so allowing it allows anyone who can build a sandboxed iframe.
- **Suffix or regex bugs.** `origin.EndsWith("vaultpay.example")` matches `evilvaultpay.example`. A regex without anchors or with an unescaped dot matches more than you think.
- **Allowing `http://` origins**, so anyone on the coffee-shop Wi-Fi can inject into the plain-HTTP page and inherit its trust.
- **Treating CORS as authorisation.** CORS only governs what *browsers* let pages read. `curl` ignores it entirely. It's never an access control for the API itself.

```csharp
// FIXED: an exact allow-list from configuration
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()!;
// e.g. ["https://app.vaultpay.example", "https://admin.vaultpay.example"]

builder.Services.AddCors(o => o.AddPolicy("spa", p => p
    .WithOrigins(origins)                     // exact, scheme + host + port
    .AllowCredentials()
    .WithMethods("GET", "POST", "PATCH", "DELETE")
    .WithHeaders("Content-Type", "X-XSRF-TOKEN")
    .SetPreflightMaxAge(TimeSpan.FromMinutes(10))));
```

The best fix of all is architectural. With a BFF on the **same origin** as the SPA, the browser never makes a cross-origin call, and you need no CORS policy at all. Each policy you delete is one you can't misconfigure.

> **Try this yourself:** Against a test API you own, send a preflight with a foreign origin: `curl -i -X OPTIONS https://your-test-api.example/api/items -H "Origin: https://evil.example" -H "Access-Control-Request-Method: PATCH"`. If the response contains `Access-Control-Allow-Origin: https://evil.example`, your policy reflects origins. Then repeat with `Origin: null` and with `https://evilyour-test-api.example` to test for the suffix bug.

**A real-life example: the re-test, three probes.**

| Probe `Origin` | Before (F7) | After the fix |
|---|---|---|
| `https://evil.example` | Reflected, with credentials | No CORS headers: the browser blocks the read |
| `null` | Reflected | No CORS headers |
| `https://evilvaultpay.example` | Reflected | No CORS headers |
| `https://app.vaultpay.example` | Reflected | Allowed, with `Vary: Origin` |

> **Boundary check:** CORS only decides what a **browser** lets a page read. It doesn't stop requests being sent (a cross-site POST still arrives, which is CSRF's territory), and it means nothing to scripts, servers or `curl`.

**Edge cases and exceptions:**

- **Missing `Vary: Origin`.** If a CDN caches a response that allowed one origin, it may serve the same headers to another. Any policy that varies by origin must send `Vary: Origin`; ASP.NET Core's middleware does.
- **Two layers, two policies.** APIM and the service both adding CORS headers can produce duplicates that browsers reject, or a permissive layer that hides a strict one. Pick one owner; VaultPay chose APIM.

> **Mini-challenge:** A developer "fixes" F7 with `SetIsOriginAllowed(o => o.Contains("vaultpay"))`. Name two origins that defeat it.

<details><summary>Answer</summary>

`https://vaultpay.evil.example` and `https://evilvaultpay.example`, or even `http://app.vaultpay.example` over plain HTTP. Substring and suffix checks match far more than intended. Use `WithOrigins` with an exact list of scheme, host and port.

</details>

### 8. SSRF: the receipt fetcher that knocked on the metadata door

**Server-side request forgery** (SSRF) happens when your server fetches a URL that an attacker controls or influences. The server sits inside your network, has your network's routes and firewall exceptions, and may hold a managed identity. SSRF lends all of that to the attacker. It's API7 in the API list, and in Top 10:2025 it's part of A01 Broken Access Control.

**In plain English:** your server fetches a web address on a user's behalf, and the user picks an address only your server can reach, such as the cloud's metadata service or an internal admin page.

**The everyday analogy:** a hotel concierge who'll fetch anything from any address you write down. Most guests ask for theatre tickets. One writes "the safe in the manager's office, please", and the concierge has the keys and the staff pass to get there.

Here's F3 as exact traffic.

```mermaid
sequenceDiagram
    autonumber
    participant T as Tester, merchant A user
    participant R as Receipts API
    participant Q as Azure Service Bus queue
    participant F as Fetcher worker on a VM scale set
    participant I as IMDS at 169.254.169.254
    participant P as payouts-internal service
    T->>R: POST /api/receipts/from-url with JSON url set to the IMDS instance endpoint
    R->>Q: enqueue fetch job, URL not validated
    Q->>F: deliver job
    F->>I: GET /metadata/instance with api-version 2021-02-01, no Metadata header
    I-->>F: 400 Bad Request, error Required metadata header not specified
    F-->>R: store fetch error text in the receipt record
    T->>R: GET /api/receipts/rcp_19/preview
    R-->>T: 200 OK, preview shows the IMDS error verbatim
    T->>R: POST /api/receipts/from-url with url set to http://payouts-internal.vaultpay.local/health
    F->>P: GET /health from inside the VNet
    P-->>F: 200 OK, build version and dependency list
    Note over T,P: The header requirement stopped token theft. Nothing stopped the internal reach.
```

Two things saved VaultPay from the worst outcome:

- **IMDS requires `Metadata: true`** on every request and **rejects requests that carry an `X-Forwarded-For` header**. Most SSRF bugs let the attacker control the URL but not the headers, and a proxy that forwards a request usually adds `X-Forwarded-For`. Those two rules exist precisely to blunt SSRF. If the fetcher had a "custom headers" feature for partner integrations, they'd have been bypassed.
- **The managed-identity token endpoint** (`/metadata/identity/oauth2/token`) is behind the same header rule. A token from there would have carried whatever roles the fetcher's identity had, which turned out to be `Storage Blob Data Contributor` on the whole receipts storage account and `Key Vault Secrets User` on a shared vault.

Other hosting platforms put their identity endpoint somewhere else (App Service and Functions use a local endpoint guarded by a secret header taken from an environment variable, and AKS pods can reach the node's IMDS unless a network policy blocks it). Check the docs for each platform you run on. The principle is the same everywhere: **a workload that fetches attacker-supplied URLs must not be able to reach the place where its own credentials live.**

> **Attacker's view:** Allow-lists that check the URL string are fun. I give you `https://receipts.partner.example` and it redirects to `http://169.254.169.254`. Or I register a domain that resolves to a public IP when you check it and a private IP when you connect (DNS rebinding). Or I use a decimal or IPv6 spelling of the address. Validate the *connection*, not the *string*.

#### The fixes, strongest first

1. **Remove the feature.** Does VaultPay need to fetch arbitrary URLs? No. Merchants upload receipt images. The BFF issues a short-lived, write-only **user delegation SAS** for one blob path, the browser uploads directly to Blob Storage, and the OCR worker reads from Blob. No user-supplied URL ever reaches a server. VaultPay kept URL fetching only for three named partner integrations, with fixed hostnames in configuration.
2. **Allow-list destinations** by exact hostname and scheme (`https` only, port 443 only) for the cases that remain.
3. **Validate the resolved IP at connect time**, and block private, loopback, link-local, carrier-grade NAT and Azure platform addresses (`169.254.169.254` and `168.63.129.16`). Do it *in the connect step*, so redirects and DNS rebinding can't slip past.
4. **Disable redirects**, or re-validate each hop.
5. **Cap time and size.** A short connect timeout, an overall timeout and a maximum response size. Check the content type is an image.
6. **Return generic errors.** "We couldn't fetch that image." Never echo the upstream response.
7. **Isolate and starve the fetcher.** Run it in its own subnet with no managed identity, or one with only the narrowest role it needs, and force its egress through **Azure Firewall** with an FQDN allow-list. Even if the code is bypassed, the network says no.

```csharp
public static class OutboundIpPolicy
{
    public static bool IsBlocked(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip) || ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any)) return true;
        if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6UniqueLocal || ip.IsIPv6Multicast) return true;

        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            return b[0] == 10                                   // 10.0.0.0/8
                || (b[0] == 172 && b[1] >= 16 && b[1] <= 31)    // 172.16.0.0/12
                || (b[0] == 192 && b[1] == 168)                 // 192.168.0.0/16
                || (b[0] == 169 && b[1] == 254)                 // 169.254.0.0/16, includes IMDS
                || (b[0] == 100 && b[1] >= 64 && b[1] <= 127)   // 100.64.0.0/10
                || (b[0] == 168 && b[1] == 63 && b[2] == 129 && b[3] == 16) // Azure platform DNS and health
                || b[0] == 0 || b[0] >= 224;                    // this-network, multicast, reserved
        }
        return false;
    }
}

// Validate at connect time, so redirects and DNS rebinding can't bypass the check.
// A new handler per call: IHttpClientFactory disposes the handlers it rotates out.
static SocketsHttpHandler CreateFetcherHandler() => new()
{
    AllowAutoRedirect = false,
    UseProxy = false,                                    // with a proxy, ConnectCallback would see the proxy, not the target
    ConnectTimeout = TimeSpan.FromSeconds(3),
    ConnectCallback = async (context, ct) =>
    {
        var addresses = await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host, ct);
        if (addresses.Length == 0 || addresses.Any(OutboundIpPolicy.IsBlocked))
            throw new HttpRequestException("Destination not allowed.");

        var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(new IPEndPoint(addresses[0], context.DnsEndPoint.Port), ct);
            return new NetworkStream(socket, ownsSocket: true);
        }
        catch { socket.Dispose(); throw; }
    }
};

builder.Services.AddHttpClient("partner-receipts", c =>
{
    c.Timeout = TimeSpan.FromSeconds(10);
    c.MaxResponseContentBufferSize = 10 * 1024 * 1024;   // 10 MB cap
}).ConfigurePrimaryHttpMessageHandler(() => CreateFetcherHandler());
```

Call it only after checking the URI against the configured host allow-list (`uri.Scheme == Uri.UriSchemeHttps`, `uri.Port == 443` and an exact host match).

```mermaid
flowchart LR
    M["Merchant browser"] -->|"upload with<br/>short-lived SAS"| BLOB["Azure Blob Storage"]
    BLOB --> OCR["OCR worker<br/>no internet egress"]
    P["Partner integration job"] --> FET["Fetcher in isolated subnet<br/>code-level IP policy"]
    FET --> FW["Azure Firewall<br/>FQDN allow-list, 3 partners"]
    FW --> NET["Partner HTTPS endpoints"]
    FET -.->|"blocked in code"| IMDS["IMDS 169.254.169.254"]
    FET -.->|"denied by firewall<br/>and NSG"| INT["Internal services"]
    OCR --> KV["Key Vault<br/>not reachable from fetcher"]
```

> **Boundary check:** the connect-time IP check stops the fetcher reaching **private** places. It doesn't stop it reaching an attacker's **public** server, which can serve a 10 GB file or a malicious image. The host allow-list and the firewall do that. And the check only protects code that goes through this handler; another `HttpClient` in the same worker has none of it.

**Edge cases and exceptions:**

- **A proxy changes what you validate.** If the handler uses a proxy, `ConnectCallback` sees the proxy's address, not the target's, so the IP check passes for everything. Set `UseProxy = false` on the fetcher's handler, as the code above does.
- **URLs with user info.** In `https://receipts.partner-one.example@169.254.169.254/`, the part before `@` is a user name and the host is the IP. Compare `Uri.Host` exactly against the allow-list; never use `StartsWith` on the URL string.
- **One check, many addresses.** A host that resolves to one public and one private address passes a check that only looks at the first. The policy above blocks if **any** resolved address is blocked, then connects to an address it checked.

> **Mini-challenge:** A partner asks to send receipts from `https://cdn.partner-four.example`, which is served by a big shared CDN. Shobha's team adds the hostname to the code allow-list and the firewall FQDN rule. What's the residual risk?

<details><summary>Answer</summary>

The hostname is safe; what it serves isn't fully under the partner's control. A shared CDN host may serve other content, and a compromised partner account could serve a hostile file. The fetcher's size cap, content-type check, short timeouts and lack of identity keep that to a nuisance. Prefer the partner pushing files to a SAS-scoped Blob path, so VaultPay fetches nothing at all.

</details>

> 🔗 **Deep dive:** the egress design (Azure Firewall in the hub, UDRs forcing spoke traffic through it, and FQDN rules) is built step by step in the Azure Infrastructure track's [hub-and-spoke chapter](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop), with the egress options in [NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

> **Watch out!** Don't count on an NSG rule to block `169.254.169.254` or `168.63.129.16`. Those are platform addresses that the Azure host handles specially, so check the docs before assuming any rule applies to them. Block them in code, keep the fetcher identity-less, and on AKS use a network policy.

### 9. Cryptographic failures: MD5, and the difference between hashing, encryption and encoding

**In plain English:** a password store should keep a fingerprint that is slow and expensive to make, so checking one login is quick but guessing billions is hopeless. MD5 is a fingerprint that's cheap to make.

**The everyday analogy:** encoding is writing in Morse code: anyone with the chart can read it. Encryption is a locked box: anyone with the key can open it. Password hashing is a wax seal made by a slow, heavy machine: you can check a seal matches by making another, but you can't turn a seal back into the letter, and nobody can make a billion seals a second.

F9 was a table called `ResellerUsers` in a database nobody had thought about for three years. It held 31,000 rows of email addresses and **unsalted MD5** password hashes. The reseller portal still used it to sign people in.

MD5 fails here for three independent reasons:

- It's **fast**. A single modern GPU computes billions of MD5 hashes per second, so every short or common password falls in hours.
- It's **unsalted** here, so identical passwords have identical hashes, and precomputed tables crack them all at once.
- It's **broken** for collisions, which doesn't matter much for password storage but matters a great deal for the reputation of anyone who still uses it.

The confusion behind it is old and common: people use "encrypt", "hash" and "encode" interchangeably. They're different tools.

| | Encoding | Encryption | Hashing (for passwords) |
|---|---|---|---|
| Purpose | Represent data in another format | Keep data secret but recoverable | Verify a secret without storing it |
| Reversible? | Yes, by anyone | Yes, with the key | No |
| Needs a key? | No | Yes | No (uses a per-user salt) |
| Examples | Base64, URL encoding, hex | AES-256-GCM, RSA-OAEP | Argon2id, scrypt, bcrypt, PBKDF2 |
| VaultPay use | JWT segments, binary in JSON | Bank details at rest, with keys in Key Vault | Reseller portal passwords until migration |
| Common mistake | "The token is Base64, so it's encrypted" | Storing the key next to the data | Using fast hashes such as MD5 or SHA-256 |

> **Aha!** A password hash should be **deliberately slow and memory-hungry**. You compute it once per login, so 50 milliseconds is invisible to the user. An attacker computes it billions of times, so 50 milliseconds each makes the attack impractical. Memory-hardness (Argon2id, scrypt) defeats GPUs and custom hardware, which have lots of compute but little fast memory per core.

**A real-life example: one 8-character lowercase password (illustrative numbers).** There are 26^8, about 209 billion, candidates.

| Hash | Guesses per second (illustrative) | Time to try them all |
|---|---|---|
| Unsalted MD5 on one GPU | 10 billion | About 21 seconds |
| Argon2id at 50 ms, one core | 20 | About 330 years |

Real attackers use many cores and try common passwords first, so the real gap is smaller. But "seconds versus centuries" is the right order of magnitude, and it's why the hash choice matters more than almost anything else in the table.

The OWASP Password Storage Cheat Sheet's recommendation is **Argon2id** with a minimum of **m = 19 MiB, t = 2, p = 1** (19,456 KiB of memory, 2 iterations, 1 degree of parallelism), or one of its equivalent trade-offs such as 46 MiB with t = 1. Where Argon2id isn't available, it lists scrypt (N = 2^17, r = 8, p = 1), bcrypt (cost of at least 10, with a 72-byte input limit) and, for FIPS environments, PBKDF2-HMAC-SHA256 at 600,000 iterations.

Password *policy* changed too. NIST SP 800-63B revision 4 requires at least **15 characters for a password used on its own** and 8 when it's one factor of MFA, says to allow at least 64, and forbids composition rules ("one uppercase, one symbol") and periodic rotation. Check new passwords against a blocklist of breached and common passwords instead.

> **Boundary check:** a slow hash protects **strong** passwords. `Summer2026!` falls to a dictionary attack under any hash, which is why the NIST blocklist check matters as much as Argon2id. And hashing does nothing for a password stolen by phishing.

**Edge cases and exceptions:**

- **Huge passwords as a denial of service.** Argon2id's cost applies to every login attempt, so a 1 MB "password" or a flood of sign-ins can exhaust memory at 19 MiB per hash. Cap password length generously (NIST asks you to allow at least 64 characters) and rate-limit sign-in.
- **bcrypt's 72-byte limit.** bcrypt silently ignores input after 72 bytes. If you must use it, don't feed it long passphrases or pre-hashes without understanding the trade-off.
- **Unicode passwords.** The same visible password can arrive in different Unicode forms from different keyboards. Normalise before hashing, or users get locked out on a new device.

#### Migrating 31,000 MD5 hashes without a mass reset

You can't rehash MD5 hashes into Argon2id directly, because you don't have the passwords. But you can **wrap** them today and **upgrade** them on the next login.

```mermaid
stateDiagram-v2
    [*] --> LegacyMd5: row exists with unsalted MD5
    LegacyMd5 --> Wrapped: day 1 batch job stores Argon2id of the MD5 hex and deletes the MD5
    Wrapped --> Native: user signs in, verify via wrapped scheme, rehash the real password with Argon2id
    Wrapped --> ResetRequired: still wrapped after 90 days
    ResetRequired --> Native: user completes a password reset
    Native --> Native: parameters raised, rehash on next sign-in
    Native --> Migrated: account moved to Entra External ID
    Migrated --> [*]
```

The day-1 batch job is the important part: within hours of the readout, there is **no MD5 hash left in the database**. Each row now holds `Argon2id(MD5(password))` with a per-user salt, which is as hard to crack as a native Argon2id hash for any attacker who steals the table. On the user's next sign-in, you verify through the wrapped scheme, then compute a fresh native Argon2id hash of the actual password and store it with a scheme marker.

```csharp
// Shape only: Konscious.Security.Cryptography is one common .NET Argon2 library. Check its current API.
public sealed class PasswordHasherV2
{
    private const int MemoryKiB = 19_456;   // 19 MiB, the OWASP minimum
    private const int Iterations = 2;
    private const int Parallelism = 1;

    public static string Hash(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Derive(Encoding.UTF8.GetBytes(password), salt);
        return $"$argon2id$v=19$m={MemoryKiB},t={Iterations},p={Parallelism}${B64(salt)}${B64(hash)}";
    }

    public static bool Verify(string password, StoredCredential stored) => stored.Scheme switch
    {
        "argon2id"     => FixedTimeEquals(Derive(Encoding.UTF8.GetBytes(password), stored.Salt), stored.Hash),
        "argon2id-md5" => FixedTimeEquals(Derive(Encoding.ASCII.GetBytes(Md5Hex(password)), stored.Salt), stored.Hash),
        _              => false                               // unknown scheme: fail closed
    };

    private static byte[] Derive(byte[] input, byte[] salt)
    {
        using var a = new Konscious.Security.Cryptography.Argon2id(input)
        {
            Salt = salt, MemorySize = MemoryKiB, Iterations = Iterations, DegreeOfParallelism = Parallelism
        };
        return a.GetBytes(32);
    }

    private static bool FixedTimeEquals(byte[] a, byte[] b) => CryptographicOperations.FixedTimeEquals(a, b);
    private static string B64(byte[] x) => Convert.ToBase64String(x).TrimEnd('=');
    private static string Md5Hex(string p) => Convert.ToHexString(MD5.HashData(Encoding.UTF8.GetBytes(p))).ToLowerInvariant();
}
```

Two details matter. `CryptographicOperations.FixedTimeEquals` avoids leaking how many bytes matched through timing. And the `_ => false` arm means an unknown or corrupted scheme marker fails closed instead of throwing an exception that some caller might catch and treat as success.

If you stay on ASP.NET Core Identity instead, its default hasher uses PBKDF2. Check its iteration count against the current OWASP figure and raise it with `PasswordHasherOptions.IterationCount`.

The architectural answer, though, is that **VaultPay shouldn't store reseller passwords at all**. Aniket is moving resellers onto **Microsoft Entra External ID** ([Chapter 3](#sec-entra-authz)), which then owns hashing, breach detection, MFA and passkeys. Check the External ID docs for the current options for migrating users with existing passwords. Even with a just-in-time migration you'll keep this hasher for the tail, so it still has to be right.

Cryptographic failures aren't only about passwords. The same pen test confirmed that TLS 1.2+ was enforced everywhere at Front Door and APIM, but found one internal service-to-service call over plain HTTP inside the VNet. That's fixed with the Zero Trust rule from [Chapter 5](#sec-zero-trust): encrypt in transit everywhere, including inside the network. And card data is a different conversation entirely: the best encryption for a primary account number is not holding one. Use the payment processor's tokens and keep PANs out of scope.

> 🔗 **Deep dive:** PCI scope reduction through tokenisation is covered in the Enterprise Architecture track's [governance chapter](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch).

### 10. Security misconfiguration and mishandled exceptions

**In plain English:** when something goes wrong, the system should say little and do the safe thing. Leaking internals helps attackers; carrying on as if the check passed helps them more.

**The everyday analogy:** a shop whose card machine goes down, so the manager waves everyone through without paying "to keep the queue moving". Word gets round fast. The safe failure is a sign saying "cash only for now", not free shopping.

F11 looked like a "medium" and almost got triaged to next quarter. It shouldn't have been. A `500` response from the reports service included the full exception: stack trace, the SQL statement text and the server name. That's how the tester discovered the `sort` parameter was concatenated (F5) in the first place. Misconfiguration findings are often the *map* that makes the critical findings cheap.

**A real-life example: one error, two responses.** The tester sends `sort=Number'` to invoice search.

| | Before | After |
|---|---|---|
| Status | `500` | `500` |
| Body | Stack trace, the SQL text with `ORDER BY Number'`, the server name | `{"title": "An error occurred while processing your request.", "status": 500, "traceId": "00-..."}` |
| What the tester learns | The sort value is pasted into SQL, and which server to target | That something failed; nothing about why |
| What support can do | Read the stack trace from the customer's screenshot | Search the logs by `traceId` |

The detail didn't disappear; it moved to where only VaultPay can read it.

**A10 Mishandling of Exceptional Conditions** is new in Top 10:2025. It covers what your code does when things go wrong: leaking internals in errors, but also, more dangerously, **failing open**.

```csharp
// VULNERABLE: fail-open. "Don't block customers if the risk service is down."
bool allowed;
try
{
    allowed = await _risk.IsPayoutAllowedAsync(merchantId, amount, ct);
}
catch (Exception ex)
{
    _log.LogWarning(ex, "Risk check failed, allowing payout");
    allowed = true;
}
```

An attacker who can make the risk service slow (a large request, a burst of traffic) can now make every payout skip the risk check. The fix is to **fail closed** for security decisions and make the degraded path explicit and safe.

```csharp
// FIXED: fail closed, degrade to a safe state
RiskDecision decision;
try
{
    decision = await _risk.EvaluatePayoutAsync(merchantId, amount, ct);
}
catch (Exception ex) when (ex is HttpRequestException or TimeoutRejectedException or TaskCanceledException)
{
    _log.LogError(ex, "Risk check unavailable for {MerchantId}, payout held", merchantId);
    decision = RiskDecision.HoldForReview;   // queued, visible to ops, never silently allowed
}
```

And for errors that reach the client, use **RFC 9457 Problem Details** with a trace ID that support can look up, and nothing else.

```csharp
builder.Services.AddProblemDetails(o => o.CustomizeProblemDetails = ctx =>
{
    ctx.ProblemDetails.Extensions["traceId"] = Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier;
    ctx.ProblemDetails.Detail = null;                 // never echo exception messages
});

builder.WebHost.ConfigureKestrel(k => k.AddServerHeader = false);   // before Build(): services are read-only after it

var app = builder.Build();
app.UseExceptionHandler();                            // uses ProblemDetails in .NET 8+
app.UseStatusCodePages();
app.UseHsts();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();                                 // OpenAPI and Swagger UI only outside production
}
```

The Swagger UI half of F11 is also **API9 Improper Inventory Management**. The tester found `api-v1-old.vaultpay.example` still running last year's version with none of this year's fixes. Every API must be registered in APIM, every hostname in the DNS inventory must map to an owned workload, and retired versions are switched off, not forgotten.

> **Boundary check:** "fail closed" is for **security decisions**. Failing closed on everything (a down recommendations service blocking checkout) is an availability bug. Decide per dependency whether its failure should block, degrade or be ignored, and write it down.

**Edge cases and exceptions:**

- **Catching cancellation.** A broad `catch` can swallow the client's own cancellation and log it as a risk-service outage. Use exception filters, as the fixed code does, and don't treat a user hanging up as an attack.
- **Health endpoints.** `/health` that lists dependency names, versions and connection status is the map F3 found on `payouts-internal`. Expose a bare "OK" publicly and the detail only on an internal port.
- **Validation errors.** Problem Details for a `400` may list field names, which is fine, but never echo the submitted value; that's reflected content in a JSON response a careless client might render.

> **Mini-challenge:** A developer's authorisation handler wraps the membership lookup in `try { ... } catch { context.Succeed(requirement); }`, "so a database blip doesn't lock merchants out". What's the risk, and what should the `catch` do?

<details><summary>Answer</summary>

Any failure in the membership lookup, including one an attacker can provoke with a slow or malformed request, now grants access to any object: fail-open authorisation, A10 at its worst. The handler should log and return without calling `Succeed`, so the request is denied, and the endpoint returns a `503` or `404`, never the object.

</details>

### 11. Rate limiting, resource consumption and business flows

**In plain English:** every endpoint needs a sensible cap on how often, how much and how fast one caller can use it, and some business flows need caps even when every request looks normal.

**The everyday analogy:** a nightclub with a bouncer counting people in at the door (the edge), a limit on drinks per person at the bar (the service), and a manager who notices one person buying a round for 400 strangers (the business flow). Each catches a different problem.

F10 had two halves.

The first was **brute force**. Changing payout bank details requires a 6-digit one-time code sent by SMS. `POST /api/auth/otp/verify` had no attempt limit. Six digits is a million combinations. At 50 requests per second from a handful of IPs, that's under six hours to try them all, and the code was valid for 24 hours.

The second was **resource consumption** (API4). The CSV export took a `pageSize` parameter with no maximum. `pageSize=5000000` held a database connection and 2 GB of memory for four minutes. Three of those in parallel took the reports service down.

There's a third category hiding nearby: **API6 Unrestricted Access to Sensitive Business Flows**. Nothing was "broken" in a technical sense when a script created 4,000 trial merchants to farm referral credit last year. Every request was valid. The *flow* needed protecting: velocity limits per device and payment instrument, bot detection on sign-up, and delayed crediting.

The fixes stack in layers, and each layer handles a different shape of abuse.

| Layer | Control | Handles |
|---|---|---|
| Azure Front Door WAF | Rate-limit custom rule per client IP on sensitive paths; bot manager rule set | Volumetric and unsophisticated bursts |
| Azure API Management | `rate-limit-by-key` and `quota-by-key` per subscription, merchant or user; `validate-content` size caps | Per-tenant fairness and contract caps |
| Service code | ASP.NET Core rate limiter partitioned by user; hard caps on page size; async export jobs | Logic-aware limits the edge can't see |
| Business logic | 5 OTP attempts then invalidate the code; code valid for 10 minutes; velocity limits on payouts | Abuse that looks like normal traffic |

```csharp
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    o.AddPolicy("per-user", ctx =>
        RateLimitPartition.GetTokenBucketLimiter(
            ctx.User.FindFirst("oid")?.Value ?? "anonymous",
            _ => new TokenBucketRateLimiterOptions
            {
                TokenLimit = 100, TokensPerPeriod = 50, ReplenishmentPeriod = TimeSpan.FromSeconds(10),
                QueueLimit = 0, AutoReplenishment = true
            }));

    o.AddPolicy("otp-verify", ctx =>
        RateLimitPartition.GetFixedWindowLimiter(
            ctx.User.FindFirst("oid")?.Value ?? "anonymous",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(15), QueueLimit = 0 }));
});

app.UseRateLimiter();
app.MapPost("/api/auth/otp/verify", VerifyOtp).RequireRateLimiting("otp-verify");
```

> **Watch out!** Behind Azure Front Door and APIM, `HttpContext.Connection.RemoteIpAddress` is the proxy's address, not the client's. Partitioning by it puts every user in one bucket. Partition by authenticated identity where you can. Where you need the client IP, configure the forwarded-headers middleware with the known proxy ranges only, because anyone can send an `X-Forwarded-For` header to a service that trusts it blindly.

**A real-life example: the OTP maths, before and after.** Before: a million codes, no attempt limit, 50 guesses a second, a 24-hour code, so the whole space falls in under six hours. After: 5 attempts per code, then the code is invalidated, and a code lives 10 minutes. Each code now gives an attacker a 5 in 1,000,000 chance, and getting a new code means triggering a new SMS that the real merchant sees.

> **Boundary check:** per-user limits stop one user hammering one account. They don't stop **credential stuffing**, one attempt per account across 10,000 accounts, or abuse that stays politely under every limit. That needs edge signals (IP reputation, bot rules) and flow-level velocity limits.

**Edge cases and exceptions:**

- **SMS pumping.** An endpoint that sends an OTP SMS on request can be abused to send thousands of messages to premium-rate numbers, and VaultPay pays for each. Rate-limit code **issuance** per user, per destination number and per country, not just verification.
- **Limits per instance.** The ASP.NET Core rate limiter counts in memory, per instance. With six instances, a limit of 5 becomes up to 30. Put the hard security limits (OTP attempts) in the data store with the code itself, and use in-memory limits for smoothing.

> 🔗 **Deep dive:** the algorithms (token bucket, sliding window) and distributed limiting with Redis are in the System Design track's [rate limiting chapter](#sd-resilience/h-part-a-rate-limiting), and the gateway placement is in the Services track's [gateways chapter](#services-gateways/h-rate-limiting-the-nightclub-bouncer).

### Where each control lives

Putting it together: no single layer stops all eleven findings, and each layer stops some of them cheaply.

```mermaid
flowchart TD
    U["Browser, mobile app, partner"] --> AFD["Azure Front Door<br/>WAF DRS 2.2, bot rules, IP rate limits"]
    AFD --> BFF["BFF on the SPA origin<br/>cookies, CSP nonce, anti-forgery"]
    AFD --> APIM["Azure API Management<br/>validate-jwt, CORS, rate-limit-by-key, size caps"]
    BFF --> APIM
    APIM --> SVC["Invoices API<br/>policies, resource handlers, DTOs, parameters"]
    SVC --> SQL["Azure SQL<br/>row-level security, least-privilege identity"]
    SVC --> KV["Key Vault<br/>encryption keys"]
    SVC --> MI["Managed Identity"]
    FET["Receipt fetcher"] --> FW["Azure Firewall<br/>FQDN egress allow-list"]
    DEF["Defender for Cloud"] -.->|"posture and alerts"| SVC
    DEF -.->|"API discovery"| APIM
```

The WAF catches the *generic* attacks: common SQL injection and XSS payload shapes, scanners and floods. It's valuable, and PCI DSS expects an automated solution in front of public-facing web apps. But look at which findings it **could not** have caught: BOLA, BFLA, mass assignment, CSRF, the CORS policy, the SSRF to an internal hostname, MD5 and fail-open. Those are logic and design bugs. Only code, configuration and architecture fix them.

> **Mini-challenge:** For F1, F3 and F6, name the **one** layer in the diagram that must fix it, and one layer that only helps.

<details><summary>Answer</summary>

F1 (BOLA): the invoices API must fix it with the tenant-scoped query and resource handler; Azure SQL row-level security only helps. F3 (SSRF): the fetcher's code and architecture must fix it (no user URLs, connect-time checks, no identity); Azure Firewall only helps, as the network backstop. F6 (CSRF): the legacy app's cookie settings and anti-forgery tokens must fix it; an `Origin` check at the BFF or gateway only helps.

</details>

> 🔗 **Deep dive:** the WAF rule sets (DRS 2.2, anomaly scoring and tuning exclusions) are covered in the Azure Infrastructure track's [load-balancing chapter](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score).

## Boundaries, trade-offs and traps

### When to use each control

- **Resource-based authorisation handlers and tenant-scoped queries:** every API that returns or changes an object owned by a tenant, user or account. No exceptions for "internal" APIs, because SSRF and compromised services make internal callers untrusted too. The compliance trigger is direct: BOLA on cardholder or invoice data is a reportable confidentiality failure for SOC 2 and a PCI DSS access-control failure.
- **Row-level security in Azure SQL:** multi-tenant tables where a cross-tenant leak is a headline. It's a second layer for the day the first one is forgotten.
- **Anti-forgery tokens and SameSite cookies:** any endpoint that authenticates with cookies. That means the BFF, the legacy MVC apps and anything using ASP.NET Core Identity cookies. Pure bearer-token APIs called by mobile apps and services don't need them.
- **Strict CSP with nonces:** every HTML page VaultPay serves, starting with the support console and the payment pages, where the blast radius of XSS is highest.
- **WAF (DRS 2.2) at Azure Front Door:** every public-facing web app and API. It's cheap breadth against generic attacks and scanners, and PCI DSS v4.0.1 expects an automated technical solution in front of public-facing web applications.
- **Egress allow-listing through Azure Firewall:** any workload that makes outbound calls to destinations influenced by users or partners.
- **Argon2id:** wherever VaultPay still verifies a password itself. The better choice is to stop doing that and let Entra External ID do it.

### When NOT to use it, or not alone

- **A WAF as the fix for BOLA, BFLA or mass assignment.** It can't see ownership or business rules. A perfectly well-formed request for someone else's invoice looks identical to a legitimate one.
- **A URL deny-list regex as the SSRF fix.** There are too many spellings of an IP address, and redirects and DNS rebinding go straight past string checks. Validate at connect time and control egress at the network.
- **CSP in report-only mode forever.** It's a migration step, not a control.
- **Mutual TLS between every internal service "for security"** when the problem is authorisation. mTLS proves which *workload* is calling. It doesn't prove which *merchant* the request is for. Managed identities with Entra tokens already prove the workload for most VaultPay paths, so add mTLS where a specific compliance or zero-trust requirement asks for it, not as a reflex.
- **Unguessable IDs as an access control.** Use them to slow enumeration, never as the check.
- **Homegrown crypto.** No custom hash constructions, no "XOR with a secret", no AES in ECB mode. Use library primitives (AES-GCM, Argon2id) and keys in Key Vault.
- **CORS as an access control.** It only governs what browsers let pages read.

### Hard boundaries and security traps

- **XSS defeats CSRF defences.** Script on your origin can read anti-forgery tokens. Fix XSS and deploy CSP, or your CSRF defences are theatre.
- **`HttpOnly` stops theft, not use.** It's still worth having, because a stolen token works from anywhere for its whole lifetime, while XSS that *uses* a session only works while the victim's tab is open.
- **SameSite is about *sites*, not *origins*.** `promo.vaultpay.example` and `app.vaultpay.example` are the **same site**. A subdomain takeover or an XSS on any sibling subdomain bypasses SameSite for the whole family. Keep anti-forgery tokens and Origin checks even with SameSite, and audit DNS for dangling CNAMEs.
- **You can't parameterise identifiers.** Column names, sort directions and table names must come from an allow-list.
- **Encoding is context-specific.** HTML-encoding a value that lands inside a JavaScript string or a URL attribute doesn't make it safe.
- **403 versus 404.** Returning 403 for other tenants' objects confirms they exist. Use 404.
- **Rate limiting by IP behind a proxy** limits the proxy, not the client. Trusting `X-Forwarded-For` from anyone lets clients choose their own bucket.
- **WAF exclusions grow.** Each false positive tempts someone to exclude a whole path or rule group. Exclusions must be narrow (one rule, one field), reviewed and logged.
- **Fail-open handlers.** A `catch` that returns `true` in an authorisation or risk decision is an A10 bug waiting for a slow dependency.
- **Token replay.** Even a perfectly validated bearer token can be replayed if stolen. Short lifetimes help. Sender-constrained tokens (DPoP, RFC 9449) help more where clients support them. [Chapter 1](#sec-tokens) covers the token side.

```mermaid
quadrantChart
    title Month 5 findings, likelihood vs impact, illustrative
    x-axis Low likelihood --> High likelihood
    y-axis Low impact --> High impact
    quadrant-1 Fix this week
    quadrant-2 Fix this sprint
    quadrant-3 Backlog with owner
    quadrant-4 Cheap wins
    F1 BOLA export: [0.85, 0.95]
    F2 BFLA payout limit: [0.7, 0.9]
    F3 SSRF fetcher: [0.6, 0.85]
    F4 Stored XSS: [0.55, 0.8]
    F5 SQL injection: [0.5, 0.88]
    F6 CSRF settings: [0.4, 0.7]
    F7 CORS reflect: [0.45, 0.65]
    F8 Mass assignment: [0.75, 0.6]
    F9 MD5 hashes: [0.3, 0.75]
    F10 No rate limits: [0.8, 0.45]
    F11 Verbose errors: [0.9, 0.3]
```

The chart is how Mukund explained the sequencing to Brijesh. Everything in the top-right was fixed and re-tested within ten working days. F10 and F11 were cheap wins done in the same sprint. Nothing went to the backlog without an owner and a date.

### How to choose: one rule

**Decide on the server, as close to the data as possible, with a deny-by-default policy, and treat every input, header, URL and dependency failure as hostile.** Then add edge controls (WAF, APIM, CSP, firewall) as cheap breadth, never as the decision itself.

## Templates, policies and threat models

### Template 1: pen-test finding remediation tracker (VaultPay, month 5)

| ID | Owner | Immediate fix | Structural control | Regression test | Re-test |
|---|---|---|---|---|---|
| F1 BOLA export | Revati Dixit | Tenant-scoped query on export | `InvoiceAuthorizationHandler` on every invoice route; RLS on `dbo.Invoices` | Cross-tenant route matrix in CI | Week 2 |
| F2 BFLA payout limit | Revati Dixit | `PlatformAdmin` policy | Fallback policy; admin API split with its own audience | Route catalogue test: every route has a named policy | Week 2 |
| F3 SSRF | Shobha Venkat's platform team | Disable URL fetch for merchants | Direct-to-Blob upload with SAS; IP policy at connect; Azure Firewall egress; identity removed from fetcher | Unit tests for blocked ranges and redirects | Week 3 |
| F4 Stored XSS | Admin tools team | Render notes as text | Sanitiser for rich text; strict CSP; Trusted Types; lint rule for escape hatches | Payload corpus test on note rendering | Week 2 |
| F5 SQL injection | Reports team | Sort allow-list | Static analysis rule for string-built SQL; least-privilege DB identity | Fuzz tests on all query parameters | Week 2 |
| F6 CSRF | Legacy apps team | SameSite Lax and anti-forgery | Global `AutoValidateAntiforgeryTokenAttribute`; step-up for payout changes | Cross-site form test | Week 3 |
| F7 CORS | Legacy apps team | Exact origin list | Shared CORS config in APIM; BFF on same origin | Preflight test with a foreign origin | Week 2 |
| F8 Mass assignment | Revati Dixit | DTO for `PATCH /merchants/me` | Unmapped JSON members rejected; APIM `validate-content` | Test that extra fields return 400 | Week 2 |
| F9 MD5 | Aniket Pawar | Wrap all hashes in Argon2id | Rehash on login; move resellers to Entra External ID | Hasher unit tests, scheme coverage | Week 1 |
| F10 Rate limits | Revati Dixit | OTP attempt cap | Layered limits at Front Door, APIM and service | Load test asserting 429s | Week 3 |
| F11 Errors and Swagger | Platform team | ProblemDetails, Swagger off | API inventory in APIM; old hostnames removed | Smoke test for stack traces in 5xx | Week 1 |

### Template 2: STRIDE view of the findings

[Chapter 6](#sec-threat-modeling) gives the full STRIDE method. Here's how this pen test maps onto it, so the threat model for the next feature asks these questions *before* the testers do.

| STRIDE | What went wrong | Findings | The question to ask in design review |
|---|---|---|---|
| **S**poofing | Another site acted as the user | F6 CSRF | Which endpoints accept ambient credentials, and how do they prove intent? |
| **T**ampering | Client changed fields or query structure | F5, F8 | Which inputs reach an interpreter or an entity, and through what channel? |
| **R**epudiation | Payout email change had no audit event with the old value | F6 (impact) | Can we prove who changed a sensitive setting, from where, and what it was before? |
| **I**nformation disclosure | Other tenants' data, internal hosts, stack traces | F1, F3, F7, F11 | For every object returned, who owns it and who checked? |
| **D**enial of service | Unbounded exports, unlimited OTP attempts | F10 | What's the most expensive request a single caller can make, and how often? |
| **E**levation of privilege | Merchant reached admin function; note ran as support agent | F2, F4 | Which functions are privileged, and which content crosses into privileged views? |

### Template 3: API authorisation test matrix

Copy this into every API's test plan. Each cell is an automated test. `A` is merchant A's owner, `B` is merchant B's owner, `Acc-A` is merchant A's accountant, `Sup` is support staff without a grant and `Adm` is a platform admin.

| Endpoint | A | B | Acc-A | Sup | Adm |
|---|---|---|---|---|---|
| `GET /api/invoices/{A-invoice}` | 200 | 404 | 200 | 404 | 200 (audited) |
| `GET /api/invoices/{A-invoice}/pdf` | 200 | 404 | 200 | 404 | 200 (audited) |
| `POST /api/invoices/{A-invoice}/void` | 200 | 404 | 403 | 404 | 403 |
| `PATCH /api/merchants/me` with `plan` field | 400 | 400 | 400 | 403 | 400 |
| `PUT /api/admin/merchants/{A}/payout-limit` | 403 | 403 | 403 | 403 | 200 |
| `GET /admin/merchants/{A}/notes` | 403 | 403 | 403 | 200 with ticket grant only | 200 |

Generate the BOLA rows from the route table rather than writing them by hand, so a new route can't escape the matrix.

```csharp
public sealed class TenantIsolationTests : IClassFixture<VaultPayApiFactory>
{
    private readonly VaultPayApiFactory _factory;
    public TenantIsolationTests(VaultPayApiFactory factory) => _factory = factory;

    public static IEnumerable<object[]> ObjectRoutes() =>
        RouteCatalog.FromEndpoints(new VaultPayApiFactory().Services)
            .Where(r => r.Template.Contains('{') && !r.IsAnonymous)
            .Select(r => new object[] { r.Method, r.Template });

    [Theory, MemberData(nameof(ObjectRoutes))]
    public async Task Merchant_B_cannot_reach_merchant_A_objects(string method, string template)
    {
        var url = SeedData.FillRoute(template, owner: SeedData.MerchantA);   // throws if a route has no seed mapping
        using var client = _factory.CreateClientFor(SeedData.MerchantBOwner);

        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), url));

        Assert.True(response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Forbidden,
            $"{method} {template} returned {(int)response.StatusCode} to another tenant");
    }
}
```

`FillRoute` throwing for an unknown route parameter is the clever part. When a developer adds `/api/statements/{statementId}`, the test suite fails until someone teaches the seed data what a statement is and who owns it. The new route is covered the day it's written.

### Template 4: secure code review checklist by category

- **Object access:** Does every query on tenant data filter by a server-derived tenant ID? Is a resource handler called before returning or changing the object? Does a cross-tenant ID return 404?
- **Function access:** Does the endpoint have a named policy? Would it be denied if the attribute were deleted (fallback policy)? Is it in the right API and audience?
- **Properties:** Are request and response DTOs used, never entities? Are unknown JSON members rejected?
- **Injection:** Any string-built SQL, Cosmos query, shell command, LDAP filter or template? Any `FromSqlRaw` with interpolation? Any identifier taken from input without an allow-list?
- **Output:** Any `Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML`, `eval` or user-controlled `href`? Each needs a sanitiser and a reviewer's name.
- **Cookies:** `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax` or `Strict`? Anti-forgery on every state change?
- **CORS:** Exact origins only? Is a CORS policy even needed, or can a same-origin BFF remove it?
- **Outbound calls:** Is the destination influenced by input? Is there a host allow-list, connect-time IP check, no redirects, timeouts and a size cap?
- **Secrets and crypto:** Any password handling? Argon2id with OWASP parameters? Any custom crypto? Keys in Key Vault?
- **Errors:** ProblemDetails with trace ID only? Any `catch` that grants access or skips a check?
- **Limits:** Page-size cap? Rate-limit policy on the endpoint? Is this a sensitive business flow that needs velocity limits?

### Template 5: outbound request (anti-SSRF) policy

| Rule | VaultPay setting |
|---|---|
| Can users supply URLs? | No. Uploads go direct to Blob with a write-only SAS that expires in 5 minutes. |
| Allowed destinations | Three partner FQDNs, in configuration and in the Azure Firewall rule collection |
| Schemes and ports | `https` on 443 only |
| Address checks | At connect time; block loopback, RFC 1918, link-local, CGNAT, `168.63.129.16`, multicast and reserved |
| Redirects | Disabled |
| Limits | 3 s connect, 10 s total, 10 MB body, image content types only |
| Identity | Fetcher has no managed identity; results are passed to the OCR worker through a queue |
| Errors | Generic message to the user; detail to logs only |
| Monitoring | Azure Firewall denied-flow logs alert to the security team |

### Template 6: security headers baseline for HTML responses

```http
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; script-src 'nonce-{per-response}' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; require-trusted-types-for 'script'; report-to csp
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cross-Origin-Opener-Policy: same-origin
Set-Cookie: __Host-vp=...; Path=/; Secure; HttpOnly; SameSite=Lax
```

Only add `preload` to HSTS once every subdomain serves HTTPS, because it's hard to undo.

### The remediation timeline

```mermaid
timeline
    title Month 5 pen-test remediation, relative weeks
    Week 1 : MD5 hashes wrapped in Argon2id
           : Verbose errors and Swagger removed
           : Merchant URL fetch disabled
    Week 2 : BOLA handler and RLS on invoices
           : BFLA fallback policy and admin API split
           : CORS allow-list, DTOs, sort allow-list
           : Notes rendered as text, CSP in report-only
    Week 3 : Anti-forgery and SameSite on legacy apps
           : Firewall egress allow-list for the fetcher
           : Layered rate limits and OTP attempt cap
    Week 4 : External re-test of all eleven findings
           : CSP switched to enforce
    Month 6 : Resellers begin moving to Entra External ID
```

## Microsoft Entra and Azure implementation

### The merchant API's `Program.cs`

This pulls the chapter's controls into one place. It uses **Microsoft.Identity.Web 4.x**, which targets .NET 8 and later.

```csharp
using Microsoft.Identity.Web;

var builder = WebApplication.CreateBuilder(args);

// 1. Authentication: tokens from the merchants' Entra External ID tenant
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("MerchantsEntra"));

// 2. Authorisation: deny by default, named policies, resource handlers
builder.Services.AddAuthorization(o =>
{
    o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();
    o.AddPolicy("MerchantUser", p => p.RequireAuthenticatedUser()
        .RequireScopeOrAppPermission(["invoices.read", "invoices.write"], []));
});
builder.Services.AddScoped<IAuthorizationHandler, InvoiceAuthorizationHandler>();
builder.Services.AddScoped<IMembershipService, MembershipService>();

// 3. Strict JSON: unknown properties are a 400, not silently ignored
//    (controllers and minimal APIs each have their own JSON options)
builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow);
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow);

// 4. Problem Details without internals
builder.Services.AddProblemDetails(o => o.CustomizeProblemDetails = c =>
{
    c.ProblemDetails.Detail = null;
    c.ProblemDetails.Extensions["traceId"] = Activity.Current?.Id ?? c.HttpContext.TraceIdentifier;
});

// 5. Rate limits partitioned by user, not by proxy IP
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy("per-user", ctx => RateLimitPartition.GetTokenBucketLimiter(
        ctx.User.GetObjectId() ?? "anonymous",
        _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 100, TokensPerPeriod = 50, ReplenishmentPeriod = TimeSpan.FromSeconds(10), QueueLimit = 0
        }));
});

// 6. Database with Entra auth via the workload's managed identity (no password in the connection string)
builder.Services.AddDbContext<InvoicesDb>(o => o.UseSqlServer(
    builder.Configuration.GetConnectionString("Invoices"),   // "...;Authentication=Active Directory Managed Identity;User Id=<client-id>"
    sql => sql.EnableRetryOnFailure()));

builder.WebHost.ConfigureKestrel(k => k.AddServerHeader = false);

var app = builder.Build();
app.UseExceptionHandler();
app.UseHsts();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapInvoiceEndpoints().RequireAuthorization("MerchantUser").RequireRateLimiting("per-user");
if (app.Environment.IsDevelopment()) app.MapOpenApi();

app.Run();
```

```json
{
  "MerchantsEntra": {
    "Instance": "https://vaultpaymerchants.ciamlogin.com/",
    "TenantId": "<external-tenant-id>",
    "ClientId": "<merchant-api-app-id>",
    "Audience": "api://vaultpay-merchant-api"
  },
  "Cors": { "AllowedOrigins": [ "https://app.vaultpay.example", "https://admin.vaultpay.example" ] }
}
```

The External ID instance and authority format above is shape only. Check the External ID docs for the exact authority for your tenant. `RequireScopeOrAppPermission` comes from Microsoft.Identity.Web. Check the overloads in the version you install.

### APIM: the gateway's share of the work

APIM validates tokens, enforces CORS in one place, caps sizes and rejects unexpected JSON properties before the request reaches a service. It's the second line, not the first: the services still enforce everything above.

```xml
<!-- Merchant API, all operations. Shape only: check attribute names against the APIM policy reference. -->
<policies>
  <inbound>
    <base />
    <cors allow-credentials="true">
      <allowed-origins>
        <origin>https://app.vaultpay.example</origin>
        <origin>https://admin.vaultpay.example</origin>
      </allowed-origins>
      <allowed-methods preflight-result-max-age="600">
        <method>GET</method><method>POST</method><method>PATCH</method><method>DELETE</method>
      </allowed-methods>
      <allowed-headers>
        <header>Content-Type</header><header>Authorization</header><header>X-XSRF-TOKEN</header>
      </allowed-headers>
    </cors>
    <validate-jwt header-name="Authorization" require-scheme="Bearer" failed-validation-httpcode="401"
                  require-expiration-time="true" require-signed-tokens="true">
      <openid-config url="https://vaultpaymerchants.ciamlogin.com/{{merchants-tenant-id}}/v2.0/.well-known/openid-configuration" />
      <audiences><audience>{{merchant-api-app-id}}</audience></audiences>
      <required-claims>
        <claim name="scp" match="any" separator=" ">
          <value>invoices.read</value><value>invoices.write</value>
        </claim>
      </required-claims>
    </validate-jwt>
    <rate-limit-by-key calls="300" renewal-period="60"
        counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Subject)" />
    <validate-content unspecified-content-type-action="prevent" max-size="102400"
                      size-exceeded-action="prevent" errors-variable-name="bodyErrors">
      <content type="application/json" validate-as="json" action="prevent" allow-additional-properties="false" />
    </validate-content>
  </inbound>
  <outbound>
    <base />
    <set-header name="X-Powered-By" exists-action="delete" />
    <set-header name="X-AspNet-Version" exists-action="delete" />
  </outbound>
  <on-error>
    <base />
  </on-error>
</policies>
```

For the CSV export operation only, add a daily quota so one merchant can't monopolise the reports service:

```xml
<quota-by-key calls="20" renewal-period="86400"
    counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Subject)" />
```

> 🔗 **Deep dive:** what belongs at the gateway versus in the service is argued in the Services track's [what a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do) and the Design Patterns track's [Gatekeeper pattern](#dp-ops-security/h-pattern-gatekeeper).

### Front Door WAF with DRS 2.2 and a rate-limit rule (Bicep)

```bicep
// Shape only: check the API version and property names against the current Bicep reference.
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafvaultpayprod'
  location: 'Global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: 'Prevention'                 // run in Detection while tuning, then switch
      requestBodyCheck: 'Enabled'
    }
    customRules: {
      rules: [
        {
          name: 'OtpVerifyRateLimit'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 20
          matchConditions: [
            {
              matchVariable: 'RequestUri'
              operator: 'Contains'
              matchValue: [ '/api/auth/otp/verify' ]
            }
          ]
          action: 'Block'
        }
      ]
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.2'
          ruleSetAction: 'Block'
          exclusions: []                 // narrow, reviewed exclusions only
        }
        {
          ruleSetType: 'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '1.1'          // check the current bot rule set version
        }
      ]
    }
  }
}
```

### Azure Firewall egress allow-list for the fetcher (Bicep)

```bicep
// Shape only: the rule collection group sits on the hub's existing firewall policy.
resource fetcherEgress 'Microsoft.Network/firewallPolicies/ruleCollectionGroups@2024-05-01' = {
  parent: hubFirewallPolicy
  name: 'rcg-receipt-fetcher'
  properties: {
    priority: 300
    ruleCollections: [
      {
        ruleCollectionType: 'FirewallPolicyFilterRuleCollection'
        name: 'allow-partner-receipt-hosts'
        priority: 100
        action: { type: 'Allow' }
        rules: [
          {
            ruleType: 'ApplicationRule'
            name: 'partners-https-only'
            sourceAddresses: [ '10.20.8.0/26' ]          // the fetcher subnet
            protocols: [ { protocolType: 'Https', port: 443 } ]
            targetFqdns: [
              'receipts.partner-one.example'
              'api.partner-two.example'
              'files.partner-three.example'
            ]
          }
        ]
      }
    ]
  }
}
```

Everything else from that subnet hits the firewall's default deny and is logged.

### az CLI: check the estate after the fixes

```bash
# WAF mode and managed rule set versions on the Front Door policy
az network front-door waf-policy show \
  --name wafvaultpayprod --resource-group rg-edge-prod \
  --query "{mode:policySettings.mode, ruleSets:managedRules.managedRuleSets[].{type:ruleSetType, version:ruleSetVersion}}"

# Every API registered in APIM, for the API9 inventory
az apim api list --service-name apim-vaultpay-prod --resource-group rg-apim-prod \
  --query "[].{name:name, path:path, version:apiVersion}" -o table

# CORS settings on the legacy App Service, which should now be empty (APIM owns CORS)
az webapp cors show --name app-reseller-legacy --resource-group rg-legacy

# Does the fetcher VM scale set still have an identity? It should not.
az vmss identity show --name vmss-receipt-fetcher --resource-group rg-receipts
```

Defender for Cloud adds two things on top. Its API security posture features discover APIs published through APIM and flag unauthenticated or externally exposed ones, which feeds the API9 inventory. Its recommendations flag misconfigurations such as public network access on storage and databases. Check the current Defender for APIs and Defender CSPM docs for exactly which plans include which features.

### Security checklist

- [ ] Every API has a **fallback policy** that requires authentication, and every endpoint has a named policy.
- [ ] Every tenant-owned object is loaded with a **server-derived tenant filter** and checked by a **resource-based handler**. Cross-tenant IDs return **404**.
- [ ] Multi-tenant SQL tables have **row-level security** as a second layer.
- [ ] Admin functions live in a **separate API and audience**.
- [ ] Requests bind to **DTOs**. Unknown JSON members are rejected. Responses use per-audience records.
- [ ] No string-built SQL, NoSQL queries or shell commands. Identifiers come from **allow-lists**.
- [ ] Every framework escape hatch (`Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML`) is flagged by static analysis and reviewed.
- [ ] HTML responses carry a **nonce-based strict CSP** in enforce mode, plus the headers baseline.
- [ ] Cookie-authenticated endpoints use `__Host-` cookies, **SameSite Lax or Strict**, anti-forgery tokens and Origin checks.
- [ ] CORS uses an **exact origin list**, or is unnecessary because the BFF is same-origin.
- [ ] No user-supplied URLs reach a server. Remaining outbound fetches use a host allow-list, **connect-time IP checks**, no redirects, limits and **firewall egress control**.
- [ ] No workload that fetches external content holds a privileged managed identity.
- [ ] Passwords, where still stored, use **Argon2id at m = 19 MiB, t = 2, p = 1** or stronger. No MD5, SHA-1 or unsalted hashes anywhere.
- [ ] Security decisions **fail closed**. Errors are ProblemDetails with a trace ID only.
- [ ] Rate limits exist at the edge, gateway and service, partitioned by identity. Page sizes are capped. Sensitive flows have velocity limits.
- [ ] Every API is in the APIM inventory. Old versions and hostnames are switched off. Swagger UI is off in production.
- [ ] Azure Front Door runs **WAF DRS 2.2** in Prevention mode with reviewed, narrow exclusions.
- [ ] A **cross-tenant authorisation test** generated from the route table runs in CI.

## War stories

> **War story:** *The WAF exclusion that ate a category.* After the WAF went into Prevention mode, merchants writing invoice notes containing phrases like "select one of the options below" kept getting blocked by SQL injection rules. To stop the support tickets, someone added an exclusion that disabled the whole SQL injection rule group for `/api/*`. For three weeks the WAF protected nothing against SQL injection on any API, including the reports endpoint that had F5. The fix: exclusions are scoped to **one rule and one request field** (for example, the `notes` property of one operation), they're created only through a reviewed IaC pull request, and a weekly query lists every exclusion with its owner. The lesson isn't "WAFs are useless". It's that a WAF tuned by frustration becomes a WAF in name only.

> **War story:** *The CSP that broke the payment page.* The first enforced CSP on the merchant billing page blocked the payment provider's hosted-fields script, and checkouts failed for forty minutes. It had been tested in report-only mode, but only on the dashboard pages. VaultPay now rolls CSP out page by page, keeps report-only running on every page for two weeks with reports wired to an alert, and has a synthetic checkout test in the release pipeline. There's a compliance angle too. PCI DSS v4 asks for an inventory and authorisation of scripts on payment pages and a way to detect unauthorised changes. A strict CSP with reporting is a large part of the evidence. Check the standard for the exact wording.

> **War story:** *SameSite didn't save them.* A team you advised before VaultPay had done everything right: `SameSite=Lax` session cookies, bearer tokens for APIs, a strict CSP. Then an old marketing subdomain's CNAME was left pointing at a deprovisioned cloud resource, and someone claimed it. The attacker now controlled `promo.theirapp.example`, which is the **same site** as `app.theirapp.example`. SameSite cookies were sent on requests from it, and a form there could change account settings. Anti-forgery tokens on the app would have stopped it, and so would a DNS hygiene check for dangling records. VaultPay has both now.

## Interview corner

**Q1. What's the difference between BOLA, BFLA and BOPLA, and how do you prevent them across 20 microservices rather than one endpoint at a time?**

BOLA (API1) is reaching *another user's object* by changing an ID. BFLA (API5) is reaching a *more privileged function*, such as an admin endpoint. BOPLA (API3) is reading or writing *fields* you shouldn't, which includes mass assignment. At scale, prevention has to be structural. Use a deny-by-default fallback policy so an unannotated endpoint is never open. Put admin functions in a separate API with its own audience. Use a shared resource-based authorisation handler and tenant-scoped data access so the check is the default path. Bind to DTOs and reject unknown fields. Then prove it with a cross-tenant test matrix generated from the route table, so new routes are tested on the day they're written. The gateway helps with authentication and coarse scopes but can't do object-level checks, because only the owning service knows who owns the object.

**Q2. You've parameterised every query, but a pen tester still found SQL injection in a sort parameter. How, and what's the fix?**

Parameters can only carry *values*. Column names, table names and keywords like `ASC` and `DESC` are *identifiers or syntax*, so developers concatenate them, and that's where the injection lives. The fix is to map user input through an allow-list (a dictionary from friendly names to known column names) and derive the direction from a boolean. Defence in depth adds a least-privilege database identity so a missed injection can read little and write nothing outside its schema. In EF Core, also watch for `FromSqlRaw` called with an interpolated string, which concatenates, versus `FromSql`, which parameterises.

**Q3. Explain XSS versus CSRF. Does moving tokens into an HttpOnly cookie behind a BFF make you safer?**

XSS runs attacker script on your origin. CSRF makes the victim's browser send a request to your origin from another site, relying on cookies being attached automatically. A token in `localStorage` is stolen by any XSS and works from anywhere until it expires. Moving tokens to the BFF with an `HttpOnly` session cookie means XSS can no longer *steal* them, though it can still *use* the session while the page is open. In exchange, you've reintroduced cookies, so you must add CSRF defences: SameSite Lax or Strict, anti-forgery tokens and Origin checks. It's a good trade, which is why RFC 10017 ranks the BFF first. CSRF can be defended completely, and token exfiltration through XSS can't. And you still need a strict CSP, because XSS beats CSRF defences.

**Q4. Design a safe "import from URL" feature on Azure.**

First, ask whether it's needed. Direct upload to Blob Storage with a short-lived, write-only SAS removes SSRF entirely. If it's required, restrict to `https` on 443 and an allow-list of hosts. Resolve DNS and check the resulting IP **at connect time** (a `SocketsHttpHandler.ConnectCallback`), blocking loopback, private, link-local (including `169.254.169.254`), CGNAT and Azure platform addresses. That defeats redirects and DNS rebinding. Disable redirects, cap time and size, check the content type and return generic errors. Run the fetcher in an isolated subnet with no managed identity, or a minimal one, and force egress through Azure Firewall with an FQDN allow-list. Mention that IMDS requires the `Metadata: true` header and rejects `X-Forwarded-For`, which blunts many SSRF attempts, but don't rely on that alone.

**Q5. You find 31,000 unsalted MD5 password hashes. Walk me through the next 24 hours and the next six months.**

In the first day, treat it as an exposure: check whether the table was ever accessed improperly, and if so, invoke incident response and force resets. Either way, run a batch job that replaces each MD5 hash with Argon2id of the MD5 value, with a per-user salt and OWASP's minimum parameters (19 MiB, t = 2, p = 1), and delete the MD5 values, so by the evening no fast hash remains. Over the next weeks, verify sign-ins through the wrapped scheme and rehash the real password natively on success. Force a reset for anything still wrapped after a deadline. Meanwhile, apply NIST SP 800-63B rev 4 policy (15 characters minimum when the password is the only factor, no composition rules, blocklist checks). Over six months, move those users to Entra External ID so the company stops storing passwords at all. Throughout, explain the difference: hashing is one-way and slow on purpose, encryption is reversible with a key, and encoding protects nothing.

## Check your understanding

1. The WAF is in Prevention mode with DRS 2.2. Which of F1, F5 and F8 could it plausibly have blocked?

<details><summary>Answer</summary>

Only F5, and only if the injected `sort` value matched a known SQL injection pattern. F1 (BOLA) and F8 (mass assignment) are well-formed requests that differ from legitimate ones only in whose data they touch, which a WAF can't know.

</details>

2. Why return 404 rather than 403 when merchant B asks for merchant A's invoice?

<details><summary>Answer</summary>

A 403 confirms the ID exists, turning the API into an enumeration oracle. A 404 looks exactly like a mistyped ID.

</details>

3. A BFF uses `SameSite=Strict` cookies. Does it still need anti-forgery tokens or an `Origin` check?

<details><summary>Answer</summary>

Yes. `SameSite` works on sites, not origins, so a compromised sibling subdomain is same-site and its requests carry the cookie. An `Origin` check or token stops that, and both are cheap.

</details>

4. The fetcher's IP check blocks `169.254.169.254`, but the handler is configured with a corporate proxy. What happens?

<details><summary>Answer</summary>

The connect callback validates the proxy's address, which is allowed, so every target, including the metadata service, passes the check. Turn the proxy off for the fetcher, or validate the target before it reaches the proxy, and rely on the firewall as the backstop.

</details>

5. You can choose only one change this week for the 31,000 MD5 hashes. Which?

<details><summary>Answer</summary>

The day-1 wrap: replace every MD5 value with Argon2id of the MD5 value and delete the MD5. It removes the fast hash from the database at once, without needing any user to sign in.

</details>

6. The OTP endpoint has a per-instance in-memory limit of 5 attempts per 15 minutes, on six instances. What's the real limit, and where should it live?

<details><summary>Answer</summary>

Up to 30 attempts, because each instance counts separately. The attempt counter belongs with the code itself in the data store, so the code is invalidated after 5 attempts whichever instance handles them.

</details>

## Key takeaways

- **Most OWASP findings are one mistake:** the server trusted something it should have checked. Name the trust, then remove it.
- **Authorisation has four levels:** token, function, object and property. API2, API5, API1 and API3 map to them one-to-one. Every request walks all four, and only the service that owns the data can do the object check.
- **Make the safe path the default path:** fallback policies, shared resource handlers, tenant-scoped data access, DTOs and a route-generated cross-tenant test.
- **Injection and XSS are the same bug** in different interpreters. Keep code and data in separate channels, allow-list identifiers and encode for the output context.
- **CSP with nonces is the seatbelt for XSS**, and XSS defeats CSRF defences. Fix XSS first, then add SameSite, anti-forgery tokens and Origin checks wherever cookies authenticate.
- **CORS relaxes security; it never adds it.** Use exact origins, or remove CORS entirely with a same-origin BFF.
- **SSRF is solved by architecture first:** don't fetch user URLs, validate at connect time, starve the fetcher of identity and route egress through Azure Firewall.
- **Hash passwords with Argon2id** (at least m = 19 MiB, t = 2, p = 1), migrate legacy hashes by wrapping, and prefer not storing passwords at all.
- **Fail closed and say little.** Mishandled exceptions (A10) are where fail-open authorisation and information leaks hide.
- **A WAF is breadth, not depth.** DRS 2.2 at Front Door is worth having. It couldn't have caught seven of the eleven findings.

## Sources

- OWASP Top 10:2025, introduction and categories: https://top10.owasp.org/2025/0x00_2025-Introduction
- OWASP API Security Top 10 2023: https://api-security.owasp.org/editions/2023/en/0x11-t10
- OWASP Cheat Sheet Series: Password Storage, https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html; Cross-Site Request Forgery Prevention, https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html; Cross Site Scripting Prevention, https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html; Server Side Request Forgery Prevention, https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html; Mass Assignment, https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html
- NIST SP 800-63B-4, Digital Identity Guidelines, Authentication and Authenticator Management: https://pages.nist.gov/800-63-4/sp800-63b.html
- RFC 9700, Best Current Practice for OAuth 2.0 Security: https://datatracker.ietf.org/doc/rfc9700/
- RFC 10017, OAuth 2.0 for Browser-Based Applications: https://www.rfc-editor.org/info/rfc10017
- RFC 9457, Problem Details for HTTP APIs: https://datatracker.ietf.org/doc/rfc9457/
- RFC 9449, OAuth 2.0 Demonstrating Proof of Possession (DPoP): https://datatracker.ietf.org/doc/rfc9449/
- Microsoft Learn, Azure Instance Metadata Service: https://learn.microsoft.com/azure/virtual-machines/instance-metadata-service
- Microsoft Learn, resource-based authorisation in ASP.NET Core: https://learn.microsoft.com/aspnet/core/security/authorization/resourcebased
- Microsoft Learn, prevent cross-site request forgery attacks in ASP.NET Core: https://learn.microsoft.com/aspnet/core/security/anti-request-forgery
- Microsoft Learn, enable CORS in ASP.NET Core: https://learn.microsoft.com/aspnet/core/security/cors
- Microsoft Learn, rate limiting middleware in ASP.NET Core: https://learn.microsoft.com/aspnet/core/performance/rate-limit
- Microsoft Learn, row-level security in SQL Server and Azure SQL: https://learn.microsoft.com/sql/relational-databases/security/row-level-security
- Microsoft Learn, API Management policy reference (validate-jwt, cors, rate-limit-by-key, quota-by-key, validate-content): https://learn.microsoft.com/azure/api-management/api-management-policies
- Microsoft Learn, Azure WAF rule set support policy (DRS 2.2): https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy
- Microsoft Learn, Azure Firewall application rules: https://learn.microsoft.com/azure/firewall/rule-processing
- Microsoft Learn, Microsoft.Identity.Web: https://learn.microsoft.com/entra/msal/dotnet/microsoft-identity-web/
- PCI Security Standards Council, PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- MITRE ATT&CK, Exploit Public-Facing Application (T1190): https://attack.mitre.org/techniques/T1190/
- W3C, Content Security Policy Level 3: https://www.w3.org/TR/CSP3/
- Microsoft Threat Modeling Tool: https://learn.microsoft.com/azure/security/develop/threat-modeling-tool
- Adam Shostack, *Threat Modeling: Designing for Security* (Wiley, 2014)
