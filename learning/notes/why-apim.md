---
title: Ch 6 · API Management
track: Why This Service?
date: 2026-12-25
summary: When an API gateway earns its place, and when it only adds a hop. API Management against Application Gateway, Front Door, YARP and no gateway at all, with tiers, policies and their order, keys and tokens, rate limit and quota, versions, regions, private backends and Amazon API Gateway.
---

An API gateway stands between callers and your APIs. That sounds simple, and still it's one of the topics where interviewers ask the most "why not...?" questions. This page shows what Azure API Management does well, what others do better, and which numbers decide.

## Learning objectives

After reading this page, you'll be able to:

- Say in two sentences why a gateway exists, and when you don't need one
- Separate API Management, Application Gateway, Front Door and YARP by their job
- Put policies into the right order and explain what happens when the order is wrong
- Tell rate limit, quota, key and token apart
- Protect a slow or private backend, and use 202 with a queue for heavy work
- Choose a tier with the facts that matter: network, regions, units, cache

## In short

**The choice:** use **Azure API Management** (APIM) when other people or many teams call your APIs, and you need the same rules for all: who may call, how often, which version, and who did what.

**Not when:** don't use it for one website with one backend, for calls between services in the same cluster, or only to spread traffic.

APIM is a rule keeper for APIs, not a load balancer and not a place for business logic. Application Gateway and Front Door move web traffic and stop web attacks. APIM knows *callers, products, limits and versions*. In a larger system, they often stand one behind the other, and each has its own job.

## The story

Saturday, 19:40, Mango Basket. Three partners use the order API: a cooking app, an office pantry service and a hotel group. Suresh is on call and calls Rohan.

"The shop is slow. The database is at 95%."

Rohan opens the logs. "We have 900 requests a second for product prices. But the shop has only 300."

"And the rest?"

"From about fifty addresses of one cloud provider." Rohan searches for some minutes. "I think it's the cooking app. Or the hotel group. They all use the same key."

"Then block the key," says Suresh.

"Then all three are out. The hotel group orders breakfast for tomorrow at eight."

Kavita joins the call. "What would you like to have right now, Rohan?"

"A name on each request. A limit for each partner. And a switch for one of them."

"How long to build this into the order API?"

"Two days. And then also into the stock API, the delivery API..." Rohan stops. "Six APIs."

Ritu, the platform engineer, says what everybody thinks. "We already pay for an Application Gateway in front. It has a firewall and routing. Why not simply use that one?"

Nobody has a good answer at 19:52. The cooking app sends its next 900 requests.

## What it is

**API Management** is a managed service with three parts. The **gateway** receives each call and applies your rules. The **management plane** is where you define APIs and rules. The **developer portal** is a website where partners read the documentation, try an API and get a key.

Think of the reception of a large office building. Visitors show a badge, get directions and sign the book. The departments behind can move to other rooms, and the visitors notice nothing.

The comparison stops fitting when it gets full. A reception with ten desks shares one visitor book. The APIM gateway in each region counts for itself. So a limit of 100 can let a few more pass.

```mermaid
flowchart TB
  P["Partners<br/>cooking app, hotels"] --> F["Front Door with WAF<br/>global entry, web attacks"]
  S["Shop website"] --> F
  F -->|"/partner"| A["API Management<br/>token, limit, version, log"]
  F -->|"everything else"| B["Shop web server"]
  A --> O["Order API, private"]
  A --> T["Stock API, private"]
  A -->|"heavy work, answer 202"| Q["Service Bus queue"]
  B --> O
```

The shop website doesn't go through APIM here. It has one own backend, and an extra hop would bring nothing.

## Words you need

| Word | Simple meaning |
|---|---|
| Policy | A small rule in XML that runs on a request or an answer |
| Inbound, backend, outbound, on-error | The four places where a policy can run |
| Scope | Where a policy belongs: all APIs, a product, one API or one operation |
| Product | A package of APIs with rules, for example "Partner Basic" |
| Subscription key | A string that names the caller of a product. Not an Azure subscription |
| Rate limit | A short-term limit, for example 100 calls in 60 seconds |
| Quota | A long-term amount, for example 1 million calls a month |
| Version | A new contract next to the old one, for example `/v2` |
| Revision | A test copy of the same contract, before you publish it |
| Backend | A saved target with address, sign-in, pool and circuit breaker |
| Circuit breaker | Stops calls to a sick service for some time |
| Unit | A block of gateway capacity that you add or remove |
| VNet injection | The gateway itself lives inside your private network |

## The parts and settings

The tier is the most important choice, because it decides network, regions and limits. Values are as of December 2026 and they change, so check the feature table again.

| Tier | Private backends | Fully inside a VNet | Several regions | Most units | Built-in cache |
|---|---|---|---|---|---|
| Consumption | No | No | No | Automatic | None |
| Developer (no SLA) | Yes | Yes | No | 1 | 10 MB |
| Basic v2 | No | No | No | 10 | 250 MB |
| Standard v2 | Yes | No | No | 10 | 1 GB |
| Premium v2 | Yes | Yes | No | 30 | 5 GB |
| Premium (classic) | Yes | Yes | **Yes** | 12 for each region | 5 GB |

The row at the bottom surprises many people. Several regions in *one* instance exist only in the classic Premium tier.

These are the other settings that matter.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Tier | See above | Standard v2: private backends, zones, partners come from the internet |
| Units | Capacity | Two at least, more after a load test with our own policies |
| Products | Packages for partners | "Basic" with a low limit, "Premium" with approval by a person |
| Token check | `validate-jwt` or `validate-azure-ad-token` | On the API level, so no operation is forgotten |
| Backend timeout | Default is 300 seconds. Above 240 seconds isn't reliable | 5 seconds for reads. Long work gets 202 |
| Sign-in to the backend | Managed identity or a certificate | Managed identity, no stored password |
| Diagnostics | Logs to Application Insights | A sample of good calls, all errors, no tokens and no bodies |

### Policies and their order

A policy is one rule. The gateway runs the rules from top to bottom in four sections.

| Section | When it runs | Typical rules |
|---|---|---|
| inbound | Before the call leaves | Check token, limit, cache lookup, change address |
| backend | Around the call itself | Timeout, retry |
| outbound | On the way back | Remove headers, store in cache, change format |
| on-error | When something fails | A clean error with a request number, a log |

This example is the partner API of Mango Basket.

```xml
<policies>
  <inbound>
    <base />
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401"
                  output-token-variable-name="jwt">
      <openid-config url="https://login.microsoftonline.com/{tenant}/v2.0/.well-known/openid-configuration" />
      <audiences><audience>{client-id-of-our-API}</audience></audiences>
    </validate-jwt>
    <rate-limit-by-key calls="100" renewal-period="60"
        counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("azp", "none"))" />
    <set-header name="X-Partner-Id" exists-action="override">
      <value>@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("azp", "none"))</value>
    </set-header>
    <authentication-managed-identity resource="api://mango-orders" />
    <set-backend-service backend-id="orders" />
  </inbound>
  <backend><forward-request timeout="5" /></backend>
  <outbound>
    <base />
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
  <on-error><base /></on-error>
</policies>
```

The last lines replace the partner's token with the token of the gateway. So the order API needs the header `X-Partner-Id` to know whose order it may show. It trusts this header only because it accepts nobody except the gateway.

`<base />` means "now run the rules of the wider scope". The scopes go from all APIs to product, API and operation. If somebody forgets `<base />`, the company-wide rules silently don't run. A test should catch this.

The order isn't a matter of taste:

1. **Token first.** The next rules use the name of the caller.
2. **Limit second.** A refused call costs little.
3. **Cache lookup only after the token check.** If the lookup comes first, a stranger gets the cached answer of somebody else.
4. **Expensive work last,** such as changing a big body or calling another service.

> **Mini-challenge:** a team puts `cache-lookup` in the first line "for speed" and `validate-jwt` in the second. They also allowed caching for requests with a token. What can happen on Monday morning?

<details><summary>Answer</summary>

A partner with a valid token fills the cache. Then somebody without any token asks for the same address and gets the answer from the cache.

The token check never runs, because a cache hit skips the rest of the inbound rules. Repair: check the token first. And if answers differ by partner, the partner must be a part of the cache key.

</details>

### Key or token?

A **subscription key** answers "Which partner program is this?". A **token** answers "Who is it, really, and what may they do?".

Should subscription keys replace OAuth and JWT? No. A key is a fixed string. It has no end date by itself, no user and no list of rights. Anybody who copies it can use it. A token lives for about an hour and says who, for which API and with which scope.

Keys are still useful: for the choice of the product, for counting and for a partner's first test. Use both for partners: the token for security, the key for the contract.

### Rate limit, quota, throttling

| | Rate limit | Quota | Throttling |
|---|---|---|---|
| Question | How fast? | How much in total? | How much can we handle now? |
| Example | 100 calls in 60 seconds | 1 million calls a month | Slow down or refuse when the backend is full |
| Answer to the caller | 429 | 403 | 429 or 503 |
| Protects | The system | The contract | The system |

In daily speech, people mix rate limiting and throttling. A clear difference: rate limiting is a fixed rule for each caller. Throttling reacts to the load of the whole system.

The count isn't exact. Microsoft says that rate limiting is never completely accurate, and each regional gateway counts alone. So never write an invoice from it.

### Version or revision?

A **revision** is for changes that break nobody. You test revision 3 with a special address (`;rev=3`), make it current, and go back if it fails. A **version** is for changes that break a caller, for example a renamed field. Then `/v1` and `/v2` live side by side.

How do you migrate from V1 to V2? Publish V2. Measure who still calls V1. Send the list to the partners with a date. Add a warning header to V1. Then give errors for one hour on a test day, and only then switch it off.

### Products and the developer portal

A **product** puts APIs, limits and terms into one package. The cooking app subscribes to "Basic", the hotel group to "Premium". On the **developer portal**, partners find documentation, a test console and their keys, without an email to Rohan.

## The screens you should know

You'll be asked to picture three pages: the policy editor of an API, the product with its subscriptions, and the test tab with a trace.
<!-- shots:start -->

**API Management.** Create API Management service form with the pricing tier.

<img src="shots/apim-create.webp" width="739" height="679" loading="lazy" alt="API Management: Create API Management service form with the pricing tier.">

- **Pricing tier**: decides SLA, scale units and virtual network support.
- **Organization name**: shown to developers in the developer portal.
- **Managed identity**: lets the gateway call Azure services without secrets.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/get-started-create-service-instance/create-api-management-instance-1.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**API Management.** Design view of an API with inbound, outbound and backend parts.

<img src="shots/apim-api-design.webp" width="1201" height="570" loading="lazy" alt="API Management: Design view of an API with inbound, outbound and backend parts.">

- **Inbound processing**: policies that run before the backend is called.
- **Outbound processing**: policies that change the response to the client.
- **All operations**: a policy here applies to every operation.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/set-edit-policies/code-editor.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**API Management.** Policy code editor adding a rate limit rule.

<img src="shots/apim-rate-limit-policy.webp" width="761" height="495" loading="lazy" alt="API Management: Policy code editor adding a rate limit rule.">

- **rate-limit-by-key**: limits calls for each key, such as each user.
- **Limit call rate per key**: one limit for each key you pick.
- **Validate JWT**: reject requests without a valid token.
- **<base />**: keeps the policies of the wider scope.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/transform-api/limit-call-rate-per-key.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**API Management.** Products page of an API Management service.

<img src="shots/apim-products.webp" width="1400" height="646" loading="lazy" alt="API Management: Products page of an API Management service.">

- **Products**: groups of APIs that developers subscribe to.
- **Access control**: which groups can see and use the product.
- **State**: only a Published product is visible to developers.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-add-products/add-product-portal.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**API Management.** New subscription panel with its scope and keys.

<img src="shots/apim-subscription.webp" width="1071" height="738" loading="lazy" alt="API Management: New subscription panel with its scope and keys.">

- **Scope**: key works for all APIs, one API or product.
- **Primary key**: two keys let you rotate without downtime.
- **Allow tracing**: debugging help, keep it off in production.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-create-subscriptions/create-subscription.png">source</a>, 2022, made smaller. The portal changes over time.</p>

**API Management.** Autoscale rules of an API Management service.

<img src="shots/apim-autoscale.webp" width="1400" height="410" loading="lazy" alt="API Management: Autoscale rules of an API Management service.">

- **(Average) Capacity > 80**: add a unit when the gateway is busy.
- **Minimum**: units that always run, even when quiet.
- **Maximum**: the most units, so cost is capped.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/api-management/media/api-management-howto-autoscale/07.png">source</a>, 2023, made smaller. The portal changes over time.</p>

<!-- shots:end -->

## Slow, sick and heavy backends

Three problems look alike in the log, but need different answers.

- **Slow:** set a short timeout, so waiting calls don't pile up. Then look for the reason: a query, a missing index, too few servers.
- **Failing sometimes:** retry only safe calls (reads, or writes with an idempotency key). Two tries, with growing pauses. More tries make a sick service sicker.
- **Really down:** a **circuit breaker** stops the calls for some time and answers 503 at once. With a backend pool, the traffic goes to the next backend.

For heavy work, don't let the caller wait at all. How would you integrate APIM with Service Bus for asynchronous processing? The API accepts the job, puts a message into a queue and answers **202 Accepted** with an address for the status.

```mermaid
sequenceDiagram
  participant P as Partner
  participant G as APIM
  participant A as Import API
  participant Q as Service Bus
  participant W as Worker
  P->>G: POST price list with 50,000 rows
  G->>G: Check token and limit
  G->>A: Forward
  A->>Q: Message with job 88 and file address
  A->>P: 202 with address /jobs/88
  W->>Q: Take the message
  P->>G: GET /jobs/88
  G->>P: 200, running, 40 percent
  W->>W: Finish and save the result
  P->>G: GET /jobs/88
  G->>P: 200, done, 12 rows refused
```

APIM can also put the message into Service Bus itself with the policy `send-service-bus-message`, using a managed identity. That saves a small service. But then nobody checks the content before the queue.

As of December 2026, this policy exists only in the classic tiers: Developer, Basic, Standard and Premium. Our Standard v2 doesn't have it, and Consumption doesn't either. I prefer a small API in front of the queue anyway, because it can validate and create the job number.

> **Mini-challenge:** in the festival sale, 100 orders arrive each second for 20 minutes. The order workers can do 60 a second. How long is the queue at the end, and when is it empty?

<details><summary>Answer</summary>

Each second, 40 orders stay in the queue. 40 × 1,200 seconds = **48,000 orders**. When the sale ends, the workers need 48,000 ÷ 60 = 800 seconds, about **13 minutes**, if nothing new arrives.

So a customer can wait up to 13 minutes for the confirmation. If that's too long, add workers, but first check that the database can take them. Without a queue, 40 of 100 customers would get an error.

</details>

## What still works when the primary region fails

An API gateway has two jobs that are easy to mix up. The **gateway** carries the calls. The **management plane** is the part where you change settings. In a classic Premium instance with several regions, only the gateway is copied. The management plane and the developer portal stay in the first region, the one you called primary.

So "the APIs answer" doesn't mean "the service is fully up". Suppose the primary region is gone on a sale day. The other regions go on serving calls with the last settings they received. But you can't publish a policy, create a key or add a partner. A change made seconds before the outage may also not have arrived.

Two more things surprise teams:

- **Capacity is frozen.** Adding units is a management action, and autoscale works only for the primary region. So a secondary region must already be big enough for all the traffic it may get.
- **Counters stay local.** Rate limit counters and the built-in cache are not copied between regions.

Plan for this before it happens. Write down which tasks you'd need during an outage, such as blocking a caller. Build those switches in advance, for example in the backend or in the firewall in front. Give secondary regions spare units. If you must change the gateway during an outage, run a second instance from the same code.

You see that it works in a drill. Treat the management plane as gone, and try every task on your list.

## Design a new API from what the caller needs

With an empty page, don't start from your database tables. Start with the caller. Ask what they want to do, in their words, and in which order. For a delivery partner that might be: create an order, ask for its state, cancel it.

Then work in this order.

1. **Name the things.** Use nouns for resources, such as `/orders` and `/shipments`.
2. **Use HTTP methods as they are meant.** `GET` reads and changes nothing. `POST` creates. `PUT` replaces, and `PATCH` changes a part.
3. **Write the contract first.** An OpenAPI file describes paths, fields and errors. Show it to the caller before you write code.
4. **Plan the hard parts now.** Decide how callers sign in, how many calls they may send, and what an error looks like.
5. **Plan for retries.** A caller may send the same order twice after a lost reply. An idempotency key, a unique value sent with the request, lets you store it once.

This shape shows two calls and their replies, for illustration.

```text
POST /orders            -> 201 Created, Location: /orders/812
GET  /orders/812        -> 200 OK, { "status": "packed" }
```

Table columns make a poor contract. They change for your own reasons, and each change then breaks the partner. Give the API its own names and only the fields that the caller needs. It is easier to add a field later than to take one away.

## Switching off an old version with unknown callers

You wrote emails, changed the documentation, and calls still arrive. The senders may never have read them. So find the callers through their traffic.

1. **Read the gateway logs.** Look at the key, the source address, the user agent (the program's name) and the times. A call every night at 2:00 is probably a job.
2. **See what they call.** A read and an order creation carry very different risks.
3. **Ask what happens if it stops.** Does a report stay empty, or do customers lose orders?
4. **Run short, announced brownouts.** A brownout means you switch the old version off for a planned short time. The owner of a silent job suddenly appears. Don't do this to risky calls without care.
5. **Set a final date.** After it, return a clear error that says where to go, for example `410 Gone` with a link.

For illustration, a shop finds 300 calls a day. The logs show that most come from one address each night. The finance team then remembers an old export script.

While you search, send the `Sunset` and `Deprecation` response headers. They tell a program that the version is ending. Don't expect every caller to read them.

Afterwards, fix the cause. Give every caller its own subscription key, with a team name and a contact. A shared key hides who is calling. Then the next retirement is a short list, not a hunt.

## Old apps that come back after months

A phone or desktop app can sleep for months and then call your server. You can't force it to update before it speaks. So decide early what an old app may still do.

Split the calls into two kinds.

- **Sending finished work.** A report written offline is real work. The server should still accept it, even from an old app.
- **Starting new work.** Here you may refuse, and ask the person to update.

To accept old data, keep the old endpoint and translate its form into the new one. A missing new field gets a safe default, or the record waits for a person to complete it. Never guess a value that matters.

The update itself needs care too. Removing and installing the app can delete data that was never sent. A normal update must keep the local storage and change the waiting records into the new form. A new sign-in must not wipe them either.

For example, a nurse finds a tablet with visit notes from last spring (for illustration). The server takes the notes, stores when they were written, and only then asks for the update.

Plan this before the first release. Send the app version with every request, so you know which versions still live. Test each new server against the oldest version you promise to support. Say how long that is, and what happens to unsent work after it. A common mistake is one rule, "update first", for every call. It protects the server and loses the user's work.

## Why this one, and not that one

This table puts the candidates side by side.

| Data point | API Management | Application Gateway v2 | Front Door | YARP in your own app | No gateway |
|---|---|---|---|---|---|
| Main job | Rules for APIs | Web traffic in one region | Web traffic worldwide | A proxy library for .NET | – |
| Understands products and callers | Yes | No | No | You write it | You write it in each API |
| Token check | Yes, any claim | Only a preview for Entra tokens | No | Yes, in C# | Yes, in each API |
| Limit for each partner | Yes | By address in the firewall | By address in the firewall | Yes, but shared counting is your work | In each API |
| Web application firewall | No | Yes | Yes | No | No |
| Changes request and answer | Yes, much | Headers and address | Headers and address | Anything | Anything |
| Developer portal | Yes | No | No | No | No |
| Several regions | Classic Premium only | One region | Built for it | You build it | You build it |
| Who patches | Microsoft | Microsoft | Microsoft | You | – |
| What you pay for | Units per hour, or calls on Consumption | Hours and capacity | Base, requests and traffic | Your servers and your time | Repeated work |

### API Management or Application Gateway?

**Choice for the partner API:** API Management.

Rohan's three wishes were a name on each request, a limit for each partner and a switch for one of them. Application Gateway is a load balancer for web traffic with a firewall. It sends requests on by host name and path, and it blocks known attacks. It doesn't know what a partner is.

- A firewall limit counts by address. Three partners behind one cloud provider can share an address, and one partner can have fifty.
- Versions, products, keys and a portal don't exist there.
- The other direction is also true: APIM has no web application firewall. It doesn't look for SQL injection in a form.

**What you pay:** one more hop, one more service with its own releases, and XML rules that somebody must test.

**I'd change my mind when** there's one web app, one team and no outside callers. Then Application Gateway or Front Door is enough. See [the way in](#why-network) for the choice between those two.

### API Management or Front Door?

**Choice:** both, if users or partners are in many countries. They do different things.

Front Door has entry points close to the user, a firewall and a cache, and it sends traffic to a healthy region. APIM checks the caller and the contract. Why would you use Front Door *in front of* APIM? Because attacks and far distances should be handled before the call reaches your region.

Then close the side door. Otherwise somebody calls APIM directly and skips the firewall. Allow only traffic from Front Door, and check the header `X-Azure-FDID` for your own profile number. Or use Front Door Premium with a private endpoint.

**I'd change my mind when** all partners are in one country and one region is enough. Then APIM with Application Gateway in front, or APIM alone with a strict address list, saves money and a hop.

### API Management or our own gateway with YARP?

**Choice:** APIM for partners. YARP for the BFF of the shop.

**YARP** is a library from Microsoft that turns an ASP.NET Core app into a reverse proxy (a server that forwards calls). You write C#, debug it and test it like all your code.

- The BFF needs special logic for one website: a cookie, a session, joined answers. That's code, so YARP fits.
- Partners need keys, limits, a portal and reports. With YARP, you'd build a small product for that. Mango Basket has 2 platform engineers.

**What you pay with YARP:** patches, scaling, a shared counter for limits (often in Redis) and the night when it fails.

**I'd change my mind when** we need logic that policies can't express well, or when the extra time of APIM is too much for a very busy inner path. Then I'd measure both under load before I decide.

### API Management or no gateway at all?

**Choice for the shop website:** no APIM.

Why APIM instead of exposing an ASP.NET Core API directly? ASP.NET Core can check tokens, limit calls and cache too. For *one* API, that's fine, and it's faster. The reason for APIM is repetition: six APIs, four teams, three partners. The same rule in six places will soon be six different rules.

**I'd change my mind when** a second outside caller arrives, or when two teams write the same limit. That's the moment, not before.

### Would you expose every microservice through APIM?

No. Only APIs that cross a border: to partners, to the browser of another team, to another department. Calls inside the cluster stay inside. If the order service calls the stock service through APIM, each call makes a detour. A failure of the gateway would then stop everything.

Inside, use the names of the cluster, short timeouts and managed identities. A service mesh can add encryption between services if you really need it.

**I'd change my mind when** an inner API is used by many teams who don't talk to each other. Then a published contract with versions is worth the hop.

### Which tier, and why not the biggest one?

**Choice:** Standard v2.

- **Consumption** is good for few calls. But it has no private backends, no circuit breaker and no limits by key.
- **Basic v2** can't reach private backends.
- **Premium v2** puts the gateway fully into our network. We don't need that, because partners come from the internet.
- **Classic Premium** is the only one with several regions in one instance.

**I'd change my mind when** an auditor says that the gateway may not have a public address. Then Premium v2. If one instance must serve several regions, then classic Premium.

## The same job on AWS

Amazon API Gateway is the twin, but it has two main forms: REST APIs with many functions, and HTTP APIs with few functions and a lower price.

| Azure API Management | Amazon API Gateway | Same | Different |
|---|---|---|---|
| Gateway | REST API or HTTP API | Entry for APIs | You don't size it. No units, you pay per call |
| Products and keys | Usage plans and API keys (REST API) | Limits for each customer | HTTP APIs have no keys and no usage plans |
| validate-jwt | JWT authorizer, or a Lambda authorizer | Token check | For special rules you write a Lambda function, not XML |
| Backend timeout | 29 seconds by default for REST, at most 30 seconds for HTTP | A limit exists | APIM waits 300 seconds as default, but above 240 seconds a network part may cut the connection. On AWS, you can ask for more on regional and private REST APIs |
| Rate limits | 10,000 requests per second for each account and region as default. In some regions, such as Hyderabad, 2,500 | 429 | The limit is shared by all APIs of the account |
| WAF | AWS WAF on REST APIs | Firewall | HTTP APIs have no direct WAF. Put CloudFront in front |
| Developer portal | API Gateway portals | Docs for partners | Only for REST APIs |

The surprise: on Azure, you ask "How many units do I need?". On AWS, you ask "Do I stay below the account limit?". One busy test API can take capacity from production in the same account and region. That's one reason for separate accounts. The request size is also smaller: 10 MB, so large files go directly to [S3](#why-storage).

## When it breaks

**What if your API suddenly receives 10× normal traffic?**
- First look: is the traffic legitimate? Compare callers, countries, paths and error codes. A sale looks different from an attack.
- Which APIs are receiving traffic? Often it's one path.
- Attack: block at the edge, with firewall rules and DDoS protection. Friend with a bug: lower the limit for this partner.
- Real customers: add units and servers. Is the backend or the database the bottleneck? Then more servers only make it worse. Cache reads that repeat, and move expensive work behind a queue.
- Lasting repair: a load test with the next expected peak, and a limit for each partner that was agreed before.

**What if one consumer sends too many requests and hurts the others?**
- First action: a lower limit only for this caller. Call the partner, because it's usually a retry loop.
- Lasting repair: limits by caller, not by address. A separate pool for the biggest customers.

**What if all partners get 401 at once?**
- First look: a trace of one call. Is it issuer, audience or time?
- Typical cause: a changed audience, or APIM can't reach the address of the OpenID configuration. It's inside a network without a way out.
- Lasting repair: an automatic test call with a real token every few minutes.

**What if the backend is healthy, but APIM answers 500 or 503?**
- First look: the circuit breaker, the backend address, DNS and the certificate.
- First action: call the backend from the same network. Compare gateway time with backend time in the metrics.

**What if the gateway itself is full?**
- It behaves like an overloaded web server: slow answers, dropped connections and timeouts. It doesn't protect itself with a clean 429.
- First look: CPU and memory of the gateway in Azure Monitor.
- First action: add units. This takes time, so do it *before* the festival sale.
- Lasting repair: remove heavy policies, such as reading large bodies.

**What if a region fails?**
- In classic Premium, the other regional gateways continue. The management plane and the portal live only in the first region, so you can't change rules for that time.
- In v2 tiers, you need a second instance from the same Bicep files, and Front Door in front.

## Questions they really ask

### The basics

**What are the main components of Azure API Management?**
<details><summary>Answer</summary>

Gateway, management plane and developer portal. The gateway carries the traffic and runs the policies. The management plane keeps APIs, products, keys and rules. The portal is for the people who use your APIs. If the management plane is down, the gateway still answers calls. A strong answer names this difference, because it shows what an outage really means.

</details>

**What are APIM policies, and how do they work?**
<details><summary>Answer</summary>

Policies are small XML rules that the gateway runs on each request and each answer. They work from top to bottom in four sections: inbound, backend, outbound and on-error.

A policy can check a token, limit calls, change a header, read from the cache or send the call to another backend. I don't change the code of the API for that. I can set a policy for all APIs, for a product, for one API or for one operation. The line `<base />` says where the rules of the wider level run.

The limit: policies are for traffic, not for business logic. A discount rule in XML has no good tests. And if somebody removes `<base />`, the company-wide rules don't run.

*Also asked as: "What are APIM policies?" · "How do APIM policies work?" · "What are policies in Azure API Management?"*

</details>

**What are the different policy sections in APIM?**
<details><summary>Answer</summary>

There are four: inbound, backend, outbound and on-error. Inbound runs before the call leaves, backend around the call itself, outbound on the way back, and on-error when something fails.

In inbound, I check the token, limit the caller and look in the cache. In backend, I set the timeout and the retry. In outbound, I remove internal headers and store the answer in the cache. In on-error, I write a log and return a clean error with a request number.

The order inside a section matters too. The token check comes before the cache lookup, or a stranger can get the stored answer of somebody else. When a rule fails, the gateway jumps straight to on-error.

*Also asked as: "What are the different policy sections?"*

</details>

**What are APIM products?**
<details><summary>Answer</summary>

A product is a package of one or more APIs with its own rules, for example "Partner Basic" and "Partner Premium". A caller subscribes to the product, gets a key and can then use all APIs in it.

The rules sit on the product: how many calls a minute, how many a month, and if a person must approve a new subscriber. So I set the limit once for a group of partners, not for each API.

One setting decides the safety. A product can be open, so that it needs no key at all. I use that only for harmless public data, and I check it early. An unpublished product is only hidden in the portal; the gateway already accepts calls to its APIs.

*Also asked as: "What are products in Azure API Management?"*

</details>

**What is a subscription key in APIM?**
<details><summary>Answer</summary>

A subscription key is a long string that tells the gateway which app is calling. It belongs to a subscription, usually for one product, and it decides which APIs and which limits this caller gets.

The app sends it in the header `Ocp-Apim-Subscription-Key`. Each subscription has two keys, so I can change one while the app still uses the other. If a partner makes trouble, I switch off only its subscription, and the others don't notice.

The limit: a key names an app, not a person, and it doesn't end by itself. Anybody who copies it can use it. So for real security I add a token. It isn't the Azure subscription that you pay for.

*Also asked as: "What is a subscription key?" · "What is an APIM subscription key?"*

</details>

**What is the difference between APIM and Application Gateway?**
<details><summary>Answer</summary>

API Management manages APIs: it knows the callers, their limits, tokens and versions. Application Gateway is a load balancer for web traffic with a firewall, and it routes by host name and path.

I take API Management when partners or many teams call my APIs. I take Application Gateway when a website needs HTTPS, routing by path and protection against attacks such as SQL injection. They don't replace each other. API Management has no web application firewall, and Application Gateway has no products or keys.

In a larger system, I use both. The one with the firewall comes first and stops bad requests. API Management comes second and checks who may do what. For one web app, Application Gateway alone is enough.

*Also asked as: "Difference between APIM and Application Gateway?"*

</details>

**What is the difference between authentication and authorization in APIM?**
<details><summary>Answer</summary>

Authentication: is the token real, and who is it? APIM checks signature, issuer, audience and time. Authorisation: may this caller use this operation? APIM can check a scope or role, for example "only callers with Orders.Write may POST". What it can't know is whether order 4711 belongs to this hotel. That check stays in the order API.

</details>

**What is the role of Microsoft Entra ID with APIM?**
<details><summary>Answer</summary>

Entra ID creates the tokens, APIM checks them. It has three jobs here. Partners or users get a token for our API. APIM uses its own managed identity to call the backend and to read secrets from Key Vault. And our staff sign in with Entra to change APIs, with small roles. APIM itself doesn't store passwords of users.

</details>

**How does APIM support API transformation?**
<details><summary>Answer</summary>

It can change address, headers, query and body, for example XML to JSON for an old system, or hide an internal field name. I use it for small changes and for old backends that nobody may touch.

I don't use it for rules such as "Premium hotels get 5% off". Business logic in XML has no good tests, and nobody looks for it there.

</details>

### Caching and speed

**Can APIM cache API responses, and how does it work?**
<details><summary>Answer</summary>

Yes. `cache-lookup` stands in inbound and `cache-store` in outbound. The first call goes to the backend, the next ones come from the cache until the time ends.

The built-in cache is shared by the units of one region and can lose its content at any time. For a larger or longer cache, connect an external Redis-compatible one. One answer can have up to 2 MiB.

*Also asked as: "How does APIM caching work?"*

</details>

**Can read-heavy APIs be cached?**
<details><summary>Answer</summary>

Yes, they're the best case for a cache, because many callers ask for the same answer. Keep it in the gateway or in Redis for a short time, and the database gets far fewer reads.

First I choose what may be a little old: product texts, a list of cities, a price for one minute. Then I set how long an answer lives. The cache key must contain everything that changes the answer, such as the language, the page number or the customer.

That key is also the danger. If the customer is missing in it, one customer sees the data of another. Orders, payment status and stock at checkout aren't cached at all.

</details>

**When should you NOT cache an API response?**
<details><summary>Answer</summary>

When it belongs to one person, changes at each call or must be exact: orders, payment status, stock at checkout. Also never cache writes.

By default, APIM doesn't cache requests with an Authorization header, and this is a good default. Product descriptions and the list of cities are fine. A price can be cached for a minute, if checkout reads the true price again.

</details>

**What are common APIM performance optimization techniques?**
<details><summary>Answer</summary>

First measure: gateway time and backend time are separate numbers. Mostly the backend is slow. Then: cache repeated reads, keep the gateway in the same region as the backend, refuse bad calls early, and don't read or change bodies without need.

Log a sample, not each body. Compress large answers. Add units before a known peak. Test with your real policies, because a gateway without rules says nothing about your case.

</details>

**What happens in APIM if the backend API is slow?**
<details><summary>Answer</summary>

The callers wait, open requests pile up in the gateway, and at the end of the timeout they get an error. So I set a short timeout, cache repeated reads and let a circuit breaker stop calls to a sick backend.

Then I look for the reason, because the gateway can't make a slow API fast. APIM shows gateway time and backend time as separate numbers. If the backend is slow, the cause is often a query, a missing index or a partner service behind it.

If the work is slow by nature, nobody should wait for it. The API takes the job, answers 202 and works from a queue. Retries only give a busy backend more work.

*Also asked as: "What do you do in API Management when the backend API is slow?"*

</details>

### Security

**How would you design a secure API architecture using Azure APIM?**
<details><summary>Answer</summary>

Four layers. Edge: Front Door with a firewall and DDoS protection. Gateway: APIM checks the token, limits each caller, checks the size and the schema of requests, and hides internal headers.

Backend: private, accepts only the identity of the gateway, and checks the owner of the data itself. Watching: logs with a request number, alerts for many 401 and 403. Each layer assumes that the one before can fail.

</details>

**How do you validate JWT tokens in APIM?**
<details><summary>Answer</summary>

Use the policy `validate-jwt` in the inbound section. It checks the signature, the issuer, the audience and the end time of the token, and it answers 401 if something is wrong.

I give the policy the OpenID configuration address of the identity provider, such as Microsoft Entra ID. From there it loads the public keys. Then I name the audience, so a token for another API isn't accepted. I can also ask for a claim, for example the scope `Orders.Write`.

It belongs near the top, before the cache lookup and before any expensive step. For Entra ID there's also a simpler policy, `validate-azure-ad-token`. The limit: APIM can't know if an order belongs to this caller. The API checks that.

*Also asked as: "How can APIM validate JWT tokens?" · "How do you check a JWT in API Management?"*

</details>

**Should APIM subscription keys replace OAuth/JWT?**
<details><summary>Answer</summary>

No. A key only says which app is calling, but a token proves who the caller is and what this caller may do.

A key is a fixed string. It has no user, no list of rights and no end date by itself. If it lands in a log or in the code of a website, anybody can use it until somebody changes it. A token from Microsoft Entra ID is signed, names the API it's for and ends after a short time.

For partners, I use both. The token is the security, and the key is the contract: which product, which limit, how many calls this month. For orders or personal data, a key alone is never enough.

*Also asked as: "Can a subscription key replace OAuth and JWT?"*

</details>

**The API suddenly gets ten times the traffic. Is it a DDoS attack?**
<details><summary>Answer</summary>

Look at who calls and what they ask for. Real customers use many different pages and also log in and buy; an attack often repeats one path, brings many errors or comes from strange places.

I compare callers, countries, paths and error codes with a normal day. I also ask the business: is there a sale or a campaign? A third case is common: a partner's program has a bug and repeats the same call without a pause.

Then the answer differs. An attack is stopped at the edge, with DDoS protection, firewall rules and a rate limit in Front Door. A broken partner gets a lower limit and a phone call. Real customers get more capacity and a cache.

*Also asked as: "Is it a DDoS attack?" · "How do you tell a DDoS attack from real customers?"*

</details>

**How would you prevent direct access to backend APIs?**
<details><summary>Answer</summary>

With two locks. The network lock: the backend has a private endpoint or internal ingress, and public access is off. The identity lock: it accepts only tokens of the APIM managed identity, or a client certificate. One lock alone isn't enough. A secret header that APIM adds is weak, because it can leak in a log.

</details>

**How would you expose an API where the backend must not be accessible from the internet?**
<details><summary>Answer</summary>

The backend stays in the private network. APIM Standard v2 reaches it through VNet integration and has a public address for partners. If the gateway may also not be public, use Premium v2 or classic Premium inside the network, with Application Gateway or Front Door Premium as the only entry. Check DNS: APIM must find the private address of the backend.

</details>

### Many teams, many regions

**How would you use APIM with microservices?**
<details><summary>Answer</summary>

As the border, not as the middle. Outside callers see one address and stable contracts, for example `/orders` and `/delivery`. Behind it, teams can split or move services. Common rules live in the gateway.

Business rules and the check of data owners stay in the services. If one screen needs data from five services, build a BFF, not a policy with five calls.

</details>

**Why use an API gateway in microservices, and when do you choose Azure API Management?**
<details><summary>Answer</summary>

The gateway gives callers one address, and rules such as login and limits live in one place. I choose Azure API Management when partners or many teams use the APIs and need keys, versions and a portal.

Without a gateway, every service repeats the same checks, and every change behind it breaks a client. A simple gateway, such as YARP or an ingress in the cluster, is enough when only our own website calls the services.

The deciding fact is who calls. Outside callers need a contract, a limit and somebody who can switch them off. Calls between services inside the cluster stay away from the gateway.

*Also asked as: "Why do you need an API gateway in microservices?" · "When is Azure API Management the better API gateway?"*

</details>

**How would you make an APIM-based architecture resilient?**
<details><summary>Answer</summary>

At least two units, spread over zones. Short timeouts, a circuit breaker and few retries for each backend. A queue for work that can wait. Cached answers for reads, so that prices still show when the stock API is down.

All settings in Git, so that a second instance is ready in a short time. And one test each quarter: we switch a backend off and look at what callers see.

</details>

**How should APIM handle a backend that is failing intermittently?**
<details><summary>Answer</summary>

Retry once or twice with a growing pause, but only for calls that are safe to repeat. If the errors go on, a circuit breaker stops the calls for some time, so the backend can recover.

Safe means reads, or writes with an idempotency key. I also set a short timeout, so waiting calls don't pile up. If there are two or more backends, I put them into a pool, and the traffic goes to the healthy one.

This hides the problem, but it doesn't repair it. So I look for a pattern, such as always the same server. The limit: the circuit breaker doesn't exist in the Consumption tier, and each gateway instance decides for itself.

*Also asked as: "The backend is failing intermittently. What should APIM do?"*

</details>

**How would you design APIM for a global application?**
<details><summary>Answer</summary>

First ask if the *data* is global. A gateway in Europe doesn't help if the only database is in India. If yes: Front Door as the one address, with health checks.

Then either classic Premium with several regions, or one v2 instance for each region from the same pipeline. Each regional gateway must call the backend of its own region. This needs a policy; it doesn't happen by itself. Limits count for each region alone.

</details>

**There are 180 APIs, and each belongs to another team. How would you govern them?**
<details><summary>Answer</summary>

Central rules, local ownership. A platform team owns the gateway, the global policies and the templates. Each team owns its APIs in a **workspace**, with its own rights. A pull request checks each contract: names, errors, versions, security.

Azure API Center gives a list of all APIs with owner and status. An API without an owner gets switched off after a warning. The goal: the right way is also the easy way.

</details>

**How would you monitor APIs through APIM?**
<details><summary>Answer</summary>

Four views. Traffic for each partner and API. Errors, split into caller errors (4xx) and ours (5xx). Time, split into gateway and backend, at p95, which means 95% of calls are faster.

And capacity of the gateway. One request number goes through APIM, the services and the queue, so Suresh can follow one call in Application Insights. Alerts look at what partners feel, not at each single 404.

</details>

**Why would you use Service Bus behind an API?**
<details><summary>Answer</summary>

Because the caller is faster than the work. The API saves the job and answers 202. A peak becomes a longer queue, not a dead database. If the worker stops, messages wait.

The price: the partner must ask for the result, or we send a webhook. So I use it for imports and invoices, not for "show me the price". More in [Service Bus and queues](#why-messaging).

</details>

**Can APIM integrate with Azure Service Bus for asynchronous processing?**
<details><summary>Answer</summary>

Yes. The policy `send-service-bus-message` puts the request into a queue or topic with a managed identity, the caller gets 202 Accepted, and a worker does the job later.

The steps: give the identity of APIM the role Azure Service Bus Data Sender, add the policy, and return 202 with an address for the status. The worker reads the queue at its own speed, so a peak only makes the queue longer. A message that fails several times goes to the dead-letter queue.

The limit: the policy exists only in the classic tiers Developer, Basic, Standard and Premium, not in v2 or Consumption. There, I put a small API between the gateway and the queue, which can also check the content.

*Also asked as: "Can APIM integrate with Azure Service Bus?" · "How do you integrate APIM and Service Bus for asynchronous processing?"*

</details>

**What do you check before you change an API that other teams already use?**
<details><summary>Answer</summary>

One question first: does the change break an old program? A new optional field usually doesn't. A renamed field, a new required field or another meaning of a value does.

For a harmless change, I use a revision and test it first. For a breaking change, I publish a new version next to the old one, tell each consumer a date, and measure who still calls the old one. I also check whether the new answer shows more personal data than before. I switch the old version off only when nobody uses it.

</details>

**How do you handle versioning of an API in APIM?**
<details><summary>Answer</summary>

I put the versions of an API into a version set, and the caller chooses one by path, header or query string. `/v1` and `/v2` then run side by side, so old programs keep working.

I like the version in the path best, because everybody sees it in a log. A new version is only for changes that break a caller, such as a renamed field. For a harmless change, I use a revision. I test it under its own address, make it current, and go back if something fails.

The hard part is the end of the old version. I measure who still calls it, tell these callers a date and switch it off when nobody is left.

*Also asked as: "How do you do API versioning in APIM?" · "How does Azure API Management handle API versions?"*

</details>

## Say it in an interview

**"Why API Management, and not just the Application Gateway that you already have?"**

"Because the problem isn't traffic, it's callers. We have three partners and six APIs. On a Saturday, one partner sent 900 requests a second, and we couldn't see which one. Application Gateway routes web traffic and has a firewall, and I keep it for that. But it doesn't know partners, products or versions.

API Management gives each partner a token check, an own limit and an off switch, once and not six times. I pay with one more hop, units per hour and policies that need tests. If we had one web app and no outside callers, I wouldn't use it. I'd check tokens in ASP.NET Core and be done."

**"Why not build the gateway yourself with YARP? You're a .NET team."**

"For the website I do. Our BFF needs cookies, sessions and joined answers, and that's normal C# code. For partners I'd have to build key management, limits that count over several servers, reports and a portal. That's a product, and we have two platform engineers.

So YARP looks free, but we'd pay each month in time and on-call. I'd change my mind if a load test showed that the gateway time matters for us, or if our rules needed real code. Then I'd keep APIM only for partners and take the busy path out."

**"How do you handle a partner that sends a file with 50,000 prices?"**

"I don't let the partner wait. The file goes directly to Blob Storage with a short-lived upload address. Then the partner calls our API, which checks the request, puts one message into Service Bus and answers 202 with a job address. A worker does the import in pieces and writes the progress.

The partner asks for the status or gets a webhook at the end. The gateway only checks the token and the limit. So a large import can't block a thread, and a failed one can start again. The message has an ID, so that a repeated call doesn't import twice."

## Check your understanding

**1. A start-up has one React app and one ASP.NET Core API, no partners. The architect draws APIM. Your answer?**
<details><summary>Answer</summary>

Not now. The API can check tokens and limit calls itself. APIM would add cost, a hop and one more thing to release. Write down the moment of change: the first partner, or a second team with the same rules.

</details>

**2. A partner may call 100 times a minute and 500,000 times a month. Which policies, and which codes does the partner see?**
<details><summary>Answer</summary>

`rate-limit` for the minute, answer 429. `quota` for the month, answer 403. Both with the subscription as counter. Tell the partner to wait after a 429 and to call sales after a 403. Don't use the counts for the invoice, because they aren't exact.

</details>

**3. An audit says: the gateway may not have a public address. You run Standard v2. What changes?**
<details><summary>Answer</summary>

Two ways. Move to Premium v2 and put the gateway fully into the network. Or, if the audit accepts it, add an inbound private endpoint to Standard v2 and switch public access off.

I'd ask for the exact sentence of the rule first, because the first way costs more. In both cases, partners from the internet need another entry, such as Front Door Premium.

</details>

**4. The field "price" becomes "unitPrice" in the partner API. Revision or version?**
<details><summary>Answer</summary>

Version. A renamed field breaks each partner who reads "price". Publish `/v2`, keep `/v1` and measure who still uses it. A revision would be right if we only *added* a field, because old programs ignore it.

</details>

**5. APIM retries failed calls three times. The app of the partner also retries three times, and the order API retries the database three times. What do you see at a short database problem?**
<details><summary>Answer</summary>

One call can become 4 × 4 × 4 = 64 database calls, because three retries mean four tries at each place. The sick database gets many times its load. Retry in one place only, best close to the caller, with growing pauses. The others should fail fast. Add a circuit breaker in front of the database calls.

</details>

## Key takeaways

- APIM is for **callers and contracts**. Application Gateway and Front Door are for **web traffic**.
- The order of policies is security: **token, limit, cache, then the rest**.
- Rate limit answers **429**, quota answers **403**. Neither is exact enough for an invoice.
- A key names a program. A **token** proves an identity.
- The backend must refuse everybody except the gateway, by **network and identity**.
- Heavy work gets **202 and a queue**. Only the classic Premium tier has several regions in one instance.

## What next?

- Front Door, Application Gateway and private networks: [The way in](#why-network)
- Tokens, managed identity and secrets: [Identity](#why-identity)
- The queue behind the API: [Service Bus and queues](#why-messaging)
- Limits on AI tokens: [Foundry, Azure OpenAI and AI Search](#why-ai)
- Gateway patterns with code: [Gateway and BFF](#dp-gateway-bff) and [integration services](#azs-integration)

## Sources

- Microsoft Learn, [Feature comparison of the tiers](https://learn.microsoft.com/en-us/azure/api-management/api-management-features): units, cache, networks, regions
- Microsoft Learn, [v2 service tiers](https://learn.microsoft.com/en-us/azure/api-management/v2-service-tiers-overview) and [virtual network options](https://learn.microsoft.com/en-us/azure/api-management/virtual-network-concepts): integration, injection, private endpoint
- Microsoft Learn, [Gateway overview](https://learn.microsoft.com/en-us/azure/api-management/api-management-gateways-overview): runtime limits, functions of Consumption
- Microsoft Learn, [Reliability in API Management](https://learn.microsoft.com/en-us/azure/reliability/reliability-api-management) and [multi-region deployment](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-deploy-multi-region): zones, what runs only in the first region
- Microsoft Learn, [Policies](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-policies) and [validate-jwt](https://learn.microsoft.com/en-us/azure/api-management/validate-jwt-policy): sections, scopes, token check
- Microsoft Learn, [rate-limit](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-policy) and [quota](https://learn.microsoft.com/en-us/azure/api-management/quota-policy): 429 and 403, not exact, counts for each gateway
- Microsoft Learn, [Subscriptions](https://learn.microsoft.com/en-us/azure/api-management/api-management-subscriptions): keys without an end date
- Microsoft Learn, [Revisions](https://learn.microsoft.com/en-us/azure/api-management/api-management-revisions) and [versions](https://learn.microsoft.com/en-us/azure/api-management/api-management-versions): the difference
- Microsoft Learn, [Caching overview](https://learn.microsoft.com/en-us/azure/api-management/caching-overview) and [cache-lookup](https://learn.microsoft.com/en-us/azure/api-management/cache-lookup-policy): built-in and external cache, Authorization header
- Microsoft Learn, [Backends](https://learn.microsoft.com/en-us/azure/api-management/backends) and [forward-request](https://learn.microsoft.com/en-us/azure/api-management/forward-request-policy): circuit breaker, pools, timeout
- Microsoft Learn, [send-service-bus-message](https://learn.microsoft.com/en-us/azure/api-management/send-service-bus-message-policy) and [asynchronous request-reply](https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply): queue and 202
- Microsoft Learn, [Front Door in front of API Management](https://learn.microsoft.com/en-us/azure/api-management/front-door-api-management): X-Azure-FDID header
- Microsoft Learn, [Workspaces](https://learn.microsoft.com/en-us/azure/api-management/workspaces-overview) and [API Center](https://learn.microsoft.com/en-us/azure/api-center/overview): many teams, list of APIs
- Microsoft Learn, [Capacity](https://learn.microsoft.com/en-us/azure/api-management/api-management-capacity): what happens when the gateway is full
- Microsoft Learn, [JWT validation in Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/json-web-token-overview): preview, for Entra tokens
- Microsoft Learn, [YARP overview](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/servers/yarp/yarp-overview): the proxy library
- AWS, [REST APIs or HTTP APIs](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-vs-rest.html), [quotas](https://docs.aws.amazon.com/apigateway/latest/developerguide/limits.html), [REST limits](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html) and [HTTP limits](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-quotas.html): functions, 10,000 or 2,500 requests per second, 29 and 30 seconds, 10 MB
- AWS, [API Gateway portals](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-portals.html): documentation pages for REST APIs
