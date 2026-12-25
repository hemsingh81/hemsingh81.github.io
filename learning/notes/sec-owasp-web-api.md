---
title: Chapter 7 · OWASP Top 10 for web and APIs, with exploits and fixes
track: Security and Identity
date: 2026-12-02
summary: How VaultPay worked through a month-5 penetration test (BOLA, BFLA, SQL injection, stored XSS, CSRF, a CORS wildcard, SSRF into the instance metadata service, MD5 password hashes and mass assignment) by learning the mechanism behind each finding, fixing it in .NET and Azure, and mapping it to OWASP Top 10:2025 and the API Security Top 10 2023.
---

Every test is green. The sign-in works, and the firewall sees nothing strange. And still, a merchant opens an invoice and reads the numbers of another merchant. After this page, you can find the missing check in a web app or an API, and put it where it works.

## Learning objectives

After reading this page, you'll be able to:

- Explain the common findings in the OWASP web and API lists
- Check access at token, function, object and property level
- Stop injection and cross-site scripting
- Protect browser requests with CSRF and CORS controls
- Store passwords safely and block server-side request forgery

## In short

A penetration test report (a report from hired attackers) looks like a list of unrelated bugs. It is not. Almost every finding on it is the same mistake in a different form: **the server trusted something it should have checked.**

- It trusted an **ID in the URL**, so one merchant could read another merchant's invoices (BOLA).
- It trusted that the **user's role was checked somewhere else**, so a merchant could call an admin endpoint (BFLA).
- It trusted **text to stay text**, so a search box became SQL and a note became JavaScript (injection and XSS).
- It trusted **the browser to only send requests the user meant**, so another site could change a setting (CSRF).
- It trusted **any website that asked**, so the CORS policy reflected every origin with credentials.
- It trusted **a URL that a user typed**, so the receipt fetcher called the instance metadata service at `169.254.169.254` (SSRF).
- It trusted **a hash function from the 1990s**. So an old table of MD5 password hashes could become plain text in one weekend of GPU (graphics card) work.

This chapter takes the month-5 VaultPay pen test one finding at a time. For each one you will see:

- how it works, as exact HTTP;
- the unsafe .NET code next to the fixed code;
- the Azure control that adds a second layer;
- where it sits on **OWASP Top 10:2025** and the **OWASP API Security Top 10 2023**.

Three rules carry the whole chapter:

1. **Authorise every object and every function on the server, on every request.** The gateway can check *who* you are. Only the service that owns the data can check if *this* invoice is *yours*.
2. **Keep data and code apart.** Parameterise queries (send values separately from the command). Pass arguments as lists. Encode output (make it safe for where it lands). Add a Content Security Policy for the bug you missed.
3. **Reduce what the server can reach and what it shows.** Allow only listed outgoing calls. Block the metadata service. Limit every resource, and fail closed with plain error messages.

The frontend parts of XSS, CSRF and CSP are in the framework tracks. This chapter is the main source for *why*. Those tracks show the framework code.

> 🔗 **Frontend implementation:** the Angular track's [HTTP, interceptors and security chapter](#ng-http/h-the-production-code) shows the XSRF interceptor and CSP setup. The React track's [frontend security chapter](#react-security/h-the-production-code) shows sanitising (cleaning unsafe content), the BFF cookie pattern and the lessons from React2Shell.

## Words you need

| Word | Simple meaning |
|---|---|
| Vulnerability | A weakness an attacker can use |
| Authorisation | Checking what a caller may do |
| BOLA | Reading or changing someone else's object by changing its ID |
| BFLA | Calling a function that your role should not reach |
| Injection | User input is run as part of a command |
| XSS | An attacker's script runs in another user's browser |
| CSRF | Another website makes your browser send a request you did not mean |
| CORS | Browser rules on which websites may read a response |
| SSRF | Tricking a server into making a request for you |
| Hash | A one-way fingerprint of data, used to store passwords |
| Parameterised query | A database query where values are sent apart from the command |
| DTO | A small class that holds only the fields allowed in or out |
| Allow list | A list of the only things that are permitted |
| Rate limit | A maximum number of requests in a time window |
| WAF | Web application firewall. It blocks known bad web requests |

## The breach or audit failure

A penetration test is a planned attack by hired testers. VaultPay paid for this one, and still nobody enjoys the Monday when it arrives.

The report arrives at 07:12 on a Monday: 64 pages and eleven findings, two marked **Critical** in red. Anjali opens it on the train. She reaches page 3, reads the word "export", and misses her stop.

"Please read page 3 before I'm there," she writes to the team. "You have time. I'm one station too far."

It is month 5. Four months ago, VaultPay found that one merchant could read another merchant's invoices by changing an ID in the URL. Anjali's team fixed that endpoint within a day. Since then:

- Vivek has rebuilt the identity setup ([Chapter 3](#sec-entra-authz));
- Amit's leaked connection string has been changed and secrets moved into Key Vault ([Chapter 4](#sec-managed-identity));
- the network has been split into segments ([Chapter 5](#sec-zero-trust));
- the instant payouts feature now has a threat model ([Chapter 6](#sec-threat-modeling)).

Sanjay, the CISO, wants proof before the SOC 2 Type II audit period and the PCI DSS assessment. He books an outside penetration test of the merchant web app, the React admin tools, the mobile API and the public partner API.

There are two testers for ten working days. It is grey-box (they get some inside information): two merchant accounts, one support staff account and the OpenAPI documents.

### Monday, 10:00: the readout

The penetration tester shares a screen with eleven findings. Rekha, the compliance and audit manager, takes notes for the auditors. Rajesh, the CEO, has joined "for ten minutes", because two large company deals depend on a clean report. He stays for ninety.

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

"We fixed this one," says Anjali at F1. "Four months ago."

"You fixed one address," says the tester. "This is another one."

Anjali goes quiet. Her team fixed the BOLA bug on `GET /api/invoices/{id}` four months ago. F1 is the same bug on a *different* endpoint, the PDF export. A different developer wrote it six weeks before the first fix. Nobody had gone looking for similar places.

> **War story:** This is the most common pattern when teams fix BOLA. The team fixes the endpoint named in the incident ticket. But the bug comes from a *habit*, so it is in every endpoint written the same way. The fix must change the design (a shared authorisation handler, and a test that runs against every route), not patch one place.

### Monday, 11:30: the finding that scares everyone

F3 is the one that makes Meera, the CTO, lean forward. VaultPay lets merchants add a receipt by pasting an image URL. A worker on a VM scale set downloads it, runs OCR (reads the text in the image) and attaches the result. The tester pasted `http://169.254.169.254/metadata/instance?api-version=2021-02-01`. The fetcher obeyed and called it.

What came back was not a token. It was an error, **"Required metadata header not specified"**, which the receipt preview page showed in full. Azure's Instance Metadata Service (IMDS) refuses any request without the `Metadata: true` header, and the fetcher did not add custom headers.

So the managed identity token endpoint could not be reached *this time*.

"So we're fine?" asks Rajesh.

"We were lucky," says Sanjay. "The tester also reached `http://payouts-internal.vaultpay.local/health` and the internal Elasticsearch on port 9200. And the error message told them exactly what to try next."

> **Attacker's view:** SSRF turns your server into my browser *inside your network*. I do not need your firewall rules to let me in. I need your server to make one request for me. The prizes are metadata services, internal admin panels and anything that "only trusts the VNet".

### Monday, 14:00: the auditors' question

Rekha writes down the question that the QSA (card industry assessor) will ask on the first day. *"Show me how you prevent these kinds of bug in all your software, not how you fixed these eleven."*

PCI DSS v4.0.1 expects:

- written secure coding methods that prevent common attacks in your own software;
- protection for public web applications (an automatic technical tool such as a WAF);
- regular penetration testing.

Several of these were requirements with a future start date, and they took effect on 31 March 2025. So they are no longer just "best practice". Check the standard's text for the exact requirement numbers in your assessment.

SOC 2's common criteria ask the same thing in other words. They want change management, vulnerability management and monitoring that *work effectively over the whole period*.

> **Auditor's view:** I do not fail you for having bugs. Everybody has bugs. I fail you when there is no *system* that would have found them.
> That means no secure coding standard, no authorisation tests and no WAF on the payment side. It means no proof of re-testing and no owner for each finding.

### What you write on the whiteboard

You stand up and draw three columns.

| Trust mistake | Findings | Structural fix |
|---|---|---|
| Trusted what the caller said about *which object* or *which function* | F1, F2, F6, F8 | Central authorisation: resource-based handlers, deny-by-default policies, DTOs, anti-forgery, and a BOLA test matrix in CI |
| Trusted *data to stay data* | F4, F5 | Parameterised queries, contextual encoding, sanitiser for rich text, strict CSP with nonces, Trusted Types |
| Trusted the *environment* | F3, F7, F9, F10, F11 | Outgoing allow list, IMDS block, exact CORS allow list, Argon2id with migration, rate limits, ProblemDetails with no internal details, an inventory |

"Eleven findings, three habits," you say. "We fix the habits, then we fix the eleven, then we write the tests that stop the twelfth."

## The protocol and mechanism, step by step

This section takes one weakness at a time. For each, you learn how it works and how to close it.

> [!IMPORTANT]
> Only the service that owns the data can check access to an object. A gateway or firewall can't do that for you.

### The two OWASP lists, and how they fit together

**In plain English:** OWASP's lists are ranked catalogues of the mistakes attackers use most. One covers web apps in general. The other looks closely at APIs.

**The everyday analogy:** a city's tourist map and its cycling map. The streets are the same, but the detail differs. The tourist map shows the dangerous areas. The cycling map shows every junction where riders get hurt. You need both to plan a safe route.

OWASP publishes several Top 10 lists. Two matter for VaultPay's web and API estate.

- **OWASP Top 10:2025** is the general list for web applications. The 2025 edition moved SSRF *into* A01 Broken Access Control. It added two new categories: **A03 Software Supply Chain Failures** and **A10 Mishandling of Exceptional Conditions**. The release candidate (a near-final draft) was shown in November 2025. The final publication date is not confirmed on owasp.org, so check the current docs before you quote one.
- **OWASP API Security Top 10 2023** is only for APIs. It splits authorisation into three levels (object, property and function), because APIs show those levels directly in their URLs and JSON bodies.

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

> **Aha!** The API list exists because APIs make authorisation *visible*. A page built on the server keeps the invoice ID in a session. An API puts the ID in the URL, the object's fields in a JSON body and the function in the HTTP verb. An attacker can try to change each one. That is why the API list has three separate authorisation categories.

Supply chain (A03) has its own chapter. [Chapter 9](#sec-devsecops) covers SBOMs (lists of parts in your software), signing and the taken-over npm package. Logging and alerting (A09) appears across Chapters 4, 5 and 9.

> **Boundary check:** the lists are for awareness. They are not standards. "We covered the Top 10" does not mean you are secure. An auditor will not accept it alone as a secure coding standard. Use the lists to organise findings and training. Use a standard such as OWASP ASVS, plus your own threat models, to define what "done" means.

> **Mini-challenge:** Rekha asks why F3, the SSRF, is filed under A01 Broken Access Control and not as "its own thing". What is the reason, and does it change the fix?

<details><summary>Answer</summary>

SSRF lets an attacker reach places their own access does not allow (the metadata service, internal hosts). They borrow the server's place in the network and its identity. That is a failure of access control, so the 2025 list put it into A01. The API list still names it separately as API7.

The fix does not change: no URLs supplied by users, checks at connection time, no identity on the fetcher, and egress control (limits on outgoing traffic). The mapping matters for the auditors' evidence table, not for the code.

</details>

### 1. BOLA and IDOR: "is this object yours?"

**In plain English:** the API lets you ask for a thing by its ID, and forgets to check that the thing is yours.

**Broken Object Level Authorization** (BOLA, API1) is the API name for what web testers call **Insecure Direct Object Reference** (IDOR). The API takes an object ID from the client, loads the object and returns it. It never checks that the caller may see *that particular object*.

Think of a hotel.

- The key card proves you are a guest (authentication).
- It opens the gym, because guests may use the gym (function-level authorisation).
- It must *not* open room 412 just because you are a guest and typed 412 (object-level authorisation).

BOLA is a hotel where every key opens every room. One thing is different: hotel rooms are numbered in order, so guessing is easy. VaultPay's IDs are random. That makes BOLA slower to find, but just as real, because IDs leak.

Here is F1 as the tester ran it. Merchant A is Chai Corner Ltd. Merchant B is Brightline Studios. The tester was signed in as a user of merchant A.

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

Notice that nothing failed. The token was valid. The WAF had no reason to block a correct GET. APIM checked the JWT correctly. The bug is a **missing question**. Only the part that has loaded the invoice and knows its owner can ask it.

Three myths keep BOLA alive:

- **"Our IDs are GUIDs, so nobody can guess them."** IDs leak. They appear in emails, logs, CSV exports, browser history, referer headers and support tickets. For example, the dental practice forwards an invoice email to its accountant, and the ID travels with it. IDs that are hard to guess only slow down searching. They are not authorisation.
- **"The gateway checks the token."** The gateway checks *authentication* and broad scopes. It does not know which merchant owns `inv_7Hq2`.
- **"The frontend only shows the user's own invoices."** The attacker is not using your frontend.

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

There are two fixes that work together. Use both.

**Fix 1: limit every query to the caller's tenant.** The merchant ID comes from the server's own membership record for the signed-in user. It never comes from the URL or body. If the row belongs to someone else, the query simply does not find it.

**Fix 2: a resource-based authorisation handler** for decisions that are more detailed than "same merchant". Examples: "accountants can read but not void", or "support staff can read when a ticket gives temporary access".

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

Register it once with `builder.Services.AddScoped<IAuthorizationHandler, InvoiceAuthorizationHandler>();`. Every endpoint that touches an invoice now calls the same handler. So the next developer cannot forget the merchant check without deleting a line that people can see.

> **Aha!** Returning **404 instead of 403** for another tenant's object is on purpose. A 403 tells the attacker "this ID exists, but it is not yours". That lets them use your API to find which IDs exist. A 404 looks the same as a typing mistake.

The membership model behind `GetMerchantIdAsync` is small, but it holds the truth. [Chapter 3](#sec-entra-authz) explains why VaultPay keeps it in its own database and not in token claims.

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

The key is `(tid, oid)`, not email. Emails change and can be given to someone else. For example, the accountant of the dental practice leaves, and the next one gets the same email address. The object ID of a user in one tenant does not change.

#### Belt and braces: row-level security in Azure SQL

For the invoices database, you add a second, separate check in the database with SQL Server **row-level security**. The API puts the merchant in the session context. A security policy filters every query. So even a future developer's raw SQL cannot cross tenants.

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

`@read_only = 1` stops later code on the same connection from changing it. Be careful with connection pooling (reusing connections): set the context every time a connection opens. EF Core can do this with a connection interceptor.

> **Watch out!** Row-level security is a *second* layer, not a replacement. It cannot say "accountants may export but not void". Keep the resource-based handler in the API. Treat row-level security as the seat belt for the day someone forgets.

> **Boundary check:** a query limited by tenant answers only "same merchant?", nothing more detailed. It cannot say "accountants may export but not void", or handle an invoice shared with an outside auditor for 30 days. Those need the resource handler. Rules based on relationships need the model from [Chapter 3](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac).

**Edge cases and exceptions:**

- **Batch endpoints.** `GET /api/invoices?ids=a,b,c` with one ID that belongs to someone else. Filter by tenant and return only the caller's rows. Do not fail the whole batch in a way that shows which ID exists.
- **Jobs are objects too.** `POST /api/exports` returns `job_51`. `GET /api/exports/job_51/download` must check the job's merchant, not only that the job exists. Results made in the background are the most often forgotten BOLA.
- **Caches keyed by ID only.** A PDF cached under `inv_7Hq2` is served to whoever asks next. Put the tenant in every cache key, or authorise before reading the cache.
- **Nested routes.** `/api/merchants/{m}/invoices/{i}` must check that the caller belongs to `m` **and** that `i` belongs to `m`. Checking one is not checking both.

> **Mini-challenge:** After the fix, a developer adds `GET /api/exports/{jobId}/download`. The export job row stores `RequestedByOid`, and the endpoint checks that the job exists and has finished. Merchant B's owner guesses a job ID. What happens, and what is the fix?

<details><summary>Answer</summary>

Merchant B downloads merchant A's export. The endpoint checks that the job exists and its status, not who owns it. Store the job's `MerchantId`, limit the lookup to the caller's merchant (worked out by the server), and return 404 for anything else.

The test in Template 3 is built from the route list. It would fail on the day the route was added, because `FillRoute` needs to know who owns a job.

</details>

### 2. BFLA: "may you call this function at all?"

**In plain English:** an ordinary user reaches a button meant only for staff. The server never checked their role. Only the screen hid the button.

**The everyday analogy:** a supermarket "Staff only" door with a sign but no lock. Customers do not usually push it. The one who does finds the stockroom and the cash.

**Broken Function Level Authorization** (BFLA, API5) is the upward form of BOLA. The caller does not reach *another tenant's object*. They reach a *more powerful function*. F2 was a merchant user calling an admin endpoint that sets payout limits.

The cause was a common one. The admin endpoints were in the same service as the merchant endpoints. The React admin console showed the "payout limit" screen only to staff.

But the controller had `[Authorize]` (any signed-in user), not `[Authorize(Policy = "PlatformAdmin")]`. The OpenAPI document listed the route, so the tester did not even need to guess.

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

That flowchart is all of API authorisation. API2 is in the first diamond, API5 BFLA in the second, API1 BOLA in the third and API3 BOPLA in the fourth. Every request in every VaultPay service must pass all four.

#### Deny by default

The most effective BFLA control in ASP.NET Core is a **fallback policy**. Without it, an endpoint with no attribute is open to anyone. With it, an endpoint with no attribute needs a signed-in user. You add clear, named policies for anything more.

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

Then move admin functions to a **separate API with its own app registration and audience**. A merchant's token for `api://vaultpay-merchant-api` cannot be used on `api://vaultpay-admin-api`, because the audience check fails at APIM *and* at the service. That prevents BFLA by design, not by remembering an attribute.

**A real-life example: what the route list test printed.** In week 2, Anjali's team adds a test that lists every endpoint and its authorisation settings. Its first run on the merchant API, before the fixes:

| Route | Policy found | Test result |
|---|---|---|
| `GET /api/invoices/{id}` | `MerchantUser` | Pass |
| `PUT /api/admin/merchants/{id}/payout-limit` | None (plain `[Authorize]`) | Fail: admin route without `PlatformAdmin` |
| `GET /api/reports/legacy-summary` | None, and `[AllowAnonymous]` on the base controller | Fail: anonymous route not on the approved list |

There were two failures, and nobody had noticed one of them. Both routes are now in the admin API, and the test runs on every pull request.

> **Boundary check:** the fallback policy only makes sure **someone** is signed in. It does not decide **who** may call an admin function. A named policy does. And it never applies to an endpoint marked anonymous.

**Edge cases and exceptions:**

- **`[AllowAnonymous]` wins.** In ASP.NET Core it skips every authorisation attribute on the same endpoint, including `[Authorize(Policy = "PlatformAdmin")]`. One on a base controller opens every action that inherits it. In code review, treat it as a special exit that needs a reason.
- **The old version is still running.** `/api/v1/admin/...` without the policy, next to `/api/v2/admin/...` with it. Authorisation fixes must reach every version and host name. This is where API9 meets API5.
- **Method overrides.** Middleware that obeys `X-HTTP-Method-Override` can turn an allowed `POST` into a `DELETE` that the policy never saw. Leave it off unless you need it.

> **Mini-challenge:** Anjali suggests hiding admin routes from the public OpenAPI document as the fix for F2. Is that enough?

<details><summary>Answer</summary>

No. Hiding a route only makes it harder to find. The tester could have found it in the React admin code bundle or an old Postman collection.

They could also guess it (`/api/admin/...` is the first thing anyone tries). Hiding it from public docs is still a good habit, and the API inventory work under API9 should do it.

The *fix* is:

- a deny-by-default fallback policy;
- an explicit `PlatformAdmin` policy on the endpoint;
- ideally, a separate admin API with its own audience, so a merchant token is rejected before the route is even matched.

</details>

### 3. Mass assignment and property-level authorisation

**In plain English:** the API lets you send, or receive, more fields than you should. Send `plan: enterprise` and you have upgraded yourself. Receive `riskScore` and you have learnt something private.

**The everyday analogy:** a bank change of address form that also has a box labelled "credit limit", and a clerk who types in every filled box. Nobody meant to offer that box. The clerk just copies the form.

**Broken Object Property Level Authorization** (API3) joins two older categories: *mass assignment* (writing fields you should not) and *excessive data exposure* (reading fields you should not).

F8 was the writing side. The merchant settings endpoint put the request body straight onto the Entity Framework entity (database object).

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

The tester's request body was normal JSON with two extra fields.

```http
PATCH /api/merchants/me HTTP/1.1
Host: api.vaultpay.example
Authorization: Bearer eyJ...
Content-Type: application/json

{ "displayName": "Chai Corner", "plan": "enterprise", "kycStatus": "Verified" }
```

The response was `204 No Content`, and the merchant was now an enterprise customer with verified KYC (identity check).

The fix is a **request DTO that has only the fields the caller may change**. Add a response DTO that has only the fields the caller may see.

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

`Plan` changes through the billing service after a payment. `KycStatus` changes only through the KYC provider's signed webhook. Neither has any public way to write it.

The same rule applies to reading. The support console's merchant view used to send the whole entity, including the last digits of the bank account and the internal risk score. Now each audience gets its own response record.

To make unknown fields fail loudly and not be silently ignored, turn on strict JSON handling. Then a request with `plan` in it gets a 400.

At the re-test, the tester's same request body gets something like this back (the exact message text differs between versions). The attempt can be seen in the logs:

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

> **Watch out!** Some mappers, such as AutoMapper, can "copy everything with the same name". That brings mass assignment back as soon as someone adds a property to the entity. If you use a mapper for requests, list the members explicitly. Add a unit test that fails when the entity gets a property that the DTO mapping does not mention.

> **Boundary check:** DTOs control **which** fields can be written, not **which values** are allowed. `DisplayName` can still be 80 characters of script for the support console to show. That is why output encoding (section 5) is still needed.

**Edge cases and exceptions:**

- **JSON Patch.** A `JsonPatchDocument<Merchant>` endpoint accepts `{"op": "replace", "path": "/plan", "value": "enterprise"}`. Bind patches to the DTO type, never the entity, and allow only listed paths.
- **Nested objects.** A DTO with an `Owner` property of type `User` opens mass assignment again one level down. Nested DTOs must be DTOs all the way down.
- **Reads driven by the query.** OData `$select` and `$expand`, or GraphQL, let the client choose fields. Expose a view model (a class made for display), not the entity set. Otherwise the client can select `riskScore` itself.

> **Mini-challenge:** A developer adds a `[JsonIgnore]` attribute to `Merchant.Plan` and keeps binding the entity, "so `plan` can never be set". Is F8 fixed?

<details><summary>Answer</summary>

Only for `Plan`, and only until the next property. `KycStatus`, `PayoutLimit` and anything added next month can still be written. And reading still leaks every field without the attribute.

It also hides `Plan` from responses that really need it. The fix is a request DTO with only the writable fields, so new entity properties are safe by default.

</details>

### 4. Injection: when data becomes code

**In plain English:** if you build a command by joining user text into it, the user can rewrite the command. Send the command and the user's values separately. Then the user's input can only ever be a value.

**The everyday analogy:** you dictate a letter to a typist who types every word, including "full stop, new paragraph, and also cancel my standing orders". A form with separate boxes for "name" and "amount" cannot be talked into anything. Whatever you write in the name box stays a name.

Injection is one idea applied to many interpreters (programs that read and run text). Your code builds a text that some interpreter will read: SQL, a NoSQL query, a shell command, LDAP, HTML or a template. If user input is pasted into that text, the user can change its *structure*, not only its values.

The cure is always the same: **send code and data by separate routes**. A parameterised SQL query sends the command text and the values separately, so the database never reads the value as SQL. An argument list sends each argument separately, so the shell never reads it as a command.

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

Invoice search let users sort by a column. The developer had correctly parameterised the search text. But then they joined the sort column into the SQL text, because you cannot pass a column name as a parameter.

```csharp
// VULNERABLE: sort is concatenated into the SQL text
public Task<IEnumerable<InvoiceRow>> Search(string merchantId, string text, string sort) =>
    _conn.QueryAsync<InvoiceRow>(
        $"SELECT Id, Number, Customer, Amount, IssuedOn FROM dbo.Invoices " +
        $"WHERE MerchantId = @merchantId AND Customer LIKE @text " +
        $"ORDER BY {sort}",                                  // <- the hole
        new { merchantId, text = $"%{text}%" });
```

The tester sent a true/false test in the `sort` parameter, something like `(CASE WHEN 1=1 THEN Number ELSE Amount END)`, and watched the order change. That is enough to read the database one bit (one yes/no answer) at a time. No quote character was needed. That is why "escape single quotes" is not a defence.

The fix has two parts: parameters for values, and an **allow list** for names such as columns.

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

With Entity Framework Core, the trap is two methods that look the same but are not.

```csharp
// VULNERABLE: FromSqlRaw with an interpolated string concatenates the value
var rows = _db.Invoices.FromSqlRaw($"SELECT * FROM dbo.Invoices WHERE Customer = '{name}'");

// SAFE: FromSql (EF Core 7+) takes a FormattableString and turns {name} into a DbParameter
var rows = _db.Invoices.FromSql($"SELECT * FROM dbo.Invoices WHERE Customer = {name}");
```

EF Core parameterises LINQ queries automatically. This is the best reason to prefer them.

> **Boundary check:** parameters protect values in **this** statement. They do not protect column names, `LIKE` wildcards or SQL that someone else builds later with the stored value. A `%` typed in the search box is still a valid parameter, and it can make the query read every row. Escape wildcards if that matters.

**Edge cases and exceptions:**

- **Second-order injection** (the attack happens later). A customer name is saved safely with a parameter. A month later, a nightly report joins it into SQL text. Saving was safe; using it again was not. Every query, including batch jobs, must use parameters.
- **SQL built inside stored procedures.** Calling a procedure with parameters is not always safe. The procedure must not join them into a text and run it with `EXEC`. Inside it, use `sp_executesql` with parameters too.
- **Logs as an interpreter.** A value with line breaks can create fake log lines. Structured logging with typed fields keeps values as values.

Finally, the database identity should not be able to do damage even if injection gets through. The invoices API's managed identity gets `db_datareader` and `db_datawriter` on its own schema only, never `db_owner`. It connects with Entra authentication, not a SQL password ([Chapter 4](#sec-managed-identity)).

> **Mini-challenge:** The reports team moves invoice search into a stored procedure, `dbo.SearchInvoices @merchantId, @text, @sort`, called with parameters from C#. Inside, it builds `'... ORDER BY ' + @sort` and runs it with `EXEC`. Is F5 fixed?

<details><summary>Answer</summary>

No. The text joining moved from C# into T-SQL, and `@sort` still becomes part of the command text. Inside the procedure, map `@sort` to a known column with a `CASE` expression or an allow list. Or keep the allow list in C# and pass only known column names.

</details>

#### NoSQL injection

NoSQL databases have query languages too, and they can be injected too. Two forms matter for VaultPay.

**Azure Cosmos DB for NoSQL** uses a query language like SQL. Joining user text into it is just SQL injection in another form. Use `QueryDefinition` with parameters.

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

Using the merchant as the partition key is an extra benefit. A query limited to one partition cannot return another merchant's documents at all.

**MongoDB-style operator injection** happens when a JSON body goes into a filter with no strict types. The reseller portal's old login endpoint accepted the body as a `BsonDocument` and passed it to `Find`.

The attack sends a JSON object where a text value was expected, such as `{"email": "a@example.com", "password": {"$ne": null}}`. It means "password is not null", which is true for everyone.

The fix is to bind to a typed DTO with `string` properties, and build filters with the driver's typed builders. Then an object can never arrive where a string should be. (The bigger fix for that endpoint is in section 9: VaultPay should not check passwords there at all.)

#### Command injection

The receipt worker first called an outside image tool to convert uploads.

```csharp
// VULNERABLE: a shell parses the whole string, including the user-supplied file name
Process.Start("/bin/sh", $"-c \"convert {originalFileName} -resize 2000x2000 /tmp/out.png\"");
```

A file name with shell special characters (a semicolon followed by another command) becomes a second command. The fixes, strongest first:

1. **Do not start a process.** Use an image library inside your app.
2. If you must, **do not use a shell**. Set `UseShellExecute = false`. Pass each argument through `ArgumentList` (a shell never reads it). Never use file names supplied by users; create a GUID name.
3. Run the worker with **no outgoing network access it does not need**, and a read-only file system except one temporary folder. Then a missed bug cannot go far.

```csharp
var psi = new ProcessStartInfo("/usr/bin/convert") { UseShellExecute = false, RedirectStandardError = true };
psi.ArgumentList.Add(safeInputPath);        // a path you generated, e.g. /scratch/3f1c...e2.jpg
psi.ArgumentList.Add("-resize");
psi.ArgumentList.Add("2000x2000");
psi.ArgumentList.Add(safeOutputPath);
using var p = Process.Start(psi)!;
await p.WaitForExitAsync(ct);
```

> **Aha!** Every injection fix in this section has the same shape: *the interpreter gets your code and the user's data in separate containers*. Remember that shape. In [Chapter 8](#sec-owasp-llm) you will meet an interpreter, the language model, that has **no** separate container for data. That is why prompt injection cannot be fixed the same way.

### Insecure deserialisation: when the data picks the type

**Deserialisation** turns text or bytes, such as JSON, back into objects in memory. It becomes dangerous when the incoming data can also say **which class** to create. Creating some classes runs code in their constructors or setters. So a sender who picks the class can make your server do things you never wrote.

In .NET, Newtonsoft.Json does this when `TypeNameHandling` is anything other than `None`. It then reads a `$type` property from the request. A broad property type, such as `object` or a general interface, gives the sender the widest choice. Trusting the partner doesn't help, because their system or key could be taken over.

The fix is that your code chooses the types. Give the payload a business field such as `documentType`, and register each allowed value. The sample shows the idea with System.Text.Json.

```csharp
[JsonPolymorphic(TypeDiscriminatorPropertyName = "documentType")]
[JsonDerivedType(typeof(InvoiceDocument), "invoice")]
[JsonDerivedType(typeof(ReceiptDocument), "receipt")]
public abstract record MerchantDocument(string Id);
```

If old partners still send `$type`, add a **type allow-list** as a temporary step: a custom `ISerializationBinder` that returns only known document classes and throws for all others. Then move partners to the new contract with an end date.

Also use specific property types, and run the service with few permissions and limited outgoing network access.

**How you see it works:** turn on the .NET analyser rules CA2326 to CA2330 as errors. Add a test that sends an unknown type name and expects `400`. Log rejected names, and search the code for `TypeNameHandling` in each review.

### 5. Cross-site scripting: when a note becomes a program

**In plain English:** an attacker gets text onto your page that the browser runs as a program. That program acts as whoever is looking at the page.

**The everyday analogy:** a shop window where customers may pin up small cards. One "card" is really a tiny speaker. In the shop owner's voice, it tells everyone passing to give their keys to the man at the door. People trust it because it is in **your** window.

**Cross-site scripting** (XSS) is injection into a web page. The interpreter is the browser, and its "query language" is HTML and JavaScript. Sometimes text controlled by an attacker reaches the page in a way the browser reads as markup or script.

Then the attacker's code runs **with your site's rights**. It can read the page, call your APIs as the signed-in user and change what the user sees.

There are three types. They differ only in *how the harmful text travels*.

| Type | Where the payload lives | VaultPay example |
|---|---|---|
| **Stored** | Saved on the server, served to other users later | F4: a merchant note shown to support staff |
| **Reflected** | In the request, echoed straight back in the response | The legacy settings page echoing a `message` query parameter through `@Html.Raw` |
| **DOM-based** | Never reaches the server; client-side code moves it from a source (URL, `postMessage`, storage) to a sink (`innerHTML`, `eval`, `href`) | An admin-tool tab reading `location.hash` into `innerHTML` |

F4 was stored XSS. This is the most dangerous type, because the victim does nothing unusual. Merchants can add internal notes to their profile ("closed on Sundays", "ask for the finance team").

The React support console showed notes as "rich text", so support staff could see bold text and links. The developer used `dangerouslySetInnerHTML`. The name was a warning, and nobody listened.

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

The attack text had the classic form, shown here only so you recognise it in a log:

```html
<img src="x" onerror="alert(document.domain)">
```

The tester's proof went one step further. It called an admin endpoint from inside the support agent's browser. This is the key lesson in step 9 of the diagram. **Script cannot *read* an `HttpOnly` cookie, but script running on your site can still *use* it**. The browser attaches it to requests to the same site.

HttpOnly limits token *theft*. It does not stop XSS from acting as the user while the page is open.

#### The fixes, layered

1. **Encode on output, for where it lands.** This is the main fix. HTML body, HTML attribute, URL and JavaScript string each need different encoding. Every modern framework does the HTML body case for you:
   - Razor encodes `@value` automatically. `@Html.Raw(value)` turns that off.
   - React escapes `{value}` in JSX. `dangerouslySetInnerHTML` turns that off.
   - Angular sanitises bound values. `bypassSecurityTrustHtml` turns that off.

   So the rule is simple and easy to search for: **every way round the protection needs a security review**. Your code scanner should flag `Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML` and `eval`.

2. **If you need rich text, clean it with an allow list, on the way out.** Show notes as Markdown with raw HTML turned off. Or run the HTML through a maintained sanitiser (DOMPurify in the browser, or a similar server tool). It allows a short list of tags such as `b`, `i`, `a` and `p`, removes every `on*` attribute and allows only `https:` links. Because you clean on output, a sanitiser upgrade also protects old data.

3. **Check URL types.** A link with `href` set to `javascript:...` is script. Allow only `https:` and `mailto:`. Recent React versions block `javascript:` URLs, but check the type on the server anyway, because other clients show the same data.

4. **Add a strict Content Security Policy (CSP)**, so the bug you missed cannot run. This is a second layer, not the fix.

5. **Turn on Trusted Types** where supported. Then risky DOM places such as `innerHTML` accept only values made by a reviewed policy. This stops most DOM XSS at the source.

#### Content Security Policy with nonces

A CSP is a response header that tells the browser which scripts it may run.

The old way was a list of allowed domains (`script-src 'self' cdn.example.com`). Attackers often get round it through JSONP endpoints and script gadgets on allowed hosts.

The modern way is a strict CSP based on **nonces** (random one-time values). Each response carries a new nonce. Only `<script>` elements with that nonce run. `'strict-dynamic'` lets those trusted scripts load their own dependencies.

```http
Content-Security-Policy: default-src 'self'; script-src 'nonce-r4nd0mBase64==' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; require-trusted-types-for 'script'; report-to csp
Reporting-Endpoints: csp="https://csp-reports.vaultpay.example/r"
```

An injected `<img onerror=...>` does not run under this policy, because inline event handlers are not allowed without `'unsafe-inline'`. An injected `<script>` has no nonce.

The nonce must be **new for every response and impossible to guess**. That affects the design. A fully static SPA served from a CDN cannot put a new nonce into `index.html` for each response. VaultPay's options:

- Serve `index.html` from the **BFF**. The BFF makes the nonce, sets the header and puts the nonce on the script tags. The JavaScript files can stay on the CDN, because `'strict-dynamic'` trusts what the nonced loader loads.
- Or use a CSP based on a **hash** (`'sha256-...'`) for the fixed start-up script, calculated at build time.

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

Start with `Content-Security-Policy-Report-Only`. Read the reports for two weeks, fix what breaks, then enforce.

> 🔗 **Frontend implementation:** the framework parts are in the [Angular HTTP and security chapter](#ng-http/h-how-it-works-in-plain-english) (Angular's built-in sanitiser, `ngCspNonce` and the XSRF interceptor). They are also in the [React frontend security chapter](#react-security/h-how-it-works-in-plain-english) (escaping, `dangerouslySetInnerHTML` with DOMPurify, Trusted Types and the BFF cookie pattern).

> **Watch out!** A CSP with `'unsafe-inline'` for scripts is mostly for show. Many teams add it "for now" to make an old widget work, and never remove it. Put it in the risk register with an owner and an expiry date.

> **Boundary check:** a strict CSP stops injected **script**. It does not stop injected **HTML**. A fake "session expired, sign in again" form or a misleading link can still appear. `form-action 'self'` and output encoding handle those. CSP is the seat belt, not the brakes.

**Edge cases and exceptions:**

- **Uploaded SVG logos.** An SVG is an XML document that can carry script. If it is served from VaultPay's own site and opened directly, the script runs there. Serve user uploads from a separate domain, with `Content-Disposition: attachment` where you can.
- **Cleaning, then changing.** If you sanitise HTML and then edit it (add classes, rewrite links), you can create markup the sanitiser never saw. Sanitise last, just before showing it.
- **Data that leaves the page.** The same note text in a CSV export can start with `=` and become a spreadsheet formula. Each place it goes needs its own encoding.

> **Mini-challenge:** The notes fix shows plain text, and the CSP is enforced. A merchant uploads an SVG as their profile logo, and the support console shows it with an image tag. Is there still an XSS risk?

<details><summary>Answer</summary>

Not through the image tag, because browsers do not run scripts in SVGs loaded as images. The risk is a support agent opening the logo URL directly, or a page embedding it as an object.

Then it is shown as a document on VaultPay's site, where its script can run. Serve uploads from a separate domain with no cookies, set `Content-Disposition: attachment`, and add a CSP on the upload domain too.

</details>

### 6. CSRF and SameSite: requests the user never meant

**In plain English:** another website makes your browser send a request to VaultPay. The browser helpfully adds your VaultPay cookie, so VaultPay thinks you meant it.

**The everyday analogy:** a fake letter on your own letter paper asks the bank to change your address. A bank that checks only the letterhead (the cookie) is fooled. A bank that also checks a signature only you can make (the anti-forgery token) is not. And the forger never sees the bank's reply, and does not need to. The address change was the goal.

**Cross-site request forgery** (CSRF) is the mirror image of XSS. XSS runs attacker code *on your site*. CSRF runs no code on your site at all. It makes the **user's browser** send a request *to* your site from somewhere else. It relies on the browser **adding your cookies automatically**.

F6 was on the one part of VaultPay that still used old cookie sessions. These were the legacy MVC settings pages. There a merchant could change the email address that receives payout notices.

Years ago, the session cookie was set to `SameSite=None` so that an embedded partner widget would work. That choice quietly turned off the browser's best CSRF protection.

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

The attacker never sees the response, and does not need to. The change *is* the attack. Payout notices, and with them the password reset route for the payout portal, now go to the attacker.

#### Why bearer tokens are mostly CSRF-proof, and what that costs

Browsers add **cookies** automatically. They never add an `Authorization: Bearer` header automatically. So an API that accepts *only* bearer tokens in a header cannot suffer CSRF. That is why the Angular SPA's API calls were safe from it.

But this is exactly the trade-off in [Chapter 2](#sec-oauth-flows). A token that JavaScript can attach is a token JavaScript can **read**, so any XSS can steal it.

The current guidance (RFC 10017, OAuth 2.0 for Browser-Based Applications) puts a **backend for frontend** (BFF) first. Tokens stay on the server, and the browser holds only an `HttpOnly` session cookie. That brings cookies back, and with them CSRF. So a BFF **must** add CSRF defences.

That is a good trade. CSRF is easy to block completely. Token theft through XSS is not.

| | XSS | CSRF |
|---|---|---|
| Who runs code | The attacker, on **your** site | Nobody on your site; the browser sends a request from **another** site |
| What it needs | A place to inject that reaches a page | Cookies sent automatically, and a change endpoint with no token check |
| Can it read responses? | Yes | No (the same-origin policy blocks reading) |
| Does `HttpOnly` help? | Stops cookie *theft*, not cookie *use* | No |
| Does `SameSite` help? | No | Yes, a lot |
| Do anti-forgery tokens help? | No (XSS can read the token) | Yes |
| Primary fix | Output encoding, sanitising, CSP | SameSite cookies, anti-forgery tokens, Origin checks |

> **Aha!** XSS beats every CSRF defence, because script on your site can read the anti-forgery token and send a fully valid request. That is why you fix XSS first, and why CSP still matters after you add CSRF tokens.

#### The fixes

1. **SameSite cookies.** `SameSite=Lax` stops cookies on POSTs, iframes and fetches from other sites. It still sends them on GETs that move the whole page, so links into your app keep working. `SameSite=Strict` stops them on every request from another site, including links. Use `Lax` for the session cookie and `Strict` for anything more sensitive. Never use `None` for a session cookie. If a partner widget needs it, give the widget its own connection based on tokens.
2. **Anti-forgery tokens** (the synchroniser token pattern) for every request that changes something. ASP.NET Core does this for you when you turn it on for the whole app.
3. **Check `Origin`** (or `Sec-Fetch-Site`) on change requests at the BFF, and reject anything that is not your own site.
4. **Make GET safe.** Never change anything on GET, because `Lax` cookies still travel on top-level GETs.
5. **Step-up for risky changes.** Changing a payout email or bank account needs signing in again with MFA, and sends a notice to the *old* address. That turns a silent takeover into a loud one that can be undone.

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

In minimal APIs on .NET 8 and later, `app.UseAntiforgery()` checks form posts. For JSON endpoints that rely on cookies, you call `IAntiforgery.ValidateRequestAsync` yourself. Angular's `HttpClient` reads a cookie called `XSRF-TOKEN`. It sends it back in the `X-XSRF-TOKEN` header automatically for change requests to the same site. That is why the header name above matches.

**A real-life example: the same fake form, three settings.** The phishing page sends its hidden form to `/settings/payout-email` automatically.

| Configuration | Cookie sent? | Anti-forgery token? | Result |
|---|---|---|---|
| Month 4: `SameSite=None`, no token check | Yes | Not checked | Payout email changed |
| `SameSite=Lax` only | No, cross-site POST | Not checked | Arrives signed out: redirected to sign-in |
| `SameSite=Lax` and anti-forgery | No | Missing anyway | 400, logged as a CSRF attempt |

> **Boundary check:** anti-forgery tokens and `SameSite` prove that a request came from **your** pages. They say nothing about whether the user meant it, if your own page has XSS. They also do not protect GET endpoints that change things. That is why step 4, "make GET safe", is required.

**Edge cases and exceptions:**

- **Cookies with no `SameSite` attribute.** Browsers now treat them as `Lax` by default. But Chrome has allowed cross-site top-level POSTs for a short time after such a cookie is set; check current browser behaviour. Always set the attribute yourself.
- **"Our API only takes JSON."** A form on another site can send `enctype="text/plain"` with a body that looks like JSON, with no preflight (advance check). If the server reads it without checking `Content-Type`, CSRF works. Reject anything that is not `application/json`, and keep the token check.
- **Login CSRF.** An attacker signs the victim into the **attacker's** account, then watches what the victim saves there. Protect the sign-in form with anti-forgery too.

> **Mini-challenge:** The legacy settings app is fixed with `SameSite=Lax` and anti-forgery tokens. Then a developer adds `GET /settings/unsubscribe-payout-alerts?confirm=true` for a one-click link in emails. What is the risk?

<details><summary>Answer</summary>

`Lax` cookies are sent on top-level GETs from other sites. So any site can link the merchant to that URL and turn off payout alerts. These are exactly the alerts that would show a payout takeover.

Never change things on GET. Make the email link open a page with a POST button. Or use a signed, single-use token in the link that is valid only for that one action.

</details>

### 7. CORS misconfigurations: the policy that let everyone in

The **same-origin policy** stops a page on `evil.example` from *reading* responses from `api.vaultpay.example`. **Cross-Origin Resource Sharing** (CORS) is how a server *loosens* that rule for sites it trusts. It is a hole in a wall that you choose to make.

So a wrong CORS policy makes your API *less* safe than having no CORS at all.

**In plain English:** browsers stop one website reading another's data. CORS is the server saying "these websites may read my responses". Get the list wrong and you have invited everyone.

**The everyday analogy:** a block of flats where the post room gives parcels only to residents. CORS is a note on the post room door: "Also give flat 4's parcels to these named friends." F7 was a note saying "give them to anyone who says they are a friend".

For requests that are not "simple" (a `PATCH`, a JSON content type or a custom header), the browser first sends a **preflight** (a check request).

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

F7 was on the old reseller API, which used cookies. Someone had hit the usual wall: browsers refuse `Access-Control-Allow-Origin: *` together with `Access-Control-Allow-Credentials: true`. So they "fixed" it by sending back whatever `Origin` arrived. Then any website a reseller visited could read that reseller's data with `fetch(url, { credentials: "include" })`.

```csharp
// VULNERABLE: reflects every origin, with credentials
builder.Services.AddCors(o => o.AddPolicy("legacy", p => p
    .SetIsOriginAllowed(_ => true)
    .AllowCredentials()
    .AllowAnyHeader()
    .AllowAnyMethod()));
```

The common CORS mistakes. VaultPay found all of them somewhere:

- **Reflecting the `Origin`** (sending back whatever came in), as above.
- **Allowing `null`**. Sandboxed iframes and `file:` pages send `Origin: null`. Allowing it allows anyone who can build a sandboxed iframe.
- **Suffix or regex bugs.** `origin.EndsWith("vaultpay.example")` matches `evilvaultpay.example`. A regex without anchors, or with a dot that is not escaped, matches more than you think.
- **Allowing `http://` origins.** Then anyone on the café Wi-Fi can inject into the plain HTTP page and get its trust.
- **Treating CORS as authorisation.** CORS controls only what *browsers* let pages read. `curl` ignores it completely. It is never access control for the API itself.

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

The best fix of all is a design change. Put a BFF on the **same origin** (site) as the SPA. Then the browser never makes a cross-origin call, and you need no CORS policy at all. A policy you delete is one you cannot set wrongly.

> **Try this yourself:** Against a test API you own, send a preflight with a foreign origin: `curl -i -X OPTIONS https://your-test-api.example/api/items -H "Origin: https://evil.example" -H "Access-Control-Request-Method: PATCH"`. If the response has `Access-Control-Allow-Origin: https://evil.example`, your policy reflects origins. Then repeat with `Origin: null`, and with `https://evilyour-test-api.example` to test for the suffix bug.

**A real-life example: the re-test, three probes.**

| Probe `Origin` | Before (F7) | After the fix |
|---|---|---|
| `https://evil.example` | Reflected, with credentials | No CORS headers: the browser blocks the read |
| `null` | Reflected | No CORS headers |
| `https://evilvaultpay.example` | Reflected | No CORS headers |
| `https://app.vaultpay.example` | Reflected | Allowed, with `Vary: Origin` |

> **Boundary check:** CORS only decides what a **browser** lets a page read. It does not stop requests being sent (a POST from another site still arrives, which is CSRF's area). It means nothing to scripts, servers or `curl`.

**Edge cases and exceptions:**

- **Missing `Vary: Origin`.** If a CDN caches a response that allowed one origin, it may give the same headers to another. Any policy that differs by origin must send `Vary: Origin`. ASP.NET Core's middleware does.
- **Two layers, two policies.** APIM and the service may both add CORS headers. Then you can get duplicates that browsers reject, or a loose layer that hides a strict one. Choose one owner. VaultPay chose APIM.

> **Mini-challenge:** A developer "fixes" F7 with `SetIsOriginAllowed(o => o.Contains("vaultpay"))`. Name two origins that beat it.

<details><summary>Answer</summary>

`https://vaultpay.evil.example` and `https://evilvaultpay.example`, or even `http://app.vaultpay.example` over plain HTTP. Checks on part of the text or its ending match far more than you meant. Use `WithOrigins` with an exact list of scheme, host and port.

</details>

### 8. SSRF: the receipt fetcher that knocked on the metadata door

**Server-side request forgery** (SSRF) happens when your server fetches a URL that an attacker controls or can influence. The server is inside your network. It has your network's routes and firewall exceptions, and may have a managed identity.

SSRF lends all of that to the attacker. It is API7 in the API list, and in Top 10:2025 it is part of A01 Broken Access Control.

**In plain English:** your server fetches a web address for a user. The user picks an address that only your server can reach, such as the cloud's metadata service or an internal admin page.

**The everyday analogy:** a hotel helper who will fetch anything from any address you write down. Most guests ask for theatre tickets. One writes "the safe in the manager's office, please". The helper has the keys and the staff pass to get there.

Here is F3 as exact traffic.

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

Two things saved VaultPay from the worst result:

- **IMDS requires `Metadata: true`** on every request and **rejects requests with an `X-Forwarded-For` header**. Most SSRF bugs let the attacker control the URL but not the headers. A proxy that passes on a request usually adds `X-Forwarded-For`. These two rules exist to weaken SSRF. If the fetcher had a "custom headers" feature for partners, the rules would have been beaten.
- **The managed identity token endpoint** (`/metadata/identity/oauth2/token`) is behind the same header rule. A token from there would have had the roles of the fetcher's identity. These turned out to be `Storage Blob Data Contributor` on the whole receipts storage account, and `Key Vault Secrets User` on a shared vault.

Other hosting platforms put their identity endpoint somewhere else. App Service and Functions use a local endpoint protected by a secret header taken from an environment variable. AKS pods can reach the node's IMDS unless a network policy blocks it.

Check the docs for each platform you use. The rule is the same everywhere: **a workload that fetches URLs supplied by attackers must not be able to reach the place where its own credentials are.**

> **Attacker's view:** Allow lists that check only the URL text are fun. I give you `https://receipts.partner.example` and it redirects to `http://169.254.169.254`. Or I register a domain that points to a public IP when you check it and a private IP when you connect (DNS rebinding). Or I write the address in decimal or IPv6 form. Check the *connection*, not the *text*.

#### The fixes, strongest first

1. **Remove the feature.** Does VaultPay need to fetch any URL at all? No. Merchants upload receipt images. The BFF gives a short-lived, write-only **user delegation SAS** (upload link) for one blob path. The browser uploads straight to Blob Storage, and the OCR worker reads from Blob. No URL from a user ever reaches a server. VaultPay kept URL fetching only for three named partner connections, with fixed host names in configuration.
2. **Allow only listed destinations**, by exact host name and scheme (`https` only, port 443 only), for the cases that remain.
3. **Check the resolved IP address at connection time.** Block private, loopback, link-local, carrier-grade NAT and Azure platform addresses (`169.254.169.254` and `168.63.129.16`). Do it *in the connect step*, so redirects and DNS rebinding cannot get past.
4. **Turn off redirects**, or check each step again.
5. **Limit time and size.** A short connect timeout, an overall timeout and a maximum response size. Check that the content type is an image.
6. **Return general errors.** "We couldn't fetch that image." Never send back the other server's response.
7. **Separate the fetcher and give it very little.** Run it in its own subnet with no managed identity, or one with only the smallest role it needs. Force its outgoing traffic through **Azure Firewall** with an FQDN allow list. Even if someone gets round the code, the network says no.

> **Why Azure Firewall for the fetcher, and not a NAT Gateway?** Both control the way out, but they do different jobs. A NAT Gateway gives a fixed address and many ports. It doesn't ask where the call goes. Azure Firewall compares the host name with the list, so a trick URL ends there. **I'd change when** the server calls only one known partner, and that partner wants a fixed address. [Duel in detail](#why-network/h-nat-gateway-or-no-plan-for-the-way-out)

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

Call it only after checking the URI against the configured list of allowed hosts (`uri.Scheme == Uri.UriSchemeHttps`, `uri.Port == 443` and an exact host match).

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

> **Boundary check:** the IP check at connect time stops the fetcher reaching **private** places. It does not stop it reaching an attacker's **public** server, which can send a 10 GB file or a harmful image. The host allow list and the firewall do that. Also, the check protects only code that uses this handler. Another `HttpClient` in the same worker has none of it.

**Edge cases and exceptions:**

- **A proxy changes what you check.** If the handler uses a proxy, `ConnectCallback` sees the proxy's address, not the target's, so the IP check passes for everything. Set `UseProxy = false` on the fetcher's handler, as the code above does.
- **URLs with user info.** In `https://receipts.partner-one.example@169.254.169.254/`, the part before `@` is a user name and the host is the IP. Compare `Uri.Host` exactly with the allow list. Never use `StartsWith` on the URL text.
- **One check, many addresses.** A host that resolves to one public and one private address passes a check that looks only at the first. The policy above blocks if **any** resolved address is blocked, then connects to an address it checked.

> **Mini-challenge:** A partner asks to send receipts from `https://cdn.partner-four.example`, which is served by a large shared CDN. Meera's team adds the host name to the allow list in code and the FQDN rule in the firewall. What risk is left?

<details><summary>Answer</summary>

The host name is safe, but what it serves is not fully under the partner's control. A shared CDN host may serve other content, and a taken-over partner account could serve a harmful file. The fetcher's size limit, content type check, short timeouts and lack of identity keep that to a small problem.

Better: the partner pushes files to a SAS-limited Blob path, so VaultPay fetches nothing at all.

</details>

> 🔗 **Deep dive:** the egress design uses Azure Firewall in the hub, UDRs that force spoke traffic through it, and FQDN rules. It is built step by step in the Azure Infrastructure track's [hub-and-spoke chapter](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop). The egress options are in [NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

> **Watch out!** Do not rely on an NSG rule to block `169.254.169.254` or `168.63.129.16`. The Azure host handles these platform addresses in a special way, so check the docs before you assume any rule applies to them. Block them in code, give the fetcher no identity, and on AKS use a network policy.

### 9. Cryptographic failures: MD5, and the difference between hashing, encryption and encoding

**In plain English:** a password store should keep a fingerprint that is slow and costly to make. Then checking one login is quick, but guessing billions of passwords is hopeless. MD5 is a fingerprint that is cheap to make.

**The everyday analogy:**

- Encoding is writing in Morse code: anyone with the chart can read it.
- Encryption is a locked box: anyone with the key can open it.
- Password hashing is a wax seal made by a slow, heavy machine. You can check that a seal matches by making another. You cannot turn a seal back into the letter, and nobody can make a billion seals a second.

F9 was a table called `ResellerUsers` in a database that nobody had thought about for three years. It held 31,000 rows of email addresses and **unsalted MD5** password hashes. (A salt is random data added to each password before hashing.) The reseller portal still used it to sign people in.

MD5 fails here for three separate reasons:

- It is **fast**. One modern GPU calculates billions of MD5 hashes per second, so every short or common password is found within hours.
- It is **unsalted** here, so equal passwords have equal hashes. Ready-made lookup tables then crack them all at once.
- It is **broken** for collisions (two inputs with the same hash). That does not matter much for storing passwords. It matters a lot for the reputation of anyone who still uses it.

The confusion behind this is old and common. People use "encrypt", "hash" and "encode" as if they mean the same. They are different tools.

| | Encoding | Encryption | Hashing (for passwords) |
|---|---|---|---|
| Purpose | Represent data in another format | Keep data secret but recoverable | Verify a secret without storing it |
| Reversible? | Yes, by anyone | Yes, with the key | No |
| Needs a key? | No | Yes | No (uses a per-user salt) |
| Examples | Base64, URL encoding, hex | AES-256-GCM, RSA-OAEP | Argon2id, scrypt, bcrypt, PBKDF2 |
| VaultPay use | JWT segments, binary in JSON | Bank details at rest, with keys in Key Vault | Reseller portal passwords until migration |
| Common mistake | "The token is Base64, so it's encrypted" | Storing the key next to the data | Using fast hashes such as MD5 or SHA-256 |

> **Aha!** A password hash should be **slow and use a lot of memory, on purpose**. You calculate it once per login, so the user does not notice 50 milliseconds. An attacker calculates it billions of times, so 50 milliseconds each makes the attack impractical. Using much memory (Argon2id, scrypt) defeats GPUs and special hardware. They have a lot of computing power but little fast memory per core.

**A real-life example: one 8-character lowercase password (illustrative numbers).** There are 26^8, about 209 billion, candidates.

| Hash | Guesses per second (illustrative) | Time to try them all |
|---|---|---|
| Unsalted MD5 on one GPU | 10 billion | About 21 seconds |
| Argon2id at 50 ms, one core | 20 | About 330 years |

Real attackers use many cores and try common passwords first, so the real difference is smaller. But "seconds against centuries" shows the right scale. That is why the choice of hash matters more than almost anything else in the table.

The OWASP Password Storage Cheat Sheet recommends **Argon2id** with at least **m = 19 MiB, t = 2, p = 1**. That means 19,456 KiB of memory, 2 rounds and 1 thread. An equal trade-off is also fine, such as 46 MiB with t = 1. Where Argon2id is not available, it lists:

- scrypt (N = 2^17, r = 8, p = 1);
- bcrypt (cost of at least 10, with a 72-byte input limit);
- for FIPS environments, PBKDF2-HMAC-SHA256 with 600,000 rounds.

Password *rules* changed too. NIST SP 800-63B revision 4:

- requires at least **15 characters for a password used alone**, and 8 when it is one part of MFA;
- says to allow at least 64;
- forbids mixing rules ("one uppercase, one symbol") and regular forced changes.

Instead, check new passwords against a list of leaked and common passwords.

> **Boundary check:** a slow hash protects **strong** passwords. `Summer2026!` falls to a dictionary attack with any hash. That is why the NIST list check matters as much as Argon2id. And hashing does nothing about a password stolen by phishing.

**Edge cases and exceptions:**

- **Huge passwords used to block the service.** Argon2id's cost applies to every login attempt. So a 1 MB "password", or a flood of sign-ins, can use up memory at 19 MiB per hash. Set a generous maximum length (NIST asks you to allow at least 64 characters) and rate-limit sign-in.
- **bcrypt's 72-byte limit.** bcrypt silently ignores input after 72 bytes. If you must use it, do not give it long passphrases or pre-hashes without understanding the trade-off.
- **Unicode passwords.** The same visible password can arrive in different Unicode forms from different keyboards. Normalise it (make it one form) before hashing, or users get locked out on a new device.

#### Migrating 31,000 MD5 hashes without a mass reset

You cannot turn MD5 hashes straight into Argon2id, because you do not have the passwords. But you can **wrap** them today and **upgrade** them at the next login.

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

The batch job on day 1 is the important part. Within hours of the readout, there is **no plain MD5 hash left in the database**. Each row now holds `Argon2id(MD5(password))` with a salt for each user.

For an attacker who steals the table, this is as hard to crack as a normal Argon2id hash. At the user's next sign-in, you check through the wrapped method. Then you calculate a new normal Argon2id hash of the real password and store it with a method marker.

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

Two details matter. `CryptographicOperations.FixedTimeEquals` avoids showing, through timing, how many bytes matched. And the `_ => false` arm means an unknown or damaged method marker fails closed. It does not throw an exception that some caller might catch and treat as success.

If you stay on ASP.NET Core Identity instead, its default hasher uses PBKDF2. Check its round count against the current OWASP number, and raise it with `PasswordHasherOptions.IterationCount`.

The design answer is that **VaultPay should not store reseller passwords at all**. Vivek is moving resellers to **Microsoft Entra External ID** ([Chapter 3](#sec-entra-authz)). It then handles hashing, leak detection, MFA and passkeys.

Check the External ID docs for the current ways to move users who already have passwords. Even if you move them at their next sign-in, you keep this hasher for the last users, so it still must be right.

Cryptographic failures are not only about passwords. The same pen test confirmed that TLS 1.2+ was required everywhere at Front Door and APIM. But it found one internal call between services over plain HTTP inside the VNet.

That is fixed with the Zero Trust rule from [Chapter 5](#sec-zero-trust): encrypt data in transit everywhere, including inside the network.

Card data is a very different topic. The best encryption for a card number is not holding one. Use the payment processor's tokens and keep card numbers (PANs) out of scope.

> 🔗 **Deep dive:** reducing PCI scope with tokenisation is covered in the Enterprise Architecture track's [governance chapter](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch).

### 10. Security misconfiguration and mishandled exceptions

**In plain English:** when something goes wrong, the system should say little and do the safe thing. Showing internal details helps attackers. Carrying on as if the check had passed helps them more.

**The everyday analogy:** a shop's card machine breaks, so the manager lets everyone leave without paying "to keep the queue moving". News spreads fast. The safe failure is a sign saying "cash only for now", not free shopping.

F11 looked like "medium" and was almost left for next quarter. That would have been wrong. A `500` response from the reports service included the full exception: stack trace, the SQL command text and the server name.

That is how the tester first found that the `sort` parameter was joined into the SQL (F5). Configuration findings are often the *map* that makes the critical findings cheap to reach.

**A real-life example: one error, two responses.** The tester sends `sort=Number'` to invoice search.

| | Before | After |
|---|---|---|
| Status | `500` | `500` |
| Body | Stack trace, the SQL text with `ORDER BY Number'`, the server name | `{"title": "An error occurred while processing your request.", "status": 500, "traceId": "00-..."}` |
| What the tester learns | The sort value is pasted into SQL, and which server to target | That something failed; nothing about why |
| What support can do | Read the stack trace from the customer's screenshot | Search the logs by `traceId` |

The detail did not disappear. It moved to where only VaultPay can read it.

**A10 Mishandling of Exceptional Conditions** is new in Top 10:2025. It covers what your code does when things go wrong. It covers showing internal details in errors. More dangerously, it covers **failing open** (allowing when a check breaks).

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

An attacker who can make the risk service slow (a large request, a burst of traffic) can now make every payout skip the risk check. The fix is to **fail closed** for security decisions, and to make the reduced path clear and safe.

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

For errors that reach the client, use **RFC 9457 Problem Details** (a standard error format) with a trace ID that support can look up, and nothing else.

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

The Swagger UI part of F11 is also **API9 Improper Inventory Management** (not knowing which APIs you run). The tester found `api-v1-old.vaultpay.example` still running last year's version with none of this year's fixes. Every API must be registered in APIM.

Every host name in the DNS list must belong to a workload with an owner. Old versions are switched off, not forgotten.

> **Boundary check:** "fail closed" is for **security decisions**. Failing closed on everything is an availability bug, for example when a broken recommendations service blocks checkout. Decide for each dependency whether its failure should block, reduce features or be ignored, and write it down.

**Edge cases and exceptions:**

- **Catching cancellation.** A broad `catch` can catch the client's own cancellation and log it as a risk service outage. Use exception filters, as the fixed code does. Do not treat a user who leaves as an attack.
- **Health endpoints.** A `/health` that lists dependency names, versions and connection status is the map that F3 found on `payouts-internal`. Show a plain "OK" to the public, and the details only on an internal port.
- **Validation errors.** Problem Details for a `400` may list field names, which is fine. But never send back the submitted value. That is reflected content in a JSON response, and a careless client might display it.

> **Mini-challenge:** A developer's authorisation handler puts the membership lookup in `try { ... } catch { context.Succeed(requirement); }`, "so a short database fault does not lock merchants out". What is the risk, and what should the `catch` do?

<details><summary>Answer</summary>

Any failure in the membership lookup now gives access to any object. An attacker can even cause one with a slow or badly formed request. This is fail-open authorisation, the worst case of A10.

The handler should log and return without calling `Succeed`. Then the request is refused, and the endpoint returns a `503` or `404`, never the object.

</details>

### 11. Rate limiting, resource consumption and business flows

**In plain English:** every endpoint needs a sensible limit on how often, how much and how fast one caller can use it. Some business flows need limits even when every request looks normal.

**The everyday analogy:** a nightclub. A doorman counts people in (the edge). The bar limits drinks per person (the service). A manager notices one person buying drinks for 400 strangers (the business flow). Each one catches a different problem.

F10 had two parts.

The first was **brute force** (trying every value). Changing payout bank details needs a 6-digit one-time code sent by SMS. `POST /api/auth/otp/verify` had no limit on attempts.

Six digits means a million combinations. At 50 requests per second from a few IPs, all can be tried in under six hours, and the code was valid for 24 hours.

The second was **resource consumption** (API4). The CSV export took a `pageSize` parameter with no maximum. `pageSize=5000000` held a database connection and 2 GB of memory for four minutes. Three of these at once stopped the reports service.

A third kind of problem is close by: **API6 Unrestricted Access to Sensitive Business Flows**. Last year a script created 4,000 trial merchants to collect referral credit. Nothing was "broken" technically, and every request was valid. The *flow* needed protection: speed limits per device and payment method, bot detection at sign-up, and delayed credit.

The fixes are stacked in layers, and each layer handles a different kind of abuse.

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

> **Watch out!** Behind Azure Front Door and APIM, `HttpContext.Connection.RemoteIpAddress` is the proxy's address, not the client's. If you group by it, every user shares one limit. Group by the signed-in identity where you can. Where you need the client IP, set up the forwarded headers middleware with only the known proxy ranges. Anyone can send an `X-Forwarded-For` header to a service that trusts it blindly.

**A real-life example: the one-time code sums, before and after.**

- Before: a million codes, no attempt limit, 50 guesses a second and a code valid for 24 hours. All codes can be tried in under six hours.
- After: 5 attempts per code, then the code is cancelled, and a code lasts 10 minutes. Each code now gives an attacker a 5 in 1,000,000 chance. Getting a new code means sending a new SMS, which the real merchant sees.

"Three attempts would be safer than five," says Vivek.

"My users type that code with one thumb, standing in a queue," says Pooja. "Give them five."

Five it is. Against a million codes, that's still almost nothing.

> **Boundary check:** limits per user stop one user attacking one account. They do not stop **credential stuffing** (trying leaked passwords), one attempt per account across 10,000 accounts, or abuse that stays just under every limit. That needs signals at the edge (IP reputation, bot rules) and speed limits on the whole flow.

**Edge cases and exceptions:**

- **SMS pumping.** An endpoint that sends an SMS code on request can be abused. It can send thousands of messages to premium-rate numbers, and VaultPay pays for each one. Rate-limit the **sending** of codes per user, per destination number and per country, not only the checking.
- **Limits per instance.** The ASP.NET Core rate limiter counts in memory, on each instance. With six instances, a limit of 5 becomes up to 30. Put the strict security limits (code attempts) in the data store with the code itself. Use in-memory limits to smooth traffic.

> 🔗 **Deep dive:** the methods (token bucket, sliding window) and shared limiting with Redis are in the System Design track's [rate limiting chapter](#sd-resilience/h-part-a-rate-limiting). Where to place it at the gateway is in the Services track's [gateways chapter](#services-gateways/h-rate-limiting-the-nightclub-bouncer).

### Where each control lives

"We pay for a firewall," says Rajesh. "Why didn't it stop F1?"

"Because the request was correct," says Meera. "Only the answer was wrong."

To sum up: no single layer stops all eleven findings, and each layer stops some of them cheaply.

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

The WAF catches the *general* attacks: common SQL injection and XSS text patterns, scanners and floods. It is useful, and PCI DSS expects an automatic tool in front of public web apps. But look at the findings it **could not** have caught: BOLA, BFLA, mass assignment, CSRF, the CORS policy, the SSRF to an internal host name, MD5 and fail-open.

Those are logic and design bugs. Only code, configuration and architecture fix them.

> **Mini-challenge:** For F1, F3 and F6, name the **one** layer in the diagram that must fix it, and one layer that only helps.

<details><summary>Answer</summary>

- **F1 (BOLA):** the invoices API must fix it, with the tenant-limited query and the resource handler. Azure SQL row-level security only helps.
- **F3 (SSRF):** the fetcher's code and design must fix it (no user URLs, checks at connect time, no identity). Azure Firewall only helps, as the last defence in the network.
- **F6 (CSRF):** the old app's cookie settings and anti-forgery tokens must fix it. An `Origin` check at the BFF or gateway only helps.

</details>

> 🔗 **Deep dive:** the WAF rule sets (DRS 2.2, anomaly scoring and tuning exclusions) are covered in the Azure Infrastructure track's [load-balancing chapter](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score).

### Addresses and names end up in logs

HTTPS protects a web address while it travels. At both ends, the address is often written down: in server logs, gateway logs, traces and browser history. Names of cache keys, files and queues travel into logs, errors and backups too.

**An everyday example:** you seal a letter, but you write your bank PIN on the envelope. The post office records the envelope.

So treat every name and address as public inside your company:

- **No personal data in names.** A cache key such as `session:anna@example.com` puts an email in every slow-command log. Use a random ID, or a keyed hash (a fingerprint that needs a secret to compute).
- **No secrets in addresses.** Send tokens in the `Authorization` header.
- **Limit how long values live.** Give sessions and cached personal data an expiry time.

Sometimes you can't use a header. Browsers can't set one on a WebSocket or server-sent events connection, so SignalR sends the access token in the query string. ASP.NET Core can log the full address, query string included. Then:

1. Remove or mask `access_token` before anything is logged, also at gateways and in traces.
2. Accept a token from the query string only on the hub path.
3. Make those tokens short-lived.
4. Limit who can read the logs, and check old logs.

If a token was already logged, treat it as leaked: end the sessions and clean or expire the logs.

**The mistake people make:** masking the application log and forgetting the gateway in front of it, which records the same address.

## Boundaries, trade-offs and traps

Every defence in this chapter has one job that it does well, and one that people wrongly expect from it.

> [!WARNING]
> Don't switch off a whole group of firewall rules to stop false alarms. You remove protection for every path you exclude.

### When to use each control

"Our internal APIs too?" asks Amit. "Only our own services call them."

"Yes," you say. "In F3, a stranger's wish came from our own server. From the inside, it looked like one of us."

So read this list with your internal services in mind as well:

- **Resource-based authorisation handlers and tenant-limited queries:** every API that returns or changes an object owned by a tenant, user or account. No exceptions for "internal" APIs, because SSRF and taken-over services make internal callers untrusted too. The compliance reason is direct: BOLA on cardholder or invoice data is a confidentiality failure you must report under SOC 2, and a PCI DSS access control failure.
- **Row-level security in Azure SQL:** tables shared by many tenants, where a leak between tenants would be in the news. It is a second layer for the day the first one is forgotten.
- **Anti-forgery tokens and SameSite cookies:** any endpoint that authenticates with cookies. That means the BFF, the legacy MVC apps and anything using ASP.NET Core Identity cookies. Pure bearer-token APIs called by mobile apps and services don't need them.
- **Strict CSP with nonces:** every HTML page VaultPay serves. Start with the support console and the payment pages, where XSS would do the most damage.
- **WAF (DRS 2.2) at Azure Front Door:** every public web app and API. It is cheap, wide protection against general attacks and scanners. PCI DSS v4.0.1 expects an automatic technical tool in front of public web applications.
- **Egress allow lists through Azure Firewall:** any workload that makes outgoing calls to places that users or partners can influence.
- **Argon2id:** wherever VaultPay still checks a password itself. The better choice is to stop doing that and let Entra External ID do it.

### When NOT to use it, or not alone

- **A WAF as the fix for BOLA, BFLA or mass assignment.** It cannot see ownership or business rules. A correct request for someone else's invoice looks the same as an allowed one.
- **A regex that blocks bad URLs as the SSRF fix.** There are too many ways to write an IP address. Redirects and DNS rebinding pass straight through text checks. Check at connect time and control egress in the network.
- **CSP in report-only mode for ever.** It is a step during rollout, not a protection.
- **mTLS between every internal service "for security"** when the problem is authorisation. mTLS proves which *workload* is calling. It does not prove which *merchant* the request is for. For most VaultPay paths, managed identities with Entra tokens already prove the workload. Add mTLS where a specific compliance or Zero Trust rule asks for it, not by habit.
- **Hard-to-guess IDs as access control.** Use them to slow down searching, never as the check.
- **Crypto you made yourself.** No own hash designs, no "XOR with a secret", no AES in ECB mode. Use library functions (AES-GCM, Argon2id) and keys in Key Vault.
- **CORS as access control.** It controls only what browsers let pages read.

### Hard boundaries and security traps

- **XSS defeats CSRF defences.** Script on your site can read anti-forgery tokens. Fix XSS and deploy CSP, or your CSRF defences are only for show.
- **`HttpOnly` stops theft, not use.** It is still worth having. A stolen token works from anywhere for its whole life, but XSS that *uses* a session works only while the victim's tab is open.
- **SameSite is about *sites*, not *origins*.** `promo.vaultpay.example` and `app.vaultpay.example` are the **same site**. A taken-over subdomain, or XSS on any related subdomain, gets past SameSite for all of them. Keep anti-forgery tokens and Origin checks even with SameSite. Check DNS for CNAMEs that point to nothing.
- **You cannot parameterise names.** Column names, sort directions and table names must come from an allow list.
- **Encoding depends on the place.** HTML-encoding a value that lands inside a JavaScript string or a URL attribute does not make it safe.
- **403 or 404.** A 403 for another tenant's object confirms that it exists. Use 404.
- **Rate limiting by IP behind a proxy** limits the proxy, not the client. If you trust `X-Forwarded-For` from anyone, clients can choose their own limit group.
- **WAF exclusions grow.** Each false alarm tempts someone to exclude a whole path or rule group. Exclusions must be narrow (one rule, one field), reviewed and logged.
- **Handlers that fail open.** A `catch` that returns `true` in an authorisation or risk decision is an A10 bug waiting for a slow dependency.
- **Token replay.** Even a fully checked bearer token can be used again if stolen. Short lifetimes help. Sender-constrained tokens (DPoP, RFC 9449) help more where clients support them. [Chapter 1](#sec-tokens) covers tokens.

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

"F10 is almost sure to happen," says Rajesh. "Why isn't it first?"

"Because we can add a limit tomorrow," says Sanjay. "But when one merchant has read another one's invoice, nobody can make them forget it."

That is how the chart set the order of work. Everything in the top-right was fixed within ten working days, and the outside testers checked it all in week 4. F10 and F11 were cheap, quick fixes done in the same sprint. Nothing went to the backlog without an owner and a date.

### How to choose: one rule

**Decide on the server, as close to the data as possible, with a deny-by-default policy. Treat every input, header, URL and dependency failure as hostile.** Then add edge controls (WAF, APIM, CSP, firewall) as cheap, wide protection, never as the decision itself. For example, the gateway can say "this is a merchant". Only the invoices API can say "this is their invoice".

## Templates, policies and threat models

Take one of these into your next code review. Which one? The one that would have found your last bug.

### Template 1: pen-test finding remediation tracker (VaultPay, month 5)

"The immediate fix is for the testers," says Rekha. "The structural control is for me." So read that column first. It shows what stops the same habit in the next endpoint.

| ID | Owner | Immediate fix | Structural control | Regression test | Re-test |
|---|---|---|---|---|---|
| F1 BOLA export | Anjali | Tenant-scoped query on export | `InvoiceAuthorizationHandler` on every invoice route; RLS on `dbo.Invoices` | Cross-tenant route matrix in CI | Week 2 |
| F2 BFLA payout limit | Anjali | `PlatformAdmin` policy | Fallback policy; admin API split with its own audience | Route catalogue test: every route has a named policy | Week 2 |
| F3 SSRF | Meera's platform team | Disable URL fetch for merchants | Direct-to-Blob upload with SAS; IP policy at connect; Azure Firewall egress; identity removed from fetcher | Unit tests for blocked ranges and redirects | Week 3 |
| F4 Stored XSS | Admin tools team | Render notes as text | Sanitiser for rich text; strict CSP; Trusted Types; lint rule for escape hatches | Payload corpus test on note rendering | Week 2 |
| F5 SQL injection | Reports team | Sort allow-list | Static analysis rule for string-built SQL; least-privilege DB identity | Fuzz tests on all query parameters | Week 2 |
| F6 CSRF | Legacy apps team | SameSite Lax and anti-forgery | Global `AutoValidateAntiforgeryTokenAttribute`; step-up for payout changes | Cross-site form test | Week 3 |
| F7 CORS | Legacy apps team | Exact origin list | Shared CORS config in APIM; BFF on same origin | Preflight test with a foreign origin | Week 2 |
| F8 Mass assignment | Anjali | DTO for `PATCH /merchants/me` | Unmapped JSON members rejected; APIM `validate-content` | Test that extra fields return 400 | Week 2 |
| F9 MD5 | Vivek | Wrap all hashes in Argon2id | Rehash on login; move resellers to Entra External ID | Hasher unit tests, scheme coverage | Week 1 |
| F10 Rate limits | Anjali | OTP attempt cap | Layered limits at Front Door, APIM and service | Load test asserting 429s | Week 3 |
| F11 Errors and Swagger | Platform team | ProblemDetails, Swagger off | API inventory in APIM; old hostnames removed | Smoke test for stack traces in 5xx | Week 1 |

### Template 2: STRIDE view of the findings

[Chapter 6](#sec-threat-modeling) gives the full STRIDE method. Here is how this pen test fits into it. Then the threat model for the next feature asks these questions *before* the testers do.

| STRIDE | What went wrong | Findings | The question to ask in design review |
|---|---|---|---|
| **S**poofing | Another site acted as the user | F6 CSRF | Which endpoints accept ambient credentials, and how do they prove intent? |
| **T**ampering | Client changed fields or query structure | F5, F8 | Which inputs reach an interpreter or an entity, and through what channel? |
| **R**epudiation | Payout email change had no audit event with the old value | F6 (impact) | Can we prove who changed a sensitive setting, from where, and what it was before? |
| **I**nformation disclosure | Other tenants' data, internal hosts, stack traces | F1, F3, F7, F11 | For every object returned, who owns it and who checked? |
| **D**enial of service | Exports with no limit, unlimited code attempts | F10 | What is the most costly request one caller can make, and how often? |
| **E**levation of privilege | Merchant reached admin function; note ran as support agent | F2, F4 | Which functions are privileged, and which content crosses into privileged views? |

### Template 3: API authorisation test matrix

Copy this into every API's test plan. Each cell is an automated test. For example, merchant A's accountant may export an invoice, but may not cancel it.

- `A` is merchant A's owner, `B` is merchant B's owner and `Acc-A` is merchant A's accountant.
- `Sup` is support staff without a grant, and `Adm` is a platform admin.

| Endpoint | A | B | Acc-A | Sup | Adm |
|---|---|---|---|---|---|
| `GET /api/invoices/{A-invoice}` | 200 | 404 | 200 | 404 | 200 (audited) |
| `GET /api/invoices/{A-invoice}/pdf` | 200 | 404 | 200 | 404 | 200 (audited) |
| `POST /api/invoices/{A-invoice}/void` | 200 | 404 | 403 | 404 | 403 |
| `PATCH /api/merchants/me` with `plan` field | 400 | 400 | 400 | 403 | 400 |
| `PUT /api/admin/merchants/{A}/payout-limit` | 403 | 403 | 403 | 403 | 200 |
| `GET /admin/merchants/{A}/notes` | 403 | 403 | 403 | 200 with ticket grant only | 200 |

Create the BOLA rows from the route table, do not write them by hand. Then a new route cannot escape the matrix.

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

The clever part is that `FillRoute` throws an error for an unknown route parameter. A developer may add `/api/statements/{statementId}`. Then the tests fail until someone teaches the seed data (test data) what a statement is and who owns it. The new route is tested on the day it is written.

### Template 4: secure code review checklist by category

"Eleven groups of questions, for a change of four lines?" asks Amit.

"No, only the groups that your change touches," says Anjali. For example, a new export needs the lines on object access and limits, but not the one on cookies.

- **Object access:** Does every query on tenant data filter by a tenant ID that the server worked out? Is a resource handler called before returning or changing the object? Does another tenant's ID return 404?
- **Function access:** Does the endpoint have a named policy? Would it be refused if the attribute were deleted (fallback policy)? Is it in the right API and audience?
- **Properties:** Are request and response DTOs used, never entities? Are unknown JSON fields rejected?
- **Injection:** Is any SQL, Cosmos query, shell command, LDAP filter or template built by joining text? Any `FromSqlRaw` with interpolation? Any column or table name taken from input without an allow list?
- **Output:** Any `Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML`, `eval` or `href` that a user controls? Each needs a sanitiser and a reviewer's name.
- **Cookies:** `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax` or `Strict`? Anti-forgery on every change?
- **CORS:** Exact origins only? Is a CORS policy needed at all, or can a same-origin BFF remove it?
- **Outgoing calls:** Can input influence the destination? Is there a list of allowed hosts, an IP check at connect time, no redirects, timeouts and a size limit?
- **Secrets and crypto:** Any password handling? Argon2id with OWASP settings? Any crypto you made yourself? Keys in Key Vault?
- **Errors:** ProblemDetails with trace ID only? Any `catch` that gives access or skips a check?
- **Limits:** Page size limit? Rate limit policy on the endpoint? Is this a sensitive business flow that needs speed limits?

### Template 5: outbound request (anti-SSRF) policy

The first row does most of the work. If nobody can hand over a URL, the other rows are there for the bad day only.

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

Add `preload` to HSTS only when every subdomain serves HTTPS, because it is hard to undo.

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

This section applies the fixes in .NET and Azure.

### The merchant API's `Program.cs`

This brings the chapter's controls into one place. It uses **Microsoft.Identity.Web 4.x**, which targets .NET 8 and later.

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

The External ID instance and authority format above shows the shape only. Check the External ID docs for the exact authority for your tenant. `RequireScopeOrAppPermission` comes from Microsoft.Identity.Web. Check the overloads in the version you install.

### APIM: the gateway's share of the work

APIM checks tokens, applies CORS in one place, limits sizes and rejects unexpected JSON fields before the request reaches a service. It is the second line of defence, not the first. The services still enforce everything above.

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

For the CSV export only, add a daily quota, so one merchant cannot take over the reports service:

```xml
<quota-by-key calls="20" renewal-period="86400"
    counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Subject)" />
```

> 🔗 **Deep dive:** for what belongs at the gateway and what belongs in the service, see these.
> The Services track's [what a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do) and the Design Patterns track's [Gatekeeper pattern](#dp-ops-security/h-pattern-gatekeeper).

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

All other traffic from that subnet hits the firewall's default deny and is logged.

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

Defender for Cloud adds two things:

- Its API security features find APIs published through APIM. They flag those with no authentication or open to the outside. This helps the API9 inventory.
- Its recommendations flag configuration mistakes, such as public network access on storage and databases.

Check the current Defender for APIs and Defender CSPM docs for which plans include which features.

### Security checklist

"Which of these lines would have found F1?" asks Rekha.

"The last one," says Anjali. "It asks every route, even the one that we forgot."

- [ ] Every API has a **fallback policy** that requires sign-in, and every endpoint has a named policy.
- [ ] Every object owned by a tenant is loaded with a **tenant filter that the server worked out** and checked by a **resource-based handler**. Other tenants' IDs return **404**.
- [ ] SQL tables shared by tenants have **row-level security** as a second layer.
- [ ] Admin functions are in a **separate API and audience**.
- [ ] Requests bind to **DTOs**. Unknown JSON fields are rejected. Responses use a record for each audience.
- [ ] No SQL, NoSQL queries or shell commands built by joining text. Column and table names come from **allow lists**.
- [ ] Every way round framework protection (`Html.Raw`, `dangerouslySetInnerHTML`, `bypassSecurityTrust*`, `innerHTML`) is flagged by code scanning and reviewed.
- [ ] HTML responses have a **strict CSP with nonces** in enforce mode, plus the basic headers.
- [ ] Endpoints that sign in with cookies use `__Host-` cookies, **SameSite Lax or Strict**, anti-forgery tokens and Origin checks.
- [ ] CORS uses an **exact origin list**, or is not needed because the BFF is same-origin.
- [ ] No URL from a user reaches a server. Any other outgoing fetches use a list of allowed hosts, **IP checks at connect time**, no redirects, limits and **firewall egress control**.
- [ ] No workload that fetches outside content holds a powerful managed identity.
- [ ] Passwords, where still stored, use **Argon2id at m = 19 MiB, t = 2, p = 1** or stronger. No MD5, SHA-1 or unsalted hashes anywhere.
- [ ] Security decisions **fail closed**. Errors are ProblemDetails with a trace ID only.
- [ ] Rate limits exist at the edge, gateway and service, grouped by identity. Page sizes have a maximum. Sensitive flows have speed limits.
- [ ] Every API is in the APIM inventory. Old versions and host names are switched off. Swagger UI is off in production.
- [ ] Azure Front Door runs **WAF DRS 2.2** in Prevention mode, with reviewed, narrow exclusions.
- [ ] A **cross-tenant authorisation test** built from the route table runs in CI.

## War stories

Three good controls, and three bad weeks. In each story, look for the moment when somebody could have noticed it earlier.

> **War story:** *The WAF exclusion that removed a whole group.* The WAF went into Prevention mode. Then merchants' invoice notes with phrases like "select one of the options below" were blocked again and again by SQL injection rules. To stop the support tickets, someone added an exclusion that turned off the whole SQL injection rule group for `/api/*`.
>
> For three weeks the WAF gave no protection against SQL injection on any API, including the reports endpoint that had F5. The fix:
>
> - exclusions cover **one rule and one request field** (for example, the `notes` property of one operation);
> - they are created only through a reviewed IaC (infrastructure as code) pull request;
> - a weekly query lists every exclusion with its owner.
>
> The lesson is not "WAFs are useless". It is that a WAF changed out of frustration becomes a WAF in name only.

> **War story:** *The CSP that broke the payment page.* The first enforced CSP on the merchant billing page blocked the payment provider's hosted fields script. Checkouts failed for forty minutes. It had been tested in report-only mode, but only on the dashboard pages.
>
> Now VaultPay rolls CSP out page by page. It keeps report-only running on every page for two weeks, with reports linked to an alert. It also has an automated checkout test in the release pipeline.
>
> There is a compliance side too. PCI DSS v4 asks for a list and approval of scripts on payment pages, and a way to detect changes nobody approved. A strict CSP with reporting is a large part of the evidence. Check the standard for the exact wording.

> **War story:** *SameSite did not save them.* You advised a team before VaultPay. It had done everything right: `SameSite=Lax` session cookies, bearer tokens for APIs and a strict CSP.
> Then an old marketing subdomain's CNAME still pointed at a deleted cloud resource, and someone claimed it.
>
> The attacker now controlled `promo.theirapp.example`, which is the **same site** as `app.theirapp.example`. SameSite cookies were sent on requests from it, and a form there could change account settings. Anti-forgery tokens on the app would have stopped it. So would a DNS check for records that point to nothing. VaultPay has both now.

## Interview corner

Practise naming the bug, the cause and the fix. Then compare with the model answer.

**Q1. What's the difference between BOLA, BFLA and BOPLA, and how do you prevent them across 20 microservices rather than one endpoint at a time?**

- BOLA (API1) is reaching *another user's object* by changing an ID.
- BFLA (API5) is reaching a *more powerful function*, such as an admin endpoint.
- BOPLA (API3) is reading or writing *fields* you should not, which includes mass assignment.

With many services, the protection must be built into the design:

- Use a deny-by-default fallback policy, so an endpoint with no attribute is never open.
- Put admin functions in a separate API with its own audience.
- Use a shared resource-based authorisation handler and tenant-limited data access, so the check is the normal route.
- Bind to DTOs and reject unknown fields.

Then prove it with a cross-tenant test matrix built from the route table, so new routes are tested on the day they are written. The gateway helps with authentication and broad scopes. It cannot do checks on objects, because only the service that owns them knows who owns each one.

**Q2. You've parameterised every query, but a pen tester still found SQL injection in a sort parameter. How, and what's the fix?**

Parameters can only carry *values*. Column names, table names and words like `ASC` and `DESC` are *names or syntax*. So developers join them into the text, and that is where the injection is.

The fix is to pass user input through an allow list. This is a dictionary from friendly names to known column names. Set the sort direction from a true/false value. As a second layer, give the database identity few rights. Then a missed injection can read little and write nothing outside its schema.

In EF Core, also watch for `FromSqlRaw` called with an interpolated string, which joins the text. `FromSql` parameterises it.

**Q3. Explain XSS versus CSRF. Does moving tokens into an HttpOnly cookie behind a BFF make you safer?**

XSS runs attacker script on your site. CSRF makes the victim's browser send a request to your site from another site, relying on cookies being attached automatically.

A token in `localStorage` can be stolen by any XSS and works from anywhere until it expires. If tokens move to the BFF with an `HttpOnly` session cookie, XSS can no longer *steal* them. It can still *use* the session while the page is open.

In exchange, you bring back cookies, so you must add CSRF defences: SameSite Lax or Strict, anti-forgery tokens and Origin checks. It is a good trade, which is why RFC 10017 puts the BFF first.

CSRF can be defended completely, and token theft through XSS cannot. And you still need a strict CSP, because XSS beats CSRF defences.

**Q4. Design a safe "import from URL" feature on Azure.**

First, ask if it is needed. Direct upload to Blob Storage with a short-lived, write-only SAS removes SSRF completely.

If it is required:

- Allow only `https` on 443 and a list of allowed hosts.
- Resolve DNS and check the IP **at connect time** (a `SocketsHttpHandler.ConnectCallback`). Block loopback, private, link-local (including `169.254.169.254`), CGNAT and Azure platform addresses. This beats redirects and DNS rebinding.
- Turn off redirects, limit time and size, check the content type and return general errors.
- Run the fetcher in a separate subnet with no managed identity, or a very small one.
- Force egress through Azure Firewall with an FQDN allow list.

Say that IMDS requires the `Metadata: true` header and rejects `X-Forwarded-For`, which weakens many SSRF attempts. But do not rely on that alone.

**Q5. You find 31,000 unsalted MD5 password hashes. Walk me through the next 24 hours and the next six months.**

**First day.** Treat it as an exposure. Check whether anyone ever accessed the table wrongly. If so, start incident response and force password resets. In both cases, run a batch job that:

- replaces each MD5 hash with Argon2id of the MD5 value;
- uses a salt for each user and OWASP's minimum settings (19 MiB, t = 2, p = 1);
- deletes the MD5 values, so by evening no fast hash remains.

**Next weeks.** Check sign-ins through the wrapped method. When sign-in succeeds, hash the real password normally. Force a reset for anything still wrapped after a deadline.
Also apply the NIST SP 800-63B rev 4 policy. Require at least 15 characters when the password is the only factor. Use no mixing rules, and check against leaked password lists.

**Six months.** Move those users to Entra External ID, so the company stops storing passwords at all.

Through all of it, explain the difference. Hashing is one-way and slow on purpose. Encryption can be reversed with a key. Encoding protects nothing.

## Check your understanding

1. The WAF is in Prevention mode with DRS 2.2. Which of F1, F5 and F8 could it plausibly have blocked?

<details><summary>Answer</summary>

Only F5, and only if the injected `sort` value matched a known SQL injection pattern. F1 (BOLA) and F8 (mass assignment) are correct requests. They differ from allowed ones only in whose data they touch, which a WAF cannot know.

</details>

2. Why return 404 rather than 403 when merchant B asks for merchant A's invoice?

<details><summary>Answer</summary>

A 403 confirms that the ID exists, so the API can be used to find which IDs are real. A 404 looks exactly like a mistyped ID.

</details>

3. A BFF uses `SameSite=Strict` cookies. Does it still need anti-forgery tokens or an `Origin` check?

<details><summary>Answer</summary>

Yes. `SameSite` works on sites, not origins. So a taken-over related subdomain counts as the same site, and its requests carry the cookie. An `Origin` check or token stops that, and both are cheap.

</details>

4. The fetcher's IP check blocks `169.254.169.254`, but the handler is configured with a corporate proxy. What happens?

<details><summary>Answer</summary>

The connect callback checks the proxy's address, which is allowed. So every target passes the check, including the metadata service. Turn the proxy off for the fetcher, or check the target before it reaches the proxy. Rely on the firewall as the last defence.

</details>

5. You can choose only one change this week for the 31,000 MD5 hashes. Which?

<details><summary>Answer</summary>

The day 1 wrap: replace every MD5 value with Argon2id of the MD5 value, and delete the MD5. It removes the fast hash from the database at once, and no user needs to sign in.

</details>

6. The OTP endpoint has a per-instance in-memory limit of 5 attempts per 15 minutes, on six instances. What's the real limit, and where should it live?

<details><summary>Answer</summary>

Up to 30 attempts, because each instance counts separately. The attempt counter belongs with the code itself in the data store. Then the code is cancelled after 5 attempts, whichever instance handles them.

</details>

## Key takeaways

- **Most OWASP findings are one mistake:** the server trusted something it should have checked. Name the trust, then remove it.
- **Authorisation has four levels:** token, function, object and property. API2, API5, API1 and API3 match them one to one. Every request passes all four, and only the service that owns the data can check the object.
- **Make the safe way the normal way:** fallback policies, shared resource handlers, tenant-limited data access, DTOs and a cross-tenant test built from routes.
- **Injection and XSS are the same bug** in different interpreters. Keep code and data apart, use allow lists for names and encode for the place the output lands.
- **CSP with nonces is the seat belt for XSS**, and XSS defeats CSRF defences. Fix XSS first, then add SameSite, anti-forgery tokens and Origin checks wherever cookies sign users in.
- **CORS loosens security; it never adds it.** Use exact origins, or remove CORS with a same-origin BFF.
- **Solve SSRF with design first:** do not fetch user URLs, check at connect time, give the fetcher no identity and send egress through Azure Firewall.
- **Hash passwords with Argon2id** (at least m = 19 MiB, t = 2, p = 1). Move old hashes by wrapping them, and prefer not to store passwords at all.
- **Fail closed and say little.** Badly handled errors (A10) are where fail-open authorisation and information leaks hide.
- **A WAF is wide, not deep.** DRS 2.2 at Front Door is worth having. It could not have caught seven of the eleven findings.

## Next steps

- [Chapter 6 · Practical threat modelling with STRIDE](#sec-threat-modeling)
- [Chapter 8 · OWASP Top 10 for LLMs and securing AI systems](#sec-owasp-llm)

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
- Microsoft Learn, polymorphic serialisation in System.Text.Json: https://learn.microsoft.com/dotnet/standard/serialization/system-text-json/polymorphism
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
- Microsoft Learn, Security considerations in ASP.NET Core SignalR: https://learn.microsoft.com/aspnet/core/signalr/security
