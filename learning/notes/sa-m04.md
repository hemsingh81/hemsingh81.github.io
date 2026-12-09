---
title: Module 4 answers · Edge Delivery, Load Balancing & API Gateways (Q151–Q200)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full architectural answers to the Module 4 scenarios on Azure Front Door, Application Gateway, Azure Load Balancer, Traffic Manager and API Management, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 4 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover Azure Front Door global routing, caching and Private Link origins; Application Gateway as the regional layer-7 tier; Azure Load Balancer and zone resilience; Traffic Manager and DNS-based entry; and API Management topology and policies.

**Answers so far: Q151–Q165.** Q166–Q185 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-4-edge-delivery-load-balancing-api-gateways-q151-q200). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

Product behaviour, settings and limits were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Azure Front Door: global routing, caching and Private Link origins (Q151–Q161)

### Q151. Probe path hides a failing region during an on-sale

> **Scenario.** A global ticketing marketplace runs Azure Front Door Premium over two regional App Service stacks. During a 40,000 RPS on-sale, one region returns 30% 5xx, yet Front Door keeps sending it half the traffic for four minutes. Which probe and load-balancing settings explain this, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

Front Door never looks at your real traffic to decide health. It looks only at **health probes**: a 200 OK is healthy, and anything else, or no valid response, is a failure. A 30% 5xx rate on checkout is invisible if the probe path is a shallow `/health` that returns 200 while the database pool is exhausted.

Three settings then explain the four minutes:

- **Health evaluation.** Each edge location looks at the last *n* probes (**SampleSize**) and needs *x* of them to succeed (**SuccessfulSamplesRequired**). With 4 and 3, an origin turns unhealthy only after two failed probes. Time to detect is roughly two probe intervals. The ARM reference lists 240 seconds as the `probeIntervalInSeconds` default when it isn't set (range 1–255). Illustrative: at 120 seconds, two failures take about four minutes.
- **Latency sensitivity** (`additionalLatencyInMilliseconds`). Both regions fall inside the latency band, so both stay in the candidate set.
- **Weights.** Equal weights inside that band give a 50/50 split.

How to prove it:

- The **Origin Health Percentage** metric stayed near 100% for the sick origin, while **Origin Request Count**, split by `HttpStatusGroup` and `Origin`, shows its 5xx.
- The **health probe log** records only *failed* probes, and it is empty for that window.
- `az afd origin-group show` reveals the probe path, interval and sample settings.

**2. Production architectural fix**

1. **Mitigate now.** First confirm the healthy region can absorb 40,000 RPS. Otherwise you only move the outage (see [Q2](#sa-m01/h-q2-autoscale-flapping-during-a-ticket-on-sale)). Then run `az afd origin update --enabled-state Disabled` on the sick origin. Learn says a disabled origin gets neither traffic nor probes.
2. **Make the probe tell the truth.** Add a dedicated readiness path, for example `/health/ready`. It returns 503 when the stack can't serve the critical path, based on two signals:
   - critical regional dependencies, checked in the background every few seconds and served from a cached result;
   - the app's own rolling 5xx rate on checkout routes.

   Every edge location probes you, so the endpoint must be cheap. Use **HEAD**, which Learn recommends to cut probe load.
3. **Leave shared dependencies out of the probe.** If a global payment provider fails, a deep check turns *both* regions unhealthy. Learn says that when every origin is unhealthy, Front Door round-robins across all of them, which puts you back at 50/50. Degrade gracefully instead.
4. **Separate instance health from regional health.** App Service health check evicts *instances*, as in [Q9](#sa-m01/h-q9-health-check-evicting-healthy-instances). Give it a local liveness path, and give Front Door the regional readiness path.
5. **Tighten detection.** Use a shorter interval, so that two failures take well under a minute. Learn's estimate at 30 seconds is about two probes per minute per edge location, and probe volume grows as the interval shrinks.

```bicep
// Shape only — check the current docs
resource og 'Microsoft.Cdn/profiles/originGroups@2025-06-01' = {
  parent: afd
  name: 'tickets'
  properties: {
    healthProbeSettings: {
      probePath: '/health/ready'
      probeProtocol: 'Https'
      probeRequestType: 'HEAD'
      probeIntervalInSeconds: 15        // illustrative
    }
    loadBalancingSettings: {
      sampleSize: 4
      successfulSamplesRequired: 3
      additionalLatencyInMilliseconds: 50 // illustrative: keeps active-active
    }
  }
}
```

6. **Add a guardrail outside Front Door.** Alert on **Percentage of 5XX** and on per-origin 5xx counts. Wire an automation runbook to disable an origin when its 5xx rate stays above a threshold for two minutes; that is a circuit breaker the probe can't provide. Before every on-sale, inject a failure in one region and time the drain.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deep readiness probe | Fails over on real breakage | Risk of flapping or of a shared-dependency double failure; needs caching and hysteresis |
| Short interval | Detection in tens of seconds | More probe traffic from every edge location |
| Wide latency band | Active-active spreads load | Each region must be sized to take 100% at peak |
| External breaker | Reacts to real 5xx | One more moving part to test and own |

#### Follow-up question and quick answer

> **Follow-up:** Why not just let Front Door retry the failed requests on the other region?
>
> **Quick answer:** Learn describes best-effort retry mainly for connection failures, and only for safely retryable requests before headers are sent. A 503 is an answer, not a connection failure, so you can't rely on it, and retrying non-idempotent checkout POSTs would be dangerous anyway. Health has to come from the probe or from an external breaker.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Azure Front Door: the anycast edge](#az-load-balancing/h-azure-front-door-the-anycast-edge)

### Q152. Stale European prices after a successful purge

> **Scenario.** A media streaming service caches its catalogue API on Front Door. After a price change, European viewers see old prices for 40 minutes while US viewers see new ones, even though the purge reported success. Which cache-key, query-string and Cache-Control mistakes explain this, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

The purge did exactly what it says: it cleared Front Door's edge copies for the domains and paths you named. Learn says purge is case-insensitive and **query-string agnostic**, so the `?currency=EUR` variants went too. The stale prices came back from somewhere else. Usual suspects, in order:

- **The edge refilled from a stale origin.** Latency routing sends European edges to the European origin. If that origin serves from its own app cache, or from a lagging read replica, the first miss after the purge fetched the *old* prices. Front Door then cached them again for the full TTL. With `max-age=2400`, that is 40 minutes (illustrative).
- **The purge ran before the data changed.** Propagation takes up to 10 minutes across PoPs. If the pipeline purged before the European data store had the new prices, the edges refilled with stale data.
- **Purge scope.** Purge is per endpoint and **per selected domain**. If European apps call `api-eu.example.com` and only the main domain was purged, Europe never got the purge.
- **Caches you can't purge.** A `max-age` meant for the edge also lets browsers and shared proxies keep copies.

How to prove it:

- The access log shows the first `MISS` after the purge time for each `Pop` and `OriginName`. Compare the price version in that response with the origin database.
- The activity log entry for the purge lists the domains and content paths it covered.
- `curl -I` from a European client shows `X-Cache` and the `Cache-Control` the origin sent.

```mermaid
sequenceDiagram
    participant P as Release pipeline
    participant E as Front Door EU PoP
    participant O as EU origin
    participant C as EU app cache
    P->>E: purge /catalogue/*
    E-->>P: purge succeeded
    E->>O: first MISS after purge
    O->>C: read prices
    C-->>O: old prices, 40 min left
    O-->>E: 200 old prices, max-age 2400
    Note over E: stale copy cached again
```

**2. Production architectural fix**

1. **Mitigate now.** Flush or refresh the European app cache first and confirm the origin returns new prices. Then purge `/catalogue/*` on *every* domain on the route.
2. **Version the data, so you don't depend on purges.** Address prices by catalogue version, for example `/catalogue/prices?pv=1842`. Set the route to **Include Specified Query Strings** with `pv,currency`, so stray parameters can't fragment the cache. A small `/catalogue/current` document with a short TTL points to the live version. A price change then publishes a new URL: no purge, no race, and each version is internally consistent.
3. **Split edge and browser lifetimes.** For example, `Cache-Control: public, s-maxage=300, max-age=0` (illustrative). Front Door reads `s-maxage` before `max-age`, so the edge caches while browsers revalidate. Front Door validates only with `Last-Modified` (not ETag), so make sure the origin sends it consistently.
4. **Order the pipeline.**
   - Write the prices.
   - Wait until every regional origin's version endpoint reports the new version.
   - Purge all domains.
   - Wait out propagation.
   - Run synthetic checks from Europe and the US that assert the version in the body.
5. **Guardrails.** Generate the purge's domain list from the route's custom domains (`az afd route show`), not by hand. Alert when any PoP serves a version older than current for more than a set number of minutes.

**3. Key trade-offs**

- **Versioned URLs:** no purge dependency and atomic switches, but clients must fetch the pointer first, and the pointer's TTL bounds staleness.
- **Short `s-maxage`:** smaller stale window, but more origin load. Size the origin for the post-change refill.
- **Purge-driven freshness:** simple, but asynchronous, scope-sensitive and blind to origin caches.
- **`max-age=0` for browsers:** freshness, at the cost of more conditional requests to the edge.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the catalogue API to no-store and forget caching?
>
> **Quick answer:** Then every view hits the origin, and you pay origin capacity for traffic the edge could absorb. Cache the heavy, slow-changing catalogue metadata, and keep the volatile price fields behind a versioned pointer. A short-TTL price endpoint is the middle ground.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Q3. CDNs and Cache-Control](#sd-interview-tier1/h-q3-what-does-a-cdn-do-and-how-do-cache-control-headers-decide-what-it-caches) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q153. UTM tags and a consent cookie collapse the hit ratio

> **Scenario.** A news publisher's Front Door cache-hit ratio falls from 92% to 31% overnight, and origin CPU triples with no rise in traffic. The only change was marketing adding UTM tags and a consent cookie. What is the root cause, and how do you restore the hit ratio without serving anyone the wrong content?

#### Architectural answer

**1. Root cause / core challenge**

Two independent changes fragmented the cache.

- **Query strings.** The article route uses **Use Query String**, so every unique URL is a separate cache entry. Campaign links add `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` in endless combinations, so most requests become first-time misses. Each PoP keeps its own cache, which multiplies the effect.
- **The consent cookie.** The consent integration runs on the origin. When it sees the cookie, it changes the page (injecting tags) and marks the response `Cache-Control: private` with a `Set-Cookie`. Learn says Front Door honours `private`, `no-cache` and `no-store`, even against a rules-engine override, so those responses become `PRIVATE_NOSTORE`.

The origin was right to do that. Front Door documents only path and query string as cache-key inputs, not cookies, and it doesn't document `Vary`-based keying. A page that varies by cookie is therefore not safe to cache.

How to prove it:

- In `FrontDoorAccessLog`, group by whether `RequestUri` contains `utm_`. Compare the cache-status mix and the distinct URIs per path; look for many keys per article and a jump in `PRIVATE_NOSTORE`.
- The **Byte Hit Ratio** metric falls at the time of the marketing release.
- `curl` the origin with and without the consent cookie and diff the `Cache-Control` and `Set-Cookie` headers.

**2. Production architectural fix**

1. **Shape the cache key.** On article routes, use **Include Specified Query Strings** with only the parameters that change content, for example `page,edition`. An allowlist survives the next tag marketing invents; a denylist (**Ignore Specified Query Strings** listing the `utm_*` names) breaks again.

   Attribution is unaffected: analytics reads UTM values from the browser's URL.

   The risk runs the other way: a new parameter that really does change content is silently ignored, and someone gets page 1 instead of page 2. Cover that with a contract test (step 5).
2. **Make anonymous HTML consent-agnostic.** Move the consent logic to the browser: the consent script reads the cookie and loads tags client-side. The origin must never send `Set-Cookie` or `private` on anonymous article responses. (Learn says Front Door strips `Set-Cookie` from cacheable responses anyway.)
3. **Enforce it at the edge with the rules engine.**
   - If the subscriber session cookie is **absent**, delete the `Cookie` request header (so the origin can't vary by accident) and apply the cache-key override.
   - If it is **present**, override caching to Disabled, so personalised pages are never cached.

```bicep
// Shape only — check the current docs (rule 1 of 2: anonymous readers)
resource anon 'Microsoft.Cdn/profiles/ruleSets/rules@2025-06-01' = {
  parent: articleRules
  name: 'AnonymousArticles'
  properties: {
    order: 1
    conditions: [
      { name: 'Cookies', parameters: { typeName: 'DeliveryRuleCookiesConditionParameters', selector: 'sub_session', operator: 'Any', negateCondition: true } }
    ]
    actions: [
      { name: 'ModifyRequestHeader', parameters: { typeName: 'DeliveryRuleHeaderActionParameters', headerAction: 'Delete', headerName: 'Cookie' } }
      { name: 'RouteConfigurationOverride', parameters: { typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
          cacheConfiguration: { queryStringCachingBehavior: 'IncludeSpecifiedQueryStrings', queryParameters: 'page,edition', cacheBehavior: 'HonorOrigin' } } }
    ]
  }
}
```

4. **Roll out safely.** Changing the key creates new entries, and the old fragments age out. Ship to one section first and watch Byte Hit Ratio and origin CPU recover before widening.
5. **Guardrails.**
   - A synthetic test requests the same article twice, with different UTM values and a consent cookie, and expects the second response to show `X-Cache: TCP_HIT` with an identical body.
   - A request carrying a subscriber cookie must never show a hit.
   - Alert when Byte Hit Ratio drops below a baseline (for example 80%, tuned from history).
   - New query parameters on cached routes go through a short review.

**3. Key trade-offs**

- **Allowlist vs denylist:** the allowlist is robust to new tags but can drop a real parameter; the denylist is safer for content and needs maintenance.
- **Client-side consent:** keeps HTML cacheable, but tags load slightly later and the consent logic moves to the front-end team.
- **Deleting `Cookie` at the edge:** guarantees uniform content, but any origin feature that silently relied on cookies breaks. Inventory those first.
- **Bypass for subscribers:** correct, but those users always hit the origin. Size for that cohort.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't the origin just send `Vary: Cookie` and let Front Door keep one copy per consent state?
>
> **Quick answer:** Front Door doesn't document `Vary` or cookies as cache-key inputs, so I won't bet privacy on it. Even on a CDN that honours `Vary: Cookie`, every distinct cookie string becomes its own variant, which is the same fragmentation again. Keep the page identical and do the variation in the browser.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [Deep dive 7 · CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door)

### Q154. Private Link origin 502s with silent origin logs

> **Scenario.** A UK insurer moves its quote API behind Front Door Premium with a Private Link origin, so the origin has no public endpoint. For a day after go-live every request returns 502 and the origin logs stay empty. Walk me through your triage, and what would have caught it in the pipeline?

#### Architectural answer

**1. Root cause / core challenge**

Empty origin logs tell you the request never reached the app's workers. The failure is on the leg from the Front Door PoP to Front Door's regional managed network, then through its private endpoint to App Service. Suspects, in the order I'd check them:

- **The private endpoint connection is still Pending.** Front Door creates the private endpoint in its own managed network and leaves a request on the App Service for approval. Learn says traffic can't pass until you approve it. The IaC deployment "succeeds" because creating the origin and approving the connection are separate actions, often owned by different teams. Health probes follow the same path, so **Origin Health Percentage** sits at 0.
- **TLS to the origin fails.** Front Door checks that the origin's certificate matches the **origin host name**, with a complete chain. If the host name is a custom domain with no matching certificate bound on the app, the access log shows `CertificateNameCheckFailed` or `SSLHandshakeError`.
- **The origin host header is blank.** If IaC omits it, Front Door forwards the client's host (the public domain). App Service rejects a host it doesn't have bound. That is usually a 4xx, and often the *next* failure after the first is fixed.
- **Unsupported shapes.** Slots aren't supported; public and private origins can't share an origin group; the Private Link region must be one Front Door supports.
- **Rule out throttling.** The 7,200 RPS per profile per regional cluster limit returns 429, not 502.

**2. Production architectural fix**

1. **Read the edge's verdict first.** In `FrontDoorAccessLog`, group the 502s by `ErrorInfo`, `OriginName` and `OriginIP`.
   - Origin connection errors point at the private endpoint path.
   - `CertificateNameCheckFailed` or `SSLHandshakeError` point at TLS.
2. **Check the approval state.** Run `az network private-endpoint-connection list --name quote-api -g rg-quote --type Microsoft.Web/sites` and look for `Pending`. Approve it with `az network private-endpoint-connection approve --id …`, then allow a few minutes for the connection to establish.
3. **Check the origin definition.** `az afd origin show` reveals the host name, the origin host header, the certificate check and the shared Private Link resource. Set the origin host header **explicitly** to a hostname the app has bound, with a valid certificate. Keep the certificate subject name check on; Learn advises against disabling it.
4. **Confirm with probes.** The health probe log records each failed probe's result; Origin Health Percentage should then climb.
5. **Pipeline gates that would have caught it:**
   - **Lint:** origin host header not empty, certificate check enabled, Private Link location on the supported list, and no mixed origin groups.
   - **Approval as code:** if the same team owns both sides, the pipeline approves the connection, matched on the request message it set. Otherwise it's a tracked manual gate with an owner.
   - **Data-path gate:** wait for `Approved`, call the API *through Front Door*, and only then move DNS, so the old path serves until the gate passes.

```bash
# Post-deploy gate — shape only, check the current docs
for i in $(seq 1 30); do
  STATUS=$(az network private-endpoint-connection list --name quote-api \
    --resource-group rg-quote --type Microsoft.Web/sites \
    --query "[?properties.privateLinkServiceConnectionState.description=='afd-quote-api'].properties.privateLinkServiceConnectionState.status | [0]" -o tsv)
  [ "$STATUS" = "Approved" ] && break
  sleep 20
done
[ "$STATUS" = "Approved" ] || { echo "Front Door endpoint is ${STATUS:-missing}"; exit 1; }
CODE=$(curl -s -o /dev/null -w '%{http_code}' https://quote-afd.example.co.uk/health/ready)
[ "$CODE" = "200" ] || { echo "Front Door returned $CODE"; exit 1; }
```

6. **Alerting, because this ran for a day.** Alert on Percentage of 5XX, and on Origin Health Percentage below 100 for any private origin.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Private Link origin | No public endpoint at all | Premium tier, approval workflow, regional cluster limits |
| Pipeline-owned approval | No forgotten step | The pipeline identity needs rights on the app; scope them narrowly |
| Manual approval gate | Separation of duties | Slower releases; needs an owner and a timeout |
| Data-path gate before DNS | Catches every failure mode above | Adds a few minutes to each release |

#### Follow-up question and quick answer

> **Follow-up:** The quote API must handle 15,000 RPS at month-end renewals. Does Private Link change your design?
>
> **Quick answer:** Yes. Learn caps Private Link traffic at 7,200 RPS per profile per regional cluster and recommends several origins, each with a different Private Link region, in the same origin group. That spreads load across clusters and also gives region-level redundancy. Each extra endpoint needs its own approval, so the gate above must check all of them.

> 🔗 **Go deeper:** [Front Door Premium with a WAF policy and a Private Link origin (Bicep)](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round)

### Q155. Locking an App Service origin to one Front Door profile

> **Scenario.** A B2B SaaS vendor finds attackers bypassing Front Door and its WAF by calling the App Service origin's default hostname directly at 3,000 RPS. How do you lock the origin to your own Front Door profile, and why is an access restriction on the Front Door service tag alone not enough?

#### Architectural answer

**1. Root cause / core challenge**

An App Service app's default entry point is public, so the default hostname is reachable by anyone. The WAF, rate limits and bot rules live at Front Door, so a direct call skips all of them.

The common half-fix is an access restriction that allows the **AzureFrontDoor.Backend** service tag. That tag covers the backend IPs that *every* customer's Front Door uses. Learn says plainly that IP filtering alone isn't enough, because other Azure customers use the same addresses. An attacker can create their own Front Door Standard profile with no WAF, point it at your default hostname, and arrive from permitted IPs. This is the same "shared tag" trap as [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag).

How to prove it:

- App Service HTTP logs show requests to the default hostname that have no matching Front Door access-log entry (correlate on `X-Azure-Ref`).
- Request counts at the app are far higher than Front Door's origin request count.
- With **IPSecurity audit logs** on, you see which rule each request matched.

```mermaid
flowchart LR
    U["Customers"] --> AFD["Azure Front Door<br/>your profile, WAF on"]
    X["Attacker"] -->|"direct to default host"| AR
    X -->|"via own profile, no WAF"| AFD2["Another Front Door profile"]
    AFD -->|"FDID = yours"| AR{"Service tag AND<br/>X-Azure-FDID match?"}
    AFD2 -->|"FDID = theirs"| AR
    AR -->|"yes"| APP["App Service"]
    AR -->|"no"| DENY["403 at the App Service front end"]
```

**2. Production architectural fix**

1. **Close the door now.** Add one rule that needs **both** conditions: the `AzureFrontDoor.Backend` service tag **and** an `X-Azure-FDID` header equal to your profile's Front Door ID. Set the unmatched action to Deny.
   - A direct attacker can forge the header but fails the IP check.
   - Another profile passes the IP check, but Front Door stamps it with *its* ID. `X-Azure-FDID` is a reserved header that rules engines can't modify.
   - Each header filter takes up to eight values, which covers a blue-green second profile.

```bash
# Shape only — check the current docs for the frontDoorId property name
FDID=$(az afd profile show -g rg-edge --profile-name afd-saas --query frontDoorId -o tsv)
az webapp config access-restriction add -g rg-app -n saas-api \
  --rule-name allow-our-afd --action Allow --priority 100 \
  --service-tag AzureFrontDoor.Backend --http-header x-azure-fdid=$FDID
az resource update -g rg-app -n saas-api --resource-type Microsoft.Web/sites \
  --set properties.siteConfig.ipSecurityRestrictionsDefaultAction=Deny
# Kudu has its own rule list: close it to all but the deploy agents
az resource update -g rg-app -n saas-api --resource-type Microsoft.Web/sites \
  --set properties.siteConfig.scmIpSecurityRestrictionsDefaultAction=Deny
```

2. **Don't forget the SCM site.** It has a separate rule list. Front Door rules don't belong there; allow only build agents, or deploy through a private endpoint (see [Q7](#sa-m01/h-q7-exposed-kudu-site-and-basic-auth-publishing)).
3. **The durable fix on Premium: a Private Link origin.**
   - Learn says App Service disables public access automatically once a private endpoint exists, *if* `publicNetworkAccess` is unset. Set it explicitly to `Disabled`, so a later template can't reopen it.
   - Access restrictions don't apply to private endpoint traffic, so this replaces the header rule rather than adding to it.
   - Budget for the approval workflow and the per-cluster RPS limit from [Q154](#sa-m04/h-q154-private-link-origin-502s-with-silent-origin-logs).
4. **Defence in depth.** Add app middleware that rejects a missing or wrong `X-Azure-FDID`, in case the platform rules drift. Treat the ID as an identifier, not a secret: anyone who sees your traffic can read it, which is why it's paired with the IP check.
5. **Guardrails.**
   - An external synthetic call to the default hostname must get 403.
   - An Azure Policy (custom, audit first) flags apps behind Front Door without a Deny default action or an FDID-scoped rule.
   - Alert on denied-request spikes in the IPSecurity audit logs.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Service tag only | One rule | Bypassable through any other Front Door profile |
| Tag plus FDID header | Closes the bypass; works on Standard | Rule drift; the 3,000 RPS still reaches App Service front ends as 403s |
| Private Link origin | No public entry point at all | Premium tier, approvals, per-cluster RPS limit |
| App-level header check | Survives platform misconfiguration | Code in every service; bypassed if someone skips the middleware |

#### Follow-up question and quick answer

> **Follow-up:** The origin is Application Gateway, not App Service. What changes?
>
> **Quick answer:** Use an NSG on the gateway subnet that allows 80 and 443 only from `AzureFrontDoor.Backend` and denies the `Internet` tag. Add a WAF custom rule on the gateway that blocks requests whose `X-Azure-FDID` doesn't match. On Premium, a Private Link origin to the gateway removes the public listener altogether.

> 🔗 **Go deeper:** [Q48. Edge design and stopping Front Door bypass](#az-interview-tier3/h-q48-design-the-edge-for-aethercorp-s-customer-portal-azure-front-door-application-gateway-and-aks-where-does-the-waf-go-and-how-do-you-stop-people-bypassing-front-door) · [Chaining Front Door and Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste)

### Q156. Migrating classic Front Door and CDN before retirement

> **Scenario.** A retail group still runs Azure Front Door (classic) with 140 custom domains plus a classic CDN profile, and leadership wants to wait for the 2027 retirement deadlines. What is your migration plan, which risks do you retire first, and what can break with managed certificates and DNS cut-over?

#### Architectural answer

**1. Root cause / core challenge**

"Wait for the deadline" treats retirement as one date. It's really a series of cliffs, and several are already behind us:

- **Front Door (classic) retires 31 March 2027; CDN Standard from Microsoft (classic) on 30 September 2027.** After that, no management, API access or support.
- No new classic Front Door resources since 1 April 2025. Since 15 August 2025, neither classic product onboards new domains or supports managed certificates. **Domain 141 can't be added today**, so the business is already blocked.
- Classic managed certificates stopped renewing on 15 August 2025 and, per Learn, stayed valid only until 14 April 2026.
- Classic reads BYOC certificates from Key Vault through a **service principal**. That access model retires on 30 September 2027, and classic can't use managed identities.

The hidden constraint is the migration tool itself. Once **Prepare** starts, the classic profile is read-only. Once you **commit**, there's no rollback. And 140 domains exceed Standard's 100-custom-domain quota, so the tool moves the profile to **Premium** (500 domains).

Prove the exposure with a Resource Graph inventory of hosts and certificate sources, Key Vault expiry dates, and the tool's non-destructive **Validate** phase on each profile.

**2. Production architectural fix**

1. **Inventory and rank by certificate risk** in week 1:

```kusto
// Resource Graph, shape only — check property paths in the current schema
resources
| where type =~ "microsoft.network/frontdoors"
| mv-expand fe = properties.frontendEndpoints
| project profile = name, host = tostring(fe.properties.hostName),
          certSource = tostring(fe.properties.customHttpsConfiguration.certificateSource)
| union (resources | where type =~ "microsoft.cdn/profiles" and sku.name =~ "Standard_Microsoft"
         | project profile = name, host = "classic CDN", certSource = "")
```

2. **Fix certificates before anything else.** The migration's *Enable managed identity* and *Grant managed identity to Key Vault* steps replace the service principal. For domains moving to Front Door-managed certificates, Learn warns that already-expired ones land in **Pending revalidation**. Each then needs a new `_dnsauth` TXT token, so plan for up to 140 DNS changes with the DNS team.
3. **Fix the target shape.**
   - A classic WAF policy with managed rules forces Premium anyway.
   - Without managed rules or Private Link, two Standard profiles of up to 100 domains each also work.
   - Check the **composite route limit** of 5,000 (domains × paths per route) and consistent session affinity across domains that share a backend pool. Validation fails on either.
4. **Pilot, then migrate in waves.** Run Validate, then Prepare under a change freeze. Review the read-only copy, and **Abort** if anything is wrong. Then Migrate. Learn says this is a control-plane change and the data plane is unchanged, so traffic moves to the new profile when it completes. Billing for the new tier starts then too.
5. **Cut DNS over per domain.** The classic endpoint keeps forwarding, so repoint each CNAME to the new `<name>-<hash>.z01.azurefd.net` endpoint at your own pace, lowering TTLs first. Classic endpoints are supported only until **31 March 2028**. Don't wait: managed-certificate auto-renewal expects the domain to resolve to the Front Door endpoint, and apex domains need alias records or flattening.
6. **Rebuild operations.**
   - IaC moves from the `Microsoft.Network` namespace to `Microsoft.Cdn`.
   - Logs and metrics aren't migrated, so recreate diagnostic settings, including health probe logs.
   - Azure Policy for WAF isn't available on Standard/Premium, so replace that guardrail with pipeline checks.
7. **Run the CDN classic migration in wave 2**, not "after Front Door". It has its own zero-downtime tool and a September 2027 date.
8. **Guardrail:** alert on Resource Health `CertificateExpiresSoon`, which fires 30 days out, for every profile from day one.

**3. Key trade-offs**

| Decision | Gain | Cost or risk |
|---|---|---|
| Migrate now in waves | Unblocks new domains; spreads the DNS work over months | A change freeze per wave; Premium's base fee starts at commit |
| One Premium profile | One WAF and one place to look | Per-request charges at the Premium rate; a larger blast radius |
| Split into Standard profiles | Cheaper per request, smaller blast radius | No managed WAF rules or Private Link; more profiles to run |

Run Learn's cost assessment first, using classic's Request Count and Billable Response Size metrics. Classic didn't charge per request; the new tiers do.

#### Follow-up question and quick answer

> **Follow-up:** Can't we just move everything to BYOC on classic and wait?
>
> **Quick answer:** It keeps today's domains serving, but you still can't add domains, and service-principal access to Key Vault retires in September 2027. Waiting turns a planned, abortable migration into a deadline incident with no rollback.

> 🔗 **Go deeper:** [Front Door Standard vs Premium](#az-load-balancing/h-front-door-standard-vs-premium) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits) · [Front Door Premium with a WAF policy (Bicep)](#az-load-balancing/h-front-door-premium-with-a-waf-policy-and-a-private-link-origin-bicep)

### Q157. Apex certificate fails after a DNS provider move

> **Scenario.** A travel booking site's apex domain suddenly shows certificate errors on Front Door while www works. Six weeks earlier the DNS team moved the zone to a new provider. What has broken in domain validation and managed-certificate renewal, and how do you stop it recurring across 60 domains?

#### Architectural answer

**1. Root cause / core challenge**

An apex can't hold a CNAME. So the old zone pointed it at Front Door with an alias record (Azure DNS) or the provider's CNAME flattening. That matters for renewal:

- Front Door starts renewing managed certificates **45 days before expiry**. Before rotating one, it checks that the domain's CNAME still points to the Front Door endpoint.
- Learn's apex page says apex domains have no such CNAME, so **auto-rotation fails until domain ownership is revalidated**. The domain sits in **Pending revalidation** until someone regenerates the token and publishes a new `_dnsauth` TXT record.
- **www kept working** because it CNAMEs straight to the endpoint. HTTP file-token validation renewed it with nobody involved.

Six weeks is about 42 days, almost exactly the 45-day renewal window. The renewal fell due just as the zone moved. The `_dnsauth` record was either not copied (Learn says you may delete it after first validation) or copied with a stale value. Nobody watched the state, and the certificate expired.

Two other changes often come with a provider move:

- **A CAA record** that doesn't allow `digicert.com`, which makes issuance fail with **Rejected**.
- **An apex A record** hard-coded to a resolved Front Door IP. Learn explicitly warns against this, because the IP can change.

How to prove it:

- The domain's validation state is `PendingRevalidation` and the certificate's expiry has passed. Resource Health shows `CertificateExpired`.
- `dig TXT _dnsauth.example.com` at the new provider returns nothing, or the old token.
- `dig CAA example.com` and `dig A example.com` show what the new zone actually serves.

**2. Production architectural fix**

1. **Restore service now.**
   - Select **Pending revalidation**, then **Regenerate**, and publish the new TXT value with a 1-hour TTL. Wait out the old record's TTL, or validation keeps failing.
   - Issuance can take minutes to an hour.
   - If that's too slow, attach a **BYOC** certificate from Key Vault covering the apex. Front Door approves ownership when the certificate's CN or SAN matches the domain.
2. **Fix the apex record.** Use the provider's alias, ANAME or flattening to the endpoint hostname, never an IP. Learn recommends Azure DNS for apex domains.
3. **Choose a certificate policy per domain type** across all 60 domains:
   - **Subdomains with direct CNAMEs:** Front Door-managed certificates. They renew themselves.
   - **Apex and wildcard domains:** BYOC from Key Vault with an auto-renewing issuer, and the secret version set to **Latest**. Front Door picks up new versions, though Learn allows up to 72 hours. Wildcards get no managed auto-rotation at all.
   - The alternative for apexes is a quarterly revalidation runbook. That's a human dependency, so prefer BYOC.
4. **Make DNS code, not a console.** Keep every zone in IaC with the apex alias, CAA (`0 issue digicert.com`, plus your BYOC CA) and any live `_dnsauth` records. Any provider migration is then a reviewed diff.
5. **Add guardrails:**
   - Route Resource Health certificate alerts (`CertificateExpiresSoon` 30 days out, and `CertificateExpired`) and Advisor recommendations to on-call.
   - Run an independent external TLS-expiry probe per hostname.
   - Run a daily sweep for any domain that isn't Approved:

```bash
# Shape only — check property names against the current az afd output
for p in $(az afd profile list -g rg-edge --query "[].name" -o tsv); do
  az afd custom-domain list -g rg-edge --profile-name "$p" \
    --query "[?domainValidationState!='Approved'].{host:hostName,state:domainValidationState}" -o tsv
done
# For each hit: az afd custom-domain regenerate-validation-token, then publish the TXT
```

6. **DNS-migration checklist:** copy validation and CAA records, keep the old provider live until TTLs pass, and revalidate every apex in the same change.

**3. Key trade-offs**

| Option for apex domains | Gain | Cost |
|---|---|---|
| Managed certificate plus a revalidation runbook | Free; DigiCert issued | A recurring human task, and the exact failure seen here |
| BYOC from Key Vault | Predictable renewal you control | CA cost; Key Vault access and managed identity to maintain |
| Redirect the apex to www | Simpler content routing | The apex still needs a valid certificate to serve the redirect |
| Azure DNS alias records | Native apex support for Front Door | Moves the zone to Azure DNS, which other teams may resist |

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the 45-day window warn anyone?
>
> **Quick answer:** It did. The domain sat in Pending revalidation for weeks, and Resource Health raised `CertificateExpiresSoon` 30 days out, but nothing routed those signals to a person. A renewal process only works if its failure state pages someone, so alert on any validation state other than Approved, not just on expiry.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [Making sure a certificate never expires again](#k8s-interview-tier2/h-q25-how-does-cert-manager-work-and-how-do-you-make-sure-a-certificate-never-expires-in-production-again) · [Azure Front Door (Standard or Premium)](#sd-networking/h-azure-front-door-standard-or-premium)

### Q158. Patch downloads starve a latency-sensitive login API

> **Scenario.** A games studio serves 2 TB a day of patch downloads and a latency-sensitive login API from one Front Door profile. On patch days, login p95 jumps from 120 ms to 900 ms and the edge bill doubles. How do you separate the two workloads' origins, caching, rules and WAF?

#### Architectural answer

**1. Root cause / core challenge**

Two workloads with opposite shapes share everything: the profile, the routes, the WAF policy and, usually, the origin. 2 TB a day averages only about 185 Mbps (2 × 10¹² × 8 ÷ 86,400). But patch day is a spike on **cold cache**: every new file is a miss at every PoP.

For large files, Front Door uses **object chunking**. It pulls 8 MB chunks from the origin and prefetches one chunk ahead. Hundreds of PoPs × many chunks hit the origin at once. If patches come from the same App Service or cluster as login, login queues behind them, and that's the 900 ms.

Common accelerants:

- Per-user download tokens in the query string while the route uses **Use Query String**. Every user then becomes a unique cache key.
- No `Cache-Control`, so Front Door picks a random 1–3 days.
- An origin that mishandles `Range` (it must return 206 with a correct `Content-Range`). Chunking then stops working.

Profile-level ceilings are shared too. Learn's limits list a per-profile bandwidth and requests-per-second cap; check the current page.

**The bill.** Edge-to-client egress scales with bytes, so part of the doubling is honest. The avoidable part:

- On **Premium**, every request, including each range request from download managers, is billed at Premium's higher request rate.
- Premium WAF processing runs against static bytes that don't need it.

Origin-to-edge transfer from an Azure origin is free. Cache misses cost you origin capacity, not Front Door meters.

How to prove it: slice the access log by route, and correlate it with origin CPU.

```kusto
// Shape only — column names vary between AzureDiagnostics and resource-specific tables
AzureDiagnostics
| where Category == "FrontDoorAccessLog" and TimeGenerated > ago(2d)
| summarize p95 = percentile(todouble(timeTaken_s), 95),
            missRatio = countif(cacheStatus_s in ("MISS","PARTIAL_HIT")) * 1.0 / count(),
            reqs = count()
          by routeName_s, originName_s, bin(TimeGenerated, 5m)
```

If login p95 rises in step with patch-route misses on the same `originName_s`, it's origin contention.

**2. Production architectural fix**

1. **Stop the bleeding.**
   - On the patch route, switch to **Ignore Query String**, or **Include Specified** with the version parameter only.
   - Add a rules-engine cache override for `/patch/*`.
   - Turn off compression for binaries.
2. **Split hostnames.** Serve patches from `dl.` and login from `auth.`/`api.`. WAF attaches per domain through a security policy, and cookies stop travelling with downloads.
3. **Split profiles:**
   - **Downloads profile: Standard.** Custom WAF rules only (rate and geo if required), caching on, origin is a Storage account.
   - **Login profile: Premium.** Managed DRS rules, bot protection and a rate-limit rule on the token endpoints, with **caching disabled** on the route.
   - Separate profiles mean separate quotas, blast radius and invoices. A second base fee is small next to terabytes of egress.
4. **Split origins.**
   - Publish patches to immutable, versioned paths, for example `/patch/1.42.0/...`, with `Cache-Control: public, max-age=31536000, immutable`. Blob Storage answers range requests natively.
   - Learn notes that inconsistent `Last-Modified` values across replicas can break large-file revalidation. Immutable URLs mean revalidation never happens.
   - Login gets its own origin group, health probe and capacity plan, sharing nothing with patch serving.
5. **Release engineering.** Upload the files before the announcement, then stagger the rollout by region or cohort to flatten the miss storm.
6. **Guardrails:**
   - An SLO alert on the login route's p95 from the access log.
   - Byte hit ratio on the download profile.
   - A cost budget per profile.
   - A pipeline check that rejects caching on routes under `/auth`.

**3. Key trade-offs**

- **Two profiles:** isolation and clean cost attribution, against two base fees and two sets of IaC.
- **Standard for downloads:** cheaper requests, but no managed WAF rules. That's acceptable for public, immutable files.
- **Immutable URLs:** perfect caching, but the launcher must learn new URLs per release and old versions need lifecycle cleanup.
- **Staggered rollout:** a smoother origin load, but some players wait longer for the patch.
- If downloads must be entitlement-checked, keep tokens **out of the cache key** and validate them before handing out the URL.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you keep one profile and just give login its own origin group?
>
> **Quick answer:** That fixes origin contention, which is most of the latency. But login would still share the profile's quotas, WAF policy, request pricing tier and change blast radius with a 2 TB-a-day download estate. The separate profile costs one base fee and removes every coupling, so I'd pay it.

> 🔗 **Go deeper:** [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) · [CDN delivery with Front Door](#sd-case-video/h-deep-dive-7-cdn-delivery-with-front-door) · [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score)

### Q159. Slow mobile uploads time out at the edge

> **Scenario.** A logistics firm's proof-of-delivery upload endpoint sits behind Front Door. Photos over 20 MB from drivers on slow mobile networks fail with 504s at the edge, while the origin logs show no errors. Which timeouts and limits are in play, and do you tune them or redesign the upload path?

#### Architectural answer

**1. Root cause / core challenge**

A slow upload spends Front Door's whole per-request time budget before the app can answer.

- **Origin response timeout.** Learn's limits page gives a default of 60 seconds on Standard/Premium (30 s on classic), configurable from 16 to 240 s. Learn's troubleshooting article lists, as a cause of a 504 with `ErrorInfo: OriginTimeout`, the origin taking longer than the timeout "to receive the request" from Front Door.
- **Illustrative arithmetic.** A 20 MB photo on a 0.5 Mbps uplink takes 20 × 8 ÷ 0.5 = 320 s. That's beyond even the 240 s maximum. At 1 Mbps it's 160 s: inside 240 but far over 60.
- **Clean origin logs:** the request is cancelled mid-body, so the handler never completes or logs an error.

Other limits in the path:

- **Client idle keep-alive** of 90 s (not configurable). Drivers in tunnels go idle.
- **App Service's front-end request timeout**, about 230 s according to Learn's troubleshooting guidance.
- **Kestrel's `MinRequestBodyDataRate`**: 240 bytes/s after a 5 s grace period. A stalled phone can be cut there too.
- **Not the cause:** the 2 GB upload limit, or the WAF's 128 KB body-inspection limit.

How to prove it: in the access log, failed uploads show `ErrorInfo = OriginTimeout`. `HttpStatusCode` is **0**, which Learn defines as an origin timeout, while the client saw 504. `RequestBytes` is large, and `TimeTaken` sits at your configured timeout. Correlate using `X-Azure-Ref`.

**2. Production architectural fix**

1. **Stopgap.** Raise the origin response timeout to 240 s. It's **profile-wide**, so every slow origin now takes four minutes to fail. Resize photos on the device too.
2. **Redesign with the Valet Key pattern.** The API, still behind Front Door, returns a **user delegation SAS** scoped to one blob with create and write only. Sign it with the API's managed identity. Learn caps the delegation key at 7 days; give the SAS a short expiry and let the app ask for another.
3. **Chunk the upload.** The app sends blocks with **Put Block**, for example 1 MiB each, about 17 s per block at 0.5 Mbps, then commits them with **Put Block List**. After a drop, it re-sends only the missing blocks. Uncommitted blocks are discarded after a week, which cleans up abandoned uploads for you.
4. **Process completion asynchronously.** Event Grid `BlobCreated` triggers a function that checks size and type, runs a malware scan, and attaches the photo to the delivery record. On the device, an offline outbox retries for drivers out of coverage.
5. **Harden storage:** disable shared-key access, grant no list permission, and add a lifecycle policy for old photos.
6. **Guardrails:** alert on `OriginTimeout` per route, collect upload duration and retries from the app, and test a 25 MB upload over a throttled link in the pipeline.

```csharp
// Issue a single-blob, create+write SAS (Azure.Storage.Blobs)
var key = await blobService.GetUserDelegationKeyAsync(
    DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddHours(1));
var sas = new BlobSasBuilder
{
    BlobContainerName = "pod-photos",
    BlobName = $"{deliveryId}/{Guid.NewGuid()}.jpg",
    Resource = "b",
    ExpiresOn = DateTimeOffset.UtcNow.AddMinutes(30)
};
sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);
var uri = new BlobUriBuilder(container.GetBlobClient(sas.BlobName).Uri)
{
    Sas = sas.ToSasQueryParameters(key.Value, blobService.AccountName)
}.ToUri();
return Results.Ok(new { uploadUrl = uri });
```

```mermaid
flowchart LR
    APP["Driver app"]
    AFD["Azure Front Door"]
    API["POD API<br/>issues SAS"]
    ST["Storage Account<br/>block blob"]
    EG["Event Grid<br/>BlobCreated"]
    FN["Validator function"]
    APP -->|"1. request upload URL"| AFD
    AFD --> API
    API -->|"2. single-blob SAS"| APP
    APP -->|"3. Put Block, 1 MiB each,<br/>then Put Block List"| ST
    ST --> EG
    EG --> FN
    FN -->|"4. attach to delivery"| API
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Raise the timeout only | One setting, no app change | Still fails below about 0.7 Mbps; slow failures everywhere on the profile |
| Direct-to-Blob with SAS | Resumable; no proxy timeouts; less app compute | Storage's public endpoint is exposed; no WAF on uploads; client SDK work |
| Chunked uploads through the API | Keeps everything behind Front Door | You build resumability; each chunk still pays the proxy hop |
| Resize on the device | Biggest single win | Needs agreed quality rules for evidence photos |

#### Follow-up question and quick answer

> **Follow-up:** Security says the storage account must not be reachable from the internet. Now what?
>
> **Quick answer:** Keep uploads behind Front Door but make each request small: chunked uploads to the API, each well inside the timeout, with the API writing blocks to a private storage account. You keep resumability and the WAF, at the cost of app compute and code you own.

> 🔗 **Go deeper:** [Large file uploads directly to Blob with SAS](#sd-interview-tier2/h-q37-how-do-you-design-large-file-uploads-why-upload-directly-to-blob-storage-with-sas) · [Pattern: Valet Key](#dp-claim-check-async/h-pattern-valet-key) · [A resumable block upload in C#](#sd-data-pipelines/h-a-resumable-block-upload-in-c)

### Q160. Redirect loops to the azurewebsites.net hostname

> **Scenario.** A university's admissions portal moves from Application Gateway to Front Door, and sign-in breaks with redirect loops to the origin's azurewebsites.net hostname. The app builds its redirect URLs from the incoming request. What is the root cause, and how do you fix it at the edge and in the app?

#### Architectural answer

**1. Root cause / core challenge**

The `Host` header changed. When you add an App Service origin in the portal, Front Door **autopopulates the origin host header** with the origin's hostname, `admissions-prod.azurewebsites.net`. The old Application Gateway most likely preserved the original host. Now the app sees `Host: admissions-prod.azurewebsites.net` and builds its OpenID Connect `redirect_uri` from it.

The loop then runs like this:

- Entra ID returns the user to the azurewebsites.net URL.
- The authentication cookie is set for that host, not the portal's.
- The next request to the portal arrives without the cookie, and the app challenges again.

If the origin is locked to Front Door, the browser gets a 403 instead. If the azurewebsites.net redirect URI was never registered, Entra ID shows a redirect-URI mismatch error.

There's a second, related cause. Front Door ends the user's TLS at the edge. If the app ignores `X-Forwarded-Proto`, it thinks the request was HTTP and keeps redirecting to HTTPS. Learn's host-name preservation guidance calls this the most common cause of infinite redirect loops.

Platform features read `Host` too: App Service authentication, HTTPS Only and the ARR affinity cookie ([Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance)).

How to prove it:

- The browser's network trace shows `Location` headers pointing at azurewebsites.net.
- Front Door's access log `OriginURL` field shows the host header actually sent.
- App Service HTTP logs show `CsHost` equal to azurewebsites.net.
- Logging `Request.Host` and `Request.Scheme` in the app shows the same.

```mermaid
sequenceDiagram
    participant B as Browser
    participant FD as Front Door
    participant App as App Service
    participant ID as Entra ID
    B->>FD: GET admissions.example.ac.uk
    FD->>App: Host is admissions-prod.azurewebsites.net
    App-->>B: 302 to sign-in, redirect_uri uses azurewebsites.net
    B->>ID: authenticate
    ID-->>B: 302 to admissions-prod.azurewebsites.net
    B->>App: cookie set for the wrong host
    App-->>B: 302 back to the public domain
    B->>FD: no cookie, so sign-in starts again
```

**2. Production architectural fix**

1. **Preserve the host at the edge.** Clear the origin host header, which is `originHostHeader: null` in Bicep. Front Door then forwards the incoming host. Keep the origin *hostname* as azurewebsites.net: that's only how Front Door finds the IP.
2. **Teach App Service the public name.**
   - Add the custom domain, verified with the `asuid` TXT record. DNS stays pointed at Front Door.
   - Bind a certificate for it, imported from Key Vault or an App Service Certificate. Learn notes that the free App Service managed certificate won't work, because the name doesn't resolve to App Service.
   - Front Door validates the origin certificate against the origin hostname. Test the handshake and confirm health probes stay green in staging before you switch.
3. **Fix the app's view of the scheme.** Run the Forwarded Headers middleware before `UseHsts`, HTTPS redirection and authentication:

```csharp
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // App Service has no universal proxy range: add the peer you observe in
    // Connection.RemoteIpAddress, rather than clearing the trust lists
    o.KnownProxies.Add(IPAddress.Parse(builder.Configuration["Proxy:PeerIp"]!));
});
var app = builder.Build();
app.UseForwardedHeaders();   // first
app.UseHsts();
app.UseHttpsRedirection();
app.UseAuthentication();
```

4. **Don't make `X-Forwarded-Host` the primary fix.** It helps your own code, but App Service's platform features still read `Host`. If you must use it, set `AllowedHosts`, or spoofed links become possible.
5. **Clean up the identity side.** Remove azurewebsites.net redirect URIs from the app registration, so a regression fails loudly instead of half-working.
6. **Lock the origin to your Front Door profile** with the `AzureFrontDoor.Backend` service tag plus an `X-Azure-FDID` check. Any stray absolute URL then fails instead of bypassing the WAF.
7. **Add guardrails:**
   - A pipeline policy check that `originHostHeader` is empty for web-app origins.
   - A synthetic sign-in test through Front Door that fails if any `Location` header contains `azurewebsites.net`.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Preserve the host (recommended) | Cookies, redirects and platform features all just work | Custom domain and certificate on every origin; certificate renewal to manage |
| Override the host plus `X-Forwarded-Host` in the app | No origin certificate work | Platform features still break; header-trust risk |
| A static public URL in app config | Simple for one domain | Breaks multi-domain and multi-tenant sites; drifts across environments |

#### Follow-up question and quick answer

> **Follow-up:** The portal also serves `apply.` and `clearing.` subdomains from one deployment. Does that change anything?
>
> **Quick answer:** It makes host preservation mandatory. A single overridden host or static base URL can't represent three domains. Bind all three on App Service, keep the host header blank, and register all three redirect URIs.

> 🔗 **Go deeper:** [Chaining Front Door and locking down the origin](#az-interview-tier2/h-q27-when-and-how-do-you-chain-front-door-with-application-gateway-and-how-do-you-lock-down-the-origin) · [Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) · [Pattern: Gateway Offloading](#dp-gateway-bff/h-pattern-gateway-offloading)

### Q161. WAF geo-filter and rate limit block monitors and partner

> **Scenario.** A public-sector benefits portal adds a Front Door WAF geo-filter and a rate-limit rule. The next morning its own synthetic monitors and a partner's nightly batch integration are blocked with 403s. How do you scope WAF policies per route and per caller so a security rule never becomes an availability outage?

#### Architectural answer

**1. Root cause / core challenge**

Two blunt rules, applied to every request on the domain:

- **The geo-filter.** "Block unless the country is GB" hits any synthetic test that runs from outside the UK, and any address the geo dataset can't map. Learn says to always include `ZZ` (unknown) to avoid false positives.
- **The rate limit.** By default, a rate-limit rule counts per **socket IP**, in a fixed one- or five-minute window, and each edge location keeps its own count. A partner batch sends thousands of calls from one NAT address. Once it crosses the threshold, that edge blocks the IP for the rest of the window, then blocks it again in the next one.
- **The scope.** One policy covers citizen pages, the health endpoint and the partner API alike. Custom rules run before the managed rule set, and the first terminating match wins, so nothing later can rescue the request.

How to prove it: WAF logs (`FrontDoorWebApplicationFirewallLog`) show `Block` against the new rule names, with the monitors' and partner's `socketIP` values.

```kusto
// Shape only — check the current docs for column names
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog" and action_s == "Block"
| where TimeGenerated > ago(1d)
| summarize hits = count() by ruleName_s, socketIP_s, host_s, policy_s
| order by hits desc
```

**2. Production architectural fix**

1. **Mitigate in minutes.** Switch the two new rules' action to **Log**. Don't flip the whole policy to Detection, because that also stops the managed rules from blocking. WAF changes reach the edge within minutes.
2. **Scope the policy by route and caller.** Front Door attaches WAF policies at profile, domain or route scope, and the most specific scope wins. Give the partner its own hostname or route, such as `/partner/*`, with its own policy. That policy has no geo rule, a rate limit sized from the partner's real peak, and the Default Rule Set still on. Citizen routes keep the geo and rate rules.
3. **Exempt callers inside the block rule, not with an Allow rule.** All conditions in a rule must match, so add a negated `IPMatch` for the monitor and partner egress ranges to the geo rule. An **Allow** action ends evaluation, so the managed rules never inspect that traffic. Learn's own fallback says such requests "bypass all WAF inspection". Match on `SocketAddr`, not `RemoteAddr`, because `RemoteAddr` comes from `X-Forwarded-For`, which the client controls. A rule can hold at most ten country codes.

```json
{
  "name": "GeoBlockNonUk", "priority": 20, "ruleType": "MatchRule",
  "action": "Log",
  "matchConditions": [
    { "matchVariable": "SocketAddr", "operator": "GeoMatch",
      "negateCondition": true, "matchValue": ["GB", "ZZ"] },
    { "matchVariable": "SocketAddr", "operator": "IPMatch",
      "negateCondition": true,
      "matchValue": ["203.0.113.0/28", "198.51.100.16/29"] }
  ]
}
```
*Shape only — check the current docs. The IP ranges are documentation examples.*

4. **Narrow the rate limit.** Scope it to the expensive paths, such as sign-in and the claim form. Size the threshold from the per-edge p99, using Learn's KQL that groups requests by `pop_s`. Five-minute windows and thresholds above about 200 are enforced more accurately.
5. **Make monitors honest.** Run synthetic tests from UK locations through the real WAF path, and alert on 403s separately from 5xx.
6. **Add a rollout guardrail.**
   - Every new custom rule ships with the **Log** action for a set period, for example seven days.
   - A "would have blocked" report lists the top socket IPs and paths, and the service owner signs off before the rule moves to Block.
   - Alert on the **Web Application Firewall Request Count** metric, filtered to `Action = Block`, split by rule.

**3. Key trade-offs**

- **Per-route policies.** Precise, but more policies to keep in step. Learn suggests a profile-level baseline plus a few overrides.
- **IP exemptions.** Cheap and quick, but brittle when the partner's egress changes. Identity, such as mTLS or tokens, holds up better.
- **Log-first rollout.** Delays protection by days. Under active attack, block a narrow path at once, knowingly.
- **Socket-IP counting.** Fair to ordinary users but blind to botnets. The country, ASN and JA4 groupings (Premium, preview) penalise every legitimate client in the group.

#### Follow-up question and quick answer

> **Follow-up:** The partner moves to a cloud platform with changing egress IPs. Your IP exemption breaks again. Now what?
>
> **Quick answer:** Stop keying on IP. Put the partner on a dedicated custom domain with mutual TLS, which is GA on Front Door Premium, and validate its client certificate at the edge. Keep a generous per-IP rate limit on that route as a backstop.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [The WAF that blocked the payouts it was meant to protect](#sec-zero-trust/h-the-waf-that-blocked-the-payouts-it-was-meant-to-protect) · [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer)

## Application Gateway: the regional layer-7 tier (Q162–Q170)

### Q162. Private CA end-to-end TLS 502s behind a green probe

> **Scenario.** A UK retail bank enables TLS to its backend App Service Environment using an internal CA. Application Gateway v2 then returns 502s for 8% of requests while the health probe stays green. What is the root cause, and how do you fix certificate trust without dropping end-to-end TLS?

#### Architectural answer

**1. Root cause / core challenge**

The probe and live traffic aren't doing the same TLS handshake. For an HTTPS backend, Application Gateway v2 does three checks:

- the chain must build to a **trusted root** (a well-known CA, or a root you uploaded to the backend setting);
- the certificate's name must match the **SNI**;
- the certificate must be within its validity dates.

The SNI comes from different places:

- **Probe:** the custom probe's host name first, then the backend setting's host name.
- **Live traffic:** the backend setting's host name. If that isn't set, it's the incoming request's `Host` header.

So the probe checks one name, say `health.ase.internal`, whose certificate is perfect. The 8% are requests for other host names on the same ASE. The ASE answers each with the certificate bound to that name, and one of three things is wrong:

1. The name doesn't match, so the access log shows `ERRORINFO_UPSTREAM_SSL_CERT_MISMATCH`.
2. The PFX was bound without its intermediate. Learn requires the backend to present leaf, then intermediates; uploading the root alone doesn't fill the gap.
3. A newer issuing CA or root signed some certificates, and only the old root is uploaded.

Cases 2 and 3 show `ERRORINFO_UPSTREAM_SSL_CERT_VERIFY_ERROR`.

```kusto
AGWAccessLogs
| where TimeGenerated > ago(1h) and HttpStatus == 502
| summarize n = count() by ErrorInfo, OriginalHost, RuleName, BackendSettingName
| order by n desc
```

Then, from a VM in the gateway's VNet, compare the chains for each name: `openssl s_client -connect 10.1.2.4:443 -servername <host> -showcerts`.

```mermaid
sequenceDiagram
    participant AGW as Application Gateway v2
    participant ASE as App Service Environment
    AGW->>ASE: Probe, SNI health.ase.internal
    ASE-->>AGW: Leaf plus intermediate, root uploaded
    Note over AGW: Probe green
    AGW->>ASE: Live request, SNI from client Host header
    ASE-->>AGW: Leaf only, or a name with no match
    Note over AGW: Chain or name check fails, 502
```

**2. Production architectural fix**

1. **Contain the impact without disabling trust.** Find the failing hosts from the KQL. If one host has a name mismatch, set a **specific SNI** (`sniName`) on its backend setting temporarily, which keeps chain and expiry validation on. Don't set `validateCertChainAndExpiry` to false. That keeps encryption but drops authentication.
2. **Fix the chain at the source.** Reissue each ASE certificate as a PFX that contains leaf and intermediates in order. Make sure each one has a SAN for every host name Application Gateway sends as SNI. Learn matches on SAN first and uses the CN only when there's no SAN.
3. **Upload every live root.** Add the internal root `.cer` to each HTTPS backend setting. During a CA rollover, upload **both** the old and new roots before any certificate is reissued.
4. **Make the probe test what customers hit.** Use one backend setting and one custom probe per host name that has its own certificate. Set the probe to pick its host name from the backend setting, so probe SNI equals live SNI. A green probe then means something.
5. **Preserve the host name.** Learn recommends keeping the same host name from client to backend, so prefer binding certificates for the public names on the ASE over host-name overrides. Overrides break redirects and cookies.
6. **Add guardrails.**
   - A certificate pipeline checks the full chain and SANs, for example with `openssl verify -untrusted`, before binding.
   - An alert fires on any `ErrorInfo` starting with `ERRORINFO_UPSTREAM_SSL`.
   - The CA team's rollover runbook includes "upload the new root to the gateway first".

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Probe per host name | The probe proves what users see | More probes and backend settings to manage |
| Specific SNI as a stopgap | Restores traffic, keeps chain checks | Hides a certificate that's still wrong; remove it later |
| Relax validation | Instant fix | Any box on the ILB IP can impersonate the backend; auditors will flag it |
| Public CA for backends | No roots to upload | Doesn't work for internal-only names; more cost and process |

#### Follow-up question and quick answer

> **Follow-up:** After a V1-to-V2 migration you find backend TLS validation switched off on several settings. Who did that, and is it safe to switch back on?
>
> **Quick answer:** The enhanced cloning script relaxes chain, expiry and SNI validation by default for HTTPS backends. Turn it back on one backend setting at a time, after uploading the right roots and running the openssl check per host name, with a backend health check before each step.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [The certificate problem, fixed at the root](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root)

### Q163. Minimum capacity for an 08:00 fivefold surge

> **Scenario.** A telecom's self-care portal on an autoscaling Application Gateway v2 returns 503s for about 90 seconds every weekday at 08:00, when traffic rises fivefold in under a minute. Autoscale catches up eventually. How do you set minimum capacity, and how do you justify its standing cost to finance?

#### Architectural answer

**1. Root cause / core challenge**

Autoscale reacts, and new instances take time. On the Standard and Network Isolated tiers, Learn says a new instance takes **about three to five minutes** to provision. A fivefold rise in under a minute outruns that. The instances that are already running saturate, and requests fail until capacity arrives. With a minimum instance count near zero, the gateway enters 08:00 sized for 07:59.

Each instance gives at least **10 capacity units (CU)**. One CU is the highest of three measures:

- one compute unit;
- 2,500 persistent connections;
- 2.22 Mbps of throughput.

On WAF_v2, one compute unit handles only about 10 concurrent requests per second (Learn's guidance). A WAF gateway therefore saturates far sooner than a request-count estimate suggests.

How to prove it:

- Split the 503s: if `ServerStatus` is also 503, the **backend** is the bottleneck, not the gateway.
- Chart `CapacityUnits`, `ComputeUnits` and `FixedBillableCapacityUnits` for 07:50–08:10.
- Check the maximum instance count. It defaults to 10 if unset.

```kusto
AGWAccessLogs
| where TimeGenerated between (datetime(2026-12-08 07:55) .. datetime(2026-12-08 08:10))
| where HttpStatus >= 500
| summarize n = count() by bin(TimeGenerated, 30s), HttpStatus, ServerStatus, ErrorInfo
```

**2. Production architectural fix**

1. **Size the floor from data.** Use illustrative numbers: if the 08:00–08:05 peak needs 45 CU, add 25% headroom to get 56 CU. That rounds up to **6 instances**, or 60 CU. Learn allows a minimum of 0–100 and a maximum of 0–125.
2. **Choose between a permanent and a scheduled floor.**
   - Permanent: set minimum = 6.
   - Scheduled: keep a small permanent floor, for example 2, and raise it to 6 at **07:40** on weekdays. That leaves time for the three-to-five-minute provisioning. Lower it again at 10:00. There's no native schedule, so use an Automation runbook or a timer-triggered Function with managed identity.

```bash
# Shape only — check the current docs
az network application-gateway update -g rg-selfcare -n agw-selfcare \
  --set autoscaleConfiguration.minCapacity=6
```

3. **Test that the scheduled change is harmless.** Learn notes that a configuration update ends ongoing connections once the connection-draining timeout expires. Run the change in a pre-production window first, and set draining above your longest download.
4. **Reduce the CU per request.** Cache static assets at Front Door. Reuse TLS sessions. Keep WAF exclusions tight, so the gateway does less work per request.
5. **Watch the newer platform.** The **Accelerated** deployment tier (preview) gives sub-minute scale-out. During preview it has no WAF or Private Link, it's only in some regions, and an existing gateway can't change tier. Note it for the roadmap, not this quarter.
6. **Add a guardrail.** Alert when `CapacityUnits` reaches 80% of `FixedBillableCapacityUnits` at 07:55, so the floor is re-sized before the business grows into it.

**Justifying the cost to finance.** Billing is a fixed hourly charge plus CU-hours. The CU-hours billed each hour are the higher of reserved and used, and a partial hour counts as a full hour. Multiply the extra CU-hours below by the current WAF_v2 CU-hour rate for your region from the [pricing page](https://azure.microsoft.com/pricing/details/application-gateway/); Learn's pricing guide has worked examples.

| Option | Extra CU-hours per month (illustrative) | Relative cost |
|---|---|---|
| Permanent floor of 6, off-peak use about 12 CU | (60 − 12) × 730 = 35,040 | about 18 times the scheduled floor |
| Scheduled floor, 07:00–10:00 on 22 weekdays, use about 30 CU in that window | (60 − 30) × 3 × 22 = 1,980 | 1 |

Set that against about **33 minutes a month** of 503s (90 s × 22 days) at the busiest moment of the day. Each failed self-service session that becomes a contact-centre call has a cost finance already knows.

**3. Key trade-offs**

- **Permanent floor.** Simple, and it also covers unplanned surges, such as a network outage that sends customers to self-care. It's the dearest option.
- **Scheduled floor.** Cheap, but it only covers spikes you know about. It also adds a runbook that can fail, so alert when it doesn't run.
- **Manual scaling.** Predictable, but Learn warns that traffic above the provisioned capacity is lost, and it removes zonal resilience headroom.
- **Edge caching.** Cuts CU use permanently, but needs careful cache keys.

#### Follow-up question and quick answer

> **Follow-up:** A mobile-network incident at 14:00 sends traffic up tenfold with no warning. Your scheduled floor is at 2. What protects you?
>
> **Quick answer:** A permanent floor sized for a reasonable unplanned surge, not 2, plus a higher maximum so autoscale isn't capped. At the edge, shed or queue low-value routes with Front Door rules, and serve a cached status page, so self-care fails gracefully while instances arrive.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits)

### Q164. Zero-downtime move from a retired v1 gateway

> **Scenario.** An insurer discovers an Application Gateway v1 still carrying 35 listeners and custom rewrites after v1 was retired in April 2026, leaving it unsupported and at risk of being stopped. Walk me through a zero-downtime move to v2, including the new public IP, DNS TTLs and pre-cut-over tests.

#### Architectural answer

**1. Root cause / core challenge**

Application Gateway v1 **retired on 28 April 2026**. It has no SLA and no support. Learn warns that remaining v1 deployments can see traffic disruption as Microsoft blocks the data path and deletes the resources, after notifying the owner. Every day it runs is unmanaged risk.

The technical traps:

- **New IP and subnet.** V2 needs its own subnet, because the scripts can't place it in the v1 subnet, and it gets a new frontend IP. Anything that allowlists the old gateway breaks, on either side.
- **Rewrites.** Header and URL rewrite sets are a **v2-only** feature. So the v1 "custom rewrites" are really redirect configurations, path maps, backend-path overrides, or logic in the backends. Inventory them before you try to reach parity.
- **Behaviour differences.**
   - V2 needs **trusted root certificates** instead of v1 authentication certificates.
   - Without SNI, v2 returns the certificate of the highest-priority HTTPS rule, not the basic listener's.
   - TLS 1.0 and 1.1 support ended on 31 August 2025.
   - The default CRS 3.0 rule set should move to DRS 2.2.

**2. Production architectural fix**

1. **Freeze and inventory.**
   - Export the v1 configuration (`Get-AzApplicationGateway`, saved as JSON in Git).
   - List the 35 listeners, their certificates, probes, redirects, path maps and WAF settings.
   - Find every IP allowlist that names the old gateway: backend NSGs, App Service access restrictions, partner firewalls.
2. **Clone the configuration.**
   - Run the **enhanced cloning script** (`AzureAppGWClone`, PowerShell Gallery) into a new subnet, with autoscale on and a WAF policy name.
   - Check whether the VNet forces egress through a firewall. If it does, use the **Network Isolated** tier, which supports a deny-all outbound NSG and a UDR to a firewall or NVA.
   - The script **relaxes backend TLS validation** by default. Upload the roots and switch validation back on before cut-over (see [Q162](#sa-m04/h-q162-private-ca-end-to-end-tls-502s-behind-a-green-probe)).
3. **Reach parity, then improve.** Move WAF to DRS 2.2 in Detection mode, and tune it from the logs. Recreate the redirects exactly. Add rewrite sets only after cut-over.
4. **Open the new path.** Add the v2 subnet to every backend allowlist. Give partners the new public IP to allow **alongside** the old one, weeks ahead.
5. **Test before cut-over.** Run every listener against both gateways and diff the results. Also check non-SNI behaviour with `openssl s_client` without `-servername`.

```bash
V1=203.0.113.10; V2=203.0.113.20     # illustrative addresses
while read host path; do
  for ip in $V1 $V2; do
    curl -s -o /dev/null --resolve "$host:443:$ip" \
      -w "$ip $host$path %{http_code} %{redirect_url} %{ssl_verify_result}\n" \
      "https://$host$path"
  done
done < listeners.txt > parity.txt   # every v1 line must match its v2 twin
```

6. **Cut over by DNS, so both gateways stay live.**
   - Lower record TTLs to 60–300 s at least one old-TTL period ahead; 48 hours is safer.
   - For CNAME records, Learn suggests **weighted Traffic Manager** over both gateways' DNS labels, shifting 5%, then 25%, then 100%.
   - Watch v1 access logs drain towards zero, since some resolvers ignore TTLs.
7. **Use the public IP retention script only when you must.** `AzureAppGWIPMigrate` moves the v1 Basic IP, converted to Standard, onto v2. That's for clients that hard-code the IP. Learn states it causes about **one to five minutes of downtime**, is **irreversible**, needs both gateways in one subscription, and fails on DNS labels that start with a digit. That isn't zero downtime, so schedule it in a window.
8. **Plan the rollback.** Until v1 has been idle for a week, rollback means reverting the DNS records. Rollback after an IP swap is impossible. Remember that v1 itself may be stopped at any time, so keep the rollback window short.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| DNS cut-over | Zero downtime, reversible | Slow resolvers, and partner allowlists need the new IP |
| IP retention script | No client changes | Up to about 5 minutes of downtime, no way back |
| Parity first, features later | Fewer variables at cut-over | Two change windows |
| Consolidating gateways now | Lower fixed cost (Learn suggests 3:1) | Bigger blast radius in a risky migration |

#### Follow-up question and quick answer

> **Follow-up:** Leadership asks to skip v2 and go straight to Front Door, since you're migrating anyway. Do you agree?
>
> **Quick answer:** Not under a retirement deadline. Move to v2 like for like first, because v1 can be stopped at any time. Then judge Front Door direct-to-origin per application as a separate, reversible change, using the chaining test in [Q165](#sa-m04/h-q165-when-front-door-to-application-gateway-chaining-pays).

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Guardrails checklist](#az-load-balancing/h-guardrails-checklist)

### Q165. When Front Door to Application Gateway chaining pays

> **Scenario.** A SaaS company chains Front Door to an Application Gateway in each of three regions. It pays for two WAFs, and double TLS handshakes add 40 ms at p50. When is the chained design justified, and when would you remove Application Gateway entirely?

#### Architectural answer

**1. Root cause / core challenge**

Each request crosses **two layer-7 proxies**. That means two TLS terminations, two WAF evaluations, and three WAF_v2 gateways, each with a fixed charge plus capacity units. The real question isn't "is defence in depth good?". It's **what does Application Gateway do that Front Door Premium can't?**

Front Door Premium now covers most of the classic reasons for chaining:

- **Private Link origins** for App Service, Blob Storage, static websites, internal load balancers (including AKS), API Management, Application Gateway and Container Apps;
- **client mTLS**, now GA;
- **path-based routes and rule sets**;
- the **full WAF**, with DRS, bot rules and rate limits.

How to prove where the 40 ms goes:

- Compare Front Door's origin latency with the gateway's own `TimeTaken`, `ServerResponseLatency` and `WafEvaluationTime` in `AGWAccessLogs`.
- The gateway's overhead is roughly `TimeTaken − ServerResponseLatency`.
- Count WAF blocks per tier. If the regional WAF almost never blocks anything the edge passed, it's a second copy, not depth.

**2. Production architectural fix**

**Keep the chain when at least one of these is true:**

1. **The origins have no Private Link front.** VMs or scale sets with many path-routed pools inside a VNet, where one regional L7 ingress is simpler than an internal load balancer plus Private Link service per pool.
2. **The same gateway serves private traffic.** On-premises or internal users reach it through a private listener that never touches Front Door. There, the regional WAF does real work.
3. **You need regional L7 features the edge lacks.** Examples are NTLM or Kerberos passthrough (dedicated backend connections), very long requests (Learn allows up to 24 hours to private backends), or a revocation model beyond OCSP, which is all Front Door checks.

**Remove Application Gateway when the origins are supported Private Link targets**, which is the common SaaS case of App Service, Container Apps, APIM, or AKS behind an internal load balancer:

1. Add a **new origin group** of Private Link origins in each region, and approve each private endpoint. Learn doesn't allow public and private origins in the same group.
2. Move route by route, keeping the old origin group as a fallback for a bake period.
3. Run **one WAF**, at the edge. Port any gateway-only custom rules and exclusions first.
4. **Mind the limits.**
   - Each Front Door regional Private Link cluster allows **7,200 RPS per profile**. Above that, add origins that use different Private Link regions.
   - Private Link is only offered in regions with availability zones.
   - Behind an internal load balancer and Private Link service, the TCP source is NATed, so read the caller from `X-Forwarded-For` (see [Q117](#sa-m03/h-q117-recovering-caller-identity-behind-private-link-service)).
5. **Remove the gateways** after the bake, and delete their public IPs.

**If you keep the chain, make it cheaper.** Downgrade the gateways to **Standard_v2**, with no second WAF. Reach them from Front Door through **Private Link**, so there's no public listener to protect. Keep a WAF policy only on any private listener that internal users reach directly.

```mermaid
flowchart TD
    S["Regional origin today"] --> D1{"Supported Private Link origin:<br/>App Service, ILB, APIM, Container Apps?"}
    D1 -->|"yes"| D2{"Needs regional L7 the edge lacks:<br/>internal listener, NTLM, long requests?"}
    D1 -->|"no: VMs, many private pools"| KEEP["Application Gateway<br/>Standard_v2 behind Private Link"]
    D2 -->|"no"| DIRECT["Azure Front Door<br/>Premium, Private Link to origin"]
    D2 -->|"yes"| KEEP
    DIRECT --> ONE["One WAF policy at the edge"]
    KEEP --> ONE
```

**3. Key trade-offs**

| Design | Gain | Cost |
|---|---|---|
| Front Door direct to Private Link | One TLS hop, one WAF, origin unreachable from the internet | Regional cluster RPS limit; you lose regional L7 features |
| Chain with Standard_v2 | Keeps regional L7, one WAF | Still an extra hop and gateway cost |
| Chain with two WAFs | A WAF on internal paths too | Double tuning, double false positives, highest cost |

#### Follow-up question and quick answer

> **Follow-up:** Security says two WAFs are defence in depth and refuses to drop one. How do you answer?
>
> **Quick answer:** Two copies of the same managed rule set, one hop apart, inspect the same decrypted request. They add cost and false positives, not independent coverage. Real depth is an edge WAF, plus an origin unreachable except through Private Link, plus authorisation in the app, plus per-tenant rate limits in the API gateway.

> 🔗 **Go deeper:** [Chaining: when Front Door to Application Gateway is right, and when it's waste](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste) · [Choosing the chain](#az-load-balancing/h-choosing-the-chain) · [Front Door in front of AGC, or of any gateway](#k8s-ingress-gateway/h-front-door-in-front-of-agc-or-of-any-gateway)

> **Coming next:** Q166–Q170 finish this section, then Azure Load Balancer: layer-4 traffic and zone resilience (Q171–Q177).

## Sources

- [Front Door health probes](https://learn.microsoft.com/en-us/azure/frontdoor/health-probes)
- [Front Door traffic routing methods](https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods)
- [Front Door origins and origin groups](https://learn.microsoft.com/en-us/azure/frontdoor/origin)
- [Configure Front Door origins](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/how-to-create-origin)
- [Microsoft.Cdn/profiles/originGroups template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.cdn/profiles/origingroups)
- [Front Door best practices](https://learn.microsoft.com/en-us/azure/frontdoor/best-practices)
- [Monitor Front Door (access and health probe logs)](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-diagnostics)
- [Front Door monitoring data reference (metrics)](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door-reference)
- [Front Door caching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Purge cache in Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/cache-purge)
- [Front Door rule set actions](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-rules-engine-actions)
- [Front Door rule set match conditions](https://learn.microsoft.com/en-us/azure/frontdoor/rules-match-conditions)
- [Secure your origin with Private Link in Front Door Premium](https://learn.microsoft.com/en-us/azure/frontdoor/private-link)
- [Connect Front Door Premium to an App Service origin with Private Link](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/how-to-enable-private-link-web-app)
- [Front Door end-to-end TLS](https://learn.microsoft.com/en-us/azure/frontdoor/end-to-end-tls)
- [Troubleshoot common Front Door issues](https://learn.microsoft.com/en-us/troubleshoot/azure/front-door/troubleshoot-issues)
- [Secure traffic to Front Door origins](https://learn.microsoft.com/en-us/azure/frontdoor/origin-security)
- [Set up App Service access restrictions](https://learn.microsoft.com/en-us/azure/app-service/app-service-ip-restrictions)
- [App Service access restrictions overview](https://learn.microsoft.com/en-us/azure/app-service/overview-access-restrictions)
- [az afd profile CLI reference](https://learn.microsoft.com/en-us/cli/azure/afd/profile?view=azure-cli-latest)
- [Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq)
- [CDN Standard from Microsoft (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/cdn/classic-cdn-retirement-faq)
- [Front Door classic to Standard/Premium tier migration](https://learn.microsoft.com/en-us/azure/frontdoor/tier-migration)
- [Front Door domains, validation and managed certificates](https://learn.microsoft.com/en-us/azure/frontdoor/domain)
- [Apex domains in Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/apex-domain)
- [Front Door pricing comparison between tiers](https://learn.microsoft.com/en-us/azure/frontdoor/understanding-pricing)
- [Front Door routing (composite route) limits](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-routing-limits)
- [Azure subscription and service limits: Front Door](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Troubleshoot common Front Door issues (504 OriginTimeout)](https://learn.microsoft.com/en-us/azure/frontdoor/troubleshoot-issues)
- [Monitor Azure Front Door: access log fields](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door)
- [Front Door HTTP headers protocol support](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-http-headers-protocol)
- [Host name preservation (Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/best-practices/host-name-preservation)
- [ASP.NET Core behind proxies and load balancers](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer)
- [Kestrel options](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/servers/kestrel/options)
- [KestrelServerLimits.MinRequestBodyDataRate](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.server.kestrel.core.kestrelserverlimits.minrequestbodydatarate)
- [App Service web request times out after 230 seconds](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service)
- [Understanding block blobs (Put Block, Put Block List)](https://learn.microsoft.com/en-us/rest/api/storageservices/understanding-block-blobs--append-blobs--and-page-blobs)
- [Create a user delegation SAS](https://learn.microsoft.com/en-us/rest/api/storageservices/create-user-delegation-sas)
- [Front Door WAF rate limiting](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [Front Door WAF custom rules](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-custom-rules)
- [Front Door WAF geo-filtering](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-geo-filtering)
- [WAF on Front Door overview: scopes, modes, actions](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview)
- [Front Door WAF exclusion lists](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-exclusion)
- [Front Door WAF monitoring and logging](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-monitor)
- [Application Gateway end-to-end TLS overview](https://learn.microsoft.com/en-us/azure/application-gateway/ssl-overview)
- [Application Gateway backend health troubleshooting](https://learn.microsoft.com/en-us/troubleshoot/azure/application-gateway/application-gateway-backend-health-troubleshooting)
- [Application Gateway backend settings and HTTPS validation](https://learn.microsoft.com/en-us/azure/application-gateway/configuration-http-settings)
- [Application Gateway monitoring data reference](https://learn.microsoft.com/en-us/azure/application-gateway/monitor-application-gateway-reference)
- [AGWAccessLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/agwaccesslogs)
- [Application Gateway v2 scaling and zone redundancy](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-autoscaling-zone-redundant)
- [Understanding Application Gateway pricing](https://learn.microsoft.com/en-us/azure/application-gateway/understanding-pricing)
- [Application Gateway pricing page](https://azure.microsoft.com/pricing/details/application-gateway/)
- [Application Gateway deployment tiers](https://learn.microsoft.com/en-us/azure/application-gateway/deployment-tier)
- [Application Gateway v1 retirement](https://learn.microsoft.com/en-us/azure/application-gateway/v1-retirement)
- [Migrate Application Gateway v1 to v2](https://learn.microsoft.com/en-us/azure/application-gateway/migrate-v1-v2)
- [Application Gateway header and URL rewrite](https://learn.microsoft.com/azure/application-gateway/rewrite-http-headers-url)
- [Front Door mutual TLS](https://learn.microsoft.com/en-us/azure/frontdoor/mutual-tls)
