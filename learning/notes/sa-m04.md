---
title: Module 4 answers · Edge Delivery, Load Balancing & API Gateways (Q151–Q200)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full architectural answers to the Module 4 scenarios on Azure Front Door, Application Gateway, Azure Load Balancer, Traffic Manager and API Management, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 4 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover Azure Front Door global routing, caching and Private Link origins; Application Gateway as the regional layer-7 tier; Azure Load Balancer and zone resilience; Traffic Manager and DNS-based entry; and API Management topology and policies.

**All 50 answers are here: Q151–Q200.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-4-edge-delivery-load-balancing-api-gateways-q151-q200), and the next module continues in [Module 5 answers](#sa-m05). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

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

### Q166. Mutual TLS for 200 partners without header spoofing

> **Scenario.** A payments processor must enforce mutual TLS for 200 partner systems and pass each verified client identity to its backends. Where do you terminate mTLS, how do you handle revocation and certificate renewal across partners, and what header-spoofing gap must you close behind the gateway?

#### Architectural answer

**1. Root cause / core challenge**

Three separate problems hide in one requirement:

- **Where trust is decided.** Application Gateway v2 in **strict mode** checks the client certificate against trusted CA chains in an **SSL profile**, returning 400 if it's missing or invalid. Limits: **100 chains per SSL profile, 200 per gateway**, each file at most **25 KB** including the root.
- **How trust anchors scale.** If each partner brings its own CA, 200 partners use the gateway's entire chain budget. There's no headroom for the overlap a CA rollover needs.
- **How identity crosses the proxy.** The backend never sees the certificate, only headers the gateway writes from the mutual-authentication server variables: `client_certificate` (PEM), `client_certificate_fingerprint` (SHA1), `client_certificate_subject`, `client_certificate_issuer`, `client_certificate_serial` and `client_certificate_verification`.

That last point is the spoofing gap. Front Door drops client-sent `X-Azure-ClientCert*` headers, but Learn doesn't say Application Gateway strips your custom names, so treat them as forgeable. If one rule lacks the rewrite, a partner can send `X-Client-Cert-Subject: CN=partner-007` and the backend believes it. So can anything that reaches the backend directly.

How to prove it:

- The access log fields `sslClientVerify`, `sslClientCertificateFingerprint` and `sslClientCertificateIssuerName` show what was checked, and how many distinct issuers you trust.
- Send a forged header through every listener and straight at the backend IP, and see what the app logs as the caller.

```mermaid
flowchart LR
    P["Partner system<br/>client certificate"] --> AGW["Application Gateway<br/>strict mTLS plus OCSP"]
    AGW --> RW["Rewrite set:<br/>overwrite identity headers"]
    RW --> API["Payments API<br/>maps fingerprint to partner"]
    X["Forged header,<br/>direct to backend"] -.->|"blocked by NSG"| API
    AGW -.->|"OCSP lookup"| OC["Partner CA<br/>OCSP responder"]
```

**2. Production architectural fix**

1. **Terminate at Application Gateway v2 in strict mode** for a regional payments API. Choose **Front Door Premium** mTLS instead only if you need a global edge ([Q165](#sa-m04/h-q165-when-front-door-to-application-gateway-chaining-pays) covers that choice). It is GA, allows two CA certificates for rollover, checks OCSP by default and strips spoofed headers, but disables caching on mTLS routes. **APIM** can validate certificates with `validate-client-certificate`, but behind Application Gateway it receives only the forwarded header.
2. **Own the trust anchor.** Run a dedicated partner issuing CA. Each partner submits a CSR and gets a client-auth certificate. The SSL profile then holds one or two chains instead of 200. Turn on **verify client certificate issuer DN**, and upload one chain per file, as Learn advises.
3. **Revocation.** Enable OCSP (`verify-client-revocation=OCSP`). CRL isn't supported. The responder named in each certificate's AIA must be highly available and reachable from the gateway subnet. If it isn't, Learn says every request fails with 400. The first request can fail on an empty OCSP cache, so partners need a retry. For instant offboarding, also hold a deny list of fingerprints in the app or APIM.
4. **Renewal.** Issue short-lived certificates, for example 180 days (illustrative), and accept old and new fingerprints during a 30-day overlap. Alert on `notAfter` dates from your issuance registry.
5. **Close the spoofing gap.** Attach one rewrite set to every mTLS rule, with **unconditional** set actions that overwrite the headers from server variables. Lock the backend to the gateway subnet (NSG or access restrictions). The app rejects any request whose `X-Client-Cert-Verify` isn't `SUCCESS`, and maps the **fingerprint** to a partner ID, never the subject string alone.

```bicep
// Shape only — check the current docs
rewriteRules: [{
  name: 'overwrite-client-identity'
  ruleSequence: 100
  conditions: []          // unconditional: client-sent values never survive
  actionSet: { requestHeaderConfigurations: [
    { headerName: 'X-Client-Cert-Fingerprint', headerValue: '{var_client_certificate_fingerprint}' }
    { headerName: 'X-Client-Cert-Serial',      headerValue: '{var_client_certificate_serial}' }
    { headerName: 'X-Client-Cert-Issuer',      headerValue: '{var_client_certificate_issuer}' }
    { headerName: 'X-Client-Cert-Verify',      headerValue: '{var_client_certificate_verification}' }
  ]}
}]
```

6. **Add guardrails.** CI fails any listener with an SSL profile but no identity rewrite set. A weekly synthetic test sends a forged header and expects a rejection.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Your own partner CA | One or two trust anchors, revocation you control | You run a PKI and an OCSP responder |
| Partners' own CAs | No onboarding work for partners | Uses the 200-chain budget; their outages become yours |
| Front Door Premium | Edge mTLS, spoofed headers dropped | No caching on mTLS routes; downtime to enable on existing domains |

#### Follow-up question and quick answer

> **Follow-up:** A partner's private key leaks on a Friday night, and the revocation won't show in OCSP for hours. What do you do?
>
> **Quick answer:** Add the fingerprint to the deny list in the app or APIM, which takes effect at once. Then revoke at your CA and issue a replacement with a new key pair. Owning the CA is what makes the revocation step fast.

> 🔗 **Go deeper:** [TLS from end to end](#az-load-balancing/h-tls-from-end-to-end) · [mTLS: when it beats managed identity, and when it's overkill](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill) · [The certificate problem, fixed at the root](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root)

### Q167. Key Vault rotation stalls after a vault rebuild

> **Scenario.** An airline's Application Gateway keeps serving an expiring certificate two days after the new version landed in Key Vault. The vault was recently rebuilt, and new vaults now default to Azure RBAC. Walk me through the failure chain and a rotation design that alerts long before expiry.

#### Architectural answer

**1. Root cause / core challenge**

Timing isn't the cause. Instances poll Key Vault **every four hours**, and any gateway change forces an immediate check. Two days is about 12 polls, so a link is broken:

1. **The reference points at the wrong thing.** The listener's `keyVaultSecretId` still names the **old** vault, or it includes a **version** segment. Either way the gateway happily re-reads the old certificate. The renewal pipeline now writes to the rebuilt vault, so nothing new ever appears where the gateway looks.
2. **Repointing would fail on permissions.** A vault created with control-plane API **2026-02-01** or later defaults to **Azure RBAC** (`enableRbacAuthorization = true`). The IaC still declares access policies for the gateway's user-assigned identity, and on an RBAC vault those grant nothing. The identity needs **Key Vault Secrets User**. If the vault was rebuilt by recovering a soft-deleted one, Learn notes that role assignments aren't preserved.
3. **The network may block it too.** A private endpoint needs the `privatelink.vaultcore.azure.net` zone linked to the gateway's VNet. A vault firewall needs the trusted-services exception.
4. **The alerts watch the wrong object.** The expiry alert watches the vault, where the new certificate is fine, not the certificate the gateway serves.

The served-but-old certificate is the warning sign. Learn says that when the gateway can't read the vault or find the object, it **disables the listener**, and clients see `ERR_SSL_UNRECOGNIZED_NAME_ALERT`. Repoint to the new vault before the role exists, and an expiry becomes an outage.

How to prove it:

- `az network application-gateway ssl-cert list --query "[].{n:name,id:keyVaultSecretId}"` shows which vault the reference names, and whether it has a version.
- `az keyvault show --query properties.enableRbacAuthorization` on the new vault.
- `az role assignment list --assignee <identity principal ID> --scope <new vault ID>`.
- Advisor's **Resolve Azure Key Vault issue for your Application Gateway** recommendation, and Resource Health.

**2. Production architectural fix**

1. **Grant first.** Assign Key Vault Secrets User to the gateway identity on the new vault (secret scope is enough). Role assignments take minutes to propagate, so wait.
2. **Then repoint.** Point the listener at the **versionless** secret ID in the new vault. The update forces a fetch, so the new certificate is presented at once. Keep the old vault untouched until the handshake check below passes. It's your rollback.
3. **Make it declarative.** One Bicep deployment sets `enableRbacAuthorization: true` explicitly and creates the role assignment, private DNS zone link and gateway reference. CI fails any `keyVaultSecretId` that contains a version.
4. **Alert on what is served, long before expiry.**
   - Subscribe Event Grid to `Microsoft.KeyVault.CertificateNearExpiry` (fires 30 days before expiry) and `CertificateNewVersionCreated`.
   - On a new version, a Function waits over four hours, then pages if the served certificate isn't the latest.
   - An external synthetic check alerts at 30, 14 and 7 days left on the served certificate.
   - Add Advisor and Resource Health alerts for the gateway.

```bash
# Shape only — check the current docs; names are illustrative
HOST=www.example-air.com; KV=kv-edge-certs-02; CERT=www-example-air
served=$(echo | openssl s_client -connect $HOST:443 -servername $HOST 2>/dev/null \
  | openssl x509 -noout -fingerprint -sha1 | cut -d= -f2 | tr -d :)
latest=$(az keyvault certificate show --vault-name $KV -n $CERT \
  --query x509ThumbprintHex -o tsv)
[ "$served" = "$latest" ] || echo "DRIFT: gateway serves $served, vault holds $latest"
```

5. **Govern.** Assign the built-in "Azure Key Vault should use Azure RBAC" policy (in preview at the time of writing). Add a runbook step for any vault rebuild: "grant gateway identities before repointing". See [Q8](#sa-m01/h-q8-moving-40-apps-to-key-vault-references) for the same lesson with App Service references.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Versionless reference | Rotation is automatic | Up to four hours of lag; a bad certificate goes live by itself |
| Versioned reference bumped by the pipeline | Change at a time you choose | Someone has to run it, which is how certificates expire |
| PFX uploaded to the gateway | Never disabled by vault faults | Manual rotation; secrets handled by people |
| Role at secret scope | Least privilege | One assignment per certificate to manage |

#### Follow-up question and quick answer

> **Follow-up:** Security wants each new certificate to go live in a change window, not whenever the four-hour poll runs. How?
>
> **Quick answer:** Use a versioned secret ID, and have the pipeline switch it to the new version inside the window. Any gateway update forces an immediate fetch, so the certificate goes live when the change lands. Keep the drift check, because a versioned reference never rotates by itself.

> 🔗 **Go deeper:** [5. Near-expiry events to a rotation Function](#sec-managed-identity/h-5-near-expiry-events-to-a-rotation-function) · [Q32. Key Vault: Azure RBAC or access policies?](#sec-interview-tier2/h-q32-key-vault-azure-rbac-or-access-policies-what-changed-recently) · [Key Vault certificates: when the certificate must live in Azure](#k8s-ingress-gateway/h-key-vault-certificates-when-the-certificate-must-live-in-azure)

### Q168. Oversized SSO cookies and group overage 400s

> **Scenario.** A clinic-scheduling platform behind Application Gateway with WAF starts returning intermittent 400s after a single sign-on change makes session cookies much larger. Only users with many group memberships are affected. What is the root cause, and do you fix it at the gateway, the identity provider or the app?

#### Architectural answer

**1. Root cause / core challenge**

The SSO change, for example switching the groups claim to **All groups** and saving tokens in the session, put every group ID into the authentication cookie. ASP.NET Core cookie authentication stores the whole ticket: claims, plus tokens when `SaveTokens` is on. It splits the ticket into chunked cookies of about 4 KB each, and the browser sends **all of them on every request**.

Illustrative arithmetic: 180 groups × about 39 bytes per quoted GUID ≈ 7 KB of group IDs. That appears in the claims and again in the saved ID token. Add encryption and base64 overhead, and the `Cookie` header passes 20–30 KB before any analytics or affinity cookies.

Then the limits bite. They are fixed, and the WAF isn't the culprit:

| Hop | Limit (Learn) |
|---|---|
| Application Gateway, total request headers | **32 KB**, fixed; logged as `ERRORINFO_REQUEST_HEADER_TOO_LARGE` |
| Application Gateway over HTTP/2 | **16 KB** of headers, **8 KB** per field |
| WAF policy | Body and file-upload limits only; no header-size setting |
| Kestrel `MaxRequestHeadersTotalSize` | 32 KB by default |

"Intermittent" follows from that table. It depends on the user's group count, whether the browser negotiated HTTP/2, which other cookies are present, and whether a refresh just added tokens.

There's a twist. Users with **more than 200 groups** (150 for SAML) get no `groups` claim at all. Entra sends the overage indicator (`_claim_names` pointing at `_claim_sources`) instead. So the heaviest users have *small* cookies. The 400s hit the band just under the limit. And if the app ignores the overage claim, users above it silently lose their authorisation.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(24h) and HttpStatus == 400
| summarize n = count(), p50 = percentile(ReceivedBytes, 50), p95 = percentile(ReceivedBytes, 95)
    by ErrorInfo, ServerStatus, HttpVersion
```

- No `ServerStatus` (null or 0) with the header error means the **gateway** rejected the request.
- A `ServerStatus` of 400 means the **backend** did.
- An affected clinician's HAR file shows the cookie sizes.

**2. Production architectural fix**

The gateway can't be tuned, so the fix lives at the identity provider and in the app.

1. **Mitigate today.** Set `SaveTokens = false` if the app doesn't call APIs with the user's token. If the logs show the 400s concentrated on HTTP/2, temporarily disabling HTTP/2 on the listener moves those users from the 16 KB limit to the 32 KB one (check the current docs, and remove it once fixed).
2. **Fix at the identity provider.** Define **app roles** (Scheduler, ClinicManager, Auditor) and assign groups to them. The token carries a `roles` claim with a handful of values instead of hundreds of GUIDs. The quicker alternative, **Groups assigned to the application**, counts direct membership only and needs a P1 licence.
3. **Fix in the app.**
   - Keep the session server-side, so the cookie holds only a reference.
   - Detect `_claim_names` or `hasgroups` and fetch membership from Microsoft Graph (`transitiveMemberOf`), cached server-side.
   - Authorise on roles, not group GUIDs.

```csharp
// Shape only — check the current docs
builder.Services.AddStackExchangeRedisCache(o => o.Configuration = redisConnection);
builder.Services.AddSingleton<ITicketStore, DistributedCacheTicketStore>(); // your class
builder.Services.AddOptions<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme)
    .Configure<ITicketStore>((o, store) => o.SessionStore = store);  // cookie = session key only
builder.Services.Configure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme,
    o => o.SaveTokens = false);
```

4. **Use the gateway for visibility only.** Alert on `ERRORINFO_REQUEST_HEADER_TOO_LARGE`. Add a custom 400 error page that tells users to sign out and back in.
5. **Add guardrails.**
   - Pre-production test users with 0, 150, 199 and 250 groups.
   - A CI test fails if the heaviest user's `Cookie` header exceeds a budget, for example 8 KB (illustrative).
   - Any change to token configuration needs review by the identity team.

**3. Key trade-offs**

- **App roles.** Small tokens and meaningful names, but roles need assigning and governing, and changes appear only on the next sign-in.
- **Server-side session.** Tiny cookies, but Redis becomes a dependency of sign-in. Size it, and make it zone-redundant.
- **Graph lookups for overage.** Always correct, but they add latency and Graph throttling risk, so cache them.
- **Disabling HTTP/2.** A quick stopgap that costs multiplexing on every page. Treat it as temporary.

#### Follow-up question and quick answer

> **Follow-up:** After the fix, a clinician with 260 groups can't open the admin screen, but a colleague with 190 can. Bug or feature?
>
> **Quick answer:** It's the overage. Above 200 groups the token carries `_claim_names` instead of `groups`, and the app treated "no groups" as "no access". Authorise on app roles, or detect the overage and query Graph. Never infer membership from the claim's absence.

> 🔗 **Go deeper:** [Group overage and token bloat](#sec-entra-authz/h-group-overage-and-token-bloat) · [Scopes, app roles and groups: three different questions](#sec-entra-authz/h-scopes-app-roles-and-groups-three-different-questions) · [Hard boundaries, quotas and limits](#az-load-balancing/h-hard-boundaries-quotas-and-limits)

### Q169. Checkout resets when VMs leave the pool

> **Scenario.** An online grocer removes VMs from an Application Gateway backend pool during each deployment, and about 1% of in-flight checkouts fail with connection resets. What do connection draining, probe timing and deployment order each contribute, and how do you make releases invisible to shoppers?

#### Architectural answer

**1. Root cause / core challenge**

Removing a VM from the pool feels surgical, but it's a **gateway configuration update**. Three mechanisms then collide:

- **Connection draining.** A deregistering member gets no new connections, and existing ones are kept until the timeout. That's **30 seconds** when draining isn't enabled, or **1–3,600 seconds** when it is. Learn documents one exception: requests bound by **gateway-managed session affinity** keep going to the deregistering VM. A checkout that relies on an affinity cookie keeps landing on the VM the script is about to stop.
- **Deployment order.** The script removes the VM, then stops the app seconds later, without waiting for draining or for in-flight payment calls. Those requests die with `ERRORINFO_UPSTREAM_CLOSED_CONNECTION`.
- **The configuration-update caveat.** Learn notes that a configuration update terminates ongoing connections once the draining timeout expires. With two pool edits per VM per release, long requests on *other* VMs get cut too ([Q163](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge) met the same caveat).
- **Probe timing on the way back.** A v2 gateway treats a new member as unhealthy until its first successful probe. That's safe only if the probe path proves the app is ready. A static `/` that returns 200 while the payment client is still warming sends the first checkouts to a cold VM.

Illustrative arithmetic: with 10 VMs, each release takes each VM out once. If a small share of a VM's sessions is mid-checkout or pinned to it when it stops, about 1% of checkouts fail.

How to prove it:

- Chart `AGWAccessLogs` 502s and resets by `ServerRouted` and `ErrorInfo`.
- Overlay the gateway's Activity Log write operations, one per pool edit.
- Check `connectionDraining` on the backend settings, and whether cookie-based affinity is on.

**2. Production architectural fix**

1. **Mitigate.** Enable draining above the longest checkout, for example 120 seconds (illustrative). The script waits it out and checks the app's in-flight counter is zero before stopping.
2. **Stop editing the pool.** Let the app drain itself:
   - A readiness endpoint returns 503 when the deploy agent sets "draining".
   - A custom probe with a short interval and an unhealthy threshold of 2 takes the VM out of rotation within seconds.
   - Graceful shutdown finishes in-flight requests.
   - After deployment and warm-up, readiness returns 200, and one successful probe brings the VM back.
   - No configuration update means no gateway-wide connection cuts.
3. **Remove the reason for affinity.** Move the cart and checkout state to Redis or the database, then turn off cookie-based affinity. Until then, test how affinity treats a probe-down member, because Learn documents the exception only for deregistered members.
4. **Make checkout idempotent.** Clients send an idempotency key with the payment POST, so a retry after a reset is safe.
5. **Use a rolling or blue-green pattern.**
   - Scale sets: rolling upgrades with the Application Health extension and a small batch size (see [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll)).
   - Blue-green: two pools and one rule switch. On App Service, a slot swap with warm-up (see [Q4](#sa-m01/h-q4-slot-swap-that-pointed-production-at-staging)).

```mermaid
sequenceDiagram
    participant CD as Deploy agent
    participant VM as Checkout VM
    participant AGW as Application Gateway
    CD->>VM: Set draining, readiness returns 503
    AGW->>VM: Probe fails twice
    Note over AGW: VM out of rotation, no config update
    VM-->>CD: In-flight count reaches zero
    CD->>VM: Deploy, warm up, readiness returns 200
    AGW->>VM: First probe succeeds
    Note over AGW: VM back in rotation
```

```bash
# Shape only — check the current docs; values are illustrative
az network application-gateway http-settings update -g rg-shop --gateway-name agw-shop \
  -n checkout-https --connection-draining-timeout 120
az network application-gateway probe update -g rg-shop --gateway-name agw-shop \
  -n checkout-ready --path /health/ready --interval 5 --threshold 2 --timeout 4
```

6. **Add a guardrail.** The pipeline gates each batch on the access-log 5xx and reset counts, and halts automatically.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Longer draining | Fewer cut requests | Slower releases; every config change waits longer |
| App-driven drain via probe | No gateway config updates | Readiness logic and shutdown hooks to build and test |
| Short probe interval | Fast in and out | More probe traffic from every gateway instance |
| Stateless checkout | Any VM can serve anyone | Redis or database dependency and migration effort |

#### Follow-up question and quick answer

> **Follow-up:** Draining is now 120 seconds, but another team's listener change at 14:00 still cut 20-minute report downloads. Why?
>
> **Quick answer:** Learn notes that a configuration update terminates ongoing connections once the draining timeout expires, whichever setting changed. Either raise draining above the longest transfer, or move long downloads off the gateway, for example to Blob Storage with a short-lived SAS.

> 🔗 **Go deeper:** [Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly) · [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors)

### Q170. New tenant hostname lands on another tenant's pool

> **Scenario.** A multi-tenant HR SaaS adds a new tenant hostname to Application Gateway, and that tenant's traffic lands on another customer's backend pool. The new multi-site listener shares a port with an older basic listener. What went wrong in listener and rule ordering, and what guardrail stops it reaching production?

#### Architectural answer

**1. Root cause / core challenge**

On v2, the **rule priority** (1–20,000, where 1 is evaluated first, and unique per rule) decides which listener wins when several match. A **basic listener** matches *every* host on its IP and port. So if the basic listener's rule has a lower number than a multi-site rule, the basic one takes that tenant's traffic.

How it happened:

- The gateway's original customer sat behind a basic listener.
- Priorities were auto-populated from the old evaluation order on the first update with API version 2021-08-01 or later. The earlier tenants got 10–90 and the basic rule got 100.
- The pipeline numbers new rules "highest priority plus 10". The new tenant got **110**, so the basic rule at 100 wins.
- If the basic HTTPS listener uses a wildcard certificate that also covers the new hostname, TLS succeeds and the misroute is silent.

Wildcard listeners carry the same trap. `*.hr.example.com` evaluated before `tenant-b.hr.example.com` swallows it. Learn's guidance is explicit: give **wildcard and basic listeners higher priority numbers** than site-specific ones.

This is a **data-isolation incident**, not a routing bug. Tenant A's backend received tenant B's requests, and possibly their sign-ins.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(24h) and OriginalHost == "tenant-b.hr.example.com"
| summarize n = count(), first = min(TimeGenerated) by ListenerName, RuleName, BackendPoolName
```

Then list rules in evaluation order: `az network application-gateway rule list -g rg-hr --gateway-name agw-hr --query "sort_by(@,&priority)[].{p:priority,rule:name}" -o table`.

**2. Production architectural fix**

1. **Contain.** Move the basic rule to 20,000, which takes one update. Then verify every tenant host with the test below. Open a security incident: find the exposure window from `first` above, check what tenant A's app logged or stored for tenant B's users, and follow your contractual notification duties.
2. **Remove the catch-all that routes to a customer.** Delete the basic listener. Learn says that with no basic listener and no host match, the gateway rejects the request (`ERRORINFO_INVALID_HOST`). Or point the catch-all at a neutral "unknown tenant" pool that returns 404, at priority 20,000.
3. **Use priority bands in IaC, never "max plus 10".** Illustrative:
   - 1–9,999 for exact tenant hosts, derived from the tenant ID;
   - 10,000–18,999 for wildcards;
   - 19,000–19,999 for shared sites;
   - 20,000 for the catch-all.
4. **Defend in the app.** Each backend validates `Host` against the tenants it serves, and rejects others with **421 Misdirected Request**. Session cookies are host-only. A misroute then fails closed instead of leaking.
5. **Add guardrails before production.**
   - A CI lint on the rendered configuration: every basic or wildcard rule's priority is greater than every exact-host rule's that it could match.
   - A pre-production smoke test resolves every tenant host to the gateway with `curl --resolve`, the same technique as the parity test in [Q164](#sa-m04/h-q164-zero-downtime-move-from-a-retired-v1-gateway). It asserts that a tenant-identity header from the backend matches.
   - Run the same script as a production synthetic monitor after every change.

```bash
GW=203.0.113.30    # pre-production gateway IP, illustrative
while IFS=, read host tenant; do
  got=$(curl -s -o /dev/null -D - --resolve "$host:443:$GW" "https://$host/health/tenant" \
    | awk -F': ' 'tolower($1)=="x-tenant-id"{print $2}' | tr -d '\r')
  [ "$got" = "$tenant" ] || { echo "MISROUTE $host -> ${got:-none}"; fail=1; }
done < tenants.csv
exit ${fail:-0}
```

6. **Plan for scale.** Learn allows 200 listeners, of which **100 can be active**. At hundreds of tenants, move to one wildcard listener plus tenant resolution in the app, or to Front Door. Per-tenant listeners don't scale.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delete the basic listener | Unknown hosts fail closed | Old bookmarks or IP-based clients break; communicate first |
| Neutral catch-all pool | Friendly 404, keeps logs | One more pool to run |
| Listener per tenant | Per-tenant certificates and WAF scope | Hits the 100-active-listener cap |
| Wildcard plus app routing | Scales to thousands of tenants | Tenant isolation moves fully into code |

#### Follow-up question and quick answer

> **Follow-up:** Could Azure Policy have blocked this deployment?
>
> **Quick answer:** Only partly. Policy can require fields and deny some shapes, but comparing priorities across rules and listeners is relational logic that's awkward in policy aliases (check the current docs). A CI lint on the what-if output, plus the `curl --resolve` test as a release gate, catches it reliably.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [Guardrails checklist](#az-load-balancing/h-guardrails-checklist) · [Pattern: Gateway Routing](#dp-gateway-bff/h-pattern-gateway-routing)

## Azure Load Balancer: layer-4 traffic and zone resilience (Q171–Q177)

### Q171. Database-coupled probe drops new connections

> **Scenario.** A brokerage's order gateway on a VM scale set behind Standard Load Balancer drops about 2% of new TCP connections in bursts every few minutes. The health probe calls an HTTP endpoint that also checks the database. What is the root cause, and how should health be expressed to a layer-4 balancer?

#### Architectural answer

**1. Root cause / core challenge**

The probe asks the wrong question. A layer-4 balancer can only decide one thing: should this instance get **new** connections? By folding the database into that answer, every instance shares one failure, so a database blip marks them down **together**.

Three details from Learn turn a blip into dropped connections:

- **HTTP probes skip the threshold.** Any non-200 marks the instance down at once. The probe threshold only applies when a probe **times out**. So one slow or failed database check means one 503, and the instance is out.
- **All down means no new flows.** When every instance is down, "no new flows are sent to the backend pool". Established flows carry on, which is why only *new* connections fail.
- **Flapping is penalised.** If a probe fluctuates, the load balancer deliberately waits longer before marking the instance healthy again. So the outage lasts longer than the blip.

Illustrative arithmetic: suppose a periodic database job stalls the check for about 6 seconds every 5 minutes. With a 5-second interval, the whole pool is down for about 6 s out of every 300 s, which is 2% of new connections. If only *some* instances failed, the rest would absorb the load, so bursts of drops point to **correlated** mark-downs.

How to prove it:

- **Health Probe Status** (Average), split by backend IP, dips on every instance in the same minute.
- **Data Path Availability** falls in that same minute, because no healthy instance is left.
- **SYN Count** stays flat while the app logs no accepts. The dips line up with database waits, failovers or job schedules.

**2. Production architectural fix**

1. **Mitigate now.** Point the probe at a shallow liveness path, or at a TCP probe on the order port.
2. **Make the probe say "this instance can take a connection".** Base it only on instance-local signals: the process is up, the listener is accepting, warm-up is done, and the thread pool isn't starved. Serve it from memory in under a second, because the HTTP timeout is the shorter of the interval and 30 seconds. The design for warm-up gating is in [Q34](#sa-m01/h-q34-health-signal-that-lets-a-bad-image-roll). Use the same instance-local signal for the scale set's Application Health extension and automatic repairs. Otherwise repairs start recycling healthy VMs during a database incident.
3. **Move dependency checks into the app.** Put a circuit breaker on the database. When it opens, accept the connection and reject the order quickly, with a clear "temporarily unavailable" response. A client handles that far better than a SYN timeout followed by a retry storm. Report dependency health to alerts.
4. **Make region-wide decisions at the global tier.** Whether the *region* can trade belongs in a regional readiness signal at the global tier, as in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale). It doesn't belong in every VM's L4 probe.
5. **Drain on purpose.** For maintenance, use the load balancer's **Admin State** override, or a deliberate probe failure on one instance. Don't let a shared dependency make that call for you.
6. **Add guardrails.**
   - Alert when Health Probe Status is below 100% for any backend for 2 minutes.
   - Page on Data Path Availability.
   - Run a chaos test: block the database from one VM, then from all of them, and check that the load balancer keeps routing while the app sheds orders cleanly.

```csharp
builder.Services.AddHealthChecks()
    .AddCheck<WarmupCheck>("warm", tags: new[] { "live" })
    .AddCheck<OrderDbCheck>("orders-db", tags: new[] { "dependency" });

// Load Balancer probe: instance-local only
app.MapHealthChecks("/health/live", new HealthCheckOptions {
    Predicate = c => c.Tags.Contains("live") });
// Monitoring only, never a probe target
app.MapHealthChecks("/health/deps", new HealthCheckOptions {
    Predicate = c => c.Tags.Contains("dependency") });
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shallow L4 probe | No correlated mark-downs | A live-but-broken instance keeps getting traffic, so the app must fail fast |
| TCP probe instead of HTTP | Threshold smooths single blips | Can't signal warm-up or draining |
| Breaker in the app | Clear, fast rejections | More code paths to test |
| Deep regional signal at the global tier | Real failover | Needs hysteresis to avoid flapping |

#### Follow-up question and quick answer

> **Follow-up:** If the database is genuinely down, isn't it better to stop accepting connections at the load balancer?
>
> **Quick answer:** No. Unanswered SYNs look like a network fault, so clients time out and retry, and you get a thundering herd when the database returns. An accepted connection with an immediate, explicit rejection is faster and safer. If the whole region can't trade, move traffic at the global tier, not by blacking out every instance.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down)

### Q172. Hairpin calls to an internal load balancer frontend

> **Scenario.** A factory's manufacturing execution system runs on VMs behind an internal load balancer. Calls between services hang intermittently, but only when the caller is itself a member of the same backend pool. What is happening, and what are your design options?

#### Architectural answer

**1. Root cause / core challenge**

This is a documented, unsupported pattern: hairpinning through an internal load balancer. Learn's limitations list says plainly that an "outbound flow from a backend VM to a frontend of an internal load balancer fails". The troubleshooting guide explains why it is *intermittent*.

An internal load balancer doesn't translate the source of flows that start inside its own pool. The flow is hashed on its 5-tuple:

- If it lands on **another** VM, the two legs match and the call works.
- If it hashes back to the **caller**, the outbound leg looks like VM1 to the frontend, and the inbound leg looks like VM1 to itself. The guest TCP stack can't pair them, so the SYN is never answered and the call hangs until its timeout.

Illustrative arithmetic: with 4 healthy VMs, roughly 1 in 4 calls from a pool member hashes to itself. Calls from outside the pool never fail.

A related case, Learn's "Cause 3", is also unsupported: an app reaching another app on the **same NIC** through the load balancer.

How to prove it:

- The hangs come only from pool members. Connection Monitor from a VM outside the pool to the frontend shows no failures.
- A packet capture on a hung caller shows a SYN arriving with its own IP as both source and destination, and no SYN-ACK.
- `netstat` shows the caller stuck in `SYN_SENT` to the frontend IP.

```mermaid
sequenceDiagram
    participant A as VM1 caller in pool
    participant L as ILB frontend 10.1.0.10
    participant B as VM2 in pool
    A->>L: SYN to 10.1.0.10 port 8443
    alt hash picks VM2
        L->>B: SYN from VM1
        B-->>A: SYN-ACK, call succeeds
    else hash picks VM1 itself
        L->>A: SYN from VM1 to VM1
        Note over A: legs do not match, call hangs
    end
```

**2. Production architectural fix**

1. **Mitigate now.** In each service's configuration, stop pool members calling the frontend IP. Where the target service runs on the same VM, call it locally, in-process or over loopback. Otherwise, call a named peer directly. Shorten the connect timeout and retry against a different peer, so one bad hash costs milliseconds, not a hung work order.
2. **Pick a durable design.**
   - **Separate the pools.** Put caller and callee on different VM sets, each with its own internal load balancer. The caller is then never in the pool it calls. A second load balancer only helps if its pool **excludes** the caller. Two load balancers over the same VMs still hairpin.
   - **Insert a proxy.** Learn's suggested fix is a proxy tier: an internal Application Gateway v2, or nginx or HAProxy. A terminating proxy opens a new connection from its own IP, so both legs match. Application Gateway also has TCP/TLS proxy listeners for non-HTTP protocols. On WAF_v2 those listeners aren't inspected.
   - **Use service discovery.** Register each instance in DNS or a registry, and balance on the client side, skipping itself. This removes a hop, but you now own health checking and stale-entry handling.
3. **Avoid the public load balancer workaround.** Learn mentions it, but warns it is prone to SNAT exhaustion, and it routes plant-floor traffic out to public IPs.
4. **Add guardrails.**
   - Add an IaC check that fails when a VM's app configuration references the frontend IP of a pool that VM belongs to.
   - From every pool member, run a synthetic call to each frontend after each deployment.
   - Document the rule in the platform's networking standards.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Separate pools | Native, nothing new to run | More VMs; services can no longer share hosts |
| Application Gateway or nginx | Works for any caller; L7 features | An extra hop, an hourly cost, another component to patch |
| Service discovery | Lowest latency | You own health checking and stale entries |
| Local short-circuit | Free, immediate | Only fixes calls to services on the same VM |

#### Follow-up question and quick answer

> **Follow-up:** Would enabling floating IP on the rule fix the hairpin?
>
> **Quick answer:** Don't count on it. Floating IP changes what destination address the backend sees, and it needs a loopback on every VM. It doesn't make Learn support a pool member calling its own internal load balancer frontend. Separate pools, a proxy or direct calls are the documented ways out.

> 🔗 **Go deeper:** [Service discovery on each Azure platform](#services-gateways/h-service-discovery-on-each-azure-platform) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q173. Silent idle timeout drops lobby connections

> **Scenario.** A multiplayer game's matchmaking service holds long-lived TCP connections behind Azure Load Balancer. Players idling in lobbies are silently disconnected after a few minutes, and the server only notices when its next write fails. What is the root cause, and which settings and protocol changes fix it?

#### Architectural answer

**1. Root cause / core challenge**

The load balancer's **TCP idle timeout** is expiring the flows. Learn gives a default of **4 minutes** for every rule type. Load-balancing and inbound NAT rules can be set from 4 to 100 minutes, and outbound rules from 4 to 120. When the timer fires, the default behaviour is to **silently drop** the flow, and neither end is told.

That explains the asymmetry:

- The player's client and the server both still think the socket is open.
- When matchmaking finds a game and the server writes, the packet hits a load balancer with no flow, and is dropped. Learn says that without TCP reset, packets are silently dropped.
- The server's TCP stack retransmits with back-off. On default OS settings, that can take many minutes before the write errors out. Meanwhile, a match slot is held for a player who will never arrive.

There's a second, easily missed setting. Learn says that when an inbound rule's idle timeout differs from that of the **frontend public IP** it references, the **frontend IP's value takes precedence**. A public IP's inbound idle timeout ranges from 4 to 30 minutes and defaults to 4. Raising only the rule changes nothing.

How to prove it:

- In a server-side capture, the last packet on a dropped connection is about 240 seconds before the failed write, and retransmissions follow with no ACK.
- Check `az network lb rule show --query "{idle:idleTimeoutInMinutes,rst:enableTcpReset}"` and the public IP's `idleTimeoutInMinutes`. Both are 4, and reset is off.

**2. Production architectural fix**

1. **Enable TCP reset on idle** on the load-balancing rule, and on any inbound NAT rules. The load balancer then sends RSTs to **both** ends when the flow times out. The server frees the lobby slot at once, and the client can reconnect at once. Learn notes resets are sent only for connections in the ESTABLISHED state.
2. **Raise the timeout to match real lobby behaviour, on both resources.** For example, set 30 minutes on the rule *and* on the frontend public IP. Longer timeouts hold flow state longer, so don't treat this as the main fix.
3. **Add an application heartbeat.** Send a small lobby ping every 60–120 seconds, well under 4 minutes, so the design survives anyone resetting a timeout. It also carries presence, and it catches dead mobile clients and carrier-NAT expiry, which a load balancer reset can't see. Evict a player after two or three missed heartbeats.
4. **Use TCP keepalive as a server-side backstop**, with a first probe below the idle timeout. Learn advises against keepalives on mobile clients because they drain the battery, so let the server own them.
5. **Make reconnects cheap.** Issue a resumable session token, so a reset doesn't cost the player their place in the queue.
6. **Add a guardrail.** Run an idle soak test longer than the timeout in pre-production. Enforce TCP reset on every rule with policy-as-code.

```bash
# Shape only — check the current docs
az network lb rule update -g rg-match --lb-name lb-match -n lobby-tcp \
  --enable-tcp-reset true --idle-timeout 30
az network public-ip update -g rg-match -n pip-match --idle-timeout 30
```

```csharp
socket.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true);
socket.SetSocketOption(SocketOptionLevel.Tcp, SocketOptionName.TcpKeepAliveTime, 120);    // s idle
socket.SetSocketOption(SocketOptionLevel.Tcp, SocketOptionName.TcpKeepAliveInterval, 15);
socket.SetSocketOption(SocketOptionLevel.Tcp, SocketOptionName.TcpKeepAliveRetryCount, 4);
```

**3. Key trade-offs**

- **TCP reset.** Free, and gives instant clarity. Clients must handle RST gracefully, and Learn suggests keepalives instead if an app misbehaves with resets.
- **Longer timeouts.** Fewer drops, but dead flows linger, and the public IP caps the inbound value at 30 minutes.
- **Heartbeats.** The most robust option, and it carries presence. Illustrative cost: 100,000 idle players × 1 ping a minute ≈ 1,700 messages a second, which is small but not zero.
- **Keepalive only.** Invisible to the app, but it can't detect a client that has gone away above TCP.

#### Follow-up question and quick answer

> **Follow-up:** Part of the lobby protocol is UDP. Does any of this apply?
>
> **Quick answer:** Not the timeout settings. Learn says idle timeout isn't supported for UDP load-balancing rules, and TCP reset is TCP-only. Keep UDP liveness in the application, with heartbeats and session tokens, and give UDP rules a TCP or HTTP health probe that reflects the UDP service.

> 🔗 **Go deeper:** [The long-lived connection problem (PulseStream's month 8)](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling)

### Q174. Basic Load Balancer workloads after retirement

> **Scenario.** A public-sector agency finds three legacy VM workloads still on Basic Load Balancer and Basic public IPs, months after their September 2025 retirement. How do you move them to Standard without downtime, and why does traffic stop the moment you switch if the NSGs are not ready?

#### Architectural answer

**1. Root cause / core challenge**

Both SKUs were retired on **30 September 2025**. Learn says Basic load balancers and Basic public IPs keep running, but they are **unsupported and not covered by SLA**. The agency is running unsupported, with no SLA, and the migration hides three behaviour changes:

- **Secure by default.** Basic was open to the internet. Standard load balancers and Standard public IPs are **closed to inbound connections**, and Learn's overview says traffic is blocked if no NSG exists on the subnet or NIC. Once a NIC joins a Standard pool, every flow the NSGs don't allow stops. The upgrade module creates an NSG for *public* load balancers when none exists. It **doesn't configure NSGs for internal ones**.
- **No default outbound.** Standard blocks default outbound access for backend members. Backends behind an internal load balancer lose patching, licence and CRL traffic unless you give them a path.
- **No mixing, and no in-place zero-downtime upgrade.** Basic and Standard resources can't be attached to the same VMs at once. The `AzureBasicLoadBalancerUpgrade` module deletes the Basic load balancer before it creates the Standard one. Learn says this means downtime, normally a few minutes, and that migration is one-way.

To size the job, run a Resource Graph inventory. For each workload, record: public or internal; VMs, availability set or scale set; whether NSGs exist; whether clients or partners pin the IP; and what outbound access it needs.

```kusto
Resources
| where type in~ ('microsoft.network/loadbalancers','microsoft.network/publicipaddresses')
| where sku.name =~ 'Basic'
| project name, type, resourceGroup, subscriptionId
```

**2. Production architectural fix**

1. **Prove the NSGs while still on Basic.** Basic honours NSGs, so attach them now. Allow each rule's ports from the real client ranges, and keep the default `AzureLoadBalancer` probe allow. Watch for a week. When you switch SKU, no security change happens at the same time.
2. **Prepare outbound access.** For internal load balancers, Learn suggests one of three paths:
   - an outbound-only external Standard load balancer, migrated together with the internal one using `-MultiLBConfig`;
   - a route through the hub firewall;
   - NAT Gateway, *after* migration. A NAT gateway can't attach to a subnet that still holds Basic resources.

   See [Q136](#sa-m03/h-q136-late-2026-vnet-with-no-outbound-path) for the outbound options.
3. **Choose the path per workload.**
   - **Truly zero downtime: blue-green.** Build a parallel stack: new VMs from the same image, ideally across zones, behind a new Standard load balancer with a new Standard IP. Test it, lower the DNS TTL days ahead, shift DNS, drain the old stack, then delete it. This works only where clients use a name, not a pinned IP.
   - **IP pinned by partner firewalls: the module, in a short window.** It keeps the frontend IP. Public IPs are converted to static, then to Standard. Validate first, keep the state backups, and fail forward on error.
4. **Validate and lock it in.**
   - Run the module's completed-migration check.
   - Test inbound and outbound flows.
   - Alert on Data Path Availability.
   - Add an Azure Policy that denies the Basic SKU for load balancers and public IPs.

```powershell
Install-Module -Name AzureBasicLoadBalancerUpgrade -Scope CurrentUser -Repository PSGallery -Force
Start-AzBasicLoadBalancerUpgrade -ResourceGroupName rg-legacy `
  -BasicLoadBalancerName lb-permits -validateScenarioOnly:$true
# In the window, after NSGs and outbound are proven:
Start-AzBasicLoadBalancerUpgrade -ResourceGroupName rg-legacy `
  -BasicLoadBalancerName lb-permits -RecoveryBackupPath ./lb-backup -FollowLog
```

**3. Key trade-offs**

| Path | Downtime | Cost or risk |
|---|---|---|
| Blue-green parallel stack | None | Double running cost for days; a new IP; a rebuild of legacy VMs that may not rebuild cleanly |
| Upgrade module | Minutes, by design | One-way; unsupported scenarios such as IPv6 frontends need a manual rebuild |
| Stay on Basic | None today | No SLA and no support; blocks NAT Gateway and zone redundancy |

#### Follow-up question and quick answer

> **Follow-up:** One workload is a scale set whose instances have their own Basic public IPs, and a partner allowlists them.
>
> **Quick answer:** Learn says instance-level public IPs on a scale set can't be upgraded, only replaced, so those addresses will change. First move partner-bound egress to a NAT gateway with a Standard prefix in a Basic-free subnet, and have the partner allowlist it. Then migrate, so the IP change is invisible to the partner.

> 🔗 **Go deeper:** [Retirement and date watchlist](#az-cheatsheet/h-retirement-and-date-watchlist) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q175. One static IP for global TCP and UDP

> **Scenario.** A telecom signalling service needs one static IP for TCP and UDP clients worldwide, with regional failover in under a minute. Do you choose the cross-region Load Balancer, Front Door or Traffic Manager, and where does each fall short for non-HTTP traffic?

#### Architectural answer

**1. Root cause / core challenge**

Three requirements cut the field down: one static IP, raw TCP and UDP, and failover in under a minute.

- **Front Door** is out at once. The Architecture Center lists it as global, for **HTTP(S)** traffic only, so it can't carry raw SIP over UDP or TCP.
- **Traffic Manager** handles any protocol, but it is **DNS**. It hands out a *different* IP per region, so there is no single static IP. Failover is probe detection plus TTL plus whatever caches ignore TTL. Illustrative best case: fast probing at 10 s with 1 tolerated failure gives about 20 s to detect, plus a 30 s TTL, so about 50 s. Signalling devices that resolve once at boot never move at all.
- **The global tier of Azure Load Balancer** (the cross-region load balancer) is the fit:
  - a static anycast IP, IPv4 or IPv6;
  - layer-4 pass-through for TCP and UDP;
  - client IP preservation;
  - geo-proximity routing to the nearest regional Standard Load Balancer.

  Learn says it checks each regional load balancer's availability **every 5 seconds**, and takes a region out when that availability **drops to 0**.

That last phrase is the catch. The global tier fails over a region only when *every* backend there is down. A half-broken region stays in rotation.

```mermaid
flowchart LR
    CL["Signalling clients<br/>worldwide"] --> GIP["Global anycast IP<br/>Load Balancer global tier"]
    GIP -->|"nearest healthy region"| R1["Load Balancer<br/>UK South"]
    GIP -->|"when UK South availability is 0"| R2["Load Balancer<br/>West Europe"]
    R1 --> S1["SIP servers<br/>scale set"]
    R2 --> S2["SIP servers<br/>scale set"]
```

**2. Production architectural fix**

1. **Build the regional stamps.** Use a public Standard Load Balancer in each region, with TCP and UDP rules. Learn doesn't allow internal load balancers as global backends. UDP has no native probe, so expose a TCP or HTTP health listener that reflects whether the UDP service is working. Use instance-local signals, as in [Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections).
2. **Create the global tier in a home region.** Learn lists the allowed home regions, including UK South, West Europe and North Europe. If the home region goes down, traffic is unaffected. The IP is advertised from the **participating** regions, and the backends can live in any public region. Use a Standard (not v2) public IP on the Global tier. Learn says Standard v2 doesn't support it yet.
3. **Match the ports.** The global rule's backend port must equal the regional rule's frontend port.
4. **Get under a minute, deliberately.** Regional probes at 5 s with a threshold of 2 take about 10 s to mark backends down, and the global check adds up to 5 s. For partial regional failures, add a kill switch. A runbook triggered by signalling SLO alerts either sets every backend's **Admin State** to down, or removes the regional load balancer from the global pool. Learn says regions can be added or removed without interruption.
5. **Handle what preservation implies.** Backends see real client IPs, so NSGs must allow client ranges on the signalling ports. Established TCP sessions to a failed region still break, so clients must re-register.
6. **Know the limits.**
   - Frontends are public only.
   - Outbound rules aren't supported, so use NAT Gateway for egress.
   - There's no NAT64 and no ICMP ping.
   - UDP on port 3 isn't supported.
   - A regional load balancer can't be upgraded into the global tier.

**3. Key trade-offs**

| Option | Static IP | TCP and UDP | Failover |
|---|---|---|---|
| Global tier of Load Balancer | One anycast IP | Yes | Seconds, but only when a region reaches 0 |
| Traffic Manager | No, one per region | Any, via DNS | Probes plus TTL plus caches |
| Front Door | Not for this | HTTP(S) only | Fast, but irrelevant here |

Choose Traffic Manager only when clients re-resolve DNS and per-region IPs are acceptable.

#### Follow-up question and quick answer

> **Follow-up:** Half the signalling is Diameter over SCTP. Does the design still hold?
>
> **Quick answer:** Not through Azure Load Balancer. Learn says its rules support TCP and UDP only, not other IP protocols, and SCTP is its own IP protocol. Terminate SCTP on a vendor signalling gateway or SBC that has its own multi-homing and failover, and keep the global tier for the SIP over TCP and UDP.

> 🔗 **Go deeper:** [Non-HTTP workloads](#az-load-balancing/h-non-http-workloads) · [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book) · [Load Balancer Standard and the cross-region tier (Terraform)](#az-load-balancing/h-load-balancer-standard-and-the-cross-region-tier-terraform)

### Q176. Zonal frontend takes down a three-zone API

> **Scenario.** During a single availability zone outage, a logistics tracking API behind Standard Load Balancer went fully dark, although VMs in the other two zones were healthy. What was wrong with the frontend and backend zone design, and how do you prove the fix with a fault drill?

#### Architectural answer

**1. Root cause / core challenge**

A Standard Load Balancer takes its zone behaviour from its **frontend**, and a public frontend inherits the zone of its public IP. Learn says a zonal IP "shares fate with the health of the zone". The API's IP was pinned to zone 1, perhaps copied from a zonal tutorial. When zone 1 failed, the only door failed with it, and the healthy VMs in zones 2 and 3 were unreachable.

Backend placement is independent of the frontend, so the backend spread was right. But the same review usually finds two more traps:

- a zonal internal load balancer frontend for the next tier, or a zonal NAT Gateway for egress, as in [Q139](#sa-m03/h-q139-zonal-nat-to-standardv2-without-breaking-allowlists);
- capacity sized for three zones, so two survivors would saturate even with a working frontend.

How to prove it:

- `az network public-ip show --query zones` returns `["1"]`.
- **Data Path Availability** (`VipAvailability`) fell to 0, while **Health Probe Status** (`DipAvailability`) for zone 2 and 3 backends stayed at 100. The data path died; the backends didn't.

**2. Production architectural fix**

1. **Mitigate now.** A public IP's zone can't change after creation. Create a **zone-redundant** Standard public IP, add it as a second frontend with copied rules and probes, and repoint the API's DNS record. Clients must move to the new IP, so warn partners with allowlists first.
2. **Fix every tier.** Replace zonal internal frontends (a new private IP, so update callers or private DNS) and zonal NAT.
3. **Size for N−1 zones.** Illustrative: if peak needs 12 instances, three zones of 4 leave only 8 after a zone loss. Run 6 per zone (18 in total), so any two zones carry 12. Use a zone-balanced scale set, and read [Q37](#sa-m01/h-q37-zonal-allocation-failure-blocks-a-scale-out) on allocation failures in a surviving zone.
4. **Keep probes local.** A probe that checks a zone-1 database primary marks zones 2 and 3 unhealthy too. Probe the instance, not its dependencies.
5. **Find the next one.** Run this estate-wide, and add a custom policy that denies single-zone IPs and frontends in production (confirm the `zones` alias first).

```kusto
// Azure Resource Graph (shape only — check the current docs)
resources
| where type =~ 'microsoft.network/publicipaddresses' and array_length(zones) == 1
| where tostring(properties.ipConfiguration.id) has '/loadBalancers/'
| project name, resourceGroup, zone = tostring(zones[0])
```

6. **Prove it with a drill.** Chaos Studio's **Compute Zone Down** scenario shuts down VMs and scale set instances in one zone (Workspaces is generally available as of November 2026). Run it under load and measure the client error window (roughly probe interval × unhealthy threshold), the surviving zones' CPU and latency, client retries of reset flows, and recovery.

   Know the limit: the drill fails *your VMs*, not the load balancer's zonal data path. The frontend half is proven by configuration (the query plus the deny policy), not by chaos.

```mermaid
flowchart LR
  C["Tracking clients"] --> F1["Zonal frontend IP<br/>zone 1 only"]
  subgraph before["Before: the frontend shares fate with zone 1"]
    F1 --> LB1["Load Balancer"]
    LB1 --> A1["VMs zone 1<br/>down"]
    LB1 --> A2["VMs zone 2<br/>healthy but unreachable"]
    LB1 --> A3["VMs zone 3<br/>healthy but unreachable"]
  end
  C --> F2["Zone-redundant frontend IP<br/>zones 1, 2, 3"]
  subgraph after["After: the frontend survives any one zone"]
    F2 --> LB2["Load Balancer"]
    LB2 --> B2["VMs zone 2<br/>sized for half of peak"]
    LB2 --> B3["VMs zone 3<br/>sized for half of peak"]
  end
```

**3. Key trade-offs**

- **Zone-redundant frontend.** Zone configuration doesn't change load balancer billing. The cost is the IP change and partner coordination.
- **N−1 capacity.** About 50% more instances in a three-zone design: the real price of zone resilience. Inter-zone transfer has been free since May 2024.
- **Zonal by choice.** Learn suggests a zonal frontend only when the backend is deliberately in one zone. Then run one stack per zone behind a zone-redundant entry.
- **Drills.** Real customer impact if sizing is wrong. Start in pre-production, then run scoped production drills with resource exclusions.

#### Follow-up question and quick answer

> **Follow-up:** Twenty partners hard-code the old IP and can't change it for six months. What now?
>
> **Quick answer:** Run both frontends in parallel with identical rules, and publish the new IP and a hostname-only contract now. Until partners move, their traffic still depends on zone 1. Record that as an accepted risk with a date, and alert on `VipAvailability` for the old frontend so a zone event pages you at once.

> 🔗 **Go deeper:** [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

### Q177. Inbound NAT rules exposing RDP and SSH

> **Scenario.** A security audit at an education group finds RDP and SSH exposed on a public Load Balancer through inbound NAT rules for 40 VMs, with brute-force attempts in the logs. How do you close this without blocking the operations team, and what stops it being recreated?

#### Architectural answer

**1. Root cause / core challenge**

An inbound NAT rule forwards one frontend IP and port to **one specific VM**. Forty rules such as `50001 → vm01:3389` put forty management ports on the internet, and high ports only delay scanners. The rules live on the load balancer, not on a NIC, so policies that only look for public IPs on NICs miss them. That's how they survived earlier clean-ups.

There are two questions, and they need different answers:

- **Exposure.** List every NAT rule and NAT pool with a backend port of 22 or 3389. Check the NSGs: if they allow 22 or 3389 from `Internet`, the rules are live.
- **Compromise.** Attempts may include a success. On Windows, look for Security event 4624 logon type 10 from public IPs; on Linux, `Accepted password` or `Accepted publickey` from public addresses in the auth log. One success makes this an incident and a rebuild.

**2. Production architectural fix**

1. **Stand up the replacement first.** Deploy Azure Bastion in the hub (an `AzureBastionSubnet` of /26 or larger, peered to the spokes). Choose the SKU from Learn's comparison:
   - **Basic:** 2 fixed instances, 40 concurrent RDP or 80 SSH sessions, portal only.
   - **Standard:** 2–50 instances, native client (`az network bastion rdp` and `ssh`), file transfer, IP-based connect.
   - **Premium:** Standard plus **session recording** and private-only deployment. Learn calls the price gap marginal and recommends it for production; the auditor will want recordings.
   - **Developer:** one VM at a time, no peering. Not for production.
2. **Open the Bastion path, then rehearse it.** Allow 22 and 3389 to the VMs only from the Bastion subnet. Every on-call engineer connects through Bastion before anything is cut. That is the "without blocking ops" step.
3. **Cut the exposure.** Add a top-priority NSG deny for 22 and 3389 from `Internet`: minutes to apply, easy to roll back. Then delete the NAT rules and NAT pools. Keep the load balancer if it still carries application or outbound rules, or egress changes.
4. **Clean up.** Rotate local admin passwords and keys on all 40 VMs, then move to Entra ID sign-in as in [Q41](#sa-m01/h-q41-purging-a-contractor-s-ssh-key-from-200-vms).
5. **Just-in-time for exceptions only.** JIT needs Defender for Servers Plan 2 and writes time-boxed allow rules into NSGs or Azure Firewall (classic rules only). Use it for the rare tool that can't go through Bastion.
6. **Guardrails.**
   - **Azure Policy:** assign the built-in "Network interfaces should not have public IPs" (Deny). Add a custom Deny for NAT rules and NAT pools whose backend port is 22 or 3389. Run it in Audit for a week, then switch to Deny.
   - **AVNM security admin rule:** Deny inbound TCP 22 and 3389 from `Internet` (not `*`, so Bastion traffic still flows) at the landing-zone network group. It's evaluated before NSGs, so no team can reopen it. See [Q108](#sa-m03/h-q108-guardrails-against-hub-bypass-for-25-teams) for the rollout.

```json
{
  "if": { "anyOf": [
    { "allOf": [
      { "field": "type", "equals": "Microsoft.Network/loadBalancers" },
      { "count": { "field": "Microsoft.Network/loadBalancers/inboundNatRules[*]",
          "where": { "field": "Microsoft.Network/loadBalancers/inboundNatRules[*].backendPort",
                     "in": [22, 3389] } }, "greater": 0 } ] },
    { "allOf": [
      { "field": "type", "equals": "Microsoft.Network/loadBalancers/inboundNatRules" },
      { "field": "Microsoft.Network/loadBalancers/inboundNatRules/backendPort", "in": [22, 3389] } ] }
  ] },
  "then": { "effect": "[parameters('effect')]" }
}
```

Treat that as shape only. Confirm the aliases with `az provider show --namespace Microsoft.Network --expand "resourceTypes/aliases"`, and add the `inboundNatPools` equivalents for Uniform scale sets.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Bastion Premium | No public management ports; recordings for audit | Hourly cost per hub plus data transfer; a /26 subnet |
| Bastion Basic | Cheapest dedicated host | No native client or recording; fixed 40 RDP sessions |
| JIT | A time-boxed direct path for exceptions | Plan 2 licence; still opens a public port while in use |
| AVNM Deny | Teams can't override it | A central decision; one security admin configuration per region |
| Policy Deny on NAT rules | Stops recreation at deploy time | Exemptions needed for genuine non-admin NAT uses |

#### Follow-up question and quick answer

> **Follow-up:** Bastion is down in the hub during an incident. How do engineers reach a VM?
>
> **Quick answer:** Run Command through the VM agent needs no inbound port. For interactive work, a pre-approved JIT request opens a source-IP-restricted window for a few hours, with an alert on every activation. Test both paths quarterly.

> 🔗 **Go deeper:** [Bastion: nobody needs a public IP to log in](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

## Traffic Manager and DNS-based multi-region entry (Q178–Q183)

### Q178. Clients ignore a 30-second TTL during failover

> **Scenario.** A retail bank's mobile app uses Traffic Manager priority routing with a 30-second TTL. During a regional failover, 35% of users keep hitting the dead region for 20 minutes. Why does the TTL not hold, and what do you change in the client, the resolver path and the architecture?

#### Architectural answer

**1. Root cause / core challenge**

The TTL is only the last step. With the defaults (30-second interval, 10-second timeout, 3 tolerated failures), Learn's timeline marks an endpoint **Degraded** after the fourth consecutive failure: about two minutes. Add the 30-second TTL, and a well-behaved client moves in about 2.5 minutes. Twenty minutes means something is holding the old IP, and Learn is plain that Traffic Manager "cannot influence existing connections".

Three holders, in the order they usually matter:

1. **Connection pools.** .NET's `HttpClient` resolves DNS only when it opens a connection and ignores TTL; mobile stacks are similar. If the "dead" region still accepts TCP (gateway up, backend returning 502), the app reuses a live socket to a broken region and never re-resolves.
2. **Client-side DNS caches.** Operating system and runtime caches can outlive the TTL. In Java, `networkaddress.cache.ttl` is implementation-specific, and it's "forever" when a security manager is installed.
3. **Resolvers.** Learn notes that resolvers "aren't guaranteed" to cache the way you expect. Some apply a minimum TTL to very low values (check your main carriers' behaviour).

How to prove it:

- **Queries by Endpoint Returned** shows when Traffic Manager stopped returning the dead endpoint. If that was T+2 minutes, the other 18 were client-side.
- Log the server IP per request in client telemetry, and split the stuck 35% by OS, app version and carrier.
- If the dead region's front end was reachable, its logs show the same connections serving 5xx for minutes.

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant Res as Carrier resolver
    participant TM as Traffic Manager
    participant West as Primary region
    participant North as Secondary region
    App->>West: Pooled HTTP/2 connection, reused for every call
    Note over West: Backend fails, gateway still accepts TCP
    TM->>West: Probes fail, Degraded after about 2 minutes
    Res->>TM: Query after 30 s TTL expires
    TM-->>Res: Secondary region only
    App->>West: Same socket, 502 after 502, no new DNS lookup
    Note over App: Stuck until the pool recycles or the app restarts
    App->>Res: New connection finally resolves again
    App->>North: Traffic recovers
```

**2. Production architectural fix**

1. **Make the dead region refuse, not limp.** The failover runbook should stop the failed region's entry point, or return 503 with `Connection: close` or HTTP/2 GOAWAY. Clients then reconnect and re-resolve. A hard failure recovers faster than a grey one.
2. **Client: bound connection life and react to failure.**

```csharp
var handler = new SocketsHttpHandler
{
    PooledConnectionLifetime    = TimeSpan.FromMinutes(1),  // illustrative: forces re-resolution
    PooledConnectionIdleTimeout = TimeSpan.FromSeconds(30), // illustrative
    ConnectTimeout              = TimeSpan.FromSeconds(5)   // fail fast to an unreachable IP
};
var api = new HttpClient(handler);
// After N consecutive 5xx or timeouts: dispose and rebuild the handler (new pool, new DNS),
// then fall back to the secondary regional hostname behind a circuit breaker.
```

   On Android and iOS, use the platform equivalents (check their docs); old app versions linger for months. For JVM back ends, set `networkaddress.cache.ttl` explicitly in `java.security`.
3. **Resolver path: shorten detection, not just TTL.** Use fast probing (10 seconds, which costs more), a 5-second timeout and 1 tolerated failure. The FAQ says these settings can give failover in under 10 seconds once an endpoint is unhealthy and a query arrives. Lowering the TTL below 30 seconds adds query cost and does nothing for resolvers that enforce a minimum.
4. **Architecture: stop depending on clients to re-resolve.** Put a global entry in front of the regions. With **Azure Front Door** (HTTP), DNS returns a PoP address chosen from the client or resolver IP; since May 2026 that is a unicast PoP VIP, not anycast. Regional origin failover happens behind the PoP, so a cached answer stays valid when a region dies. The **global (cross-region) Load Balancer** (TCP or UDP) gives one static anycast IP. Front Door's probe tuning is covered in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale). Keep Traffic Manager only as an outer fallback if the board wants one.

**3. Key trade-offs**

- **Short connection lifetime.** More TLS handshakes and battery use. Measure handshake cost before going below a minute.
- **Fast probing.** A higher Traffic Manager bill and more probe load. It only fixes detection, not caching.
- **Front Door.** A hop, a WAF and a cache to own, and a dependency of its own. In return, failover no longer depends on devices behaving well.
- **Client fallback hostnames.** Effective, but the app now holds routing logic. Keep the list in remote configuration.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the TTL to 0?
>
> **Quick answer:** Every lookup then hits Traffic Manager, which raises query cost and adds latency. It still doesn't help with pooled sockets, runtime caches or resolvers that enforce a floor. Fix detection, connection lifetime and the entry point instead.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book)

### Q179. All endpoints Degraded yet traffic still flows

> **Scenario.** An insurer changes the Traffic Manager probe path, and both regional endpoints show Degraded for a week. Traffic keeps flowing to both, and nobody is paged. Why did traffic keep flowing, and how do you monitor so this state can never hide a real outage?

#### Architectural answer

**1. Root cause / core challenge**

This is documented behaviour, not a bug. When **all** eligible endpoints are Degraded, Traffic Manager makes a "best effort" attempt and responds as if they were all Online. The alternative would be to return nothing. So DNS kept answering, users kept working, and the dashboards looked fine.

The cost is hidden. For that week, **failover was switched off**. If one region had really failed, Traffic Manager would still have handed out its address, because it could no longer tell a healthy endpoint from a broken one. Learn names the usual causes: an ACL that blocks the probes, or a wrong port, protocol or path.

A changed path fails in predictable ways:

- **The path isn't deployed yet.** A 404 is a failure.
- **A redirect.** `/healthz` redirects to `/healthz/`. Learn counts 301 and 302, and any 2xx other than those configured, as failures. The default expected range is 200 only.
- **A host header mismatch** on a multi-tenant back end such as App Service. Without a custom header, the probe sends the endpoint's DNS name as the host.
- **The probe is blocked** by an NSG, firewall or WAF that doesn't allow the `AzureTrafficManager` service tag.

Nobody was paged because Traffic Manager isn't an alerting system. The **Endpoint Status by Endpoint** metric existed, but no alert rule watched it.

How to prove it:

- `az network traffic-manager endpoint list -g rg-edge --profile-name tm-claims -o table` shows `endpointMonitorStatus` as Degraded for both endpoints.
- Run `curl -sv -H "Host: <probe host>" https://<endpoint>/<new path>` from outside Azure, and read the status code and any `Location` header.
- The metric history shows both endpoints at 0 since the change.

**2. Production architectural fix**

1. **Restore detection now.** Fix the path, expected status codes, custom `Host` header or allow-list. Then confirm that both endpoints show **Online** and the profile monitor status is Online. Fail one region on purpose in pre-production, and check that Traffic Manager stops returning it.
2. **Alert on endpoint health, per endpoint.** Split by `EndpointName`. Learn's alert guidance uses an average below 0.5, so that one flaky probe location doesn't page anyone.

```bash
# Shape only — check the current docs
TM=$(az network traffic-manager profile show -g rg-edge -n tm-claims --query id -o tsv)
az monitor metrics alert create -g rg-edge -n tm-endpoint-degraded \
  --scopes "$TM" --severity 2 --window-size 5m --evaluation-frequency 1m \
  --condition "avg ProbeAgentCurrentEndpointStateByProfileResourceId < 0.5 where EndpointName includes *" \
  --action ag-network-oncall
```

3. **Treat "all endpoints down" as Sev 1.** Add a second rule on the profile-wide average reaching 0 for 10 minutes. It means failover is disabled, even though users are fine.
4. **Monitor the regions independently.** Add Application Insights standard availability tests that call each regional hostname directly, not through Traffic Manager. Then a real outage is visible even if probe health lies in either direction.
5. **Gate probe changes in CI.** The pipeline that changes `monitorConfig`:
   - calls the new path on every endpoint, with the same host header, and requires a code inside the expected ranges before applying;
   - after applying, polls `endpointMonitorStatus` until every endpoint is Online within a few minutes, and otherwise rolls back the monitor change.
6. **Design the probe for its job.** Use a dedicated, unauthenticated readiness path that returns 200 when the region can serve, and that isn't behind redirects or WAF rules, as in [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale).

**3. Key trade-offs**

- **Best-effort answering.** It keeps users working through misconfiguration, which is a good default. You pay for it with silent loss of failover, so the alert is not optional.
- **Alert sensitivity.** Learn's 0.5 average avoids pages for one bad probe location, but it reacts more slowly. Pair it with the independent synthetic tests.
- **CI gate.** It adds a few minutes to profile changes, which is cheap insurance for a control that only matters on the worst day.
- **Nested profiles.** These allow per-endpoint monitoring settings. Use them only if regions need different probe paths, because they add a layer to debug.

#### Follow-up question and quick answer

> **Follow-up:** Would "Always serve traffic" have been safer during the change?
>
> **Quick answer:** No. It disables health checks for that endpoint, so failover is off by design, and the status shows as Unmonitored. Use it only for endpoints Traffic Manager can't probe, such as private addresses, and accept that they never fail over.

> 🔗 **Go deeper:** [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors) · [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer)

### Q180. Routing EU tenants to EU regions only

> **Scenario.** An HR SaaS promises EU customers that their requests are processed only in EU regions, while US users go to US regions. Do you use Traffic Manager geographic routing, Front Door rules or tenant-aware routing in the app, and what happens to a traveller or a corporate VPN user?

#### Architectural answer

**1. Root cause / core challenge**

The promise is about the **customer** (the tenant), but all three tools can only see a **network location**, and a different one each time:

- **Traffic Manager geographic routing** sees the source IP of the DNS query. That's usually the user's **resolver**, or the client subnet if the resolver sends EDNS Client Subnet. The FAQ states it can't guarantee the location is right: a public resolver in another country gives a different answer.
- **Front Door rules** can match the remote address with `GeoMatch`. That's the client IP, taken from the connection or, behind a proxy, typically from `X-Forwarded-For`. Treat it as a routing hint, not a control.
- Neither knows which **tenant** the user belongs to.

So the edge cases break the promise:

- A German employee visiting New York resolves through a US resolver. Traffic Manager sends an EU tenant's request to a US region.
- A French company's corporate VPN that leaves the network in Virginia does the same for every employee.
- A US contractor working for an EU customer is routed to the US.

Second trap: geographic routing maps each region to **one** endpoint and returns it "whether the endpoint is healthy or not". A careless **World** catch-all sends unmapped traffic to the US.

**2. Production architectural fix**

1. **Make the tenant's home geography the routing key.** Keep a small global directory (tenant ID to EU or US, with no HR data) and give each tenant a regional hostname, such as `acme.eu.hr.example.com`. After sign-in, the client uses the tenant's regional base URL. A traveller or VPN user is routed by **who they work for**, not where their packets leave.
2. **Route by hostname at the edge.** In Front Door, EU hostnames map to a route whose origin group contains **only EU origins**, for example two EU regions for failover. US hostnames map to US origins. No origin group mixes geographies, so even failover can't cross the line.
3. **Enforce in the application. This is the authoritative control.** Each regional stack refuses tenants that aren't homed there, before it reads or writes anything:

```csharp
// Shape only — refuse work for tenants homed in another geography
app.Use(async (ctx, next) =>
{
    var tenantId = ctx.User.FindFirst("app_tenant")?.Value;
    var homeGeo  = await tenantDirectory.GetHomeGeoAsync(tenantId); // "EU" or "US"
    if (homeGeo is not null && homeGeo != RegionInfo.CurrentGeo)
    {
        ctx.Response.StatusCode = StatusCodes.Status421MisdirectedRequest;
        await ctx.Response.WriteAsJsonAsync(new { baseUrl = $"https://{homeGeo.ToLowerInvariant()}.hr.example.com" });
        return; // nothing read, written or logged with payload
    }
    await next();
});
```

4. **Use geography only before the tenant is known.** A Front Door `GeoMatch` rule with a route configuration override can steer anonymous traffic, such as the first login page, to a nearby origin. Home realm discovery then redirects the user to the tenant's regional hostname.
5. **If you keep Traffic Manager**, use nested profiles with two EU endpoints for the EU mapping, and never map **World** to a US endpoint for an EU-only service.
6. **Routing isn't residency.** Get each of these signed off:
   - storage redundancy that stays inside the EU geography;
   - Log Analytics and Application Insights workspaces in EU regions, because telemetry carries personal data;
   - an **Allowed locations** policy on the EU management group;
   - support and break-glass access paths;
   - every asynchronous pipeline, queue and AI service the request touches.

   Front Door terminates TLS at a PoP chosen from the client's or resolver's IP, so a traveller's request is decrypted in the US. Whether that is "processing" is a legal question: check Microsoft's EU Data Boundary documentation for edge services, and if the contract is strict, use a regional Application Gateway entry for EU hostnames.

**3. Key trade-offs**

| Option | Strength | Weakness |
|---|---|---|
| Traffic Manager geographic | Simple, works for any protocol | Resolver location, not user or tenant; no health-based failover per region without nesting |
| Front Door `GeoMatch` | Client IP, per request | Still location, not tenant; VPNs and travellers break it |
| Tenant hostnames plus app check | Matches the contract; traveller-proof | Directory to run; tenant moves between geographies need a migration |
| Regional entry for EU | No TLS termination outside the EU | Loses the global edge, its caching and PoP-level failover for EU users |

#### Follow-up question and quick answer

> **Follow-up:** An EU customer acquires a US company and wants its US staff on the same tenant. Where do they go?
>
> **Quick answer:** To the EU stack. The tenant's home decides, not the user's location, so US staff accept transatlantic latency. If that latency is unacceptable, the honest answer is a second, US-homed tenant with an agreed data-sharing boundary, not a routing exception.

> 🔗 **Go deeper:** [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) · [Multi-region, tenancy and residency](#dp-interview-principal/h-multi-region-tenancy-and-residency)

### Q181. Foreign ISP resolvers misroute Indian users

> **Scenario.** Traffic Manager performance routing sends a large share of an Indian edtech platform's users to West Europe instead of Central India, adding 150 ms. Their ISPs' DNS resolvers egress abroad. What is the root cause, and which routing method or edge design fixes it?

#### Architectural answer

**1. Root cause / core challenge**

Traffic Manager never sees the student, only the **recursive resolver** asking on the student's behalf. Performance routing looks up the *source IP of the DNS query* in its Internet Latency Table, and that IP is the resolver's. If a large ISP sends its DNS queries out through resolvers in Europe, Traffic Manager correctly answers "West Europe is closest" — closest to the resolver.

There is one escape hatch. If the resolver adds **EDNS Client Subnet (ECS)**, Traffic Manager also uses the client subnet for performance, geographic and subnet routing (FAQ, RFC 7871). These ISPs' resolvers evidently don't send it.

How to prove it:

- Turn on **Traffic View**. It groups queries by resolver IP and location, so the European resolvers that carry Indian volume stand out. Learn notes Traffic View uses only the resolver IP, never ECS, which is exactly the view you want here.
- In the West Europe app logs, geolocate the real client address (`X-Forwarded-For`, or the TCP source behind Traffic Manager). Indian addresses there confirm misrouting rather than real European users.

**2. Production architectural fix**

First, rule out the tempting non-fixes:

- **Geographic routing** uses the same resolver IP, so India is still "seen" in Europe.
- **Real User Measurements** improve the latency table for end-user networks, but the routing key is still the resolver IP or ECS. Learn doesn't say RUM remaps a foreign resolver, so don't promise it.
- **Front Door alone.** Since May 2026 Front Door uses **unicast** routing and picks the PoP during DNS resolution. Learn warns that without client location in the query it uses the *resolver's* location. A European PoP then picks the lowest-latency origin from Europe, which is West Europe. You would just move the error.

What does work, in order:

1. **Pin the known resolvers now (subnet routing).** Make the parent profile use **Subnet** routing. Map the resolver egress ranges you found in Traffic View to a Central India endpoint, and add one endpoint with no ranges as the fallback that points at your existing performance child profile. Subnet routing uses ECS when present and the resolver IP otherwise, so those foreign resolvers now land in India.

```bash
# Shape only — check the current docs
az network traffic-manager endpoint create -g rg-edge --profile-name tm-parent \
  -n india-isp-resolvers --type nestedEndpoints \
  --target-resource-id $TM_CHILD_CENTRAL_INDIA --min-child-endpoints 1 \
  --subnets 203.0.113.0/24      # illustrative resolver range from Traffic View
az network traffic-manager endpoint create -g rg-edge --profile-name tm-parent \
  -n fallback-performance --type nestedEndpoints \
  --target-resource-id $TM_CHILD_PERFORMANCE --min-child-endpoints 1   # no ranges = fallback
```

2. **Steer in the app, where you see the real IP.** The first API call returns a region hint based on the client address. The mobile app and web client then call a regional hostname, such as `in.api.example.com`, directly. That hostname always maps to Central India, with West Europe only as its failover. This doesn't depend on any resolver.
3. **Use a flow-based global entry for L4-capable stacks.** The **global (cross-region) Load Balancer** has a static anycast IP. It routes each *flow* to the nearest participating region by geo-proximity, and Central India is a participating region. It suits AKS or VM ingress behind regional Standard Load Balancers. It gives no WAF and no TLS offload, which the regional tier must then provide.
4. **Work the resolver side.** Ask the two or three biggest ISPs whether their resolvers can send ECS or egress locally. Learn's Front Door guidance gives the same advice: get the client subnet into the query, or put resolvers near users.
5. **Add a guardrail.** Alert when the share of Indian client IPs served by West Europe passes a baseline, and re-run the Traffic View review monthly, because ISPs move resolvers.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Subnet pinning | Works today, no client change | A list of ranges that rots; may mis-pin non-Indian users of those resolvers |
| Regional hostnames in the app | Accurate, resolver-proof | Client release, more certificates and DNS names |
| Global Load Balancer | Real client path, fast failover | L4 only; WAF and TLS move to the regions |
| ECS from ISPs | Fixes it at the root | Outside your control; privacy review |

#### Follow-up question and quick answer

> **Follow-up:** Would switching every Indian user to a public resolver that sends ECS fix it?
>
> **Quick answer:** For those users, yes. Traffic Manager and Front Door both use ECS when it's present. But you can't control users' DNS, and corporate VPNs and secure web gateways bring their own remote resolvers, so the in-app regional hostname stays the dependable fix.

> 🔗 **Go deeper:** [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book) · [Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door)

### Q182. Plan B for a global Front Door outage

> **Scenario.** After a high-profile global edge outage, an online retailer's board asks for a plan B if Azure Front Door itself fails. Do you put Traffic Manager in front of Front Door and an Application Gateway path, and what does it cost in certificates, caching, WAF parity and drills?

#### Architectural answer

**1. Root cause / core challenge**

Front Door is the single entry point, so any failure of it is a full outage, whatever the origins' health. The board's instinct is sound. But Learn's guidance opens with a warning: **in most situations you won't need this architecture**, and a badly run second path can *lower* availability. The real challenge is that plan B is a second product with its own TLS, WAF, routing, capacity and DNS chain. All of it has to stay correct for months while carrying no traffic.

Prove the need before you build it:

- **Price the outage.** Revenue per hour at peak, times the expected hours of edge outage a year. Set that against the yearly run cost and engineering time of the second path.
- **Set the target.** Agree an RTO for "edge gone": minutes means automated detection; an hour means a manual switch is enough.
- **Inventory what Front Door does today:** caching, rule sets, WAF custom rules, Private Link origins, managed certificates. Each is a parity decision.

**2. Production architectural fix**

Learn's pattern is the one to use, and its components map directly to the scenario:

```mermaid
flowchart LR
    U["Shoppers"] --> DNS["Azure DNS<br/>apex alias record"]
    DNS --> TMP["Traffic Manager parent<br/>weighted, always serve"]
    TMP -->|"normal: 100 percent"| AFD["Azure Front Door"]
    TMP -->|"plan B"| TMC["Traffic Manager child<br/>performance, monitored"]
    TMC --> AGW1["Application Gateway<br/>WAF_v2 region 1"]
    TMC --> AGW2["Application Gateway<br/>WAF_v2 region 2"]
    AFD -->|"Private Link"| O["Origins"]
    AGW1 -->|"private endpoint"| O
    AGW2 -->|"private endpoint"| O
```

1. **DNS.** Host the zone on Azure DNS and point the apex at the parent profile with an **alias record**, because a CNAME isn't allowed at the apex. The parent uses **weighted** routing with both endpoints set to **Always serve traffic**. Learn recommends turning off its monitoring and switching deliberately. The child profile uses performance routing with monitoring across the regional gateways.
2. **Certificates: bring your own.** Learn says Front Door managed certificates assume your CNAME points straight at Front Door, which is no longer true, so issuance and renewal can fail. Put one certificate in Key Vault and bind it on Front Door *and* every Application Gateway. Alert on expiry for each binding (see [Q157](#sa-m04/h-q157-apex-certificate-fails-after-a-dns-provider-move)).
3. **Origins accept both paths, and only both.** Front Door arrives over Private Link. Application Gateway reaches the same origins through a private endpoint in its VNet. Update the origin's checks, such as `X-Azure-FDID` and access restrictions, then test that no third path opened (see [Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).
4. **WAF parity as code.** Generate both WAF policies from one source. DRS 2.2 is available on both products, but custom rules, rate limits and exclusions differ in syntax and counting, so tune and test each path on its own. Never run plan B without a WAF: Learn advises against it, because attackers will find the unprotected path.
5. **Caching.** Application Gateway has no cache. With an illustrative 85% hit ratio, origins see about 1 ÷ (1 − 0.85) ≈ **6.7 times** their normal request load on failover. Either size origins and gateway minimum capacity for that (see [Q163](#sa-m04/h-q163-minimum-capacity-for-an-08-00-fivefold-surge)), or use Learn's other pattern, with a second CDN as the fallback for cache-heavy content.
6. **Detection and switch.** Run synthetic checks from shoppers' geographies, not one region. The switch is one scripted call, run from the CLI and never dependent on the portal:

```bash
az network traffic-manager endpoint update -g rg-edge --profile-name tm-parent \
  -n afd --type externalEndpoints --endpoint-status Disabled
```

7. **Drills.** Weighted routing lets you keep a small slice, say 1% (illustrative), on plan B permanently, so certificates, WAF and capacity are proven daily. Run a full switch each quarter, and return to Front Door once it's healthy.

**3. Key trade-offs**

| Cost | What it means |
|---|---|
| Money | WAF_v2 gateways in every region, idle most of the year, plus Traffic Manager queries |
| Operations | Every Front Door change needs a plan-B twin and a test |
| Risk | Traffic Manager is now a dependency too, and the CNAME chain grows |
| Performance | No edge TLS termination or caching on plan B, so higher latency and origin load |

Choose a cheaper plan B, or none, when caching dominates or the business accepts a rare hour-long outage.

#### Follow-up question and quick answer

> **Follow-up:** What if Traffic Manager is the thing that fails?
>
> **Quick answer:** Resolvers keep cached answers for the TTL, so short blips are absorbed. For a long outage, keep a runbook that repoints the apex alias straight at Front Door, or at a regional gateway, in Azure DNS. Rehearse it like the main switch.

> 🔗 **Go deeper:** [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) · [Chaining: when Front Door to Application Gateway is right, and when it's waste](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste)

### Q183. Automatic failback loses two hours of orders

> **Scenario.** A manufacturer uses Traffic Manager to fail over its supplier portal from on-premises to Azure. When the on-premises site recovered, Traffic Manager failed back automatically, and two hours of orders written in Azure were missing on-premises. What design flaw caused this, and how do you control failback?

#### Architectural answer

**1. Root cause / core challenge**

Traffic Manager routes on **probe health, not data state**. With priority routing, Learn says the first *available* endpoint is always returned, and it keeps probing a degraded endpoint and "brings it back into rotation" as soon as the probe passes. So the moment on-premises IIS answered 200, DNS began handing out the on-premises address again. Nobody decided to fail back; the probe did.

The data layer was never told. Replication ran one way, on-premises to Azure. During the outage, Azure became a writable copy that took two hours of orders, and nothing carried them back. Failback sent suppliers to a database that had stopped two hours earlier. DNS TTLs and open connections then meant both sites took writes for a while, so the two copies diverged in both directions.

```mermaid
sequenceDiagram
    participant TM as Traffic Manager
    participant OP as On-premises site
    participant AZ as Azure site
    OP->>TM: probes fail, endpoint Degraded
    TM->>AZ: DNS answers now point to Azure
    AZ->>AZ: two hours of orders written locally
    OP->>TM: probe returns 200
    TM->>OP: DNS answers point back automatically
    AZ--xOP: no reverse replication, orders stranded
```

How to prove it:

- The **Endpoint status by endpoint** metric shows the on-premises endpoint returning to 1 at the minute of failback.
- **Queries by endpoint returned** shows the answers flipping back.
- In the data, list order IDs created in Azure between failover and failback that don't exist on-premises. Also check for **ID collisions**: if both sites use local sequences, the same order number may now mean two different orders.

**2. Production architectural fix**

1. **Reconcile now.** Freeze writes in Azure. Export the Azure-only orders for the window and replay them on-premises through the normal order API, idempotently by a business key. Resolve collisions by hand and tell the affected suppliers.
2. **Make failback a human decision.** The failover runbook, triggered by an alert when the on-premises endpoint status drops, also **disables** that endpoint. Learn says a disabled endpoint isn't probed and isn't returned, so recovery can't pull traffic back.

```bash
# Run as the last step of failover: on-premises cannot come back on its own
az network traffic-manager endpoint update -g rg-portal --profile-name tm-supplier \
  -n onprem --type externalEndpoints --endpoint-status Disabled
```

3. **Make the probe data-aware too.** The on-premises `/health/ready` returns 200 only when that site holds the **writable primary role** for the database. Even if someone re-enables the endpoint early, it stays out until the data role moves.
4. **Fix the replication direction.** After failover, Azure is the primary. Set up reverse replication from Azure to on-premises before any failback. If your database technology can't reverse in place, plan a delta export and import instead; check what it supports.
5. **Write the failback runbook:**
   - confirm on-premises is stable;
   - reverse-sync until lag is zero;
   - freeze writes briefly, with a maintenance banner;
   - verify counts and checksums;
   - move the primary role on-premises;
   - enable the on-premises endpoint and disable Azure;
   - wait for the TTL plus connection drain, then lift the freeze.
6. **Add guardrails.** Use globally unique order IDs, such as GUIDs or site-prefixed keys. Add **write fencing**: a site without the primary role rejects writes with 503 instead of accepting them. Drill failover *and* failback twice a year.

**3. Key trade-offs**

- **Manual failback.** The portal stays on Azure longer, with more cost and latency to on-premises systems, in exchange for no silent data loss.
- **Write freeze.** A few minutes of read-only portal per failback, which suppliers tolerate far better than lost orders.
- **Data-aware probe.** Stops premature failback, but a buggy role check can keep a healthy site out, so alert on "healthy but not primary".
- **Active-active.** Avoids failback entirely, but needs conflict resolution in the order domain. That's rarely worth it for one portal.

#### Follow-up question and quick answer

> **Follow-up:** Should failover be manual as well?
>
> **Quick answer:** For a site that takes writes, detection should be automatic and promotion should be fenced. If on-premises is only partitioned and still accepting local writes, automatic failover creates the same split brain in reverse. Automate the alert and the runbook, and let the person on call confirm the old primary is fenced before promotion.

> 🔗 **Go deeper:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) · [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days)

## API Management topology: tiers, workspaces and the self-hosted gateway (Q184–Q192)

### Q184. Premium classic or Premium v2 at 6,000 RPS

> **Scenario.** A fintech is building a new multi-region API platform for 6,000 RPS with private backends. Do you choose API Management Premium (classic) or Premium v2, and how do networking, scaling, multi-region and feature gaps shape the decision? What would make you revisit it in a year?

#### Architectural answer

**1. Root cause / core challenge**

The two tiers fail the brief in different places. **Premium (classic)** is the only tier with built-in **multi-region deployment**, but its VNet injection is the older, heavier model. **Premium v2** (GA November 2025) has the simpler networking and more units, but Learn lists **multi-region deployment as unavailable** in the v2 tiers. So the real question is: one instance stretched across regions, or one instance per region stitched together by you?

Facts that shape the answer, from the Learn tier comparison and the v2 overview:

| | Premium (classic) | Premium v2 |
|---|---|---|
| Multi-region | Yes; gateways only, management plane in the primary region | No; one region per instance |
| Scale units | 12 per region | 30 |
| VNet | Injection, external or internal mode | Simplified injection or integration, chosen at creation, no switching |
| Inbound private endpoint | Yes; but Front Door Private Link needs a classic instance in public mode | Yes |
| Self-hosted gateway | Yes | No |
| Backup and restore, static IP, DDoS Protection, Git config | Yes | No |
| Availability zones, workspaces | Yes | Yes |

For capacity, Learn says unit throughput is an estimate for rough planning, not a limit. Load-test your own policy mix. Learn's rule is to scale when capacity stays above **60–70%** for about 30 minutes. Illustrative: if one unit carries 1,000 RPS of your mix at 65% CPU, each region needs **6 units** to carry all 6,000 RPS alone after a failover. That fits either tier.

**2. Production architectural fix**

**My default for a new build is Premium v2, one instance per region, unless a hard requirement forces classic.**

1. **Deploy two independent Premium v2 instances**, one per region, each **VNet-injected**. Give each a dedicated subnet delegated to `Microsoft.ApiManagement/service`. Learn's minimum is /27 and its recommendation is /24, and a /25 already reaches the 30-unit cap. Backends stay private in peered spokes.
2. **Put Front Door Premium in front, with a Private Link origin to each gateway** (subresource `Gateway`). Learn caps each Front Door regional Private Link cluster at **7,200 RPS per profile**. After a failover, all 6,000 RPS go through one cluster, which leaves only 20% headroom. So give each instance a second origin that uses a different Private Link region.

```bash
# Shape only — check the current docs
az afd origin create -g rg-edge --profile-name afd-api --origin-group-name apim \
  --origin-name apim-uks --host-name apim-uks.azure-api.net \
  --origin-host-header apim-uks.azure-api.net --priority 1 --weight 500 \
  --enable-private-link true --private-link-location uksouth \
  --private-link-resource $APIM_UKS_ID --private-link-sub-resource-type Gateway \
  --private-link-request-message "afd-api"
```

3. **APIOps is the source of truth.** Every API, policy, product and named value deploys to both instances from Git, which also replaces the missing backup and restore. Rate-limit counters are per gateway either way: Learn says classic multi-region counts per region too. Design quotas per region, or move quota state to a shared store.
4. **Plan the identity seams.** Subscription keys, developer portal users and products now exist twice. Prefer OAuth with `validate-jwt` to subscription keys, so there's nothing to synchronise.
5. **Add guardrails.** Alert on **CPU Percentage of Gateway** above 65% per instance; drill a regional evacuation quarterly.

**Choose Premium (classic) instead when** you need the self-hosted gateway for on-premises or other clouds, one developer portal and key set across regions, static IPs for partner allowlists, or backup and restore by regulation. Accept internal mode with your own regional routing, and the control plane tied to the primary region.

**3. Key trade-offs**

- **Two v2 instances.** Two control planes, so no single management-plane region, but double the configuration to keep in step.
- **Classic multi-region.** One configuration and one portal, but the management plane lives in one region. Infrastructure changes also take longer, and Learn notes classic autoscale can take around 30 minutes.

**What makes you revisit in a year:**

- multi-region or the self-hosted gateway arrives in Premium v2 (Microsoft says both are on the roadmap, with no date);
- migration tooling from classic to v2;
- Premium v2 reaches your preferred regions;
- changes to Front Door's Private Link limits.

#### Follow-up question and quick answer

> **Follow-up:** Can you start on classic Premium and move to Premium v2 later?
>
> **Quick answer:** Learn says there's no automated migration from classic to v2 today, so it would be a new instance plus a cut-over. That's cheap only if APIOps already owns all configuration and clients use OAuth rather than instance-specific keys. Build that discipline from day one, whichever tier you choose.

> 🔗 **Go deeper:** [Q29. Which API Management tier would you choose for HorizonCloud, and what changed with the v2 tiers?](#azs-interview-tier2/h-q29-which-api-management-tier-would-you-choose-for-horizoncloud-and-what-changed-with-the-v2-tiers) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q185. Standard v2 at its scale ceiling on Black Friday

> **Scenario.** A fashion retailer's API platform on API Management Standard v2 hits its maximum scale units on Black Friday, and gateway latency climbs from 20 ms to 900 ms. What are your options in the next hour, and what do you change before next year?

#### Architectural answer

**1. Root cause / core challenge**

Standard v2 tops out at **10 units** (Learn). Once those are saturated, Learn says API Management doesn't gently throttle. It behaves "like an overloaded web server": requests queue, latency climbs, connections drop and requests time out. The service limits page adds that gateway capacity protection can also return 429s. So 900 ms is queueing inside the gateway, and the only levers left are **less work per request** and **fewer requests reaching it**.

Gateway CPU isn't only request count. Learn lists the drivers: complex transformation policies, TLS handshakes on new connections, large bodies, and **slow backends**, because slow responses hold resources longer.

How to prove it is the gateway and not the backends:

- **CPU Percentage of Gateway** (the v2 metric, Max and Avg) sits near 100% at 10 units.
- In `ApiManagementGatewayLogs`, gateway overhead is roughly `TotalTime − BackendTime`. Find which operations consume it:

```kusto
ApiManagementGatewayLogs
| where TimeGenerated > ago(30m)
| summarize calls = count(), p95Total = percentile(TotalTime, 95),
            p95Backend = percentile(BackendTime, 95), cacheHits = countif(Cache == "hit")
  by ApiId, OperationId
| extend gatewayMs = p95Total - p95Backend
| order by calls desc
```

**2. Production architectural fix**

**In the next hour**, in this order:

1. **Shed low-value traffic before it reaches API Management.** At Front Door, add WAF custom rules that rate-limit or block low-value routes, such as recommendations, analytics beacons and wish-list sync. Set the policy's custom block response to a 429 or 503 the clients already retry on (shape only — check the current docs). Shedding at the edge saves gateway CPU entirely; a `rate-limit-by-key` inside API Management still spends CPU on every rejected call.
2. **Cache the hot reads.** Catalogue, price and stock-band GETs are the usual bulk.
   - At Front Door, cache them for 30–60 seconds (illustrative) with a tight cache key (see [Q152](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge)). That removes the requests from API Management altogether.
   - Inside API Management, `cache-lookup` and `cache-store` use the built-in cache (1 GB on Standard v2). Learn warns this cache is volatile, so keep a rate limit behind it.
3. **Cut the per-request cost.** Turn off body logging and verbose tracing for the day, lower Application Insights sampling, and pause heavy transformation policies where clients tolerate the raw shape.
4. **Protect checkout.** Give checkout and payment operations their own `rate-limit-by-key` ceilings that are never shed. Set short backend timeouts, so a slow downstream can't pin gateway resources.
5. **Only if your APIOps pipeline can stamp an instance in minutes:** create a second Standard v2 instance, deploy just the checkout API to it, and route `/checkout/*` there with a Front Door route. Learn says v2 instances deploy in minutes, but an untested pipeline on Black Friday is a new outage.

Upgrading isn't an answer for this hour. Learn documents in-place tier changes between Basic v2 and Standard v2 only, so moving to **Premium v2** (30 units) means a new instance. Check the current docs before relying on any other path.

**Before next year:**

1. **Measure capacity per unit** with a load test of the real policy mix. Size for peak at Learn's **60–70%** guidance: on Standard v2, peak should use no more than about 60–70% of what 10 units can carry.
2. **Shard or move up.** Either split by domain (catalogue, checkout, partner) across several Standard v2 instances behind Front Door, or build a Premium v2 instance and migrate through APIOps. Premium v2 also brings availability zones and workspace gateways, so checkout gets isolated capacity.
3. **Scale ahead of the peak.** Use scheduled scale-out the day before, plus a load test in October against production-like data.
4. **Add guardrails.** Alert at 65% gateway CPU for 20 minutes, per Learn's example, and add a "units at max" alert that pages a person.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Edge shedding | Instant CPU relief | Some features go dark; needs a pre-agreed priority list |
| Edge and gateway caching | Large cut in load | Staleness on prices; cache-key mistakes are customer-visible |
| Sharded Standard v2 | Isolation, cheaper than one big tier | More instances, keys and pipelines |
| Premium v2 | 30 units, zones, workspace gateways | Higher standing cost, new-instance migration |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on autoscale and set the maximum higher?
>
> **Quick answer:** Autoscale can't pass the tier's 10-unit ceiling, and adding units takes time while the queue grows. It helps you reach 10 units early, not exceed them. The durable fixes are fewer requests at the gateway, a bigger tier, or more instances.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [API Management response caching](#sd-caching/h-api-management-response-caching) · [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)

### Q186. One global policy edit takes down 30 teams

> **Scenario.** A bank's 30 product teams share one API Management instance, and one team's global policy edit took every API down for 25 minutes. Do you split into multiple instances, adopt workspaces or federate with APIOps, and how do you govern the result?

#### Architectural answer

**1. Root cause / core challenge**

The global (all APIs) scope tops a five-level chain: global, workspace, product, API, operation. Every narrower scope that includes `<base/>`, as Learn recommends, runs it first. So one XML document was shared by all 30 teams, and Learn says configuration normally reaches the gateways in under 10 seconds. Nothing stood between "saved" and "every API".

The deeper failure is permissions. A product team that can edit the global policy almost certainly holds **API Management Service Contributor**, Learn's "super user" role. The engineer used the access the platform gave them.

Workspaces alone wouldn't have stopped this. Learn states that workspace gateways "execute the full policy chain, including the service-level global policy". Workspaces isolate **administration** and **runtime capacity**. They don't isolate the global scope.

How to prove it:

- In the Activity Log, find the write to the service-level policy resource (`Microsoft.ApiManagement/service/policies`), with its caller and time.
- In `ApiManagementGatewayLogs`, failures start in the same minute across every API, and `LastErrorScope` points at the global scope:

```kusto
ApiManagementGatewayLogs
| where TimeGenerated between (datetime(2026-12-01 09:50) .. datetime(2026-12-01 10:30))
| where IsRequestSuccess == false
| summarize failures = count(), apis = dcount(ApiId)
    by bin(TimeGenerated, 1m), LastErrorScope, LastErrorReason
```

**2. Production architectural fix**

1. **Mitigate.** Republish the last known-good global policy from Git and freeze global-scope edits. If 25 minutes went on finding the old XML, Git wasn't yet the source of truth.
2. **Adopt workspaces, not 30 instances.** Group the teams into domain workspaces, such as payments, cards and lending. Learn lists workspaces in Basic v2, Standard v2, Premium and Premium v2. **Workspace gateways**, which give separate runtime capacity, exist only in **Premium and Premium v2**. [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) compares those two tiers.
3. **Place gateways by criticality.** Learn's advice:
   - Give each mission-critical workspace, such as payments, its own workspace gateway.
   - Spread the rest across **at least two** shared gateways.

   A gateway takes up to 30 workspaces, must sit in the primary region, and has no custom hostname or inbound private endpoint. Put Application Gateway or Front Door in front: that adds your hostname and lets you quarantine a noisy workspace onto another gateway.
4. **Split instances only at hard boundaries:** a separate regulatory perimeter, a network posture one instance can't express, or features workspaces lack. Learn lists self-hosted gateways, external cache, credential manager and MCP servers among them, and Defender for APIs doesn't cover workspace APIs.
5. **Re-cut RBAC.** Remove Service Contributor from product teams. Give them **API Management Workspace API Developer** or **Workspace API Product Manager** at workspace scope, plus the paired service-scoped role that Learn requires. Platform administrators get Service Contributor through PIM only.
6. **Make APIOps the only write path.** Use APIOps CLI (`extract`, then `publish`). The legacy toolkit had separate Extractor and Publisher binaries.
   - Put the global policy file under CODEOWNERS for the platform team, with two approvers.
   - Gate each release on `apiops publish --dry-run`, then promote the same commit through each environment. Learn notes that workspace child overrides aren't applied at publish yet.
7. **Canary the global scope.** Learn suggests `choose` on `context.Deployment.Gateway.Id` for per-gateway behaviour. Use it to land a global change on one low-risk workspace gateway first:

```xml
<!-- Global policy. Shape only — check the current docs for gateway ID values -->
<policies>
  <inbound>
    <choose>
      <when condition="@(context.Deployment.Gateway.Id == "gw-canary")">
        <!-- candidate global change, live on the canary gateway only -->
      </when>
    </choose>
  </inbound>
  <backend><forward-request /></backend>
  <outbound />
  <on-error />
</policies>
```

8. **Add guardrails.** Assign the built-in Azure Policy `API Management policies should inherit parent scope policies using <base/>`, alert on any global-policy write not made by the pipeline identity, and keep the global policy small.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Workspaces with shared gateways | One portal, central governance, cheap | Shared capacity; the global scope still spans everything |
| Dedicated workspace gateways | Runtime isolation per domain | Extra cost per gateway, fewer regions, no custom hostnames |
| Separate instances | Full isolation, control plane included | Many portals and key sets, and baselines that drift |

#### Follow-up question and quick answer

> **Follow-up:** Why not give each of the 30 teams its own Standard v2 instance and be done with it?
>
> **Quick answer:** It isolates everything, the control plane included, but you get 30 developer portals, 30 key sets and 30 copies of the security baseline that drift apart. Choose it only when teams have separate consumers and no shared discovery need. For a bank, one governed instance with workspaces, plus a second instance for a genuinely separate perimeter, is usually the better shape.

> 🔗 **Go deeper:** [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) · [Policy as code: rules in a repository, with a pipeline](#ea-governance/h-policy-as-code-rules-in-a-repository-with-a-pipeline) · [PIM: Owner on request, not on payroll](#az-governance-policy/h-pim-owner-on-request-not-on-payroll)

### Q187. Primary region outage freezes the management plane

> **Scenario.** A multi-region API Management Premium deployment loses its primary region. Secondary gateways keep serving traffic, but for three hours nobody can publish a policy fix, rotate a subscription key or onboard a partner. What is the control-plane dependency, and how do you design around it?

#### Architectural answer

**1. Root cause / core challenge**

Classic Premium multi-region replicates **only the gateway**. Learn is explicit: the management plane and developer portal stay in the primary region, the one where you first deployed. If the primary goes offline, both become unavailable, while secondary regions "continue to serve API requests by using the most recent gateway configuration". Each task in the scenario is a management-plane write: a policy publish, a key regeneration, and a new user or subscription. So the platform behaved as documented. The design treated "gateway available" as "service available".

Second-order effects that catch teams out:

- **Capacity is frozen.** Learn says autoscaling applies only to the primary region. Scaling a secondary is a management operation, so you can't add units during the outage.
- **Recent edits can be lost.** Changes reach the regions in about 10 seconds, so a change made just before the outage may never arrive.
- **State is regional.** Rate-limit counters and the internal cache aren't replicated between regions.

How to prove it:

- Azure Resource Manager calls (`az apim show`, any API update) fail or time out.
- Service Health shows the primary region's incident.
- Meanwhile, `ApiManagementGatewayLogs` shows successful requests with `Region` set to the secondary.

```mermaid
flowchart LR
    partners["Partners and apps"] --> fd["Azure Front Door"]
    fd --> g2["Secondary gateways<br/>last synced config"]
    fd -->|"break-glass origin"| standby["Standby instance<br/>published by APIOps"]
    partners -->|"OAuth tokens"| entra["Microsoft Entra ID"]
    subgraph primary["Primary region offline"]
        mp["Management plane"]
        portal["Developer portal"]
    end
    mp -->|"config sync stopped"| g2
```

**2. Production architectural fix**

1. **Set two RTOs.** Write down a data-plane RTO (near zero for gateways) and a separate control-plane RTO. Without design, the control-plane RTO equals Microsoft's recovery time for the region, which you can't predict.
2. **Move day-two operations off API Management's control plane.**
   - **Onboarding:** switch partners to Entra ID client credentials. API Management validates the token and per-partner role claims, so onboarding becomes an app registration and an app-role grant in Entra ID, which doesn't depend on your primary region.
   - **Revocation:** remove the role grant or disable the service principal in Entra ID, with no API Management write.
   - **Throttling:** key per-partner limits on the token's `azp` claim, so they also need no API Management write.

```xml
<!-- Shape only — check the current docs. Numbers are illustrative -->
<validate-jwt header-name="Authorization" failed-validation-httpcode="401" require-scheme="Bearer">
  <openid-config url="https://login.microsoftonline.com/{{tenant-id}}/v2.0/.well-known/openid-configuration" />
  <audiences><audience>api://partner-claims</audience></audiences>
  <required-claims>
    <claim name="roles" match="any"><value>Partner.Claims.Read</value></claim>
  </required-claims>
</validate-jwt>
<rate-limit-by-key calls="600" renewal-period="60"
  counter-key="@(context.Request.Headers.GetValueOrDefault("Authorization","").AsJwt()?.Claims.GetValueOrDefault("azp","none"))" />
```

3. **Keep emergency levers upstream.** Front Door's WAF and rules engine don't depend on your primary region. Use them to block an abusive client, disable a broken route, or block a leaked subscription key by matching its header value. [Q182](#sa-m04/h-q182-plan-b-for-a-global-front-door-outage) covers Front Door's own failure.
4. **Over-provision the secondaries** for full load, because you can't scale them during the outage.
5. **Build a standby control plane.** Pick one:
   - **Warm:** a second, independent instance in another region, published by the same APIOps pipeline on every merge. Give it minimum units and make it a lower-priority Front Door origin. It has its own management plane and portal. Its keys differ, which step 2 makes harmless.
   - **Cold:** scheduled classic backups, restored into a new instance. A backup includes users and subscriptions, so keys survive. But backups expire after 30 days, and v2 tiers have no backup and restore. Provisioning a classic instance is slow: Learn quotes 30–40 minutes to create a Developer-tier instance in a VNet. Expect an RTO in hours, and test it.
6. **Write the runbook and drill it.** Name who declares control-plane loss and the trigger, for example 30 minutes without Azure Resource Manager (illustrative). Each quarter, publish to the standby and route a small share of traffic to it.

**3. Key trade-offs**

- **Accept the dependency.** It costs nothing, but you have no fixes, keys or onboarding for as long as the region is down. That's fine for internal APIs with slow change.
- **Entra-first identity.** It removes most control-plane needs. It costs partner migration and changes how you meter usage.
- **Warm standby versus backup.** The standby recovers fastest but adds standing cost and a second portal. Backup is cheap, but recovery takes hours and exists only on classic tiers.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just promote a secondary region to primary during the outage?
>
> **Quick answer:** I'm not aware of a documented customer operation that moves the management plane to a secondary location mid-outage. Learn describes the primary as fixed to where you first deployed, so check the current docs. Treat moving the primary as Microsoft's recovery, and design so you don't need it: Entra ID for identity, Front Door for emergency levers and a standby instance for configuration.

> 🔗 **Go deeper:** [Control plane vs data plane for operations](#az-ops-hybrid/h-control-plane-vs-data-plane-for-operations) · [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q188. Portal and management endpoint exposed through Application Gateway

> **Scenario.** An insurer runs API Management in internal VNet mode behind Application Gateway. A penetration test reaches the developer portal and management endpoint from the internet through the gateway. How do you expose only the gateway hostname, and what do you check in listeners, paths and DNS?

#### Architectural answer

**1. Root cause / core challenge**

Internal mode makes API Management private. Application Gateway then decides what becomes public again. The exposure usually comes from one of three shapes:

- **The tutorial was copied whole.** Learn's integration article deliberately publishes three hostnames on **public listeners**: gateway, developer portal and management endpoint. Each has its own probe and rule. Teams adopt it as a template.
- **A catch-all public listener.** A **basic** listener on the public frontend accepts any host. The backend pool is the API Management private VIP, and the backend settings preserve the host header. Learn notes the gateway also uses the incoming host as the SNI by default. Send `Host: portal.<domain>` to the public IP, and API Management serves the portal, because it routes by hostname. [Q170](#sa-m04/h-q170-new-tenant-hostname-lands-on-another-tenant-s-pool) covers the priority trap with basic listeners.
- **The gateway hostname exposes everything.** Even with a single listener, internal-only APIs on the same hostname are reachable unless paths are restricted.

The management hostname is the **direct management API** (`<service>.management.azure-api.net` or its custom name). Learn says it was retired on **15 March 2025** and should be disabled. Real administration goes through Azure Resource Manager and never needs your gateway.

DNS isn't the control. An attacker doesn't need public DNS to send a crafted `Host` header to your IP.

How to prove it:

```kusto
AGWAccessLogs
| where TimeGenerated > ago(30d)
| summarize hits = count(), ips = dcount(ClientIp)
    by ListenerName, RuleName, OriginalHost, BackendPoolName
| order by hits desc
```

Any public listener serving a host other than `api.<domain>` is the finding. Confirm from outside with `curl --resolve portal.<domain>:443:<public-ip> https://portal.<domain>/`.

**2. Production architectural fix**

1. **Close it now.** Delete the public listeners and rules for the portal and management hostnames. Keep private-frontend listeners if staff need the portal internally. Disable the direct management API if it's still on.
2. **Pin the public path to one hostname.**
   - Use one **multi-site** HTTPS listener for `api.<domain>`, with SNI required. Have no basic listener on the public frontend.
   - In the backend settings, set **host name override** to `api.<domain>`, so a spoofed host header can't reach another API Management endpoint.
   - Attach a per-listener WAF policy that blocks any other host:

```bash
# Shape only — check the current docs
az network application-gateway waf-policy custom-rule create -g rg-edge \
  --policy-name waf-api-public -n OnlyApiHost --priority 5 \
  --rule-type MatchRule --action Block
az network application-gateway waf-policy custom-rule match-condition add -g rg-edge \
  --policy-name waf-api-public --name OnlyApiHost \
  --match-variables RequestHeaders.Host --operator Equal \
  --values api.insurer.example --negate true --transforms Lowercase
```

3. **Restrict paths.** Publish only the external API prefixes. Use a path-based rule, or a WAF rule that blocks any `RequestUri` outside an allow-list such as `/partner/claims/v1/`. Keep internal APIs on a separate hostname that only a private listener serves.
4. **Split DNS.**
   - Public DNS holds only `api.<domain>`, pointing at the gateway's public IP.
   - The private DNS zone holds the gateway, portal and management names, pointing at the API Management private VIP or the gateway's private frontend.
   - Remove any stale public records.
5. **If partners need the portal,** give it its own listener and WAF policy, so portal-specific rule exclusions don't weaken the API listener. Learn lists rules that break the portal, such as 942200. Use Entra External ID sign-in, and never publish management.
6. **Add guardrails.**
   - Add a pipeline test that sends portal and management host headers to the public IP and expects 403.
   - Add a policy check that flags public listeners whose hostname isn't on an allow-list.
   - Re-test after every gateway change.

**3. Key trade-offs**

- **Host name override.** It closes spoofing. But redirects and cookies must use the API hostname, which is fine for APIs and wrong for the portal.
- **Path allow-list.** It is tight, but each new external API needs a gateway change. Automate the change from APIOps metadata.
- **Separate portal listener.** Partners keep self-service, but you get a second attack surface to tune and monitor.
- **No public portal at all.** This is the safest option. Onboard partners through an internal or partner-network channel instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove the portal and management records from public DNS?
>
> **Quick answer:** DNS hides names; it doesn't enforce anything. The tester can send any host header to the gateway's public IP. Only the listener set, the backend host override and a WAF host check decide what's reachable.

> 🔗 **Go deeper:** [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [Q20. How do Private DNS zones make private endpoints work, and what is the split-horizon DNS trap?](#az-interview-tier2/h-q20-how-do-private-dns-zones-make-private-endpoints-work-and-what-is-the-split-horizon-dns-trap)

### Q189. Does a six-person team need API Management

> **Scenario.** A six-person SaaS team asks whether it needs API Management at all, since Front Door and in-app middleware already handle auth, throttling and versioning for 40 endpoints. What do you recommend, and at what point does a dedicated gateway earn its cost and latency?

#### Architectural answer

**1. Root cause / core challenge**

This is a cost-of-ownership decision, not a defect. API Management sells **consumer management**: products, subscriptions, per-consumer quotas, a developer portal, versions and revisions, and policy reuse across many backends. A small team with one codebase and its own clients may need none of that yet. It would pay a standing unit cost, an extra hop and a new tier to operate.

But "Front Door plus middleware already does it" hides two gaps worth checking:

- **Throttling isn't per customer.** Learn says the ASP.NET Core rate limiter keeps counters **per app instance**. Three instances at 100 per minute allow 300. Front Door WAF rate limits count per socket IP and **per edge location**, and are approximate below about 200 requests per minute. Neither gives "tenant X gets 10,000 calls a day".
- **Consistency depends on discipline.** Auth, versioning and limits are re-implemented in each service. Six people can keep that consistent. Fifteen people across two stacks usually can't.

How to decide with data, not taste:

- Count distinct external consumers, and ask whether they need self-service keys and docs.
- List the policies duplicated across services.
- Measure the latency a gateway would add with a two-week spike. In `ApiManagementGatewayLogs`, `TotalTime − BackendTime` is the gateway's own overhead. Don't accept anyone's guessed number, including Microsoft's.

**2. Production architectural fix**

**My recommendation today: don't add API Management. Harden what you have, and agree in writing on the tripwires that trigger it.**

1. **Harden the edge.**
   - Keep Front Door WAF rate-limit rules for abuse, per IP.
   - Front Door Premium also offers JWT validation through an authentication policy, but it's in public preview, so don't rely on it for production auth yet.
2. **Centralise the middleware.** Ship one internal package with the JWT validation, the `Asp.Versioning` conventions, problem details and the rate-limit policy. That gives every service the same behaviour.
3. **Make throttling honest.**
   - For per-tenant quotas, keep counters in a shared store, such as Redis, keyed by tenant.
   - Or accept per-instance limits and document that the effective limit is the configured limit times the instance count.
4. **Publish an OpenAPI contract per version** and run breaking-change checks in CI. That's the part of API governance you need now.
5. **Agree the tripwires.** When one fires, introduce API Management:

| Tripwire | Why a gateway pays then |
|---|---|
| External developers or partners need self-service onboarding | Developer portal, products and subscriptions |
| Per-customer quotas, tiers or usage billing | `quota-by-key` and per-subscription analytics |
| A second team or stack, or acquired APIs | One policy layer instead of N re-implementations |
| Mediation: SOAP to REST, aggregation, mocking, revisions | Policy and revision features |
| Shared LLM back ends needing token limits | AI gateway policies such as `llm-token-limit` |
| A regulator wants one audited choke point | Central logs and policy |

6. **Plan the entry path now, so adopting it is cheap.**
   - Start behind Front Door on **Standard v2**. Learn calls Basic v2 a development and test tier, although it has an SLA.
   - Drive it from APIOps from day one.
   - Move rate limiting and versioning into policies only once a consumer needs them.

No prices here. Model the units on the [pricing page](https://azure.microsoft.com/pricing/details/api-management/) for your region, and set that figure against the engineering weeks a portal and quota system would cost you to build.

**3. Key trade-offs**

- **Stay as is.** Cheapest and fewest hops, but the team owns consumer management in code.
- **API Management now.** It gives you consumer management on day one. The costs are standing spend, a latency hop you must measure, and a new operational surface for six people.
- **Build your own portal and quotas.** Looks cheap; becomes the dear option once partners arrive.
- **Choose differently** if the first enterprise customer contractually requires per-client keys, quotas and a portal. Then the tripwire has already fired.

#### Follow-up question and quick answer

> **Follow-up:** The CTO worries that API Management becomes a single point of failure. Is that fair?
>
> **Quick answer:** It is a new dependency in the request path, so it must be zone-redundant (Learn's reliability guide lists zone support for Standard v2, Premium v2 and Premium), scaled with headroom and monitored like any tier. You keep Front Door's ability to route around it for emergencies, and you rehearse that route. A single point of failure is a design choice, not a property of the product.

> 🔗 **Go deeper:** [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload) · [Rate limiting inside a service](#services-gateways/h-rate-limiting-inside-a-service) · [Q33. What should you offload to API Management (auth, TLS, rate limiting), and what must stay in the services?](#dp-interview-senior/h-q33-what-should-you-offload-to-api-management-auth-tls-rate-limiting-and-what-must-stay-in-the-services)

### Q190. Self-hosted gateways restart empty after a WAN outage

> **Scenario.** A manufacturer runs the API Management self-hosted gateway on Kubernetes at each plant. After a three-day WAN outage, pods that restarted came back with no configuration and refused all traffic, halting the production line. Why, and how do you design for disconnected operation?

#### Architectural answer

**1. Root cause / core challenge**

The self-hosted gateway is designed to "fail static", but only for pods that keep running. Learn spells out the two modes:

- **Without configuration backup:** running gateways keep serving from an in-memory copy, but stopped gateways "won't be able to start".
- **With backup:** a stopped gateway starts from the copy it saved to a persistent volume.

The plants ran without backup. Over 72 hours some pods restarted: a node reboot, an eviction, a liveness kill or a rollout. Each came back empty, the readiness probe on `/status-0123456789abcdef` kept it out of service, and the line stopped.

Three second-order couplings make this worse:

- **Image pulls need the WAN.** Pods pull from `mcr.microsoft.com`. A pod rescheduled to a node without the image cached can't even start the container. Learn's production page says the portal YAML uses the `latest` tag, and with that tag Kubernetes defaults to pulling every time.
- **Token expiry.** The default access token lasts at most **30 days**. If it lapses during or just after the outage, Learn says "the gateway loses connectivity" when the WAN returns, so the outage outlives the WAN.

How to prove it:

- `kubectl describe pod` shows the restart reasons and any `ImagePullBackOff`.
- The logs show configuration-endpoint failures.
- The deployment has no volume mounted at `/apim/config`.
- The portal's gateway view shows the last heartbeat, which normally arrives every minute.

```mermaid
flowchart TD
    start["Gateway pod scheduled"]
    img{"Image on node<br/>or plant registry?"}
    cfg{"Config endpoint reachable<br/>and token valid?"}
    bak{"Backup present<br/>at /apim/config?"}
    live["Download config and serve"]
    backup["Serve last saved config"]
    stuck["No config<br/>readiness fails, line stops"]
    pullfail["Container never starts"]
    start --> img
    img -->|"no"| pullfail
    img -->|"yes"| cfg
    cfg -->|"yes"| live
    cfg -->|"no"| bak
    bak -->|"yes"| backup
    bak -->|"no"| stuck
```

**2. Production architectural fix**

1. **Mitigate.** While the WAN is down, don't drain nodes, roll out or restart gateways. If pods are already empty, the only fast route is a pre-approved bypass: point the line systems at the backends directly and log the decision.
2. **Turn on configuration backup.**
   - Learn requires a volume mounted at `/apim/config`, owned by group ID 1001 (set `fsGroup`).
   - The Helm chart exposes `gateway.configuration.backup.enabled` and a PVC that defaults to 50Mi `ReadWriteMany`. The chart comment says to use RWX for multiple replicas.
   - The storage class must be **local to the plant**. A cloud-backed volume fails in exactly the outage you're designing for.

```bash
# Shape only — check the current chart values
helm upgrade --install apim-gw azure-apim-gateway/azure-api-management-gateway \
  --namespace apim-gw \
  --set gateway.configuration.uri='plant-apim.configuration.azure-api.net' \
  --set gateway.auth.key="$GW_TOKEN" \
  --set gateway.configuration.backup.enabled=true \
  --set gateway.configuration.backup.persistentVolumeClaim.storageClassName=plant-local-rwx \
  --set gateway.configuration.backup.persistentVolumeClaim.accessMode=ReadWriteMany \
  --set highAvailability.enabled=true
```

3. **Make images local.** Pin a specific version tag, which Learn recommends for production. Mirror it into a plant registry, and set `imagePullPolicy: IfNotPresent`.
4. **Run for availability.** Learn's production minimum is three replicas. Add topology spread and a PodDisruptionBudget. Start with requests of two cores and 2 GiB, then load-test. Open UDP 4290 and 4291 so rate-limit counters sync between local pods.
5. **Fix credential lifetime.**
   - Automate token renewal with the Gateway - Generate Token operation, triggered by the token-expiry events.
   - Renew often enough that the remaining lifetime always exceeds your longest plausible outage. For example, renew weekly so at least three weeks remain (illustrative).
   - Alternatively, use Entra ID authentication with a certificate (`config.service.auth.azureAd.certificatePath`). Learn's workload-identity option is described as native to AKS, so check its support for on-premises clusters.
6. **Observe locally.** Learn notes that telemetry to Azure is lost while disconnected, so send logs and metrics to a plant collector (`telemetry.logs.local`, StatsD or OpenTelemetry).
7. **Prove it.** In a test cell, block outbound 443 for 72 hours, delete every pod, and confirm they start from backup. Repeat with an expired token.

**3. Key trade-offs**

- **Backup.** It makes restarts safe. But a pod restarts with whatever configuration it last saw, including a bad change pushed just before the outage, so keep APIOps gates strict. On-site RWX storage is also a new thing to run.
- **Plant registry.** Removes a WAN dependency; adds image promotion work.
- **Bypass path.** It keeps the line running, but drops authentication and limits. Use it for minutes, with sign-off.
- **Entra ID certificate auth.** It removes the 30-day treadmill, but adds certificate lifecycle work and a dependency on reaching the Entra endpoints.

#### Follow-up question and quick answer

> **Follow-up:** Could the plants move to Premium v2 to get the newer platform?
>
> **Quick answer:** Not for this design. Learn lists the self-hosted gateway as unavailable in the v2 tiers. It needs Developer (a single gateway node and no SLA) or Premium (classic). Plants that depend on local gateways tie that instance to classic Premium until the feature reaches v2; [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) covers the wider tier choice.

> 🔗 **Go deeper:** [PodDisruptionBudgets: how many may leave at once](#k8s-pod-lifecycle/h-poddisruptionbudgets-how-many-may-leave-at-once) · [Azure Arc: bringing Leeds into ARM](#az-ops-hybrid/h-azure-arc-bringing-leeds-into-arm) · [Q118. Single-region DNS resolver takes down plants](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)

### Q191. Expired gateway token stalls 400 store gateways

> **Scenario.** Six weeks after rollout, every self-hosted gateway across a retailer's 400 stores stops picking up new API versions on the same day, while traffic keeps flowing. What expired, why did nobody notice, and how do you move to Entra ID authentication with automated rotation?

#### Architectural answer

**1. Root cause / core challenge**

The **gateway access token** expired. By default, a self-hosted gateway authenticates to the configuration endpoint (`<name>.configuration.azure-api.net`) with a shared-access token. Learn says the token is valid for **a maximum of 30 days**, and the Generate Token API caps `expiry` at 30 days. It must be regenerated and pushed to every cluster before then. All 400 stores failed on one day because they shared **one Gateway resource and one token**, copied into every store's manifests. Six weeks rather than 30 days usually means the token was regenerated once mid-rollout and nothing scheduled the next one.

Traffic kept flowing because the gateway is designed to **fail static**. Learn says a running gateway keeps serving from its in-memory configuration when it can't reach Azure. It polls for configuration every 10 seconds and sends a heartbeat every minute, and both now fail quietly. Nobody noticed because:

- readiness probes on `/status-0123456789abcdef` test the gateway, not how fresh its configuration is;
- the `GatewayTokenNearExpiry` and `GatewayTokenExpired` Event Grid events (preview) existed, but nobody subscribed to them;
- the gateway's Azure Monitor metrics stopped arriving, and a gap in data raised no alert.

It's also a time bomb: a restarted pod can't start without configuration backup, and with backup it starts on stale configuration.

How to prove it: check the gateway's status and last heartbeat in the portal, look in the activity log for when the token was last generated, and read `kubectl logs` for authentication failures against the configuration endpoint.

**2. Production architectural fix**

1. **Restore sync today.** Generate a new token from the **secondary** gateway key. Push it as a Kubernetes Secret through the stores' GitOps channel. Roll pods in waves of about 10%, with a pod disruption budget, and confirm heartbeats before each next wave. Don't regenerate the gateway key as a "reset": Learn says that invalidates every token.
2. **Choose the Entra option per cluster type.** Learn lists two:
   - **Workload identity.** There's no secret: federated credentials link a Kubernetes service account to an Entra app. It needs gateway image 2.11.0 or later and a cluster with an OIDC issuer. Learn focuses on AKS and says other distributions with OIDC support work. There's a catch at store scale: Entra allows **20 federated credentials per app**, and each cluster has its own issuer. 400 stores therefore need at least 20 apps.
   - **Entra app with a client secret or certificate.** This needs image 2.2 or later and works on any cluster. Use a **certificate** held in Key Vault.
3. **Grant the two custom roles from Learn.** Assign *API Management Configuration API Access Validator Service Role* to the instance's **system-assigned** managed identity; Learn supports only that identity type. Assign *API Management Gateway Configuration Reader Role* to each app.
4. **Automate rotation with an overlap.** An Entra app can hold two certificates at once. Issue the new one, deliver it through GitOps or the Secrets Store CSI driver, and remove the old one only after every store has heartbeated with the new one.
5. **Monitor freshness, not liveness.** Add a tiny `/ops/config-release` operation that returns a named value stamped by every APIOps release. A probe in each store compares it with the latest release ID and pages if a store lags by more than 15 minutes. Subscribe to the token events while any token remains. Turn on configuration backup (`/apim/config`, group ID 1001).

```yaml
# Shape only — check the current docs
apiVersion: v1
kind: ConfigMap
metadata:
  name: apim-gateway-env
data:
  gateway.name: gw-stores-north
  config.service.endpoint: https://apim-retail.configuration.azure-api.net
  config.service.auth: workloadIdentity   # azureAdApp for the certificate path
```

**3. Key trade-offs**

- **Workload identity.** No secrets, and Entra tokens are short-lived. But it needs OIDC-capable clusters and about 20 apps for 400 issuers.
- **Entra certificate.** Works on any store hardware, and you choose the lifetime. You still run rotation, but it's planned and overlapping, with no cliff edge.
- **Access token.** Simplest, but a hard 30-day cliff shared by the whole fleet.
- **More Gateway resources** (for example, one per region of stores). This shrinks the blast radius of a bad credential or policy, but adds resources to manage. Check your tier's self-hosted gateway limits first.

#### Follow-up question and quick answer

> **Follow-up:** A store's WAN link is down on the day its certificate rotates. What happens?
>
> **Quick answer:** Nothing visible: the gateway fails static on its in-memory configuration or its backup. When the link returns, it authenticates with whichever credential is still valid. That's why the old certificate stays registered until every store has reported in, and why the overlap must outlast your worst expected outage.

> 🔗 **Go deeper:** [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) · [Azure API Management](#azs-integration/h-azure-api-management) · [Q65. Dead KEDA scalers after pod identity removal](#sa-m02/h-q65-dead-keda-scalers-after-pod-identity-removal)

### Q192. Self-hosted gateway beside on-premises core banking

> **Scenario.** A hybrid bank keeps its core-banking APIs on-premises, and routing partner calls through cloud API Management and back over ExpressRoute adds 70 ms. Do you deploy the self-hosted gateway in the data centre, and what do you give up in SLA, patching, observability and security ownership?

#### Architectural answer

**1. Root cause / core challenge**

The 70 ms is a **hairpin**: partner, then the cloud gateway, then ExpressRoute to the data centre, then back the same way. Learn describes exactly this trade-off. The all-in-Azure gateway model is operationally simple but costs latency, compliance and data transfer. A self-hosted gateway next to the backends removes the hairpin.

The catch is ownership. The self-hosted gateway is Microsoft's container running on **your** platform. Learn's support policy makes the customer responsible for:

- gateway hosting;
- network configuration;
- the **gateway SLA**: capacity, scaling and uptime;
- diagnostics.

Keeping the gateway up to date is a **shared** responsibility. Microsoft owns the configuration endpoint and the container image. The feature exists only in the **Developer** and **Premium (classic)** tiers. The pricing page lists it as unavailable in all v2 tiers. It's an extra cost on Premium. Developer is free but limited to a single replica per deployment, so it isn't for production.

Before deciding, prove where the 70 ms lives:

- compare `TotalTime` with `BackendTime` in `ApiManagementGatewayLogs`;
- find where partners actually connect from.

If partners reach Azure over the internet, moving the gateway on-premises also means opening a new internet ingress into the data centre.

```mermaid
flowchart LR
    P["Partner systems"]
    subgraph az["Azure region"]
        AG["API Management<br/>Premium classic"]
        CFG["Configuration endpoint"]
    end
    subgraph dc["Bank data centre"]
        DMZ["DMZ: WAF and DDoS<br/>now bank-owned"]
        SHG["Self-hosted gateway<br/>3+ replicas"]
        CORE["Core-banking APIs"]
    end
    P -->|"today: 70 ms hairpin"| AG
    AG -->|"ExpressRoute"| CORE
    P -->|"proposed"| DMZ
    DMZ --> SHG
    SHG --> CORE
    SHG -.->|"outbound 443: config, heartbeat"| CFG
```

**2. Production architectural fix**

My answer is **yes, when partners can reach the data centre directly** (an extranet, private circuits or the bank's DMZ) **and the 70 ms breaks a partner SLO**. One argument settles most of the risk debate: the backends already live in that data centre. A gateway there shares their failure domain and adds little new availability risk.

1. **Run it as a production platform.**
   - Learn's minimum for production is **three replicas**, with zone- or rack-spread scheduling and pod disruption budgets.
   - Start at **2 cores and 2 GiB** per replica, then load-test.
   - Turn on configuration backup.
   - Use Entra authentication, not 30-day tokens (see [Q191](#sa-m04/h-q191-expired-gateway-token-stalls-400-store-gateways)).
   - Give it outbound 443 to the configuration endpoint over ExpressRoute, with private DNS for that endpoint.
2. **Own patching.** Pin a `{major}.{minor}.{patch}` tag. Learn says the `latest` and `v2` tags are unsupported in production, and support covers only the **latest major and its last three minor releases**. Run a monthly canary through test and then one site, following safe deployment practices.
3. **Rebuild observability.** Learn says the self-hosted gateway doesn't send resource logs to Azure Monitor. Application Insights uses an in-memory buffer with no delivery guarantee, and telemetry is lost while Azure is unreachable. Configure local metrics and logs, or the OpenTelemetry Collector, and ship them to the bank's SIEM. Send metrics to Azure Monitor only as a secondary view.
4. **Own the security edge.**
   - Partner traffic now lands on your WAF, DDoS protection and certificates.
   - CA certificates are managed per gateway.
   - Learn lists no TLS session resumption and no client-certificate renegotiation. For partner mTLS, enable *Negotiate client certificate* on the custom hostname.
   - Defender for APIs and credential manager aren't available on the self-hosted gateway.
5. **Re-check the features you lose.**
   - There's no built-in cache, so use an external Redis near the gateway.
   - Rate-limit counters sync only within the cluster, never with the cloud gateway, so partner limits differ by path.

**3. Key trade-offs**

| Area | Managed gateway over ExpressRoute | Self-hosted in the data centre |
|---|---|---|
| Latency | +70 ms hairpin | Local hop only |
| SLA | Microsoft's, per tier | Yours: capacity, uptime and on-call |
| Patching | Automatic | You roll images and stay in the support window |
| Observability | Resource logs in Log Analytics | Local stack; Azure telemetry best-effort |
| Security | Azure edge, Defender for APIs | Your DMZ, certificates and host hardening |

Choose differently when partners only reach you through Azure. In that case, first try a region or ExpressRoute peering location closer to the data centre.

#### Follow-up question and quick answer

> **Follow-up:** The regulator asks whether partner payloads ever leave the data centre once the self-hosted gateway is live. What do you say?
>
> **Quick answer:** Requests and responses stay on-premises. Only the configuration download, heartbeats and any telemetry you opt into go to Azure. Turn off payload logging to Application Insights, keep request logs local, and show the egress allowlist (the configuration endpoint on port 443) as evidence.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Azure API Management](#azs-integration/h-azure-api-management) · [Q184. Premium classic or Premium v2 at 6,000 RPS](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps)

## API Management policies: caching, rate limiting and token buckets (Q193–Q200)

### Q193. Cached quotes leak between brokers

> **Scenario.** An insurer turns on API Management response caching for a quote-lookup API, and a broker sees another broker's quotes for an hour. What did the cache policy vary by, and how do you design cache keys and cacheability rules for authorised, per-caller responses?

#### Architectural answer

**1. Root cause / core challenge**

`cache-lookup` builds its key from the operation plus whatever you tell it to vary by. Learn's defaults are **`vary-by-developer="false"`** and **`vary-by-developer-groups="false"`**. Unless you add `vary-by-header` or `vary-by-query-parameter` elements, two brokers asking for the same quote URL share one entry. The hour is simply `cache-store duration="3600"`.

There's one more default to check. **`allow-private-response-caching`** defaults to `false`, so requests that carry an `Authorization` header aren't cached at all. The leak therefore needed one of two things:

- Brokers authenticate with a subscription key only, so there's no `Authorization` header. Caching applies, and nothing in the key is per caller.
- Someone set `allow-private-response-caching="true"` to "make caching work", without adding the `<vary-by-header>Authorization</vary-by-header>` that Learn's sample marks as required in that case.

A third, quieter leak is `downstream-caching-type="public"`, which invites shared proxies and CDNs to cache the response too.

How to prove it:

- Use **Calculate effective policy** on the operation, because a global or product-scope `cache-lookup` is easy to miss.
- Find cache hits served to more than one subscription for the same URL. The result is also your breach scope for the data protection officer:

```kusto
ApiManagementGatewayLogs
| where TimeGenerated > ago(2d) and OperationId == "get-quote" and Cache == "hit"
| summarize callers = dcount(ApimSubscriptionId), first = min(TimeGenerated) by Url
| where callers > 1
```

**2. Production architectural fix**

1. **Stop the leak now.** Remove `cache-lookup` and `cache-store` from every scope that covers the quote API. Treat it as a personal-data incident, and use the query above to list the affected brokers.
2. **Classify before you cache.** Authorised, per-caller data is **not cacheable at a shared gateway by default**. Learn's caching overview says to avoid caching sensitive or personal information. Caching per broker has to earn its place with a measured repeat-read rate. Quote lookups often have a low one.
3. **If it earns its place, key on verified identity, not on credentials.**
   - Run `validate-jwt` **before** any cache lookup.
   - Take the broker ID from a validated claim.
   - Use `cache-lookup-value` and `cache-store-value` with an explicit key. Skip caching when the claim is missing.

```xml
<!-- Shape only — check the current docs -->
<validate-jwt header-name="Authorization" output-token-variable-name="jwt">
  <!-- issuer, audience, signing keys -->
</validate-jwt>
<set-variable name="broker" value="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("broker_id", ""))" />
<set-variable name="qkey" value="@("quote:" + (string)context.Variables["broker"] + ":" + context.Request.MatchedParameters["quoteRef"])" />
<choose>
  <when condition="@((string)context.Variables["broker"] != "")">
    <cache-lookup-value key="@((string)context.Variables["qkey"])" variable-name="cachedQuote" caching-type="external" />
  </when>
</choose>
<!-- outbound: cache-store-value with the same key, duration="60" -->
```

4. **Use the built-in vary-by options only where they fit.**
   - `vary-by-developer` works only if each broker has its own subscription. An aggregator platform that shares one subscription across brokers defeats it.
   - `vary-by-developer-groups` suits data that is genuinely identical within a group, such as a rate table per broker tier.
   - Keep `vary-by-query-parameter` for the quote reference.
   - Add `vary-by-header` only for headers that really change the representation, such as `Accept`.
5. **Close the downstream path.** Set `downstream-caching-type="none"`, or `private` at most, and have the backend send `Cache-Control: private, no-store`. Never let Front Door cache authorised routes; see [Q152](#sa-m04/h-q152-stale-european-prices-after-a-successful-purge) for edge cache-key discipline.
6. **Shorten the TTL and invalidate.** Use a short TTL (60 seconds, illustrative), and call `cache-remove-value` when a quote is re-rated.
7. **Add guardrails in APIOps.**
   - A policy linter fails any pull request that adds `cache-lookup` to an API tagged *per-caller* without an identity-derived key.
   - A contract test calls the API as two brokers and asserts different bodies.
   - The KQL above runs as a scheduled alert.

**3. Key trade-offs**

- **No caching.** Zero leak risk, and the backend carries the full load. It's the right default for authorised data.
- **Explicit identity key.** Safe if the claim is trustworthy. The hit ratio is lower, and memory grows with brokers × quotes.
- **`vary-by-header Authorization`.** Every token refresh creates a new key, so the hit ratio drops and duplicates pile up, and the cache is keyed on a credential rather than on who the caller is.
- **Per-group caching.** Efficient, but only correct while the data really is identical within the group.

#### Follow-up question and quick answer

> **Follow-up:** A developer suggests trusting an `X-Broker-Id` header from the broker platform as the cache key. Why not?
>
> **Quick answer:** It's caller-controlled, so anyone can set another broker's ID and read their cached quotes. Derive the key only from a validated token claim or the subscription. If you must pass a broker header on to the backend, overwrite it at the gateway with `set-header exists-action="override"`.

> 🔗 **Go deeper:** [API Management response caching](#sd-caching/h-api-management-response-caching) · [APIM: the gateway's share of the work](#sec-owasp-web-api/h-apim-the-gateway-s-share-of-the-work)

### Q194. Cold gateway cache floods a fragile fare engine

> **Scenario.** A travel API's API Management cache hit ratio drops every time the gateway scales out or redeploys, and each cold cache sends a burst of 12,000 RPS to a fragile fare engine. Do you move to an external Azure Managed Redis cache, and what do you gain and risk?

#### Architectural answer

**1. Root cause / core challenge**

The fare engine's survival depends on a cache that the platform treats as **best effort**. Learn says the built-in cache is volatile. In the **classic tiers**, its contents don't persist across service updates, and an update clears it gradually, up to **50% at a time**. Learn also says the built-in cache is shared by all units in a region. So scale-out alone shouldn't empty it, and you need to prove which event does: a platform update, a scale operation or a redeploy that lands on a fresh instance.

Whatever the trigger, the second-order effect is a **stampede**. Every miss is forwarded at once, and Learn documents no request coalescing in `cache-lookup`. Learn's own advice is to put a rate limit straight after any cache lookup, in case the cache is unavailable. Here that guard is missing.

How to prove it: chart the hit ratio per minute against the activity log's scale, update and deployment events.

```kusto
ApiManagementGatewayLogs
| where ApiId == "fares" and TimeGenerated > ago(7d)
| summarize hit = countif(Cache == "hit"), total = count(), p95Backend = percentile(BackendTime, 95)
    by bin(TimeGenerated, 1m)
| extend hitRatio = round(100.0 * hit / total, 1)
```

**2. Production architectural fix**

1. **Guard the engine first, whatever the cache.** Wrap `forward-request` in `limit-concurrency`, sized to what the fare engine tolerates. Add an API-level `rate-limit-by-key` with a constant key. Return `503` with `Retry-After`, or a "prices from" fallback. Learn notes that both limits are per gateway, and that `limit-concurrency` enforces a lower effective maximum with several units, so size them per region.
2. **Move to an external cache.** Use **Azure Managed Redis** in the gateway's region, with high availability on. Learn says nodes spread across zones by default where the region supports it. Reach it through a private endpoint.
   - Register it under **External cache** with *Use from* set to that region.
   - Set `caching-type="external"` on the cache policies.
   - Learn says API Management connects with a connection string, so **access-key authentication must be on**. Entra ID isn't supported for this link today. The key lives in a secret named value, so put its rotation on a schedule.
   - The clustering policy API Management needs isn't stated on the page I checked, so check the current docs before choosing OSS or Enterprise clustering.
3. **Warm and refresh ahead.** Learn lists preloading and purging as external-cache capabilities.
   - A timer-driven Azure Function refreshes the top-N fare keys through a private gateway operation, before they expire, at a rate the engine can carry.
   - Use `cache-lookup-value` and `cache-store-value` with explicit keys, so the warmer and the live path share them.
   - Pre-warm before every planned cut-over.
4. **Jitter the TTLs** so keys don't expire together (shape only): `duration="@(300 + new Random().Next(0, 60))"`.
5. **Add guardrails.**
   - Alert when the hit ratio falls below an agreed floor.
   - Alert on Redis server load and errors.
   - Run a quarterly game day: flush Redis in staging and confirm that the engine sees at most the guard's limit, not 12,000 RPS.

```mermaid
flowchart LR
    C["Travel clients"] --> G["API Management gateway"]
    G -->|"lookup by fare key"| R["Azure Managed Redis"]
    R -->|"hit"| G
    G -->|"miss"| L{"Under concurrency<br/>and rate guard?"}
    L -->|"yes"| F["Fare engine"]
    L -->|"no"| S["503 with Retry-After<br/>or fallback price"]
    W["Refresh-ahead Function"] -->|"private refresh op"| G
```

**3. Key trade-offs**

| Gain | Risk or cost |
|---|---|
| Survives service updates, scale-out and redeploys | A network round trip per lookup; measure p99 before go-live |
| No per-tier cache size ceiling, and preloading and purging | Redis outage means misses, not errors: Learn says requests flow on to the backend, so the guard is mandatory |
| One cache can serve several instances (*Use from* Default) | A shared cache across regions adds cross-region latency |
| You control eviction, persistence and scale | A new paid resource, access-key rotation and one more on-call component |

If you were moving to a v2 tier anyway, note that Learn describes the v2 built-in cache as **persistent**. That may be enough without Redis, but keep the guard either way.

#### Follow-up question and quick answer

> **Follow-up:** Azure Managed Redis fails over during a sale. What does the fare engine see?
>
> **Quick answer:** A short burst of misses, because API Management doesn't raise an error when the cache is unreachable. Traffic falls through to the backend, which is exactly why the concurrency and rate guard sits after the lookup, sized to the engine. Customers above that line get a `Retry-After` or a cached "from" price instead of a fare-engine outage.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Azure Managed Redis](#sd-caching/h-azure-managed-redis) · [Q185. Standard v2 at its scale ceiling on Black Friday](#sa-m04/h-q185-standard-v2-at-its-scale-ceiling-on-black-friday)

### Q195. Top-of-minute bursts under a per-minute limit

> **Scenario.** A weather-data API sells 100 calls per minute per key, yet customers fire all 100 in the first second and the backend falls over at the top of every minute. How do you redesign throttling with token-bucket-style smoothing, and how do you explain the change to paying customers?

#### Architectural answer

**1. Root cause / core challenge**

A per-minute limit is a **volume** limit, not a **shape** limit. Learn documents the two implementations:

- **Classic tiers** use a **sliding window** of `renewal-period` seconds. Nothing in it stops 100 calls arriving in one second.
- **v2 tiers** use a **token bucket**. The initial bucket size equals `calls`, and it refills at `calls` per `renewal-period`. With `calls="100" renewal-period="60"`, the bucket is 100 deep and refills at about 1.67 calls per second, so a full 100-call burst is allowed by design.

The second-order effect is **synchronisation**. Customers' schedulers fire at second :00. Illustratively, 400 keys × 100 calls means 40,000 requests in the first second, against a backend sized for the average of about 667 RPS (40,000 ÷ 60).

Quotas don't help here. Learn describes them as long-period controls, such as calls per month, with a single instance-wide counter. Rate limits are also counted per gateway, so a multi-region deployment enforces them per region.

How to prove the shape, not just the volume:

```kusto
ApiManagementGatewayLogs
| where ApiId == "weather" and TimeGenerated > ago(1d)
| summarize calls = count() by sec = datetime_part("second", TimeGenerated)
| order by sec asc
```

**2. Production architectural fix**

1. **Protect the backend from the aggregate.** Wrap `forward-request` in `limit-concurrency`, plus an API-wide `rate-limit-by-key` on a constant key, both sized to the backend. That holds no matter how many customers align.
2. **Keep the contract limit and add a short-window limit.** Keep 100 per 60 seconds. Add 5 per 3 seconds: the same average of 100 a minute, with a burst of 5.
   - On v2, that second limit is a 5-deep bucket refilling at about 1.67 per second. That's real token-bucket smoothing.
   - On classic, it caps any 3-second sliding window.
   - Use **different counter keys** for the two limits. Learn warns that on v2, every policy instance sharing a counter key must use the same values.
   - Learn sets a 300-second **maximum** for `renewal-period` and documents no minimum, so load-test very short windows before relying on them.
3. **Tell clients where they stand.** Use `remaining-calls-header-name`, `total-calls-header-name` and the default `Retry-After` on 429s.
4. **Cut demand at the source.** Weather for a grid cell and time slot is the same for every customer, so it's safe to cache by query parameters. That's unlike Q193's per-broker quotes. Also offer a batch endpoint, so 100 locations cost one call.

```xml
<!-- Shape only — check the current docs -->
<inbound>
  <base />
  <rate-limit-by-key calls="100" renewal-period="60"
      counter-key="@(context.Subscription.Id + ":minute")"
      remaining-calls-header-name="X-RateLimit-Remaining"
      total-calls-header-name="X-RateLimit-Limit" />
  <rate-limit-by-key calls="5" renewal-period="3"
      counter-key="@(context.Subscription.Id + ":burst")" />
</inbound>
<backend>
  <limit-concurrency key="weather-backend" max-count="200">
    <forward-request timeout="10" />
  </limit-concurrency>
</backend>
```

**Explaining it to paying customers:**

1. **Size the impact first.** Compute each key's peak calls in any 3-second window from the logs, and find who would be throttled.
2. **Frame it as protection of what they buy.** The 100 calls a minute are unchanged. A burst ceiling keeps the service up at :00 for everyone.
3. **Give notice.** Announce with a notice period that fits the contract (for example 60 days). Publish the headers and SDK changes, with jittered scheduling and `Retry-After` handling, and contact the most affected keys directly.
4. **Phase it in.** Start with a generous burst, such as 20 per 12 seconds, then tighten. Offer a higher burst allowance as a paid product tier.

**3. Key trade-offs**

- **Short-window limit.** Smooths load cheaply, but bursty clients see 429s they never saw before. Counts are approximate; Learn says throttling is never completely accurate.
- **Backend concurrency guard.** Protects against aggregate alignment, but rejects fairly paying customers at random. Keep it as the last line, not the product limit.
- **Shared caching and batch endpoints.** Cut load the most, but need client changes.
- **Per-region counters.** A customer spread across regions gets more burst headroom. Accept this, or route each key to one region.

#### Follow-up question and quick answer

> **Follow-up:** A large customer says the contract says "100 per minute" and your burst limit breaches it. Who is right?
>
> **Quick answer:** Read the wording. If it promises 100 calls in any minute, a 5-per-3-seconds limit still delivers 100 a minute on average, but not 100 in one second. Fix the ambiguity in the next contract version ("up to 100 per minute, at most 5 in any 3 seconds"). Meanwhile, give that customer a dedicated product with a bigger bucket, priced for the backend headroom it consumes.

> 🔗 **Go deeper:** [Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket) · [Q29. Compare token bucket, leaky bucket, fixed window and sliding window rate limiting.](#sd-interview-tier2/h-q29-compare-token-bucket-leaky-bucket-fixed-window-and-sliding-window-rate-limiting) · [Gateway: API Management policies](#sd-resilience/h-gateway-api-management-policies)

### Q196. Three regional gateways triple a partner's limit

> **Scenario.** A logistics partner is contracted for 1,000 requests per minute, but after API Management expands to three regions they can send nearly 3,000 before seeing a 429. Why, and how do you enforce a contract-accurate limit without adding a cross-region hop to every call?

#### Architectural answer

**1. Root cause / core challenge**

Only Premium (classic) supports multi-region, and in it the **rate-limit counters live in each regional gateway**. Learn is explicit: `rate-limit` and `rate-limit-by-key` count calls separately at each regional gateway and don't aggregate across the instance. Each region gets its own 1,000. The default routing sends each caller to the lowest-latency gateway. A partner whose workers run on three continents, or who spreads load on purpose, sees 3 × 1,000 ≈ 3,000 before any gateway says 429.

Two more facts shape the fix:

- **Quotas are global.** Learn says `quota` and `quota-by-key` use a single counter at the instance level. But `quota-by-key` has a **minimum renewal period of 300 seconds**, uses a fixed window and returns **403**, not 429. Its applies-to list is the classic tiers only.
- **Rate limits are approximate.** Learn warns that rate limiting is "never completely accurate" because the throttling is distributed. A contract should state a tolerance.

How to prove it: sum the partner's calls per minute by region.

```kusto
ApiManagementGatewayLogs
| where ApimSubscriptionId == "partner-logistics"
| summarize calls = count() by bin(TimeGenerated, 1m), Region
| summarize total = sum(calls), regions = make_bag(pack(Region, calls)) by TimeGenerated
| where total > 1000
```

Each region tops out near 1,000; the total lands near 3,000.

**2. Production architectural fix**

1. **Give the partner a home region.** Grant the full allowance in one region and a small spill-over allowance elsewhere. `calls` accepts a policy expression, and `context.Deployment.Region` tells the policy where it runs. Ask the partner to call that region's gateway hostname (`<service>-<region>-01.regional.azure-api.net`) or route them there yourself. Learn's multi-region page documents both regional hostnames and custom routing.
2. **Add a global backstop for the contract volume.** `quota-by-key` at 5,000 calls per 300 seconds (1,000 × 5) caps the five-minute total across all regions with one counter. The per-region rate limit then shapes bursts, and the quota enforces the contract.

```xml
<!-- Shape only — check the current docs -->
<inbound>
  <base />
  <rate-limit-by-key counter-key="@("rl-" + context.Subscription.Id)"
      calls="@(context.Deployment.Region == "{{partner-home-region}}" ? 1000 : 100)"
      renewal-period="60"
      remaining-calls-header-name="X-RateLimit-Remaining"
      total-calls-header-name="X-RateLimit-Limit" />
  <quota-by-key counter-key="@("q-" + context.Subscription.Id)"
      calls="5000" renewal-period="300" />
</inbound>
```

3. **Plan the failover case.** If the home region fails, Learn says requests route to the next closest gateway, where the partner only has the spill-over allowance. Keep the home region in a named value and change it as part of the regional runbook. The quota keeps the total honest while you do. The spill-over value of 100 is illustrative: size it from the partner's real regional mix.
4. **Enforce a per-minute ceiling at the backend if the contract needs it.** If "1,000 per minute" must be exact, the system of record enforces it. Use local token buckets per region that reconcile with a shared store every few seconds, not on every call. That gives you an approximate global limit without a per-request cross-region hop. See [Q184](#sa-m04/h-q184-premium-classic-or-premium-v2-at-6-000-rps) for why the counters are per gateway in Premium v2 designs too.
5. **Fix the contract and add a guardrail.** Write "1,000 per minute, enforced per region within a stated tolerance, with a 5,000 per five-minute global cap". Alert when the cross-region total from the query above exceeds the contract for three minutes in a row.

**3. Key trade-offs**

- **Home-region pinning.** Exact and cheap, but it couples the partner to one region and needs a runbook step on failover.
- **Even split (334 per region).** Simple, but it short-changes a partner whose traffic is mostly in one region, which breaks the contract the other way.
- **Global quota.** Accurate over five minutes, but it allows a front-loaded minute, answers 403 rather than 429, and Learn notes it can overshoot briefly when compute restarts.
- **Shared counter store.** Closest to exact, but it's state you build, run and pay for.

#### Follow-up question and quick answer

> **Follow-up:** The partner runs active-active in two regions for their own resilience and insists on the full 1,000 from either one.
>
> **Quick answer:** Give both regions 1,000 per minute and let the global quota hold the five-minute total at 5,000. Then their worst-case minute is about 2,000, which you disclose in the contract, and the backend still sees at most the volume it was sized for.

> 🔗 **Go deeper:** [Distributed rate limiting with Redis](#sd-resilience/h-distributed-rate-limiting-with-redis) · [Azure API Management](#azs-integration/h-azure-api-management)

### Q197. Rate-limit keys behind CGNAT and rotating proxies

> **Scenario.** A ticketing marketplace rate-limits by client IP in API Management. On sale day a mobile carrier's CGNAT puts 50,000 fans behind a handful of IPs, while scalper bots rotating residential proxies go untouched. What should the counter key be, and how do you layer limits across edge and gateway?

#### Architectural answer

**1. Root cause / core challenge**

An IP address describes a network path, not a person. The same key fails in both directions:

- **False positives.** Carrier-grade NAT shares one public IPv4 address across thousands of subscribers. Fifty thousand fans behind a handful of IPs blow through any per-IP limit sized for one human.
- **False negatives.** Residential proxy networks rotate each request through a different household IP, so every IP stays under the threshold.

Learn's throttling guide makes the same point: per-IP keys assume unique addresses, which NAT breaks. There's also a subtle trap. `context.Request.IpAddress` is the TCP peer. If API Management sits behind Front Door, that peer is the edge, not the fan, unless you read the client IP header. That header is only trustworthy if the origin is locked to your profile ([Q155](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)).

How to prove it: in `ApiManagementGatewayLogs`, count distinct `UserId` or token subjects per `CallerIpAddress` among the 429s. Hundreds of signed-in accounts behind one IP is CGNAT. In the Front Door access log, group the purchase routes by `clientJA4FingerPrint_s`: a few fingerprints spread over thousands of IPs is a proxy farm.

**2. Production architectural fix**

Key each layer on what that layer can actually see.

```mermaid
flowchart LR
    F["Fans and bots"] --> AFD["Azure Front Door<br/>WAF Premium"]
    AFD -->|"bot rules, per-IP flood cap,<br/>JA4 and ASN caps"| WR["Waiting room<br/>admission tokens"]
    WR --> APIM["API Management"]
    APIM -->|"limit per fan, per app,<br/>per device"| BE["Ticketing backend"]
    BE -->|"caps per verified buyer<br/>and payment instrument"| DB["Azure SQL Database"]
```

1. **Edge: stop volume, not people.**
   - Keep a per-socket-IP rate limit, but set its threshold for a busy CGNAT address, so it only catches floods.
   - Enable the Bot Manager rule set on Front Door Premium: block Bad, log Unknown and review it.
   - On Premium, group extra rules by **JA4 fingerprint** or **ASN** to cap proxy farms and hosting networks. Both groupings are **preview**.
   - Learn notes counts are kept **per edge location**, so a group's total can be several times the threshold.
   - The JavaScript challenge protects the web pages, but Learn says it doesn't apply to AJAX or API calls, so it can't protect the mobile app's API.
   - [Q161](#sa-m04/h-q161-waf-geo-filter-and-rate-limit-block-monitors-and-partner) covers scoping these rules so they don't block your own monitors.
2. **Gateway: key on identity.** Validate the token first, then limit per fan (`sub`), per client app (subscription) and, for the native app, per attested device ID claim.

```xml
<!-- Shape only — check the current docs -->
<validate-jwt header-name="Authorization" require-scheme="Bearer"
    output-token-variable-name="jwt">
  <openid-config url="{{idp-openid-config}}" />
  <audiences><audience>api://tickets</audience></audiences>
</validate-jwt>
<rate-limit-by-key calls="20" renewal-period="60"
    counter-key="@("fan-" + ((Jwt)context.Variables["jwt"]).Subject)" />
<rate-limit-by-key calls="50000" renewal-period="60"
    counter-key="@("app-" + context.Subscription.Id)" />
```

   The numbers are illustrative. Anonymous browsing stays cacheable, with a generous IP key.

3. **On-sale: shape, don't just shed.** Put purchase routes behind a queue-based waiting room. It issues signed admission tokens at the rate the inventory service can absorb. API Management requires that claim on hold and checkout routes, so a bot without an admission token never reaches inventory. The [Q151](#sa-m04/h-q151-probe-path-hides-a-failing-region-during-an-on-sale) on-sale shows what an unshaped peak does to a region.
4. **Backend: enforce business limits.** Cap tickets per event per verified buyer and per payment instrument. Scalpers can farm IPs and accounts much more cheaply than cards.
5. **Add a guardrail.** Alert on 429s for accounts in good standing. A rising count means a limit is hitting fans, not bots.

**3. Key trade-offs**

- **Identity keys** need authentication before the limit. Local `validate-jwt` is cheap, but bots can still farm accounts, which is why step 4 exists.
- **JA4 and ASN grouping** are preview and hit legitimate users who share a browser build or carrier. Deploy them with Log first.
- **A waiting room** adds a component and some user friction, but it turns an uncontrolled spike into a steady stream.
- **Device attestation** is strong on native apps but costs client work and doesn't cover the web.

#### Follow-up question and quick answer

> **Follow-up:** Scalpers buy aged accounts with verified phone numbers. What now?
>
> **Quick answer:** Make the scarce thing expensive to fake. Cap per payment instrument and billing identity, run a pre-registration lottery instead of first-come-first-served, and score purchases for anomalies such as many accounts sharing a device or card. Rate limits buy you time; business invariants decide fairness.

> 🔗 **Go deeper:** [Deep dive 2: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer)

### Q198. Token introspection on every call inflates p99

> **Scenario.** A shipping API's p99 rises from 80 ms to 1.4 s after a team adds a send-request policy that calls a token-introspection endpoint on every request. The endpoint itself reports 40 ms. What is really happening, and how do you redesign the policy?

#### Architectural answer

**1. Root cause / core challenge**

The 40 ms is the endpoint's own **server time**. The gateway pays everything around it, on the critical path, for every request:

- `send-request` runs inside the inbound pipeline and blocks the request until it returns.
- Every API call is now an introspection call. The authorisation server suddenly sees the API's full request rate, so it queues, throttles or scales.
- Each call pays the network path: DNS, possibly new TCP and TLS handshakes, and possibly egress through a hub firewall or NAT. Whether `send-request` reuses connections isn't documented, so measure it rather than assume it.
- The `timeout` default is **60 seconds**, so the slow tail is waited out in full. Learn's sample also sets `ignore-error="true"` and then reads the response body. A failed call leaves the variable null, and that expression throws.

```mermaid
sequenceDiagram
    participant C as Mobile client
    participant G as API Management
    participant I as Introspection endpoint
    participant B as Shipping backend
    C->>G: request with bearer token
    G->>I: POST token, DNS plus TLS plus queue
    Note over I: server time 40 ms
    I-->>G: active true, seen at gateway after up to 1.3 s
    G->>B: forward request
    B-->>G: 200
    G-->>C: response, p99 1.4 s
```

How to prove it: the time spent in policies is `TotalTime − BackendTime − ClientTime` in `ApiManagementGatewayLogs`. Chart its p50 and p99 per minute. If it tracks the p99 jump while `BackendTime` stays flat, the policy is the cause. A `trace` of `context.Elapsed` before and after `send-request` pins it down.

**2. Production architectural fix**

1. **Stop the bleeding.**
   - Set `timeout` to a small value, such as 2 seconds (illustrative).
   - Set `ignore-error="false"` and fail closed with a clear 503 from `on-error`. Never fail open on authorisation.
   - Cache introspection results by a hash of the token, never the raw token. Use a TTL no longer than the token's remaining life, such as 60 seconds (illustrative).
   - Cache "inactive" answers briefly too, so a flood of bad tokens can't hammer the server.

```xml
<!-- Shape only — check the current docs -->
<set-variable name="th" value="@{
  var t = context.Request.Headers.GetValueOrDefault("Authorization","").Split(' ').Last();
  using (var sha = System.Security.Cryptography.SHA256.Create())
    { return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(t))); } }" />
<cache-lookup-value key="@("ti-" + (string)context.Variables["th"])" variable-name="active" />
<choose>
  <when condition="@(!context.Variables.ContainsKey("active"))">
    <send-request mode="new" response-variable-name="ir" timeout="2" ignore-error="false">
      <!-- set-url, POST, auth header, token form body as before -->
    </send-request>
    <set-variable name="active" value="@(((IResponse)context.Variables["ir"]).Body.As<JObject>()["active"].ToString())" />
    <cache-store-value key="@("ti-" + (string)context.Variables["th"])"
        value="@((string)context.Variables["active"])" duration="60" />
  </when>
</choose>
```

2. **Validate locally where you can (the durable fix).** If the authorisation server can issue JWT access tokens, switch to `validate-jwt`, or to `validate-azure-ad-token` for Microsoft Entra. The signature check is local. Learn says signing keys are fetched from the OpenID configuration and cached, refreshed hourly. Keep introspection only for high-risk operations, such as refunds or address changes, where near-instant revocation matters.
3. **Choose the cache deliberately.** The built-in cache is volatile and shared by all units in a region. An external Redis-compatible cache survives redeploys but adds an in-region hop, still far cheaper than introspection.
4. **Shorten the path.** Keep the introspection endpoint in the gateway's region behind a private endpoint, and don't hairpin it through the hub firewall. If egress is shared, check SNAT ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)).
5. **Add a guardrail.** Set an SLO on policy time (`TotalTime − BackendTime − ClientTime`) at p99, and load-test any policy that calls out before it ships.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cache results | Removes most calls | Revocation waits up to the TTL |
| Local JWT validation | No per-call hop | Revocation only at expiry, so keep token lifetimes short |
| Short timeout, fail closed | Bounded tail | An authorisation-server outage becomes an API outage |
| External cache | Survives scale-out | Another service to run and secure |

#### Follow-up question and quick answer

> **Follow-up:** Security insists a revoked token must stop working within 5 seconds.
>
> **Quick answer:** Use short-lived JWTs validated locally, plus a pushed denylist. The authorisation server publishes revocations, and the gateway checks the token's `jti` against a cached denylist entry, which is a cache read rather than a network call. If you must keep introspection, a 5-second cache TTL still removes most calls for busy tokens.

> 🔗 **Go deeper:** [Opaque tokens and introspection](#sec-tokens/h-opaque-tokens-and-introspection) · [The JWT problem, fixed at the root](#dp-gateway-bff/h-the-jwt-problem-fixed-at-the-root) · [Q39. How should JWT validation work across many services?](#services-interview-senior/h-q39-how-should-jwt-validation-work-across-many-services)

### Q199. Oversized nested JSON bodies under the rate limit

> **Scenario.** A public open-data API behind API Management is hit by 50 MB, deeply nested JSON bodies that pin backend CPU at 100% while staying under the request rate limit. Which gateway policies and limits stop this unrestricted resource consumption, and what do they cost in latency?

#### Architectural answer

**1. Root cause / core challenge**

A rate limit counts **requests, not cost**. Ten 50 MB requests cost the backend more than ten thousand small ones. Parsing a deeply nested document burns CPU and memory, and large buffers put pressure on the garbage collector. This is OWASP **API4:2023 Unrestricted Resource Consumption**.

Nothing in the path caps the body:

- Learn's gateway runtime limits list request payload size as **unlimited on the classic tiers** and **1 GiB on v2**. Without a validation policy, 50 MB walks straight through.
- API Management has **no JSON depth setting for REST APIs**. `max-depth` exists only on `validate-graphql-request`.
- If the backend is ASP.NET Core, Kestrel's default `MaxRequestBodySize` is 30,000,000 bytes (about 28.6 MB), which would refuse 50 MB. So someone raised it, or the backend runs something else. Check.
- System.Text.Json defaults to a maximum depth of 64. A parser with a higher or no limit makes deep nesting worse.

How to prove it: chart `RequestSize` percentiles by caller and operation from `ApiManagementGatewayLogs` next to backend CPU. Then check whether `BackendTime` rises with `RequestSize`.

**2. Production architectural fix**

1. **Reject by size before anything parses the body.** `validate-content` has `max-size`, checked against `Content-Length`. For compressed bodies it uses the decompressed length, which defeats compression bombs. The policy reference allows up to 4 MB. Learn's runtime-limits table lists 100 KiB as the body size for this policy, so test which applies to your tier. Chunked uploads carry no `Content-Length`, so for this API require one and answer 411 when it's missing.

```xml
<!-- Shape only — check the current docs -->
<choose>
  <when condition="@(context.Request.Method != "GET" && context.Request.Headers.GetValueOrDefault("Content-Length","") == "")">
    <return-response><set-status code="411" reason="Length Required" /></return-response>
  </when>
</choose>
<validate-content unspecified-content-type-action="prevent" max-size="262144"
    size-exceeded-action="prevent" errors-variable-name="bodyErrors">
  <content type="application/json" validate-as="json" action="prevent"
      allow-additional-properties="false" />
</validate-content>
<rate-limit-by-key calls="2000" renewal-period="60" counter-key="@(context.Subscription.Id)"
    increment-count="@(1 + int.Parse(context.Request.Headers.GetValueOrDefault("Content-Length","0")) / 102400)" />
```

2. **Bound the shape with the schema.**
   - Give the OpenAPI schema `maxItems`, `maxLength` and `additionalProperties: false`, and no recursive `$ref`. A document nested deeper than the schema allows then fails validation.
   - Validate in the gateway with `action="prevent"`.
   - Set the backend parser's depth explicitly, for example `MaxDepth = 16` (illustrative), as defence in depth.
3. **Charge by cost, not count.** The `increment-count` above charges one unit per 100 KB. Learn notes that an expression-based increment is evaluated at the end of the outbound pipeline, so the limit trips from the *next* call. On classic tiers, `quota-by-key` can also cap bandwidth in kilobytes per period.
4. **Protect the backend's capacity.** Add `limit-concurrency` on the expensive operations and a short `timeout` on `forward-request`. Both are Learn's API4 recommendations.
5. **Edge and guardrail.**
   - A Front Door WAF size-constraint custom rule can drop oversized requests early.
   - Learn's FAQ says Front Door WAF doesn't decompress content-encoded bodies, so keep the gateway's decompressed check as the authority.
   - Add contract tests that send oversized and over-deep bodies, and alert on `RequestSize` p99.

**Latency cost.** The `Content-Length` check is close to free. Schema validation has to read and parse the body. Learn says throughput falls as schema and payload grow, with schema size mattering more, and multi-megabyte schemas can cause timeouts. Putting the size cap first keeps that parse bounded. Load-test with production-shaped payloads before switching to prevent.

**3. Key trade-offs**

- **A tight `max-size`** breaks legitimate bulk submitters. Give them a separate bulk route that uploads to storage and processes asynchronously.
- **`prevent` on schema validation** turns schema drift into 400s. Run `detect` first and watch the logged errors.
- **Size-weighted limits** are fairer but harder to explain to consumers. Publish the cost model.
- **Requiring `Content-Length`** rejects chunked clients. Scope it to this API only.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just let the WAF handle it?
>
> **Quick answer:** Only partly. On Application Gateway WAF (CRS 3.2 or later, and DRS) you can set a maximum request body size and an inspection limit independently, so it can reject large bodies. But it doesn't know your schema, your nesting rules or the per-caller cost. Use the WAF as a coarse outer gate and API Management as the contract-aware one.

> 🔗 **Go deeper:** [OWASP API Security Top 10 2023](#sec-cheatsheet/h-owasp-api-security-top-10-2023) · [What to offload, and what never to offload](#dp-gateway-bff/h-what-to-offload-and-what-never-to-offload)

### Q200. Revision made current breaks older mobile clients

> **Scenario.** A telecom team makes a new API Management revision current to ship a bug fix, and 200,000 mobile clients on an older app version start failing with schema errors. What is the difference between revisions and versions that bit them, and what release process do you enforce?

#### Architectural answer

**1. Root cause / core challenge**

The two features have different jobs:

- **A revision** is a change to the *same* API on the *same* URL. Learn says the current revision serves every request that doesn't name a revision explicitly with `;rev=n`. Making a revision current is therefore a big-bang switch for every caller, with no opt-in and no gradual rollout.
- **A version** is a separate API resource in a **version set**, selected by path, header or query string. An old app keeps calling v1 while new apps call v2.

Learn's guidance is direct: versions for breaking changes, revisions for minor, non-breaking ones. The "bug fix" changed the contract: a renamed field, a type change, a new enum value or a field becoming nullable. The older app's strict deserialiser rejected it. The newer app had shipped with the new model, so it passed testing.

How to prove it:

- `ApiManagementGatewayLogs` has an `ApiRevision` column. Errors should start the minute the new revision became current.
- Split failures by the app-version header in `RequestHeaders`.
- Diff the OpenAPI definitions of the two revisions with a breaking-change detector.

**2. Production architectural fix**

1. **Roll back now.** Set the previous revision as current. Learn documents this as the rollback path, through the portal or `New-AzApiManagementApiRelease`, and it takes minutes. Confirm that errors fall by `ApiRevision`.
2. **Re-ship the fix without breaking anyone.**
   - Make the change additive: a new field beside the old one, old enum values preserved, tolerant defaults.
   - If it must break, create **v2** in a version set with path versioning (`/v2/`), which is the easiest for mobile clients and caches. Learn supports "Create Version from Revision".
   - Older apps stay on v1. An API Management `set-body` transform or a backend adapter keeps v1's shape while one backend serves both.
3. **Test revisions before they become current.** Call the candidate with `;rev=n` from CI. Learn notes a non-current revision has the same security settings by default, so add an `ip-filter` to keep it internal. Replay recorded payloads from every supported app version against it as consumer contract tests.
4. **Enforce the process in the pipeline (APIOps).**

```yaml
# Shape only — check the current docs
- name: Classify API change
  run: openapi-diff specs/live.yaml specs/candidate.yaml --fail-on-breaking
- name: Contract tests per supported app version
  run: dotnet test tests/Contract --filter "AppVersion=5.2|5.3|6.0" -- Target=";rev=${REV}"
- name: Make revision current with release note
  if: success()
  run: ./scripts/release-revision.sh --rev $REV --notes "$CHANGELOG"
```

   - A breaking diff fails the revision path and forces a new version.
   - The release note becomes the change log, which Learn says is published to the developer portal.
5. **Run the version lifecycle.**
   - Publish a support window, such as the current version and two before it. Learn's OWASP guidance suggests committing to a maximum of two or three prior versions.
   - Announce retirement with a `Sunset` header (RFC 8594).
   - Have the app check a minimum-supported-version endpoint, so you can prompt upgrades before you retire anything.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Revisions only | One URL, instant rollback | Every change hits every client at once |
| New version per breaking change | Old apps untouched | Two contracts to secure, monitor and retire |
| Gateway transforms for old shapes | Backend moves on | Policy logic that must be tested and deleted later |
| Contract tests per app version | Catches this before release | Fixture upkeep for each supported version |

#### Follow-up question and quick answer

> **Follow-up:** Why not ship every change as a new version and never use revisions?
>
> **Quick answer:** Version sprawl is its own risk. Each live version needs patches, security controls and monitoring, and OWASP API9 (improper inventory management) is about exactly those forgotten old versions. Keep versions for contract changes and revisions for implementation fixes and policy tweaks.

> 🔗 **Go deeper:** [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones) · [Versioning: web and mobile are not the same problem](#dp-gateway-bff/h-versioning-web-and-mobile-are-not-the-same-problem) · [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core)

> **Module 4 is complete.** The answers continue in [Module 5 answers · Microservices & Distributed System Patterns](#sa-m05).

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
- [Application Gateway mutual authentication overview](https://learn.microsoft.com/en-us/azure/application-gateway/mutual-authentication-overview)
- [API Management client certificate authentication](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-mutual-certificates-for-clients)
- [Application Gateway TLS termination with Key Vault certificates](https://learn.microsoft.com/en-us/azure/application-gateway/key-vault-certs)
- [Troubleshoot Application Gateway disabled listeners](https://learn.microsoft.com/en-us/troubleshoot/azure/application-gateway/disabled-listeners)
- [Troubleshoot Application Gateway Key Vault errors](https://learn.microsoft.com/en-us/troubleshoot/azure/application-gateway/application-gateway-key-vault-common-errors)
- [Key Vault: Azure RBAC as the default access model](https://learn.microsoft.com/en-us/azure/key-vault/general/access-control-default)
- [Key Vault: migrate to Azure RBAC from access policies](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-migration)
- [Key Vault as an Event Grid source](https://learn.microsoft.com/en-us/azure/event-grid/event-schema-key-vault)
- [WAF request size limits on Application Gateway](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-waf-request-size-limits)
- [ID token claims reference (groups overage)](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)
- [Configure group claims and app roles in tokens](https://learn.microsoft.com/en-us/security/zero-trust/develop/configure-tokens-group-claims-app-roles)
- [KestrelServerLimits.MaxRequestHeadersTotalSize](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.server.kestrel.core.kestrelserverlimits.maxrequestheaderstotalsize)
- [Application Gateway listener configuration (HTTP/2, processing order)](https://learn.microsoft.com/en-us/azure/application-gateway/configuration-listeners)
- [Application Gateway health probe overview](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-probe-overview)
- [Hosting multiple sites on Application Gateway (rule priority, wildcards)](https://learn.microsoft.com/en-us/azure/application-gateway/multiple-site-overview)
- [Application Gateway request routing rules](https://learn.microsoft.com/en-us/azure/application-gateway/configuration-request-routing-rules)
- [Load Balancer health probes](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-custom-probe-overview)
- [Load Balancer components and limitations](https://learn.microsoft.com/en-us/azure/load-balancer/components)
- [Load Balancer FAQ](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-faqs)
- [Troubleshoot VMs not responding to traffic (ILB hairpin)](https://learn.microsoft.com/en-us/troubleshoot/azure/load-balancer/troubleshoot-backend-traffic-responses/vms-no-response-traffic)
- [Load Balancer TCP reset and idle timeout](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-tcp-reset)
- [Public IP addresses: SKU, idle timeout, global tier](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-addresses)
- [Load Balancer standard diagnostics and metrics](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-standard-diagnostics)
- [What is Azure Load Balancer (secure by default, Admin State)](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-overview)
- [Upgrade from Basic Load Balancer: guidance](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-basic-upgrade-guidance)
- [Upgrade Basic to Standard with PowerShell](https://learn.microsoft.com/en-us/azure/load-balancer/upgrade-basic-standard-with-powershell)
- [Upgrade Basic public IP to Standard: guidance](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-basic-upgrade-guidance)
- [Global (cross-region) load balancer](https://learn.microsoft.com/en-us/azure/load-balancer/cross-region-overview)
- [Traffic Manager endpoint monitoring](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring)
- [Load balancing options (Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview)
- [Application Gateway TCP/TLS proxy overview](https://learn.microsoft.com/en-us/azure/application-gateway/tcp-tls-proxy-overview)
- [Azure Front Door overview](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-overview)
- [Reliability in Azure Load Balancer](https://learn.microsoft.com/en-us/azure/reliability/reliability-load-balancer)
- [Load Balancer best practices](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-best-practices)
- [Load Balancer supported metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/supported-metrics/microsoft-network-loadbalancers-metrics)
- [Chaos Studio Workspaces scenarios](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-scenarios)
- [Azure Bastion SKU comparison](https://learn.microsoft.com/en-us/azure/bastion/bastion-sku-comparison)
- [Just-in-time VM access overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/just-in-time-access-overview)
- [AVNM security admin rules](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-security-admins)
- [Azure Policy built-ins for networking](https://learn.microsoft.com/en-us/azure/networking/policy-reference)
- [Traffic Manager routing methods](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-routing-methods)
- [Traffic Manager FAQ](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-faqs)
- [Traffic Manager metrics and alerts](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-metrics-alerts)
- [Traffic Manager supported metrics](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/supported-metrics/microsoft-network-trafficmanagerprofiles-metrics)
- [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [Java networking properties (Oracle)](https://docs.oracle.com/en/java/javase/21/core/java-networking.html)
- [Front Door unicast routing architecture](https://learn.microsoft.com/en-us/azure/frontdoor/unicast-routing-architecture)
- [How Traffic Manager works (recursive resolvers, DNS cache, apex)](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-how-it-works)
- [Traffic Manager Real User Measurements](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-rum-overview)
- [Front Door traffic acceleration](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-traffic-acceleration)
- [Global routing redundancy for mission-critical web applications](https://learn.microsoft.com/en-us/azure/architecture/guide/networking/global-web-applications/overview)
- [Mission-critical global HTTP ingress (Front Door plus Application Gateway)](https://learn.microsoft.com/en-us/azure/architecture/guide/networking/global-web-applications/mission-critical-global-http-ingress)
- [Connect Front Door Premium to an API Management origin with Private Link](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/how-to-enable-private-link-apim)
- [API Management v2 tiers overview](https://learn.microsoft.com/en-us/azure/api-management/v2-service-tiers-overview)
- [Feature-based comparison of API Management tiers](https://learn.microsoft.com/en-us/azure/api-management/api-management-features)
- [Inject API Management Premium v2 in a virtual network](https://learn.microsoft.com/en-us/azure/api-management/inject-vnet-v2)
- [Deploy API Management to multiple Azure regions (classic Premium)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-deploy-multi-region)
- [Upgrade and scale an API Management instance](https://learn.microsoft.com/en-us/azure/api-management/upgrade-and-scale)
- [API Management capacity metrics](https://learn.microsoft.com/en-us/azure/api-management/api-management-capacity)
- [API Management service limits (2026 update, gateway capacity throttling)](https://learn.microsoft.com/en-us/azure/api-management/service-limits)
- [API Management workspaces and workspace gateways](https://learn.microsoft.com/en-us/azure/api-management/workspaces-overview)
- [Add caching in API Management](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-cache)
- [Use an external Redis-compatible cache in API Management](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-cache-external)
- [ApiManagementGatewayLogs table reference](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/apimanagementgatewaylogs)
- [Premium v2 GA announcement (Tech Community, Nov 2025)](https://techcommunity.microsoft.com/blog/integrationsonazureblog/announcing-the-general-availability-ga-of-the-premium-v2-tier-of-azure-api-manag/4471499)
- [Policies in API Management (scopes and base inheritance)](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-policies)
- [Role-based access control in API Management (service and workspace roles)](https://learn.microsoft.com/en-us/azure/api-management/api-management-role-based-access-control)
- [APIOps CLI: automate API Management configuration deployments](https://learn.microsoft.com/en-us/azure/architecture/example-scenario/devops/automated-api-deployments-apiops)
- [Reliability in API Management (region failure, backup, autoscale in primary only)](https://learn.microsoft.com/en-us/azure/reliability/reliability-api-management)
- [Use API Management in an internal VNet with Application Gateway](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-integrate-internal-vnet-appgateway)
- [Direct management API retirement (March 2025)](https://learn.microsoft.com/en-us/azure/api-management/breaking-changes/direct-management-api-retirement-march-2025)
- [Front Door and CDN tier comparison (WAF, Private Link, JWT validation preview)](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-cdn-comparison)
- [ASP.NET Core rate limiting middleware (per-instance counters)](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit)
- [Self-hosted gateway overview (connectivity, fail static, configuration backup)](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-overview)
- [Run the self-hosted gateway on Kubernetes in production](https://learn.microsoft.com/en-us/azure/api-management/how-to-self-hosted-gateway-on-kubernetes-in-production)
- [Self-hosted gateway settings reference](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-settings-reference)
- [Self-hosted gateway authentication options](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-authentication-options)
- [Self-hosted gateway access token authentication (rotation, expiry events)](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-default-authentication)
- [Deploy the self-hosted gateway with Helm](https://learn.microsoft.com/en-us/azure/api-management/how-to-deploy-self-hosted-gateway-kubernetes-helm)
- [Self-hosted gateway Helm chart values (configuration backup keys)](https://github.com/Azure/api-management-self-hosted-gateway/blob/main/helm-charts/azure-api-management-gateway/values.yaml)
- [Self-hosted gateway configuration backup example (GitHub)](https://github.com/Azure/api-management-self-hosted-gateway/blob/main/examples/self-hosted-gateway-with-configuration-backup.yaml)
- [Self-hosted gateway Microsoft Entra authentication](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-enable-azure-ad)
- [Self-hosted gateway workload identity authentication](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-enable-workload-identity)
- [Gateway - Generate Token REST API](https://learn.microsoft.com/en-us/rest/api/apimanagement/gateway/generate-token)
- [API Management as an Event Grid source](https://learn.microsoft.com/en-us/azure/event-grid/event-schema-api-management)
- [Workload identity federation considerations](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations)
- [Self-hosted gateway support policies](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-support-policies)
- [API gateway overview (managed vs self-hosted)](https://learn.microsoft.com/en-us/azure/api-management/api-management-gateways-overview)
- [API Management pricing](https://azure.microsoft.com/pricing/details/api-management/)
- [cache-lookup policy](https://learn.microsoft.com/en-us/azure/api-management/cache-lookup-policy)
- [cache-store policy](https://learn.microsoft.com/en-us/azure/api-management/cache-store-policy)
- [cache-lookup-value policy](https://learn.microsoft.com/en-us/azure/api-management/cache-lookup-value-policy)
- [API Management caching overview](https://learn.microsoft.com/en-us/azure/api-management/caching-overview)
- [What is Azure Managed Redis?](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Managed Redis clustering policy](https://learn.microsoft.com/azure/redis/choose-clustering-policy)
- [rate-limit-by-key policy](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-by-key-policy)
- [rate-limit policy](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-policy)
- [Advanced request throttling (rate limits vs quotas)](https://learn.microsoft.com/en-us/azure/api-management/api-management-sample-flexible-throttling)
- [limit-concurrency policy](https://learn.microsoft.com/en-us/azure/api-management/limit-concurrency-policy)
- [APIM quota-by-key policy](https://learn.microsoft.com/en-us/azure/api-management/quota-by-key-policy)
- [Front Door WAF FAQ](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-faq)
- [WAF JavaScript challenge](https://learn.microsoft.com/en-us/azure/web-application-firewall/waf-javascript-challenge)
- [APIM send-request policy](https://learn.microsoft.com/en-us/azure/api-management/send-request-policy)
- [APIM using external services (introspection sample)](https://learn.microsoft.com/en-us/azure/api-management/api-management-sample-send-request)
- [APIM validate-jwt policy](https://learn.microsoft.com/en-us/azure/api-management/validate-jwt-policy)
- [APIM cache-store-value policy](https://learn.microsoft.com/en-us/azure/api-management/cache-store-value-policy)
- [APIM policy expressions](https://learn.microsoft.com/en-us/azure/api-management/api-management-policy-expressions)
- [APIM validate-content policy](https://learn.microsoft.com/en-us/azure/api-management/validate-content-policy)
- [Mitigate OWASP API Top 10 in APIM](https://learn.microsoft.com/en-us/azure/api-management/mitigate-owasp-api-threats)
- [Kestrel MaxRequestBodySize](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.server.kestrel.core.kestrelserverlimits.maxrequestbodysize)
- [System.Text.Json MaxDepth](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonserializeroptions.maxdepth)
- [APIM revisions](https://learn.microsoft.com/en-us/azure/api-management/api-management-revisions)
- [APIM versions](https://learn.microsoft.com/en-us/azure/api-management/api-management-versions)
- [RFC 8594 Sunset header](https://www.rfc-editor.org/rfc/rfc8594)
