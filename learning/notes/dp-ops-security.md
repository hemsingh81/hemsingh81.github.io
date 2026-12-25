---
title: Chapter 12 · Gatekeeper, federated identity, health endpoints and external configuration
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce passes a large retailer's security audit in six weeks with six operational patterns. They are gatekeeper, federated identity, health endpoint monitoring, external configuration store, throttling and quarantine. Each has its limits and its Azure and C# implementation.
---

"This person has the right password," the auditor says. "How do you know that they still work there?" Nobody in the room has an answer. After this chapter, you can decide who comes in, how much one customer may take, and when an uploaded file may be used. And you can prove it.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a gatekeeper separates the internet from your backends
- Describe what federated identity moves to the customer
- Design health checks that fail only when that helps
- Manage settings and secrets safely
- Limit traffic fairly and quarantine uploads until they're checked

## In short

Some patterns do not change what your system *does*. They change whether people can **trust** it and **run** it. This chapter covers six of them from Microsoft's cloud design patterns catalogue. One security audit forces NexusCommerce to use all six:

- **Gatekeeper:** nothing untrusted touches a trusted service directly.
- **Federated Identity:** buyers' staff sign in with their own company accounts.
- **Health Endpoint Monitoring:** load balancers and routers know what really works.
- **External Configuration Store:** settings and secrets live in one controlled place.
- **Throttling:** one client cannot take everything from the others.
- **Quarantine:** no uploaded file is used before it has been checked.

Each one is easy to describe and easy to get slightly wrong. So the limits matter as much as the way it works.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos); [Azure Services Field Guide: Ch 6 · Identity, secrets, security posture and governance](#azs-security).

> **Note on the timeline:** this chapter goes back to **year 3**, before the stamps of [Chapter 11](#dp-geode-stamps). Everything built here becomes one of the "shared global services" that Chapter 11 has to protect.

## Words you need

| Word | Simple meaning |
|---|---|
| Penetration test | Hired testers try to break into the system |
| WAF | Web application firewall, which blocks attacks |
| TLS | The encryption used by HTTPS |
| Token | A signed piece of text that proves who someone is |
| Claim | One fact inside a token, such as a user ID |
| Identity provider (IdP) | A service whose job is to sign users in |
| MFA | Sign-in with a second proof, such as a phone code |
| Probe | A test call that checks if a service is healthy |
| Replica | One running copy of a service |
| Throttling | Limiting how many requests a client may send |
| Quarantine | Keeping a file apart until it is checked |
| Least privilege | Give only the access that is needed, no more |
| Fail closed | If a check cannot run, refuse the request |

## The architectural crisis

The largest contract in the company's history starts with a test. For each finding, ask yourself: who could have seen this earlier?

**Year 3, month 7. Monday, 08:30.**

Divya forwards an email with one line on top: *"This is the big one."* A national home-and-garden retailer has **640 stores**. It wants to move all of its buying from suppliers onto NexusCommerce. It would be the largest contract in the company's history.

It comes with a **212-question security questionnaire**. It also has a sentence that makes Vikram put his coffee down: *"Our appointed testers will begin a penetration test of your production platform on Wednesday."*

**The following Monday, 17:05.** The report arrives. There are six findings, and two of them are serious:

| # | Severity | Finding | Evidence the testers attached |
|---|---|---|---|
| F1 | **Critical** | The Orders API can be reached on its public Container Apps address, **going around Front Door and its WAF**. A specially made search value returned a stack trace (error details) that named SQL tables. | A screenshot of the stack trace, and the raw host name |
| F2 | **High** | Buyers' staff sign in with NexusCommerce **user names and passwords**. 37 accounts belong to people who have **left** their companies. | A sign-in with a former employee's password, which worked |
| F3 | **High** | Uploaded files are **not scanned** for viruses. A standard antivirus test file uploaded as a "price list PDF" was processed and offered to other buyers for download. | The download link, served to a second test account |
| F4 | Medium | **Secrets in source control and pipeline variables**. Settings are different between replicas of the same service. | The LedgerPro password in an old commit. Three different TaxCalc URLs on three replicas. |
| F5 | Medium | **No health endpoint**. The load balancer probes `/`, which serves the web app's fixed page even when the database cannot be reached. | A probe returned 200 while the API returned 500 |
| F6 | Medium | **No limits per client**. A script sending 2,000 requests per second made the service slow for every other user. | Latency graphs during the test |

The retailer's head of security is polite but will not move: *"We sign when the critical and high findings are closed, with evidence. The mediums need a dated plan."*

Two of the findings were not new to the team. They had already caused trouble:

- **Three weeks earlier, 10:14.** Mary's chain had a bug in its ERP connection. It tried a failing batch again and again with no pause: **1,800 requests per second for 25 minutes**. Checkout p95 for *every* buyer went from 300 ms to 4.2 s. The edge had a limit per IP address. But the ERP used 40 outgoing IP addresses, so no limit was reached.
- **Last month, Tuesday 02:10 to 02:50.** One Orders replica used up all its database connections after a deadlock (two operations waiting on each other). The load balancer kept sending it a third of all requests for **40 minutes**. The probe asked for `/`, and the fixed page always answered 200.

In the review, Vivek goes quiet when F4 comes up. "The LedgerPro password has been in the repo history since year 1. I changed it once. So now it's in the history twice."

Rohan, eighteen months into the job, raises his hand. "The three TaxCalc URLs are partly my fault. During the incident last month I set an environment variable on one replica to point to TaxCalc's backup address. It fixed the incident. I forgot to undo it."

Amit answers first. "You fixed a live incident at 2 a.m. The platform let that fix stay on one replica for ever with no record. That's the platform's bug, not yours."

Vikram sets the rules. "Six weeks. No rewrite. Every finding gets a pattern, an owner and evidence." Seema adds one more: "And all the evidence goes in one folder. Our own auditors will ask for the same things next year."

This is how you group the findings when you show them to the board:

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

You match each finding with a pattern:

| Finding | Pattern | Owner |
|---|---|---|
| F1 | **Gatekeeper** | Kiran |
| F2 | **Federated Identity** | Amit, with Divya on the buyer side |
| F5 | **Health Endpoint Monitoring** | Rohan, with Kiran reviewing |
| F4 | **External Configuration Store** | Vivek and Kiran |
| F6 | **Throttling** | Amit |
| F3 | **Quarantine** | Rahul (he owns the catalogue import pipeline) |

> **Aha!** Rohan owns the health endpoint. He was hurt by this gap, so he gets the job of closing it. This is the fastest way to turn an embarrassing moment into real skill, as long as a senior person reviews the work.

## Pattern: Gatekeeper

A **gatekeeper** is a separate front layer that checks requests before they reach your backends. Backends accept traffic only from it.

### The core mechanics

**In plain English:** a **gatekeeper** is a separate, strongly protected server. It sits between clients you do not trust and services you do trust. It **checks and cleans every request** before passing it on.

Two points matter most:

- The gatekeeper **cannot reach your data or secrets**, beyond what it needs to forward requests.
- Your trusted services **accept traffic only from the gatekeeper**.

So if an attacker takes over the gatekeeper, they get a box that can forward requests. They do not get a box with the database password.

**The everyday analogy: a bank clerk behind glass.** You never walk into the vault (the safe room). You speak through a window. The clerk checks your ID and your form, refuses a badly filled form, and passes approved requests to the back office. The clerk does not have the vault key. The back office never serves customers directly.

The algorithm (the steps), one by one:

1. **Split the network into zones.** The gatekeeper lives in a zone that the internet can reach. Trusted services live in a private zone with **no public address at all**.
2. **End TLS and check at the edge.** Apply web application firewall (WAF) rules for common attacks (injection, protocol abuse), bot rules and IP reputation.
3. **Authenticate.** Check the token's signature, issuer, audience and expiry. Refuse calls with no identity to anything that is not public.
4. **Check the shape.** Allow only known methods and paths. Limit header and body sizes. Check content types and JSON schemas.
5. **Clean.** Remove headers that a client could fake (like an internal tenant header), and add them again from the checked token. Remove server names from responses. Replace error details with a general error message.
6. **Apply limits** (see the Throttling pattern below).
7. **Forward with the gatekeeper's own identity**, never with secrets that the client sent.
8. **Log every decision**, and **fail closed**: if a check cannot run, the request does not pass.

On Azure, NexusCommerce's gatekeeper has two layers. **Front Door with WAF** is at the edge (simple checks on the protocol level). **API Management** does checks that understand the application. Both sit in front of Container Apps that can only be reached privately.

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

On the day the fix goes live, three requests arrive at the gatekeeper. This is what happens to each:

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

> **Aha!** The most important property of the gatekeeper is **what it cannot do**. It cannot read the database. It cannot decrypt secrets. A bug that lets an attacker run code on the gatekeeper is bad. The same bug inside the Orders API, which holds the database connection, is a data breach.

> 🔗 **Deep dive:** To learn about zones, layers and "never trust the network", see [Services · Ch 10 · Security, secrets and governance — Defence in depth: layers, not a single wall](#services-security/h-defence-in-depth-layers-not-a-single-wall). For taking data stores off the internet, see [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- Public addresses sit in front of services that hold **sensitive data** or **credentials** (orders, credit, payments).
- A law, a standard or a customer's security team requires a **separate trust zone** at the boundary.
- Many backends need the **same** checks, and you do not trust every team to build them the same way.
- A backend **cannot protect itself**: LedgerPro's 15-year-old SOAP endpoint has almost no input checking.

**When NOT to use it**: over-engineering traps (building more than you need):

- **Calls between your own services.** One more network step inside your private network does not add a trust boundary. Use tokens with app roles, and mTLS (both sides prove identity) where the platform gives it cheaply.
- **As the only defence.** Services still check tokens and permission for every action. If a gatekeeper "makes backend checks unnecessary", one bug is enough for a breach.
- **As a home for business rules.** "Can this buyer order this product at this price?" belongs in the business code (domain), not in gateway policy XML.
- **For internal paths where speed is critical**, where the extra step and its cost give nothing.

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Single point of failure** | If the gatekeeper is down, everything behind it is down | Front Door is global. Deploy APIM with spare copies (zones, and several regions where your tier supports it). |
| **Latency** | Every checking layer adds milliseconds | Measure it. Keep heavy checks (schema checks) for write endpoints. |
| **False alarms** | A supplier's product text, "Select grade timber, drop 1 or 2 per pack", triggers an SQL injection rule | Run new WAF rules in **detection** mode first. Add small exceptions for one field. Never "disable the rule set". |
| **Inspection limits** | A WAF only reads bodies up to a size limit. Very large uploads cannot be checked. | Uploads do not go through the gatekeeper at all. They go to Blob Storage with a valet key, then to **quarantine**. |
| **Going around it** | If a backend still has a public address, the gatekeeper is just decoration | No public ingress (entry) on backends. If a path must stay public, check the Front Door ID header. |
| **Growing access rights** | Someone gives APIM a managed identity with database access "to cache lookups" | Review the gatekeeper's role assignments as part of the security checklist |

> **Boundary check:** a gatekeeper decides if a request is **well formed and comes from someone whose identity is checked**. It cannot decide if the **business allows** the request. That is always the service's job. For example, it knows that a request comes from Mary's chain. It doesn't know that this store may only order plants.

### Monolith vs distributed

"But we check every request already," Amit says. "It's the first thing that our program does."

"In the same room as the database password," Kiran answers. Read the third row to see what that means on a bad day.

| | Validation inside the monolith | A real gatekeeper |
|---|---|---|
| **Where checks run** | Middleware at the start of the same process | A separate server in a separate network zone |
| **Identity of the checker** | The same identity that holds the database connection string | Its own identity, with no access to data |
| **If a parsing bug is attacked** | The attacker is inside the process that holds every secret | The attacker holds a forwarding box |
| **Same checks in all services** | Each app does its own | One policy for every backend |
| **Cost** | Free | An extra network step, a service to run, policies to test |
| **Verdict** | Still worth doing as **defence in depth** (several layers) | The boundary that the audit really asks for |

> **Aha!** Checking in middleware is needed, but it is **not** a gatekeeper, because it runs in the same trust zone as the thing it protects. The pattern is about *separation*, not only *checking*.

### Azure and C# implementation

**The algorithm in simple words:**

1. Change every Container Apps environment to **internal** ingress inside a VNet (private network). Remove public host names.
2. Put API Management in the VNet, so Front Door can reach it privately.
3. Set the Front Door **WAF** to Prevention mode, with the managed default rule set and bot rules. Start new rules in Detection mode.
4. In APIM, check the **Front Door ID header** (a second safety check). Check tokens and content. Remove headers that can be faked. Apply limits and hide error details.
5. In every service, keep checking tokens, limit request sizes and never return stack traces.

> **Why a WAF here, and not Azure Firewall?** Finding F1 was a special search value inside a web request. A WAF reads the content of such requests, so it can stop them. Azure Firewall looks at names and addresses, mostly on the way out. The two don't replace each other. **I'd change when** an auditor asks for a list of all websites that your servers may call. Then add the firewall. [Duel in detail](#why-network/h-nsg-azure-firewall-or-waf)

> 🔗 **Deep dive:** To compare Front Door, Application Gateway and similar products, see [Services · Ch 7 · Gateways, APIs and discovery — Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins). For APIM's basics, see [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk). In this track, [Chapter 7](#dp-gateway-bff) covers the gateway's *routing and offloading* jobs. This chapter is only about its job as a **security boundary**.

**Backends with no public ingress.** *This shows only the outline: check the networking properties for your environment type. An internal environment needs a VNet and private DNS.*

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

**The WAF at the edge.** *This shows only the outline: check rule-set versions and the syntax for exclusions against the current Front Door WAF reference.*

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

> **Watch out!** Make exclusions (exceptions) very small and exact. If you exclude one JSON field from one rule set, the rest of the request is still checked. Some teams switch the whole policy to Detection mode "until we sort out the false positives". That is how gatekeepers silently stop guarding anything.

**The gatekeeper in APIM that understands the application.** *This shows only the outline: check attribute names in the current APIM policy reference.*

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

> **Try this yourself:** Turn the gatekeeper's rules into a set of tests that runs after every policy release:
>
> - a request with no token (expect `401`);
> - a token for the wrong audience (`401`);
> - a 5 MB body (`413` or `400`);
> - a fake `x-nc-tenant` header (the backend must log the tenant from the token, not the fake one);
> - a direct call to a backend host name (connection refused).
>
> A gatekeeper that nobody tests may be silently letting things through.

> 🔗 **Deep dive:** For a production-quality APIM inbound policy with identity, limits and usage counting, explained step by step, see [Agentic SDLC · Ch 9 · The enterprise playbook — APIM policy: identity, limits, metering and no passthrough](#agentic-enterprise/h-2-apim-policy-identity-limits-metering-and-no-passthrough).

**Defence in depth in the service.** Even with a gatekeeper, the backend must still protect itself:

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

Users sign in with their own company's identity system, and your app trusts the result. You then store no passwords for them.

> [!IMPORTANT]
> Your list of allowed customers and your claims mapping are security boundaries. Treat changes to them with care.

### The core mechanics

**In plain English:** **federated identity** means your application **does not check passwords**. It trusts one or more **identity providers** (IdPs): services whose job is to sign people in.

- A user signs in with an account they already have, such as their company account.
- The identity provider sends your application a signed **token** with **claims**: facts about the user, like their ID, organisation and roles.
- Your application checks the token's signature and content.
- Then it maps (translates) the claims to its own permissions.

Some terms, explained once:

- **Identity provider (IdP)** or **security token service (STS):** the service that signs users in and creates tokens. Here: **Microsoft Entra ID** for organisations, and **Microsoft Entra External ID** for external and partner users.
- **Claim:** one fact in a token. `tid` is the user's Entra tenant (their organisation). `oid` is the user's unique ID. `roles` are app roles.
- **Multi-tenant app:** an app registration that users from **any** Entra tenant can sign in to, after that tenant's admin agrees.
- **Home realm discovery:** finding which identity provider a user belongs to, usually from the domain of their email.
- **Issuer:** who created the token. You must check it, and check that you trust that organisation. Most multi-tenant bugs are here.

**The everyday analogy: passports at a border.** The country you visit does not give you an ID card. It trusts **passports** from other governments it has agreements with.

- The border officer checks the passport's seal (signature) and expiry date.
- The officer checks the issuing country (issuer), and that it is on the accepted list (tenant allowlist).
- A **visa** (app role) says what you may do while you are there.
- If your home country cancels your passport, it stops working everywhere.

"So we send our customers' passwords to somebody else?" Divya asks.

"No, we never see one again," Amit says. "Their company checks the password. We only look at the passport."

The algorithm, step by step:

1. **Register NexusCommerce as a multi-tenant app** in Entra ID, with **app roles** such as `Buyer.Purchaser` and `Buyer.Approver`.
2. **Add a buyer organisation.** Their admin agrees to (consents to) the app. This creates an enterprise application in *their* tenant. They give NexusCommerce's app roles to their own staff or groups. NexusCommerce saves the buyer's **tenant ID** with the buyer account. This list of accepted tenants is the **allowlist**.
3. **Sign in.** The user types their work email. Entra sends them to their organisation's sign-in page. *Their* password rules, MFA and device rules apply there.
4. **Receive a token** with `tid`, `oid` and `roles`.
5. **Check** the signature, issuer format, audience and expiry, **and that `tid` is a buyer we have added.**
6. **Map claims** to NexusCommerce ideas: `tid` → buyer account, `roles` → permissions, `oid` → a user record created at first sign-in (just-in-time provisioning).
7. **Check permission** for every request from those mapped claims.
8. **Let leaving staff be removed at the source.** When the buyer disables a former employee, new sign-ins fail.
9. **Offer a way for organisations with no IdP**, like Geeta's small paint company, through Entra External ID.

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

Not every buyer uses Entra ID, and some have no company IdP at all. NexusCommerce supports three paths into the same claims mapping:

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

*(Sign-in protocols and features are different between workforce (staff) tenants and External ID tenants, and they change over time. Before you promise a buyer anything, check the current Entra External ID docs for which IdPs and protocols your tenant type supports.)*

> **Aha!** The 37 former employees were not a password problem. They were an **ownership** problem: NexusCommerce held accounts and had no way to know they were out of date. With federation, the retailer's HR process disables the account in the retailer's own directory. NexusCommerce then refuses new sign-ins without being told.

> 🔗 **Deep dive:** To learn about tokens, audiences, scopes, app roles, on-behalf-of and the trusted subsystem model between services, see [Services · Ch 7 · Gateways, APIs and discovery — Who are you, and what may you do? Security across services](#services-gateways/h-who-are-you-and-what-may-you-do-security-across-services). This section only covers what is new: **the identities of many organisations, one app**.

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- **Business customers have their own directories** and expect their staff to use them (almost every large buyer).
- Customers demand that **their** MFA, password and device rules apply to your app.
- **Removing access must follow the customer's HR process**, not yours.
- You run **several applications** that should share one sign-in.
- An auditor asks, "who can access what, and how do you know they still work there?"

**When NOT to use it**: over-engineering traps:

- **A few internal users.** Put them in your own staff tenant. No federation is needed.
- **Machine-to-machine links.** Mary's ERP is not a person. Use the client credentials flow with a certificate, or workload identity federation where both sides support it. Do not give an ERP a "service user" with a password.
- **Building your own token service.** Creating and checking tokens safely is a full-time job. Use an IdP.
- **Thinking federation also decides permission.** A valid token proves *who* someone is, not *what* they may do in NexusCommerce.

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Accepting any tenant** | A multi-tenant API that checks the signature but not *which* organisation lets **anyone with any Entra tenant** call it | A clear allowlist of added `tid` values, checked in the service |
| **Delay in removing access** | Disabling a user stops new sign-ins. But an access token already given stays valid until it expires (often around an hour; check your settings). | Short token lifetimes for sensitive actions. Continuous Access Evaluation where the resource supports it. Extra checks (step-up) for high-value actions. |
| **IdP availability** | If Entra is down, nobody can sign in. It is a **shared global dependency**. | Accept this knowingly. Keep sessions alive through short problems. Write it in the [Chapter 11](#dp-geode-stamps) "arrows leaving a stamp" list. |
| **Claims mapping is a security boundary** | A bug in mapping `tid` to buyer account lets one company see another's prices | Do the mapping in one tested component. Test every mix of tenants. |
| **Mergers and several tenants** | A retailer buys a chain that has its own tenant: one buyer account, two `tid` values | The allowlist can map *many* tenant IDs to one buyer |
| **Support work moves** | "I can't sign in" now depends on the customer's IT department | A clear runbook for buyers' admins. Diagnostics that show which step failed. |
| **Too many roles** | Buyers invent their own group structures | A small, stable set of app roles. Let buyers map their groups to them. |

> **Boundary check:** federated identity answers **"who is this, and which organisation vouches for them?"** It stops there. "May this person approve an order above 50,000 for this buyer?" is still NexusCommerce's decision.

### Monolith vs distributed

| | A monolith with federated sign-in | Distributed services with federated tokens |
|---|---|---|
| **Sign-in** | OpenID Connect to Entra, then a **session cookie** | The client gets an **access token** for the API |
| **Where tokens are checked** | Once, at sign-in | At the gatekeeper **and** in every service |
| **Claims mapping** | In one place, inside the process | In a shared library or at the edge. Every service must agree. |
| **Calls between parts** | Method calls, so no tokens needed | Trusted subsystem (service identity plus the buyer ID as data) or on-behalf-of |
| **NexusCommerce today** | The back-office tool for suppliers | The buyer APIs |

### Azure and C# implementation

**The algorithm in simple words:**

1. Set up the API with **Microsoft.Identity.Web**, so it accepts tokens from organisation tenants.
2. Add an **allowlist check** after the token check: refuse any `tid` that is not an added buyer.
3. Add a **claims transformation** that turns `tid` into `nc_buyer` and `nc_tenant` claims. Then the rest of the code (including the stamp guard in [Chapter 11](#dp-geode-stamps)) never touches raw Entra claims.
4. Define **app roles** in the app registration, and authorisation **policies** that require them.
5. Create the user record at first sign-in (just-in-time provisioning), using `tid` + `oid` as the key.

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

*(This shows only the outline: check the Microsoft.Identity.Web docs for your version on multi-tenant issuer checks and chaining events. Cache `FindByEntraTenantAsync`, because it runs on every request.)*

**App roles in the app registration.** Each buyer's admin gives these to their own staff in their own tenant:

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

> **Watch out!** The most common multi-tenant mistake is to accept a token because the signature is valid and the issuer *looks like* Entra. Security researchers have reported in public real multi-tenant apps that let users from *any* organisation in. For example, a token from a flower shop that nobody here knows can have a perfect signature. Write the test: a token from a tenant that has not been added must get `401`.

> **Mini-challenge:** A store manager resigns, and the retailer's IT team disables her account at 09:00. At 09:20 she is still placing an order in NexusCommerce. Is federation broken? What would you change?

<details><summary>Answer</summary>

Federation is not broken. Disabling the account stopped any **new** sign-in at 09:00. But she already had an access token given before 09:00, and it stays valid until it expires. To make that window shorter:

- use short access token lifetimes and refresh often (the refresh fails once the account is disabled);
- turn on Continuous Access Evaluation where your resources support it;
- require a new sign-in (step-up) for high-value actions, like approving large orders.

Then tell the retailer the exact window in writing. Then it is a documented fact, not a surprise.

</details>

> 🔗 **Deep dive:** Every service checks tokens with Microsoft.Identity.Web, and calls other services with a managed identity. To see how, read [Services · Ch 7 — Tokens in every service](#services-gateways/h-tokens-in-every-service). For managed identities, see [Services · Ch 10 — Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

## Pattern: Health Endpoint Monitoring

A health endpoint is an address that tells others whether your service can do its job. The right checks depend on who is asking.

### The core mechanics

**In plain English:** **health endpoint monitoring** means each service has HTTP addresses that quickly answer one question. The question is: *"should you send me traffic, and if not, why?"*

Several things call these addresses on a schedule. These are platforms (Container Apps), load balancers, global routers (Front Door) and outside monitors. They act on the answers. They restart an instance, stop sending it traffic, or move traffic to another region.

The basics of liveness and readiness are already taught elsewhere on this site. (Liveness: is the process stuck? Readiness: can it serve requests now?) This section goes one level deeper. It covers the question that really caused NexusCommerce's 40-minute incident, and that most teams get wrong: **what should each endpoint check, and who should act on it?**

> 🔗 **Deep dive:** For liveness, readiness and startup probes, with the classic "database check in liveness" outage, see [Services · Ch 4 · Observability — Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness). For draining and slow start, see [System Design · Ch 2 · Load balancers — Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start). For a readiness check that does not remove every instance at once, see [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

**The everyday analogy: three levels of check in a hospital.**

- A nurse takes your **pulse** every few minutes: are you alive? That is liveness.
- Before you leave, someone checks you can **walk without help**: are you ready to go back to work? That is readiness.
- A **full blood test** tells a doctor everything. But nobody runs one every ten seconds, and visitors in the waiting room do not see it. That is a deep diagnostic check.

**The rule that solves the shared dependency problem.** Suppose every Orders replica's readiness check includes "can I reach the database?". Then a 20-second database problem makes **every** replica "not ready" at once. The load balancer has nowhere to send traffic. So a short problem becomes an outage. But if readiness does *not* check the database, a replica with a broken connection pool keeps getting traffic. That is exactly NexusCommerce's 02:10 incident.

The way out is one sentence:

> **A health check should fail only if the caller has somewhere better to send the traffic.**

- The **Container Apps platform** chooses between *replicas of the same service in the same region*. All replicas share the database. So a database failure gives it no better choice. Readiness therefore checks only what is **local to the replica**: its connection pool, thread pool, settings and warm-up.
- **Front Door** chooses between *regions* (and later, stamps). Another region has its own database. So the regional health endpoint **does** check the database, with a real canary (small test) read and write.
- **People and dashboards** want everything, including things that nothing can route around (LedgerPro, PayRail, TaxCalc). That is the **deep** endpoint, behind authentication.

"The database is gone, and readiness says that all is well?" Rohan asks.

"It says: this replica is well," Kiran answers. "Where would you send the traffic? The others have the same database."

The algorithm, step by step:

1. **Liveness** (`/health/live`): the process can answer at all. No dependencies, ever.
2. **Startup** (`/health/startup`): settings loaded, caches warmed, migrations checked. Other probes wait until this passes.
3. **Readiness** (`/health/ready`): this replica can serve right now. Local checks only: the connection pool is not used up, the thread pool is not starved (out of free threads), settings are present.
4. **Regional health** (`/health/region`): this *region* can do a real transaction. It does a test read and write on the real database and queue. The result is **cached for about 10 seconds**, so Front Door gets a quick answer.
5. **Deep diagnostic** (`/health/deep`): every dependency with its latency, including optional ones, reported as `Healthy`, `Degraded` or `Unhealthy`. Signed-in, internal only.
6. **Outside test monitoring:** a test from outside Azure regions that walks through a real user path, so you see what users see.
7. **Alert on trends**, not single failures. Also alert on the *difference* between what probes say and what users experience.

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

Here is the database problem that used to be an outage, shown again with the new design:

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

> **Aha!** Removing all replicas helps nobody. Removing a **region** helps, *if* you have another one. That is why the same database check is wrong in readiness and right in the regional endpoint.

Health is not just yes or no. So NexusCommerce tracks a state for each region with **hysteresis**: it needs several results in a row to change state. This stops flapping (quick switching back and forth). For example, one slow answer at 02:11 changes nothing, but three in a row do:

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

`Degraded` answers **200** to Front Door. Invoicing puts its LedgerPro calls in a queue and catches up later. ([Chapter 6](#dp-strangler-acl) covers the anti-corruption layer that makes this possible.) Only `Unhealthy` answers **503**.

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- Anything behind a **load balancer, orchestrator or global router** that decides where traffic goes.
- Routing across **several regions or stamps**, where a whole region or stamp should step aside.
- **SLA reports** that must show availability as users see it, not just "the process was running".
- Services that **start slowly** (filling caches, loading pricing rules) and should not get traffic too early.

**When NOT to use it**: over-engineering traps:

- **Deep checks in liveness.** Restarting a healthy process because a dependency is slow turns a small problem into an outage.
- **Checking dependencies that nobody can route around** in an endpoint that a router acts on. LedgerPro being down should not remove the region.
- **Calling paid outside APIs on every probe.** PayRail charges per call and limits your rate. A probe every 30 seconds from dozens of edge locations adds up.
- **Using health checks in place of monitoring data.** Real user error rates and response times (SLOs) are the truth. Probes are only a routing signal.

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Probe storms** | Front Door probes from many edge locations. A test write on each probe overloads the database. | Cache the regional result for \~10 seconds. Use `HEAD` where the router allows it. Keep the endpoint cheap. |
| **Information leaks** | A public deep endpoint tells attackers your dependencies and versions | Public endpoints return only a status code. Put deep detail behind sign-in on an internal path. |
| **Chain of health checks** | Service A's readiness checks B, B checks C, C checks A: one failure marks everything unhealthy | Readiness never calls another service's health endpoint |
| **When everything is unhealthy** | Routers behave differently: some fail open (send traffic anyway), some return errors | Know what your router does. Check the current docs for Front Door and Application Gateway. |
| **Flapping** | A dependency near the limit moves the region in and out of use again and again | Hysteresis, as in the state diagram above |
| **Health that lies** | `/` returned 200 from a fixed page, as in the 02:10 incident | Health endpoints use the real code path: real pools, real test transactions |

> **Boundary check:** a health endpoint tells a router **where not to send traffic**. It cannot fix anything. It cannot replace measuring what real users experienced.

### Monolith vs distributed

| | A monolith | Distributed services across regions |
|---|---|---|
| **Endpoints** | One `/health` that checks the process and the database | Live, ready and startup for each service. Regional and deep endpoints for each region. |
| **Who acts on it** | One load balancer | The platform for each replica, Front Door for each region, people for deep |
| **Dependency checks** | Fine: one database, one app | Must follow "fail only if the caller has somewhere better" |
| **Main risk** | Restart loops if the database is in liveness | Chains of health checks, probe storms, regions flapping |

### Azure and C# implementation

**The algorithm in simple words:**

1. Register health checks with **tags**: `live`, `ready`, `region`, `deep`.
2. Map one endpoint for each tag, each with its own filter (predicate).
3. Wrap the expensive test check in a **cache**, so many probes do not become database load.
4. Put the deep endpoint behind an **authorisation policy**, and keep it off the public route in APIM.
5. Set up **Container Apps probes** for live, ready and startup. Point **Front Door's** probe at the regional endpoint.
6. Add an **Application Insights standard test** for a view from outside.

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

*(This shows only the outline: `DisableHttpMetrics()` keeps probe traffic out of your request metrics in recent ASP.NET Core versions. Check that it exists in yours.)*

**Caching the expensive check, with hysteresis.** This wrapper runs the real test at most once every 10 seconds, however many edge locations are probing. It reports `Unhealthy` only after three failures in a row:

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

> **Watch out!** Give each health check its own **timeout**, shorter than the probe's timeout. If a test hangs for 30 seconds, the probe itself times out. The router treats a timeout as a failure. Then a slow database has removed a whole region.

**Container Apps probes.** *This shows only the outline.*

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

**Front Door's probe** points at `/health/region`, through a private APIM route used only for health. Use `probeRequestType: 'HEAD'` if your endpoint answers `HEAD` (Front Door's docs suggest it to reduce load). The origin group settings are the same as in [System Design · Ch 11 — Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes).

> **Production war story:** The first version of NexusCommerce's regional endpoint called LedgerPro "to be thorough". Front Door probed it from many edge locations. LedgerPro's licence allowed only a few sessions at the same time. Within an hour, LedgerPro was refusing invoices because the health probes had used up its sessions.
>
> Vivek found this in LedgerPro's own log. The fix was the rule above. LedgerPro moved to the deep endpoint and is reported as `Degraded`. The regional endpoint lost every dependency that Front Door cannot route around.

## Pattern: External Configuration Store

Settings live in one store outside your code, so you can change them without a new build. A change can still break things.

> [!CAUTION]
> Keep secrets in Key Vault and keep only references in settings. Treat any secret that was in source control as stolen.

### The core mechanics

**In plain English:** an **external configuration store** moves settings out of each application's deployment package into one **central, controlled store**.

- Applications read their settings from it at start-up, and **refresh** them while running.
- **Secrets** stay in a vault. The store only holds **references** (pointers) to them.
- Every change has a version and an audit record.
- Settings can be **labelled** by environment, region or stamp.

On Azure this is **Azure App Configuration** for settings and feature flags (on/off switches for features), with **Key Vault references** for secrets. Both are accessed with **managed identity**.

**The everyday analogy: the specials board and the safe.** A restaurant could print today's prices on every menu. But then every price change means printing every menu again (deploying every replica again). Instead there is one **specials board**. Change it once, and every waiter reads the same thing.

The board never shows the code to the safe. It says "till money: see the safe, drawer 3". Only the manager (the managed identity) can open the safe (Key Vault).

The algorithm, step by step:

1. **List and group** every setting: fixed at build time, per environment, per region or stamp, changeable while running, feature flag or **secret**.
2. **Name keys in levels** (`NexusCommerce:Pricing:MaxVolumeTiers`) and use **labels** for environment and stamp.
3. **Move secrets into Key Vault**. Store a Key Vault reference in App Configuration.
4. **Sign in with managed identity**. No connection strings, no access keys.
5. **Load at start-up and check**: required settings are there and make sense, or the app refuses to start.
6. **Refresh while running** with a **sentinel key** (one special key: when it changes, reload). Newer versions of the provider can watch all selected keys. Read settings through `IOptionsMonitor`, so the code sees new values.
7. **Change through a pipeline:** keep settings as code and review them in a pull request. The pipeline imports them and freezes them into a **snapshot** for each release. Then roll them out stamp by stamp.
8. **Plan for the store being down:** copies in other regions, a start-up timeout, and a saved last good value.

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

A change while running, such as Kiran lowering a tenant's throttling limit during an incident, moves like this:

```mermaid
sequenceDiagram
  participant OP as Kiran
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

> **Aha!** Rohan's 2 a.m. environment variable would have been a **sentinel change** in App Configuration. Everyone would see it. Every replica would get it. The store's history would record it with his name. It would be easy to undo in the morning. The fix for the incident was right. The *place* where it lived was wrong.

> 🔗 **Deep dive:** For Key Vault itself, see [Services · Ch 10 — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). It covers RBAC, soft delete, purge protection and rotation with two active passwords.
>
> For feature flags with App Configuration and Microsoft.FeatureManagement, see [Services · Ch 9 — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). It includes targeting and flag debt (old flags left behind).

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- **Many instances or services share settings**, and they must agree.
- Settings must **change without a new deployment**: limits, timeouts, kill switches (instant off switches), endpoints.
- Settings are different **per environment, region, stamp or tenant tier**.
- Auditors want to know **who changed what, and when**, and to see that secrets are not in code or pipelines.
- You need **feature flags** for gradual release.

**When NOT to use it**: over-engineering traps:

- **Fixed values** that never change between environments. Keep them in code.
- **One small app** where environment variables set by infrastructure as code are already well controlled.
- **Data that pretends to be settings**: tenant catalogues, price lists or lookups on each request. A configuration store is not a database. It has request limits and is not designed for that load.
- **Secret values.** Store references, not secrets.

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **A new shared dependency** | If the store cannot be reached at start-up, new replicas cannot start. During scale-out at peak time, that hurts. | Copies in other regions (check current App Configuration geo-replication support), a start-up timeout, and saved last good values for important keys |
| **Mixed versions during refresh** | For up to one refresh period, replicas use different values | Make settings safe to apply bit by bit. Never change two linked keys without a sentinel. |
| **Setting changes are deployments** | A bad value sent everywhere at once causes an outage, with none of the tests that code changes get | Checks in the pipeline and at start-up. Snapshots. Roll out to a canary label first, and stamp by stamp from year 4. |
| **Request limits** | Hundreds of replicas refreshing every second can reach the store's limits (check current quotas for your tier) | Refresh every 30 seconds or more. Use sentinel-based refresh. One provider instance per process. |
| **Code must be written for change** | `IOptions<T>` reads once, so a new value never reaches it | `IOptionsMonitor<T>` or `IOptionsSnapshot<T>` for anything that changes |
| **Secret rotation still needs a reload** | A Key Vault reference is read at load time | Set a secret refresh interval. Rotate with two valid passwords. |

"Then the new LedgerPro password goes in there too," Vivek says. "The store records every change."

"And every service that reads settings could read it," Kiran says. "We only write down which drawer of the safe it's in."

> **Boundary check:** an external configuration store holds **how the software should behave**. It does not hold **business data**. It does not hold **secrets**, only pointers to them.

### Monolith vs distributed

Look at the row "Consistency". There, the old monolith was better, and it costs you half a minute.

| | A monolith | Many services, replicas and stamps |
|---|---|---|
| **Where settings live** | `appsettings.json` plus environment variables | One store, read by everything |
| **Changing a value** | Edit, deploy again, restart | Edit in a pull request, import, refresh in seconds |
| **Consistency** | One process, one value | Replicas may disagree for one refresh period |
| **Secrets** | Often in the same file (that is finding F4) | In Key Vault, referenced from the store |
| **Audit** | Git history of a file, if you are lucky | The store's change history plus the pipeline's |

### Azure and C# implementation

**The algorithm in simple words:**

1. Create an App Configuration store with **local authentication disabled**. Give each service's managed identity the **App Configuration Data Reader** role.
2. Load keys **with no label** (shared defaults), then keys labelled with the **environment**, then with the **stamp**. Later ones replace earlier ones.
3. Resolve **Key Vault references** with the same managed identity.
4. Register a **sentinel** for refresh, and load **feature flags**.
5. Connect settings to **options classes**, check them at start-up, and read them through `IOptionsMonitor`.
6. In the pipeline, **import** settings from the repo and create a **snapshot** for each release.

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

*(This shows only the outline: method names such as `SetRefreshInterval` and `SetSecretRefreshInterval` are different between provider versions. Newer versions can watch all selected keys without a sentinel, and can load a named snapshot with `SelectSnapshot`. Check the docs for the version you install.)*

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

**The store, locked down.** *This shows only the outline: check the replica resource and whether it is available in your regions.*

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

**Settings as code in the pipeline.** Settings live in the repo next to the code that reads them. The pipeline imports them and records a snapshot for each release:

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

> **Watch out!** Changing the leaked LedgerPro password fixed today's risk. But **the old value stays in the repo history for ever**. Treat any secret that was ever in source control as stolen. Rotate it, move it to Key Vault, and turn on secret scanning, so the next one is caught before it is pushed. Rewriting history is optional. Rotating is not.

> **Mini-challenge:** By mistake, a pull request changes `NexusCommerce:Pricing:MaxVolumeTiers` from 6 to 60. `ValidateOnStart` would refuse 60. When the sentinel changes, do the running copies crash?

<details><summary>Answer</summary>

Not always, and that is the trap. `ValidateOnStart` runs when the app **starts**. When a running replica refreshes, the options system builds `PricingOptions` again from the new value and checks it then.

So the bad value shows up as an `OptionsValidationException` while the app runs. It appears in change callbacks or wherever code reads `CurrentValue`. (Exactly where depends on your versions, so test it.) Meanwhile any **new** replica refuses to start. In both cases, a bad value has reached production.

That is why NexusCommerce also checks settings **in the pipeline** before importing them. It releases settings to a **canary** label first (and, from year 4, stamp by stamp). It keeps the previous **snapshot** ready to restore. Checking inside the app is the last line of defence, not the first.

</details>

> 🔗 **Deep dive:** You can store rate limiter rules in App Configuration with a sentinel key. For a worked example, see [System Design · Case 1 · URL shortener and rate limiter — Rate limiter rules (Azure App Configuration)](#sd-case-url-shortener/h-rate-limiter-rules-azure-app-configuration). The Throttling pattern below reads its tenant limits in the same way.

## Pattern: Throttling

**Throttling** limits how much one caller can use. It stops one customer's heavy traffic from hurting the others.

### The core mechanics

**In plain English:** with **throttling**, the service controls **how much of its resources each consumer may use**. It also decides **what happens when a consumer goes over**: refuse the request, delay it, give a cheaper version, or move it to the back of the queue. A *consumer* can be a tenant, a client app, a user or an integration. The limits usually come from a plan or a contract.

People often mix up four terms. They are related, but they are not the same:

| Term | Whose protection | Scope | Typical action | NexusCommerce example |
|---|---|---|---|---|
| **Rate limiting** (the tool) | Yours | Requests per key in a time window | `429` with `Retry-After` | 400 requests per second per tenant at APIM |
| **Throttling** (the pattern) | Yours | A consumer's **share of resources**: rate, how many at once, cost | Refuse, delay, give less or give lower priority | Mary's ERP gets 60 price calculations at once, no more |
| **Load shedding** (dropping work) | Yours | The **whole system** is overloaded, even if each consumer is within its limit | Drop the least important work for everyone | Supplier analytics exports pause during a peak |
| **Rate Limiting pattern** (client side) | **Theirs** | You slow **your own** calls to stay under someone else's limit | Queue and smooth your outgoing calls | NexusCommerce never sends LedgerPro more than 20 calls per second |

> 🔗 **Deep dive:** For a detailed guide, see [System Design · Ch 8 · Rate limiting and fault tolerance — Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting). It covers the rate limiting algorithms (token bucket, leaky bucket, fixed and sliding windows). It also covers shared limits in Redis and the right response headers.
>
> For load shedding, see [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control). This section does not teach them again. It covers what is left: **tenant quotas** (allowed amounts), **limits based on cost** and **which action to take**.

**The everyday analogy: a water company.** Every house has a meter and an agreed supply.

- If one house opens every tap at once, *its* water pressure drops, not the whole street's (throttling).
- A factory with a huge but known need gets water **by tanker at night**, not from the pipes at noon (delaying).
- In a dry season, **everyone** is banned from using garden hoses, whatever their contract (load shedding).
- The water company is also careful not to take more from the reservoir (water store) than its operator allows (the client-side Rate Limiting pattern).

**Requests are not equal, so count cost, not calls.** Mary's ERP loop made 1,800 requests per second. The real damage came from what those requests *were*: contract-price calculations, each pricing hundreds of SKUs. A product lookup and a price calculation for 46,000 SKUs are both "one request". So NexusCommerce limits three things:

1. **Rate**: requests per second per tenant (cheap to check, catches loops).
2. **Concurrency**: requests running at the same time per tenant (catches slow, heavy calls that a rate limit lets through).
3. **Cost budget**: "price calculation units" per minute per tenant, where one unit is about 1,000 SKUs priced.

The algorithm, step by step:

1. **Find the consumer** from the checked token: the tenant (from the claims mapping in Federated Identity), the client app, and for people, the user.
2. **Look up the consumer's limits** for their plan: rate, concurrency and cost budget. The limits live in the external configuration store, so they change without a deployment.
3. **Check cheap limits early** (rate at the gateway), and exact limits later (concurrency and cost in the service).
4. **Choose the action** for the kind of work:
   - **Interactive and cheap:** refuse with `429` and an honest `Retry-After`.
   - **Bulk and can wait:** accept with `202 Accepted`, put it in a queue, and let the caller poll ([Chapter 10](#dp-claim-check-async)).
   - **Mostly reading:** give a slightly older cached answer and do not compute a new one (degrade).
   - **Background:** lower its priority, so interactive work goes first.
5. **Tell the consumer**: headers on every response, a dashboard for the tenant's admins, an email at 80% of the budget.
6. **Let autoscale catch up.** Throttling buys time while capacity grows. It does not replace capacity.
7. **Keep load shedding as the last resort**, for when everyone is within their limit but the total is still too much.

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

A tenant's limit has states. Each state means something for a person, not just a status code:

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

`UnderReview` is not a punishment. It alerts NexusCommerce's support team to call the tenant. A client that is throttled for 15 minutes without stopping almost always has a bug, just like Mary's retry loop.

**Mary's loop again, with throttling in place.** At 10:14 the ERP starts looping. APIM limits the chain to 400 requests per second. The service limits it to 60 price calculations at once.

The cost budget is used up within two minutes. The ERP gets `429`s. Every other buyer's p95 stays at 300 ms.

At 10:29 the tenant moves to `UnderReview`. Support calls Mary's integration team, and they find that their retry code ignores `Retry-After`.

> **Aha!** The throttle did not fix Mary's bug. It **kept it inside** Mary. That is the whole job: one consumer's problem stays that consumer's problem.

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- **Many tenants** share a system, and one tenant's load can affect others.
- **Plans and contracts** promise different capacity to different customers.
- **Expensive operations** have a cost that differs a lot between requests.
- **Autoscaling is slower** than a sudden burst: throttling holds things while new replicas start.
- **Integrations** (ERPs, scripts) can go wrong much faster than people.

**When NOT to use it**: over-engineering traps:

- **In place of capacity.** If real demand that the contract allows is often throttled, you have too little capacity or need isolation ([Chapter 11](#dp-geode-stamps)).
- **Limits per IP address used as tenant limits.** Mary's ERP used 40 IP addresses. A whole retailer's head office may share one. Limit by the identity in the token.
- **The same limit for every endpoint.** A lookup and a price calculation need different budgets.
- **Throttling calls between your own services** to "protect" them. Bulkheads and circuit breakers do that job ([Chapter 9](#dp-resilience)).

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Real peaks** | A tenant within contract still uses a large part of shared capacity (Chapter 11's Monday 09:00) | Isolation: split throughput or a dedicated stamp |
| **Counters in many places** | Limits counted per replica or per region drift apart. Counts across regions are approximate. | Gateway limits are approximate by design. Exact limits ("one approval per order") live in the business code. |
| **Retry storms** | Clients that ignore `Retry-After` keep hitting the gateway with refused calls | Limits at the edge as a safety net. Refused calls cost almost nothing. Tell the tenant. |
| **Changing limits while running** | A partitioned limiter is created once per key, so a new limit may not reach existing ones | Put the limit's version in the partition key, as in the code below |
| **Fairness against use** | Strict limits leave capacity unused at quiet times | Allow short bursts (token buckets) and a shared "spare" pool for quiet times |
| **Customer experience** | A `429` in the middle of a buyer's checkout feels like an outage | Give checkout an exception or higher priority. Throttle bulk and background work first. |

> **Boundary check:** throttling **protects the system from a consumer**. It cannot protect a consumer from **a system that is too small**. It also cannot make a real peak smaller.

### Monolith vs distributed

"Mary's limit is 60 price calculations at once," Amit says.

"In each copy of the program, or in all of them together?" Kiran asks. That question is the second row.

| | Inside one process | Across replicas, regions and a gateway |
|---|---|---|
| **Where the count is kept** | In memory, exact | Per replica (approximate), in Redis (shared), or at the gateway |
| **Concurrency limits** | One semaphore per tenant, exact | Per replica: total = limit per replica × replicas, so it changes as you scale |
| **Where the limit is defined** | In code or settings file | In the configuration store, read by both APIM and services |
| **Typical failure** | None worth mentioning | A limit that silently doubles when replicas double |

> **Watch out!** A concurrency limit of 60 per replica means **60 × replicas** in total. When autoscale goes from 4 to 12 replicas, Mary's real limit triples from 240 to 720. Either divide the tenant's limit by the replica count when you read it, or enforce it in a shared store.

### Azure and C# implementation

**The algorithm in simple words:**

1. At **APIM**, limit the **rate** per tenant (from the token) and the **quota** per subscription. Different APIM products have different limits for standard and enterprise plans.
2. In the **service**, limit **concurrency** per tenant with a partitioned limiter. Its limits come from App Configuration.
3. For **price calculations**, take **permits based on cost** (one per 1,000 SKUs) from a token bucket for each tenant.
4. Send **bulk imports** over 500 lines to a Service Bus queue with one session per tenant, and answer `202`.
5. Record a metric for every throttling decision, tagged with tenant and type of limit.

> 🔗 **Deep dive:** The four built-in ASP.NET Core limiters are walked through in [System Design · Ch 8 — Service: ASP.NET Core's four built-in limiters](#sd-resilience/h-service-asp-net-core-s-four-built-in-limiters). APIM rate and quota policies are in [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies). Limits shared across replicas with Redis are in [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis).

**The APIM fragment** that the gatekeeper policy above includes. *This shows only the outline.*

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

**Limits per tenant on concurrency and cost in the service**, read from App Configuration. The limit's **version** is part of the partition key. So a changed limit creates a new limiter and is not ignored:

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

*(This shows only the outline: the `System.Threading.RateLimiting` APIs are as in .NET 10. Check the `PartitionedRateLimiter.Create` overloads for your version. Clean up old partitions from earlier limit versions. Idle limiters are cheap, but do not let them grow for ever.)*

> **Watch out!** The degrade path above shows a **cached price for browsing only**. If you charge a buyer an old contract price because the pricing engine was busy, a throttling decision becomes a billing argument. Divya approved exactly which screens may show cached prices.

> 🔗 **Deep dive:** Sometimes Service Bus throttles *you*. To see throttling from that other side, read [Messaging · Ch 4 · Azure Service Bus — Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill). For a KQL query that shows who is being throttled, see [Agentic SDLC · Ch 9 — KQL: showback, throttling and an audit detection](#agentic-enterprise/h-7-kql-showback-throttling-and-an-audit-detection).

## Pattern: Quarantine

New files wait in a separate place until they're checked. Only checked files move to where the app can use them.

### The core mechanics

**In plain English:** anything from outside your trust boundary first goes into a **separate area that nothing trusted can read**. This may be an uploaded file, a third-party package, a container image or a data feed. This area is **quarantine**.

- There it is **checked**: for malware, and for the right file type, size and structure.
- Only if it passes is it **released** into the trusted area, where your services and other users can use it.
- If it fails, it stays separate for review or deletion.
- Every step is recorded.

Microsoft's catalogue describes Quarantine for outside **assets** that your system uses, such as packages and images. NexusCommerce's uploads follow the same idea. They are suppliers' catalogue CSVs, product images, price-list PDFs, and buyers' purchase order PDFs. Other people or other services will open all of them.

**The everyday analogy: a separate tank for new fish.** A fish keeper never puts a new fish straight into the main tank. It goes into a quarantine tank for a couple of weeks. If it is healthy, it is moved across. If it is sick, it never touches the main tank, and the other fish never meet it. The quarantine tank has its own net too: you never put the main tank's net into it.

The algorithm, step by step:

1. **Upload only to an incoming area.** The client gets a short-lived, **write-only** valet key for one blob path in an `incoming` container. Nothing else reads from `incoming`, not even your own services.
2. **Scan on arrival.** Malware scanning runs by itself when the blob is written.
3. **If "malicious" (harmful):** move the file to a locked **vault** that only the security team can read. Record it and raise an alert. Tell the uploader the file was rejected (without giving details that could help an attacker).
4. **If "no threats found": check the content.** The stated type matches the file's real signature (its first bytes, the magic bytes). The size matches. The CSV header matches the schema. Images open. PDFs are not encrypted.
5. **If "invalid but not harmful":** reject it with a helpful reason, so a supplier can fix the file.
6. **If "valid": release.** Copy the file to the **trusted** account and delete it from `incoming`. Mark the upload `Released`. Publish an event with a claim check that points to the trusted copy.
7. **If "no result in time":** fail closed. Scan again or send it for manual review. **Never** release by default.
8. **Consumers read only from the trusted area.** Role assignments enforce this, not just habit.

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

The Azure flow, from start to end:

```mermaid
flowchart LR
  SUP["Supplier portal<br/>Geeta's catalogue CSV"] -->|"valet key, write only"| IN["Blob Storage ingest<br/>incoming container"]
  IN --> DEF["Defender for Storage<br/>malware scan on upload"]
  DEF --> EG["Event Grid<br/>scan result topic"]
  EG --> FN["Azure Functions<br/>release or quarantine"]
  FN -->|"clean and valid"| CLEAN["Blob Storage trusted<br/>clean container"]
  FN -->|"malicious"| VAULT["Blob Storage vault<br/>security team only"]
  FN -->|"UploadReleased with a claim check"| SB["Service Bus<br/>catalogue import queue"]
  SB --> IMP["Container Apps<br/>catalogue importer"]
  IMP -->|"reads only here"| CLEAN
```

> **Aha!** The tester's antivirus test file reached other buyers because **"uploaded" and "usable" were the same place**. Quarantine mostly means making them two places. Between them is a one-way door that only the release function can open.

> 🔗 **Deep dive:** The valet key is a user delegation SAS that lets a client upload straight to Blob Storage. It and the claim check are in this track's [Chapter 10](#dp-claim-check-async). To create the SAS in C#, see [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c). For upload design trade-offs, see [Uploads](#sd-data-pipelines/h-uploads).

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- Files you do not trust will be **opened by other people** (buyers downloading suppliers' PDFs) or **read by your services** (catalogue CSV import).
- A customer's security team or a regulator asks how uploads are **checked before use**.
- You use **items from third parties**: container images, NuGet packages, data feeds. The same pattern applies: pull them into a quarantine registry or feed, scan, then promote them.
- Files are so large that scanning **inside** an API request would block threads.

**When NOT to use it**: over-engineering traps:

- **Small structured data** (a JSON order) that the gatekeeper checks by schema and that is never saved as a file. Checking it in the request is enough.
- **Files that only the uploader ever reads back**, never parsed (read by code) and never shown to anyone else. Scanning still makes sense, but a full release process may be more than you need. (Be honest about "never": NexusCommerce's PO PDFs turned out to be read by Vivek's LedgerPro integration.)
- **As your only defence against malware.** Protection on users' devices and safe display in the browser still matter.

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Latency** | Scanning takes seconds to minutes, but users expect an instant "done" | The screen shows "Checking your file…" and polls for status. A catalogue import was never instant anyway. |
| **Scanners miss things** | Scanning for known signatures cannot catch everything new | Several layers of defence: check content, re-encode images, and never run or show uploads on the server without a sandbox (safe closed area) |
| **Scanner limits** | Limits on file size and archive depth, and password-protected archives that cannot be opened (check Defender for Storage's current limits) | Reject encrypted archives by rule. Keep the upload size limit below the scanner's limit. |
| **Cost** | Scanning is usually billed by the amount of data scanned (check current pricing) | Limit uploads. Remove duplicates by hash. Do not scan released files again. |
| **False alarms** | A supplier's real spreadsheet with macros is flagged | A written release process that needs two people, with an audit record |
| **Race conditions** | A consumer reads `incoming` before the scan ends | Consumers have **no role** on the incoming account. The only way to them is the release event. |
| **Slowly starting to allow** | "Scan results are slow today, let's release anyway" | In code, no result means `NeedsReview`, never `Released` |

"Our suppliers have to wait now," Divya says. "They won't like it."

"A few minutes," Rahul says. "Before, the test virus didn't have to wait at all."

> **Boundary check:** quarantine guarantees that **nothing unchecked is used**. It cannot guarantee that **everything checked is safe**. Treat released files as *less* risky, not *without risk*. For example, a clean file can still have the wrong prices in it.

### Monolith vs distributed

| | Inline in the monolith | A quarantine pipeline |
|---|---|---|
| **Where scanning happens** | Inside the upload request, with a scanning library in your process | In a separate service, started by an event |
| **Effect on the API** | Threads are blocked for the whole scan. Big files time out. | The API only creates a valet key. Uploads never touch it. |
| **What attackers can reach** | A parser or scanner bug runs **inside** the process that holds your secrets | Bugs run in a separate function that can only reach the incoming and trusted containers |
| **Untrusted and trusted data** | Often the same folder or container | Separate accounts with separate role assignments |
| **Audit** | Some log lines, if any | A state machine (list of states) for each upload, with a time for every change |

### Azure and C# implementation

**The algorithm in simple words:**

1. Create three storage accounts: **ingest** (`incoming`), **trusted** (`clean`) and **vault** (`quarantine`). Give each identity the smallest possible role on each.
2. Turn on **Defender for Storage malware scanning on upload** for the ingest account. Send scan results to an **Event Grid** topic. *(Feature names, result formats and limits change. Check the current Defender for Storage docs.)*
3. Subscribe an **Azure Functions** (isolated worker) function to the scan results.
4. The function moves harmful files to the vault and checks clean files. It copies valid files to the trusted account, deletes the incoming copy, updates the upload record and publishes `UploadReleased` to Service Bus.
5. A **timer function** sends uploads stuck in `Scanning` for more than 30 minutes to `NeedsReview`.

> **Why a function, and not a Container Apps job?** Each scan result is one small event: check the file, move it, write the new state. Functions brings the trigger for Event Grid and the timer, so there's no listener to write. A job runs any container, but you'd build and patch an image for a few lines of code. **I'd change when** you add your own scanner with special system packages, or files need more than 4,096 MB of memory. [Duel in detail](#why-functions/h-functions-or-a-container-apps-job)

**Turning on scanning for the incoming account.** *This shows only the outline. The resource type, API version and property names here follow the published template. But they change between versions. Check the current docs.*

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

> **Watch out!** A monthly scanning **cap** (maximum) protects your bill. But when it is reached, new uploads are no longer scanned. Your release function must treat "no scan result" as **not clean**. If not, the cap silently becomes a hole. Set an alert well before the cap.

**The function that releases or quarantines.** *This shows only the outline: check the format of the scan result event in the current docs. The field names below are only examples.*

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

**Checking content: trust the bytes, not the name.** A file called `prices.pdf` is whatever its first bytes say it is:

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

**Lock the doors with roles, not just with agreed habits:**

| Identity | Ingest account | Trusted account | Vault account |
|---|---|---|---|
| Supplier and buyer clients | Write-only SAS for one blob path, valid for minutes | None | None |
| Upload API (creates SAS) | Permission to create a user delegation SAS | None | None |
| Release function | Read and delete | Write | Write |
| Catalogue importer, download API | **None** | Read | **None** |
| Security team | Read (investigations) | Read | Read |

> **Try this yourself:** In a test environment, upload the standard antivirus test file (the EICAR test string, which is harmless by design) through the supplier portal. Then check these:
>
> - the upload record ends in `Quarantined`;
> - the file is in the vault and *not* in `incoming` or `clean`;
> - no `UploadReleased` message was published;
> - an alert was raised;
> - the catalogue importer's identity gets `403` if it tries to read the vault.
>
> That is the evidence pack for finding F3.

> **Production war story:** In the first week after go-live, a large supplier's catalogue images stayed in `Scanning` for 40 minutes. The Event Grid subscription for scan results had **no dead-letter destination** (a place for undelivered events) **and a short retry policy**. Nobody had noticed. The function was down during a deployment, Event Grid gave up, and the uploads waited for ever.
>
> The 30-minute timer function sent them to `NeedsReview`, so nothing unsafe was released. That is exactly what fail-closed is for. Rahul added a dead-letter container to the subscription and a replay job. The timer function's alert became a tile on the dashboard.

## Encrypt many records without calling the vault each time

A key service such as Azure Key Vault has **limits** on how many operations it accepts in a period. If you call it for every record, you add delay and you'll be **throttled** (told to slow down). Check the current limits.

Think of a bank vault with the master key inside. You don't walk there for every letter. You take out a working key, use it for a while, and put it away.

This is **envelope encryption**:

1. Your app creates a **data key** and encrypts records with it, inside the app.
2. The vault **wraps** (encrypts) the data key with a master key that never leaves the vault.
3. You store the wrapped key next to the data.
4. To read, you ask the vault to unwrap it once, and keep it in memory for a short time.

For illustration: 10,000 reads that share one data key need one unwrap call during the cache time, not 10,000.

The cache time is a trade-off.

| Longer | Shorter |
|---|---|
| Fewer vault calls, survives a short outage | Removing access takes effect sooner |

Keep the plain key only in memory. Never log it or write it to disk. Use a tested library, not your own encryption code.

Choose how many records share a key. With one data key per customer, destroying every copy of that key, backups too, makes only that customer's data unreadable.

**Also check** that many replicas don't all ask at the same second after a restart. Retry with growing, random waits.

## How these patterns combine

Each pattern closed one finding. For the board, they were six projects. For a request or a file, they are one walk with several doors. Here are a buyer's API call and a supplier's upload, side by side:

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

How the six patterns depend on each other:

| Combination | How it works at NexusCommerce | The seam to watch |
|---|---|---|
| **Gatekeeper + Federated Identity** | APIM checks the token's signature, audience and expiry. The service checks the tenant allowlist and maps claims. | Two places check tokens. Both must reject the same bad tokens, so they share a set of tests. |
| **Gatekeeper + Throttling** | Rate limits per tenant live in the gatekeeper. Concurrency and cost budgets live in the service. | Gateway limits are approximate across regions. Exact rules live in the business code. |
| **Federated Identity + Throttling** | Throttling uses the **tenant from the token** as its key, never an IP address or a client header | If the claims mapping is wrong, throttling punishes the wrong tenant |
| **External Configuration + Throttling** | Tenant limits live in App Configuration and refresh in 30 seconds | A typing mistake in a limit is a change to production: check it in the pipeline |
| **External Configuration + Health** | `ConfigurationLoadedCheck` keeps a replica out of use until its settings and secrets are loaded | If App Configuration is down at start-up, new replicas stay "not ready". That is correct, but plan for it during scale-out. |
| **Health + Gatekeeper** | Front Door probes reach the regional endpoint through a route used only for health. The deep endpoint is never public. | A probe route that skips the gatekeeper's checks must show only a status code |
| **Quarantine + Gatekeeper** | Large files go around the gatekeeper on purpose (valet key) and go to quarantine | Never let "uploads skip the gatekeeper" become "uploads skip checking" |
| **Quarantine + Claim check** ([Chapter 10](#dp-claim-check-async)) | The `UploadReleased` message *is* a claim check, and it only points to the trusted copy | A claim check that points to `incoming` would go around the whole pattern |
| **Gatekeeper + API gateway** ([Chapter 7](#dp-gateway-bff)) | The same APIM instance does routing, aggregation and offloading, *and* is the security boundary | Keep the two jobs separate in policy files and reviews. A routing change must not weaken a security check. |
| **Health + Circuit breaker** ([Chapter 9](#dp-resilience)) | An open circuit to an *optional* dependency makes the deep endpoint `Degraded`, never readiness `Unhealthy` | If breakers feed readiness, replicas are removed for a problem they cannot fix |
| **External Configuration + Sidecar** ([Chapter 8](#dp-sidecar-ambassador)) | Services in other languages read settings and secrets through Dapr's configuration and secrets building blocks, not the .NET provider | Two ways into one store must use the same labels and identities |
| **All six + Stamps** ([Chapter 11](#dp-geode-stamps)) | In year 4, each stamp reads its own settings label and has its own health endpoint. The gatekeeper and identity provider stay global. | These become the shared global services that Chapter 11 must protect |

> **Aha!** See how trust moves through the six:
>
> - the **gatekeeper** decides who gets in;
> - **federated identity** tells it who they are;
> - **throttling** decides how much they get;
> - **quarantine** decides which of their files are safe;
> - **configuration** tells everything how to behave;
> - **health** tells the routers what really works.
>
> Remove any one, and the others have a blind spot (something they cannot see).

Where would you start with only one week? This is how NexusCommerce judged effort and lower audit risk during the six weeks:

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
  Week 6 : Retest by the retailer's testers : Evidence folder handed to Seema, contract signed
```

## Production guardrails

"Don't tell me that you have it," the retailer's head of security says. "Show me that it works." So every box needs a piece of evidence, for example a test result from this week.

**Gatekeeper**

- [ ] No backend has public ingress. An Azure Policy blocks new public addresses on Container Apps environments and data stores.
- [ ] APIM refuses traffic without your Front Door's ID header, even when origins are private.
- [ ] The gatekeeper has **no** role on data stores or secret stores beyond what forwarding needs.
- [ ] New WAF rules start in Detection mode. Exclusions are per field, written down and reviewed.
- [ ] A set of gatekeeper tests (no token, wrong audience, too large body, fake headers, direct backend call) runs after every policy release.
- [ ] Error responses never contain stack traces, SQL or internal host names.

**Federated Identity**

- [ ] The tenant allowlist is enforced in every service, and a test proves that a tenant not added gets `401`.
- [ ] Claims mapping lives in one shared, tested component.
- [ ] App roles are few and stable. Buyers map their own groups to them.
- [ ] Integrations use client credentials with certificates or workload identity federation, never user accounts.
- [ ] The time it takes to remove access (token lifetime) is written down and agreed with large customers.

**Health Endpoint Monitoring**

- [ ] Liveness checks only the process. Readiness checks only what is local to the replica.
- [ ] The regional endpoint checks dependencies with a cached test transaction and hysteresis.
- [ ] Optional dependencies report `Degraded`, never `Unhealthy`, to routers.
- [ ] The deep endpoint needs sign-in and is never routed publicly.
- [ ] Every health check has a timeout shorter than its probe's timeout.

**External Configuration Store**

- [ ] No secrets in source control, pipeline variables or App Configuration values. Secret scanning is on.
- [ ] App Configuration has local authentication disabled. Services use managed identity with read-only roles.
- [ ] Settings are checked in the pipeline and at start-up. Changing settings are read through `IOptionsMonitor`.
- [ ] Every release has a settings snapshot. Rollback means restoring a snapshot.
- [ ] Setting changes go to a canary label first.

**Throttling**

- [ ] Limits use the tenant from the token as the key, not IP addresses.
- [ ] Rate, concurrency and cost are limited separately for expensive operations.
- [ ] Every `429` has `Retry-After`, and every throttling decision records a metric tagged by tenant.
- [ ] Checkout and payment callbacks come before bulk and background work.
- [ ] Limits per replica take the number of replicas into account.

**Quarantine**

- [ ] Uploads arrive only in an incoming account that no consumer can read.
- [ ] No scan result means not released. A timer moves stuck uploads to review.
- [ ] Content checks look at real file signatures, sizes and schemas.
- [ ] Encrypted archives are rejected by rule.
- [ ] Releasing a false alarm needs two people and leaves an audit record.
- [ ] The Event Grid subscription has a dead-letter destination and an alert on how many messages are in it.

## War stories

A good rule can be walked around, sent out too fast, or simply too strict. Here is one story for each.

> **Production war story: the "temporary" debug entry.** Four months after the audit, Azure Policy flagged a Container Apps app with public ingress. An engineer had turned it on for the invoicing service "for ten minutes" to debug a LedgerPro callback, and forgot.
>
> The gatekeeper was fine, but the invoicing service could be reached around it. The policy ran in **audit** mode, so it only reported and did not stop anything. Kiran changed the policy to **deny** for production subscriptions. She also added a written, time-limited way to debug callbacks through APIM.

> **Production war story: settings are code that skips the tests.** Some large internet companies have had well-known outages. Their own public reviews traced them to a **settings change sent everywhere at once**, not to a code release.
>
> The same story repeats. The change looked small. It skipped the step-by-step rollout that code goes through. It reached every server within seconds. NexusCommerce changed its habits as well as its tools: settings go through a pull request, a pipeline check, a snapshot and a canary label, just like code.

> **Production war story: the WAF that blocked the timber.** On the day the WAF moved to Prevention mode, a timber supplier's catalogue update failed for every product. Their descriptions had phrases like "select grade" and "drop 1 per pack". The managed SQL injection rules matched them.
>
> Kiran's team had planned for this. The WAF logs showed exactly which rule and which JSON field. One exclusion for that field went out within the hour. The lesson they wrote down: **detection mode first, real traffic in the logs, then prevention**. Your users' real data is stranger than any attacker's test text.

## Interview corner

Practise these interview questions. Give your own answer first.

**1. What's the difference between an API gateway and a gatekeeper?**
An API gateway is about **routing, aggregation and offloading** (Chapter 7). A gatekeeper is about a **security boundary**: a separate, strongly protected server in its own trust zone. It checks and cleans requests and has no access to data. APIM can do both jobs. But it only works as a gatekeeper if the backends cannot be reached except through it.

**2. Your multi-tenant API uses Microsoft.Identity.Web and accepts tokens from "organizations". What's the risk?**
The library checks that the token is a validly signed Entra token with a well-formed issuer. It does not check that the organisation is one of *your* customers. Without a clear allowlist of tenant IDs, anyone with any Entra tenant can call the API. Add the check after token validation and map `tid` to your own buyer account. Test it with a token from a tenant you have not added.

**3. Should a readiness probe check the database?**
Only in the sense of "is *my* connection pool healthy". Suppose every replica's readiness fails when the shared database has a short problem. Then the platform removes every replica and has nowhere to send traffic. Check shared dependencies where the caller has another choice: a regional health endpoint that lets Front Door move traffic to another region.

**4. Throttling, rate limiting and load shedding: what's the difference?**
Rate limiting is a tool: counting requests per key per time window. Throttling is the pattern of controlling each consumer's share of resources (rate, concurrency, cost). When they go over, it chooses an action: refuse, delay, give less or lower the priority. Load shedding covers the whole system. When total demand is more than capacity, drop the least important work, whoever sent it.

**5. How do you make sure an uploaded file is never used before it's scanned?**
Make "uploaded" and "usable" two different places. Clients upload with a write-only valet key into an incoming account that no consumer can read. A release function moves files to a trusted account only after a clean scan and a content check. It publishes a claim check to the trusted copy. No scan result means not released.

There are more questions at every level: [Junior and mid-level](#dp-interview-junior), [Senior](#dp-interview-senior) and [Principal and architect](#dp-interview-principal). Here are related questions elsewhere. See [Services · Junior — Q6 on liveness vs readiness](#services-interview-junior/h-q6-what-are-health-checks-and-what-s-the-difference-between-liveness-and-readiness) and [Q18 on managed identity](#services-interview-junior/h-q18-managed-identity-vs-connection-string-with-a-password-why-prefer-managed-identity). Also see [Services · Senior — Q34 on rate limiting a public API](#services-interview-senior/h-q34-design-rate-limiting-for-a-public-api) and [System Design · Tier 2 — Q37 on large file uploads](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas).

## Key takeaways

- **A gatekeeper is about separation, not just checking.** It holds no data and no secrets, and backends accept traffic only from it.
- **Check at the gate and again in the service.** The gatekeeper is the first line, never the only one.
- **Federation moves passwords and removal of leavers to the customer.** Your job is the allowlist and the claims mapping, and both are security boundaries.
- **A health check should fail only if the caller has somewhere better to send the traffic.** Use local checks for readiness. Use dependency checks for the region. Show everything to people.
- **Settings are code that skips the tests**, unless you give them a pipeline, checks, snapshots and a canary.
- **Secrets live in Key Vault, and settings hold references.** Treat anything that was ever in source control as stolen.
- **Throttle on cost and concurrency, not just request counts**, and use the tenant from the token for every limit.
- **Throttling keeps a tenant's problem inside that tenant.** It cannot make a real peak smaller. That needs isolation.
- **Quarantine makes "uploaded" and "usable" two different places**, with a one-way door that fails closed.
- **Evidence is part of the work.** Every pattern here should produce a test or a log that an auditor can read.

## Check your knowledge

**1. A service's own database check fails in every region. Should the region be marked unhealthy?**

<details><summary>Show answer</summary>

A health check should fail only if the caller has somewhere better to send traffic. If every region has the same fault, moving traffic doesn't help.

</details>

**2. The gatekeeper already checked the request. Can the service skip its own checks?**

<details><summary>Show answer</summary>

No. The gatekeeper is the first line, never the only one. Check again in the service.

</details>

**3. Can throttling make a real traffic peak smaller?**

<details><summary>Show answer</summary>

No. It keeps one tenant's problem inside that tenant. A real peak needs isolation.

</details>

## Next steps

- [Geode, deployment stamps and multi-region active-active](#dp-geode-stamps)
- [API gateway, BFF, aggregation and offloading](#dp-gateway-bff)
- [The architect's pattern selection matrix](#dp-selection-matrix)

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
