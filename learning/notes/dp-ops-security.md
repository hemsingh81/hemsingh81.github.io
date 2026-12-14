---
title: Chapter 12 · Gatekeeper, federated identity, health endpoints and external configuration
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce passes a large retailer's security audit in six weeks with six operational patterns, gatekeeper, federated identity, health endpoint monitoring, external configuration store, throttling and quarantine, each with its boundaries and its Azure and C# implementation.
---

## In short

Some patterns don't change what your system *does*. They change whether it can be **trusted** and **operated**. This chapter covers six of them from Microsoft's cloud design patterns catalogue, all forced on NexusCommerce by one security audit: a **Gatekeeper** so nothing untrusted touches a trusted service directly; **Federated Identity** so buyers' staff sign in with their own company accounts; **Health Endpoint Monitoring** so load balancers and routers know what's really working; an **External Configuration Store** so settings and secrets live in one governed place; **Throttling** so one client can't starve the rest; and **Quarantine** so no uploaded file is used before it's been checked. Each one is simple to describe and easy to get subtly wrong, so the boundaries matter as much as the mechanics.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos); [Azure Services Field Guide: Ch 6 · Identity, secrets, security posture and governance](#azs-security).

> **Note on the timeline:** this chapter steps back to **year 3**, before the stamps of [Chapter 11](#dp-geode-stamps). Everything built here becomes one of the "shared global services" that Chapter 11 has to protect.

## The architectural crisis

**Year 3, month 7. Monday, 08:30.**

Lavanya Kamath forwards an email with one line on top: *"This is the big one."* A national home-and-garden retailer with **640 stores** wants to move all of its supplier purchasing onto NexusCommerce. It would be the largest contract in the company's history. It comes with a **212-question security questionnaire** and a sentence that makes Vaibhav Kulshreshtha put his coffee down: *"Our appointed testers will begin a penetration test of your production platform on Wednesday."*

**The following Monday, 17:05.** The findings report arrives. Six findings, two of them serious:

| # | Severity | Finding | Evidence the testers attached |
|---|---|---|---|
| F1 | **Critical** | The Orders API is reachable on its public Container Apps hostname, **bypassing Front Door and its WAF**. A crafted search parameter returned a stack trace naming SQL tables | A screenshot of the stack trace, and the raw hostname |
| F2 | **High** | Buyers' staff sign in with NexusCommerce **usernames and passwords**. 37 accounts belong to people who have **left** their companies | A sign-in with a leaver's credentials, which worked |
| F3 | **High** | Uploaded files are **not scanned**. A standard antivirus test file uploaded as a "price list PDF" was processed and offered for download to other buyers | The download link, served to a second test account |
| F4 | Medium | **Secrets in source control and pipeline variables**. Configuration differs between replicas of the same service | The LedgerPro password in an old commit; three different TaxCalc URLs across three replicas |
| F5 | Medium | **No health endpoint**. The load balancer probes `/`, which serves the web app's static shell even when the database is unreachable | A probe returning 200 while the API returned 500 |
| F6 | Medium | **No per-client limits**. A scripted client at 2,000 requests per second degraded the service for every other user | Latency graphs during the test |

The retailer's head of security is polite and immovable: *"We sign when the critical and high findings are closed, with evidence. The mediums need a dated plan."*

Two of the findings weren't news to the team. They'd already hurt:

- **Three weeks earlier, 10:14.** Trisha's chain had a bug in its ERP integration. It retried a failing batch in a tight loop: **1,800 requests per second for 25 minutes**. Checkout p95 for *every* buyer went from 300 ms to 4.2 s. The edge had a per-IP limit, but the ERP spread its calls across 40 outbound IP addresses, so nothing tripped.
- **Last month, Tuesday 02:10 to 02:50.** One Orders replica exhausted its database connection pool after a deadlock. The load balancer kept sending a third of all requests to it for **40 minutes**, because its probe asked `/` and the static shell always answered 200.

In the review, Kailash Gupta goes quiet when F4 comes up. "The LedgerPro password has been in the repo history since year 1. I rotated it once. It's in the history twice now."

Ritesh Dutta, eighteen months into the job, raises his hand. "The three TaxCalc URLs are partly me. During the incident last month I set an environment variable on one replica to point at TaxCalc's backup endpoint. It fixed the incident. I forgot to undo it."

Darshan Rane answers before anyone else can. "You fixed a live incident at 2 a.m. The platform let a fix live on one replica forever with no record. That's the platform's bug, not yours."

Vaibhav sets the rules. "Six weeks. No rewrite. Every finding gets a pattern, an owner and evidence." Himani Ranade adds one: "And the evidence goes in one folder. Our own auditors will ask for the same things next year."

The findings, grouped the way you present them to the board:

```mermaid
mindmap
  root((Security audit))
    Edge
      Public API bypasses Front Door
      Stack traces in error responses
    Identity
      Local passwords for buyer staff
      37 leavers still active
    Operations
      No real health endpoint
      One client can slow everyone
    Configuration
      Secrets in repo history
      Replicas disagree on settings
    Files
      Uploads never scanned
```

You map each finding to a pattern:

| Finding | Pattern | Owner |
|---|---|---|
| F1 | **Gatekeeper** | Charu Bedi |
| F2 | **Federated Identity** | Darshan, with Lavanya on the buyer side |
| F5 | **Health Endpoint Monitoring** | Ritesh, with Charu reviewing |
| F4 | **External Configuration Store** | Kailash and Charu |
| F6 | **Throttling** | Darshan |
| F3 | **Quarantine** | Nakul Sood (he owns the catalogue import pipeline) |

> **Aha!** Notice that Ritesh owns the health endpoint. Giving the person who was burned by a gap the job of closing it is the fastest way to turn an embarrassment into expertise, as long as someone senior reviews the work.

## Pattern: Gatekeeper

### The core mechanics

**In plain English:** a **gatekeeper** is a dedicated, hardened host that sits between untrusted clients and your trusted services. It **validates and sanitises every request** before passing it on. Crucially, the gatekeeper itself has **no access to your data or secrets** beyond what it needs to forward requests, and your trusted services **accept traffic only from the gatekeeper**. If an attacker fully compromises the gatekeeper, they get a box that can forward requests, not a box with the database password.

**The everyday analogy: a bank teller behind glass.** You never walk into the vault. You speak through a window. The teller checks your ID and your slip, refuses anything malformed, and passes approved requests to the back office. The teller doesn't hold the vault key, and the back office never serves customers directly.

The algorithm, step by step:

1. **Split the network into zones.** The gatekeeper lives in a zone reachable from the internet. Trusted services live in a private zone with **no public endpoint at all**.
2. **Terminate TLS and inspect at the edge.** Apply web application firewall (WAF) rules for common attacks (injection, protocol abuse), bot rules and IP reputation.
3. **Authenticate.** Validate the token's signature, issuer, audience and expiry. Reject anonymous calls to anything that isn't public.
4. **Validate the shape.** Allow only known methods and paths, cap header and body sizes, check content types and JSON schemas.
5. **Sanitise.** Strip headers a client could spoof (like an internal tenant header), and re-add them from the validated token. Strip server banners from responses. Replace error details with a generic problem response.
6. **Apply limits** (see the Throttling pattern below).
7. **Forward with the gatekeeper's own identity**, never with secrets the client supplied.
8. **Log every decision**, and **fail closed**: if a check can't run, the request doesn't pass.

On Azure, NexusCommerce's gatekeeper is two layers: **Front Door with WAF** at the edge (coarse, protocol-level checks) and **API Management** (application-aware checks), in front of Container Apps that are only reachable privately.

```mermaid
flowchart TB
  U["Users<br/>buyers, suppliers, ERPs"] --> FD["Azure Front Door Premium<br/>WAF managed rules and bot rules"]
  subgraph PRIV["Private network, no public endpoints"]
    APIM["Azure API Management<br/>tokens, schemas, limits"]
    ORD["Container Apps<br/>orders API, internal ingress"]
    CAT["Container Apps<br/>catalogue API, internal ingress"]
    SQL["Azure SQL Database<br/>private endpoint"]
    KV["Key Vault<br/>private endpoint"]
  end
  FD -->|"private origin"| APIM
  APIM --> ORD
  APIM --> CAT
  ORD --> SQL
  ORD --> KV
  X["Tester using the old public hostname"] -.->|"no public ingress, connection refused"| ORD
```

Three requests arrive at the gatekeeper on the day the fix ships. Here's what happens to each:

```mermaid
sequenceDiagram
  participant A as Attacker
  participant B as Buyer app
  participant WAF as Front Door WAF
  participant GW as API Management
  participant API as Orders API
  A->>WAF: GET /api/products?q=1 OR 1=1
  WAF-->>A: 403, managed injection rule matched
  A->>WAF: POST /api/orders with a forged x-nc-tenant header
  WAF->>GW: Passes the WAF, no attack signature
  GW-->>A: 401, no valid token
  B->>WAF: POST /api/orders with a valid token
  WAF->>GW: Clean request
  GW->>GW: Validate token, schema and size, apply limits
  GW->>GW: Strip client x-nc-tenant, set it from the token
  GW->>API: Forward over the private network
  API->>API: Validate the token again
  API-->>B: 201 Created
```

> **Aha!** The gatekeeper's most important property is **what it can't do**. It can't read the database. It can't decrypt secrets. A remote-code-execution bug in a parser on the gatekeeper is bad; the same bug inside the Orders API, which holds the database connection, is a breach.

> 🔗 **Deep dive:** Zones, layers and "never trust the network" are covered in [Services · Ch 10 · Security, secrets and governance — Defence in depth: layers, not a single wall](#services-security/h-defence-in-depth-layers-not-a-single-wall), and getting data stores off the internet in [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- Public endpoints sit in front of services that hold **sensitive data** or **credentials** (orders, credit, payments).
- A compliance regime or a customer's security team requires a **separate trust zone** at the boundary.
- Many backends need **consistent** validation, and you don't trust every team to implement it identically.
- A backend **can't defend itself**: LedgerPro's 15-year-old SOAP endpoint has no input validation worth the name.

**When NOT to use it**: over-engineering traps:

- **Internal service-to-service calls.** Adding another hop inside your private network doesn't add a trust boundary. Use tokens with app roles, and mTLS where the platform gives it cheaply.
- **As the only defence.** Services still validate tokens and authorise every action. A gatekeeper that "makes backend checks unnecessary" is a single bug away from a breach.
- **As a home for business rules.** "Can this buyer order this product at this price?" belongs in the domain, not in gateway policy XML.
- **For latency-critical internal paths** where the extra hop and inspection cost buys nothing.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Single point of failure** | If the gatekeeper is down, everything behind it is down | Front Door is global; APIM deployed with redundancy (zones, and multiple regions where your tier supports it) |
| **Latency** | Every inspection layer adds milliseconds | Measure it; keep heavy checks (schema validation) to write endpoints |
| **False positives** | A supplier's product description, "Select grade timber, drop 1 or 2 per pack", trips an SQL-injection rule | Run new WAF rules in **detection** mode first; add narrow, per-field exclusions, never "disable the rule set" |
| **Inspection limits** | WAFs inspect bodies only up to a size limit; very large uploads can't be inspected | Uploads don't go through the gatekeeper at all: they go to Blob Storage with a valet key, then to **quarantine** |
| **Bypass** | If a backend still has a public endpoint, the gatekeeper is decoration | No public ingress on backends; if any path must stay public, check the Front Door ID header |
| **Privilege creep** | Someone gives APIM a managed identity with database access "to cache lookups" | Review the gatekeeper's role assignments as part of the security checklist |

> **Boundary check:** a gatekeeper decides whether a request is **well-formed and from someone authenticated**. It can't decide whether the request is **allowed by the business**. That's the service's job, every time.

### Monolith vs distributed

| | Validation inside the monolith | A real gatekeeper |
|---|---|---|
| **Where checks run** | Middleware at the start of the same process | A separate host in a separate network zone |
| **Identity of the checker** | The same identity that holds the database connection string | Its own identity, with no data access |
| **If a parser bug is exploited** | The attacker is inside the process that holds every secret | The attacker holds a forwarding box |
| **Consistency across services** | Each app implements its own | One policy for every backend |
| **Cost** | Free | An extra hop, a service to run, policies to test |
| **Verdict** | Still worth doing as **defence in depth** | The boundary the audit is actually asking for |

> **Aha!** Middleware validation is necessary but it is **not** a gatekeeper, because it runs in the same trust zone as the thing it's protecting. The pattern is about *separation*, not about *checking*.

### Azure and C# implementation

**The algorithm in plain English:**

1. Move every Container Apps environment to **internal** ingress inside a VNet. Remove public hostnames.
2. Put API Management in the VNet, reachable from Front Door privately.
3. Put the Front Door **WAF** in Prevention mode with the managed default rule set and bot rules. Start new rules in Detection mode.
4. In APIM, check the **Front Door ID header** (belt and braces), validate tokens, validate content, strip spoofable headers, apply limits and mask errors.
5. In every service, keep validating tokens, cap request sizes and never return stack traces.

> 🔗 **Deep dive:** Front Door, Application Gateway and their cousins are compared in [Services · Ch 7 · Gateways, APIs and discovery — Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins), and APIM's basics in [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk). In this track, the gateway's *routing and offloading* roles are [Chapter 7](#dp-gateway-bff); this chapter is only about its role as a **security boundary**.

**Backends with no public ingress.** *Shape only: check the networking properties for your environment type; an internal environment needs a VNet and private DNS.*

`infra/apps-internal.bicep`

```bicep
resource env 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-nc-prod'
  location: location
  properties: {
    vnetConfiguration: {
      internal: true                         // no public IP for the environment at all
      infrastructureSubnetId: appsSubnetId
    }
    workloadProfiles: [ { name: 'Consumption', workloadProfileType: 'Consumption' } ]
  }
}

resource ordersApi 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-orders'
  location: location
  properties: {
    environmentId: env.id
    configuration: {
      ingress: {
        external: true      // "external" to the environment, but the environment itself is VNet-only
        targetPort: 8080
        transport: 'http'
      }
    }
    template: { /* containers and scale rules as before */ }
  }
}
```

**The edge WAF.** *Shape only: check rule-set versions and exclusion syntax against the current Front Door WAF reference.*

`infra/edge-waf.bicep`

```bicep
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafNexusProd'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: 'Prevention'
      customBlockResponseStatusCode: 403
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.1'
          ruleSetAction: 'Block'
          exclusions: [
            {
              // Supplier product descriptions legitimately contain words like "select" and "drop".
              matchVariable: 'RequestBodyJsonArgNames'
              selectorMatchOperator: 'Equals'
              selector: 'description'
            }
          ]
        }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.0' }
      ]
    }
    customRules: {
      rules: [
        {
          name: 'BlockInternalPaths'
          priority: 5
          ruleType: 'MatchRule'
          action: 'Block'
          matchConditions: [
            { matchVariable: 'RequestUri', operator: 'Contains', matchValue: [ '/internal/', '/admin/' ], transforms: [ 'Lowercase' ] }
          ]
        }
      ]
    }
  }
}
```

> **Watch out!** Exclusions are scalpels, not hammers. Excluding one JSON field from one rule set keeps the rest of the request inspected. Switching the whole policy to Detection mode "until we sort out the false positives" is how gatekeepers quietly stop guarding anything.

**The application-aware gatekeeper in APIM.** *Shape only: check attribute names in the current APIM policy reference.*

`apim/policies/orders-api.xml`

```xml
<policies>
  <inbound>
    <base />
    <!-- 1. Only traffic from OUR Front Door profile. Belt and braces even with private origins. -->
    <check-header name="X-Azure-FDID" failed-check-httpcode="403"
                  failed-check-error-message="Direct access is not allowed" ignore-case="true">
      <value>{{front-door-profile-id}}</value>
    </check-header>

    <!-- 2. Authenticate: signature, audience, expiry. The precise tenant allowlist is checked in the service. -->
    <validate-jwt header-name="Authorization" require-scheme="Bearer"
                  failed-validation-httpcode="401" output-token-variable-name="jwt">
      <openid-config url="https://login.microsoftonline.com/organizations/v2.0/.well-known/openid-configuration" />
      <audiences><audience>{{orders-api-audience}}</audience></audiences>
      <required-claims><claim name="tid" /></required-claims>
    </validate-jwt>

    <!-- 3. Shape: JSON only, at most 256 KB. -->
    <validate-content unspecified-content-type-action="prevent" max-size="262144"
                      size-exceeded-action="prevent" errors-variable-name="bodyErrors">
      <content type="application/json" validate-as="json" action="prevent" />
    </validate-content>

    <!-- 4. Sanitise: never trust a client-supplied internal header. Re-create it from the token. -->
    <set-header name="x-nc-tenant" exists-action="delete" />
    <set-header name="x-nc-entra-tenant" exists-action="override">
      <value>@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("tid", ""))</value>
    </set-header>

    <!-- 5. Limits: see the Throttling pattern below. -->
    <include-fragment fragment-id="tenant-throttling" />
  </inbound>
  <backend><base /></backend>
  <outbound>
    <base />
    <set-header name="Server" exists-action="delete" />
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
  <on-error>
    <base />
    <!-- 6. Mask internals. The correlation ID lets support find the real error in the logs. -->
    <return-response>
      <set-status code="@(context.Response?.StatusCode ?? 500)" reason="Error" />
      <set-header name="Content-Type" exists-action="override"><value>application/problem+json</value></set-header>
      <set-body>@("{\"title\":\"Request failed\",\"traceId\":\"" + context.RequestId + "\"}")</set-body>
    </return-response>
  </on-error>
</policies>
```

> **Try this yourself:** Turn the gatekeeper's rules into a test suite that runs after every policy deploy: a request without a token (expect `401`), with a token for the wrong audience (`401`), with a 5 MB body (`413` or `400`), with a forged `x-nc-tenant` header (the backend must log the token's tenant, not the forged one), and a direct call to a backend hostname (connection refused). A gatekeeper nobody tests is a gatekeeper that quietly allows.

> 🔗 **Deep dive:** A production-grade APIM inbound policy with identity, limits and metering is walked through in [Agentic SDLC · Ch 9 · The enterprise playbook — APIM policy: identity, limits, metering and no passthrough](#agentic-enterprise/h-2-apim-policy-identity-limits-metering-and-no-passthrough).

**Defence in depth in the service.** The gatekeeper doesn't excuse the backend from its own hygiene:

`Orders.Api/Program.cs`

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;                        // no "Server: Kestrel" banner
    kestrel.Limits.MaxRequestBodySize = 256 * 1024;         // match the gatekeeper's limit
    kestrel.Limits.MaxRequestHeadersTotalSize = 32 * 1024;
});

builder.Services.AddProblemDetails();                       // RFC 9457 problem responses
builder.Services.AddNexusAuthentication(builder.Configuration);   // see Federated Identity below

var app = builder.Build();

app.UseExceptionHandler();                                  // ProblemDetails, never a stack trace
app.UseStatusCodePages();
app.UseAuthentication();
app.UseAuthorization();

app.MapOrders().RequireAuthorization("buyer-purchaser");    // every endpoint authorises, every time
app.Run();
```

## Pattern: Federated Identity

### The core mechanics

**In plain English:** **federated identity** means your application **doesn't check passwords**. It trusts one or more **identity providers** (IdPs): services whose job is to authenticate people. A user signs in with an account they already have, such as their employer's corporate account. The identity provider sends your application a signed **token** containing **claims**: facts about the user, like their ID, their organisation and their roles. Your application checks the token's signature and contents, then maps the claims onto its own permissions.

A few terms, defined once:

- **Identity provider (IdP)** or **security token service (STS):** the service that authenticates users and issues tokens. Here: **Microsoft Entra ID** for organisations, and **Microsoft Entra External ID** for external and partner identities.
- **Claim:** one fact in a token. `tid` is the user's Entra tenant (their organisation), `oid` is the user's unique ID, `roles` are app roles.
- **Multi-tenant app:** an app registration that users from **any** Entra tenant can sign in to, once that tenant's admin consents.
- **Home realm discovery:** working out which identity provider a user belongs to, usually from their email domain.
- **Issuer:** who issued the token. Checking it, and checking that you trust that issuer's organisation, is where most multi-tenant bugs live.

**The everyday analogy: passports at border control.** The country you're visiting doesn't issue you an ID card. It trusts **passports** issued by other governments it has agreements with. The border officer checks the passport's seal (signature), its expiry, the issuing country (issuer) and that the country is on the accepted list (tenant allowlist). A **visa** (app role) says what you may do while you're there. If your home country cancels your passport, it stops working everywhere.

The algorithm, step by step:

1. **Register NexusCommerce as a multi-tenant app** in Entra ID, with **app roles** such as `Buyer.Purchaser` and `Buyer.Approver`.
2. **Onboard a buyer organisation.** Their admin consents to the app, which creates an enterprise application in *their* tenant. They assign NexusCommerce's app roles to their own staff or groups. NexusCommerce records the buyer's **tenant ID** against the buyer account: this is the **allowlist**.
3. **Sign in.** The user enters their work email. Entra sends them to their organisation's sign-in page, where *their* password rules, MFA and device policies apply.
4. **Receive a token** with `tid`, `oid` and `roles`.
5. **Validate** the signature, issuer format, audience and expiry, **and that `tid` is an onboarded buyer.**
6. **Map claims** to NexusCommerce concepts: `tid` → buyer account, `roles` → permissions, `oid` → a user record created on first sign-in (just-in-time provisioning).
7. **Authorise** every request from those mapped claims.
8. **Let offboarding happen at the source.** When the buyer disables a leaver, new sign-ins fail.
9. **Offer a path for organisations without an IdP**, like Prerna's small paint company, through Entra External ID.

```mermaid
sequenceDiagram
  participant SM as Store manager
  participant WEB as NexusCommerce web app
  participant ENT as Microsoft Entra ID
  participant RT as Retailer's own Entra tenant
  participant API as NexusCommerce API
  SM->>WEB: Sign in with work email
  WEB->>ENT: Authorize request to the organizations endpoint
  ENT->>RT: Home realm is the retailer's tenant
  RT->>SM: Retailer password, MFA and device check
  SM->>RT: Approve on phone
  RT-->>ENT: User authenticated by the retailer
  ENT-->>WEB: Tokens with tid, oid and roles
  WEB->>API: Call with the access token
  API->>API: Check signature, issuer, audience and expiry
  API->>API: Is this tid an onboarded buyer
  API->>API: Map tid to buyer and roles to permissions
  API-->>WEB: 200 with the retailer's contract prices
```

Not every buyer uses Entra ID, and some have no corporate IdP at all. NexusCommerce supports three paths into the same claims mapping:

```mermaid
flowchart TB
  Q{"How does the buyer<br/>manage staff identities?"}
  Q -->|"Microsoft Entra ID, most large retailers"| MT["Multi-tenant app<br/>their admin consents and assigns roles"]
  Q -->|"another corporate identity provider"| EXT["Entra External ID<br/>federation with their OIDC or SAML provider"]
  Q -->|"no identity provider at all"| LOC["Entra External ID<br/>local accounts with email one-time codes"]
  MT --> MAP["Claims mapping<br/>tenant to buyer account, roles to permissions"]
  EXT --> MAP
  LOC --> MAP
  MAP --> API["NexusCommerce APIs<br/>authorise by buyer and role"]
```

*(Federation protocols and features differ between workforce tenants and External ID tenants, and change over time. Check the current Entra External ID docs for which IdPs and protocols your tenant type supports before promising a buyer anything.)*

> **Aha!** The 37 leavers weren't a password problem. They were an **ownership** problem: NexusCommerce held identities it had no way of knowing were stale. With federation, the retailer's HR process disables the account in the retailer's directory, and NexusCommerce stops accepting new sign-ins without being told.

> 🔗 **Deep dive:** Tokens, audiences, scopes, app roles, on-behalf-of and the trusted-subsystem model between services are covered in [Services · Ch 7 · Gateways, APIs and discovery — Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services). This section covers only what's new: **many organisations' identities, one app**.

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- **B2B customers have their own directories** and expect their staff to use them (almost every enterprise buyer).
- Customers demand that **their** MFA, password and device policies apply to your app.
- **Offboarding must follow the customer's HR process**, not yours.
- You run **several applications** that should share one sign-in.
- An auditor asks, "who can access what, and how do you know they still work there?"

**When NOT to use it**: over-engineering traps:

- **A handful of internal users.** Put them in your own workforce tenant; no federation needed.
- **Machine-to-machine integrations.** Trisha's ERP isn't a person. Use the client-credentials flow with a certificate, or workload identity federation where both sides support it. Don't give an ERP a "service user" with a password.
- **Building your own token service.** Issuing and validating tokens securely is a full-time job. Use an IdP.
- **Treating federation as authorisation.** A valid token proves *who* someone is, not *what* they may do in NexusCommerce.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Accepting any tenant** | A multi-tenant API that validates the signature but not *which* organisation lets **anyone with any Entra tenant** call it | An explicit allowlist of onboarded `tid` values, checked in the service |
| **Revocation delay** | Disabling a user stops new sign-ins, but an access token already issued stays valid until it expires (typically around an hour; check your configuration) | Short token lifetimes for sensitive operations; Continuous Access Evaluation where the resource supports it; step-up checks for high-value actions |
| **IdP availability** | If Entra is unavailable, nobody signs in. It's a **shared global dependency** | Accept it consciously; keep sessions alive across short blips; document it in the [Chapter 11](#dp-geode-stamps) "arrows leaving a stamp" list |
| **Claims mapping is a security boundary** | A buggy mapping from `tid` to buyer account lets one company see another's prices | Mapping in one tested component; tests for every cross-tenant combination |
| **Mergers and multiple tenants** | A retailer acquires a chain that has its own tenant: one buyer account, two `tid` values | The allowlist maps *many* tenant IDs to one buyer |
| **Support burden shifts** | "I can't sign in" now depends on the customer's IT department | A clear runbook for buyers' admins; diagnostics that show which step failed |
| **Role sprawl** | Buyers invent their own group structures | A small, stable set of app roles; let buyers map their groups to them |

> **Boundary check:** federated identity answers **"who is this, and which organisation vouches for them?"** It stops there. "May this person approve an order above 50,000 for this buyer?" is still NexusCommerce's decision.

### Monolith vs distributed

| | A monolith with federated sign-in | Distributed services with federated tokens |
|---|---|---|
| **Sign-in** | OpenID Connect to Entra, then a **session cookie** | The client gets an **access token** for the API |
| **Where tokens are validated** | Once, at sign-in | At the gatekeeper **and** in every service |
| **Claims mapping** | In one place, in-process | In a shared library or at the edge; every service must agree |
| **Calls between components** | Method calls; no tokens needed | Trusted subsystem (service identity plus the buyer ID as data) or on-behalf-of |
| **NexusCommerce today** | The supplier back-office tool | The buyer APIs |

### Azure and C# implementation

**The algorithm in plain English:**

1. Configure the API with **Microsoft.Identity.Web**, accepting tokens from organisational tenants.
2. Add an **allowlist check** after token validation: reject any `tid` that isn't an onboarded buyer.
3. Add a **claims transformation** that turns `tid` into `nc_buyer` and `nc_tenant` claims, so the rest of the code (including the stamp guard in [Chapter 11](#dp-geode-stamps)) never touches raw Entra claims.
4. Define **app roles** in the app registration, and authorisation **policies** that require them.
5. Create the user record on first sign-in (just-in-time provisioning), keyed by `tid` + `oid`.

`Orders.Api/appsettings.json`

```json
{
  "AzureAd": {
    "Instance": "https://login.microsoftonline.com/",
    "TenantId": "organizations",
    "ClientId": "<orders-api-client-id>",
    "Audience": "api://nexuscommerce-orders"
  }
}
```

`Shared.Identity/NexusAuthentication.cs`

```csharp
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Identity.Web;

namespace NexusCommerce.Shared.Identity;

public static class NexusAuthentication
{
    public static IServiceCollection AddNexusAuthentication(this IServiceCollection services, IConfiguration config)
    {
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                .AddMicrosoftIdentityWebApi(config.GetSection("AzureAd"));

        // Multi-tenant: the library checks the issuer is a well-formed Entra issuer.
        // It does NOT know which organisations are our customers. We add that check.
        services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, options =>
        {
            var previous = options.Events.OnTokenValidated;
            options.Events.OnTokenValidated = async ctx =>
            {
                await previous(ctx);
                string? tid = ctx.Principal?.FindFirstValue("tid");
                var directory = ctx.HttpContext.RequestServices.GetRequiredService<IBuyerDirectory>();
                if (tid is null || await directory.FindByEntraTenantAsync(tid, ctx.HttpContext.RequestAborted) is null)
                    ctx.Fail("This organisation is not an onboarded NexusCommerce buyer.");
            };
        });

        services.AddTransient<IClaimsTransformation, BuyerClaimsTransformation>();

        services.AddAuthorization(options =>
        {
            options.AddPolicy("buyer-purchaser", p => p.RequireRole("Buyer.Purchaser", "Buyer.Approver"));
            options.AddPolicy("buyer-approver", p => p.RequireRole("Buyer.Approver"));
            options.AddPolicy("integration-orders", p => p.RequireRole("Integration.Orders.Submit"));
        });

        return services;
    }
}
```

`Shared.Identity/BuyerClaimsTransformation.cs`

```csharp
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;

namespace NexusCommerce.Shared.Identity;

// Turns "an Entra tenant" into "a NexusCommerce buyer", once, in one tested place.
public sealed class BuyerClaimsTransformation(IBuyerDirectory directory) : IClaimsTransformation
{
    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.HasClaim(c => c.Type == "nc_buyer")) return principal;   // may run more than once

        string? tid = principal.FindFirstValue("tid");
        if (tid is null) return principal;

        BuyerAccount? buyer = await directory.FindByEntraTenantAsync(tid, CancellationToken.None);
        if (buyer is null) return principal;

        var identity = new ClaimsIdentity();
        identity.AddClaim(new Claim("nc_buyer", buyer.BuyerId));
        identity.AddClaim(new Claim("nc_tenant", buyer.TenantId));   // what the stamp guard reads
        principal.AddIdentity(identity);
        return principal;
    }
}
```

*(Shape only: check Microsoft.Identity.Web's docs for your version on multi-tenant issuer validation and event chaining. Cache `FindByEntraTenantAsync`: it runs on every request.)*

**App roles in the app registration.** Each buyer's admin assigns these to their own staff in their own tenant:

`identity/orders-api-app-roles.json`

```json
{
  "appRoles": [
    {
      "allowedMemberTypes": [ "User" ],
      "description": "Create and submit purchase orders within the buyer's limits.",
      "displayName": "Buyer purchaser",
      "id": "00000000-0000-0000-0000-000000000101",
      "isEnabled": true,
      "value": "Buyer.Purchaser"
    },
    {
      "allowedMemberTypes": [ "User" ],
      "description": "Approve purchase orders above the purchaser threshold.",
      "displayName": "Buyer approver",
      "id": "00000000-0000-0000-0000-000000000102",
      "isEnabled": true,
      "value": "Buyer.Approver"
    },
    {
      "allowedMemberTypes": [ "Application" ],
      "description": "Submit orders from the buyer's ERP integration.",
      "displayName": "Integration: submit orders",
      "id": "00000000-0000-0000-0000-000000000201",
      "isEnabled": true,
      "value": "Integration.Orders.Submit"
    }
  ]
}
```

> **Watch out!** The single most common multi-tenant mistake is accepting a token because the signature is valid and the issuer *looks like* Entra. Security researchers have publicly reported real multi-tenant apps that let users from *any* organisation in. Write the test: a token from a tenant that isn't onboarded must get `401`.

> **Mini-challenge:** The retailer's IT team disables a store manager at 09:00 after she resigns. At 09:20 she's still placing an order in NexusCommerce. Is federation broken? What would you change?

<details><summary>Answer</summary>

Federation isn't broken. Disabling the account stopped any **new** sign-in at 09:00, but she already held an access token issued before 09:00, and it stays valid until it expires. To shrink that window: use short access-token lifetimes and refresh them often (the refresh fails once the account is disabled); enable Continuous Access Evaluation where your resources support it; and require a fresh sign-in (step-up) for high-value actions like approving large orders. Then tell the retailer the exact window in writing, so it's a documented property, not a surprise.

</details>

> 🔗 **Deep dive:** Every service validating tokens with Microsoft.Identity.Web, and calling other services with a managed identity, is shown in [Services · Ch 7 — Tokens in every service](#services-gateways/h-tokens-in-every-service). Managed identities themselves are covered in [Services · Ch 10 — Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

## Pattern: Health Endpoint Monitoring

### The core mechanics

**In plain English:** **health endpoint monitoring** means each service exposes HTTP endpoints that answer one question quickly: *"should you send me traffic, and if not, why?"* Platforms (Container Apps), load balancers, global routers (Front Door) and external monitors call these endpoints on a schedule and act on the answers: restart an instance, take it out of rotation, or move traffic to another region.

The liveness-versus-readiness basics are already taught elsewhere on this site. This section goes one level deeper, into the question that actually caused NexusCommerce's 40-minute incident and that most teams get wrong: **what should each endpoint check, and who should act on it?**

> 🔗 **Deep dive:** Liveness, readiness and startup probes, with the classic "database check in liveness" outage, are covered in [Services · Ch 4 · Observability — Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness). Draining and slow start are in [System Design · Ch 2 · Load balancers — Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start), and a readiness check that avoids ejecting every instance at once is in [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

**The everyday analogy: a hospital's three levels of check.** A nurse takes your **pulse** every few minutes: are you alive? That's liveness. Before you're discharged, someone checks you can **walk unaided**: are you ready to go back to work? That's readiness. A **full blood panel** tells a doctor everything, but nobody runs one every ten seconds, and it isn't shown to the visitors in the waiting room. That's a deep diagnostic check.

**The rule that resolves the shared-dependency dilemma.** If the readiness check of every Orders replica includes "can I reach the database?", then a 20-second database blip makes **every** replica unready at once. The load balancer has nowhere to send traffic, so a blip becomes an outage. If readiness *doesn't* check the database, a replica with a broken connection pool keeps getting traffic, which is exactly NexusCommerce's 02:10 incident.

The way out is one sentence:

> **A health check should fail only if the caller has somewhere better to send the traffic.**

- The **Container Apps platform** chooses between *replicas of the same service in the same region*. Every replica shares the database, so a database failure gives it no better choice. Readiness therefore checks what's **local to the replica**: its connection pool, its thread pool, its configuration, its warm-up.
- **Front Door** chooses between *regions* (and later, stamps). Another region has its own database. So the regional health endpoint **does** check the database, with a real canary read and write.
- **Humans and dashboards** want everything, including dependencies nothing can route around (LedgerPro, PayRail, TaxCalc). That's the **deep** endpoint, behind authentication.

The algorithm, step by step:

1. **Liveness** (`/health/live`): the process can answer at all. No dependencies, ever.
2. **Startup** (`/health/startup`): configuration loaded, caches warmed, migrations checked. Probes wait until it passes.
3. **Readiness** (`/health/ready`): this replica can serve right now. Local checks only: connection pool not exhausted, thread pool not starved, configuration present.
4. **Regional health** (`/health/region`): this *region* can serve a real transaction. A canary read and write against the real database and queue, **cached for about 10 seconds**, answered quickly to Front Door.
5. **Deep diagnostic** (`/health/deep`): every dependency with its latency, including optional ones, reported as `Healthy`, `Degraded` or `Unhealthy`. Authenticated, internal only.
6. **External synthetic monitoring:** a test from outside Azure regions that walks a real user path, so you see what users see.
7. **Alert on trends**, not single failures, and on the *difference* between what probes say and what users experience.

Who calls what:

```mermaid
flowchart TB
  subgraph OUT["Outside the region"]
    AFD["Azure Front Door<br/>probes from many edge locations"]
    AI["Application Insights<br/>standard availability tests"]
  end
  subgraph REG["One region"]
    ACA["Container Apps platform<br/>per-replica probes"]
    LIVE["Liveness endpoint<br/>process only"]
    READY["Readiness endpoint<br/>pools, threads, config"]
    REGION["Regional endpoint<br/>canary transaction, cached 10 s"]
    DEEP["Deep endpoint<br/>every dependency, authenticated"]
  end
  ACA -->|"restart if failing"| LIVE
  ACA -->|"remove replica if failing"| READY
  AFD -->|"move traffic to another region"| REGION
  AI -->|"page a human"| DEEP
```

Here's the database blip that used to be an outage, replayed with the new design:

```mermaid
sequenceDiagram
  participant FD as Front Door
  participant RE as Regional endpoint
  participant CA as Container Apps
  participant R1 as Orders replica 1
  participant DB as Azure SQL
  Note over DB: The database fails over for about 20 seconds
  CA->>R1: Readiness probe
  R1-->>CA: 200, pools and threads are fine
  FD->>RE: Regional probe
  RE->>DB: Canary read and write
  DB-->>RE: Timeout
  RE-->>FD: 503 after 3 failed canaries in a row
  Note over CA,R1: Replicas stay in rotation, nothing restarts
  Note over FD: With a second region, traffic moves there
  DB-->>RE: 25 seconds later the canary succeeds again
  RE-->>FD: 200, region back in rotation
```

> **Aha!** Ejecting all replicas helps nobody. Ejecting a **region** helps, *if* you have another one. That's why the same database check is wrong in readiness and right in the regional endpoint.

Health isn't a yes/no, so NexusCommerce tracks a regional state with **hysteresis** (it takes several results in a row to change state), which stops flapping:

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy --> Degraded: optional dependency failing, LedgerPro down
  Degraded --> Healthy: optional dependency recovered
  Healthy --> Unhealthy: 3 failed canaries in a row
  Degraded --> Unhealthy: 3 failed canaries in a row
  Unhealthy --> Recovering: first successful canary
  Recovering --> Unhealthy: canary fails again
  Recovering --> Healthy: 5 successful canaries in a row
```

`Degraded` answers **200** to Front Door: invoicing queues its LedgerPro calls and catches up later ([Chapter 6](#dp-strangler-acl) covers the anti-corruption layer that makes that possible). Only `Unhealthy` answers **503**.

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- Anything behind a **load balancer, orchestrator or global router** that decides where traffic goes.
- **Multi-region or multi-stamp** routing, where a whole region or stamp should step aside.
- **SLA reporting** that must show availability from the user's side, not just "the process was running".
- Services with **slow start-up** (warming caches, loading pricing rules) that shouldn't receive traffic too early.

**When NOT to use it**: over-engineering traps:

- **Deep checks in liveness.** Restarting a healthy process because a dependency is slow turns a blip into an outage.
- **Checking dependencies nobody can route around** in an endpoint a router acts on. LedgerPro being down should not eject the region.
- **Calling paid third-party APIs on every probe.** PayRail charges per call and rate-limits you; a probe every 30 seconds from dozens of edge locations adds up.
- **Using health checks instead of telemetry.** Real user error rates and latencies (SLOs) are the truth. Probes are a routing signal.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Probe storms** | Front Door probes from many edge locations; a canary write per probe hammers the database | Cache the regional result for \~10 seconds; use `HEAD` where the router allows it; keep the endpoint cheap |
| **Information leaks** | A public deep endpoint tells attackers your dependency map and versions | Public endpoints return only a status code; deep detail behind authentication on an internal path |
| **Cascading health** | Service A's readiness checks B, B's checks C, C's checks A: one failure marks everything unhealthy | Readiness never calls another service's health endpoint |
| **When everything is unhealthy** | Routers differ: some fail open (send traffic anyway), some return errors | Know your router's behaviour; check the current docs for Front Door and Application Gateway |
| **Flapping** | A borderline dependency toggles the region in and out of rotation | Hysteresis, as in the state diagram above |
| **Health that lies** | `/` returning 200 from a static shell, as in the 02:10 incident | Health endpoints exercise the real code path: real pools, real canary transactions |

> **Boundary check:** a health endpoint tells a router **where not to send traffic**. It can't fix anything, and it can't replace measuring what real users experienced.

### Monolith vs distributed

| | A monolith | Distributed services across regions |
|---|---|---|
| **Endpoints** | One `/health` checking the process and the database | Live, ready and startup per service; regional and deep endpoints per region |
| **Who acts on it** | One load balancer | The platform per replica, Front Door per region, humans on deep |
| **Dependency checks** | Fine: one database, one app | Must follow "fail only if the caller has somewhere better" |
| **Main risk** | Restart loops if the database is in liveness | Cascading health, probe storms, regions flapping |

### Azure and C# implementation

**The algorithm in plain English:**

1. Register health checks with **tags**: `live`, `ready`, `region`, `deep`.
2. Map one endpoint per tag, each with its own predicate.
3. Wrap the expensive canary check in a **cache** so probe volume doesn't become database load.
4. Put the deep endpoint behind an **authorisation policy** and keep it off the public route in APIM.
5. Configure **Container Apps probes** for live, ready and startup, and point **Front Door's** probe at the regional endpoint.
6. Add an **Application Insights standard test** for an external view.

`Orders.Api/Health/HealthSetup.cs`

```csharp
using System.Net.Mime;
using System.Text.Json;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace NexusCommerce.Orders.Api.Health;

public static class HealthSetup
{
    public static IServiceCollection AddNexusHealth(this IServiceCollection services)
    {
        services.AddSingleton<CanaryTransactionCheck>();

        services.AddHealthChecks()
            .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
            .AddCheck<ConfigurationLoadedCheck>("config", tags: ["startup", "ready"])
            .AddCheck<ConnectionPoolCheck>("sql-pool", tags: ["ready"])              // local: is MY pool exhausted?
            .AddCheck<ThreadPoolCheck>("threads", tags: ["ready"])
            .AddCheck<CachedHealthCheck<CanaryTransactionCheck>>("canary", tags: ["region", "deep"])
            .AddCheck<LedgerProCheck>("ledgerpro", HealthStatus.Degraded, tags: ["deep"])   // optional dependency
            .AddCheck<PayRailCheck>("payrail", HealthStatus.Degraded, tags: ["deep"]);

        return services;
    }

    public static void MapNexusHealth(this WebApplication app)
    {
        app.MapHealthChecks("/health/live", Only("live")).DisableHttpMetrics();
        app.MapHealthChecks("/health/startup", Only("startup")).DisableHttpMetrics();
        app.MapHealthChecks("/health/ready", Only("ready")).DisableHttpMetrics();

        // Front Door's probe. Degraded still answers 200: an optional dependency must not eject the region.
        app.MapHealthChecks("/health/region", new HealthCheckOptions
        {
            Predicate = r => r.Tags.Contains("region"),
            ResultStatusCodes =
            {
                [HealthStatus.Healthy] = StatusCodes.Status200OK,
                [HealthStatus.Degraded] = StatusCodes.Status200OK,
                [HealthStatus.Unhealthy] = StatusCodes.Status503ServiceUnavailable
            }
        }).DisableHttpMetrics();

        // Humans only: full detail, authenticated, never routed publicly by APIM.
        app.MapHealthChecks("/health/deep", new HealthCheckOptions
        {
            Predicate = r => r.Tags.Contains("deep"),
            ResponseWriter = WriteDetailAsync
        }).RequireAuthorization("ops-reader");
    }

    private static HealthCheckOptions Only(string tag) => new() { Predicate = r => r.Tags.Contains(tag) };

    private static Task WriteDetailAsync(HttpContext ctx, HealthReport report)
    {
        ctx.Response.ContentType = MediaTypeNames.Application.Json;
        var body = new
        {
            status = report.Status.ToString(),
            checks = report.Entries.Select(e => new
            {
                name = e.Key,
                status = e.Value.Status.ToString(),
                ms = (int)e.Value.Duration.TotalMilliseconds,
                note = e.Value.Description
            })
        };
        return ctx.Response.WriteAsync(JsonSerializer.Serialize(body));
    }
}
```

*(Shape only: `DisableHttpMetrics()` keeps probe traffic out of your request metrics in recent ASP.NET Core versions; check it exists in yours.)*

**Caching the expensive check, with hysteresis.** This wrapper runs the real canary at most once every 10 seconds, however many edge locations are probing, and only reports `Unhealthy` after three failures in a row:

`Orders.Api/Health/CachedHealthCheck.cs`

```csharp
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace NexusCommerce.Orders.Api.Health;

public sealed class CachedHealthCheck<TInner>(TInner inner, TimeProvider clock) : IHealthCheck
    where TInner : IHealthCheck
{
    private static readonly TimeSpan Ttl = TimeSpan.FromSeconds(10);
    private const int FailuresBeforeUnhealthy = 3;

    private readonly SemaphoreSlim _gate = new(1, 1);
    private HealthCheckResult _last = HealthCheckResult.Healthy("not yet checked");
    private DateTimeOffset _checkedAt = DateTimeOffset.MinValue;
    private int _consecutiveFailures;

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        if (clock.GetUtcNow() - _checkedAt < Ttl) return _last;     // most probes stop here

        await _gate.WaitAsync(ct);
        try
        {
            if (clock.GetUtcNow() - _checkedAt < Ttl) return _last;  // another probe refreshed it

            HealthCheckResult fresh = await inner.CheckHealthAsync(context, ct);
            _consecutiveFailures = fresh.Status == HealthStatus.Unhealthy ? _consecutiveFailures + 1 : 0;

            _last = _consecutiveFailures switch
            {
                0 => fresh,
                < FailuresBeforeUnhealthy => HealthCheckResult.Degraded($"canary failed {_consecutiveFailures} time(s)"),
                _ => fresh
            };
            _checkedAt = clock.GetUtcNow();
            return _last;
        }
        finally
        {
            _gate.Release();
        }
    }
}
```

> **Watch out!** Give each health check its own **timeout** shorter than the probe's timeout. A canary that hangs for 30 seconds makes the probe itself time out, and the router treats a timeout as a failure: you've turned a slow database into an ejected region.

**Container Apps probes.** *Shape only.*

`infra/orders-probes.bicep`

```bicep
template: {
  containers: [
    {
      name: 'orders'
      image: image
      probes: [
        {
          type: 'Startup'
          httpGet: { path: '/health/startup', port: 8080 }
          periodSeconds: 5
          failureThreshold: 24          // up to 2 minutes to warm pricing caches
        }
        {
          type: 'Liveness'
          httpGet: { path: '/health/live', port: 8080 }
          periodSeconds: 10
          failureThreshold: 3
        }
        {
          type: 'Readiness'
          httpGet: { path: '/health/ready', port: 8080 }
          periodSeconds: 5
          failureThreshold: 2
        }
      ]
    }
  ]
}
```

**Front Door's probe** points at `/health/region`, through APIM's private route for health only, with `probeRequestType: 'HEAD'` if your endpoint answers `HEAD` (Front Door's docs recommend it to reduce load). The origin group settings themselves are the same as in [System Design · Ch 11 — Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes).

> **Production war story:** The first version of NexusCommerce's regional endpoint called LedgerPro "to be thorough". Front Door probed it from many edge locations, LedgerPro's licence allowed a small number of concurrent sessions, and within an hour LedgerPro was refusing invoice submissions because the health probes had used up its sessions. Kailash found it from LedgerPro's own log. The fix was the rule above: LedgerPro moved to the deep endpoint, reported as `Degraded`, and the regional endpoint lost every dependency that Front Door can't route around.

## Pattern: External Configuration Store

### The core mechanics

**In plain English:** an **external configuration store** moves settings out of each application's deployment package into one **central, governed store**. Applications read their configuration from it at start-up and **refresh** it while running. **Secrets** stay in a vault; the configuration store only holds **references** to them. Every change is versioned and audited, and settings can be **labelled** per environment, per region or per stamp.

On Azure this is **Azure App Configuration** for settings and feature flags, with **Key Vault references** for secrets, both accessed with **managed identity**.

**The everyday analogy: the specials board and the safe.** A restaurant could print the day's prices on every menu, but then every price change means reprinting every menu (redeploying every replica). Instead, there's one **specials board**: change it once, and every waiter reads the same thing. The board never shows the combination to the safe. It says "till float: see the safe, drawer 3", and only the manager (the managed identity) can open the safe (Key Vault).

The algorithm, step by step:

1. **Inventory and classify** every setting: build-time constant, per environment, per region or stamp, runtime-tunable, feature flag or **secret**.
2. **Name keys hierarchically** (`NexusCommerce:Pricing:MaxVolumeTiers`) and use **labels** for environment and stamp.
3. **Move secrets into Key Vault**; store a Key Vault reference in App Configuration.
4. **Authenticate with managed identity**. No connection strings, no access keys.
5. **Load at start-up and validate**: required settings present and sensible, or the app refuses to start.
6. **Refresh at runtime** through a **sentinel key** (or, in newer provider versions, by watching all selected keys), and read settings through `IOptionsMonitor` so code sees new values.
7. **Change through a pipeline:** configuration as code, reviewed in a pull request, imported by the pipeline, frozen into a **snapshot** for each release, rolled out stamp by stamp.
8. **Plan for the store being unavailable:** replicas in other regions, a start-up timeout, and a last-known-good fallback.

```mermaid
flowchart LR
  subgraph PIPE["Change process"]
    PR["Pull request<br/>config as code"] --> CI["Pipeline<br/>import, snapshot, label"]
  end
  subgraph STORE["Governed stores"]
    AC["App Configuration<br/>settings, flags, labels per stamp"]
    KV["Key Vault<br/>LedgerPro and PayRail secrets"]
  end
  CI --> AC
  AC -.->|"Key Vault reference"| KV
  ORD["Container Apps<br/>orders replicas"] -->|"managed identity, refresh every 30 s"| AC
  ORD -->|"managed identity, resolve references"| KV
  INV["Container Apps<br/>invoicing replicas"] --> AC
```

A runtime change, such as Charu lowering a tenant's throttling limit during an incident, flows like this:

```mermaid
sequenceDiagram
  participant OP as Charu
  participant AC as App Configuration
  participant R1 as Orders replica 1
  participant R2 as Orders replica 2
  OP->>AC: Set Throttling MaxConcurrent for tenant t-1088 to 40
  OP->>AC: Bump the sentinel key
  R1->>AC: Refresh interval elapsed, is the sentinel newer
  AC-->>R1: Yes, reload the selected keys
  R1->>R1: IOptionsMonitor raises a change, new limit applied
  R2->>AC: Refresh a few seconds later
  AC-->>R2: Yes, reload
  Note over R1,R2: For up to one refresh interval the replicas disagree
```

> **Aha!** Ritesh's 2 a.m. environment variable would have been a **sentinel bump** in App Configuration: visible to everyone, applied to every replica, recorded in the store's history with his name, and easy to revert in the morning. The incident fix was right; the *place* it lived was wrong.

> 🔗 **Deep dive:** Key Vault itself (RBAC, soft delete, purge protection, rotation with two active credentials) is covered in [Services · Ch 10 — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). Feature flags with App Configuration and Microsoft.FeatureManagement, including targeting and flag debt, are in [Services · Ch 9 — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code).

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- **Many instances or services share settings**, and they must agree.
- Settings must **change without a redeploy**: limits, timeouts, kill switches, endpoints.
- Settings differ **per environment, region, stamp or tenant tier**.
- Auditors want to know **who changed what, when**, and to see that secrets aren't in code or pipelines.
- You need **feature flags** for gradual rollout.

**When NOT to use it**: over-engineering traps:

- **Build-time constants** that never change between environments. Keep them in code.
- **A single small app** where environment variables set by infrastructure as code are perfectly governed already.
- **Data pretending to be configuration**: tenant catalogues, price lists or per-request lookups. A configuration store is not a database; it has request limits and isn't designed for that load.
- **Secret values.** Store references, not secrets.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **A new shared dependency** | If the store is unreachable at start-up, new replicas can't start; during scale-out at peak, that hurts | Replicas in other regions (check current App Configuration geo-replication support); a start-up timeout; a baked-in last-known-good for critical keys |
| **Mixed fleet during refresh** | For up to one refresh interval, replicas run different values | Make settings safe to apply gradually; never change two interdependent keys without a sentinel |
| **Config changes are deployments** | A bad value pushed everywhere at once is an outage, with none of the tests a code change gets | Validation in the pipeline and on start; snapshots; roll out to a canary label first, and stamp by stamp from year 4 |
| **Request limits** | Hundreds of replicas refreshing every second can hit the store's limits (check current quotas for your tier) | Refresh intervals of 30 seconds or more; sentinel-based refresh; one provider instance per process |
| **Code must be written for change** | `IOptions<T>` reads once; a refreshed value never reaches it | `IOptionsMonitor<T>` or `IOptionsSnapshot<T>` for anything dynamic |
| **Secret rotation still needs a reload** | A Key Vault reference resolves at load time | Set a secret refresh interval; rotate with two valid credentials |

> **Boundary check:** an external configuration store holds **how the software should behave**. It doesn't hold **business data**, and it doesn't hold **secrets**: only pointers to them.

### Monolith vs distributed

| | A monolith | Many services, replicas and stamps |
|---|---|---|
| **Where settings live** | `appsettings.json` plus environment variables | One store, read by everything |
| **Changing a value** | Edit, redeploy, restart | Edit in a pull request, import, refresh in seconds |
| **Consistency** | One process, one value | Replicas may disagree for one refresh interval |
| **Secrets** | Often in the same file (that's finding F4) | In Key Vault, referenced from the store |
| **Audit** | Git history of a file, if you're lucky | The store's revision history plus the pipeline's |

### Azure and C# implementation

**The algorithm in plain English:**

1. Create an App Configuration store with **local authentication disabled**, and grant each service's managed identity the **App Configuration Data Reader** role.
2. Load keys **with no label** (shared defaults), then keys labelled with the **environment**, then with the **stamp**. Later selections override earlier ones.
3. Resolve **Key Vault references** with the same managed identity.
4. Register a **sentinel** for refresh, and load **feature flags**.
5. Bind settings to **options classes**, validate them on start, and read them through `IOptionsMonitor`.
6. In the pipeline, **import** configuration from the repo and create a **snapshot** per release.

`Orders.Api/Program.cs` (configuration part)

```csharp
using Azure.Identity;
using Microsoft.Extensions.Configuration.AzureAppConfiguration;
using Microsoft.FeatureManagement;

var builder = WebApplication.CreateBuilder(args);
var credential = new DefaultAzureCredential();                 // the app's managed identity in Azure

string environment = builder.Environment.EnvironmentName;      // "Production"
string stamp = builder.Configuration["STAMP_CODE"] ?? "none";  // "none" in year 3; stamps arrive in year 4 (Chapter 11)

builder.Configuration.AddAzureAppConfiguration(options =>
{
    options.Connect(new Uri(builder.Configuration["APPCONFIG_ENDPOINT"]!), credential)
           // Shared defaults, then environment overrides, then stamp overrides: last one wins.
           .Select("NexusCommerce:*", LabelFilter.Null)
           .Select("NexusCommerce:*", environment)
           .Select("NexusCommerce:*", $"{environment}-{stamp}")
           .ConfigureKeyVault(kv =>
           {
               kv.SetCredential(credential);
               kv.SetSecretRefreshInterval(TimeSpan.FromHours(1));   // pick up rotated secrets
           })
           .ConfigureRefresh(refresh =>
           {
               refresh.Register("NexusCommerce:Sentinel", refreshAll: true)
                      .SetRefreshInterval(TimeSpan.FromSeconds(30));
           })
           .UseFeatureFlags(flags => flags.SetRefreshInterval(TimeSpan.FromSeconds(30)));
});

builder.Services.AddAzureAppConfiguration();
builder.Services.AddFeatureManagement();

builder.Services.AddOptions<PricingOptions>()
    .Bind(builder.Configuration.GetSection("NexusCommerce:Pricing"))
    .ValidateDataAnnotations()
    .Validate(o => o.MaxVolumeTiers is >= 1 and <= 20, "MaxVolumeTiers must be between 1 and 20")
    .ValidateOnStart();                                        // a bad value stops THIS replica, not the fleet

builder.Services.AddOptions<LedgerProOptions>()
    .Bind(builder.Configuration.GetSection("NexusCommerce:LedgerPro"))
    .ValidateDataAnnotations()
    .ValidateOnStart();

var app = builder.Build();
app.UseAzureAppConfiguration();                                // triggers refresh checks on requests
```

*(Shape only: method names such as `SetRefreshInterval` and `SetSecretRefreshInterval` vary between provider versions, and newer versions can watch all selected keys without a sentinel and can load a named snapshot with `SelectSnapshot`. Check the docs for the version you install.)*

`Orders.Api/Pricing/PricingOptions.cs`

```csharp
using System.ComponentModel.DataAnnotations;

namespace NexusCommerce.Orders.Api.Pricing;

public sealed class PricingOptions
{
    [Range(1, 20)] public int MaxVolumeTiers { get; set; } = 6;
    [Range(typeof(TimeSpan), "00:00:01", "00:00:30")] public TimeSpan TaxCalcTimeout { get; set; } = TimeSpan.FromSeconds(3);
    [Required, Url] public string TaxCalcBaseUrl { get; set; } = "";
}

public sealed class LedgerProOptions
{
    [Required, Url] public string Endpoint { get; set; } = "";
    [Required] public string Username { get; set; } = "";
    [Required] public string Password { get; set; } = "";   // arrives via a Key Vault reference, never stored in the store
}

// Reads the CURRENT value on every call, so a refresh takes effect without a restart.
public sealed class TaxCalcClientFactory(IOptionsMonitor<PricingOptions> pricing, IHttpClientFactory http)
{
    public HttpClient Create()
    {
        PricingOptions current = pricing.CurrentValue;
        HttpClient client = http.CreateClient("taxcalc");
        client.BaseAddress = new Uri(current.TaxCalcBaseUrl);
        client.Timeout = current.TaxCalcTimeout;
        return client;
    }
}
```

**The store, locked down.** *Shape only: check the replica resource and its availability in your regions.*

`infra/appconfig.bicep`

```bicep
resource store 'Microsoft.AppConfiguration/configurationStores@2024-05-01' = {
  name: 'appcs-nexus-prod'
  location: 'uksouth'
  sku: { name: 'standard' }
  properties: {
    disableLocalAuth: true                 // no access keys: managed identity and RBAC only
    publicNetworkAccess: 'Disabled'        // reached through a private endpoint
    enablePurgeProtection: true
  }
}

resource replica 'Microsoft.AppConfiguration/configurationStores/replicas@2024-05-01' = {
  parent: store
  name: 'ukwest'
  location: 'ukwest'                       // so a regional outage doesn't stop new replicas starting
}
```

**Configuration as code in the pipeline.** Settings live in the repo next to the code that reads them; the pipeline imports them and records a snapshot per release:

`pipelines/config-release.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail
# Shape only: check `az appconfig` options against the current CLI docs.

STORE="appcs-nexus-prod"
LABEL="Production"

# 1. Import reviewed settings (no secrets in this file, ever).
az appconfig kv import --name "$STORE" --auth-mode login \
  --source file --path config/production.json --format json --separator ":" \
  --label "$LABEL" --yes

# 2. Point secrets at Key Vault instead of copying them.
az appconfig kv set-keyvault --name "$STORE" --auth-mode login \
  --key "NexusCommerce:LedgerPro:Password" --label "$LABEL" \
  --secret-identifier "https://kv-nexus-prod.vault.azure.net/secrets/ledgerpro-password" --yes

# 3. Freeze what this release saw, for rollback and for the auditors.
az appconfig snapshot create --name "$STORE" --auth-mode login \
  --snapshot-name "release-${BUILD_NUMBER}" \
  --filters "{\"key\":\"NexusCommerce:*\",\"label\":\"$LABEL\"}"

# 4. Tell running replicas to reload.
az appconfig kv set --name "$STORE" --auth-mode login \
  --key "NexusCommerce:Sentinel" --value "${BUILD_NUMBER}" --label "$LABEL" --yes
```

> **Watch out!** Rotating the leaked LedgerPro password fixed today's exposure, but **the old value is still in the repo history forever**. Treat any secret that ever touched source control as compromised: rotate it, move it to Key Vault, and turn on secret scanning so the next one is caught before it's pushed. Rewriting history is optional; rotating is not.

> **Mini-challenge:** A pull request changes `NexusCommerce:Pricing:MaxVolumeTiers` from 6 to 60 by mistake. `ValidateOnStart` would reject 60. Does the running fleet crash when the sentinel is bumped?

<details><summary>Answer</summary>

Not necessarily, and that's the trap. `ValidateOnStart` runs when the app **starts**. When an already-running replica refreshes, the options system rebuilds `PricingOptions` from the new value and validates it then, so the invalid value surfaces as an `OptionsValidationException` at runtime: in change callbacks or wherever code reads `CurrentValue` (exactly where depends on your versions, so test it). Meanwhile any **new** replica refuses to start. Either way, a bad value has reached production. That's why NexusCommerce also validates configuration **in the pipeline** before importing it, rolls configuration out to a **canary** label first (and, from year 4, stamp by stamp), and keeps the previous **snapshot** ready to restore. Validation in the app is the last line of defence, not the first.

</details>

> 🔗 **Deep dive:** Rate-limiter rules stored in App Configuration with a sentinel key are worked through in [System Design · Case 1 · URL shortener and rate limiter — Rate limiter rules (Azure App Configuration)](#sd-case-url-shortener/h-rate-limiter-rules-azure-app-configuration). The Throttling pattern below reads its tenant limits the same way.

## Pattern: Throttling

### The core mechanics

**In plain English:** **throttling** means the service controls **how much of its resources each consumer may use**, and decides **what happens when a consumer goes over**: reject the request, delay it, serve a cheaper version, or push it to the back of the queue. A *consumer* might be a tenant, a client application, a user or an integration. The limits usually come from a plan or a contract.

Four words get mixed up constantly. They're related, but they are not the same thing:

| Term | Whose protection | Scope | Typical action | NexusCommerce example |
|---|---|---|---|---|
| **Rate limiting** (the mechanism) | Yours | Requests per key per time window | `429` with `Retry-After` | 400 requests per second per tenant at APIM |
| **Throttling** (the pattern) | Yours | A consumer's **share of resources**: rate, concurrency, cost | Reject, defer, degrade or deprioritise | Trisha's ERP gets 60 concurrent price calculations, no more |
| **Load shedding** | Yours | The **whole system** is overloaded, even if every consumer is within quota | Drop the lowest-priority work for everyone | Supplier analytics exports pause during a peak |
| **Rate Limiting pattern** (client side) | **Theirs** | You pace **your own** calls to stay under someone else's throttle | Queue and smooth your outgoing calls | NexusCommerce never sends LedgerPro more than 20 calls per second |

> 🔗 **Deep dive:** The rate-limiting algorithms (token bucket, leaky bucket, fixed and sliding windows), distributed limits in Redis and the right response headers are covered in depth in [System Design · Ch 8 · Rate limiting and fault tolerance — Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting), and load shedding in [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control). This section doesn't re-teach them. It covers what's left: **tenant quotas**, **cost-based limits** and **which action to take**.

**The everyday analogy: a water company.** Every house has a meter and a contracted supply. If one house runs every tap at once, *its* pressure drops, not the whole street's (throttling). A factory with a huge but predictable need gets a **tanker delivery overnight** instead of drawing from the mains at noon (deferral). In a drought, there's a **hosepipe ban** for everyone, whatever their contract (load shedding). And the water company itself is careful not to pull more from the reservoir than the reservoir's operator allows (the client-side Rate Limiting pattern).

**Requests aren't equal, so count cost, not calls.** Trisha's ERP loop made 1,800 requests per second, but the real damage came from what those requests *were*: contract-price calculations, each one pricing hundreds of SKUs. A product lookup and a 46,000-SKU price calculation are both "one request". NexusCommerce therefore throttles on three dimensions:

1. **Rate**: requests per second per tenant (cheap to check, catches loops).
2. **Concurrency**: requests in flight per tenant (catches slow, heavy calls that a rate limit lets through).
3. **Cost budget**: "price-calculation units" per minute per tenant, where one unit is roughly 1,000 SKUs priced.

The algorithm, step by step:

1. **Identify the consumer** from the validated token: the tenant (from the claims mapping in Federated Identity), the client app, and for humans, the user.
2. **Look up the consumer's quota** for their plan: rate, concurrency and cost budget. Quotas live in the external configuration store, so they change without a deploy.
3. **Check the cheap limits early** (rate at the gateway), the precise ones late (concurrency and cost in the service).
4. **Choose the action** for the kind of work:
   - **Interactive and cheap:** reject with `429` and an honest `Retry-After`.
   - **Bulk and deferrable:** accept with `202 Accepted`, queue it, and let the caller poll ([Chapter 10](#dp-claim-check-async)).
   - **Read-heavy:** serve a slightly older cached answer instead of computing a fresh one (degrade).
   - **Background:** lower its priority so interactive work goes first.
5. **Tell the consumer**: headers on every response, a dashboard for the tenant's admins, an email at 80% of the budget.
6. **Let autoscale catch up.** Throttling buys time while capacity grows; it doesn't replace capacity.
7. **Keep load shedding as the last line** for when everyone is within quota but the total is still too much.

```mermaid
flowchart TB
  REQ["Request from a tenant"] --> GW{"APIM<br/>within the tenant's rate?"}
  GW -->|"no"| R429["429 with Retry-After"]
  GW -->|"yes"| BULK{"Bulk import<br/>over 500 lines?"}
  BULK -->|"yes"| Q["Service Bus queue<br/>202 Accepted, poll for status"]
  BULK -->|"no"| CONC{"Service<br/>within the tenant's concurrency?"}
  CONC -->|"no"| R429
  CONC -->|"yes"| COST{"Within the price<br/>calculation budget?"}
  COST -->|"no, read only"| CACHE["Serve cached prices<br/>marked as cached"]
  COST -->|"no, must be fresh"| R429
  COST -->|"yes"| OK["Serve normally"]
```

A tenant's quota has states, and each state has a human consequence, not just a status code:

```mermaid
stateDiagram-v2
  [*] --> Normal
  Normal --> Warned: 80 percent of the budget used
  Warned --> Normal: usage falls back
  Warned --> Throttled: budget exhausted
  Throttled --> Warned: budget refills
  Throttled --> UnderReview: throttled for 15 minutes straight
  UnderReview --> Normal: tenant fixes the client, or plan upgraded
  UnderReview --> Throttled: no response yet, limits stay
```

`UnderReview` isn't a punishment. It pages NexusCommerce's support team to call the tenant: a client throttled for 15 minutes straight is almost always a bug on their side, exactly like Trisha's retry loop.

**Trisha's loop, replayed with throttling in place.** At 10:14 the ERP starts looping. APIM caps the chain at 400 requests per second, the service caps it at 60 concurrent price calculations, and the cost budget is exhausted within two minutes. The ERP gets `429`s; every other buyer's p95 stays at 300 ms. At 10:29 the tenant enters `UnderReview`, support calls Trisha's integration team, and they find the missing `Retry-After` handling in their retry code.

> **Aha!** The throttle didn't fix Trisha's bug. It **contained** it to Trisha. That's the whole job: make one consumer's problem stay that consumer's problem.

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- **Multi-tenant** systems where one tenant's load can affect others.
- **Plans and contracts** that promise different capacities to different customers.
- **Expensive operations** whose cost varies hugely per request.
- **Autoscaling that lags** a sudden burst: throttling holds the line while new replicas start.
- **Integrations** (ERPs, scripts) that can misbehave much faster than humans.

**When NOT to use it**: over-engineering traps:

- **As a substitute for capacity.** If legitimate, contracted demand is regularly throttled, you're under-provisioned or need isolation ([Chapter 11](#dp-geode-stamps)).
- **Per-IP limits as tenant limits.** Trisha's ERP used 40 IP addresses; a whole retailer's head office may share one. Limit by the identity in the token.
- **Identical limits for every endpoint.** A lookup and a price calculation need different budgets.
- **Throttling internal calls between your own services** to "protect" them: that's what bulkheads and circuit breakers are for ([Chapter 9](#dp-resilience)).

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Legitimate peaks** | A tenant within contract still consumes a large share of shared capacity (Chapter 11's 09:00 Monday) | Isolation: partitioned throughput or a dedicated stamp |
| **Distributed counters** | Limits enforced per replica or per region drift apart; counters across regions are approximate | Gateway limits are approximate by design; exact limits ("one approval per order") live in the domain |
| **Retry storms** | Clients that ignore `Retry-After` hammer the gateway with rejected calls | Edge limits as a backstop; rejected calls cost almost nothing; tell the tenant |
| **Quota changes at runtime** | Partitioned limiters are created once per key, so a new quota may not apply to existing partitions | Include the quota version in the partition key, as in the code below |
| **Fairness vs utilisation** | Strict quotas leave capacity idle at quiet times | Burst allowances (token buckets) and a shared "spare" pool for off-peak |
| **Customer experience** | A `429` in the middle of a buyer's checkout feels like an outage | Exempt or prioritise checkout; throttle bulk and background work first |

> **Boundary check:** throttling **protects the system from a consumer**. It cannot protect a consumer from **the system being too small**, and it can't make a legitimate peak smaller.

### Monolith vs distributed

| | Inside one process | Across replicas, regions and a gateway |
|---|---|---|
| **Counter location** | In memory, exact | Per replica (approximate), in Redis (shared), or at the gateway |
| **Concurrency limits** | One semaphore per tenant, exact | Per replica: total = per-replica limit × replicas, so it moves as you scale |
| **Where the limit is defined** | In code or config | In the configuration store, read by both APIM and services |
| **Typical failure** | None worth mentioning | A limit that silently doubles when replicas double |

> **Watch out!** A per-replica concurrency limit of 60 means **60 × replicas** across the fleet. When autoscale goes from 4 to 12 replicas, Trisha's effective limit triples from 240 to 720. Either divide the tenant's quota by the replica count when you read it, or enforce it in a shared store.

### Azure and C# implementation

**The algorithm in plain English:**

1. At **APIM**, limit **rate** per tenant (from the token) and **quota** per subscription. Different APIM products carry different limits for standard and enterprise plans.
2. In the **service**, limit **concurrency** per tenant with a partitioned limiter whose limits come from App Configuration.
3. For **price calculations**, acquire **cost-based permits** (one per 1,000 SKUs) from a per-tenant token bucket.
4. Send **bulk imports** over 500 lines to a Service Bus queue with one session per tenant, and answer `202`.
5. Emit a metric for every throttling decision, tagged by tenant and dimension.

> 🔗 **Deep dive:** The four built-in ASP.NET Core limiters are walked through in [System Design · Ch 8 — Service: ASP.NET Core's four built-in limiters](#sd-resilience/h-service-asp-net-core-s-four-built-in-limiters), APIM rate and quota policies in [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies), and Redis-backed limits shared across replicas in [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis).

**The APIM fragment** included by the gatekeeper policy earlier. *Shape only.*

`apim/fragments/tenant-throttling.xml`

```xml
<fragment>
  <!-- The tenant comes from the validated token, never from a client header. -->
  <set-variable name="tenantKey"
                value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("tid", "unknown"))" />

  <!-- Rate per tenant. The Enterprise product overrides calls="2000"; Standard uses this default. -->
  <rate-limit-by-key calls="400" renewal-period="1"
                     counter-key="@((string)context.Variables["tenantKey"])"
                     increment-condition="@(context.Response == null || context.Response.StatusCode != 429)"
                     retry-after-header-name="Retry-After"
                     remaining-calls-header-name="X-RateLimit-Remaining" />

  <!-- Monthly call quota per subscription (one subscription per integration). -->
  <quota-by-key calls="20000000" renewal-period="2592000"
                counter-key="@(context.Subscription?.Id ?? "anonymous")" />
</fragment>
```

**Per-tenant concurrency and cost budgets in the service**, with limits read from App Configuration. The quota **version** is part of the partition key, so a changed limit creates a fresh limiter instead of being ignored:

`Orders.Api/Throttling/TenantThrottling.cs`

```csharp
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace NexusCommerce.Orders.Api.Throttling;

public sealed class ThrottlingOptions
{
    public string Version { get; set; } = "1";                  // bump to apply new limits immediately
    public Dictionary<string, TierLimits> Tiers { get; set; } = new();
    public Dictionary<string, string> TenantTiers { get; set; } = new();   // tenantId -> tier name
}

public sealed record TierLimits(int MaxConcurrent, int PriceUnitsPerMinute);

public static class TenantThrottling
{
    public static IServiceCollection AddTenantThrottling(this IServiceCollection services)
    {
        services.AddSingleton<PriceBudget>();
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = (ctx, _) =>
            {
                ctx.HttpContext.Response.Headers.RetryAfter = "2";
                ThrottleMetrics.Rejected(ctx.HttpContext, dimension: "concurrency");
                return ValueTask.CompletedTask;
            };

            options.AddPolicy("tenant-concurrency", http =>
            {
                var cfg = http.RequestServices.GetRequiredService<IOptionsMonitor<ThrottlingOptions>>().CurrentValue;
                string tenant = http.User.FindFirst("nc_tenant")?.Value ?? "anonymous";
                TierLimits limits = cfg.Tiers[cfg.TenantTiers.GetValueOrDefault(tenant, "standard")];
                int replicas = ReplicaCount.Current;                // from the platform, refreshed periodically

                return RateLimitPartition.GetConcurrencyLimiter(
                    $"{tenant}:{cfg.Version}",                      // new version => new limiter with new limits
                    _ => new ConcurrencyLimiterOptions
                    {
                        PermitLimit = Math.Max(1, limits.MaxConcurrent / replicas),   // the fleet-wide quota, shared out
                        QueueLimit = 0                                // reject fast, don't pile up
                    });
            });
        });
        return services;
    }
}

// Cost-based: a price calculation for N SKUs costs ceil(N / 1000) units from the tenant's bucket.
public sealed class PriceBudget(IOptionsMonitor<ThrottlingOptions> options)
{
    private readonly PartitionedRateLimiter<string> _buckets = PartitionedRateLimiter.Create<string, string>(
        key => RateLimitPartition.GetTokenBucketLimiter(key, k =>
        {
            ThrottlingOptions cfg = options.CurrentValue;
            string tenant = k.Split(':')[0];
            TierLimits limits = cfg.Tiers[cfg.TenantTiers.GetValueOrDefault(tenant, "standard")];
            return new TokenBucketRateLimiterOptions
            {
                TokenLimit = limits.PriceUnitsPerMinute,
                TokensPerPeriod = Math.Max(1, limits.PriceUnitsPerMinute / 6),
                ReplenishmentPeriod = TimeSpan.FromSeconds(10),
                AutoReplenishment = true,
                QueueLimit = 0
            };
        }));

    public async ValueTask<RateLimitLease> TryAcquireAsync(string tenant, int skuCount, CancellationToken ct)
    {
        int units = Math.Max(1, (int)Math.Ceiling(skuCount / 1000.0));
        return await _buckets.AcquireAsync($"{tenant}:{options.CurrentValue.Version}", units, ct);
    }
}
```

`Orders.Api/Pricing/PricingEndpoints.cs`

```csharp
app.MapPost("/api/prices/calculate", async (
        PriceRequest request, PriceBudget budget, IPriceEngine engine, IPriceCache cache,
        HttpContext http, CancellationToken ct) =>
    {
        string tenant = http.User.FindFirst("nc_tenant")!.Value;
        using RateLimitLease lease = await budget.TryAcquireAsync(tenant, request.Skus.Count, ct);

        if (!lease.IsAcquired)
        {
            // Degrade for browsing, reject for checkout: a cached price must never be charged.
            if (request.Purpose == PricePurpose.Browse && await cache.TryGetAsync(tenant, request, ct) is { } cached)
            {
                http.Response.Headers["x-nc-price-source"] = "cache";
                return Results.Ok(cached);
            }
            http.Response.Headers.RetryAfter = "10";
            return Results.StatusCode(StatusCodes.Status429TooManyRequests);
        }

        return Results.Ok(await engine.CalculateAsync(tenant, request, ct));
    })
    .RequireRateLimiting("tenant-concurrency")
    .RequireAuthorization("buyer-purchaser");
```

*(Shape only: the `System.Threading.RateLimiting` APIs are as in .NET 10; check `PartitionedRateLimiter.Create` overloads for your version. Old partitions from previous quota versions should be cleaned up; idle limiters are cheap, but don't let them grow forever.)*

> **Watch out!** The degrade path above serves a **cached price for browsing only**. Charging a buyer a stale contract price because the pricing engine was busy would turn a throttling decision into a billing dispute. Lavanya signed off on exactly which screens may show cached prices.

> 🔗 **Deep dive:** Throttling as seen from the other side, when Service Bus throttles *you*, is covered in [Messaging · Ch 4 · Azure Service Bus — Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill). A KQL query that shows who is being throttled is in [Agentic SDLC · Ch 9 — KQL: showback, throttling and an audit detection](#agentic-enterprise/h-7-kql-showback-throttling-and-an-audit-detection).

## Pattern: Quarantine

### The core mechanics

**In plain English:** **quarantine** means anything that comes from outside your trust boundary (an uploaded file, a third-party package, a container image, a data feed) first lands in an **isolated area that nothing trusted can read**. There it's **checked**: for malware, for the right file type, size and structure. Only if it passes is it **released** into the trusted area where your services and other users can use it. If it fails, it stays isolated for review or deletion. Every step is recorded.

Microsoft's catalogue describes Quarantine for external **assets** your workload consumes, such as packages and images. NexusCommerce's uploads are the same idea: suppliers' catalogue CSVs, product images and price-list PDFs, and buyers' purchase-order PDFs, all of which other people or other services will open.

**The everyday analogy: a quarantine tank for new fish.** An aquarium keeper never puts a new fish straight into the main tank. It goes into a separate quarantine tank for a couple of weeks. If it's healthy, it's moved across. If it's sick, it never touches the main tank, and the main tank's fish never know it existed. The quarantine tank has its own net, too: you don't dip the main tank's net into it.

The algorithm, step by step:

1. **Upload only to an ingest area.** The client gets a short-lived, **write-only** valet key for one blob path in an `incoming` container. Nothing else, including your own services, reads from `incoming`.
2. **Scan on arrival.** Malware scanning runs automatically when the blob is written.
3. **On "malicious":** move the file to a locked **vault** that only the security team can read, record it, alert, and tell the uploader that the file was rejected (without echoing details back to a possible attacker).
4. **On "no threats found": validate content.** The declared type matches the file's real signature (its magic bytes), the size matches, the CSV header matches the schema, images decode, PDFs aren't encrypted.
5. **On "invalid but not malicious":** reject with a helpful reason so a supplier can fix their file.
6. **On "valid": release.** Copy the file to the **trusted** account, delete it from `incoming`, mark the upload `Released`, and publish an event with a claim check pointing at the trusted copy.
7. **On "no result in time":** fail closed. Rescan or send for manual review; **never** release by default.
8. **Consumers read only from the trusted area**, enforced by role assignments, not by convention.

```mermaid
stateDiagram-v2
  [*] --> Requested: client asks for an upload slot
  Requested --> Uploaded: blob written to incoming with a valet key
  Uploaded --> Scanning: scan starts on upload
  Scanning --> Validating: no threats found
  Scanning --> Quarantined: malicious
  Scanning --> NeedsReview: no result within 30 minutes
  NeedsReview --> Scanning: rescan
  NeedsReview --> Quarantined: reviewer decides
  Validating --> Released: type, size and schema pass
  Validating --> Rejected: invalid but not malicious
  Quarantined --> Released: false positive confirmed by two people
  Quarantined --> Deleted: retention period ends
  Released --> [*]
  Rejected --> [*]
  Deleted --> [*]
```

The Azure flow, end to end:

```mermaid
flowchart LR
  SUP["Supplier portal<br/>Prerna's catalogue CSV"] -->|"valet key, write only"| IN["Blob Storage ingest<br/>incoming container"]
  IN --> DEF["Defender for Storage<br/>malware scan on upload"]
  DEF --> EG["Event Grid<br/>scan result topic"]
  EG --> FN["Azure Functions<br/>release or quarantine"]
  FN -->|"clean and valid"| CLEAN["Blob Storage trusted<br/>clean container"]
  FN -->|"malicious"| VAULT["Blob Storage vault<br/>security team only"]
  FN -->|"UploadReleased with a claim check"| SB["Service Bus<br/>catalogue import queue"]
  SB --> IMP["Container Apps<br/>catalogue importer"]
  IMP -->|"reads only here"| CLEAN
```

> **Aha!** The tester's antivirus test file reached other buyers because **"uploaded" and "usable" were the same place**. Quarantine is mostly about making them two places, with a one-way door between them that only the release function can open.

> 🔗 **Deep dive:** The valet key (a user delegation SAS that lets a client upload straight to Blob Storage) and the claim check are this track's [Chapter 10](#dp-claim-check-async). Issuing the SAS in C# is shown in [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c), and upload design trade-offs in [Uploads](#sd-data-pipelines/h-uploads).

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- Untrusted files will be **opened by other people** (buyers downloading suppliers' PDFs) or **parsed by your services** (catalogue CSV import).
- A customer's security team or a regulator asks how uploads are **checked before use**.
- You consume **third-party artefacts**: container images, NuGet packages, data feeds. The same pattern applies: pull into a quarantine registry or feed, scan, then promote.
- Files are large enough that scanning **inline** in an API request would block threads.

**When NOT to use it**: over-engineering traps:

- **Small structured payloads** (a JSON order) that are validated by schema at the gatekeeper and never stored as files. Validation inline is enough.
- **Files that only the uploader ever reads back**, never parsed, and never served to anyone else. Scanning is still sensible, but a full release workflow may be more than you need. (Be honest about "never": NexusCommerce's PO PDFs turned out to be read by Kailash's LedgerPro integration.)
- **As your only malware defence.** Endpoint protection on users' devices and safe rendering in the browser still matter.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Latency** | Scanning takes seconds to minutes; users expect an instant "done" | The UI shows "Checking your file…" with status polling; a catalogue import was never instant anyway |
| **Scanners miss things** | Signature-based scanning can't catch everything new | Defence in depth: content validation, re-encoding images, never executing or rendering uploads server-side without sandboxing |
| **Scanner limits** | File-size limits, archive depth limits, password-protected archives that can't be opened (check Defender for Storage's current limits) | Reject encrypted archives by policy; cap upload sizes below the scanner limit |
| **Cost** | Scanning is usually billed by volume scanned (check current pricing) | Cap uploads; deduplicate by hash; don't rescan files you've already released |
| **False positives** | A supplier's legitimate macro-enabled spreadsheet is flagged | A documented release path that needs two people, with an audit record |
| **Race conditions** | A consumer reads `incoming` before the scan finishes | Consumers have **no role** on the ingest account; the only path to them is the release event |
| **Fail-open drift** | "Scan results are slow today, let's release anyway" | No result means `NeedsReview`, never `Released`, in code |

> **Boundary check:** quarantine guarantees that **nothing unchecked is used**. It can't guarantee that **everything checked is safe**. Treat released files as *less* risky, not *risk-free*.

### Monolith vs distributed

| | Inline in the monolith | A quarantine pipeline |
|---|---|---|
| **Where scanning happens** | Inside the upload request, with a scanning library in your process | In a separate service, triggered by an event |
| **Effect on the API** | Threads blocked for the whole scan; big files time out | The API only issues a valet key; uploads never touch it |
| **Attack surface** | A parser or scanner bug runs **inside** the process holding your secrets | Bugs run in an isolated function with access only to the ingest and trusted containers |
| **Untrusted and trusted data** | Often the same folder or container | Separate accounts with separate role assignments |
| **Audit** | Log lines, if any | A state machine per upload, with timestamps for every transition |

### Azure and C# implementation

**The algorithm in plain English:**

1. Create three storage accounts: **ingest** (`incoming`), **trusted** (`clean`) and **vault** (`quarantine`). Give each identity the narrowest role on each.
2. Enable **Defender for Storage malware scanning on upload** for the ingest account, and send scan results to an **Event Grid** topic. *(Feature names, result formats and limits change; check the current Defender for Storage docs.)*
3. Subscribe an **Azure Functions** (isolated worker) function to the scan results.
4. The function moves malicious files to the vault, validates clean files, copies valid files to the trusted account, deletes the ingest copy, updates the upload record and publishes `UploadReleased` to Service Bus.
5. A **timer function** sends uploads stuck in `Scanning` for more than 30 minutes to `NeedsReview`.

**Turning on scanning for the ingest account.** *Shape only: the resource type, API version and property names here follow the published template but change between versions; check the current docs.*

`infra/quarantine.bicep`

```bicep
resource ingest 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: 'stncingest'
}

resource scanResults 'Microsoft.EventGrid/topics@2024-06-01-preview' = {
  name: 'egt-nc-scan-results'
  location: location
}

resource defender 'Microsoft.Security/defenderForStorageSettings@2022-12-01-preview' = {
  name: 'current'
  scope: ingest
  properties: {
    isEnabled: true
    overrideSubscriptionLevelSettings: true
    malwareScanning: {
      onUpload: { isEnabled: true, capGBPerMonth: 500 }       // a spending cap: scans stop above it
      scanResultsEventGridTopicResourceId: scanResults.id
    }
    sensitiveDataDiscovery: { isEnabled: false }
  }
}
```

> **Watch out!** A monthly scanning **cap** protects your bill, but when it's reached, new uploads stop being scanned. Your release function must treat "no scan result" as **not clean**, or the cap silently turns into a hole. Alert well before the cap.

**The release-or-quarantine function.** *Shape only: check the scan-result event schema in the current docs; the field names below are illustrative.*

`Uploads.Functions/ScanResultHandler.cs`

```csharp
using Azure.Messaging.EventGrid;
using Azure.Messaging.ServiceBus;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.Azure.Functions.Worker;

namespace NexusCommerce.Uploads.Functions;

public sealed record ScanResult(string BlobUri, string ScanResultType, DateTimeOffset ScanFinishedTimeUtc);

public sealed class ScanResultHandler(
    UploadStorage storage,             // wraps the ingest, trusted and vault BlobServiceClients
    IUploadStore uploads,              // the upload state machine, in Azure SQL
    IContentValidator validator,
    ServiceBusSender releasedTopic,
    ILogger<ScanResultHandler> log)
{
    [Function("OnScanResult")]
    public async Task Run([EventGridTrigger] EventGridEvent evt, CancellationToken ct)
    {
        ScanResult result = evt.Data.ToObjectFromJson<ScanResult>()!;
        BlobClient incoming = storage.IngestBlob(result.BlobUri);          // incoming/{tenant}/{uploadId}/{file}
        Upload upload = await uploads.GetByBlobAsync(incoming.Name, ct)
                        ?? throw new InvalidOperationException($"Unknown upload {incoming.Name}");

        if (upload.State is not UploadState.Scanning) return;              // events can repeat: be idempotent

        if (!string.Equals(result.ScanResultType, "No threats found", StringComparison.OrdinalIgnoreCase))
        {
            await MoveAsync(incoming, storage.VaultBlob(incoming.Name), ct);
            await uploads.TransitionAsync(upload, UploadState.Quarantined, $"scan: {result.ScanResultType}", ct);
            log.LogWarning("Upload {UploadId} from tenant {Tenant} quarantined", upload.Id, upload.TenantId);
            return;                                                         // security alert fires from the log
        }

        ValidationOutcome check = await validator.ValidateAsync(incoming, upload.DeclaredType, upload.DeclaredBytes, ct);
        if (!check.IsValid)
        {
            await incoming.DeleteIfExistsAsync(cancellationToken: ct);
            await uploads.TransitionAsync(upload, UploadState.Rejected, check.Reason, ct);
            return;
        }

        BlobClient clean = storage.TrustedBlob(incoming.Name);
        await MoveAsync(incoming, clean, ct);
        await uploads.TransitionAsync(upload, UploadState.Released, "clean and valid", ct);

        // Claim check: consumers get a pointer to the TRUSTED copy, never to incoming.
        await releasedTopic.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(new
        {
            upload.Id, upload.TenantId, upload.Purpose, blob = clean.Uri.ToString()
        }))
        {
            MessageId = $"released-{upload.Id}",                           // duplicate detection
            SessionId = upload.TenantId
        }, ct);
    }

    private async Task MoveAsync(BlobClient from, BlobClient to, CancellationToken ct)
    {
        // Server-side copy using a short-lived read SAS on the source, then delete the source.
        Uri source = await storage.CreateShortReadSasAsync(from, TimeSpan.FromMinutes(5), ct);
        CopyFromUriOperation copy = await to.StartCopyFromUriAsync(source, cancellationToken: ct);
        await copy.WaitForCompletionAsync(ct);
        await from.DeleteIfExistsAsync(DeleteSnapshotsOption.IncludeSnapshots, cancellationToken: ct);
    }
}
```

**Content validation: trust bytes, not names.** A file called `prices.pdf` is whatever its first bytes say it is:

`Uploads.Functions/ContentValidator.cs`

```csharp
using Azure.Storage.Blobs;

namespace NexusCommerce.Uploads.Functions;

public sealed class ContentValidator : IContentValidator
{
    private static readonly Dictionary<string, byte[]> Signatures = new()
    {
        ["application/pdf"] = "%PDF-"u8.ToArray(),
        ["image/png"] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A],
        ["image/jpeg"] = [0xFF, 0xD8, 0xFF]
    };

    public async Task<ValidationOutcome> ValidateAsync(
        BlobClient blob, string declaredType, long declaredBytes, CancellationToken ct)
    {
        var props = await blob.GetPropertiesAsync(cancellationToken: ct);
        if (props.Value.ContentLength != declaredBytes)
            return ValidationOutcome.Invalid("Size doesn't match what the client declared.");

        await using Stream stream = await blob.OpenReadAsync(cancellationToken: ct);
        byte[] head = new byte[16];
        int read = await stream.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);

        if (declaredType == "text/csv")
            return await CatalogueCsv.ValidateHeaderAsync(blob, ct);     // UTF-8, expected columns, row limit

        return Signatures.TryGetValue(declaredType, out byte[]? magic) && head.AsSpan(0, read).StartsWith(magic)
            ? ValidationOutcome.Valid()
            : ValidationOutcome.Invalid($"The file isn't a valid {declaredType}.");
    }
}
```

**Locking the doors with roles, not conventions:**

| Identity | Ingest account | Trusted account | Vault account |
|---|---|---|---|
| Supplier and buyer clients | Write-only SAS for one blob path, minutes long | None | None |
| Upload API (issues SAS) | Permission to create user delegation SAS | None | None |
| Release function | Read and delete | Write | Write |
| Catalogue importer, download API | **None** | Read | **None** |
| Security team | Read (investigations) | Read | Read |

> **Try this yourself:** Upload the standard antivirus test file (the EICAR test string, which is harmless by design) through the supplier portal in a test environment. Then check: the upload record ends in `Quarantined`, the file is in the vault and *not* in `incoming` or `clean`, no `UploadReleased` message was published, an alert fired, and the catalogue importer's identity gets `403` if it tries to read the vault. That's the evidence pack for finding F3.

> **Production war story:** The first week after go-live, a large supplier's catalogue images sat in `Scanning` for 40 minutes. Nobody had noticed that the scan-results Event Grid subscription had **no dead-letter destination and a short retry policy**: the function had been down during a deploy, Event Grid gave up, and the uploads waited forever. The 30-minute timer function sent them to `NeedsReview`, so nothing unsafe was released, which is exactly what fail-closed is for. Nakul added a dead-letter container to the subscription and a replay job, and the timer function's alert became a dashboard tile.

## How these patterns combine

Each pattern closed one finding. Together they form one path that every request and every file follows. Here's a buyer's API call and a supplier's upload, side by side:

```mermaid
flowchart TB
  U["Users<br/>buyer staff and suppliers"] --> WAF["Azure Front Door<br/>WAF, the outer gatekeeper"]
  WAF --> GW["Azure API Management<br/>token check, schema, tenant throttling"]
  ENT["Microsoft Entra ID<br/>federated sign-in, tokens with tid and roles"] -.->|"issues tokens"| U
  GW --> API["Container Apps<br/>orders API, private only"]
  API -->|"settings and flags, refreshed"| AC["App Configuration<br/>quotas, timeouts, flags"]
  AC -.->|"references"| KV["Key Vault<br/>LedgerPro and PayRail secrets"]
  API -->|"valet key, write only"| IN["Blob Storage ingest<br/>quarantine first"]
  IN --> FN["Azure Functions<br/>release or quarantine"]
  FN --> CLEAN["Blob Storage trusted<br/>released files only"]
  PROBE["Front Door and Container Apps probes"] -.->|"region, ready, live"| API
```

How the six patterns lean on each other:

| Combination | How it works at NexusCommerce | The seam to watch |
|---|---|---|
| **Gatekeeper + Federated Identity** | APIM validates the token's signature, audience and expiry; the service checks the tenant allowlist and maps claims | Two places validate tokens; both must reject the same bad tokens, so they share a test suite |
| **Gatekeeper + Throttling** | Rate limits per tenant live in the gatekeeper; concurrency and cost budgets live in the service | Gateway limits are approximate across regions; exact rules live in the domain |
| **Federated Identity + Throttling** | Throttling keys on the **tenant from the token**, never an IP address or a client header | If the claims mapping is wrong, throttling punishes the wrong tenant |
| **External Configuration + Throttling** | Tenant quotas live in App Configuration and refresh in 30 seconds | A typo in a quota is a production change: validate in the pipeline |
| **External Configuration + Health** | `ConfigurationLoadedCheck` keeps a replica out of rotation until its settings and secrets are loaded | If App Configuration is down at start-up, new replicas stay unready: that's correct, but plan for it during scale-out |
| **Health + Gatekeeper** | Front Door probes reach the regional endpoint through a health-only route; the deep endpoint is never public | A probe route that skips the gatekeeper's checks must expose nothing but a status code |
| **Quarantine + Gatekeeper** | Large files bypass the gatekeeper on purpose (valet key) and go to quarantine instead | Never let "uploads skip the gatekeeper" become "uploads skip checking" |
| **Quarantine + Claim check** ([Chapter 10](#dp-claim-check-async)) | The `UploadReleased` message *is* a claim check, and it only ever points at the trusted copy | A claim check pointing at `incoming` would bypass the whole pattern |
| **Gatekeeper + API gateway** ([Chapter 7](#dp-gateway-bff)) | The same APIM instance does routing, aggregation and offloading *and* acts as the security boundary | Keep the roles separate in policy files and reviews; a routing change must not weaken a security check |
| **Health + Circuit breaker** ([Chapter 9](#dp-resilience)) | An open circuit to an *optional* dependency makes the deep endpoint `Degraded`, never readiness `Unhealthy` | Wiring breakers into readiness ejects replicas for a problem they can't fix |
| **External Configuration + Sidecar** ([Chapter 8](#dp-sidecar-ambassador)) | Services in other languages read configuration and secrets through Dapr's configuration and secrets building blocks instead of the .NET provider | Two access paths to one store must use the same labels and identities |
| **All six + Stamps** ([Chapter 11](#dp-geode-stamps)) | In year 4, each stamp reads its own configuration label and has its own health endpoint; the gatekeeper and identity provider stay global | These become the shared global services Chapter 11 must protect |

> **Aha!** Notice the direction of trust. The **gatekeeper** decides who gets in, **federated identity** tells it who they are, **throttling** decides how much they get, **quarantine** decides which of their files are safe, **configuration** tells everything how to behave, and **health** tells the routers what's actually working. Remove any one and the others have a blind spot.

Where the six sit on effort against audit-risk reduction, as NexusCommerce judged them during the six weeks:

```mermaid
quadrantChart
  title Audit remediation, effort vs risk reduced
  x-axis Low effort --> High effort
  y-axis Low risk reduction --> High risk reduction
  quadrant-1 Big projects worth it
  quadrant-2 Do these first
  quadrant-3 Quick tidy-ups
  quadrant-4 Question the value
  Gatekeeper with private backends: [0.6, 0.95]
  Federated identity: [0.7, 0.85]
  Quarantine pipeline: [0.55, 0.8]
  Secrets to Key Vault: [0.3, 0.75]
  Health endpoints: [0.25, 0.5]
  Tenant throttling: [0.35, 0.6]
  Config store with snapshots: [0.45, 0.45]
```

The six weeks, as they happened:

```mermaid
timeline
  title Six weeks from findings to signature
  Week 1 : Backends made private, Front Door WAF in detection mode : LedgerPro and PayRail secrets rotated and moved to Key Vault
  Week 2 : WAF switched to prevention with two field exclusions : APIM gatekeeper policy and its test suite
  Week 3 : Multi-tenant Entra app and app roles : The retailer's admins assign roles to a pilot group
  Week 4 : Quarantine pipeline live for all uploads : Health endpoints and probes in production
  Week 5 : Tenant throttling with quotas in App Configuration : Configuration snapshots per release
  Week 6 : Retest by the retailer's testers : Evidence folder handed to Himani, contract signed
```

## Production guardrails

**Gatekeeper**

- [ ] No backend has public ingress. An Azure Policy denies new public endpoints on Container Apps environments and data stores.
- [ ] APIM rejects traffic without your Front Door's ID header, even with private origins.
- [ ] The gatekeeper has **no** role assignments on data stores or secret stores beyond what forwarding needs.
- [ ] New WAF rules start in Detection mode; exclusions are per field, documented and reviewed.
- [ ] A gatekeeper test suite (no token, wrong audience, oversized body, forged headers, direct backend call) runs after every policy deploy.
- [ ] Error responses never contain stack traces, SQL or internal hostnames.

**Federated Identity**

- [ ] The tenant allowlist is enforced in every service, and a test proves a non-onboarded tenant gets `401`.
- [ ] Claims mapping lives in one shared, tested component.
- [ ] App roles are few and stable; buyers map their own groups to them.
- [ ] Integrations use client credentials with certificates or workload identity federation, never user accounts.
- [ ] The revocation window (token lifetime) is documented and agreed with enterprise customers.

**Health Endpoint Monitoring**

- [ ] Liveness checks only the process. Readiness checks only what's local to the replica.
- [ ] The regional endpoint checks dependencies with a cached canary transaction and hysteresis.
- [ ] Optional dependencies report `Degraded`, never `Unhealthy`, to routers.
- [ ] The deep endpoint requires authentication and is never routed publicly.
- [ ] Every health check has a timeout shorter than its probe's timeout.

**External Configuration Store**

- [ ] No secrets in source control, pipeline variables or App Configuration values. Secret scanning is on.
- [ ] App Configuration has local authentication disabled; services use managed identity with read-only roles.
- [ ] Settings are validated in the pipeline and on start; dynamic settings are read through `IOptionsMonitor`.
- [ ] Every release has a configuration snapshot; rollback means restoring a snapshot.
- [ ] Configuration changes roll out to a canary label first.

**Throttling**

- [ ] Limits key on the tenant from the token, not on IP addresses.
- [ ] Rate, concurrency and cost are limited separately for expensive operations.
- [ ] Every `429` carries `Retry-After`, and every throttling decision emits a metric tagged by tenant.
- [ ] Checkout and payment callbacks are prioritised over bulk and background work.
- [ ] Per-replica limits account for the replica count.

**Quarantine**

- [ ] Uploads land only in an ingest account that no consumer can read.
- [ ] No scan result means not released. A timer moves stuck uploads to review.
- [ ] Content validation checks real file signatures, sizes and schemas.
- [ ] Encrypted archives are rejected by policy.
- [ ] Releasing a false positive needs two people and leaves an audit record.
- [ ] The Event Grid subscription has a dead-letter destination and an alert on its depth.

## War stories

> **Production war story: the "temporary" debug ingress.** Four months after the audit, Azure Policy flagged a Container Apps app with public ingress. An engineer had enabled it on the invoicing service "for ten minutes" to debug a LedgerPro callback, and forgot. The gatekeeper was intact, but the invoicing service was reachable around it. Because the policy ran in **audit** mode, it only reported; nothing stopped it. Charu switched the policy to **deny** for production subscriptions, and added a documented, time-boxed way to debug callbacks through APIM instead.

> **Production war story: configuration is code that skips the tests.** Several widely reported outages at large internet companies have been traced, in their own public post-incident reviews, to a **configuration change pushed globally at once**, not to a code deploy. The pattern repeats: the change looked small, it bypassed the staged rollout that code goes through, and it reached every server within seconds. NexusCommerce's response was cultural as much as technical: configuration goes through a pull request, a pipeline validation step, a snapshot, and a canary label, exactly like code.

> **Production war story: the WAF that blocked the timber.** On the day the WAF moved to Prevention mode, a timber supplier's catalogue update failed for every product. Their descriptions contained phrases like "select grade" and "drop 1 per pack", and the managed SQL-injection rules matched them. Charu's team had planned for it: the WAF logs showed exactly which rule and which JSON field, and a single per-field exclusion went out within the hour. The lesson they wrote down: **detection mode first, real traffic in the logs, then prevention**, because your users' legitimate data is stranger than any attacker's test string.

## Interview corner

**1. What's the difference between an API gateway and a gatekeeper?**
An API gateway is about **routing, aggregation and offloading** (Chapter 7). A gatekeeper is about a **security boundary**: a separate, hardened host in its own trust zone that validates and sanitises requests and has no access to data. APIM can play both roles, but the gatekeeper role only holds if the backends are unreachable except through it.

**2. Your multi-tenant API uses Microsoft.Identity.Web and accepts tokens from "organizations". What's the risk?**
The library checks the token is a validly signed Entra token with a well-formed issuer, but not that the organisation is one of *your* customers. Without an explicit allowlist of tenant IDs, anyone with any Entra tenant can call the API. Add the check after token validation, map `tid` to your own buyer account, and test it with a token from a tenant you haven't onboarded.

**3. Should a readiness probe check the database?**
Only in the sense of "is *my* connection pool healthy". If every replica's readiness fails when the shared database blips, the platform ejects every replica and has nowhere to send traffic. Check shared dependencies at the level where the caller has an alternative: a regional health endpoint that lets Front Door move traffic to another region.

**4. Throttling, rate limiting and load shedding: what's the difference?**
Rate limiting is a mechanism: counting requests per key per window. Throttling is the pattern of controlling each consumer's share of resources (rate, concurrency, cost) and choosing an action when they exceed it: reject, defer, degrade or deprioritise. Load shedding is system-wide: when total demand exceeds capacity, drop the lowest-priority work regardless of who sent it.

**5. How do you make sure an uploaded file is never used before it's scanned?**
Make "uploaded" and "usable" two different places. Clients upload with a write-only valet key into an ingest account that no consumer can read. A release function moves files to a trusted account only after a clean scan and content validation, and publishes a claim check to the trusted copy. No scan result means not released.

More questions at every level: [Junior and mid-level](#dp-interview-junior), [Senior](#dp-interview-senior) and [Principal and architect](#dp-interview-principal). Related questions elsewhere: [Services · Junior — Q6 on liveness vs readiness](#services-interview-junior/h-q6-what-are-health-checks-and-what-s-the-difference-between-liveness-and-readiness), [Q18 on managed identity](#services-interview-junior/h-q18-managed-identity-vs-connection-string-with-a-password-why-prefer-managed-identity), [Services · Senior — Q34 on rate limiting a public API](#services-interview-senior/h-q34-design-rate-limiting-for-a-public-api) and [System Design · Tier 2 — Q37 on large file uploads](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas).

## Key takeaways

- **A gatekeeper is about separation, not checking.** It holds no data and no secrets, and backends accept traffic only from it.
- **Validate at the gate and again in the service.** The gatekeeper is the first line, never the only one.
- **Federation moves passwords and offboarding to the customer.** Your job is the allowlist and the claims mapping, and both are security boundaries.
- **A health check should fail only if the caller has somewhere better to send the traffic.** Local checks for readiness, dependency checks for the region, everything for humans.
- **Configuration is code that skips the tests** unless you give it a pipeline, validation, snapshots and a canary.
- **Secrets live in Key Vault; configuration holds references.** Anything that ever touched source control is compromised.
- **Throttle on cost and concurrency, not just request counts**, and key every limit on the tenant from the token.
- **Throttling contains a tenant's problem.** It can't shrink a legitimate peak; that needs isolation.
- **Quarantine makes "uploaded" and "usable" two different places**, with a one-way door that fails closed.
- **Evidence is a deliverable.** Every pattern here should produce a test or a log an auditor can read.

## Sources

- Microsoft Azure Architecture Center: Cloud Design Patterns catalogue: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Azure Architecture Center: Gatekeeper pattern: https://learn.microsoft.com/azure/architecture/patterns/gatekeeper
- Microsoft Azure Architecture Center: Federated Identity pattern: https://learn.microsoft.com/azure/architecture/patterns/federated-identity
- Microsoft Azure Architecture Center: Health Endpoint Monitoring pattern: https://learn.microsoft.com/azure/architecture/patterns/health-endpoint-monitoring
- Microsoft Azure Architecture Center: External Configuration Store pattern: https://learn.microsoft.com/azure/architecture/patterns/external-configuration-store
- Microsoft Azure Architecture Center: Throttling pattern: https://learn.microsoft.com/azure/architecture/patterns/throttling
- Microsoft Azure Architecture Center: Rate Limiting pattern: https://learn.microsoft.com/azure/architecture/patterns/rate-limiting-pattern
- Microsoft Azure Architecture Center: Quarantine pattern: https://learn.microsoft.com/azure/architecture/patterns/quarantine
- Microsoft Learn: Azure Front Door WAF and securing origins: https://learn.microsoft.com/azure/frontdoor/origin-security
- Microsoft Learn: Azure API Management policy reference: https://learn.microsoft.com/azure/api-management/api-management-policies
- Microsoft Learn: Microsoft identity platform, multi-tenant applications: https://learn.microsoft.com/entra/identity-platform/
- Microsoft Learn: Microsoft Entra External ID: https://learn.microsoft.com/entra/external-id/
- Microsoft Learn: Microsoft.Identity.Web: https://learn.microsoft.com/entra/msal/dotnet/microsoft-identity-web/
- Microsoft Learn: Health checks in ASP.NET Core: https://learn.microsoft.com/aspnet/core/host-and-deploy/health-checks
- Microsoft Learn: Health probes in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/health-probes
- Microsoft Learn: Azure Front Door health probes: https://learn.microsoft.com/azure/frontdoor/health-probes
- Microsoft Learn: Azure App Configuration, Key Vault references, feature flags and snapshots: https://learn.microsoft.com/azure/azure-app-configuration/
- Microsoft Learn: Rate limiting middleware in ASP.NET Core: https://learn.microsoft.com/aspnet/core/performance/rate-limit
- Microsoft Learn: Defender for Storage malware scanning: https://learn.microsoft.com/azure/defender-for-cloud/
- Microsoft Learn: Azure Functions Event Grid trigger (isolated worker): https://learn.microsoft.com/azure/azure-functions/
- Michael Nygard, *Release It!* (stability patterns, steady state, health checks)
